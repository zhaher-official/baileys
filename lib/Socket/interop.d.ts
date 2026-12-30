/** ID query MEX untuk operasi grup dan privacy interop. */
export declare const INTEROP_MEX_QUERY_IDS: {
    readonly CREATE_GROUP: "25726817620301611";
    readonly LEAVE_GROUP: "25346167795013271";
    readonly ADD_PARTICIPANTS: "25732168276369451";
    readonly QUERY_GROUP_INFO: "32734144032867938";
    readonly PRIVACY_SETTINGS_QUERY: "24849123668112654";
    readonly PRIVACY_SETTINGS_UPDATE: "25421856497452763";
    readonly PRIVACY_SETTINGS_WITH_CONTACT_LIST: "24913399124998598";
};
/** ID integrator yang dikenal (ditetapkan WhatsApp). */
export declare const INTEGRATOR_BIRDYCHAT = 12;
export declare const INTEGRATOR_HAIKET = 13;
export type InteropIntegrator = {
    id: number;
    name: string | undefined;
    status: string | undefined;
    icon?: string;
    identifierType: string | undefined;
    optedIn: boolean;
    features: {
        groupMessaging: boolean;
    };
};
export type InteropUserInput = {
    externalId: string;
    integratorId: number;
};
export type InteropUserResult = {
    jid?: string;
    externalId?: string;
    normalizedExternalId?: string;
    integratorId: number;
    error?: {
        code: number;
        text?: string;
    };
};
export type InteropSocket<T = any> = T & {
    fetchIntegrators: () => Promise<InteropIntegrator[]>;
    acceptInteropTOS: () => Promise<void>;
    optInIntegrators: (integratorIds?: number[]) => Promise<void>;
    optOutIntegrators: (integratorIds?: number[]) => Promise<void>;
    resolveInteropUser: (externalId: string, integratorId: number) => Promise<InteropUserResult | null>;
    resolveInteropUsers: (users: InteropUserInput[]) => Promise<InteropUserResult[]>;
    getReachabilitySettings: () => Promise<any>;
    setReachabilitySettings: (users: InteropUserInput[], enabled?: string) => Promise<void>;
    blockInteropUser: (jid: string) => Promise<void>;
    unblockInteropUser: (jid: string) => Promise<void>;
    reportInteropSpam: (jid: string, spamFlow?: string) => Promise<void>;
    trustInteropContact: (jid: string) => Promise<void>;
    initInterop: () => Promise<InteropIntegrator[]>;
    resetInteropSession: (jid: string) => Promise<void>;
    createInteropGroup: (participants: string[]) => Promise<any>;
    leaveInteropGroup: (jids: string | string[]) => Promise<any>;
    addParticipantsToInteropGroup: (groupJid: string, participants: string[]) => Promise<any>;
    queryInteropGroupInfo: (groupJid: string) => Promise<any>;
    updateInteropPrivacySetting: (feature: string, setting: string) => Promise<any>;
    updateInteropPrivacySettingWithContactList: (feature: string, setting: string, contacts: unknown, contactListType: string, dhash?: string) => Promise<any>;
    getInteropGroupAddPrivacy: (jid: string, integratorId: number) => Promise<boolean>;
    INTEGRATOR_BIRDYCHAT: typeof INTEGRATOR_BIRDYCHAT;
    INTEGRATOR_HAIKET: typeof INTEGRATOR_HAIKET;
    INTEROP_MEX_QUERY_IDS: typeof INTEROP_MEX_QUERY_IDS;
};
export declare const makeInteropSocket: <T extends object>(sock: T) => T & InteropSocket<T>;
