import { executeWMexQuery } from './mex.js';
import { USyncQuery, USyncUser } from '../WAUSync/index.js';
/** ID query MEX untuk operasi username. */
export const USERNAME_QUERY_IDS = {
    CHECK: '26124072630599520',
    CHECK_MULTI: '27134626522840290',
    SET: '27108705368767936',
    GET: '32618050064506056',
    GET_RECOMMENDATIONS: '26077456248616956',
    PIN_SET: '25529696019976770'
};
export const USERNAME_CHECK_RESULT = {
    SUCCESS: 'SUCCESS',
    INVALID: 'INVALID'
};
export const USERNAME_SOURCE = {
    FB: 'FB',
    IG: 'IG',
    USER_INPUT: 'USER_INPUT',
    SUGGESTION: 'SUGGESTION'
};
/**
 * Tambahkan method username dan LID ke socket.
 * Method lama (setUsername dari chats, fetchUsernames, resolveUsername) tetap dipertahankan:
 * setUsername tanpa options memakai implementasi lama bila ada.
 */
export const makeUsernameSocket = (sock) => {
    const raw = sock;
    const { query, generateMessageTag, executeUSyncQuery } = raw;
    const mexQuery = (variables, queryId, dataPath) => executeWMexQuery(variables, queryId, dataPath, query, generateMessageTag);
    const checkUsername = async (username, includeSuggestions = true) => {
        const data = await mexQuery({ username, include_suggestions: includeSuggestions }, USERNAME_QUERY_IDS.CHECK, 'xwa2_username_check');
        if (data?.result === USERNAME_CHECK_RESULT.SUCCESS) {
            return { available: true, username };
        }
        return {
            available: false,
            username,
            suggestions: data?.suggestions ?? [],
            rejectionReasons: data?.rejection_reasons ?? [],
            suggestionsEligible: data?.suggestions_eligible ?? true
        };
    };
    const checkUsernameMulti = (usernames) => mexQuery({ usernames }, USERNAME_QUERY_IDS.CHECK_MULTI, 'xwa2_username_check_multi');
    const setUsernameDirect = async (username, options = {}) => {
        const { source = USERNAME_SOURCE.USER_INPUT, sessionId, pin } = options;
        const variables = {
            username,
            reserved: false,
            source,
            ...(sessionId ? { session_id: sessionId } : {}),
            ...(pin ? { pin } : {})
        };
        return mexQuery(variables, USERNAME_QUERY_IDS.SET, 'xwa2_username_set');
    };
    const setUsername = async (username, options = {}) => {
        const hasOptions = Object.keys(options).length > 0;
        // Pertahankan perilaku lama (validasi + creds.me.username) untuk pemanggilan 1 argumen.
        if (!hasOptions && typeof raw.setUsername === 'function') {
            return raw.setUsername(username);
        }
        return setUsernameDirect(username, options);
    };
    const deleteUsername = () => mexQuery({ username: null }, USERNAME_QUERY_IDS.SET, 'xwa2_username_delete');
    const getMyUsername = async () => {
        const data = await mexQuery({}, USERNAME_QUERY_IDS.GET, 'xwa2_username_get');
        return data?.username ?? null;
    };
    const getUsernameRecommendations = (source = null) => {
        const variables = {};
        if (source)
            variables.source = source;
        return mexQuery(variables, USERNAME_QUERY_IDS.GET_RECOMMENDATIONS, 'xwa2_username_get_recommendations');
    };
    const setUsernamePin = (pin) => mexQuery({ pin }, USERNAME_QUERY_IDS.PIN_SET, 'xwa2_username_pin_set');
    const findUserByUsername = async (username, pin) => {
        const usyncQuery = new USyncQuery().withContactProtocol();
        const user = new USyncUser().withUsername(username);
        if (pin)
            user.withUsernameKey(pin);
        usyncQuery.withUser(user);
        const result = await executeUSyncQuery(usyncQuery);
        if (!result?.list?.length)
            return null;
        const entry = result.list[0];
        return { jid: entry.id, contact: entry.contact ?? false };
    };
    const fetchContactUsernames = async (...jids) => {
        const usyncQuery = new USyncQuery().withUsernameProtocol();
        for (const jid of jids) {
            usyncQuery.withUser(new USyncUser().withId(jid));
        }
        const result = await executeUSyncQuery(usyncQuery);
        return (result?.list ?? []).map((entry) => ({
            id: entry.id,
            username: typeof entry.username === 'string' ? entry.username : null
        }));
    };
    const fetchUsername = async (jid) => {
        const [entry] = await fetchContactUsernames(jid);
        return entry?.username ?? null;
    };
    const phoneToLid = async (phone) => {
        const jid = phone.includes('@') ? phone : `${phone.replace(/\D/g, '')}@s.whatsapp.net`;
        return (await raw.signalRepository?.lidMapping?.getLIDForPN(jid, { useUSync: false })) ?? null;
    };
    const lidToPhone = async (lid) => {
        const jid = lid.includes('@') ? lid : `${lid}@lid`;
        return (await raw.signalRepository?.lidMapping?.getPNForLID(jid)) ?? null;
    };
    return {
        ...sock,
        checkUsername,
        checkUsernameMulti,
        setUsername: setUsername,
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
    };
};
