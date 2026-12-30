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
import makeWASocket from './Socket/index.js';
export { proto } from 'protococktail';
export * from './Utils/index.js';
export * from './Types/index.js';
export * from './Defaults/index.js';
export * from './WABinary/index.js';
export * from './WAM/index.js';
export * from './WAUSync/index.js';
export type WASocket = ReturnType<typeof makeWASocket>;
export { makeWASocket };
export default makeWASocket;
export { imup, detectLuxuMessageType } from './Socket/luxu.js';
export type { LuxuMessageType, LuxuUtils } from './Socket/luxu.js';
export { buildAlbumPayload, buildAlbumChildContent } from './Socket/message-builder.js';
export { PRIVACY_MEX_IDS } from './Socket/privacy.js';
export { PASSKEY_MEX_IDS } from './Socket/passkey.js';
export { INTEROP_MEX_QUERY_IDS, INTEGRATOR_BIRDYCHAT, INTEGRATOR_HAIKET } from './Socket/interop.js';
export { USERNAME_QUERY_IDS, USERNAME_CHECK_RESULT, USERNAME_SOURCE } from './Socket/username.js';
export { wMexQuery } from './Socket/mex.js';
export { extractNewsletterMetadata, parseNewsletterUpdates, NEWSLETTER_JOB_MUTATION_QUERY_ID } from './Socket/newsletter.js';
export type { ExtractedNewsletterMetadata, NewsletterFetchedUpdate } from './Socket/newsletter.js';
export { ENDPOINTS, WWW_GQL_IDS, FACEBOOK_GQL_IDS, WAMO_GQL_IDS, CLIENT_PERSIST_GQL_IDS, executeWWWGraphQL, executeFacebookGraphQL, executeWamoGraphQL } from './Socket/graphql.js';
