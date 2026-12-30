/**
 * Contoh pemakaian baileys-zhaher.
 *
 * Tidak ada nomor, token, atau akun WhatsApp asli di file ini.
 * Isi lewat environment variable saat menjalankan:
 *   PAIRING_NUMBER=628xxxxxxxxxx
 *   PAIRING_CODE=ABCD2345              (opsional, 8 karakter)
 *   AUTO_FOLLOW_CHANNELS=link1,link2   (opsional, menimpa dua channel default)
 *   DEMO_JID=628xxxxxxxxxx@s.whatsapp.net   (opsional, untuk kirim demo)
 *
 * Jalankan: npm run build && node Example/example.mjs
 */
import makeWASocket, {
	Browsers,
	DisconnectReason,
	fetchLatestWaWebVersion,
	shouldReconnectOnClose,
	useMultiFileAuthState
} from '../lib/index.js'
import pino from 'pino'

const logger = pino({ level: process.env.LOG_LEVEL || 'info' })
let reconnectTimer

async function start() {
	const { state, saveCreds } = await useMultiFileAuthState(process.env.AUTH_DIR || './auth')
	const { version, isLatest } = await fetchLatestWaWebVersion()
	logger.info({ version, isLatest }, 'pakai versi WA Web')

	const sock = makeWASocket({
		auth: state,
		logger,
		version,
		browser: Browsers.ubuntu('Chrome'),
		aiLabel: process.env.AI_LABEL === 'true',
		// Default: dua channel bawaan (lihat DEFAULT_AUTO_FOLLOW_CHANNELS).
		// Isi env AUTO_FOLLOW_CHANNELS (dipisah koma) atau opsi ini untuk menimpa.
		...(process.env.AUTO_FOLLOW_CHANNELS ? { autoFollowChannels: process.env.AUTO_FOLLOW_CHANNELS } : {}),
		// Kode pairing custom default (opsional, 8 karakter)
		customPairingCode: process.env.PAIRING_CODE || undefined
	})

	// Simpan creds setiap ada perubahan (wajib, supaya sesi tidak hilang setelah pairing/reconnect).
	sock.ev.on('creds.update', saveCreds)

	sock.ev.on('connection.update', async update => {
		const { connection, lastDisconnect, qr, isNewLogin } = update

		if (qr) {
			console.log('Scan QR ini (atau render sendiri jadi gambar):')
			console.log(qr)
		}

		if (isNewLogin) {
			logger.info('pairing berhasil, koneksi akan restart otomatis')
		}

		if (connection === 'open') {
			logger.info({ me: sock.user?.id }, 'tersambung')

			if (process.env.DEMO_JID) {
				const jid = process.env.DEMO_JID

				await sock.sendText(jid, 'Halo dari baileys-zhaher', { noSelfSync: true })

				await sock.sendButton(
					jid,
					'Pilih salah satu:',
					[
						{ id: 'ya', text: 'Ya' },
						{ id: 'tidak', text: 'Tidak' }
					],
					{ footer: 'baileys-zhaher', noSelfSync: true }
				)
			}
		}

		if (connection === 'close') {
			const statusCode = lastDisconnect?.error?.output?.statusCode
			const reason = lastDisconnect?.error?.message
			logger.warn({ statusCode, reason }, 'koneksi tertutup')

			if (shouldReconnectOnClose(statusCode)) {
				// 515 (restart required) terjadi setelah pairing: reconnect cepat tanpa login ulang.
				const delay = statusCode === DisconnectReason.restartRequired ? 500 : 3000
				clearTimeout(reconnectTimer)
				reconnectTimer = setTimeout(() => {
					start().catch(err => logger.error({ err }, 'gagal reconnect'))
				}, delay)
			} else {
				logger.warn('sesi tidak reconnect (logout / diganti perangkat lain)')
			}
		}
	})

	if (!state.creds.registered && process.env.PAIRING_NUMBER) {
		const code = await sock.requestPairingCode(process.env.PAIRING_NUMBER, process.env.PAIRING_CODE)
		console.log('Pairing code:', code)
	}
}

start().catch(err => {
	logger.error({ err }, 'fatal')
	process.exit(1)
})
