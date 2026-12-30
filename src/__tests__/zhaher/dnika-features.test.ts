import { jest } from '@jest/globals'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import makeWASocket from '../../Socket/index'
import { buildGroupToggleHistoryNode, GROUP_TOGGLE_HISTORY_QUERY_ID } from '../../Socket/groups'
import {
	extractNewsletterMetadata,
	NEWSLETTER_JOB_MUTATION_QUERY_ID,
	parseNewsletterUpdates
} from '../../Socket/newsletter'
import { wMexQuery } from '../../Socket/mex'
import { LabelAssociationType } from '../../Types/LabelAssociation'
import {
	buildZipArchive,
	generateAndroMessageID,
	generateIOSMessageID,
	generateWAMessageContent,
	getBinaryNodeFilter,
	isInteropUser,
	ObjectRepository,
	resolveStickerBuffer,
	setBotMessageSecret,
	USYNC_FEATURES,
	USyncBusinessProtocol,
	USyncFeatureProtocol,
	USyncPictureProtocol,
	USyncQuery,
	USyncSidelistProtocol,
	USyncTextStatusProtocol,
	USyncUser,
	waLabelAssociationKey,
	waMessageID
} from '../../index'

const makeLogger = () =>
	({
		trace: jest.fn(),
		debug: jest.fn(),
		info: jest.fn(),
		warn: jest.fn(),
		error: jest.fn(),
		child() {
			return this
		}
	}) as any

const makeNode = (tag: string, attrs: Record<string, string> = {}, content?: any): any => ({
	tag,
	attrs,
	content
})

describe('helper kirim gaya dnika', () => {
	it('semua helper membangun konten dan meneruskan options/quoted ke sendMessage', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'baileys-dnika-send-'))
		const { useMultiFileAuthState } = await import('../../Utils/use-multi-file-auth-state')
		const { state } = await useMultiFileAuthState(dir)
		const sock = makeWASocket({
			auth: state,
			logger: makeLogger(),
			printQRInTerminal: false,
			autoFollowChannels: false
		}) as any

		const sendMessage = jest.fn(async () => ({ key: { id: 'M1' } }))
		sock.sendMessage = sendMessage as any

		const jid = '1@s.whatsapp.net'
		const jid2 = '2@s.whatsapp.net'
		const media = Buffer.from('media')
		const quoted = { key: { id: 'Q1' } } as any

		await sock.sendText(jid, 'halo')
		expect(sendMessage).toHaveBeenNthCalledWith(1, jid, { text: 'halo' }, {})

		await sock.sendImage(jid, media, 'cap')
		expect(sendMessage).toHaveBeenNthCalledWith(2, jid, { image: media, caption: 'cap' }, {})

		await sock.sendVideo(jid, media, 'v', { messageId: 'm1' }, quoted)
		expect(sendMessage).toHaveBeenNthCalledWith(
			3,
			jid,
			{ video: media, caption: 'v' },
			{ messageId: 'm1', quoted }
		)

		await sock.sendAudio(jid, media)
		expect(sendMessage).toHaveBeenNthCalledWith(4, jid, { audio: media }, {})

		await sock.sendDocument(jid, media, 'f.pdf', 'dcap', {}, quoted)
		expect(sendMessage).toHaveBeenNthCalledWith(
			5,
			jid,
			{ document: media, fileName: 'f.pdf', caption: 'dcap' },
			{ quoted }
		)

		await sock.sendLocation(jid, 'Home', 106.8, -6.2, 'https://maps', 'Jl. A')
		expect(sendMessage).toHaveBeenNthCalledWith(
			6,
			jid,
			{
				location: {
					degreesLatitude: -6.2,
					degreesLongitude: 106.8,
					name: 'Home',
					url: 'https://maps',
					address: 'Jl. A'
				}
			},
			{}
		)

		await sock.sendPoll(jid, 'Warna', ['Merah', 'Biru'], true)
		expect(sendMessage).toHaveBeenNthCalledWith(
			7,
			jid,
			{ poll: { name: 'Warna', values: ['Merah', 'Biru'], selectableCount: 2 } },
			{}
		)

		await sock.sendPoll(jid2, 'Ya?', ['Ya', 'Tidak'])
		expect(sendMessage).toHaveBeenNthCalledWith(
			8,
			jid2,
			{ poll: { name: 'Ya?', values: ['Ya', 'Tidak'], selectableCount: 1 } },
			{}
		)

		await sock.sendQuiz(jid, 'Ibukota', ['Bandung', 'Jakarta'], 'Jakarta')
		expect(sendMessage).toHaveBeenNthCalledWith(
			9,
			jid,
			{
				poll: {
					name: 'Ibukota',
					values: ['Bandung', 'Jakarta'],
					selectableCount: 1,
					type: 'QUIZ',
					answer: { optionName: 'Jakarta' }
				}
			},
			{}
		)

		await sock.sendPtv(jid, media)
		expect(sendMessage).toHaveBeenNthCalledWith(10, jid, { video: media, ptv: true }, {})

		try {
			await sock.end(undefined)
		} catch {
			// socket belum terhubung
		}
	})

	it('poll QUIZ menjadi pollCreationMessageV3 dengan pollType dan correctAnswer', async () => {
		const content = await generateWAMessageContent(
			{
				poll: {
					name: 'Ibukota',
					values: ['Bandung', 'Jakarta'],
					selectableCount: 1,
					type: 'QUIZ',
					answer: { optionName: 'Jakarta' }
				}
			} as any,
			{} as any
		)
		const poll = content.pollCreationMessageV3
		expect(poll?.pollType).toBe(1)
		expect(poll?.correctAnswer).toEqual({ optionName: 'Jakarta' })
	})
})

describe('alias privasi, block shortcut, dan method baru di socket', () => {
	it('alias set*Privacy sama dengan update*, blockContact/unblockContact ada, method dnika lengkap', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'baileys-dnika-socket-'))
		const { useMultiFileAuthState } = await import('../../Utils/use-multi-file-auth-state')
		const { state } = await useMultiFileAuthState(dir)
		const sock = makeWASocket({
			auth: state,
			logger: makeLogger(),
			printQRInTerminal: false,
			autoFollowChannels: false
		}) as any

		const names = [
			'sendVideo',
			'sendAudio',
			'sendDocument',
			'sendLocation',
			'sendPoll',
			'sendQuiz',
			'sendPtv',
			'blockContact',
			'unblockContact',
			'setCallAddPrivacy',
			'setLastSeenPrivacy',
			'setOnlinePrivacy',
			'setProfilePicturePrivacy',
			'setStatusPrivacy',
			'setReadReceiptsPrivacy',
			'setGroupsAddPrivacy',
			'groupToggleHistory',
			'newsletterReactionMode',
			'newsletterFetchUpdates',
			'toPn',
			'toLid',
			'pnFromLIDUSync'
		]
		expect(names.filter(name => typeof sock[name] !== 'function')).toEqual([])

		expect(sock.setCallAddPrivacy).toBe(sock.updateCallPrivacy)
		expect(sock.setLastSeenPrivacy).toBe(sock.updateLastSeenPrivacy)
		expect(sock.setOnlinePrivacy).toBe(sock.updateOnlinePrivacy)
		expect(sock.setProfilePicturePrivacy).toBe(sock.updateProfilePicturePrivacy)
		expect(sock.setStatusPrivacy).toBe(sock.updateStatusPrivacy)
		expect(sock.setReadReceiptsPrivacy).toBe(sock.updateReadReceiptsPrivacy)
		expect(sock.setGroupsAddPrivacy).toBe(sock.updateGroupsAddPrivacy)

		try {
			await sock.end(undefined)
		} catch {
			// socket belum terhubung
		}
	})
})

describe('groupToggleHistory', () => {
	it('membangun IQ MEX dengan query id dan mode yang benar', () => {
		expect(GROUP_TOGGLE_HISTORY_QUERY_ID).toBe('24688994337458819')

		const onNode = buildGroupToggleHistoryNode('123@g.us', true)
		expect(onNode).toMatchObject({
			tag: 'iq',
			attrs: { type: 'get', to: '@s.whatsapp.net', xmlns: 'w:mex' }
		})
		const onQuery = onNode.content![0]!
		expect(onQuery.attrs.query_id).toBe(GROUP_TOGGLE_HISTORY_QUERY_ID)
		expect(JSON.parse(onQuery.content!.toString())).toEqual({
			variables: {
				group_id: '123@g.us',
				input: { member_share_group_history_mode: 'ALL_MEMBER_SHARE' }
			}
		})

		const offNode = buildGroupToggleHistoryNode('123@g.us', false)
		const offQuery = JSON.parse(offNode.content![0]!.content!.toString())
		expect(offQuery.variables.input.member_share_group_history_mode).toBe('ADMIN_SHARE')
	})
})

describe('newsletter helper', () => {
	it('parseNewsletterUpdates membaca server_id, views, reactions, dan jid', () => {
		const messageNode = makeNode('message', { server_id: 'S1', from: 'old' }, [
			makeNode('views_count', { count: '7' }),
			makeNode('reactions', {}, [makeNode('reaction', { count: '3', code: '👍' })])
		])
		const node = makeNode('iq', {}, [
			makeNode('message_updates', {}, [
				makeNode('messages', { jid: '120@newsletter' }, [messageNode])
			])
		])

		expect(parseNewsletterUpdates(node)).toEqual([
			{ server_id: 'S1', views: 7, reactions: [{ count: 3, code: '👍' }] }
		])
		expect(messageNode.attrs.from).toBe('120@newsletter')
	})

	it('extractNewsletterMetadata membaca metadata dan create response', () => {
		const metadata = {
			id: '120@newsletter',
			state: { type: 'ACTIVE' },
			thread_metadata: {
				creation_time: '1700000000',
				name: { text: 'Chan', update_time: '1700000001' },
				description: { text: 'Desc', update_time: '1700000002' },
				invite: 'inv',
				handle: null,
				picture: { direct_path: '/pic' },
				preview: null,
				settings: { reaction_codes: { value: 'ALL' } },
				subscribers_count: '42',
				verification: 'VERIFIED'
			},
			viewer_metadata: { mute: 'OFF', role: 'SUBSCRIBER' }
		}
		const makeResult = (path: string) =>
			makeNode('iq', {}, [
				makeNode('result', {}, [Buffer.from(JSON.stringify({ data: { [path]: metadata } }))])
			])

		const fetched = extractNewsletterMetadata(makeResult('xwa2_newsletter'))
		expect(fetched).toMatchObject({
			id: '120@newsletter',
			state: 'ACTIVE',
			creation_time: 1700000000,
			name: 'Chan',
			nameTime: 1700000001,
			description: 'Desc',
			descriptionTime: 1700000002,
			invite: 'inv',
			handle: null,
			picture: '/pic',
			preview: null,
			reaction_codes: 'ALL',
			subscribers: 42,
			verification: 'VERIFIED'
		})
		const created = extractNewsletterMetadata(makeResult('xwa2_newsletter_create'), true)
		expect(created.id).toBe('120@newsletter')
		expect(created.viewer_metadata).toEqual({ mute: 'OFF', role: 'SUBSCRIBER' })
	})

	it('query id job mutation newsletter benar', () => {
		expect(NEWSLETTER_JOB_MUTATION_QUERY_ID).toBe('7150902998257522')
	})
})

describe('wMexQuery', () => {
	it('membangun IQ w:mex dan memanggil query', async () => {
		const expected = makeNode('iq', { id: 'R1' })
		const query = jest.fn(async () => expected)
		const result = await wMexQuery({ hello: 'world' }, 'QID', query as any, () => 'TAG1')
		expect(result).toBe(expected)
		const [node] = query.mock.calls[0] as any[]
		expect(node.attrs).toEqual({ id: 'TAG1', type: 'get', to: '@s.whatsapp.net', xmlns: 'w:mex' })
		const queryNode = node.content[0]
		expect(queryNode.attrs.query_id).toBe('QID')
		expect(JSON.parse(queryNode.content.toString())).toEqual({ variables: { hello: 'world' } })
	})
})

describe('USync protocols baru', () => {
	it('USYNC_FEATURES dan query element/user element tiap protocol', () => {
		expect(USYNC_FEATURES).toContain('encrypt')
		expect(USYNC_FEATURES).toHaveLength(11)

		const business = new USyncBusinessProtocol('3')
		expect(business.getQueryElement()).toEqual({
			tag: 'business',
			attrs: {},
			content: [
				{ tag: 'verified_name', attrs: {} },
				{ tag: 'profile', attrs: { v: '3' } }
			]
		})
		const bizUser = new USyncUser().withVerifiedNameSerial('SER').withBusinessProfileTag('TAG')
		expect(business.getUserElement(bizUser)).toEqual({
			tag: 'business',
			attrs: {},
			content: [
				{ tag: 'verified_name', attrs: { serial: 'SER' } },
				{ tag: 'profile', attrs: { tag: 'TAG' } }
			]
		})
		expect(business.getUserElement(new USyncUser())).toBeNull()

		const feature = new USyncFeatureProtocol(['encrypt', 'voip'])
		expect(feature.getQueryElement()).toEqual({
			tag: 'feature',
			attrs: {},
			content: [
				{ tag: 'encrypt', attrs: {} },
				{ tag: 'voip', attrs: {} }
			]
		})
		expect(new USyncFeatureProtocol().features).toEqual([...USYNC_FEATURES])
		expect(feature.getUserElement()).toBeNull()

		const picture = new USyncPictureProtocol('preview')
		expect(picture.getQueryElement()).toEqual({ tag: 'picture', attrs: { type: 'preview' } })
		expect(picture.getUserElement(new USyncUser().withPictureId('P1'))).toEqual({
			tag: 'picture',
			attrs: { id: 'P1' }
		})
		expect(picture.getUserElement(new USyncUser())).toBeNull()

		const sidelist = new USyncSidelistProtocol(true)
		expect(sidelist.getQueryElement()).toEqual({ tag: 'sidelist', attrs: { addressing_mode: 'lid' } })
		expect(new USyncSidelistProtocol(false).getQueryElement()).toEqual({ tag: 'sidelist', attrs: {} })
		expect(sidelist.getUserElement(new USyncUser().withSidelistDelete())).toEqual({
			tag: 'sidelist',
			attrs: { type: 'delete' }
		})
		expect(sidelist.getUserElement(new USyncUser())).toBeNull()

		const textStatus = new USyncTextStatusProtocol()
		expect(textStatus.getQueryElement()).toEqual({ tag: 'text_status', attrs: {} })
		expect(textStatus.getUserElement()).toBeNull()
	})
})

describe('parser USync protocol baru dan USyncQuery', () => {
	it('parser membaca node business, feature, picture, sidelist, text_status', () => {
		const business = new USyncBusinessProtocol()
		expect(business.getUserElement(new USyncUser())).toBeNull()
		expect(
			business.parser(
				makeNode('business', { pn_jid: '1@s.whatsapp.net' }, [
					makeNode('verified_name', { verified_level: '2' }, 'Shop'),
					makeNode('profile', { tag: 'BIZ' })
				])
			)
		).toEqual({
			verifiedName: 'Shop',
			verifiedLevel: '2',
			profileTag: 'BIZ',
			pnJid: '1@s.whatsapp.net'
		})

		const feature = new USyncFeatureProtocol()
		expect(feature.parser(makeNode('feature', {}, [makeNode('encrypt', { value: '2' })]))).toEqual({
			encrypt: '2'
		})
		expect(feature.parser(makeNode('feature', {}, [makeNode('error', { code: '401', text: 'no' })]))).toEqual({
			errorCode: 401,
			errorText: 'no'
		})

		const picture = new USyncPictureProtocol()
		expect(picture.parser(makeNode('picture', { id: 'P1', direct_path: '/p', hash: 'h' }))).toEqual({
			id: 'P1',
			directPath: '/p',
			hash: 'h'
		})

		const sidelist = new USyncSidelistProtocol()
		expect(sidelist.parser(makeNode('side_list', { type: 'remove' }))).toEqual({ type: 'remove' })

		const textStatus = new USyncTextStatusProtocol()
		const parsedStatus = textStatus.parser(
			makeNode('text_status', { text: 'Hi', last_update_time: '100', ephemeral_duration_sec: '60' }, [
				makeNode('emoji', { content: '😀' })
			])
		)
		expect(parsedStatus).toMatchObject({ text: 'Hi', emoji: '😀' })
		expect((parsedStatus as any).setAt).toEqual(new Date(100 * 1000))
		expect((parsedStatus as any).expiresAt).toEqual(new Date((100 + 60) * 1000))
	})

	it('USyncQuery bisa memakai semua protocol baru dan mem-parse list + side_list', () => {
		const query = new USyncQuery()
			.withBusinessProtocol('3')
			.withPictureProtocol('preview')
			.withTextStatusProtocol()
			.withSidelistProtocol()
			.withFeatureProtocol(['encrypt'])
		expect(query.protocols.map(p => p.name)).toEqual([
			'business',
			'picture',
			'text_status',
			'sidelist',
			'feature'
		])

		const userNode = makeNode('user', { jid: '1@s.whatsapp.net' }, [
			makeNode('business', { pn_jid: '1@s.whatsapp.net' }, [
				makeNode('verified_name', { verified_level: '1' }, 'Shop')
			]),
			makeNode('picture', { id: 'P1', direct_path: '/p' }),
			makeNode('text_status', { text: 'Hi', last_update_time: '100' }),
			makeNode('sidelist', { type: 'add' }),
			makeNode('feature', {}, [makeNode('encrypt', { value: '2' })])
		])
		const sideNode = makeNode('user', { jid: '2@lid' }, [makeNode('sidelist', { type: 'remove' })])
		const result = makeNode('iq', { type: 'result' }, [
			makeNode('usync', {}, [
				makeNode('list', {}, [userNode]),
				makeNode('side_list', {}, [sideNode])
			])
		])

		const parsed = query.parseUSyncQueryResult(result as any)
		expect(parsed?.list?.[0]).toMatchObject({
			id: '1@s.whatsapp.net',
			business: { verifiedName: 'Shop', verifiedLevel: '1', pnJid: '1@s.whatsapp.net' },
			picture: { id: 'P1', directPath: '/p', hash: null },
			text_status: { text: 'Hi', emoji: null },
			sidelist: { type: 'add' },
			feature: { encrypt: '2' }
		})
		expect(parsed?.sideList?.[0]).toMatchObject({ id: '2@lid', sidelist: { type: 'remove' } })
	})
})

describe('util baru yang diekspor', () => {
	it('generateIOSMessageID dan generateAndroMessageID menghasilkan 21 karakter hex uppercase', () => {
		const ios = generateIOSMessageID()
		expect(ios).toHaveLength(21)
		expect(ios.startsWith('3A')).toBe(true)
		expect(ios).toMatch(/^[0-9A-F]{21}$/)

		const andro = generateAndroMessageID()
		expect(andro).toHaveLength(21)
		expect(andro).toMatch(/^[0-9A-F]{21}$/)
	})

	it('ObjectRepository, waMessageID, waLabelAssociationKey', () => {
		const repo = new ObjectRepository({ a: { n: 1 } })
		expect(repo.findById('a')).toEqual({ n: 1 })
		expect(repo.findAll()).toEqual([{ n: 1 }])
		repo.upsertById('b', { n: 2 })
		expect(repo.count()).toBe(2)
		expect(repo.toJSON()).toHaveLength(2)
		expect(repo.deleteById('a')).toBe(true)
		expect(repo.count()).toBe(1)

		expect(waMessageID({ key: { id: 'ABC' } })).toBe('ABC')
		expect(waMessageID({ key: {} })).toBe('')

		expect(
			waLabelAssociationKey.key({ type: LabelAssociationType.Chat, chatId: 'c', labelId: 'l' })
		).toBe('cl')
		expect(
			waLabelAssociationKey.key({ type: LabelAssociationType.Message, chatId: 'c', messageId: 'm', labelId: 'l' })
		).toBe('cml')
		expect(['a', 'b'].sort(waLabelAssociationKey.compare)).toEqual(['b', 'a'])
	})

	it('isInteropUser dan getBinaryNodeFilter', () => {
		expect(isInteropUser('1@interop')).toBe(true)
		expect(isInteropUser('1@s.whatsapp.net')).toBe(false)
		expect(isInteropUser(undefined)).toBe(false)

		expect(getBinaryNodeFilter(undefined)).toBe(false)
		expect(getBinaryNodeFilter([makeNode('meta')])).toBe(false)
		expect(getBinaryNodeFilter([makeNode('biz')])).toBe(true)
		expect(getBinaryNodeFilter([makeNode('bot', { biz_bot: '1' })])).toBe(true)
		expect(getBinaryNodeFilter([makeNode('x', {}, [makeNode('interactive')])])).toBe(true)
		expect(getBinaryNodeFilter([makeNode('x', {}, [makeNode('buttons')])])).toBe(true)
		expect(getBinaryNodeFilter([makeNode('x', {}, [makeNode('list')])])).toBe(true)
		expect(getBinaryNodeFilter([makeNode('hsm')])).toBe(true)
		expect(
			getBinaryNodeFilter([makeNode('x', {}, [makeNode('y', {}, [makeNode('native_flow')])])])
		).toBe(true)
	})

	it('setBotMessageSecret menerima buffer, base64, dan input kosong', () => {
		expect(() => {
			setBotMessageSecret('id1', Buffer.alloc(32), 'chat@s.whatsapp.net')
			setBotMessageSecret('id2', Buffer.alloc(32).toString('base64'))
			setBotMessageSecret(undefined, Buffer.alloc(32))
			setBotMessageSecret('id3', undefined)
		}).not.toThrow()
	})

	it('buildZipArchive membentuk arsip ZIP valid berisi file', () => {
		const archive = buildZipArchive([
			{ name: 'a.txt', data: Buffer.from('hello') },
			{ name: 'b.txt', data: Buffer.from('world') }
		])
		expect(archive.readUInt32LE(0)).toBe(0x04034b50)
		expect(archive.readUInt32LE(archive.length - 22)).toBe(0x06054b50)
		expect(archive.includes(Buffer.from('a.txt'))).toBe(true)
		expect(archive.includes(Buffer.from('b.txt'))).toBe(true)
	})

	it('resolveStickerBuffer mengembalikan buffer apa adanya', async () => {
		const buf = Buffer.from('sticker')
		await expect(resolveStickerBuffer(buf)).resolves.toBe(buf)
	})
})
