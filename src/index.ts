/**
 * Baileys is a TypeScript library for the WhatsApp Web API.
 *
 * - Documentation: https://baileys.wiki
 * - Self-hosting checklist: https://baileys.wiki/production
 * - Project status and maintainers: https://baileys.wiki/status
 * - WhatsApp Web protobuf and MEX browser: https://sentinel.polymorfa.com
 *
 * @packageDocumentation
 */
import makeWASocket from './Socket/index'

export { proto } from 'protococktail'
export * from './Utils/index'
export * from './Types/index'
export * from './Defaults/index'
export * from './WABinary/index'
export * from './WAM/index'
export * from './WAUSync/index'

export type WASocket = ReturnType<typeof makeWASocket>
export { makeWASocket }
export default makeWASocket

// Fitur tambahan gaya Sakata (Socket layer & helper)
export { imup, detectLuxuMessageType } from './Socket/luxu'
export type { LuxuMessageType, LuxuUtils } from './Socket/luxu'
export { buildAlbumPayload, buildAlbumChildContent } from './Socket/message-builder'
export { PRIVACY_MEX_IDS } from './Socket/privacy'
export { PASSKEY_MEX_IDS } from './Socket/passkey'
export { INTEROP_MEX_QUERY_IDS, INTEGRATOR_BIRDYCHAT, INTEGRATOR_HAIKET } from './Socket/interop'
export { USERNAME_QUERY_IDS, USERNAME_CHECK_RESULT, USERNAME_SOURCE } from './Socket/username'
// Fitur dari dnika-family/baileys
export { wMexQuery } from './Socket/mex'
export {
	extractNewsletterMetadata,
	parseNewsletterUpdates,
	NEWSLETTER_JOB_MUTATION_QUERY_ID
} from './Socket/newsletter'
export type { ExtractedNewsletterMetadata, NewsletterFetchedUpdate } from './Socket/newsletter'

export {
	ENDPOINTS,
	WWW_GQL_IDS,
	FACEBOOK_GQL_IDS,
	WAMO_GQL_IDS,
	CLIENT_PERSIST_GQL_IDS,
	executeWWWGraphQL,
	executeFacebookGraphQL,
	executeWamoGraphQL
} from './Socket/graphql'
