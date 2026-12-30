import { executeWMexQuery } from './mex'
import { USyncQuery, USyncUser } from '../WAUSync'

/** ID query MEX untuk operasi username. */
export const USERNAME_QUERY_IDS = {
	CHECK: '26124072630599520',
	CHECK_MULTI: '27134626522840290',
	SET: '27108705368767936',
	GET: '32618050064506056',
	GET_RECOMMENDATIONS: '26077456248616956',
	PIN_SET: '25529696019976770'
} as const

export const USERNAME_CHECK_RESULT = {
	SUCCESS: 'SUCCESS',
	INVALID: 'INVALID'
} as const

export const USERNAME_SOURCE = {
	FB: 'FB',
	IG: 'IG',
	USER_INPUT: 'USER_INPUT',
	SUGGESTION: 'SUGGESTION'
} as const

export type UsernameSource = (typeof USERNAME_SOURCE)[keyof typeof USERNAME_SOURCE]

export type UsernameCheckResult = {
	available: boolean
	username: string
	suggestions?: string[]
	rejectionReasons?: string[]
	suggestionsEligible?: boolean
}

export type SetUsernameOptions = {
	source?: UsernameSource | string
	sessionId?: string
	pin?: string
}

export type UsernameSocket<T = any> = T & {
	checkUsername: (username: string, includeSuggestions?: boolean) => Promise<UsernameCheckResult>
	checkUsernameMulti: (usernames: string[]) => Promise<any>
	setUsername: (username: string, options?: SetUsernameOptions) => Promise<any>
	deleteUsername: () => Promise<any>
	getMyUsername: () => Promise<string | null>
	getUsernameRecommendations: (source?: string | null) => Promise<any>
	setUsernamePin: (pin: string | null) => Promise<any>
	findUserByUsername: (
		username: string,
		pin?: string
	) => Promise<{ jid: string; contact: boolean } | null>
	fetchContactUsernames: (...jids: string[]) => Promise<Array<{ id: string; username: string | null }>>
	fetchUsername: (jid: string) => Promise<string | null>
	phoneToLid: (phone: string) => Promise<string | null>
	lidToPhone: (lid: string) => Promise<string | null>
	USERNAME_QUERY_IDS: typeof USERNAME_QUERY_IDS
	USERNAME_CHECK_RESULT: typeof USERNAME_CHECK_RESULT
	USERNAME_SOURCE: typeof USERNAME_SOURCE
}

/**
 * Tambahkan method username dan LID ke socket.
 * Method lama (setUsername dari chats, fetchUsernames, resolveUsername) tetap dipertahankan:
 * setUsername tanpa options memakai implementasi lama bila ada.
 */
export const makeUsernameSocket = <T extends object>(sock: T): T & UsernameSocket<T> => {
	const raw = sock as any
	const { query, generateMessageTag, executeUSyncQuery } = raw

	const mexQuery = (variables: Record<string, unknown>, queryId: string, dataPath: string): Promise<any> =>
		executeWMexQuery<any>(variables, queryId, dataPath, query, generateMessageTag)

	const checkUsername = async (username: string, includeSuggestions = true): Promise<UsernameCheckResult> => {
		const data = await mexQuery(
			{ username, include_suggestions: includeSuggestions },
			USERNAME_QUERY_IDS.CHECK,
			'xwa2_username_check'
		)
		if (data?.result === USERNAME_CHECK_RESULT.SUCCESS) {
			return { available: true, username }
		}
		return {
			available: false,
			username,
			suggestions: data?.suggestions ?? [],
			rejectionReasons: data?.rejection_reasons ?? [],
			suggestionsEligible: data?.suggestions_eligible ?? true
		}
	}

	const checkUsernameMulti = (usernames: string[]) =>
		mexQuery({ usernames }, USERNAME_QUERY_IDS.CHECK_MULTI, 'xwa2_username_check_multi')

	const setUsernameDirect = async (username: string, options: SetUsernameOptions = {}) => {
		const { source = USERNAME_SOURCE.USER_INPUT, sessionId, pin } = options
		const variables: Record<string, unknown> = {
			username,
			reserved: false,
			source,
			...(sessionId ? { session_id: sessionId } : {}),
			...(pin ? { pin } : {})
		}
		return mexQuery(variables, USERNAME_QUERY_IDS.SET, 'xwa2_username_set')
	}

	const setUsername = async (username: string, options: SetUsernameOptions = {}) => {
		const hasOptions = Object.keys(options).length > 0
		// Pertahankan perilaku lama (validasi + creds.me.username) untuk pemanggilan 1 argumen.
		if (!hasOptions && typeof raw.setUsername === 'function') {
			return raw.setUsername(username)
		}
		return setUsernameDirect(username, options)
	}

	const deleteUsername = () => mexQuery({ username: null }, USERNAME_QUERY_IDS.SET, 'xwa2_username_delete')

	const getMyUsername = async (): Promise<string | null> => {
		const data = await mexQuery({}, USERNAME_QUERY_IDS.GET, 'xwa2_username_get')
		return data?.username ?? null
	}

	const getUsernameRecommendations = (source: string | null = null) => {
		const variables: Record<string, unknown> = {}
		if (source) variables.source = source
		return mexQuery(variables, USERNAME_QUERY_IDS.GET_RECOMMENDATIONS, 'xwa2_username_get_recommendations')
	}

	const setUsernamePin = (pin: string | null) =>
		mexQuery({ pin }, USERNAME_QUERY_IDS.PIN_SET, 'xwa2_username_pin_set')

	const findUserByUsername = async (username: string, pin?: string) => {
		const usyncQuery = new USyncQuery().withContactProtocol()
		const user = new USyncUser().withUsername(username)
		if (pin) user.withUsernameKey(pin)
		usyncQuery.withUser(user)
		const result = await executeUSyncQuery(usyncQuery)
		if (!result?.list?.length) return null
		const entry = result.list[0]
		return { jid: entry.id, contact: entry.contact ?? false }
	}

	const fetchContactUsernames = async (...jids: string[]) => {
		const usyncQuery = new USyncQuery().withUsernameProtocol()
		for (const jid of jids) {
			usyncQuery.withUser(new USyncUser().withId(jid))
		}
		const result = await executeUSyncQuery(usyncQuery)
		return (result?.list ?? []).map((entry: { id: string; username?: unknown }) => ({
			id: entry.id,
			username: typeof entry.username === 'string' ? entry.username : null
		}))
	}

	const fetchUsername = async (jid: string) => {
		const [entry] = await fetchContactUsernames(jid)
		return entry?.username ?? null
	}

	const phoneToLid = async (phone: string) => {
		const jid = phone.includes('@') ? phone : `${phone.replace(/\D/g, '')}@s.whatsapp.net`
		return (await raw.signalRepository?.lidMapping?.getLIDForPN(jid, { useUSync: false })) ?? null
	}

	const lidToPhone = async (lid: string) => {
		const jid = lid.includes('@') ? lid : `${lid}@lid`
		return (await raw.signalRepository?.lidMapping?.getPNForLID(jid)) ?? null
	}

	return {
		...sock,
		checkUsername,
		checkUsernameMulti,
		setUsername: setUsername as UsernameSocket<T>['setUsername'],
		deleteUsername,
		getMyUsername,
		getUsernameRecommendations,
		setUsernamePin,
		findUserByUsername,
		fetchContactUsernames,
		fetchUsername,
		phoneToLid,
		lidToPhone,
		USERNAME_QUERY_IDS,
		USERNAME_CHECK_RESULT,
		USERNAME_SOURCE
	}
}
