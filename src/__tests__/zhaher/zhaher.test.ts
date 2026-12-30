import { jest } from '@jest/globals'
import { readFileSync } from 'fs'
import { join } from 'path'
import type { AuthenticationCreds } from '../../Types'
import {
	createAutoFollowHandler,
	DEFAULT_AUTO_FOLLOW_CHANNELS,
	resolveAutoFollowChannels,
	resolveAutoFollowTargets
} from '../../Utils/auto-follow'
import {
	buildAiLabelNodes,
	extractNewsletterJid,
	hasAutoFollowed,
	isAlreadySubscribedError,
	isAlreadySubscribedMetadata,
	markAutoFollowed,
	normalizeCustomPairingCode,
	parseChannelJid,
	planNoSelfSync,
	resolveAutoFollowChannel,
	resolveChannelTarget,
	shouldAttachAiLabel
} from '../../Utils/zhaher'

const makeLogger = () =>
	({
		trace: jest.fn(),
		debug: jest.fn(),
		info: jest.fn(),
		warn: jest.fn(),
		error: jest.fn(),
		child: jest.fn()
	}) as any

const CHANNEL_A = '0029Vb8TqmW7IUYStGXVGU2v'
const CHANNEL_B = '0029VbE6aQ0GufIpyNqBH12n'
const JID_A = '120363111111111111@newsletter'
const JID_B = '120363222222222222@newsletter'

describe('normalizeCustomPairingCode', () => {
	it('menerima 8 karakter valid dan mengubah ke huruf besar', () => {
		expect(normalizeCustomPairingCode('abcd2345')).toBe('ABCD2345')
		expect(normalizeCustomPairingCode('  z9yx8765 ')).toBe('Z9YX8765')
	})

	it('menolak panjang selain 8 karakter', () => {
		expect(() => normalizeCustomPairingCode('ABCD234')).toThrow(/exactly 8 chars/)
		expect(() => normalizeCustomPairingCode('ABCD23456')).toThrow(/exactly 8 chars/)
		expect(() => normalizeCustomPairingCode('')).toThrow(/exactly 8 chars/)
	})

	it('menolak karakter di luar alfabet pairing (0, 1, I, O, U)', () => {
		expect(() => normalizeCustomPairingCode('ABCD2305')).toThrow(/invalid character/)
		expect(() => normalizeCustomPairingCode('ABCDI345')).toThrow(/invalid character/)
		expect(() => normalizeCustomPairingCode('ABCDO345')).toThrow(/invalid character/)
		expect(() => normalizeCustomPairingCode('ABCDU345')).toThrow(/invalid character/)
	})
})

describe('parseChannelJid / resolveChannelTarget', () => {
	it('mengubah link channel menjadi JID @newsletter', () => {
		expect(parseChannelJid('https://whatsapp.com/channel/120363000000000000')).toBe(
			'120363000000000000@newsletter'
		)
		expect(parseChannelJid('https://www.whatsapp.com/channel/120363000000000000/?x=1')).toBe(
			'120363000000000000@newsletter'
		)
		expect(parseChannelJid('whatsapp.com/channel/120363000000000000')).toBe(
			'120363000000000000@newsletter'
		)
	})

	it('menerima JID dan ID mentah', () => {
		expect(parseChannelJid('120363000000000000@newsletter')).toBe('120363000000000000@newsletter')
		expect(parseChannelJid('120363000000000000')).toBe('120363000000000000@newsletter')
	})

	it('mengembalikan null untuk input kosong atau tidak valid', () => {
		expect(parseChannelJid('')).toBeNull()
		expect(parseChannelJid('   ')).toBeNull()
		expect(parseChannelJid('https://whatsapp.com/channel/')).toBeNull()
		expect(parseChannelJid('bukan link channel')).toBeNull()
	})

	it('membedakan JID numerik dan kode undangan alfanumerik', () => {
		expect(resolveChannelTarget('https://whatsapp.com/channel/120363000000000000')).toEqual({
			type: 'jid',
			key: '120363000000000000@newsletter',
			jid: '120363000000000000@newsletter'
		})
		expect(resolveChannelTarget('https://whatsapp.com/channel/AbCdEf123')).toEqual({
			type: 'invite',
			key: 'AbCdEf123',
			jid: 'AbCdEf123@newsletter',
			inviteCode: 'AbCdEf123'
		})
	})

	it('menandai link channel default sebagai invite code', () => {
		const target = resolveChannelTarget(`https://whatsapp.com/channel/${CHANNEL_A}`)
		expect(target).toEqual({
			type: 'invite',
			key: CHANNEL_A,
			jid: `${CHANNEL_A}@newsletter`,
			inviteCode: CHANNEL_A
		})
	})
})

describe('resolveAutoFollowChannel (cara lama)', () => {
	it('memakai env jika autoFollowChannel true atau kosong', () => {
		expect(resolveAutoFollowChannel(true, 'https://whatsapp.com/channel/111222333')).toBe(
			'111222333@newsletter'
		)
		expect(resolveAutoFollowChannel(undefined, '111222333@newsletter')).toBe('111222333@newsletter')
	})

	it('config string menang atas env', () => {
		expect(resolveAutoFollowChannel('https://whatsapp.com/channel/444555666', '111222333')).toBe(
			'444555666@newsletter'
		)
	})

	it('false atau env kosong menonaktifkan auto-follow', () => {
		expect(resolveAutoFollowChannel(false, '111222333')).toBeNull()
		expect(resolveAutoFollowChannel(true, undefined)).toBeNull()
		expect(resolveAutoFollowChannel(true, '   ')).toBeNull()
	})
})

describe('default auto-follow channel', () => {
	it('memakai dua channel default dari link pemilik', () => {
		expect(DEFAULT_AUTO_FOLLOW_CHANNELS).toEqual([
			`https://whatsapp.com/channel/${CHANNEL_A}`,
			`https://whatsapp.com/channel/${CHANNEL_B}`
		])
		expect(resolveAutoFollowChannels(undefined, {})).toEqual([...DEFAULT_AUTO_FOLLOW_CHANNELS])
		expect(resolveAutoFollowChannels(true, {})).toEqual([...DEFAULT_AUTO_FOLLOW_CHANNELS])
	})

	it('bisa ditimpa lewat env AUTO_FOLLOW_CHANNELS (daftar dipisah koma)', () => {
		expect(
			resolveAutoFollowChannels(undefined, {
				AUTO_FOLLOW_CHANNELS: 'https://whatsapp.com/channel/111, https://whatsapp.com/channel/222'
			})
		).toEqual(['https://whatsapp.com/channel/111', 'https://whatsapp.com/channel/222'])
	})

	it('env tunggal AUTO_FOLLOW_CHANNEL_JID tetap didukung', () => {
		expect(resolveAutoFollowChannels(true, { AUTO_FOLLOW_CHANNEL_JID: '111@newsletter' })).toEqual([
			'111@newsletter'
		])
	})

	it('config string / array / false menimpa default', () => {
		expect(resolveAutoFollowChannels('https://whatsapp.com/channel/111,https://whatsapp.com/channel/222', {})).toEqual([
			'https://whatsapp.com/channel/111',
			'https://whatsapp.com/channel/222'
		])
		expect(resolveAutoFollowChannels(['333@newsletter', '333@newsletter'], {})).toEqual(['333@newsletter'])
		expect(resolveAutoFollowChannels(false, { AUTO_FOLLOW_CHANNELS: '111' })).toEqual([])
	})

	it('resolveAutoFollowTargets membuang duplikat dan input tidak valid', () => {
		const targets = resolveAutoFollowTargets([
			`https://whatsapp.com/channel/${CHANNEL_A}`,
			`${CHANNEL_A}@newsletter`,
			'input ngawur',
			`${JID_A}`
		])
		expect(targets.map(t => t.jid)).toEqual([`${CHANNEL_A}@newsletter`, JID_A])
	})
})

describe('helper metadata & error follow', () => {
	it('extractNewsletterJid membaca id dari metadata dan normalisasi', () => {
		expect(extractNewsletterJid({ id: '120363111111111111@newsletter' })).toBe(JID_A)
		expect(extractNewsletterJid({ result: { id: '120363111111111111' } })).toBe(JID_A)
		expect(extractNewsletterJid(null)).toBeNull()
		expect(extractNewsletterJid({})).toBeNull()
	})

	it('isAlreadySubscribedMetadata mendeteksi role subscriber/admin/owner', () => {
		expect(isAlreadySubscribedMetadata({ viewer_metadata: { role: 'SUBSCRIBER' } })).toBe(true)
		expect(isAlreadySubscribedMetadata({ result: { viewer_metadata: { role: 'ADMIN' } } })).toBe(true)
		expect(isAlreadySubscribedMetadata({ viewer_metadata: { role: 'GUEST' } })).toBe(false)
		expect(isAlreadySubscribedMetadata(null)).toBe(false)
	})

	it('isAlreadySubscribedError mendeteksi error sudah diikuti', () => {
		expect(isAlreadySubscribedError(new Error('Already subscribed to this newsletter'))).toBe(true)
		expect(isAlreadySubscribedError({ message: 'newsletter already followed' })).toBe(true)
		expect(isAlreadySubscribedError(new Error('network error'))).toBe(false)
		expect(isAlreadySubscribedError(undefined)).toBe(false)
	})
})

describe('planNoSelfSync', () => {
	const base = {
		noSelfSync: true,
		isGroup: false,
		isStatus: false,
		isNewsletter: false,
		isRetryResend: false,
		isSelfChat: false,
		otherRecipientCount: 2
	}

	it('aktif untuk chat pribadi dengan perangkat penerima', () => {
		expect(planNoSelfSync(base)).toEqual({ suppress: true, reason: 'suppressed' })
	})

	it('nonaktif jika opsi tidak dipakai', () => {
		expect(planNoSelfSync({ ...base, noSelfSync: false }).suppress).toBe(false)
	})

	it('fallback normal untuk grup, status, channel, retry, self-chat, dan tanpa perangkat penerima', () => {
		expect(planNoSelfSync({ ...base, isGroup: true })).toEqual({
			suppress: false,
			reason: 'unsupported-group'
		})
		expect(planNoSelfSync({ ...base, isStatus: true }).suppress).toBe(false)
		expect(planNoSelfSync({ ...base, isNewsletter: true }).suppress).toBe(false)
		expect(planNoSelfSync({ ...base, isRetryResend: true }).suppress).toBe(false)
		expect(planNoSelfSync({ ...base, isSelfChat: true }).suppress).toBe(false)
		expect(planNoSelfSync({ ...base, otherRecipientCount: 0 })).toEqual({
			suppress: false,
			reason: 'no-recipient-device'
		})
	})

	it('noSelfSync terpasang di jalur sendMessage dan relayMessage', () => {
		const source = readFileSync(join(process.cwd(), 'src/Socket/messages-send.ts'), 'utf-8')
		// sendMessage meneruskan opsi ke relayMessageInternal
		expect(source).toContain('noSelfSync: options.noSelfSync')
		// relayMessage meneruskan options apa adanya (termasuk noSelfSync)
		expect(source).toMatch(/relayMessage = \(jid: string, message: proto\.IMessage, options: MessageRelayOptions\)/)
		// fan-out chat pribadi memakai planNoSelfSync
		expect(source).toContain('planNoSelfSync({')
	})
})

describe('aiLabel helpers', () => {
	it('hanya menempel di chat pribadi non-protocol saat aiLabel aktif', () => {
		const base = {
			aiLabel: true,
			isGroup: false,
			isStatus: false,
			isNewsletter: false,
			isRetryResend: false,
			isProtocolMessage: false
		}
		expect(shouldAttachAiLabel(base)).toBe(true)
		expect(shouldAttachAiLabel({ ...base, aiLabel: false })).toBe(false)
		expect(shouldAttachAiLabel({ ...base, isGroup: true })).toBe(false)
		expect(shouldAttachAiLabel({ ...base, isProtocolMessage: true })).toBe(false)
	})

	it('tidak menduplikat node bot/biz yang sudah ada', () => {
		expect(buildAiLabelNodes([])).toEqual([
			{ tag: 'bot', attrs: { biz_bot: '1' } },
			{ tag: 'biz', attrs: {} }
		])
		expect(buildAiLabelNodes(['biz'])).toEqual([{ tag: 'bot', attrs: { biz_bot: '1' } }])
		expect(buildAiLabelNodes(['bot', 'biz'])).toEqual([])
	})
})

describe('auto-follow channel dengan mock socket', () => {
	it('follow semua channel default sekali saja walau event open terpanggil berulang', async () => {
		const logger = makeLogger()
		const creds = {} as AuthenticationCreds
		const newsletterFollow = jest.fn(async () => ({}))
		const newsletterMetadata = jest.fn(async (type: 'invite' | 'jid', key: string) => {
			if (type === 'invite' && key === CHANNEL_A) {
				return { id: JID_A, viewer_metadata: { role: 'GUEST' } }
			}
			if (type === 'invite' && key === CHANNEL_B) {
				return { id: JID_B, viewer_metadata: { role: 'GUEST' } }
			}
			return null
		})
		const onFollowed = jest.fn()
		const handler = createAutoFollowHandler({
			channels: resolveAutoFollowChannels(undefined, {}),
			getCreds: () => creds,
			onFollowed,
			logger
		})
		const sock = { newsletterFollow, newsletterMetadata }

		await expect(handler(sock)).resolves.toBe(true)
		await expect(handler(sock)).resolves.toBe(false)

		expect(newsletterFollow).toHaveBeenCalledTimes(2)
		expect(newsletterFollow).toHaveBeenCalledWith(JID_A)
		expect(newsletterFollow).toHaveBeenCalledWith(JID_B)
		expect(newsletterMetadata).toHaveBeenCalledWith('invite', CHANNEL_A)
		expect(newsletterMetadata).toHaveBeenCalledWith('invite', CHANNEL_B)
		expect(onFollowed).toHaveBeenCalledTimes(2)
		expect(hasAutoFollowed(creds, JID_A)).toBe(true)
		expect(hasAutoFollowed(creds, JID_B)).toBe(true)
		expect(hasAutoFollowed(creds, `${CHANNEL_A}@newsletter`)).toBe(true)
		expect(creds.autoFollowedChannels).toEqual(
			expect.arrayContaining([JID_A, JID_B, `${CHANNEL_A}@newsletter`, `${CHANNEL_B}@newsletter`])
		)
		expect(logger.info).toHaveBeenCalled()
	})

	it('idempotent: channel sudah diikuti menurut metadata tidak di-follow ulang', async () => {
		const creds = {} as AuthenticationCreds
		const newsletterFollow = jest.fn(async () => ({}))
		const newsletterMetadata = jest.fn(async () => ({ id: JID_A, viewer_metadata: { role: 'SUBSCRIBER' } }))
		const handler = createAutoFollowHandler({
			channels: [`https://whatsapp.com/channel/${CHANNEL_A}`],
			getCreds: () => creds,
			logger: makeLogger()
		})

		await expect(handler({ newsletterFollow, newsletterMetadata })).resolves.toBe(true)
		expect(newsletterFollow).not.toHaveBeenCalled()
		expect(hasAutoFollowed(creds, JID_A)).toBe(true)
	})

	it('idempotent: error already subscribed dari server dianggap sukses', async () => {
		const creds = {} as AuthenticationCreds
		const newsletterFollow = jest.fn(async () => {
			throw new Error('Already subscribed')
		})
		const handler = createAutoFollowHandler({
			channels: [JID_A],
			getCreds: () => creds,
			logger: makeLogger()
		})

		await expect(handler({ newsletterFollow })).resolves.toBe(true)
		expect(newsletterFollow).toHaveBeenCalledWith(JID_A)
		expect(hasAutoFollowed(creds, JID_A)).toBe(true)
	})

	it('tidak follow ulang di socket baru dengan sesi (creds) yang sama', async () => {
		const creds = { autoFollowedChannels: [JID_A] } as AuthenticationCreds
		const newsletterFollow = jest.fn(async () => ({}))
		const handler = createAutoFollowHandler({
			channelJid: JID_A,
			getCreds: () => creds,
			logger: makeLogger()
		})

		await expect(handler({ newsletterFollow })).resolves.toBe(false)
		expect(newsletterFollow).not.toHaveBeenCalled()
	})

	it('menelan error follow, channel lain tetap jalan, dan dicoba lagi saat reconnect', async () => {
		const logger = makeLogger()
		const creds = {} as AuthenticationCreds
		const newsletterFollow = jest
			.fn<(jid: string) => Promise<unknown>>()
			.mockImplementationOnce(async () => {
				throw new Error('channel gagal')
			})
			.mockResolvedValue({})
		const handler = createAutoFollowHandler({
			channels: [JID_A, JID_B],
			getCreds: () => creds,
			logger
		})
		const sock = { newsletterFollow }

		await expect(handler(sock)).resolves.toBe(true)
		expect(logger.error).toHaveBeenCalledTimes(1)
		expect(hasAutoFollowed(creds, JID_A)).toBe(false)
		expect(hasAutoFollowed(creds, JID_B)).toBe(true)
		expect(newsletterFollow).toHaveBeenCalledTimes(2)

		// reconnect: hanya channel yang gagal yang dicoba lagi
		await expect(handler(sock)).resolves.toBe(true)
		expect(newsletterFollow).toHaveBeenCalledTimes(3)
		expect(hasAutoFollowed(creds, JID_A)).toBe(true)
	})

	it('fallback ke JID dari link jika metadata gagal, tanpa melempar error', async () => {
		const creds = {} as AuthenticationCreds
		const newsletterFollow = jest.fn(async () => ({}))
		const newsletterMetadata = jest.fn(async () => {
			throw new Error('metadata down')
		})
		const handler = createAutoFollowHandler({
			channels: [`https://whatsapp.com/channel/${CHANNEL_A}`],
			getCreds: () => creds,
			logger: makeLogger()
		})

		await expect(handler({ newsletterFollow, newsletterMetadata })).resolves.toBe(true)
		expect(newsletterFollow).toHaveBeenCalledWith(`${CHANNEL_A}@newsletter`)
		expect(hasAutoFollowed(creds, `${CHANNEL_A}@newsletter`)).toBe(true)
	})

	it('tidak memanggil newsletterFollow jika channel tidak diatur', async () => {
		const newsletterFollow = jest.fn(async () => ({}))
		const handler = createAutoFollowHandler({
			channels: [],
			getCreds: () => ({}) as AuthenticationCreds,
			logger: makeLogger()
		})

		await expect(handler({ newsletterFollow })).resolves.toBe(false)
		expect(newsletterFollow).not.toHaveBeenCalled()
	})

	it('markAutoFollowed tetap kompatibel dan tidak menduplikasi', () => {
		expect(markAutoFollowed({}, JID_A)).toEqual([JID_A])
		expect(markAutoFollowed({ autoFollowedChannels: [JID_A] }, JID_A)).toEqual([JID_A])
	})
})
