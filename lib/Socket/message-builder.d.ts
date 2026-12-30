import { Boom } from '@hapi/boom';
import { proto } from 'protococktail';
import { imup } from './luxu.js';
import * as Utils from '../Utils/index.js';
export type AlbumMediaSource = string | {
    url?: string;
    extension?: string;
};
/** Payload albumMessage: jumlah gambar/video yang diharapkan + contextInfo. */
export declare const buildAlbumPayload: (media?: AlbumMediaSource[], contextInfo?: Record<string, unknown>) => {
    expectedImageCount: number;
    expectedVideoCount: number;
    contextInfo: Record<string, unknown>;
};
/** Konten child message untuk album (MEDIA_ALBUM dengan parentMessageKey). */
export declare const buildAlbumChildContent: (telemetryType: "imageMessage" | "videoMessage", mediaContent: Record<string, unknown>, parentMessageKey: unknown, contextInfo?: Record<string, unknown>) => {
    associatedChildMessage: {
        message: {
            [x: string]: {
                messageSecret: NonSharedBuffer;
                messageAssociation: {
                    associationType: proto.MessageAssociation.AssociationType;
                    parentMessageKey: unknown;
                };
            } | {
                contextInfo?: Record<string, unknown> | undefined;
                messageSecret?: undefined;
                messageAssociation?: undefined;
            };
            messageContextInfo: {
                messageSecret: NonSharedBuffer;
                messageAssociation: {
                    associationType: proto.MessageAssociation.AssociationType;
                    parentMessageKey: unknown;
                };
            };
        };
    };
};
export declare const makeMessageBuilderSocket: <T extends object>(sock: T) => T & {
    sendJsonMessage: (jid: string, content?: Record<string, unknown>, options?: any) => Promise<any>;
    sendActionPoll: (jid: string, name?: string, pollOptions?: Array<{
        vote: string;
        action: any;
    }>, options?: any) => Promise<any>;
    resolvePollAction: (pollMessageId: string, selectedVoteLabel: string) => any;
    sendAlbumMessage: (jid: string, media?: AlbumMediaSource[], contextInfo?: Record<string, unknown>) => Promise<Record<string, any>>;
    sendStatusMention: (jid: string, content: Record<string, unknown>) => Promise<import("../index.js").WAMessage>;
    sendRichResponse: (jid: string, content?: any) => Promise<any>;
    sendButtonsMessage: (jid: string, { text, footer, buttons }?: {
        text?: string;
        footer?: string;
        buttons?: any[];
    }, options?: any) => Promise<any>;
    sendListMessage: (jid: string, { text, footer, buttonText, sections }?: {
        text?: string;
        footer?: string;
        buttonText?: string;
        sections?: any[];
    }, options?: any) => Promise<any>;
    sendCarouselMessage: (jid: string, { text, footer, cards }?: {
        text?: string;
        footer?: string;
        cards?: any[];
    }, options?: any) => Promise<any>;
    forwardMessage: (jid: string, message: any, options?: any) => Promise<any>;
    sendVCard: (jid: string, contacts: any, options?: any) => Promise<any>;
    broadcastMessage: (jids: string[], content: any, options?: any) => Promise<{
        jid: string;
        ok: boolean;
        result?: any;
        error?: any;
    }[]>;
    sendRichMessage: (jid: string, ...args: any[]) => Promise<{
        message: {
            botForwardedMessage: {
                message: {
                    richResponseMessage: Record<string, unknown>;
                };
            };
        };
        messageId: string;
    } | {
        message: {
            botForwardedMessage: {
                message: {
                    richResponseMessage: {
                        originalRecipientMetadata?: string | undefined;
                        contextInfo: {
                            forwardedAiBotMessageInfo: {
                                botJid: string;
                            };
                            forwardOrigin: number;
                            botMessageSharingInfo: {
                                botEntryPointOrigin: number;
                                forwardingScore: number;
                            };
                        };
                        unifiedResponse?: string | undefined;
                        submessages?: unknown[] | undefined;
                        messageType: number;
                    };
                };
            };
        };
        messageId: any;
    }>;
    sendMessageMembers: (jid: string, message: any, options?: any) => Promise<string>;
    sendTable: (jid: string, title: string, headers: string[], rows: any[][], quoted?: any, options?: any) => Promise<{
        message: {
            botForwardedMessage: {
                message: {
                    richResponseMessage: Record<string, unknown>;
                };
            };
        };
        messageId: string;
    }>;
    sendList: (jid: string, title: string, items: any[], quoted?: any, options?: any) => Promise<{
        message: {
            botForwardedMessage: {
                message: {
                    richResponseMessage: Record<string, unknown>;
                };
            };
        };
        messageId: string;
    }>;
    sendCodeBlock: (jid: string, code: string, quoted?: any, options?: any) => Promise<{
        message: {
            botForwardedMessage: {
                message: {
                    richResponseMessage: Record<string, unknown>;
                };
            };
        };
        messageId: string;
    }>;
    sendLatex: (jid: string, quoted: any, options?: any) => Promise<{
        message: {
            botForwardedMessage: {
                message: {
                    richResponseMessage: Record<string, unknown>;
                };
            };
        };
        messageId: string;
    }>;
    sendLatexImage: (jid: string, quoted: any, options: any, renderLatexToPng: any, uploadFn: any) => Promise<{
        message: {
            botForwardedMessage: {
                message: {
                    richResponseMessage: Record<string, unknown>;
                };
            };
        };
        messageId: string;
    }>;
    sendLatexInlineImage: (jid: string, quoted: any, options: any, renderLatexToPng: any, uploadFn: any) => Promise<{
        message: {
            botForwardedMessage: {
                message: {
                    richResponseMessage: Record<string, unknown>;
                };
            };
        };
        messageId: string;
    }>;
    captureUnifiedResponse: (msg: any) => Utils.CapturedUnifiedResponse | null;
    sendUnifiedResponse: (jid: string, quoted: any, captured: any, options?: any) => Promise<{
        message: {
            botForwardedMessage: {
                message: {
                    richResponseMessage: Record<string, unknown>;
                };
            };
        };
        messageId: string;
    }>;
    imup: imup;
    handleLuxuMessage: (jid: string, content: any, options?: any) => Promise<any>;
    buildAlbumPayload: (media?: AlbumMediaSource[], contextInfo?: Record<string, unknown>) => {
        expectedImageCount: number;
        expectedVideoCount: number;
        contextInfo: Record<string, unknown>;
    };
    buildAlbumChildContent: (telemetryType: "imageMessage" | "videoMessage", mediaContent: Record<string, unknown>, parentMessageKey: unknown, contextInfo?: Record<string, unknown>) => {
        associatedChildMessage: {
            message: {
                [x: string]: {
                    messageSecret: NonSharedBuffer;
                    messageAssociation: {
                        associationType: proto.MessageAssociation.AssociationType;
                        parentMessageKey: unknown;
                    };
                } | {
                    contextInfo?: Record<string, unknown> | undefined;
                    messageSecret?: undefined;
                    messageAssociation?: undefined;
                };
                messageContextInfo: {
                    messageSecret: NonSharedBuffer;
                    messageAssociation: {
                        associationType: proto.MessageAssociation.AssociationType;
                        parentMessageKey: unknown;
                    };
                };
            };
        };
    };
};
export type MessageBuilderSocket = ReturnType<typeof makeMessageBuilderSocket>;
export { Boom };
