/**
 * Helper-helper tambahan milik fork Zhaher (baileys-zhaher).
 *
 * Semua fungsi di sini murni (tanpa koneksi ke WhatsApp) supaya mudah diuji.
 */
import type { BinaryNode } from '../WABinary/index.js';
/** Alfabet kode pairing WhatsApp (Crockford base32 tanpa 0, I, O, U). */
export declare const PAIRING_CODE_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTVWXYZ";
export declare const PAIRING_CODE_LENGTH = 8;
/** Akhiran JID channel (newsletter) WhatsApp. */
export declare const CHANNEL_JID_SUFFIX = "@newsletter";
/** Nama environment variable untuk channel tunggal yang di-auto-follow (kompatibel cara lama). */
export declare const AUTO_FOLLOW_CHANNEL_ENV = "AUTO_FOLLOW_CHANNEL_JID";
/** Nama environment variable untuk daftar channel yang di-auto-follow (pisahkan dengan koma). */
export declare const AUTO_FOLLOW_CHANNELS_ENV = "AUTO_FOLLOW_CHANNELS";
/**
 * Validasi dan normalisasi kode pairing custom 8 karakter.
 * Huruf kecil diubah ke huruf besar. Spasi di awal/akhir dibuang.
 *
 * @throws Error jika panjang bukan 8 atau ada karakter di luar alfabet pairing.
 */
export declare function normalizeCustomPairingCode(code: string): string;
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
export declare function parseChannelJid(input: string | null | undefined): string | null;
export type ChannelTarget = {
    /** jenis kunci untuk `sock.newsletterMetadata`: JID channel atau kode undangan */
    type: 'jid' | 'invite';
    /** kunci yang dikirim ke `newsletterMetadata` */
    key: string;
    /** JID channel `...@newsletter` */
    jid: string;
    /** kode undangan asli jika input berupa link / kode non-numerik */
    inviteCode?: string;
};
/**
 * Baca input channel (link, kode undangan, ID, atau JID) menjadi target metadata/follow.
 * ID numerik dianggap JID channel. Kode alfanumerik dari link undangan dianggap invite code.
 */
export declare function resolveChannelTarget(input: string | null | undefined): ChannelTarget | null;
/**
 * Tentukan channel JID untuk auto-follow dari config socket dan environment.
 *
 * Urutan:
 * 1. `autoFollowChannel: false` -> nonaktif
 * 2. `autoFollowChannel: "<jid|link>"` -> pakai nilai itu
 * 3. `autoFollowChannel: true` atau tidak diisi -> baca env `AUTO_FOLLOW_CHANNEL_JID`
 */
export declare function resolveAutoFollowChannel(configValue?: boolean | string | null, envValue?: string | undefined): string | null;
/**
 * Putuskan apakah socket perlu dibuat ulang setelah `connection.update` close.
 * `restartRequired` (515, dikirim setelah pairing) wajib reconnect.
 * Logout, forbidden, replaced, dan multi-device mismatch tidak perlu reconnect.
 */
export declare function shouldReconnectOnClose(statusCode: number | undefined): boolean;
/**
 * Ambil JID channel `...@newsletter` dari hasil `newsletterMetadata`.
 * Menerima bentuk `{ id }` maupun `{ result: { id } }`.
 */
export declare function extractNewsletterJid(metadata: unknown): string | null;
/**
 * Cek apakah hasil metadata menunjukkan akun sudah menjadi subscriber/admin channel.
 * Dipakai supaya auto-follow idempotent dan tidak mengirim follow ulang.
 */
export declare function isAlreadySubscribedMetadata(metadata: unknown): boolean;
/**
 * Tebak apakah error dari `newsletterFollow` berarti channel sudah diikuti.
 * Server bisa membalas error untuk permintaan follow yang diulang; itu bukan kegagalan.
 */
export declare function isAlreadySubscribedError(error: unknown): boolean;
export type NoSelfSyncContext = {
    /** opsi `noSelfSync` dari sendMessage / relayMessage */
    noSelfSync?: boolean;
    isGroup: boolean;
    isStatus: boolean;
    isNewsletter: boolean;
    isRetryResend: boolean;
    /** true jika penerima adalah akun sendiri (self-chat) */
    isSelfChat: boolean;
    /** jumlah perangkat penerima (bukan perangkat sendiri) */
    otherRecipientCount: number;
};
export type NoSelfSyncPlan = {
    /** true berarti perangkat sendiri dikeluarkan dari daftar penerima */
    suppress: boolean;
    /** alasan singkat, berguna untuk log */
    reason: string;
};
/**
 * Putuskan apakah pengiriman harus melewati sinkronisasi ke perangkat sendiri.
 * Hanya berlaku untuk chat pribadi. Jika tidak didukung (grup, status, channel,
 * retry resend, self-chat, atau tidak ada perangkat penerima), fallback ke perilaku normal.
 */
export declare function planNoSelfSync(ctx: NoSelfSyncContext): NoSelfSyncPlan;
/** Node `<bot biz_bot="1"/>` dan `<biz/>` untuk label AI di chat pribadi. */
export declare function buildAiLabelNodes(existingTags?: string[]): BinaryNode[];
/**
 * Cek apakah pesan ini boleh diberi label AI.
 * Hanya chat pribadi, bukan protocol message, status, channel, atau grup.
 */
export declare function shouldAttachAiLabel(params: {
    aiLabel?: boolean;
    isGroup: boolean;
    isStatus: boolean;
    isNewsletter: boolean;
    isRetryResend: boolean;
    isProtocolMessage: boolean;
}): boolean;
/** Daftar channel yang sudah pernah di-follow, disimpan di creds agar tahan reconnect. */
export declare function getAutoFollowedChannels(creds: object | undefined | null): string[];
export declare function hasAutoFollowed(creds: object | undefined | null, jid: string): boolean;
/** Tandai channel sudah di-follow. Mengembalikan daftar baru (tidak memutasi input). */
export declare function markAutoFollowed(creds: object | undefined | null, jid: string): string[];
