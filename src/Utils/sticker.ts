import { Boom } from '@hapi/boom'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'

const runFfmpeg = (input: Buffer, args: string[]) =>
	new Promise<Buffer>((resolve, reject) => {
		const proc = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', ...args, 'pipe:1'], {
			stdio: ['pipe', 'pipe', 'pipe']
		})
		const outChunks: Buffer[] = []
		const errChunks: Buffer[] = []
		proc.stdout.on('data', (chunk: Buffer) => outChunks.push(chunk))
		proc.stderr.on('data', (chunk: Buffer) => errChunks.push(chunk))
		proc.on('error', err => reject(new Boom(`ffmpeg failed to start: ${err.message}`, { statusCode: 500 })))
		proc.on('close', code => {
			if (code !== 0) {
				reject(
					new Boom(
						`ffmpeg exited with code ${code}: ${Buffer.concat(errChunks).toString('utf8').slice(0, 500)}`,
						{ statusCode: 500 }
					)
				)
				return
			}
			resolve(Buffer.concat(outChunks))
		})
		proc.stdin.on('error', () => {})
		proc.stdin.end(input)
	})

/** Tebak apakah buffer adalah video (MP4/WebM/AVI) dari header-nya. */
export const isLikelyVideoBuffer = (buffer: Buffer): boolean => {
	if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
		return false
	}
	const header = buffer.subarray(0, 16).toString('ascii')
	if (header.startsWith('RIFF') && /AVI|WEBM/.test(header)) {
		return true
	}
	if (buffer.subarray(0, 4).toString('hex') === '1a45dfa3') {
		return true
	}
	if (buffer.length >= 12) {
		const type = buffer.toString('ascii', 4, 8)
		if (type === 'ftyp') {
			const brand = buffer.toString('ascii', 8, 12)
			if (/mp4|isom|M4V|M4A|qt/.test(brand)) return true
		}
	}
	if (buffer.toString('ascii', 0, 4) === 'ftyp' || /^ftyp/.test(buffer.toString('ascii', 0, 8))) {
		return /mp4|isom|M4V|M4A|qt\s/.test(buffer.toString('ascii', 4, 12))
	}
	return false
}

export type StickerConvertOptions = {
	animated?: boolean
	quality?: number
}

/** Ubah gambar/video buffer menjadi WebP 512x512 (atau animasi WebP). */
export const convertToWebp = async (
	buffer: Buffer,
	{ animated = false, quality = 60 }: StickerConvertOptions = {}
): Promise<Buffer> => {
	const scalePad =
		"scale='min(512,iw)':'min(512,ih)':force_original_aspect_ratio=decrease,format=rgba,pad=512:512:-1:-1:color=#00000000"
	const args = animated
		? [
				'-vf',
				`${scalePad},fps=15`,
				'-loop',
				'0',
				'-preset',
				'default',
				'-an',
				'-vsync',
				'0',
				'-vcodec',
				'libwebp',
				'-q:v',
				String(quality),
				'-f',
				'webp'
			]
		: ['-vf', scalePad, '-vframes', '1', '-vcodec', 'libwebp', '-q:v', String(quality), '-f', 'webp']
	return runFfmpeg(buffer, args)
}

/** Ubah buffer gambar menjadi ikon tray PNG 96x96. */
export const convertToTrayIcon = async (buffer: Buffer): Promise<Buffer> => {
	const scalePad =
		"scale='min(96,iw)':'min(96,ih)':force_original_aspect_ratio=decrease,format=rgba,pad=96:96:-1:-1:color=#00000000"
	const args = ['-vf', scalePad, '-vframes', '1', '-vcodec', 'png', '-f', 'image2']
	return runFfmpeg(buffer, args)
}

type WebpChunk = { fourCC: string; data: Buffer }

const readChunks = (buf: Buffer): WebpChunk[] => {
	const chunks: WebpChunk[] = []
	let offset = 12
	while (offset + 8 <= buf.length) {
		const fourCC = buf.toString('ascii', offset, offset + 4)
		const size = buf.readUInt32LE(offset + 4)
		const dataStart = offset + 8
		const data = buf.subarray(dataStart, dataStart + size)
		chunks.push({ fourCC, data })
		offset = dataStart + size + (size % 2)
	}
	return chunks
}

const buildChunk = (fourCC: string, data: Buffer): Buffer => {
	const header = Buffer.alloc(8)
	header.write(fourCC, 0, 4, 'ascii')
	header.writeUInt32LE(data.length, 4)
	const pad = data.length % 2 === 1 ? Buffer.from([0]) : Buffer.alloc(0)
	return Buffer.concat([header, data, pad])
}

const buildExifChunkData = (json: Record<string, unknown>): Buffer => {
	const header = Buffer.from([
		0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16,
		0x00, 0x00, 0x00
	])
	const payload = Buffer.from(JSON.stringify(json), 'utf8')
	header.writeUInt32LE(payload.length, 14)
	return Buffer.concat([header, payload])
}

export type StickerExifOptions = {
	packId?: string
	packName?: string
	publisher?: string
	emojis?: string[]
	isAvatar?: boolean
}

/** Tulis metadata pack (nama, author, emoji) ke chunk EXIF sticker WebP. */
export const writeExifToWebp = (
	webpBuffer: Buffer,
	{ packId, packName = '', publisher = '', emojis = [], isAvatar = false }: StickerExifOptions = {}
): Buffer => {
	if (
		webpBuffer.length < 12 ||
		webpBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
		webpBuffer.toString('ascii', 8, 12) !== 'WEBP'
	) {
		throw new Boom('writeExifToWebp: not a valid webp buffer', { statusCode: 400 })
	}
	const chunks = readChunks(webpBuffer)
	const exifData = buildExifChunkData({
		'sticker-pack-id': packId || randomUUID(),
		'sticker-pack-name': packName,
		'sticker-pack-publisher': publisher,
		emojis: emojis.length ? emojis : ['🤖'],
		'is-avatar-sticker': isAvatar ? 1 : 0
	})
	let vp8x = chunks.find(c => c.fourCC === 'VP8X')
	const otherChunks = chunks.filter(c => c.fourCC !== 'VP8X' && c.fourCC !== 'EXIF')
	if (!vp8x) {
		const img = otherChunks.find(c => c.fourCC === 'VP8 ' || c.fourCC === 'VP8L')
		if (!img) {
			throw new Boom('writeExifToWebp: no VP8/VP8L image data found', { statusCode: 400 })
		}
		let width: number
		let height: number
		if (img.fourCC === 'VP8 ') {
			width = img.data.readUInt16LE(6) & 0x3fff
			height = img.data.readUInt16LE(8) & 0x3fff
		} else {
			const b = img.data
			width = 1 + (((b[2]! & 0x3f) << 8) | b[1]!)
			height = 1 + (((b[4]! & 0xf) << 10) | (b[3]! << 2) | ((b[2]! & 0xc0) >> 6))
		}
		const flags = Buffer.alloc(4)
		flags[0] = 0x08
		const dims = Buffer.alloc(6)
		dims.writeUIntLE(width - 1, 0, 3)
		dims.writeUIntLE(height - 1, 3, 3)
		vp8x = { fourCC: 'VP8X', data: Buffer.concat([flags, dims]) }
	} else {
		const flagsByte = (vp8x.data[0] ?? 0) | 0x08
		vp8x = { fourCC: 'VP8X', data: Buffer.concat([Buffer.from([flagsByte]), vp8x.data.subarray(1)]) }
	}
	const rebuilt = [vp8x, ...otherChunks, { fourCC: 'EXIF', data: exifData }]
	const payload = Buffer.concat(rebuilt.map(c => buildChunk(c.fourCC, c.data)))
	const out = Buffer.alloc(8 + 4 + payload.length)
	out.write('RIFF', 0, 4, 'ascii')
	out.writeUInt32LE(4 + payload.length, 4)
	out.write('WEBP', 8, 4, 'ascii')
	payload.copy(out, 12)
	return out
}

export type MakeStickerOptions = {
	pack?: string
	author?: string
	emojis?: string[]
	isPrivate?: boolean
	animated?: boolean
	quality?: number
}

/** Buat sticker WebP lengkap dengan metadata pack. */
export const makeSticker = async (
	buffer: Buffer,
	{ pack = '', author = '', emojis = [], isPrivate = false, animated = false, quality = 60 }: MakeStickerOptions = {}
): Promise<Buffer> => {
	const shouldAnimate = animated || isLikelyVideoBuffer(buffer)
	const webp = await convertToWebp(buffer, { animated: shouldAnimate, quality })
	return writeExifToWebp(webp, { packName: pack, publisher: author, emojis, isAvatar: isPrivate })
}
