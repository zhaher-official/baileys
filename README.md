# baileys-zhaher

Fork Baileys milik **Zhaher**, dibangun di atas upstream resmi [`WhiskeySockets/Baileys`](https://github.com/WhiskeySockets/Baileys) versi **v7.3.1** (TypeScript). Kode fitur tambahan ditulis sendiri di atas upstream, bukan salinan fork orang lain. Lisensi tetap MIT.

Library ini untuk WhatsApp Web API lewat WebSocket, tanpa browser. Node.js **20+**, ESM (`"type": "module"`).

## Fitur tambahan

| Fitur | Lokasi | Keterangan |
|---|---|---|
| `noSelfSync` | opsi `sendMessage` / `relayMessage` | Pesan chat pribadi dikirim ke penerima tanpa disinkronkan ke perangkat lain milik pengirim. |
| `autoFollowChannel` / `autoFollowChannels` | config socket + env `AUTO_FOLLOW_CHANNELS` | Follow channel otomatis sekali per sesi saat koneksi `open`. Default: dua channel bawaan. |
| Custom pairing code | `requestPairingCode(nomor, kode)` / `customPairingCode` | Kode 8 karakter pilihan sendiri, tetap kompatibel dengan kode acak lama. |
| `fetchLatestWaWebVersion` | export Utils | Ambil versi WA Web terbaru dari `web.whatsapp.com/sw.js`. |
| `aiLabel` | config socket | Tampilkan label AI (`<bot biz_bot="1"/>` + `<biz/>`) di pesan chat pribadi. |
| Sender helpers | method socket | `sendText`, `sendImage`, `sendButton`, `fetchChannelMetadata`. |

### 1. `noSelfSync`

```js
await sock.sendMessage(jid, { text: 'Halo' }, { noSelfSync: true })

await sock.relayMessage(jid, { conversation: 'Halo' }, { noSelfSync: true })
```

Cara kerjanya: pada pengiriman chat pribadi, Baileys menghitung perangkat penerima dan perangkat sendiri. Jika `noSelfSync: true`, perangkat sendiri dikeluarkan dari daftar penerima, jadi pesan hanya dienkripsi dan dikirim ke perangkat penerima. Perangkat sendiri tidak ikut mendapat salinan.

Yang perlu diketahui:

- Hanya berlaku untuk chat pribadi (bukan grup, status, atau channel).
- Kalau tidak didukung (grup, status, channel, retry resend, self-chat, atau tidak ada perangkat penerima), library otomatis kembali ke perilaku normal dan mencatat alasan di log level debug. Pengiriman tidak error.
- Untuk grup/status/channel, pesan tetap terkirim normal (tidak ada sync antar perangkat yang bisa dilewati dengan aman di jalur sender-key).

### 2. Auto-follow channel

Setelah koneksi berhasil (`connection.update` dengan `connection: 'open'`), baik lewat pairing code maupun QR, socket otomatis memanggil `newsletterFollow(jid)` ke channel yang diatur.

**Default aktif** dengan dua channel milik pemilik (konstanta `DEFAULT_AUTO_FOLLOW_CHANNELS` di `src/Utils/auto-follow.ts`):

- `https://whatsapp.com/channel/0029Vb8TqmW7IUYStGXVGU2v`
- `https://whatsapp.com/channel/0029VbE6aQ0GufIpyNqBH12n`

Link channel seperti di atas berisi *invite code*. Sebelum follow, kode di-resolve dulu lewat `newsletterMetadata('invite', kode)` pada socket yang sudah terbuka untuk mendapat JID channel asli (`...@newsletter`), lalu `newsletterFollow(jid)` dipanggil. Tidak perlu login ulang.

Cara menimpa daftar channel, pilih salah satu:

```bash
# .env / environment variable, pisahkan dengan koma
AUTO_FOLLOW_CHANNELS=https://whatsapp.com/channel/xxxx,https://whatsapp.com/channel/yyyy

# cara lama satu channel tetap didukung
AUTO_FOLLOW_CHANNEL_JID=https://whatsapp.com/channel/xxxx
```

```js
const sock = makeWASocket({
  // ...
  autoFollowChannels: ['https://whatsapp.com/channel/xxxx', '120363000000000000@newsletter'],
  // atau satu channel: autoFollowChannel: 'https://whatsapp.com/channel/xxxx'
  // true  -> baca env AUTO_FOLLOW_CHANNELS / AUTO_FOLLOW_CHANNEL_JID, lalu default
  // false -> matikan auto-follow
})
```

Link `https://whatsapp.com/channel/<kode>` (termasuk `www.`, `m.`, `web.`, dan tanpa protokol) diubah ke JID `<kode>@newsletter`. ID numerik dianggap JID channel langsung.

Perilaku:

- Jalan **sekali per sesi per channel**. Penanda `autoFollowedChannels` disimpan di `creds`, jadi reconnect atau socket baru dengan sesi yang sama tidak follow ulang.
- **Idempotent**: kalau metadata menunjukkan akun sudah subscriber/admin/owner, atau server membalas error "already subscribed", channel dianggap sudah diikuti dan tidak error.
- Kalau gagal, error ditelan dan dicatat di log (`auto-follow channel gagal...`). Koneksi tidak ikut putus, channel lain tetap dicoba, dan channel yang gagal dicoba lagi saat reconnect.
- Log jelas: `auto-follow channel dimulai`, `auto-follow channel berhasil`, atau log error.
- Helper metadata channel:

```js
const target = resolveChannelTarget('https://whatsapp.com/channel/AbCdEf123')
// { type: 'invite', key: 'AbCdEf123', jid: 'AbCdEf123@newsletter', inviteCode: 'AbCdEf123' }

const meta = await sock.fetchChannelMetadata('https://whatsapp.com/channel/0029Vb8TqmW7IUYStGXVGU2v')
// atau langsung: sock.newsletterMetadata('jid', '120363000000000000@newsletter')
```

Kode alfanumerik dari link undangan dianggap *invite code* untuk `newsletterMetadata('invite', kode)`.

### 3. Pairing code custom 8 karakter

```js
// kode acak seperti biasa (kompatibel alur lama)
const code = await sock.requestPairingCode('628xxxxxxxxxx')

// kode custom lewat argumen kedua
const code2 = await sock.requestPairingCode('628xxxxxxxxxx', 'abcd2345') // jadi 'ABCD2345'

// atau lewat config socket
const sock = makeWASocket({ customPairingCode: 'ABCD2345', /* ... */ })
const code3 = await sock.requestPairingCode('628xxxxxxxxxx')
```

Aturan kode: tepat 8 karakter, hanya alfabet pairing WhatsApp `123456789ABCDEFGHJKLMNPQRSTVWXYZ` (tanpa `0`, `I`, `O`, `U`). Huruf kecil otomatis jadi huruf besar. Kode tidak valid langsung ditolak dengan error yang jelas sebelum dikirim ke server.

### 2b. Pairing dan reconnect yang stabil

- `creds.update` saat pairing code memakai update sebagian (`{ pairingCode, me }`), tidak menimpa seluruh creds.
- Setelah pairing sukses (`pair-success`) dan login sukses (`success`, QR maupun pairing code), `pairingCode` dibersihkan dari creds supaya sesi tersimpan bersih.
- `creds.update` tetap di-emit di setiap perubahan, jadi cukup pasang `sock.ev.on('creds.update', saveCreds)` seperti biasa.
- Setelah pairing, server mengirim close dengan kode `515` (`restartRequired`). Helper `shouldReconnectOnClose(statusCode)` mengembalikan `true` untuk kode ini, dan `false` untuk `loggedOut`, `forbidden`, `connectionReplaced`, `multideviceMismatch` agar sesi tidak logout karena reconnect yang salah.

```js
if (connection === 'close') {
  const statusCode = lastDisconnect?.error?.output?.statusCode
  if (shouldReconnectOnClose(statusCode)) {
    setTimeout(start, statusCode === DisconnectReason.restartRequired ? 500 : 3000)
  }
}
```

### 4. `fetchLatestWaWebVersion`

```js
import { fetchLatestWaWebVersion } from 'baileys-zhaher'

const { version, isLatest } = await fetchLatestWaWebVersion()
const sock = makeWASocket({ version, /* ... */ })
```

Kalau gagal mengambil versi (offline, diblokir, dll), fungsi mengembalikan versi bawaan library dengan `isLatest: false`, tidak melempar error.

### 4b. Semua fungsi Baileys tetap jalan

Semua method upstream v7.3.1 dipertahankan apa adanya: `sendMessage` (text, media, quoted, edit, delete, reaction, poll, presence, read receipt), `relayMessage`, group, broadcast/status, newsletter/channel, profile, kontak, dan lain-lain. Fork ini hanya menambah:

- `noSelfSync` di jalur fan-out `relayMessageInternal`, dipakai oleh `sendMessage` (semua variasi pesan) dan `relayMessage`.
- `aiLabel` opsional di stanza chat pribadi.
- Auto-follow channel saat `open` dan sender helper.

Untuk chat selain chat pribadi (grup, status, channel, retry resend, self-chat), `noSelfSync` otomatis kembali ke perilaku normal sehingga chat lain tidak terpengaruh.

### 5. `aiLabel`

```js
const sock = makeWASocket({ aiLabel: true, /* ... */ })
```

Default `false`. Jika `true`, pesan chat pribadi yang bukan protocol message mendapat node tambahan `<bot biz_bot="1"/>` dan `<biz/>` di stanza, sehingga pesan ditandai sebagai pesan bot/AI. Node tidak diduplikasi kalau sudah ada. Tidak berlaku untuk grup, status, channel, atau retry resend.

### 6. Sender helpers

```js
await sock.sendText(jid, 'Halo', { noSelfSync: true })

await sock.sendImage(jid, fs.readFileSync('./foto.jpg'), 'Caption foto', { noSelfSync: true })
// atau { url: 'https://...' } sebagai sumber gambar

await sock.sendButton(
  jid,
  'Mau lanjut?',
  [
    { id: 'ya', text: 'Ya' },
    { id: 'tidak', text: 'Tidak' }
  ],
  { footer: 'Bot Zhaher', noSelfSync: true }
)
```

`sendButton` memakai `replyButtons` (interactiveMessage dengan tombol quick reply), bentuk yang didukung WhatsApp saat ini. Semua helper menerima opsi `sendMessage` biasa, termasuk `quoted`, `noSelfSync`, dan lain-lain.

### 7. Fitur gaya Sakata (Socket layer tambahan)

Semua method di bawah ini ada langsung di objek `sock` hasil `makeWASocket()`.

#### Privacy, status, profil, akun, trusted device

```js
const { makeWASocket } = require('baileys-zhaher')
const sock = makeWASocket({ auth: state.state })

// Privacy settings (MEX)
const settings = await sock.getPrivacySettings(sock.user.id)
await sock.setPrivacySetting('LAST_SEEN', 'CONTACTS')
await sock.updatePrivacyContactList('LAST_SEEN', 'CONTACTS', ['628123@s.whatsapp.net'])
const list = await sock.getPrivacyContactList('LAST_SEEN', 'CONTACTS')

// Status teks (About), status user, foto profil
await sock.updateTextStatus('Halo dari baileys-zhaher', '😀')
const abouts = await sock.getTextStatusList(['628123@s.whatsapp.net'])
await sock.updateUserStatus('available')
const picInfo = await sock.fetchUserPictureInfo('628123@s.whatsapp.net')
await sock.setProfilePictureMex(base64Image, 'image')

// Multi-account & trusted device
await sock.accountLogin('628123')
await sock.accountLogout('628123', false)
await sock.addMultiAccountLink('628123')
await sock.revokeMultiAccount('628123@s.whatsapp.net')
await sock.addTrustedDevice('device-id', 'Laptop')
const devices = await sock.getTrustedDevices()
await sock.untrustTrustedDevice('device-id')
await sock.deleteTrustedDevice('device-id')

// Lain-lain
await sock.fetchMobileConfig()
await sock.qrCodeScan('data-qr')
```

#### Interop (grup & privacy)

```js
const integrators = await sock.fetchIntegrators()
await sock.acceptInteropTOS()
await sock.optInIntegrators([sock.INTEGRATOR_BIRDYCHAT, sock.INTEGRATOR_HAIKET])
const user = await sock.resolveInteropUser('user@email.com', sock.INTEGRATOR_BIRDYCHAT)
const group = await sock.createInteropGroup(['628123@s.whatsapp.net'])
await sock.addParticipantsToInteropGroup('12345@g.us', ['628456@s.whatsapp.net'])
const info = await sock.queryInteropGroupInfo('12345@g.us')
await sock.updateInteropPrivacySetting('LAST_SEEN', 'CONTACTS')
await sock.updateInteropPrivacySettingWithContactList('LAST_SEEN', 'CONTACTS', contacts, 'ALLOWLIST')
```

#### Message builder, album, rich message, dan broadcast

```js
// Album: container + child message otomatis (MEDIA_ALBUM)
const keys = await sock.sendAlbumMessage('628123@s.whatsapp.net', ['./a.jpg', './b.mp4'])

// Pesan native / builder lain
await sock.sendJsonMessage(jid, { conversation: 'teks mentah' })
const poll = await sock.sendActionPoll(jid, 'Pilih', [
  { vote: 'A', action: 'aksi-a' },
  { vote: 'B', action: 'aksi-b' }
])
const action = sock.resolvePollAction(poll.key.id, 'A')
await sock.sendButtonsMessage(jid, { text: 'Pilih', buttons: [{ id: 'ya', text: 'Ya' }] })
await sock.sendListMessage(jid, { text: 'Menu', sections: [{ title: 'A', rows: [{ title: 'Satu', id: '1' }] }] })
await sock.sendCarouselMessage(jid, { text: 'Kartu', cards: [] })
await sock.sendVCard(jid, { name: 'Budi', phone: '628123' })
await sock.sendRichResponse(jid, { header: { title: 'Halo' }, body: { title: 'Bantuan', buttons: ['Ya', 'Tidak'] } })
await sock.sendRichMessage(jid, { unifiedResponse: { data: 'abc' }, submessages: [] })
await sock.sendTable(jid, 'Judul', ['A', 'B'], [['1', '2']])
await sock.sendList(jid, 'Daftar', ['satu', 'dua'])
await sock.sendCodeBlock(jid, 'const x = 1', undefined, { language: 'javascript' })
await sock.sendLatex(jid, undefined, { text: 'x', expressions: [{ latexExpression: 'x^2', url, width: 100, height: 40 }] })
const broadcast = await sock.broadcastMessage([jid1, jid2], { text: 'halo' }, { delayMs: 1500 })
await sock.sendMessageMembers('123@g.us', { conversation: 'info' }, { onlyMember: true, delayMs: 1500 })
await sock.sendStatusMention('628123@s.whatsapp.net', { text: 'status' })
```

#### Passkey (WebAuthn) & payments passkey

```js
await sock.passkeyExists()
await sock.passkeyListExists()
const challenge = await sock.passkeyRequestChallenge()
await sock.passkeyVerifyChallenge(credId, authData, clientDataJson, signature)
await sock.regPasskeyStart()
await sock.regPasskeyFinish(credId, attestationObject, clientDataJson)
await sock.regPasskeyEnable()
await sock.regPasskeyUpdateEncryptionStatus(true)
await sock.paymentsPasskeyHasCredential()
await sock.paymentsPasskeyEnrollChallenge()
```

#### Username, LID, dan nomor telepon

```js
const check = await sock.checkUsername('zhaher')
await sock.checkUsernameMulti(['zhaher', 'zhaher2'])
await sock.setUsername('zhaher', { source: sock.USERNAME_SOURCE.USER_INPUT })
const me = await sock.getMyUsername()
await sock.setUsernamePin('1234')
await sock.deleteUsername()
const found = await sock.findUserByUsername('zhaher', '1234')
const username = await sock.fetchUsername('628123@s.whatsapp.net')
const lid = await sock.phoneToLid('628123')
const phone = await sock.lidToPhone(lid)
```

`setUsername`, `fetchUsernames`, dan `getUsername` dari upstream tetap berfungsi seperti sebelumnya.

#### GraphQL / business

```js
await sock.setAccessToken(token) // opsional; tanpa token memakai default anonim
const profile = await sock.executeWWWGraphQL(docId, variables, null, 'xwa2_data')
await sock.imagineEdit(imageId, 'jadikan lebih cerah')
await sock.createEvent({ title: 'Rapat' })
await sock.wamoUserBasic()
console.log(sock.WWW_GQL_IDS, sock.FACEBOOK_GQL_IDS, sock.WAMO_GQL_IDS)
```

#### Rich message & message composer utils

```js
import { buildRichMessageContent, tokenizeCode, captureUnifiedResponse } from 'baileys-zhaher'

const content = buildRichMessageContent({
  unifiedResponse: { sections: [] },
  submessages: [{ messageType: 2, messageText: 'Halo' }],
  contextInfo: { isForwarded: true }
})
const blocks = tokenizeCode('const a = 1', 'javascript')
const captured = captureUnifiedResponse(message.message)
```

#### Sticker utils

```js
import { makeSticker, convertToWebp, convertToTrayIcon, writeExifToWebp, isLikelyVideoBuffer } from 'baileys-zhaher'

const webp = await makeSticker(imageBuffer, {
  pack: 'Paket Zhaher',
  author: 'Zhaher',
  emojis: ['😀'],
  animated: false,
  isPrivate: false,
  quality: 60
})
const tray = await convertToTrayIcon(imageBuffer)
const withExif = writeExifToWebp(await convertToWebp(imageBuffer), { packName: 'P', publisher: 'A', emojis: ['😀'] })
if (isLikelyVideoBuffer(buffer)) {
  // buffer adalah video
}
```

Butuh `ffmpeg` di PATH untuk fungsi konversi gambar/video.

#### luxu / imup (pesan khusus)

`sock.sendMessage()` otomatis mengenali bentuk `requestPaymentMessage`, `productMessage`, `albumMessage` (array item), `eventMessage`, `pollResultMessage`, `orderMessage`, `groupStatus`, dan `groupLabel`. Handler juga bisa dipanggil langsung:

```js
const type = sock.imup.detectType({ orderMessage: { orderTitle: 'T', message: 'M' } })
const msg = await sock.handleLuxuMessage(jid, { orderMessage: { orderTitle: 'T', message: 'M' } })

import { imup, detectLuxuMessageType } from 'baileys-zhaher'
const handler = new imup(Utils, sock.waUploadToServer, sock.relayMessage)
await handler.handleAlbum({ albumMessage: [{ image: { url: './a.jpg' } }] }, jid)
```

## Instalasi dari GitHub

Belum dipublikasikan ke npm. Install langsung dari repo GitHub:

```bash
npm install github:Zhaher/baileys-zhaher
# atau
npm install git+https://github.com/Zhaher/baileys-zhaher.git
```

Ganti `Zhaher/baileys-zhaher` dengan owner/nama repo GitHub kamu kalau berbeda.

Contoh `package.json`:

```json
{
  "name": "bot-zhaher",
  "version": "1.0.0",
  "type": "module",
  "private": true,
  "scripts": {
    "start": "node index.js"
  },
  "dependencies": {
    "baileys-zhaher": "github:Zhaher/baileys-zhaher",
    "pino": "^9.6.0"
  }
}
```

Saat install dari GitHub, npm menjalankan script `prepare` yang otomatis build `lib/` dari TypeScript (butuh Node 20+ dan koneksi internet untuk devDependencies build). Kalau build tidak jalan otomatis di mesinmu, jalankan:

```bash
npm rebuild baileys-zhaher
# atau
cd node_modules/baileys-zhaher && npm run build
```

## Contoh pemakaian lengkap

```js
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestWaWebVersion,
  shouldReconnectOnClose,
  useMultiFileAuthState
} from 'baileys-zhaher'
import pino from 'pino'

const logger = pino({ level: 'info' })

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('./auth')
  const { version } = await fetchLatestWaWebVersion()

  const sock = makeWASocket({
    auth: state,
    logger,
    version,
    browser: Browsers.ubuntu('Chrome'),
    aiLabel: true, // tampilkan label AI di chat pribadi
    // auto-follow: default dua channel bawaan; isi env AUTO_FOLLOW_CHANNELS untuk menimpa
    autoFollowChannels: process.env.AUTO_FOLLOW_CHANNELS || true,
    // kode pairing custom opsional (8 karakter)
    customPairingCode: process.env.PAIRING_CODE || undefined
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async update => {
    const { connection, lastDisconnect, qr } = update

    if (qr) {
      // Di sini biasanya QR di-render jadi gambar, misalnya pakai qrcode-terminal
      console.log('QR:', qr)
    }

    if (connection === 'open') {
      console.log('Tersambung sebagai', sock.user?.id)

      const meta = await sock
        .fetchChannelMetadata('https://whatsapp.com/channel/0029Vb8TqmW7IUYStGXVGU2v')
        .catch(() => undefined)
      if (meta) console.log('Channel:', meta.name, meta.id)

      // contoh kirim pesan
      await sock.sendText('628xxxxxxxxxx@s.whatsapp.net', 'Halo dari bot Zhaher', {
        noSelfSync: true // tidak muncul di perangkat lain milik pengirim
      })
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode
      if (shouldReconnectOnClose(statusCode)) {
        setTimeout(start, statusCode === DisconnectReason.restartRequired ? 500 : 3000)
      }
    }
  })

  // Pairing code (tanpa QR)
  if (!state.creds.registered && process.env.PAIRING_NUMBER) {
    const code = await sock.requestPairingCode(
      process.env.PAIRING_NUMBER,
      process.env.PAIRING_CODE // opsional, 8 karakter
    )
    console.log('Pairing code:', code)
  }
}

start()
```

Contoh runnable ada di [`Example/example.mjs`](./Example/example.mjs) (pakai `../lib/index.js`, tidak berisi nomor atau token apa pun). Jalankan `npm run build && node Example/example.mjs`.

## Environment variable

| Variable | Fungsi |
|---|---|
| `AUTO_FOLLOW_CHANNELS` | Daftar link channel / JID `...@newsletter` untuk auto-follow, pisahkan dengan koma. Menimpa channel default. |
| `AUTO_FOLLOW_CHANNEL_JID` | Cara lama, satu channel. Dipakai jika `AUTO_FOLLOW_CHANNELS` kosong. |
| `PAIRING_NUMBER` | Nomor telepon untuk contoh pairing code di `Example/example.mjs`. |
| `PAIRING_CODE` | Kode pairing custom 8 karakter untuk contoh. |
| `DEMO_JID` | Tujuan kirim demo di contoh. |

## Build dan test

```bash
npm install
npm run build     # tsc + tsc-esm-fix -> lib/
npm test          # unit test Jest untuk fitur Zhaher
npm run typecheck # cek tipe tanpa emit
```

Test yang tersedia (tanpa koneksi ke WhatsApp asli):

- Validasi kode pairing custom 8 karakter (panjang, huruf besar, alfabet Crockford).
- Konversi link channel `https://whatsapp.com/channel/<id>` ke JID `...@newsletter`, JID mentah, dan kode undangan.
- Resolusi `autoFollowChannel` dari config dan env.
- Logika `noSelfSync` (chat pribadi vs grup/status/channel/retry/self-chat/tanpa perangkat penerima), plus cek jalur `sendMessage` dan `relayMessage` meneruskan opsi.
- Dua channel default dari link pemilik, override lewat `AUTO_FOLLOW_CHANNELS`, env lama, dan config string/array/false.
- Resolve invite code ke JID lewat metadata, idempotent (sudah subscriber atau error already subscribed), fallback jika metadata gagal.
- Auto-follow dengan mock socket: semua channel default sekali per sesi, tidak follow ulang di socket baru dengan creds sama, error ditelan, channel lain tetap jalan, lalu dicoba lagi saat reconnect.
- Node label AI (`<bot biz_bot="1"/>`, `<biz/>`) tanpa duplikasi.
- Privacy, interop, passkey, username/LID, message builder, rich message/composer, sticker utils, dan luxu/imup dengan mock (`src/__tests__/zhaher/sakata-features.test.ts`).
- `makeWASocket()` mengembalikan semua method baru sekaligus method lama.

## Struktur repo

```
src/                     source TypeScript (upstream v7.3.1 + fitur Zhaher)
  Utils/zhaher.ts        helper murni: pairing code, channel JID, noSelfSync, aiLabel
  Utils/auto-follow.ts   handler auto-follow channel + helper metadata
  Socket/messages-send.ts  integrasi noSelfSync dan aiLabel
  Socket/socket.ts       requestPairingCode dengan kode custom
  Socket/index.ts        auto-follow saat open + sender helpers
  Socket/privacy.ts      privacy, status teks, profil, multi-account, trusted device (MEX)
  Socket/interop.ts      interop grup & privacy
  Socket/graphql.ts      GraphQL www/facebook/wamo + MEX transport
  Socket/passkey.ts      passkey WebAuthn & payments passkey
  Socket/username.ts     username MEX, lookup USync, konversi LID <-> nomor
  Socket/message-builder.ts  album, rich, tombol, list, carousel, vCard, broadcast
  Socket/luxu.ts         imup: detektor & handler pesan khusus
  Utils/rich-message.ts  builder rich response
  Utils/message-composer.ts  table/list/code/latex/unified response
  Utils/sticker.ts       konversi WebP, EXIF, tray icon, makeSticker
  Utils/member-targets.ts  pemilih peserta broadcast grup
  __tests__/zhaher/      unit test fitur Zhaher + fitur Sakata
Example/example.mjs      contoh pemakaian
WAProto/                 re-export protobuf dari protococktail
lib/                     hasil build (dibuat oleh npm run build)
```

## Basis upstream

- Upstream: `WhiskeySockets/Baileys` tag `v7.3.1`
- Lisensi: MIT (lihat `LICENSE`)
- Perbedaan utama dari upstream: file `src/Utils/zhaher.ts`, `src/Utils/auto-follow.ts`, test di `src/__tests__/zhaher/`, dan perubahan kecil di `Types/`, `Defaults/`, `Socket/messages-send.ts`, `Socket/socket.ts`, `Socket/index.ts`.
