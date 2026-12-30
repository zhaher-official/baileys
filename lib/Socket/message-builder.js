import { Boom } from '@hapi/boom';
import { randomBytes } from 'node:crypto';
import { proto } from 'protococktail';
import { captureUnifiedResponse, generateCodeBlockContent, generateLatexContent, generateLatexImageContent, generateLatexInlineImageContent, generateListContent, generateMessageID, generateRichMessageContent, generateTableContent, generateUnifiedResponseContent, generateWAMessageFromContent, prepareWAMessageMedia, selectGroupMemberJids } from '../Utils/index.js';
import { buildRichMessageContent } from '../Utils/rich-message.js';
import { areJidsSameUser, jidDecode } from '../WABinary/index.js';
import { imup } from './luxu.js';
import * as Utils from '../Utils/index.js';
const MIMETYPES = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    mp4: 'video/mp4'
};
const MESSAGE_TYPES = {
    jpg: 'imageMessage',
    jpeg: 'imageMessage',
    png: 'imageMessage',
    gif: 'imageMessage',
    webp: 'imageMessage',
    mp4: 'videoMessage'
};
const mediaExtension = (source) => {
    if (typeof source === 'string') {
        const clean = source.split(/[?#]/, 1)[0];
        return clean.split('.').pop()?.toLowerCase() || '';
    }
    if (source.extension)
        return source.extension.replace(/^\./, '').toLowerCase();
    const clean = (source.url || '').split(/[?#]/, 1)[0];
    return clean.split('.').pop()?.toLowerCase() || '';
};
const mediaUrl = (source) => (typeof source === 'string' ? source : source.url || '');
/** Payload albumMessage: jumlah gambar/video yang diharapkan + contextInfo. */
export const buildAlbumPayload = (media = [], contextInfo = {}) => {
    let expectedImageCount = 0;
    let expectedVideoCount = 0;
    for (const item of media) {
        if (mediaExtension(item) === 'mp4')
            expectedVideoCount++;
        else
            expectedImageCount++;
    }
    return { expectedImageCount, expectedVideoCount, contextInfo };
};
/** Konten child message untuk album (MEDIA_ALBUM dengan parentMessageKey). */
export const buildAlbumChildContent = (telemetryType, mediaContent, parentMessageKey, contextInfo = {}) => ({
    associatedChildMessage: {
        message: {
            messageContextInfo: {
                messageSecret: randomBytes(32),
                messageAssociation: {
                    associationType: proto.MessageAssociation.AssociationType.MEDIA_ALBUM,
                    parentMessageKey
                }
            },
            [telemetryType]: { ...mediaContent, ...(Object.keys(contextInfo).length ? { contextInfo } : {}) }
        }
    }
});
export const makeMessageBuilderSocket = (sock) => {
    const raw = sock;
    const { relayMessage, sendMessage, waUploadToServer } = raw;
    const getUserJid = () => raw.user?.id || raw.authState?.creds?.me?.id || '0@s.whatsapp.net';
    const pollActionStore = new Map();
    const sendJsonMessage = async (jid, content = {}, options = {}) => {
        const msg = generateWAMessageFromContent(jid, content, { userJid: getUserJid() });
        return relayMessage(jid, msg.message, { messageId: msg.key.id, ...options });
    };
    const sendActionPoll = async (jid, name = '', pollOptions = [], options = {}) => {
        const values = pollOptions.map(o => o.vote);
        const pollMsg = await sendMessage(jid, { poll: { name, values, selectableCount: options.selectableCount || 1 } }, options);
        pollActionStore.set(pollMsg.key.id, pollOptions);
        return pollMsg;
    };
    const resolvePollAction = (pollMessageId, selectedVoteLabel) => {
        const options = pollActionStore.get(pollMessageId);
        return options?.find(o => o.vote === selectedVoteLabel)?.action;
    };
    const sendAlbumMessage = async (jid, media = [], contextInfo = {}) => {
        const albumPayload = buildAlbumPayload(media, contextInfo);
        const albumMsg = generateWAMessageFromContent(jid, proto.Message.fromObject({ albumMessage: albumPayload }), { userJid: getUserJid() });
        const albumKey = {
            id: await relayMessage(jid, albumMsg.message, { messageId: albumMsg.key.id }),
            remoteJid: jid,
            fromMe: true
        };
        const keys = { album: albumKey };
        let index = 1;
        for (const source of media) {
            const ext = mediaExtension(source);
            const mimetype = MIMETYPES[ext];
            const type = MESSAGE_TYPES[ext];
            const url = mediaUrl(source);
            if (!mimetype || !type || !url)
                continue;
            const isImage = type === 'imageMessage';
            const prepared = await prepareWAMessageMedia({ [isImage ? 'image' : 'video']: { url }, mimetype }, { upload: waUploadToServer });
            const mediaContent = prepared[type] || {};
            const child = generateWAMessageFromContent(jid, proto.Message.fromObject(buildAlbumChildContent(type, mediaContent, albumKey, contextInfo)), { userJid: getUserJid() });
            keys[`media_${index++}`] = {
                id: await relayMessage(jid, child.message, { messageId: child.key.id }),
                fromMe: true,
                remoteJid: jid
            };
        }
        return keys;
    };
    const sendStatusMention = async (jid, content) => {
        const media = generateWAMessageFromContent('status@broadcast', content, {
            userJid: getUserJid()
        });
        const additionalNodes = [
            {
                tag: 'meta',
                attrs: {},
                content: [
                    {
                        tag: 'mentioned_users',
                        attrs: {},
                        content: [{ tag: 'to', attrs: { jid }, content: undefined }]
                    }
                ]
            }
        ];
        await relayMessage('status@broadcast', media.message, {
            messageId: media.key.id,
            statusJidList: [jid, raw.user?.id],
            additionalNodes
        });
        return media;
    };
    const sendRichResponse = async (jid, content = {}) => {
        const { header, body, footer } = content;
        let messageContextInfo = {};
        const sections = [];
        if (header) {
            const { disclaimer = false, disclaimerText = ' ', image = { inline: false }, title = '' } = header;
            if (disclaimer) {
                messageContextInfo = { messageContextInfo: { botMetadata: { messageDisclaimerText: disclaimerText } } };
            }
            if (title) {
                sections.push({
                    __typename: 'GenAIUnifiedResponseSection',
                    view_model: {
                        __typename: 'GenAISingleLayoutViewModel',
                        primitive: { __typename: 'FOATextPrimitive', text: '# ' + title }
                    }
                });
            }
            if (image?.url) {
                sections.push(image.inline
                    ? {
                        __typename: 'GenAIUnifiedResponseSection',
                        view_model: {
                            __typename: 'GenAISingleLayoutViewModel',
                            primitive: {
                                __typename: 'GenAIMarkdownTextUXPrimitive',
                                text: '{{header}}.{{/header}}',
                                inline_entities: [
                                    {
                                        __typename: 'GenAITextInlineEntity',
                                        key: 'header',
                                        metadata: {
                                            __typename: 'GenAILatexItem',
                                            latex_expression: '.',
                                            font_height: 24,
                                            padding: 4,
                                            latex_image: {
                                                __typename: 'GenAIMediaItem',
                                                mime_type: image.mime_type || 'image/png',
                                                url: image.url,
                                                url_fallback: image.url,
                                                width: image.width || 500,
                                                height: image.height || 500,
                                                expiration_timestamp_ms: Date.now() + 86400000
                                            }
                                        }
                                    }
                                ]
                            }
                        }
                    }
                    : {
                        __typename: 'GenAIUnifiedResponseSection',
                        view_model: {
                            __typename: 'GenAISingleLayoutViewModel',
                            primitive: {
                                __typename: 'GenAIImagePrimitive',
                                preview_image: {
                                    __typename: 'GenAIMediaItem',
                                    mime_type: image.mime_type || 'image/png',
                                    url: image.url
                                },
                                full_image: {
                                    __typename: 'GenAIMediaItem',
                                    mime_type: image.mime_type || 'image/png',
                                    url: image.url
                                }
                            }
                        }
                    });
            }
        }
        if (body) {
            const { cards = null, buttons = null, title = '', toast = '', carousel = false, row = false } = body;
            if ((carousel || row) && cards?.length >= 1) {
                sections.push({
                    __typename: 'GenAIUnifiedResponseSection',
                    view_model: {
                        primitives: cards.map((card, cardIndex) => ({
                            __typename: 'GenAI3PExtWidgetPrimitive',
                            header: { __typename: 'GenAI3PExtWidgetStandardHeader', title: card?.title || '' },
                            body: {
                                __typename: 'GenAI3PExtCalendarEventList',
                                ctas: (card?.buttons || []).map((text, buttonIndex) => ({
                                    label: text,
                                    state: 'PENDING',
                                    kind: 'OTHER',
                                    tool_call_id: `${cardIndex}${buttonIndex}`,
                                    toast: { label: card?.toast || '', __typename: 'GenAI3PExtWidgetToast' },
                                    __typename: 'GenAI3PExtWidgetCTA'
                                })),
                                sections: []
                            }
                        })),
                        __typename: carousel ? 'GenAIHScrollLayoutViewModel' : 'GenAIActionRowLayoutViewModel'
                    }
                });
            }
            else if (buttons?.length) {
                sections.push({
                    __typename: 'GenAIUnifiedResponseSection',
                    view_model: {
                        primitive: {
                            __typename: 'GenAI3PExtWidgetPrimitive',
                            header: { __typename: 'GenAI3PExtWidgetStandardHeader', title: title || '' },
                            body: {
                                __typename: 'GenAI3PExtCalendarEventList',
                                ctas: buttons.map((text, buttonIndex) => ({
                                    label: text,
                                    state: 'PENDING',
                                    kind: 'OTHER',
                                    tool_call_id: `${buttonIndex}`,
                                    toast: { label: toast, __typename: 'GenAI3PExtWidgetToast' },
                                    __typename: 'GenAI3PExtWidgetCTA'
                                })),
                                sections: []
                            }
                        },
                        __typename: 'GenAISingleLayoutViewModel'
                    }
                });
            }
        }
        if (footer) {
            const { text = '', url = '', image = {} } = footer;
            const img = [];
            if (image?.url) {
                img.push({
                    __typename: 'GenAIMarkdownTextUXPrimitive',
                    text: '{{header}}.{{/header}}',
                    inline_entities: [
                        {
                            __typename: 'GenAITextInlineEntity',
                            key: 'header',
                            metadata: {
                                __typename: 'GenAILatexItem',
                                latex_expression: '.',
                                font_height: 24,
                                padding: -5,
                                latex_image: {
                                    __typename: 'GenAIMediaItem',
                                    mime_type: image.mime_type || 'image/png',
                                    url: image.url,
                                    url_fallback: image.url,
                                    width: image.width || 100,
                                    height: image.height || 100,
                                    expiration_timestamp_ms: Date.now() + 86400000
                                }
                            }
                        }
                    ]
                });
            }
            sections.push({
                view_model: {
                    primitives: [
                        {
                            cta_text: text || '',
                            cta_type: 'OPEN_URL',
                            cta_url: url || '',
                            __typename: 'GenAIFooterActionPrimitive'
                        },
                        ...img
                    ],
                    __typename: 'GenAIActionRowLayoutViewModel'
                }
            });
        }
        return sendJsonMessage(jid, {
            ...messageContextInfo,
            richResponseMessage: {
                unifiedResponse: { data: Buffer.from(JSON.stringify({ sections })).toString('base64') },
                contextInfo: content?.contextInfo ?? {}
            }
        });
    };
    const sendButtonsMessage = async (jid, { text = '', footer = '', buttons = [] } = {}, options = {}) => {
        const interactiveMessage = {
            body: { text },
            ...(footer ? { footer: { text: footer } } : {}),
            nativeFlowMessage: {
                buttons: buttons.map(b => ({
                    name: b.name || 'quick_reply',
                    buttonParamsJson: JSON.stringify({ display_text: b.text, id: b.id })
                }))
            }
        };
        return sendJsonMessage(jid, { viewOnceMessage: { message: { interactiveMessage } } }, options);
    };
    const sendListMessage = async (jid, { text = '', footer = '', buttonText = 'Menu', sections = [] } = {}, options = {}) => {
        const interactiveMessage = {
            body: { text },
            ...(footer ? { footer: { text: footer } } : {}),
            nativeFlowMessage: {
                buttons: [
                    {
                        name: 'single_select',
                        buttonParamsJson: JSON.stringify({ title: buttonText, sections })
                    }
                ]
            }
        };
        return sendJsonMessage(jid, { viewOnceMessage: { message: { interactiveMessage } } }, options);
    };
    const sendCarouselMessage = async (jid, { text = '', footer = '', cards = [] } = {}, options = {}) => {
        const cardMessages = [];
        for (const card of cards) {
            let headerMedia = {};
            if (card.image) {
                const uploaded = await prepareWAMessageMedia({ image: { url: card.image }, mimetype: card.mimetype || 'image/jpeg' }, { upload: waUploadToServer });
                headerMedia = { imageMessage: uploaded.imageMessage };
            }
            cardMessages.push({
                header: { title: card.title || '', hasMediaAttachment: !!card.image, ...headerMedia },
                body: { text: card.body || '' },
                nativeFlowMessage: {
                    buttons: (card.buttons || []).map((b) => ({
                        name: b.name || 'quick_reply',
                        buttonParamsJson: JSON.stringify({ display_text: b.text, id: b.id })
                    }))
                }
            });
        }
        return sendJsonMessage(jid, {
            viewOnceMessage: {
                message: {
                    interactiveMessage: {
                        body: { text },
                        ...(footer ? { footer: { text: footer } } : {}),
                        carouselMessage: { cards: cardMessages, messageVersion: 1 }
                    }
                }
            }
        }, options);
    };
    const forwardMessage = async (jid, message, options = {}) => sendMessage(jid, { forward: message, force: options.force }, options);
    const sendVCard = async (jid, contacts, options = {}) => {
        const list = Array.isArray(contacts) ? contacts : [contacts];
        const built = list.map((c) => {
            const waid = c.waid || c.phone;
            const vcard = 'BEGIN:VCARD\n' +
                'VERSION:3.0\n' +
                `FN:${c.name || 'Unknown'}\n` +
                (c.organization ? `ORG:${c.organization};\n` : '') +
                `TEL;type=CELL;type=VOICE;waid=${waid}:+${c.phone}\n` +
                'END:VCARD';
            return { displayName: c.name || 'Unknown', vcard };
        });
        if (built.length === 1) {
            return sendMessage(jid, { contacts: { contacts: built } }, options);
        }
        return sendMessage(jid, { contacts: { displayName: `${built.length} contacts`, contacts: built } }, options);
    };
    const broadcastMessage = async (jids, content, options = {}) => {
        const { delayMs = 0, ...sendOptions } = options;
        const results = [];
        for (const jid of jids) {
            try {
                const result = await sendMessage(jid, content, sendOptions);
                results.push({ jid, ok: true, result });
            }
            catch (error) {
                results.push({ jid, ok: false, error });
            }
            if (delayMs)
                await new Promise(resolve => setTimeout(resolve, delayMs));
        }
        return results;
    };
    const sendRichMessage = async (jid, ...args) => {
        if (Array.isArray(args[0])) {
            const [submessages, quoted, options = {}] = args;
            const { message, messageId } = generateRichMessageContent(submessages, quoted, options);
            await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
            return { message, messageId };
        }
        const [opts = {}, relayOpts = {}] = args;
        const message = buildRichMessageContent(opts);
        const messageId = relayOpts.messageId || generateMessageID();
        await relayMessage(jid, message, { ...relayOpts, messageId });
        return { message, messageId };
    };
    const sendMessageMembers = async (jid, message, options = {}) => {
        const { messageId: idm, quoted, delayMs = 1500, useUserDevicesCache = true, cachedGroupMetadata, onlyMember = true, noSelfSync } = options;
        const { server } = jidDecode(jid) || {};
        if (server !== 'g.us')
            throw new Error('@g.us server required');
        const meId = raw.authState?.creds?.me?.id;
        const groupData = cachedGroupMetadata ? await cachedGroupMetadata(jid) : await raw.groupMetadata?.(jid);
        const participantJids = selectGroupMemberJids(groupData?.participants || [], meId, {
            onlyMember,
            isSameUser: areJidsSameUser
        });
        raw.logger?.info?.(`Sending message to ${participantJids.length} members from ${jid}`);
        for (let i = 0; i < participantJids.length; i++) {
            const memberJid = participantJids[i];
            try {
                const msgId = `${idm || generateMessageID()}_${i}`;
                const fullMsg = generateWAMessageFromContent(memberJid, message, {
                    messageId: msgId,
                    quoted,
                    userJid: getUserJid()
                });
                await relayMessage(memberJid, fullMsg.message, {
                    messageId: fullMsg.key.id,
                    useUserDevicesCache,
                    noSelfSync
                });
                if (delayMs && i < participantJids.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, delayMs));
                }
            }
            catch (e) {
                raw.logger?.error?.({ jid: memberJid, e }, 'Error sending message to member');
            }
        }
        return JSON.stringify({ members_total: participantJids.length, message }, null, 4);
    };
    const sendTable = async (jid, title, headers, rows, quoted, options = {}) => {
        const { message, messageId } = generateTableContent(title, headers, rows, quoted, options);
        await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
        return { message, messageId };
    };
    const sendList = async (jid, title, items, quoted, options = {}) => {
        const { message, messageId } = generateListContent(title, items, quoted, options);
        await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
        return { message, messageId };
    };
    const sendCodeBlock = async (jid, code, quoted, options = {}) => {
        const { message, messageId } = generateCodeBlockContent(code, quoted, options);
        await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
        return { message, messageId };
    };
    const sendLatex = async (jid, quoted, options = {}) => {
        const { message, messageId } = generateLatexContent(quoted, options);
        await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
        return { message, messageId };
    };
    const sendLatexImage = async (jid, quoted, options, renderLatexToPng, uploadFn) => {
        const { message, messageId } = await generateLatexImageContent(quoted, options, uploadFn, renderLatexToPng);
        await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
        return { message, messageId };
    };
    const sendLatexInlineImage = async (jid, quoted, options, renderLatexToPng, uploadFn) => {
        const { message, messageId } = await generateLatexInlineImageContent(quoted, options, uploadFn, renderLatexToPng);
        await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
        return { message, messageId };
    };
    const sendUnifiedResponse = async (jid, quoted, captured, options = {}) => {
        const { message, messageId } = generateUnifiedResponseContent(quoted, captured);
        await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
        return { message, messageId };
    };
    const luxu = new imup(Utils, waUploadToServer, relayMessage);
    const handleLuxuMessage = (jid, content, options = {}) => luxu.handle(jid, content, options.quoted);
    return {
        ...sock,
        sendJsonMessage,
        sendActionPoll,
        resolvePollAction,
        sendAlbumMessage,
        sendStatusMention,
        sendRichResponse,
        sendButtonsMessage,
        sendListMessage,
        sendCarouselMessage,
        forwardMessage,
        sendVCard,
        broadcastMessage,
        sendRichMessage,
        sendMessageMembers,
        sendTable,
        sendList,
        sendCodeBlock,
        sendLatex,
        sendLatexImage,
        sendLatexInlineImage,
        captureUnifiedResponse,
        sendUnifiedResponse,
        imup: luxu,
        handleLuxuMessage,
        buildAlbumPayload,
        buildAlbumChildContent
    };
};
export { Boom };
