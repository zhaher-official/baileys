# Baileys

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](package.json)

A feature-rich WebSocket library for interacting with WhatsApp Web, forked from [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys) v7.3.1 (TypeScript) and extended with extra helpers, newer WhatsApp protocol support, and quality-of-life features.

No browser needed. Runs on Node.js 20+, ESM only.

---

## Why this fork

- **Everything from upstream works.** All original Baileys APIs, events, and stores are still there.
- **Extra helpers on the socket.** Sending text, images, buttons, and more without extra boilerplate.
- **Newer WhatsApp features.** LID users, usernames, privacy and status settings, newsletters, passkeys, interop, and rich interactive messages.
- **Silent send option.** `noSelfSync` lets you send a private message without syncing it to your other linked devices.
- **Stable pairing.** Pairing codes work with random or custom 8-character codes, with reconnect handling.
- **Typed.** Full TypeScript source and `.d.ts` files in `lib/` for autocomplete and type checking.
- **Tested.** Automated test suite included in `src/__tests__`.

---

## Installation

```bash
npm install github:zhaher-official/baileys
```

Or add it to `package.json`:

```json
{
  "dependencies": {
    "@whiskeysockets/baileys": "github:zhaher-official/baileys"
  }
}
```

This package is ESM only. On CommonJS projects use dynamic `import()` or a recent Node.js version that supports `require(esm)`.

---

## Quick start

```js
import makeWASocket, {
  useMultiFileAuthState,
  fetchLatestWaWebVersion,
  DisconnectReason
} from 'baileys'

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('./session')
  const { version } = await fetchLatestWaWebVersion()

  const sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async ({ connection, qr, lastDisconnect }) => {
    if (qr) console.log('QR:', qr)

    if (connection === 'open') {
      console.log('Connected')
    }

    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode
      if (code !== DisconnectReason.loggedOut) start()
    }
  })

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const m = messages[0]
    if (!m?.message) return
    console.log('Message from', m.key.remoteJid)
  })

  // Pairing code (when not logged in yet)
  if (!sock.authState.creds.registered) {
    const code = await sock.requestPairingCode('628xxxxxxxxxx')
    console.log('Pairing code:', code)
  }
}

start()
```

### Pairing code

- `sock.requestPairingCode(number)` returns a random 8-character code.
- `sock.requestPairingCode(number, 'ABCD1234')` uses your own 8-character code.

---

## Sending messages

### Text, media, and quick helpers

```js
await sock.sendMessage(jid, { text: 'Hello' })
await sock.sendMessage(jid, { image: { url: 'https://example.com/a.jpg' }, caption: 'Photo' })
await sock.sendMessage(jid, { video: { url: '...' }, caption: 'Video' })
await sock.sendMessage(jid, { document: { url: '...' }, fileName: 'file.pdf', mimetype: 'application/pdf' })
await sock.sendMessage(jid, { audio: { url: '...' }, mimetype: 'audio/mp4' })
```

Socket helpers also exist for common cases, such as `sendText`, `sendImage`, `sendButton`, and `fetchChannelMetadata`.

### Reply, forward, and edit

Use the standard Baileys API with `quoted`:

```js
await sock.sendMessage(jid, { text: 'Replying to you' }, { quoted: m })
await sock.sendMessage(jid, { forward: m, force: true })
await sock.sendMessage(jid, { text: 'New text', edit: m.key })
```

### `noSelfSync`

Send a private message that does not get synced to your other linked devices:

```js
await sock.sendMessage(jid, { text: 'Silent message' }, { noSelfSync: true })
```

Notes:

- Works for private chats only. In groups, status, channels, retries, and self-chats the option is ignored and the message is sent normally.
- No errors are thrown when the option is not supported.

### Interactive messages

Buttons, lists, carousels, albums, events, polls, products, and sticker packs are supported through the message builder:

```js
await sock.sendMessage(jid, {
  interactiveMessage: {
    header: 'Title',
    title: 'Choose an option',
    footer: 'Baileys',
    buttons: [
      {
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({
          display_text: 'Open website',
          url: 'https://example.com'
        })
      }
    ]
  }
})
```

Other message types include `albumMessage`, `eventMessage`, `pollResultMessage`, `productMessage`, `stickerPack`, `groupStatusMessage`, `requestPaymentMessage`, and more.

---

## Additional socket features

### Privacy, status, and profile

- Get and update privacy settings, contact lists, text status, user status, and profile picture.
- Fetch and manage trusted devices, linked profiles, and multi-account links.

### Newsletters and channels

- Follow, unfollow, create, update, mute, and fetch metadata or messages for newsletters.
- Automatic channel follow can be configured in the socket config or through the `AUTO_FOLLOW_CHANNELS` environment variable.

### Usernames and LID

- Check, set, remove, and resolve WhatsApp usernames.
- Resolve phone numbers and LID JIDs in both directions.

### Groups and communities

- Full group management: participants, invites, settings, ephemeral messages, history sharing, and admin reports.
- Community creation, linking, participants, requests, and settings.

### Interop

- Interop groups, user resolution, reachability settings, spam reporting, and privacy controls.

### Passkeys

- Register, verify, delete, and manage passkey credentials and payments passkey flows.

### Interactive, rich, and business messages

- Rich responses, code blocks, LaTeX, tables, lists, and unified responses.
- Business catalog, products, collections, orders, and business profiles.
- GraphQL queries for WhatsApp Web features.

### Media and sticker utilities

- Convert images, videos, and audio to WhatsApp-ready formats.
- Create WebP stickers with EXIF metadata.
- Generate tray icons and detect video buffers.

### Misc helpers

- `fetchLatestWaWebVersion()` to get the current WhatsApp Web version.
- Message builder for forwarded content, vCards, polls, albums, and buttons.
- `aiLabel` option to show the AI bot label on private messages.

---

## Stores and auth

- `useMultiFileAuthState` for file-based sessions.
- SQLite auth state support (`useSqliteAuthState`).
- In-memory store and keyed database stores.

---

## Project structure

```
src/        TypeScript source
lib/        Compiled output and type definitions
proto/      Protocol definitions
Example/    Example scripts
```

Build and test locally:

```bash
npm install
npm run build
npm test
```

---

## Important notes

- Always reply to `msg.key.remoteJid`. In private chats this may be a `@lid` JID, while the phone number JID is in `msg.key.remoteJidAlt`.
- In groups, the sender is `msg.key.participant` (alternative format in `msg.key.participantAlt`).
- Use responsibly. Automated or bulk messaging can violate WhatsApp's Terms of Service and get an account banned.

---

## Credits

Based on [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys), originally created by Adhiraj Singh.

## License

MIT. See [LICENSE](LICENSE).
