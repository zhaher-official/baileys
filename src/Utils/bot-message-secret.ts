const MAX_SECRETS_PER_CHAT = 20

// Outgoing @bot message id → messageSecret
const botMessageSecrets = new Map<string, Buffer>()
// Recent secrets per chat, newest first, so a reply can find the secret by chat
const botRecentSecretsByChat = new Map<string, Array<{ id: string; secret: Buffer }>>()

const pushRecentChatSecret = (chatJid: string, id: string, secretBuf: Buffer) => {
	const existing = botRecentSecretsByChat.get(chatJid) || []
	const filtered = existing.filter(item => item.id !== id && !item.secret.equals(secretBuf))
	filtered.unshift({ id, secret: secretBuf })
	if (filtered.length > MAX_SECRETS_PER_CHAT) {
		filtered.length = MAX_SECRETS_PER_CHAT
	}
	botRecentSecretsByChat.set(chatJid, filtered)
}

/** Remember the messageSecret of an outgoing @bot message, keyed by message id and optionally by chat. */
export const setBotMessageSecret = (
	id: string | undefined,
	secret: string | Buffer | Uint8Array | undefined,
	chatJid?: string
): void => {
	if (!id || !secret) return
	let buf: Buffer
	if (Buffer.isBuffer(secret)) {
		buf = secret
	} else if (secret instanceof Uint8Array) {
		buf = Buffer.from(secret.buffer, secret.byteOffset, secret.byteLength)
	} else if (typeof secret === 'string') {
		buf = Buffer.from(secret, 'base64')
	} else {
		return
	}
	botMessageSecrets.set(id, buf)
	if (chatJid) {
		pushRecentChatSecret(chatJid, id, buf)
	}
}
