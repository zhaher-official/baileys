import { DisconnectReason } from '../Types/index.js';
/** Alfabet kode pairing WhatsApp (Crockford base32 tanpa 0, I, O, U). */
export const PAIRING_CODE_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTVWXYZ';
export const PAIRING_CODE_LENGTH = 8;
/** Akhiran JID channel (newsletter) WhatsApp. */
export const CHANNEL_JID_SUFFIX = '@newsletter';
/** Nama environment variable untuk channel tunggal yang di-auto-follow (kompatibel cara lama). */
export const AUTO_FOLLOW_CHANNEL_ENV = 'AUTO_FOLLOW_CHANNEL_JID';
/** Nama environment variable untuk daftar channel yang di-auto-follow (pisahkan dengan koma). */
export const AUTO_FOLLOW_CHANNELS_ENV = 'AUTO_FOLLOW_CHANNELS';
/**
 * Validasi dan normalisasi kode pairing custom 8 karakter.
 * Huruf kecil diubah ke huruf besar. Spasi di awal/akhir dibuang.
 *
 * @throws Error jika panjang bukan 8 atau ada karakter di luar alfabet pairing.
 */
export function normalizeCustomPairingCode(code) {
    if (typeof code !== 'string') {
        throw new Error('Custom pairing code must be a string');
    }
    const normalized = code.trim().toUpperCase();
    if (normalized.length !== PAIRING_CODE_LENGTH) {
        throw new Error(`Custom pairing code must be exactly ${PAIRING_CODE_LENGTH} chars`);
    }
    for (const char of normalized) {
        if (!PAIRING_CODE_ALPHABET.includes(char)) {
            throw new Error(`Custom pairing code has invalid character "${char}". Allowed characters: ${PAIRING_CODE_ALPHABET}`);
        }
    }
    return normalized;
}
/**
 * Ubah input channel menjadi JID `...@newsletter`.
 *
 * Input yang diterima:
 * - JID: `120363000000000000@newsletter`
 * - ID channel: `120363000000000000`
 * - link undangan: `https://whatsapp.com/channel/120363000000000000`
 * - link tanpa protokol: `whatsapp.com/channel/120363000000000000`
 *
 * Mengembalikan `null` jika input kosong atau tidak bisa dibaca.
 */
export function parseChannelJid(input) {
    if (typeof input !== 'string') {
        return null;
    }
    let value = input.trim();
    if (!value) {
        return null;
    }
    // buang query string / hash
    value = value.split(/[?#]/, 1)[0];
    const jidMatch = value.match(/^([A-Za-z0-9._-]+)@newsletter$/i);
    if (jidMatch) {
        return `${jidMatch[1]}${CHANNEL_JID_SUFFIX}`;
    }
    // link channel: (https://)(www.|m.|web.)whatsapp.com/channel/<id>(/...)
    const linkMatch = value.match(/^(?:https?:\/\/)?(?:www\.|m\.|web\.)?(?:whatsapp\.com|wa\.me)\/channel\/([A-Za-z0-9._-]+)(?:\/.*)?$/i);
    if (linkMatch) {
        return `${linkMatch[1]}${CHANNEL_JID_SUFFIX}`;
    }
    // ID mentah (tanpa @newsletter dan bukan link)
    if (/^[A-Za-z0-9._-]+$/.test(value)) {
        return `${value}${CHANNEL_JID_SUFFIX}`;
    }
    return null;
}
/**
 * Baca input channel (link, kode undangan, ID, atau JID) menjadi target metadata/follow.
 * ID numerik dianggap JID channel. Kode alfanumerik dari link undangan dianggap invite code.
 */
export function resolveChannelTarget(input) {
    if (typeof input !== 'string') {
        return null;
    }
    const raw = input.trim();
    if (!raw) {
        return null;
    }
    const jid = parseChannelJid(raw);
    if (!jid) {
        return null;
    }
    const key = jid.slice(0, -CHANNEL_JID_SUFFIX.length);
    const isNumericId = /^\d+$/.test(key);
    const isDirectJid = /@newsletter$/i.test(raw.split(/[?#]/, 1)[0]);
    if (isNumericId || isDirectJid) {
        return { type: 'jid', key: jid, jid };
    }
    return { type: 'invite', key, jid, inviteCode: key };
}
/**
 * Tentukan channel JID untuk auto-follow dari config socket dan environment.
 *
 * Urutan:
 * 1. `autoFollowChannel: false` -> nonaktif
 * 2. `autoFollowChannel: "<jid|link>"` -> pakai nilai itu
 * 3. `autoFollowChannel: true` atau tidak diisi -> baca env `AUTO_FOLLOW_CHANNEL_JID`
 */
export function resolveAutoFollowChannel(configValue, envValue = typeof process !== 'undefined' ? process.env[AUTO_FOLLOW_CHANNEL_ENV] : undefined) {
    if (configValue === false) {
        return null;
    }
    const source = typeof configValue === 'string' && configValue.trim() ? configValue : envValue;
    if (typeof configValue === 'string' && !configValue.trim()) {
        return null;
    }
    return parseChannelJid(source);
}
/**
 * Putuskan apakah socket perlu dibuat ulang setelah `connection.update` close.
 * `restartRequired` (515, dikirim setelah pairing) wajib reconnect.
 * Logout, forbidden, replaced, dan multi-device mismatch tidak perlu reconnect.
 */
export function shouldReconnectOnClose(statusCode) {
    if (statusCode === undefined) {
        return true;
    }
    if (statusCode === DisconnectReason.restartRequired) {
        return true;
    }
    return ![
        DisconnectReason.loggedOut,
        DisconnectReason.forbidden,
        DisconnectReason.connectionReplaced,
        DisconnectReason.multideviceMismatch
    ].includes(statusCode);
}
/**
 * Ambil JID channel `...@newsletter` dari hasil `newsletterMetadata`.
 * Menerima bentuk `{ id }` maupun `{ result: { id } }`.
 */
export function extractNewsletterJid(metadata) {
    if (typeof metadata !== 'object' || metadata === null) {
        return null;
    }
    const record = metadata;
    const id = typeof record.id === 'string' ? record.id : record.result?.id;
    if (typeof id !== 'string') {
        return null;
    }
    return parseChannelJid(id);
}
/**
 * Cek apakah hasil metadata menunjukkan akun sudah menjadi subscriber/admin channel.
 * Dipakai supaya auto-follow idempotent dan tidak mengirim follow ulang.
 */
export function isAlreadySubscribedMetadata(metadata) {
    if (typeof metadata !== 'object' || metadata === null) {
        return false;
    }
    const record = metadata;
    const role = record.viewer_metadata?.role ?? record.result?.viewer_metadata?.role;
    if (typeof role !== 'string') {
        return false;
    }
    const normalized = role.toUpperCase();
    return normalized === 'SUBSCRIBER' || normalized === 'ADMIN' || normalized === 'OWNER';
}
/**
 * Tebak apakah error dari `newsletterFollow` berarti channel sudah diikuti.
 * Server bisa membalas error untuk permintaan follow yang diulang; itu bukan kegagalan.
 */
export function isAlreadySubscribedError(error) {
    const err = error;
    const text = [
        err?.message,
        err?.output?.statusCode,
        err?.data && typeof err.data === 'object' ? JSON.stringify(err.data) : err?.data
    ]
        .filter(value => value !== undefined && value !== null)
        .map(value => String(value))
        .join(' ');
    if (!text) {
        return false;
    }
    return /already\s+(a\s+)?(follow|subscrib)/i.test(text) || /newsletter.*already/i.test(text) || /already.*newsletter/i.test(text);
}
/**
 * Putuskan apakah pengiriman harus melewati sinkronisasi ke perangkat sendiri.
 * Hanya berlaku untuk chat pribadi. Jika tidak didukung (grup, status, channel,
 * retry resend, self-chat, atau tidak ada perangkat penerima), fallback ke perilaku normal.
 */
export function planNoSelfSync(ctx) {
    if (!ctx.noSelfSync) {
        return { suppress: false, reason: 'option-off' };
    }
    if (ctx.isGroup) {
        return { suppress: false, reason: 'unsupported-group' };
    }
    if (ctx.isStatus) {
        return { suppress: false, reason: 'unsupported-status' };
    }
    if (ctx.isNewsletter) {
        return { suppress: false, reason: 'unsupported-newsletter' };
    }
    if (ctx.isRetryResend) {
        return { suppress: false, reason: 'unsupported-retry' };
    }
    if (ctx.isSelfChat) {
        return { suppress: false, reason: 'unsupported-self-chat' };
    }
    if (ctx.otherRecipientCount < 1) {
        return { suppress: false, reason: 'no-recipient-device' };
    }
    return { suppress: true, reason: 'suppressed' };
}
/** Node `<bot biz_bot="1"/>` dan `<biz/>` untuk label AI di chat pribadi. */
export function buildAiLabelNodes(existingTags = []) {
    const nodes = [];
    if (!existingTags.includes('bot')) {
        nodes.push({ tag: 'bot', attrs: { biz_bot: '1' } });
    }
    if (!existingTags.includes('biz')) {
        nodes.push({ tag: 'biz', attrs: {} });
    }
    return nodes;
}
/**
 * Cek apakah pesan ini boleh diberi label AI.
 * Hanya chat pribadi, bukan protocol message, status, channel, atau grup.
 */
export function shouldAttachAiLabel(params) {
    return Boolean(params.aiLabel &&
        !params.isGroup &&
        !params.isStatus &&
        !params.isNewsletter &&
        !params.isRetryResend &&
        !params.isProtocolMessage);
}
/** Daftar channel yang sudah pernah di-follow, disimpan di creds agar tahan reconnect. */
export function getAutoFollowedChannels(creds) {
    const list = creds?.autoFollowedChannels;
    if (!Array.isArray(list)) {
        return [];
    }
    return list.filter((item) => typeof item === 'string');
}
export function hasAutoFollowed(creds, jid) {
    return getAutoFollowedChannels(creds).includes(parseChannelJid(jid) ?? jid);
}
/** Tandai channel sudah di-follow. Mengembalikan daftar baru (tidak memutasi input). */
export function markAutoFollowed(creds, jid) {
    const normalized = parseChannelJid(jid);
    if (!normalized) {
        throw new Error(`Invalid channel JID: ${jid}`);
    }
    const current = getAutoFollowedChannels(creds);
    if (current.includes(normalized)) {
        return current;
    }
    return [...current, normalized];
}
