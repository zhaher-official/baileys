import { randomBytes } from 'node:crypto';
import { proto } from 'protococktail';
/** Deteksi tipe pesan khusus yang ditangani handler luxu/imup. */
export const detectLuxuMessageType = (content) => {
    if (!content || typeof content !== 'object')
        return null;
    if (content.requestPaymentMessage)
        return 'PAYMENT';
    if (content.productMessage)
        return 'PRODUCT';
    if (content.albumMessage)
        return 'ALBUM';
    if (content.eventMessage)
        return 'EVENT';
    if (content.pollResultMessage)
        return 'POLL_RESULT';
    if (content.orderMessage)
        return 'ORDER';
    if (content.groupStatus)
        return 'GROUP_STATUS';
    if (content.groupLabel)
        return 'GROUP_LABEL';
    return null;
};
/**
 * Handler pesan khusus (payment, product, album, event, poll result, order,
 * group status, group label). Kompatibel dengan class imup di fork Sakata.
 */
export class imup {
    constructor(utils, waUploadToServer, relayMessageFn) {
        this.utils = utils;
        this.relayMessage = relayMessageFn;
        this.waUploadToServer = waUploadToServer;
    }
    detectType(content) {
        return detectLuxuMessageType(content);
    }
    async handlePayment(content, quoted) {
        const data = content.requestPaymentMessage;
        let notes = {};
        const quotedContext = {
            stanzaId: quoted?.key?.id,
            participant: quoted?.key?.participant || content.sender,
            quotedMessage: quoted?.message
        };
        if (data.sticker?.stickerMessage) {
            notes = {
                stickerMessage: {
                    ...data.sticker.stickerMessage,
                    contextInfo: quotedContext
                }
            };
        }
        else if (data.note) {
            notes = {
                extendedTextMessage: {
                    text: data.note,
                    contextInfo: quotedContext
                }
            };
        }
        return {
            requestPaymentMessage: proto.Message.RequestPaymentMessage.fromObject({
                expiryTimestamp: data.expiry || 0,
                amount1000: data.amount || 0,
                currencyCodeIso4217: data.currency || 'IDR',
                requestFrom: data.from || '0@s.whatsapp.net',
                noteMessage: notes,
                background: data.background ?? {
                    id: 'DEFAULT',
                    placeholderArgb: 0xfff0f0f0
                }
            })
        };
    }
    async handleProduct(content, jid, quoted) {
        void jid;
        void quoted;
        const { title, description, thumbnail, productId, retailerId, url, body = '', footer = '', buttons = [], priceAmount1000 = null, currencyCode = 'IDR' } = content.productMessage;
        let productImage;
        const generateContent = this.utils.generateWAMessageContent;
        if (generateContent) {
            if (Buffer.isBuffer(thumbnail)) {
                const { imageMessage } = await generateContent({ image: thumbnail }, { upload: this.waUploadToServer });
                productImage = imageMessage;
            }
            else if (typeof thumbnail === 'object' && thumbnail?.url) {
                const { imageMessage } = await generateContent({ image: { url: thumbnail.url } }, { upload: this.waUploadToServer });
                productImage = imageMessage;
            }
        }
        return {
            viewOnceMessage: {
                message: {
                    interactiveMessage: {
                        body: { text: body },
                        footer: { text: footer },
                        header: {
                            title,
                            hasMediaAttachment: true,
                            productMessage: {
                                product: {
                                    productImage,
                                    productId,
                                    title,
                                    description,
                                    currencyCode,
                                    priceAmount1000,
                                    retailerId,
                                    url,
                                    productImageCount: 1
                                },
                                businessOwnerJid: '0@s.whatsapp.net'
                            }
                        },
                        nativeFlowMessage: { buttons }
                    }
                }
            }
        };
    }
    async handleAlbum(content, jid, quoted) {
        const items = Array.isArray(content.albumMessage) ? content.albumMessage : [];
        const expectedImageCount = items.filter(a => a && Object.prototype.hasOwnProperty.call(a, 'image')).length;
        const expectedVideoCount = items.filter(a => a && Object.prototype.hasOwnProperty.call(a, 'video')).length;
        const album = this.utils.generateWAMessageFromContent(jid, {
            messageContextInfo: { messageSecret: randomBytes(32) },
            albumMessage: { expectedImageCount, expectedVideoCount }
        }, { quoted, upload: this.waUploadToServer });
        await this.relayMessage(jid, album.message, { messageId: album.key.id });
        for (const item of items) {
            const child = await this.utils.generateWAMessage(jid, item, { upload: this.waUploadToServer });
            child.message = child.message || {};
            child.message.messageContextInfo = {
                ...(child.message.messageContextInfo || {}),
                messageSecret: randomBytes(32),
                messageAssociation: {
                    associationType: proto.MessageAssociation.AssociationType.MEDIA_ALBUM,
                    parentMessageKey: album.key
                }
            };
            await this.relayMessage(jid, child.message, { messageId: child.key.id });
        }
        return album;
    }
    async handleEvent(content, jid, quoted) {
        const eventData = content.eventMessage;
        const msg = this.utils.generateWAMessageFromContent(jid, {
            viewOnceMessage: {
                message: {
                    messageContextInfo: {
                        deviceListMetadata: {},
                        deviceListMetadataVersion: 2,
                        messageSecret: randomBytes(32),
                        supportPayload: JSON.stringify({
                            version: 2,
                            is_ai_message: true,
                            should_show_system_message: true,
                            ticket_id: randomBytes(16).toString('hex')
                        })
                    },
                    eventMessage: {
                        contextInfo: {
                            mentionedJid: [jid],
                            participant: jid,
                            remoteJid: 'status@broadcast'
                        },
                        isCanceled: eventData.isCanceled || false,
                        name: eventData.name,
                        description: eventData.description,
                        location: eventData.location || {
                            degreesLatitude: 0,
                            degreesLongitude: 0,
                            name: 'Location'
                        },
                        joinLink: eventData.joinLink || '',
                        startTime: typeof eventData.startTime === 'string'
                            ? parseInt(eventData.startTime)
                            : eventData.startTime || Date.now(),
                        endTime: typeof eventData.endTime === 'string'
                            ? parseInt(eventData.endTime)
                            : eventData.endTime || Date.now() + 3600000,
                        extraGuestsAllowed: eventData.extraGuestsAllowed !== false
                    }
                }
            }
        }, { quoted });
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id });
        return msg;
    }
    async handlePollResult(content, jid, quoted) {
        const pollData = content.pollResultMessage;
        const msg = this.utils.generateWAMessageFromContent(jid, {
            pollResultSnapshotMessage: {
                name: pollData.name,
                pollVotes: (pollData.pollVotes || []).map((vote) => ({
                    optionName: vote.optionName,
                    optionVoteCount: typeof vote.optionVoteCount === 'number'
                        ? vote.optionVoteCount.toString()
                        : vote.optionVoteCount
                })),
                contextInfo: {
                    isForwarded: true,
                    forwardingScore: 1,
                    forwardedNewsletterMessageInfo: {
                        newsletterName: pollData.newsletter?.newsletterName || 'Newsletter',
                        newsletterJid: pollData.newsletter?.newsletterJid || '120363399602691477@newsletter',
                        serverMessageId: 1000,
                        contentType: 'UPDATE'
                    }
                }
            }
        }, { quoted });
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id });
        return msg;
    }
    async handleOrderMessage(content, jid, quoted) {
        const orderData = content.orderMessage;
        const msg = this.utils.generateWAMessageFromContent(jid, {
            orderMessage: {
                orderId: orderData.orderId || `POUCODE${Date.now()}`,
                thumbnail: orderData.thumbnail || null,
                itemCount: orderData.itemCount || 0,
                status: 'ACCEPTED',
                surface: 'CATALOG',
                message: orderData.message,
                orderTitle: orderData.orderTitle,
                sellerJid: '0@s.whatsapp.net',
                token: orderData.token || 'POUCODE_EXAMPLE_TOKEN',
                totalAmount1000: orderData.totalAmount1000 || 0,
                totalCurrencyCode: orderData.totalCurrencyCode || 'IDR',
                messageVersion: 2
            }
        }, { quoted });
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id });
        return msg;
    }
    async handleGroupStory(content, jid, quoted) {
        const storyData = content.groupStatus;
        let messageContent = storyData;
        if (!storyData?.message) {
            if (typeof this.utils.generateWAMessageContent === 'function') {
                messageContent = await this.utils.generateWAMessageContent(storyData, { upload: this.waUploadToServer });
            }
            else {
                messageContent = storyData;
            }
        }
        const msg = this.utils.generateWAMessageFromContent(jid, {
            groupStatusMessageV2: {
                message: messageContent.message || messageContent
            }
        }, { quoted });
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id });
        return msg;
    }
    async handleGbLabel(content, jid) {
        const x = content.groupLabel;
        if (!jid.endsWith('@g.us')) {
            throw new Error('group required!');
        }
        const msg = this.utils.generateWAMessageFromContent(jid, {
            protocolMessage: {
                type: proto.Message.ProtocolMessage.Type.GROUP_MEMBER_LABEL_CHANGE,
                memberLabel: { label: String(x.labelText || '').slice(0, 30) }
            }
        }, {});
        await this.relayMessage(jid, msg.message, {
            messageId: msg.key.id,
            additionalNodes: [
                {
                    tag: 'meta',
                    attrs: { tag_reason: 'user_update', appdata: 'member_tag' },
                    content: undefined
                }
            ]
        });
        return msg;
    }
    /** Deteksi dan kirim pesan khusus. Mengembalikan undefined jika bukan tipe luxu. */
    async handle(jid, content, quoted) {
        const type = this.detectType(content);
        if (!type)
            return undefined;
        if (type === 'ALBUM')
            return this.handleAlbum(content, jid, quoted);
        if (type === 'EVENT')
            return this.handleEvent(content, jid, quoted);
        if (type === 'POLL_RESULT')
            return this.handlePollResult(content, jid, quoted);
        if (type === 'ORDER')
            return this.handleOrderMessage(content, jid, quoted);
        if (type === 'GROUP_STATUS')
            return this.handleGroupStory(content, jid, quoted);
        if (type === 'GROUP_LABEL')
            return this.handleGbLabel(content, jid);
        const outgoing = type === 'PAYMENT'
            ? await this.handlePayment(content, quoted)
            : await this.handleProduct(content, jid, quoted);
        const msg = this.utils.generateWAMessageFromContent(jid, outgoing, { quoted });
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id });
        return msg;
    }
}
export default imup;
