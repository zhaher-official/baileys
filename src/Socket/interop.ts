import { type BinaryNode, getBinaryNodeChild, getBinaryNodeChildren, S_WHATSAPP_NET } from '../WABinary'
import { executeWMexQuery } from './mex'

/** ID query MEX untuk operasi grup dan privacy interop. */
export const INTEROP_MEX_QUERY_IDS = {
	CREATE_GROUP: '25726817620301611',
	LEAVE_GROUP: '25346167795013271',
	ADD_PARTICIPANTS: '25732168276369451',
	QUERY_GROUP_INFO: '32734144032867938',
	PRIVACY_SETTINGS_QUERY: '24849123668112654',
	PRIVACY_SETTINGS_UPDATE: '25421856497452763',
	PRIVACY_SETTINGS_WITH_CONTACT_LIST: '24913399124998598'
} as const

/** ID integrator yang dikenal (ditetapkan WhatsApp). */
export const INTEGRATOR_BIRDYCHAT = 12
export const INTEGRATOR_HAIKET = 13

const TOS_TRACKABLE_ID = '20240306'
const TOS_RESULT_SHOWN = '105'
const TOS_RESULT_ACCEPTED = '160'
const INTEROP_BATCH_MAX = 256

export type InteropIntegrator = {
	id: number
	name: string | undefined
	status: string | undefined
	icon?: string
	identifierType: string | undefined
	optedIn: boolean
	features: { groupMessaging: boolean }
}

export type InteropUserInput = { externalId: string; integratorId: number }

export type InteropUserResult = {
	jid?: string
	externalId?: string
	normalizedExternalId?: string
	integratorId: number
	error?: { code: number; text?: string }
}

export type InteropSocket<T = any> = T & {
	fetchIntegrators: () => Promise<InteropIntegrator[]>
	acceptInteropTOS: () => Promise<void>
	optInIntegrators: (integratorIds?: number[]) => Promise<void>
	optOutIntegrators: (integratorIds?: number[]) => Promise<void>
	resolveInteropUser: (externalId: string, integratorId: number) => Promise<InteropUserResult | null>
	resolveInteropUsers: (users: InteropUserInput[]) => Promise<InteropUserResult[]>
	getReachabilitySettings: () => Promise<any>
	setReachabilitySettings: (users: InteropUserInput[], enabled?: string) => Promise<void>
	blockInteropUser: (jid: string) => Promise<void>
	unblockInteropUser: (jid: string) => Promise<void>
	reportInteropSpam: (jid: string, spamFlow?: string) => Promise<void>
	trustInteropContact: (jid: string) => Promise<void>
	initInterop: () => Promise<InteropIntegrator[]>
	resetInteropSession: (jid: string) => Promise<void>
	createInteropGroup: (participants: string[]) => Promise<any>
	leaveInteropGroup: (jids: string | string[]) => Promise<any>
	addParticipantsToInteropGroup: (groupJid: string, participants: string[]) => Promise<any>
	queryInteropGroupInfo: (groupJid: string) => Promise<any>
	updateInteropPrivacySetting: (feature: string, setting: string) => Promise<any>
	updateInteropPrivacySettingWithContactList: (
		feature: string,
		setting: string,
		contacts: unknown,
		contactListType: string,
		dhash?: string
	) => Promise<any>
	getInteropGroupAddPrivacy: (jid: string, integratorId: number) => Promise<boolean>
	INTEGRATOR_BIRDYCHAT: typeof INTEGRATOR_BIRDYCHAT
	INTEGRATOR_HAIKET: typeof INTEGRATOR_HAIKET
	INTEROP_MEX_QUERY_IDS: typeof INTEROP_MEX_QUERY_IDS
}

export const makeInteropSocket = <T extends object>(sock: T): T & InteropSocket<T> => {
	const { query, generateMessageTag, logger, signalRepository } = sock as any

	const mexQuery = (variables: Record<string, unknown>, queryId: string, dataPath: string): Promise<any> =>
		executeWMexQuery<any>(variables, queryId, dataPath, query, generateMessageTag)

	const fetchIntegrators = async (): Promise<InteropIntegrator[]> => {
		const result = await query({
			tag: 'iq',
			attrs: { type: 'get', xmlns: 'w:interop', to: S_WHATSAPP_NET },
			content: [{ tag: 'integrator', attrs: { fetch: 'all' } }]
		})
		const listNode = getBinaryNodeChild(result, 'integrator_list')
		if (!listNode) return []
		const globalOptedIn = listNode.attrs?.opted_in === 'true'
		return getBinaryNodeChildren(listNode, 'integrator').map(node => {
			const featuresNode = getBinaryNodeChild(node, 'features')
			return {
				id: parseInt(node.attrs.id ?? '0', 10),
				name: node.attrs.name,
				status: node.attrs.status,
				icon: node.attrs.icon,
				identifierType: node.attrs.identifier_type,
				optedIn: node.attrs.opted_in === 'true' || globalOptedIn,
				features: { groupMessaging: featuresNode?.attrs?.group_messaging === 'true' }
			}
		})
	}

	const sendTOSTrackable = async (id: string, result: string) => {
		await query({
			tag: 'iq',
			attrs: { to: S_WHATSAPP_NET, type: 'set', xmlns: 'tos' },
			content: [{ tag: 'trackable', attrs: { id, result } }]
		})
	}

	const acceptInteropTOS = async () => {
		await sendTOSTrackable(TOS_TRACKABLE_ID, TOS_RESULT_SHOWN)
		await sendTOSTrackable(TOS_TRACKABLE_ID, TOS_RESULT_ACCEPTED)
	}

	const setIntegrators = async (
		tag: 'opt_integrators' | 'opt_out_integrators',
		integratorIds: number[] = [INTEGRATOR_BIRDYCHAT, INTEGRATOR_HAIKET]
	) => {
		await query({
			tag: 'iq',
			attrs: { type: 'set', xmlns: 'w:interop', to: S_WHATSAPP_NET },
			content: [
				{
					tag,
					attrs: {},
					content: [
						{
							tag: 'integrator_list',
							attrs: {},
							content: integratorIds.map(id => ({ tag: 'integrator', attrs: { id: id.toString() } }))
						}
					]
				}
			]
		})
	}

	const optInIntegrators = (integratorIds?: number[]) => setIntegrators('opt_integrators', integratorIds)
	const optOutIntegrators = (integratorIds?: number[]) => setIntegrators('opt_out_integrators', integratorIds)

	const resolveInteropUsers = async (users: InteropUserInput[]): Promise<InteropUserResult[]> => {
		if (!users || users.length === 0) return []
		if (users.length > INTEROP_BATCH_MAX) {
			throw new Error(`resolveInteropUsers: max ${INTEROP_BATCH_MAX} users per request`)
		}
		const result = await query({
			tag: 'iq',
			attrs: { type: 'get', xmlns: 'w:interop', to: S_WHATSAPP_NET },
			content: [
				{
					tag: 'users',
					attrs: {},
					content: users.map(({ externalId, integratorId }) => ({
						tag: 'user',
						attrs: { external_id: externalId, integrator_id: integratorId.toString() }
					}))
				}
			]
		})
		const usersNode = getBinaryNodeChild(result, 'users')
		if (!usersNode) return []
		return getBinaryNodeChildren(usersNode, 'user').map((userNode): InteropUserResult => {
			const errorNode = getBinaryNodeChild(userNode, 'error')
			if (errorNode) {
				return {
					externalId: userNode.attrs.external_id,
					integratorId: parseInt(userNode.attrs.integrator_id ?? '0', 10),
					error: { code: parseInt(errorNode.attrs.code ?? '0', 10), text: errorNode.attrs.text }
				}
			}
			return {
				jid: userNode.attrs.jid,
				externalId: userNode.attrs.external_id,
				normalizedExternalId: userNode.attrs.normalized_external_id,
				integratorId: parseInt(userNode.attrs.integrator_id ?? '0', 10)
			}
		})
	}

	const resolveInteropUser = async (externalId: string, integratorId: number) => {
		const results = await resolveInteropUsers([{ externalId, integratorId }])
		return results[0] ?? null
	}

	const getReachabilitySettings = async () => {
		const result = await query({
			tag: 'iq',
			attrs: { type: 'get', xmlns: 'w:interop', to: S_WHATSAPP_NET },
			content: [{ tag: 'reachability_settings', attrs: {} }]
		})
		const settingsNode = getBinaryNodeChild(result, 'reachability_settings')
		if (!settingsNode) return null
		return {
			enabled: settingsNode.attrs?.enabled,
			users: getBinaryNodeChildren(settingsNode, 'user').map(n => ({
				externalId: n.attrs.external_id,
				integratorId: parseInt(n.attrs.integrator_id ?? '0', 10),
				jid: n.attrs.jid
			}))
		}
	}

	const setReachabilitySettings = async (users: InteropUserInput[], enabled = 'true') => {
		await query({
			tag: 'iq',
			attrs: { type: 'set', xmlns: 'w:interop', to: S_WHATSAPP_NET },
			content: [
				{
					tag: 'reachability_settings',
					attrs: { enabled },
					content: users.map(({ externalId, integratorId }) => ({
						tag: 'user',
						attrs: { external_id: externalId, integrator_id: integratorId.toString() }
					}))
				}
			]
		})
	}

	const updateInteropBlockStatus = async (jid: string, action: 'block' | 'unblock') => {
		await query({
			tag: 'iq',
			attrs: { type: 'set', xmlns: 'w:interop', to: S_WHATSAPP_NET },
			content: [
				{
					tag: 'blocklist',
					attrs: {},
					content: [{ tag: 'item', attrs: { action, jid } }]
				}
			]
		})
	}

	const blockInteropUser = (jid: string) => updateInteropBlockStatus(jid, 'block')
	const unblockInteropUser = (jid: string) => updateInteropBlockStatus(jid, 'unblock')

	const reportInteropSpam = async (jid: string, spamFlow = 'account_info_block') => {
		await query({
			tag: 'iq',
			attrs: { type: 'set', xmlns: 'spam', to: S_WHATSAPP_NET },
			content: [{ tag: 'spam_list', attrs: { jid, spam_flow: spamFlow } }]
		})
	}

	const trustInteropContact = async (jid: string) => {
		const t = Math.floor(Date.now() / 1000).toString()
		await query({
			tag: 'iq',
			attrs: { to: S_WHATSAPP_NET, xmlns: 'privacy', type: 'set' },
			content: [
				{
					tag: 'tokens',
					attrs: {},
					content: [{ tag: 'token', attrs: { jid, type: 'trusted_contact', t } }]
				}
			]
		})
	}

	const initInterop = async (): Promise<InteropIntegrator[]> => {
		let integrators: InteropIntegrator[]
		try {
			integrators = await fetchIntegrators()
		} catch (err) {
			logger.warn({ err }, 'interop: failed to fetch integrators')
			return []
		}
		const toOptIn = integrators.filter(i => i.status === 'active' || i.status === 'onboarding')
		if (toOptIn.length === 0) return integrators
		try {
			await acceptInteropTOS()
		} catch (err) {
			logger.warn({ err }, 'interop: failed to accept TOS')
		}
		try {
			await optInIntegrators(toOptIn.map(i => i.id))
		} catch (err) {
			logger.warn({ err }, 'interop: failed to opt-in integrators')
		}
		logger.info({ integrators: toOptIn.map(i => i.name) }, 'interop: initialized')
		return integrators
	}

	const resetInteropSession = async (jid: string) => {
		await signalRepository.deleteSession([jid])
		logger.info({ jid }, '[interop] session reset')
	}

	const createInteropGroup = async (participants: string[]) => {
		const result = await mexQuery(
			{ input: { participants: participants.map(jid => ({ jid })) } },
			INTEROP_MEX_QUERY_IDS.CREATE_GROUP,
			'xwa2_interop_group_create'
		)
		logger.info({ participants }, '[interop] group created via MEX')
		return result
	}

	const leaveInteropGroup = async (jids: string | string[]) => {
		const ids = Array.isArray(jids) ? jids : [jids]
		const result = await mexQuery(
			{ input: { groups_to_leave: ids.map(jid => ({ gid: jid.split('@')[0] })) } },
			INTEROP_MEX_QUERY_IDS.LEAVE_GROUP,
			'xwa2_interop_group_leave'
		)
		logger.info({ jids: ids }, '[interop] left group(s) via MEX')
		return result
	}

	const addParticipantsToInteropGroup = async (groupJid: string, participants: string[]) => {
		const gid = groupJid.split('@')[0]
		return mexQuery(
			{ input: { gid, participants: participants.map(jid => ({ jid })) } },
			INTEROP_MEX_QUERY_IDS.ADD_PARTICIPANTS,
			'xwa2_interop_add_participants_to_group'
		)
	}

	const queryInteropGroupInfo = async (groupJid: string) => {
		const gid = groupJid.split('@')[0]
		return mexQuery(
			{ group_input: { gid } },
			INTEROP_MEX_QUERY_IDS.QUERY_GROUP_INFO,
			'xwa2_interop_group_query_by_id'
		)
	}

	const updateInteropPrivacySetting = async (feature: string, setting: string) =>
		mexQuery(
			{ feature, setting },
			INTEROP_MEX_QUERY_IDS.PRIVACY_SETTINGS_UPDATE,
			'xwa2_interop_privacy_setting_update'
		)

	const updateInteropPrivacySettingWithContactList = async (
		feature: string,
		setting: string,
		contacts: unknown,
		contactListType: string,
		dhash = 'none'
	) =>
		mexQuery(
			{ feature, setting, contacts, contact_list_type: contactListType, dhash },
			INTEROP_MEX_QUERY_IDS.PRIVACY_SETTINGS_WITH_CONTACT_LIST,
			'xwa2_interop_privacy_setting_with_contact_list_update'
		)

	const getInteropGroupAddPrivacy = async (jid: string, integratorId: number) => {
		const result = await query({
			tag: 'iq',
			attrs: { type: 'get', xmlns: 'w:interop', to: S_WHATSAPP_NET },
			content: [
				{
					tag: 'privacy',
					attrs: { feature: 'GROUPADD' },
					content: [{ tag: 'user', attrs: { jid, integrator_id: integratorId.toString() } }]
				}
			]
		})
		const privacyNode = getBinaryNodeChild(result, 'privacy')
		const userNode = getBinaryNodeChild(privacyNode, 'user')
		return userNode?.attrs?.result === 'allowed'
	}

	return {
		...sock,
		fetchIntegrators,
		acceptInteropTOS,
		optInIntegrators,
		optOutIntegrators,
		resolveInteropUser,
		resolveInteropUsers,
		getReachabilitySettings,
		setReachabilitySettings,
		blockInteropUser,
		unblockInteropUser,
		reportInteropSpam,
		trustInteropContact,
		initInterop,
		resetInteropSession,
		createInteropGroup,
		leaveInteropGroup,
		addParticipantsToInteropGroup,
		queryInteropGroupInfo,
		updateInteropPrivacySetting,
		updateInteropPrivacySettingWithContactList,
		getInteropGroupAddPrivacy,
		INTEGRATOR_BIRDYCHAT,
		INTEGRATOR_HAIKET,
		INTEROP_MEX_QUERY_IDS
	}
}
