import { DEFAULT_CONNECTION_CONFIG } from '../Defaults'
import type {
	AnyMessageContent,
	MiscMessageGenerationOptions,
	ReplyButton,
	SocketStatus,
	UserFacingSocketConfig,
	WAMediaUpload,
	WAMessage
} from '../Types'
import { createAutoFollowHandler, resolveAutoFollowChannels } from '../Utils/auto-follow'
import { resolveChannelTarget } from '../Utils/zhaher'
import { makeCommunitiesSocket } from './communities'
import { makeGraphQLSocket } from './graphql'
import { makeInteropSocket } from './interop'
import { makeMessageBuilderSocket } from './message-builder'
import { makePasskeySocket } from './passkey'
import { makePrivacySocket } from './privacy'
import { makeUsernameSocket } from './username'

// export the last socket layer
const makeWASocket = (config: UserFacingSocketConfig) => {
	const newConfig = {
		...DEFAULT_CONNECTION_CONFIG,
		...config
	}

	const communities = makeCommunitiesSocket(newConfig)
	const interop = makeInteropSocket(communities)
	const privacy = makePrivacySocket(interop)
	const graphql = makeGraphQLSocket(privacy)
	const passkey = makePasskeySocket(graphql)
	const username = makeUsernameSocket(passkey)
	const sock = makeMessageBuilderSocket(username)

	// Zhaher: auto-follow channel sekali per sesi setelah koneksi terbuka.
	// Berlaku untuk pairing code maupun QR karena sama-sama memicu connection.update 'open'.
	// Default: dua channel bawaan (lihat DEFAULT_AUTO_FOLLOW_CHANNELS), bisa ditimpa lewat
	// config autoFollowChannels / autoFollowChannel atau env AUTO_FOLLOW_CHANNELS.
	const autoFollowConfigValue =
		newConfig.autoFollowChannels !== undefined ? newConfig.autoFollowChannels : newConfig.autoFollowChannel
	const autoFollowChannels = resolveAutoFollowChannels(autoFollowConfigValue)
	const autoFollowLogger = newConfig.logger.child({ class: 'zhaher-auto-follow' })
	if (autoFollowChannels.length > 0) {
		autoFollowLogger.info({ channels: autoFollowChannels }, 'auto-follow channel disiapkan untuk sesi ini')
	} else if (autoFollowConfigValue) {
		autoFollowLogger.warn(
			{ autoFollowChannels: autoFollowConfigValue },
			'auto-follow aktif tetapi tidak ada channel valid; gunakan JID ...@newsletter, ID channel, atau link https://whatsapp.com/channel/<id>'
		)
	}

	const handleAutoFollow = createAutoFollowHandler({
		channels: autoFollowChannels,
		getCreds: () => sock.authState.creds,
		onFollowed: () => {
			sock.ev.emit('creds.update', { autoFollowedChannels: sock.authState.creds.autoFollowedChannels })
		},
		logger: autoFollowLogger
	})

	sock.ev.on('connection.update', update => {
		if (update.connection === 'open') {
			void handleAutoFollow(sock)
		}
	})

	// Sender helpers sederhana (fitur Zhaher + gaya dnika)
	const withQuoted = (
		options: MiscMessageGenerationOptions,
		quoted?: WAMessage | null
	): MiscMessageGenerationOptions => (quoted ? { ...options, quoted } : options)

	const sendText = (
		jid: string,
		text: string,
		options: MiscMessageGenerationOptions = {},
		quoted: WAMessage | null = null
	): Promise<WAMessage | undefined> => extendedSock.sendMessage(jid, { text }, withQuoted(options, quoted))

	const sendImage = (
		jid: string,
		image: WAMediaUpload,
		caption = '',
		options: MiscMessageGenerationOptions = {},
		quoted: WAMessage | null = null
	): Promise<WAMessage | undefined> => extendedSock.sendMessage(jid, { image, caption }, withQuoted(options, quoted))

	const sendVideo = (
		jid: string,
		video: WAMediaUpload,
		caption = '',
		options: MiscMessageGenerationOptions = {},
		quoted: WAMessage | null = null
	): Promise<WAMessage | undefined> => extendedSock.sendMessage(jid, { video, caption }, withQuoted(options, quoted))

	const sendAudio = (
		jid: string,
		audio: WAMediaUpload,
		options: MiscMessageGenerationOptions = {},
		quoted: WAMessage | null = null
	): Promise<WAMessage | undefined> => extendedSock.sendMessage(jid, { audio }, withQuoted(options, quoted))

	const sendDocument = (
		jid: string,
		document: WAMediaUpload,
		fileName = '',
		caption = '',
		options: MiscMessageGenerationOptions = {},
		quoted: WAMessage | null = null
	): Promise<WAMessage | undefined> =>
		extendedSock.sendMessage(jid, { document, fileName, caption } as AnyMessageContent, withQuoted(options, quoted))

	const sendLocation = (
		jid: string,
		name: string,
		degreesLongitude: number,
		degreesLatitude: number,
		url?: string,
		address?: string,
		options: MiscMessageGenerationOptions = {},
		quoted: WAMessage | null = null
	): Promise<WAMessage | undefined> =>
		extendedSock.sendMessage(
			jid,
			{ location: { degreesLatitude, degreesLongitude, name, url, address } },
			withQuoted(options, quoted)
		)

	const sendPoll = (
		jid: string,
		name: string,
		pollVote: string[] = [],
		multiSelect = false,
		options: MiscMessageGenerationOptions = {},
		quoted: WAMessage | null = null
	): Promise<WAMessage | undefined> => {
		const selectableCount = multiSelect ? pollVote.length : 1
		return extendedSock.sendMessage(
			jid,
			{ poll: { name, values: pollVote, selectableCount } },
			withQuoted(options, quoted)
		)
	}

	const sendQuiz = (
		jid: string,
		name: string,
		pollVote: string[] = [],
		answer = '',
		options: MiscMessageGenerationOptions = {},
		quoted: WAMessage | null = null
	): Promise<WAMessage | undefined> =>
		extendedSock.sendMessage(
			jid,
			{
				poll: {
					name,
					values: pollVote,
					selectableCount: 1,
					type: 'QUIZ',
					answer: { optionName: answer }
				}
			},
			withQuoted(options, quoted)
		)

	const sendPtv = (
		jid: string,
		ptv: WAMediaUpload,
		options: MiscMessageGenerationOptions = {},
		quoted: WAMessage | null = null
	): Promise<WAMessage | undefined> =>
		extendedSock.sendMessage(jid, { video: ptv, ptv: true }, withQuoted(options, quoted))

	const sendButton = (
		jid: string,
		text: string,
		buttons: ReplyButton[],
		options: MiscMessageGenerationOptions & { footer?: string } = {}
	): Promise<WAMessage | undefined> => {
		const { footer, ...messageOptions } = options
		return sock.sendMessage(jid, { replyButtons: { body: text, footer, buttons } }, messageOptions)
	}

	/** Ambil metadata channel dari link / JID / kode undangan. */
	const fetchChannelMetadata = async (channel: string) => {
		const target = resolveChannelTarget(channel)
		if (!target) {
			throw new Error(`Input channel tidak valid: ${channel}`)
		}

		return sock.newsletterMetadata(target.type, target.key)
	}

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
	}

	// the socket layers copy each other with `...sock`, which turns getters into the
	// value they had when the socket was created; define the live ones on the final object
	const { creds } = sock.authState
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
	}) as typeof extendedSock & {
		/** Where the socket is in its life: see `SocketStatus`. */
		readonly status: SocketStatus
	}
}

export default makeWASocket
