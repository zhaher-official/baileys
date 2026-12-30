import { proto } from 'protococktail';
export type LuxuMessageType = 'PAYMENT' | 'PRODUCT' | 'ALBUM' | 'EVENT' | 'POLL_RESULT' | 'ORDER' | 'GROUP_STATUS' | 'GROUP_LABEL';
export type LuxuUtils = {
    generateWAMessageFromContent: (...args: any[]) => any;
    generateWAMessage: (...args: any[]) => Promise<any>;
    generateWAMessageContent?: (...args: any[]) => Promise<any>;
    generateMessageID?: () => string;
};
export type LuxuRelayMessage = (jid: string, message: any, options?: any) => Promise<any>;
/** Deteksi tipe pesan khusus yang ditangani handler luxu/imup. */
export declare const detectLuxuMessageType: (content: any) => LuxuMessageType | null;
/**
 * Handler pesan khusus (payment, product, album, event, poll result, order,
 * group status, group label). Kompatibel dengan class imup di fork Sakata.
 */
export declare class imup {
    utils: LuxuUtils;
    relayMessage: LuxuRelayMessage;
    waUploadToServer: any;
    constructor(utils: LuxuUtils, waUploadToServer: any, relayMessageFn: LuxuRelayMessage);
    detectType(content: any): LuxuMessageType | null;
    handlePayment(content: any, quoted?: any): Promise<{
        requestPaymentMessage: proto.Message.RequestPaymentMessage;
    }>;
    handleProduct(content: any, jid: string, quoted?: any): Promise<{
        viewOnceMessage: {
            message: {
                interactiveMessage: {
                    body: {
                        text: any;
                    };
                    footer: {
                        text: any;
                    };
                    header: {
                        title: any;
                        hasMediaAttachment: boolean;
                        productMessage: {
                            product: {
                                productImage: unknown;
                                productId: any;
                                title: any;
                                description: any;
                                currencyCode: any;
                                priceAmount1000: any;
                                retailerId: any;
                                url: any;
                                productImageCount: number;
                            };
                            businessOwnerJid: string;
                        };
                    };
                    nativeFlowMessage: {
                        buttons: any;
                    };
                };
            };
        };
    }>;
    handleAlbum(content: any, jid: string, quoted?: any): Promise<any>;
    handleEvent(content: any, jid: string, quoted?: any): Promise<any>;
    handlePollResult(content: any, jid: string, quoted?: any): Promise<any>;
    handleOrderMessage(content: any, jid: string, quoted?: any): Promise<any>;
    handleGroupStory(content: any, jid: string, quoted?: any): Promise<any>;
    handleGbLabel(content: any, jid: string): Promise<any>;
    /** Deteksi dan kirim pesan khusus. Mengembalikan undefined jika bukan tipe luxu. */
    handle(jid: string, content: any, quoted?: any): Promise<any>;
}
export default imup;
