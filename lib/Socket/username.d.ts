/** ID query MEX untuk operasi username. */
export declare const USERNAME_QUERY_IDS: {
    readonly CHECK: "26124072630599520";
    readonly CHECK_MULTI: "27134626522840290";
    readonly SET: "27108705368767936";
    readonly GET: "32618050064506056";
    readonly GET_RECOMMENDATIONS: "26077456248616956";
    readonly PIN_SET: "25529696019976770";
};
export declare const USERNAME_CHECK_RESULT: {
    readonly SUCCESS: "SUCCESS";
    readonly INVALID: "INVALID";
};
export declare const USERNAME_SOURCE: {
    readonly FB: "FB";
    readonly IG: "IG";
    readonly USER_INPUT: "USER_INPUT";
    readonly SUGGESTION: "SUGGESTION";
};
export type UsernameSource = (typeof USERNAME_SOURCE)[keyof typeof USERNAME_SOURCE];
export type UsernameCheckResult = {
    available: boolean;
    username: string;
    suggestions?: string[];
    rejectionReasons?: string[];
    suggestionsEligible?: boolean;
};
export type SetUsernameOptions = {
    source?: UsernameSource | string;
    sessionId?: string;
    pin?: string;
};
export type UsernameSocket<T = any> = T & {
    checkUsername: (username: string, includeSuggestions?: boolean) => Promise<UsernameCheckResult>;
    checkUsernameMulti: (usernames: string[]) => Promise<any>;
    setUsername: (username: string, options?: SetUsernameOptions) => Promise<any>;
    deleteUsername: () => Promise<any>;
    getMyUsername: () => Promise<string | null>;
    getUsernameRecommendations: (source?: string | null) => Promise<any>;
    setUsernamePin: (pin: string | null) => Promise<any>;
    findUserByUsername: (username: string, pin?: string) => Promise<{
        jid: string;
        contact: boolean;
    } | null>;
    fetchContactUsernames: (...jids: string[]) => Promise<Array<{
        id: string;
        username: string | null;
    }>>;
    fetchUsername: (jid: string) => Promise<string | null>;
    phoneToLid: (phone: string) => Promise<string | null>;
    lidToPhone: (lid: string) => Promise<string | null>;
    USERNAME_QUERY_IDS: typeof USERNAME_QUERY_IDS;
    USERNAME_CHECK_RESULT: typeof USERNAME_CHECK_RESULT;
    USERNAME_SOURCE: typeof USERNAME_SOURCE;
};
/**
 * Tambahkan method username dan LID ke socket.
 * Method lama (setUsername dari chats, fetchUsernames, resolveUsername) tetap dipertahankan:
 * setUsername tanpa options memakai implementasi lama bila ada.
 */
export declare const makeUsernameSocket: <T extends object>(sock: T) => T & UsernameSocket<T>;
