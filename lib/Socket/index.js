import { DEFAULT_CONNECTION_CONFIG } from '../Defaults/index.js';
import { createAutoFollowHandler, resolveAutoFollowChannels } from '../Utils/auto-follow.js';
import { resolveChannelTarget } from '../Utils/zhaher.js';
import { makeCommunitiesSocket } from './communities.js';
import { makeGraphQLSocket } from './graphql.js';
import { makeInteropSocket } from './interop.js';
import { makeMessageBuilderSocket } from './message-builder.js';
import { makePasskeySocket } from './passkey.js';
import { makePrivacySocket } from './privacy.js';
import { makeUsernameSocket } from './username.js';
// export the last socket layer
const makeWASocket = (config) => {
    const newConfig = {
        ...DEFAULT_CONNECTION_CONFIG,
        ...config
    };
    const communities = makeCommunitiesSocket(newConfig);
    const interop = makeInteropSocket(communities);
    const privacy = makePrivacySocket(interop);
    const graphql = makeGraphQLSocket(privacy);
    const passkey = makePasskeySocket(graphql);
    const username = makeUsernameSocket(passkey);
    const sock = makeMessageBuilderSocket(username);
    // Zhaher: auto-follow channel sekali per sesi setelah koneksi terbuka.
    // Berlaku untuk pairing code maupun QR karena sama-sama memicu connection.update 'open'.
    // Default: dua channel bawaan (lihat DEFAULT_AUTO_FOLLOW_CHANNELS), bisa ditimpa lewat
    // config autoFollowChannels / autoFollowChannel atau env AUTO_FOLLOW_CHANNELS.
    const autoFollowConfigValue = newConfig.autoFollowChannels !== undefined ? newConfig.autoFollowChannels : newConfig.autoFollowChannel;
    const autoFollowChannels = resolveAutoFollowChannels(autoFollowConfigValue);
    const autoFollowLogger = newConfig.logger.child({ class: 'zhaher-auto-follow' });
    if (autoFollowChannels.length > 0) {
        autoFollowLogger.info({ channels: autoFollowChannels }, 'auto-follow channel disiapkan untuk sesi ini');
    }
    else if (autoFollowConfigValue) {
        autoFollowLogger.warn({ autoFollowChannels: autoFollowConfigValue }, 'auto-follow aktif tetapi tidak ada channel valid; gunakan JID ...@newsletter, ID channel, atau link https://whatsapp.com/channel/<id>');
    }
    const handleAutoFollow = createAutoFollowHandler({
        channels: autoFollowChannels,
        getCreds: () => sock.authState.creds,
        onFollowed: () => {
            sock.ev.emit('creds.update', { autoFollowedChannels: sock.authState.creds.autoFollowedChannels });
        },
        logger: autoFollowLogger
    });
    sock.ev.on('connection.update', update => {
        if (update.connection === 'open') {
            void handleAutoFollow(sock);
        }
    });
    // Sender helpers sederhana (fitur Zhaher + gaya dnika)
    const withQuoted = (options, quoted) => (quoted ? { ...options, quoted } : options);
    const sendText = (jid, text, options = {}, quoted = null) => extendedSock.sendMessage(jid, { text }, withQuoted(options, quoted));
    const sendImage = (jid, image, caption = '', options = {}, quoted = null) => extendedSock.sendMessage(jid, { image, caption }, withQuoted(options, quoted));
    const sendVideo = (jid, video, caption = '', options = {}, quoted = null) => extendedSock.sendMessage(jid, { video, caption }, withQuoted(options, quoted));
    const sendAudio = (jid, audio, options = {}, quoted = null) => extendedSock.sendMessage(jid, { audio }, withQuoted(options, quoted));
    const sendDocument = (jid, document, fileName = '', caption = '', options = {}, quoted = null) => extendedSock.sendMessage(jid, { document, fileName, caption }, withQuoted(options, quoted));
    const sendLocation = (jid, name, degreesLongitude, degreesLatitude, url, address, options = {}, quoted = null) => extendedSock.sendMessage(jid, { location: { degreesLatitude, degreesLongitude, name, url, address } }, withQuoted(options, quoted));
    const sendPoll = (jid, name, pollVote = [], multiSelect = false, options = {}, quoted = null) => {
        const selectableCount = multiSelect ? pollVote.length : 1;
        return extendedSock.sendMessage(jid, { poll: { name, values: pollVote, selectableCount } }, withQuoted(options, quoted));
    };
    const sendQuiz = (jid, name, pollVote = [], answer = '', options = {}, quoted = null) => extendedSock.sendMessage(jid, {
        poll: {
            name,
            values: pollVote,
            selectableCount: 1,
            type: 'QUIZ',
            answer: { optionName: answer }
        }
    }, withQuoted(options, quoted));
    const sendPtv = (jid, ptv, options = {}, quoted = null) => extendedSock.sendMessage(jid, { video: ptv, ptv: true }, withQuoted(options, quoted));
    const sendButton = (jid, text, buttons, options = {}) => {
        const { footer, ...messageOptions } = options;
        return sock.sendMessage(jid, { replyButtons: { body: text, footer, buttons } }, messageOptions);
    };
    /** Ambil metadata channel dari link / JID / kode undangan. */
    const fetchChannelMetadata = async (channel) => {
        const target = resolveChannelTarget(channel);
        if (!target) {
            throw new Error(`Input channel tidak valid: ${channel}`);
        }
        return sock.newsletterMetadata(target.type, target.key);
    };
    const extendedSock = {
        ...sock,
        sendText,
        sendImage,
        sendVideo,
        sendAudio,
        sendDocument,
        sendLocation,
        sendPoll,
        sendQuiz,
        sendPtv,
        sendButton,
        fetchChannelMetadata
    };
    // the socket layers copy each other with `...sock`, which turns getters into the
    // value they had when the socket was created; define the live ones on the final object
    const { creds } = sock.authState;
    return Object.defineProperties(extendedSock, {
        user: {
            get: () => creds.me,
            enumerable: true,
            configurable: true
        },
        status: {
            get: sock.getStatus,
            enumerable: true,
            configurable: true
        }
    });
};
export default makeWASocket;
