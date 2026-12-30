/**
 * Builder murni untuk payload rich response (botForwardedMessage.richResponseMessage).
 * Tidak bergantung pada socket, sehingga bisa diuji sendiri.
 */
export type RichMessageContentOptions = {
    unifiedResponse?: unknown;
    submessages?: unknown[];
    contextInfo?: Record<string, unknown>;
    originalRecipientMetadata?: unknown;
};
/**
 * Bungkus rich response ke envelope botForwardedMessage.richResponseMessage.
 * Cocok untuk dikirim lewat relayMessage.
 */
export declare const buildRichMessageContent: (opts?: RichMessageContentOptions) => {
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
