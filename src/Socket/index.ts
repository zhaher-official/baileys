import { DEFAULT_CONNECTION_CONFIG } from '../Defaults'
import type {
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

	// Sender helpers sederhana (fitur Zhaher)
	const sendText = (
		jid: string,
		text: string,
		options: MiscMessageGenerationOptions = {}
	): Promise<WAMessage | undefined> => sock.sendMessage(jid, { text }, options)

	const sendImage = (
		jid: string,
		image: WAMediaUpload,
		caption = '',
		options: MiscMessageGenerationOptions = {}
	): Promise<WAMessage | undefined> => sock.sendMessage(jid, { image, caption }, options)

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
