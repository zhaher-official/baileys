/** Tebak apakah buffer adalah video (MP4/WebM/AVI) dari header-nya. */
export declare const isLikelyVideoBuffer: (buffer: Buffer) => boolean;
export type StickerConvertOptions = {
    animated?: boolean;
    quality?: number;
};
/** Ubah gambar/video buffer menjadi WebP 512x512 (atau animasi WebP). */
export declare const convertToWebp: (buffer: Buffer, { animated, quality }?: StickerConvertOptions) => Promise<Buffer>;
/** Ubah buffer gambar menjadi ikon tray PNG 96x96. */
export declare const convertToTrayIcon: (buffer: Buffer) => Promise<Buffer>;
export type StickerExifOptions = {
    packId?: string;
    packName?: string;
    publisher?: string;
    emojis?: string[];
    isAvatar?: boolean;
};
/** Tulis metadata pack (nama, author, emoji) ke chunk EXIF sticker WebP. */
export declare const writeExifToWebp: (webpBuffer: Buffer, { packId, packName, publisher, emojis, isAvatar }?: StickerExifOptions) => Buffer;
export type MakeStickerOptions = {
    pack?: string;
    author?: string;
    emojis?: string[];
    isPrivate?: boolean;
    animated?: boolean;
    quality?: number;
};
/** Buat sticker WebP lengkap dengan metadata pack. */
export declare const makeSticker: (buffer: Buffer, { pack, author, emojis, isPrivate, animated, quality }?: MakeStickerOptions) => Promise<Buffer>;
