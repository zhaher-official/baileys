import { jest } from '@jest/globals'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import makeWASocket from '../../Socket/index'
import { makeInteropSocket, INTEROP_MEX_QUERY_IDS } from '../../Socket/interop'
import { imup, detectLuxuMessageType } from '../../Socket/luxu'
import { buildAlbumChildContent, buildAlbumPayload, makeMessageBuilderSocket } from '../../Socket/message-builder'
import { makePasskeySocket, PASSKEY_MEX_IDS } from '../../Socket/passkey'
import { makePrivacySocket, PRIVACY_MEX_IDS } from '../../Socket/privacy'
import { makeUsernameSocket, USERNAME_QUERY_IDS } from '../../Socket/username'
import {
	buildRichMessageContent,
	generateRichMessageContent,
	generateUnifiedResponseContent,
	captureUnifiedResponse,
	tokenizeCode,
	CodeHighlightType,
	RichSubMessageType
} from '../../Utils'
import {
	isLikelyVideoBuffer,
	makeSticker,
	writeExifToWebp
} from '../../Utils/sticker'
import { selectGroupMemberJids } from '../../Utils/member-targets'
import { useMultiFileAuthState } from '../../Utils/use-multi-file-auth-state'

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

const mexOk = (dataPath: string, data: unknown) => ({
	tag: 'iq',
	attrs: {},
	content: [
		{
			tag: 'result',
			attrs: {},
			content: Buffer.from(JSON.stringify({ data: { [dataPath]: data } }))
		}
	]
})

const MEX_PATHS = [
	'xwa2_fetch_wa_users',
	'xwa2_privacy_feature_update',
	'xwa2_privacy_contact_list_update',
	'xwa2_privacy_contact_list',
	'xwa2_text_status_update',
	'xwa2_text_status_list',
	'xwa2_update_user_status',
	'xwa2_fetch_user_picture_info',
	'xwa2_profile_picture_mutation',
	'xwa2_account_login',
	'xwa2_account_logout',
	'xwa2_add_multi_account_link',
	'xwa2_add_trusted_device',
	'xwa2_get_trusted_devices',
	'xwa2_untrust_trusted_device',
	'xwa2_delete_trusted_device',
	'xwa2_multi_account_revoke',
	'xwa2_mobile_config_fetch',
	'xwa2_notify_push_name',
	'xwa2_linked_profiles_set',
	'xwa2_linked_profiles_remove',
	'xwa2_linked_profiles_update',
	'xwa2_migrate_blocklist_lid',
	'xwa2_qr_code_scan',
	'xwa2_interop_group_create',
	'xwa2_interop_group_leave',
	'xwa2_interop_add_participants_to_group',
	'xwa2_interop_group_query_by_id',
	'xwa2_interop_privacy_setting_update',
	'xwa2_interop_privacy_setting_with_contact_list_update',
	'xwa2_passkey_exist_response',
	'xwa2_passkey_list_exist_response',
	'xwa2_passkey_request_challenge',
	'xwa2_passkey_verify_challenge',
	'xwa2_passkey_delete',
	'xwa2_reg_passkey_start_register',
	'xwa2_reg_passkey_finish_register',
	'xwa2_reg_passkey_enable',
	'xwa2_reg_passkey_disable',
	'xwa2_reg_passkey_clear',
	'xwa2_reg_passkey_update_client_encryption_status',
	'xwa2_payments_passkey_has_credential',
	'xwa2_payments_passkey_enroll_challenge',
	'xwa2_payments_passkey_enroll_verify',
	'xwa2_payments_passkey_register_finish',
	'xwa2_payments_passkey_auth_challenge',
	'xwa2_payments_passkey_toggle_on',
	'xwa2_payments_passkey_toggle_off',
	'xwa2_payments_passkey_toggle_challenge',
	'xwa2_payments_passkey_toggle_cleanup',
	'xwa2_payments_passkey_cleanup',
	'xwa2_username_check',
	'xwa2_username_check_multi',
	'xwa2_username_set',
	'xwa2_username_delete',
	'xwa2_username_get',
	'xwa2_username_get_recommendations',
	'xwa2_username_pin_set'
]

const mexAny = (overrides: Record<string, unknown> = {}) => ({
	tag: 'iq',
	attrs: {},
	content: [
		{
			tag: 'result',
			attrs: {},
			content: Buffer.from(
				JSON.stringify({
					data: Object.fromEntries(MEX_PATHS.map(path => [path, overrides[path] ?? { ok: true }]))
				})
			)
		}
	]
})

const findQueryNode = (node: any) => {
	const query = node.content?.find((c: any) => c.tag === 'query')
	const variables = JSON.parse(Buffer.from(query.content).toString('utf-8')).variables
	return { queryId: query.attrs.query_id, variables }
}

describe('privacy socket', () => {
	it('mengirim MEX privacy settings, status, foto profil, multi-account, dan trusted device', async () => {
		const query = jest.fn(async (node: any) => {
			const { queryId } = findQueryNode(node)
			if (queryId === PRIVACY_MEX_IDS.GET_SETTINGS) return mexOk('xwa2_fetch_wa_users', [{ jid: 'a@s.whatsapp.net' }])
			if (queryId === PRIVACY_MEX_IDS.SET_SETTING) return mexOk('xwa2_privacy_feature_update', { ok: true })
			if (queryId === PRIVACY_MEX_IDS.UPDATE_TEXT_STATUS) return mexOk('xwa2_text_status_update', { ok: true })
			if (queryId === PRIVACY_MEX_IDS.GET_TEXT_STATUS_LIST) return mexOk('xwa2_text_status_list', [])
			if (queryId === PRIVACY_MEX_IDS.GET_TRUSTED_DEVICES) return mexOk('xwa2_get_trusted_devices', [])
			return mexAny()
		})
		const privacy = makePrivacySocket({ query, generateMessageTag: () => '1' }) as any

		await expect(privacy.getPrivacySettings('me@s.whatsapp.net')).resolves.toEqual([{ jid: 'a@s.whatsapp.net' }])
		await expect(privacy.setPrivacySetting('LAST_SEEN', 'CONTACTS')).resolves.toEqual({ ok: true })
		await privacy.updateTextStatus('Halo', '😀')
		await privacy.getTextStatusList(['a@s.whatsapp.net'], 123)
		await privacy.updateUserStatus('available')
		await privacy.fetchUserPictureInfo('a@s.whatsapp.net')
		await privacy.setProfilePictureMex('base64')
		await privacy.accountLogin('628123')
		await privacy.accountLogout('628123', true)
		await privacy.addMultiAccountLink('628123')
		await privacy.addTrustedDevice('dev1', 'Laptop')
		await expect(privacy.getTrustedDevices()).resolves.toEqual([])
		await privacy.untrustTrustedDevice('dev1')
		await privacy.deleteTrustedDevice('dev1')
		await privacy.revokeMultiAccount('other@s.whatsapp.net')
		await privacy.updatePrivacyContactList('LAST_SEEN', 'CONTACTS', ['a@s.whatsapp.net'])
		await privacy.getPrivacyContactList('LAST_SEEN', 'CONTACTS')

		const ids = query.mock.calls.map(([node]: any) => findQueryNode(node))
		const textCall = ids.find((c: any) => c.queryId === PRIVACY_MEX_IDS.UPDATE_TEXT_STATUS)
		expect(textCall?.variables).toEqual({ text_status_input: { text: 'Halo', emoji: { content: '😀' } } })
		const contactCall = ids.find((c: any) => c.queryId === PRIVACY_MEX_IDS.UPDATE_CONTACT_LIST)
		expect(contactCall?.variables.contacts).toEqual([{ jid: 'a@s.whatsapp.net' }])
		expect(privacy.PRIVACY_MEX_IDS.GET_SETTINGS).toBe(PRIVACY_MEX_IDS.GET_SETTINGS)
	})
})

describe('interop socket', () => {
	const makeNode = (tag: string, attrs: Record<string, string> = {}, content?: any) => ({
		tag,
		attrs,
		content
	})

	it('membaca integrator, resolve user, dan memanggil query MEX grup/privacy interop', async () => {
		const query = jest.fn(async (node: any) => {
			if (node.attrs.xmlns === 'w:interop' && node.attrs.type === 'get') {
				if (node.content?.[0]?.tag === 'integrator') {
					return makeNode('iq', {}, [
						makeNode('integrator_list', { opted_in: 'false' }, [
							makeNode('integrator', {
								id: '12',
								name: 'BirdyChat',
								status: 'active',
								identifier_type: 'email'
							}, [makeNode('features', { group_messaging: 'true' })])
						])
					])
				}
				if (node.content?.[0]?.tag === 'users') {
					return makeNode('iq', {}, [makeNode('users', {}, [
						makeNode('user', {
							jid: '1@interop',
							external_id: 'ext1',
							normalized_external_id: 'ext1',
							integrator_id: '12'
						})
					])])
				}
				if (node.content?.[0]?.tag === 'reachability_settings') {
					return makeNode('iq', {}, [makeNode('reachability_settings', { enabled: 'true' }, [
						makeNode('user', { external_id: 'ext1', integrator_id: '12', jid: '1@interop' })
					])])
				}
				if (node.content?.[0]?.tag === 'privacy') {
					return makeNode('iq', {}, [makeNode('privacy', {}, [
						makeNode('user', { result: 'allowed' })
					])])
				}
			}
			if (node.content?.[0]?.tag === 'query') {
				return mexAny({ xwa2_interop_group_create: { id: 'g1' } })
			}
			return makeNode('iq', {})
		})
		const logger = makeLogger()
		const signalRepository = { deleteSession: jest.fn(async () => {}) }
		const interop = makeInteropSocket({
			query,
			generateMessageTag: () => '9',
			logger,
			signalRepository
		}) as any

		const integrators = await interop.fetchIntegrators()
		expect(integrators[0]).toMatchObject({ id: 12, name: 'BirdyChat', optedIn: false, features: { groupMessaging: true } })
		await expect(interop.resolveInteropUsers([{ externalId: 'ext1', integratorId: 12 }])).resolves.toEqual([
			{ jid: '1@interop', externalId: 'ext1', normalizedExternalId: 'ext1', integratorId: 12 }
		])
		await expect(interop.resolveInteropUsers([])).resolves.toEqual([])
		await expect(interop.resolveInteropUsers(new Array(257).fill({ externalId: 'x', integratorId: 1 }))).rejects.toThrow(/max 256/)
		await expect(interop.getReachabilitySettings()).resolves.toEqual({
			enabled: 'true',
			users: [{ externalId: 'ext1', integratorId: 12, jid: '1@interop' }]
		})
		await expect(interop.getInteropGroupAddPrivacy('1@interop', 12)).resolves.toBe(true)
		await expect(interop.createInteropGroup(['1@interop'])).resolves.toEqual({ id: 'g1' })
		await interop.leaveInteropGroup(['123@g.us'])
		await interop.addParticipantsToInteropGroup('123@g.us', ['1@interop'])
		await interop.queryInteropGroupInfo('123@g.us')
		await interop.updateInteropPrivacySetting('LAST_SEEN', 'CONTACTS')
		await interop.updateInteropPrivacySettingWithContactList('LAST_SEEN', 'CONTACTS', [{ jid: '1@interop' }], 'ALLOWLIST')
		expect(INTEROP_MEX_QUERY_IDS.CREATE_GROUP).toBe('25726817620301611')
		const createCall = query.mock.calls
			.map(([node]: any) => node)
			.filter((node: any) => node.content?.[0]?.tag === 'query')
			.map((node: any) => findQueryNode(node))
			.find((c: any) => c.queryId === INTEROP_MEX_QUERY_IDS.CREATE_GROUP)
		expect(createCall?.variables).toEqual({ input: { participants: [{ jid: '1@interop' }] } })
		await interop.resetInteropSession('1@interop')
		expect(signalRepository.deleteSession).toHaveBeenCalledWith(['1@interop'])
	})
})

describe('passkey socket', () => {
	it('memanggil semua MEX passkey dengan query id dan data path yang benar', async () => {
		const query = jest.fn(async () => mexAny())
		const passkey = makePasskeySocket({ query, generateMessageTag: () => '2' }) as any

		await passkey.passkeyExists()
		await passkey.passkeyListExists()
		await passkey.passkeyRequestChallenge()
		await passkey.passkeyVerifyChallenge('cred', 'auth', 'client', 'sig')
		await passkey.passkeyDelete('cred')
		await passkey.regPasskeyStart()
		await passkey.regPasskeyFinish('cred', 'att', 'client')
		await passkey.regPasskeyEnable()
		await passkey.regPasskeyDisable()
		await passkey.regPasskeyClear()
		await passkey.regPasskeyUpdateEncryptionStatus(true)
		await passkey.paymentsPasskeyHasCredential()
		await passkey.paymentsPasskeyEnrollChallenge()
		await passkey.paymentsPasskeyEnrollVerify('cred', 'att', 'client')
		await passkey.paymentsPasskeyRegisterFinish('cred', 'att', 'client')
		await passkey.paymentsPasskeyAuthChallenge('cred')
		await passkey.paymentsPasskeyToggleOn()
		await passkey.paymentsPasskeyToggleOff()
		await passkey.paymentsPasskeyToggleChallenge('cred')
		await passkey.paymentsPasskeyToggleCleanup()
		await passkey.paymentsPasskeyCleanup()

		const ids = query.mock.calls.map(([node]: any) => findQueryNode(node).queryId)
		expect(ids).toHaveLength(21)
		expect(ids[0]).toBe(PASSKEY_MEX_IDS.PASSKEY_EXIST)
		expect(ids[20]).toBe(PASSKEY_MEX_IDS.PAYMENTS_PASSKEY_CLEANUP)
		const verify = query.mock.calls
			.map(([node]: any) => findQueryNode(node))
			.find((c: any) => c.queryId === PASSKEY_MEX_IDS.PASSKEY_VERIFY_CHALLENGE)
		expect(verify?.variables).toEqual({
			credential_id: 'cred',
			authenticator_data: 'auth',
			client_data_json: 'client',
			signature: 'sig'
		})
	})
})

describe('username socket', () => {
	it('check, set, delete, get, pin, multi, rekomendasi, USync, dan konversi LID', async () => {
		const query = jest.fn(async (node: any) => {
			const { queryId, variables } = findQueryNode(node)
			if (queryId === USERNAME_QUERY_IDS.CHECK) {
				return mexOk('xwa2_username_check', {
					result: variables.username === 'free' ? 'SUCCESS' : 'INVALID',
					suggestions: ['free1'],
					rejection_reasons: ['TAKEN'],
					suggestions_eligible: true
				})
			}
			if (queryId === USERNAME_QUERY_IDS.GET) return mexOk('xwa2_username_get', { username: 'zhaher' })
			return mexAny({ xwa2_username_get_recommendations: { suggestions: ['zhaher'] } })
		})
		const executeUSyncQuery = jest.fn(async (q: any) => {
			if (q.protocols[0]?.name === 'contact') {
				return { list: [{ id: '1@s.whatsapp.net', contact: true }] }
			}
			return { list: [{ id: '1@s.whatsapp.net', username: 'zhaher' }] }
		})
		const lidMapping = {
			getLIDForPN: jest.fn(async () => '999@lid'),
			getPNForLID: jest.fn(async () => '628123@s.whatsapp.net')
		}
		const username = makeUsernameSocket({
			query,
			generateMessageTag: () => '3',
			executeUSyncQuery,
			signalRepository: { lidMapping }
		}) as any

		await expect(username.checkUsername('free')).resolves.toEqual({ available: true, username: 'free' })
		await expect(username.checkUsername('taken')).resolves.toMatchObject({
			available: false,
			suggestions: ['free1'],
			rejectionReasons: ['TAKEN']
		})
		await username.checkUsernameMulti(['a', 'b'])
		await username.setUsername('zhaher', { source: 'USER_INPUT' })
		await username.deleteUsername()
		await expect(username.getMyUsername()).resolves.toBe('zhaher')
		await username.getUsernameRecommendations('FB')
		await username.setUsernamePin('1234')
		await expect(username.findUserByUsername('zhaher', '1234')).resolves.toEqual({
			jid: '1@s.whatsapp.net',
			contact: true
		})
		await expect(username.fetchContactUsernames('1@s.whatsapp.net')).resolves.toEqual([
			{ id: '1@s.whatsapp.net', username: 'zhaher' }
		])
		await expect(username.fetchUsername('1@s.whatsapp.net')).resolves.toBe('zhaher')
		await expect(username.phoneToLid('628123')).resolves.toBe('999@lid')
		await expect(username.lidToPhone('999@lid')).resolves.toBe('628123@s.whatsapp.net')
		expect(lidMapping.getLIDForPN).toHaveBeenCalledWith('628123@s.whatsapp.net', { useUSync: false })
		expect(query).toHaveBeenCalled()
	})
})

describe('message builder socket', () => {
	const makeSock = () => {
		const relayMessage = jest.fn(async () => 'RELAY_ID')
		const sendMessage = jest.fn(async (jid: string, content: any) => ({
			key: { id: 'POLL_1', remoteJid: jid, fromMe: true },
			message: content
		}))
		const groupMetadata = jest.fn(async () => ({
			participants: [
				{ id: 'owner@s.whatsapp.net', admin: 'superadmin' },
				{ id: 'admin@s.whatsapp.net', admin: 'admin' },
				{ id: 'm1@s.whatsapp.net', admin: null },
				{ id: 'm2@s.whatsapp.net' },
				{ id: 'me@s.whatsapp.net', admin: null }
			]
		}))
		const sock = makeMessageBuilderSocket({
			relayMessage,
			sendMessage,
			waUploadToServer: jest.fn(),
			groupMetadata,
			authState: { creds: { me: { id: 'me@s.whatsapp.net' } } },
			user: { id: 'me@s.whatsapp.net' },
			logger: makeLogger()
		}) as any
		return { sock, relayMessage, sendMessage }
	}

	it('payload album dan child message punya struktur yang benar', () => {
		expect(
			buildAlbumPayload(['a.jpg', 'b.mp4', 'c.png'], { stanzaId: 'q1' })
		).toEqual({ expectedImageCount: 2, expectedVideoCount: 1, contextInfo: { stanzaId: 'q1' } })
		const child = buildAlbumChildContent('imageMessage', { url: 'x' }, { id: 'PARENT' })
		expect(child.associatedChildMessage.message.messageContextInfo.messageAssociation).toMatchObject({
			associationType: 1,
			parentMessageKey: { id: 'PARENT' }
		})
		expect(child.associatedChildMessage.message.imageMessage).toEqual({ url: 'x' })
	})

	it('sendJsonMessage, album kosong, tombol, list, carousel, vCard, forward, broadcast', async () => {
		const { sock, relayMessage, sendMessage } = makeSock()
		await sock.sendJsonMessage('1@s.whatsapp.net', { conversation: 'halo' })
		expect(relayMessage).toHaveBeenCalledWith(
			'1@s.whatsapp.net',
			expect.objectContaining({ conversation: 'halo' }),
			expect.objectContaining({ messageId: expect.any(String) })
		)
		const keys = await sock.sendAlbumMessage('1@s.whatsapp.net', [])
		expect(keys.album).toMatchObject({ id: 'RELAY_ID', remoteJid: '1@s.whatsapp.net', fromMe: true })
		await sock.sendButtonsMessage('1@s.whatsapp.net', {
			text: 'pilih',
			buttons: [{ id: 'yes', text: 'Ya' }]
		})
		await sock.sendListMessage('1@s.whatsapp.net', {
			text: 'menu',
			sections: [{ title: 'A', rows: [{ title: 'satu', id: '1' }] }]
		})
		await sock.sendCarouselMessage('1@s.whatsapp.net', {
			text: 'kartu',
			cards: [{ title: 'C1', body: 'isi', buttons: [{ id: 'b', text: 'B' }] }]
		})
		await sock.sendVCard('1@s.whatsapp.net', { name: 'Budi', phone: '628123' })
		expect(sendMessage).toHaveBeenCalledWith(
			'1@s.whatsapp.net',
			expect.objectContaining({
				contacts: {
					contacts: [expect.objectContaining({ displayName: 'Budi', vcard: expect.stringContaining('waid=628123') })]
				}
			}),
			{}
		)
		await sock.forwardMessage('1@s.whatsapp.net', { key: { id: 'x' }, message: { conversation: 'a' } })
		const poll = await sock.sendActionPoll('1@s.whatsapp.net', 'Pilih', [
			{ vote: 'A', action: 'act-a' },
			{ vote: 'B', action: 'act-b' }
		])
		expect(sock.resolvePollAction(poll.key.id, 'B')).toBe('act-b')
		expect(sock.resolvePollAction(poll.key.id, 'C')).toBeUndefined()

		sendMessage.mockImplementationOnce(async () => {
			throw new Error('gagal')
		})
		const results = await sock.broadcastMessage(['a@s.whatsapp.net', 'b@s.whatsapp.net'], { text: 'hi' })
		expect(results).toHaveLength(2)
		expect(results[0].ok).toBe(false)
		expect(results[1].ok).toBe(true)
	})

	it('rich message, table/list/code/latex, unified response, dan sendMessageMembers', async () => {
		const { sock, relayMessage } = makeSock()
		const rich = await sock.sendRichMessage('1@s.whatsapp.net', { unifiedResponse: { a: 1 } })
		expect(rich.message.botForwardedMessage.message.richResponseMessage.messageType).toBe(1)
		expect(relayMessage).toHaveBeenCalled()
		await sock.sendRichMessage('1@s.whatsapp.net', [{ messageType: 2, messageText: 'hi' }])
		await sock.sendTable('1@s.whatsapp.net', 'Judul', ['A', 'B'], [['1', '2']])
		await sock.sendList('1@s.whatsapp.net', 'Daftar', ['satu', 'dua'])
		await sock.sendCodeBlock('1@s.whatsapp.net', 'const a = 1', undefined, { language: 'javascript' })
		await sock.sendLatex('1@s.whatsapp.net', undefined, {
			text: 'x',
			expressions: [{ latexExpression: 'x^2', url: 'u', width: 10, height: 10 }]
		})
		const captured = {
			unifiedResponse: { data: 'abc' },
			submessages: [{ messageType: 2, messageText: 'hi' }],
			contextInfo: {}
		}
		const unified = await sock.sendUnifiedResponse('1@s.whatsapp.net', undefined, captured)
		expect(unified.message.botForwardedMessage.message.richResponseMessage.unifiedResponse).toEqual({ data: 'abc' })
		expect(sock.captureUnifiedResponse(unified.message)).toEqual({
			unifiedResponse: { data: 'abc' },
			submessages: [{ messageType: 2, messageText: 'hi' }],
			contextInfo: expect.any(Object)
		})

		relayMessage.mockClear()
		const result = await sock.sendMessageMembers(
			'123@g.us',
			{ conversation: 'broadcast' },
			{ delayMs: 0, onlyMember: true }
		)
		const parsed = JSON.parse(result)
		expect(parsed.members_total).toBe(2)
		expect(relayMessage).toHaveBeenCalledTimes(2)
		const jids = relayMessage.mock.calls.map((call: any[]) => call[0])
		expect(jids).toEqual(['m1@s.whatsapp.net', 'm2@s.whatsapp.net'])
		await expect(sock.sendMessageMembers('1@s.whatsapp.net', { conversation: 'x' }, { delayMs: 0 })).rejects.toThrow(
			/@g\.us/
		)
		expect(selectGroupMemberJids([{ id: 'a@s.whatsapp.net' }], 'a@s.whatsapp.net')).toEqual([])
	})
})

describe('rich message dan message composer', () => {
	it('buildRichMessageContent membungkus payload dan base64 JSON round-trip', () => {
		const msg = buildRichMessageContent({
			unifiedResponse: { a: 1 },
			submessages: [{ messageText: 'hi' }],
			contextInfo: { isForwarded: true, forwardOrigin: 99 },
			originalRecipientMetadata: { jid: 'x' }
		})
		const rich = (msg as any).botForwardedMessage.message.richResponseMessage
		expect(rich.messageType).toBe(1)
		expect(rich.contextInfo.forwardOrigin).toBe(4)
		expect(rich.contextInfo.isForwarded).toBe(true)
		expect(rich.contextInfo.forwardedAiBotMessageInfo).toEqual({ botJid: '0@bot' })
		expect(JSON.parse(Buffer.from(rich.unifiedResponse, 'base64').toString())).toEqual({ a: 1 })
		expect(JSON.parse(Buffer.from(rich.originalRecipientMetadata, 'base64').toString())).toEqual({ jid: 'x' })
		expect((buildRichMessageContent({}) as any).botForwardedMessage.message.richResponseMessage).not.toHaveProperty(
			'unifiedResponse'
		)
	})

	it('tokenizeCode, generateRichMessageContent, capture/send unified response', () => {
		const blocks = tokenizeCode('const x = 42 // note', 'javascript')
		expect(blocks.some(b => b.highlightType === CodeHighlightType.KEYWORD && b.codeContent.includes('const'))).toBe(true)
		expect(blocks.some(b => b.highlightType === CodeHighlightType.NUMBER)).toBe(true)
		expect(blocks.some(b => b.highlightType === CodeHighlightType.COMMENT)).toBe(true)
		const generated = generateRichMessageContent(
			[{ messageType: RichSubMessageType.TEXT, messageText: 'halo' }],
			{ key: { id: 'q1', remoteJid: '1@s.whatsapp.net' }, message: { conversation: 'q' } },
			{ mentions: ['1@s.whatsapp.net'] }
		)
		const rich = (generated.message as any).botForwardedMessage.message.richResponseMessage
		expect(rich.contextInfo.mentions ?? rich.contextInfo.mentionedJid).toEqual(['1@s.whatsapp.net'])
		expect(rich.contextInfo.stanzaId).toBe('q1')
		const captured = captureUnifiedResponse({
			botForwardedMessage: {
				message: {
					richResponseMessage: {
						unifiedResponse: { data: 'xyz' },
						submessages: [],
						contextInfo: {}
					}
				}
			}
		})
		expect(captured?.unifiedResponse).toEqual({ data: 'xyz' })
		expect(captureUnifiedResponse(null)).toBeNull()
		const unified = generateUnifiedResponseContent(undefined, captured!)
		expect((unified.message as any).botForwardedMessage.message.richResponseMessage.unifiedResponse).toEqual({
			data: 'xyz'
		})
	})
})

describe('luxu / imup', () => {
	const makeImup = () => {
		const relayMessage = jest.fn(async () => 'ID')
		const generateWAMessageFromContent = jest.fn((jid: string, content: any) => ({
			key: { id: 'M1', remoteJid: jid },
			message: content
		}))
		const generateWAMessage = jest.fn(async (jid: string, content: any) => ({
			key: { id: 'C1', remoteJid: jid },
			message: { ...content }
		}))
		const generateWAMessageContent = jest.fn(async () => ({ imageMessage: { url: 'img' } }))
		const handler = new imup(
			{ generateWAMessageFromContent, generateWAMessage, generateWAMessageContent },
			jest.fn(),
			relayMessage
		)
		return { handler, relayMessage, generateWAMessageFromContent }
	}

	it('detectType mendeteksi semua tipe pesan khusus', () => {
		expect(detectLuxuMessageType({ requestPaymentMessage: {} })).toBe('PAYMENT')
		expect(detectLuxuMessageType({ productMessage: {} })).toBe('PRODUCT')
		expect(detectLuxuMessageType({ albumMessage: [] })).toBe('ALBUM')
		expect(detectLuxuMessageType({ eventMessage: {} })).toBe('EVENT')
		expect(detectLuxuMessageType({ pollResultMessage: {} })).toBe('POLL_RESULT')
		expect(detectLuxuMessageType({ orderMessage: {} })).toBe('ORDER')
		expect(detectLuxuMessageType({ groupStatus: {} })).toBe('GROUP_STATUS')
		expect(detectLuxuMessageType({ groupLabel: {} })).toBe('GROUP_LABEL')
		expect(detectLuxuMessageType({ text: 'biasa' })).toBeNull()
	})

	it('handlePayment, handleAlbum, handleOrder, group story, dan group label', async () => {
		const { handler, relayMessage } = makeImup()
		const payment = await handler.handlePayment(
			{ requestPaymentMessage: { amount: 1000, currency: 'IDR', note: 'bayar' } },
			{ key: { id: 'q' }, message: { conversation: 'q' } }
		)
		expect(Number(payment.requestPaymentMessage.amount1000)).toBe(1000)
		expect(payment.requestPaymentMessage.currencyCodeIso4217).toBe('IDR')
		expect(payment.requestPaymentMessage.requestFrom).toBe('0@s.whatsapp.net')

		const album = await handler.handleAlbum(
			{ albumMessage: [{ image: { url: 'a.jpg' } }, { video: { url: 'b.mp4' } }] },
			'1@s.whatsapp.net'
		)
		expect((album.message as any).albumMessage).toMatchObject({ expectedImageCount: 1, expectedVideoCount: 1 })
		expect(relayMessage).toHaveBeenCalledTimes(3)
		const containerCall = relayMessage.mock.calls[0] as any[]
		expect(containerCall[1].albumMessage).toMatchObject({ expectedImageCount: 1, expectedVideoCount: 1 })

		await handler.handleOrderMessage(
			{ orderMessage: { orderTitle: 'Pesanan', message: 'Item', totalAmount1000: 5000 } },
			'1@s.whatsapp.net'
		)
		await handler.handleGroupStory(
			{ groupStatus: { message: { conversation: 'story' } } },
			'123@g.us'
		)
		await expect(handler.handleGbLabel({ groupLabel: { labelText: 'VIP' } }, '1@s.whatsapp.net')).rejects.toThrow(
			/group required/
		)
		const labelMsg = await handler.handleGbLabel(
			{ groupLabel: { labelText: 'VIP SEKALI' } },
			'123@g.us'
		)
		expect((labelMsg.message as any).protocolMessage.memberLabel.label).toBe('VIP SEKALI')
	})

	it('handle memilih handler yang tepat berdasarkan tipe', async () => {
		const { handler, relayMessage } = makeImup()
		const out = await handler.handle('1@s.whatsapp.net', {
			orderMessage: { orderTitle: 'T', message: 'M' }
		})
		expect(out?.message.orderMessage.orderTitle).toBe('T')
		expect(relayMessage).toHaveBeenCalled()
		await expect(handler.handle('1@s.whatsapp.net', { text: 'biasa' })).resolves.toBeUndefined()
	})
})

describe('sticker utils', () => {
	it('isLikelyVideoBuffer mendeteksi header video', () => {
		const mp4 = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32])
		expect(isLikelyVideoBuffer(mp4)).toBe(true)
		const webm = Buffer.from('1a45dfa3', 'hex')
		expect(isLikelyVideoBuffer(webm)).toBe(true)
		expect(isLikelyVideoBuffer(Buffer.from('RIFF....AVI '))).toBe(true)
		expect(isLikelyVideoBuffer(Buffer.from('bukan video'))).toBe(false)
		expect(isLikelyVideoBuffer(Buffer.alloc(2))).toBe(false)
	})

	const makeWebp = () => {
		const chunk = (fourCC: string, data: Buffer) => {
			const header = Buffer.alloc(8)
			header.write(fourCC, 0, 4, 'ascii')
			header.writeUInt32LE(data.length, 4)
			return Buffer.concat([header, data])
		}
		const vp8x = Buffer.alloc(10)
		const body = chunk('VP8X', vp8x)
		const riff = Buffer.alloc(12)
		riff.write('RIFF', 0, 4, 'ascii')
		riff.writeUInt32LE(4 + body.length, 4)
		riff.write('WEBP', 8, 4, 'ascii')
		return Buffer.concat([riff, body])
	}

	it('writeExifToWebp menulis metadata pack, nama, author, emoji', () => {
		const out = writeExifToWebp(makeWebp(), {
			packId: 'pack-1',
			packName: 'Paket Zhaher',
			publisher: 'Zhaher',
			emojis: ['😀'],
			isAvatar: false
		})
		expect(out.toString('ascii', 0, 4)).toBe('RIFF')
		expect(out.toString('ascii', 8, 12)).toBe('WEBP')
		const text = out.toString('utf8')
		expect(text).toContain('Paket Zhaher')
		expect(text).toContain('Zhaher')
		expect(text).toContain('pack-1')
		expect(out.toString('ascii')).toContain('EXIF')
		expect(() => writeExifToWebp(Buffer.from('bukan webp'))).toThrow(/not a valid webp/)
	})

	it('makeSticker memakai convertToWebp (dicek lewat error ffmpeg bila ada)', async () => {
		// Tanpa ffmpeg, makeSticker harus menolak dengan Boom; bila ffmpeg ada, hasilnya WebP valid.
		try {
			const out = await makeSticker(Buffer.from('bukan media'), { pack: 'P', author: 'A' })
			expect(out.toString('ascii', 0, 4)).toBe('RIFF')
		} catch (error: any) {
			expect(error.message).toMatch(/ffmpeg/)
		}
	})
})

describe('integrasi makeWASocket', () => {
	it('mengembalikan socket dengan semua method baru dan fitur lama', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'baileys-zhaher-test-'))
		const { state } = await useMultiFileAuthState(dir)
		const sock = makeWASocket({
			auth: state,
			logger: makeLogger(),
			printQRInTerminal: false,
			autoFollowChannels: false
		}) as any

		const methods = [
			// fitur lama
			'sendText',
			'sendImage',
			'sendButton',
			'fetchChannelMetadata',
			'newsletterMetadata',
			'fetchPrivacySettings',
			// privacy
			'getPrivacySettings',
			'setPrivacySetting',
			'updatePrivacyContactList',
			'getPrivacyContactList',
			'updateTextStatus',
			'getTextStatusList',
			'updateUserStatus',
			'fetchUserPictureInfo',
			'setProfilePictureMex',
			'accountLogin',
			'accountLogout',
			'addMultiAccountLink',
			'addTrustedDevice',
			'getTrustedDevices',
			'untrustTrustedDevice',
			'deleteTrustedDevice',
			'revokeMultiAccount',
			'fetchMobileConfig',
			'notifyPushName',
			'contactIntegrityQuery',
			'bizIntegrityQuery',
			'linkedProfilesSet',
			'linkedProfilesRemove',
			'linkedProfilesUpdate',
			'migrateBlocklistLid',
			'qrCodeScan',
			// interop
			'fetchIntegrators',
			'acceptInteropTOS',
			'optInIntegrators',
			'optOutIntegrators',
			'resolveInteropUser',
			'resolveInteropUsers',
			'getReachabilitySettings',
			'setReachabilitySettings',
			'blockInteropUser',
			'unblockInteropUser',
			'reportInteropSpam',
			'trustInteropContact',
			'initInterop',
			'resetInteropSession',
			'createInteropGroup',
			'leaveInteropGroup',
			'addParticipantsToInteropGroup',
			'queryInteropGroupInfo',
			'updateInteropPrivacySetting',
			'updateInteropPrivacySettingWithContactList',
			'getInteropGroupAddPrivacy',
			// message builder
			'sendJsonMessage',
			'sendActionPoll',
			'resolvePollAction',
			'sendAlbumMessage',
			'sendStatusMention',
			'sendRichResponse',
			'sendButtonsMessage',
			'sendListMessage',
			'sendCarouselMessage',
			'forwardMessage',
			'sendVCard',
			'broadcastMessage',
			'sendRichMessage',
			'sendMessageMembers',
			'sendTable',
			'sendList',
			'sendCodeBlock',
			'sendLatex',
			'sendLatexImage',
			'sendLatexInlineImage',
			'captureUnifiedResponse',
			'sendUnifiedResponse',
			'imup',
			'handleLuxuMessage',
			// passkey
			'passkeyExists',
			'passkeyListExists',
			'passkeyRequestChallenge',
			'passkeyVerifyChallenge',
			'passkeyDelete',
			'regPasskeyStart',
			'regPasskeyFinish',
			'regPasskeyEnable',
			'regPasskeyDisable',
			'regPasskeyClear',
			'regPasskeyUpdateEncryptionStatus',
			'paymentsPasskeyHasCredential',
			'paymentsPasskeyEnrollChallenge',
			'paymentsPasskeyEnrollVerify',
			'paymentsPasskeyRegisterFinish',
			'paymentsPasskeyAuthChallenge',
			'paymentsPasskeyToggleOn',
			'paymentsPasskeyToggleOff',
			'paymentsPasskeyToggleChallenge',
			'paymentsPasskeyToggleCleanup',
			'paymentsPasskeyCleanup',
			// username
			'checkUsername',
			'checkUsernameMulti',
			'getMyUsername',
			'deleteUsername',
			'getUsernameRecommendations',
			'setUsernamePin',
			'findUserByUsername',
			'fetchContactUsernames',
			'fetchUsername',
			'phoneToLid',
			'lidToPhone',
			// graphql
			'executeWWWGraphQL',
			'executeFacebookGraphQL',
			'executeWamoGraphQL',
			'executeWMexQuery',
			'setAccessToken',
			'setWamoAuth',
			'acquireAccessToken',
			'aiStudioMemoryQuery',
			'imagineEdit',
			'createEvent',
			'brGetAuthOptions',
			'getUpiAccounts',
			'wamoUserBasic',
			'bizAlertsNotificationList',
			// constants
			'PRIVACY_MEX_IDS',
			'PASSKEY_MEX_IDS',
			'INTEROP_MEX_QUERY_IDS',
			'USERNAME_QUERY_IDS',
			'WWW_GQL_IDS',
			'FACEBOOK_GQL_IDS',
			'WAMO_GQL_IDS',
			'CLIENT_PERSIST_GQL_IDS',
			'ENDPOINTS'
		]
		const missing = methods.filter(name => !(name in sock))
		expect(missing).toEqual([])
		expect(typeof sock.imup.detectType).toBe('function')
		try {
			await sock.end(undefined)
		} catch {
			// socket belum terhubung, abaikan error penutupan
		}
	})
})
