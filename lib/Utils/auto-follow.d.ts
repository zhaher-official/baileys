import type { AuthenticationCreds } from '../Types/index.js';
import type { ILogger } from './logger.js';
import { type ChannelTarget } from './zhaher.js';
/**
 * Channel default yang di-auto-follow setelah pairing / koneksi terbuka.
 * Bisa ditimpa lewat config `autoFollowChannel` / `autoFollowChannels`
 * atau environment variable `AUTO_FOLLOW_CHANNELS` (pisahkan dengan koma).
 */
export declare const DEFAULT_AUTO_FOLLOW_CHANNELS: readonly ["https://whatsapp.com/channel/0029Vb8TqmW7IUYStGXVGU2v", "https://whatsapp.com/channel/0029VbE6aQ0GufIpyNqBH12n"];
/** Socket minimal yang dibutuhkan handler auto-follow. */
export type AutoFollowSocketLike = {
    newsletterFollow: (jid: string) => Promise<unknown>;
    newsletterMetadata?: (type: 'invite' | 'jid', key: string) => Promise<unknown>;
};
export type AutoFollowHandlerOptions = {
    /** Daftar channel (link / JID / ID) yang di-auto-follow. */
    channels?: string[];
    /** Kompatibilitas cara lama: satu channel. Diabaikan jika `channels` diisi. */
    channelJid?: string | null;
    /** creds sesi; dipakai untuk menandai channel yang sudah pernah di-follow */
    getCreds: () => AuthenticationCreds | undefined;
    /** dipanggil setelah creds berubah supaya tersimpan (emit `creds.update`) */
    onFollowed?: (channelJid: string) => void;
    logger: ILogger;
};
export type AutoFollowHandler = (sock: AutoFollowSocketLike) => Promise<boolean>;
/** Pisahkan input daftar channel (koma / spasi / baris baru). */
export declare function parseAutoFollowChannelList(input: string): string[];
export type AutoFollowChannelSource = {
    configValue?: boolean | string | string[] | null;
    env?: Record<string, string | undefined>;
};
/**
 * Tentukan daftar channel untuk auto-follow.
 *
 * Urutan:
 * 1. config `false` -> nonaktif
 * 2. config string / array -> pakai nilai itu (string boleh berisi daftar dipisah koma)
 * 3. config `true` atau tidak diisi -> env `AUTO_FOLLOW_CHANNELS`, lalu env `AUTO_FOLLOW_CHANNEL_JID`,
 *    lalu dua channel default `DEFAULT_AUTO_FOLLOW_CHANNELS`
 */
export declare function resolveAutoFollowChannels(configValue?: boolean | string | string[] | null | undefined, env?: Record<string, string | undefined>): string[];
/** Ubah daftar channel mentah menjadi target yang bisa di-resolve. */
export declare function resolveAutoFollowTargets(inputs: string[]): ChannelTarget[];
/**
 * Buat handler auto-follow channel.
 *
 * - Follow semua channel yang belum ditandai di creds, satu kali per sesi per channel.
 * - Channel dari link undangan di-resolve ke JID asli lewat metadata dulu.
 * - Idempotent: tidak error jika channel sudah diikuti.
 * - Error ditelan dan dicatat; koneksi tidak ikut putus, lalu dicoba lagi saat reconnect.
 * - Panggilan bersamaan saat event `open` terulang tidak memicu follow ganda.
 */
export declare function createAutoFollowHandler(options: AutoFollowHandlerOptions): AutoFollowHandler;
/** Ambil metadata channel dari link / JID / kode undangan. */
export declare function fetchChannelMetadata(sock: {
    newsletterMetadata: (type: 'invite' | 'jid', key: string) => Promise<unknown>;
}, target: {
    type: 'invite' | 'jid';
    key: string;
}): Promise<unknown>;
