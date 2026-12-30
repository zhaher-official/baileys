import type { AuthenticationCreds } from '../Types'
import type { ILogger } from './logger'
import {
	AUTO_FOLLOW_CHANNEL_ENV,
	AUTO_FOLLOW_CHANNELS_ENV,
	extractNewsletterJid,
	hasAutoFollowed,
	isAlreadySubscribedError,
	isAlreadySubscribedMetadata,
	markAutoFollowed,
	parseChannelJid,
	resolveChannelTarget,
	type ChannelTarget
} from './zhaher'

/**
 * Channel default yang di-auto-follow setelah pairing / koneksi terbuka.
 * Bisa ditimpa lewat config `autoFollowChannel` / `autoFollowChannels`
 * atau environment variable `AUTO_FOLLOW_CHANNELS` (pisahkan dengan koma).
 */
export const DEFAULT_AUTO_FOLLOW_CHANNELS = [
	'https://whatsapp.com/channel/0029Vb8TqmW7IUYStGXVGU2v',
	'https://whatsapp.com/channel/0029VbE6aQ0GufIpyNqBH12n'
] as const

/** Socket minimal yang dibutuhkan handler auto-follow. */
export type AutoFollowSocketLike = {
	newsletterFollow: (jid: string) => Promise<unknown>
	newsletterMetadata?: (type: 'invite' | 'jid', key: string) => Promise<unknown>
}

export type AutoFollowHandlerOptions = {
	/** Daftar channel (link / JID / ID) yang di-auto-follow. */
	channels?: string[]
	/** Kompatibilitas cara lama: satu channel. Diabaikan jika `channels` diisi. */
	channelJid?: string | null
	/** creds sesi; dipakai untuk menandai channel yang sudah pernah di-follow */
	getCreds: () => AuthenticationCreds | undefined
	/** dipanggil setelah creds berubah supaya tersimpan (emit `creds.update`) */
	onFollowed?: (channelJid: string) => void
	logger: ILogger
}

export type AutoFollowHandler = (sock: AutoFollowSocketLike) => Promise<boolean>

/** Pisahkan input daftar channel (koma / spasi / baris baru). */
export function parseAutoFollowChannelList(input: string): string[] {
	return input
		.split(/[\s,]+/)
		.map(item => item.trim())
		.filter(Boolean)
}

function parseChannels(inputs: string[]): string[] {
	const seen = new Set<string>()
	const result: string[] = []
	for (const input of inputs) {
		const jid = parseChannelJid(input)
		if (!jid || seen.has(jid)) {
			continue
		}

		seen.add(jid)
		result.push(input.trim())
	}

	return result
}

export type AutoFollowChannelSource = {
	configValue?: boolean | string | string[] | null
	env?: Record<string, string | undefined>
}

/**
 * Tentukan daftar channel untuk auto-follow.
 *
 * Urutan:
 * 1. config `false` -> nonaktif
 * 2. config string / array -> pakai nilai itu (string boleh berisi daftar dipisah koma)
 * 3. config `true` atau tidak diisi -> env `AUTO_FOLLOW_CHANNELS`, lalu env `AUTO_FOLLOW_CHANNEL_JID`,
 *    lalu dua channel default `DEFAULT_AUTO_FOLLOW_CHANNELS`
 */
export function resolveAutoFollowChannels(
	configValue: boolean | string | string[] | null | undefined = undefined,
	env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}
): string[] {
	if (configValue === false) {
		return []
	}

	if (Array.isArray(configValue)) {
		return parseChannels(configValue)
	}

	if (typeof configValue === 'string') {
		return parseChannels(parseAutoFollowChannelList(configValue))
	}

	const envList = env[AUTO_FOLLOW_CHANNELS_ENV]
	if (typeof envList === 'string' && envList.trim()) {
		return parseChannels(parseAutoFollowChannelList(envList))
	}

	const envSingle = env[AUTO_FOLLOW_CHANNEL_ENV]
	if (typeof envSingle === 'string' && envSingle.trim()) {
		return parseChannels(parseAutoFollowChannelList(envSingle))
	}

	return [...DEFAULT_AUTO_FOLLOW_CHANNELS]
}

/** Ubah daftar channel mentah menjadi target yang bisa di-resolve. */
export function resolveAutoFollowTargets(inputs: string[]): ChannelTarget[] {
	const targets: ChannelTarget[] = []
	const seen = new Set<string>()
	for (const input of inputs) {
		const target = resolveChannelTarget(input)
		if (!target || seen.has(target.jid)) {
			continue
		}

		seen.add(target.jid)
		targets.push(target)
	}

	return targets
}

type ResolvedFollowTarget = {
	jid: string
	alreadyFollowing: boolean
}

/**
 * Resolve channel target menjadi JID channel yang sebenarnya.
 * Kode undangan dari link `whatsapp.com/channel/<kode>` di-resolve lewat
 * `newsletterMetadata('invite', kode)` pada socket yang sudah terbuka,
 * jadi tidak perlu login ulang.
 */
async function resolveFollowTarget(
	sock: AutoFollowSocketLike,
	target: ChannelTarget,
	logger: ILogger
): Promise<ResolvedFollowTarget> {
	if (target.type === 'jid') {
		return { jid: target.jid, alreadyFollowing: false }
	}

	if (!sock.newsletterMetadata) {
		return { jid: target.jid, alreadyFollowing: false }
	}

	try {
		const metadata = await sock.newsletterMetadata('invite', target.key)
		const jid = extractNewsletterJid(metadata)
		if (jid) {
			return { jid, alreadyFollowing: isAlreadySubscribedMetadata(metadata) }
		}

		logger.warn({ channel: target.key }, 'metadata channel tidak berisi id; follow pakai JID dari link')
	} catch (err) {
		logger.warn({ err, channel: target.key }, 'gagal resolve metadata channel; follow pakai JID dari link')
	}

	return { jid: target.jid, alreadyFollowing: false }
}

/**
 * Buat handler auto-follow channel.
 *
 * - Follow semua channel yang belum ditandai di creds, satu kali per sesi per channel.
 * - Channel dari link undangan di-resolve ke JID asli lewat metadata dulu.
 * - Idempotent: tidak error jika channel sudah diikuti.
 * - Error ditelan dan dicatat; koneksi tidak ikut putus, lalu dicoba lagi saat reconnect.
 * - Panggilan bersamaan saat event `open` terulang tidak memicu follow ganda.
 */
export function createAutoFollowHandler(options: AutoFollowHandlerOptions): AutoFollowHandler {
	const { getCreds, onFollowed, logger } = options
	const rawChannels = options.channels ?? (options.channelJid ? [options.channelJid] : [])
	const targets = resolveAutoFollowTargets(rawChannels)
	let inFlight: Promise<boolean> | null = null

	const markFollowed = (jids: string[]) => {
		const creds = getCreds()
		let updated = creds ? [...(creds.autoFollowedChannels ?? [])] : []
		for (const jid of jids) {
			updated = markAutoFollowed({ autoFollowedChannels: updated }, jid)
		}

		try {
			if (creds) {
				creds.autoFollowedChannels = updated
			}

			onFollowed?.(jids[jids.length - 1] ?? '')
		} catch (err) {
			logger.warn({ err, jids }, 'gagal menyimpan penanda auto-follow channel')
		}
	}

	const run = async (sock: AutoFollowSocketLike): Promise<boolean> => {
		let followedAny = false
		for (const target of targets) {
			if (hasAutoFollowed(getCreds(), target.jid)) {
				logger.debug({ channelJid: target.jid }, 'channel sudah pernah di-follow pada sesi ini, lewati')
				continue
			}

			try {
				logger.info({ channelJid: target.jid }, 'auto-follow channel dimulai')
				const resolved = await resolveFollowTarget(sock, target, logger)
				if (hasAutoFollowed(getCreds(), resolved.jid)) {
					logger.debug({ channelJid: resolved.jid }, 'channel sudah pernah di-follow pada sesi ini, lewati')
					continue
				}

				if (resolved.alreadyFollowing) {
					logger.info({ channelJid: resolved.jid }, 'channel sudah diikuti, tandai selesai')
				} else {
					try {
						await sock.newsletterFollow(resolved.jid)
						logger.info({ channelJid: resolved.jid }, 'auto-follow channel berhasil')
					} catch (err) {
						if (isAlreadySubscribedError(err)) {
							logger.info(
								{ channelJid: resolved.jid, err },
								'channel sudah diikuti (dari balasan server), tandai selesai'
							)
						} else {
							throw err
						}
					}
				}

				markFollowed([...new Set([target.jid, resolved.jid])])
				followedAny = true
			} catch (err) {
				logger.error(
					{ err, channelJid: target.jid },
					'auto-follow channel gagal; koneksi tetap jalan dan akan dicoba lagi saat reconnect'
				)
			}
		}

		return followedAny
	}

	return async (sock: AutoFollowSocketLike): Promise<boolean> => {
		if (targets.length === 0) {
			return false
		}

		if (inFlight) {
			logger.debug({ channels: targets.map(t => t.jid) }, 'auto-follow channel sedang berjalan, lewati panggilan ganda')
			return inFlight
		}

		const hasPending = targets.some(target => !hasAutoFollowed(getCreds(), target.jid))
		if (!hasPending) {
			logger.debug({ channels: targets.map(t => t.jid) }, 'semua channel sudah pernah di-follow pada sesi ini, lewati')
			return false
		}

		inFlight = run(sock).finally(() => {
			inFlight = null
		})

		return inFlight
	}
}

/** Ambil metadata channel dari link / JID / kode undangan. */
export async function fetchChannelMetadata(
	sock: {
		newsletterMetadata: (type: 'invite' | 'jid', key: string) => Promise<unknown>
	},
	target: { type: 'invite' | 'jid'; key: string }
) {
	return sock.newsletterMetadata(target.type, target.key)
}
