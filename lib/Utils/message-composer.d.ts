export declare const JS_KEYWORDS: Set<string>;
export declare const PYTHON_KEYWORDS: Set<string>;
export declare const LANGUAGE_KEYWORDS: Record<string, Set<string>>;
export declare enum CodeHighlightType {
    DEFAULT = 0,
    KEYWORD = 1,
    METHOD = 2,
    STRING = 3,
    NUMBER = 4,
    COMMENT = 5
}
export declare enum RichSubMessageType {
    UNKNOWN = 0,
    GRID_IMAGE = 1,
    TEXT = 2,
    INLINE_IMAGE = 3,
    TABLE = 4,
    CODE = 5,
    DYNAMIC = 6,
    MAP = 7,
    LATEX = 8,
    CONTENT_ITEMS = 9
}
export type CodeHighlightBlock = {
    highlightType: CodeHighlightType;
    codeContent: string;
};
export type RichContextInfo = Record<string, unknown> & {
    forwardingScore?: number;
    isForwarded?: boolean;
    forwardOrigin?: number;
    stanzaId?: string;
    participant?: string;
    quotedMessage?: unknown;
    mentionedJid?: string[];
};
export type RichComposerOptions = {
    botJid?: string;
    mentions?: string[];
    headerText?: string;
    footer?: string;
    title?: string;
    text?: string;
    language?: string;
    expressions?: LatexExpressionInput[];
};
export type LatexExpressionInput = {
    latexExpression: string;
    url?: string;
    width?: number;
    height?: number;
    fontHeight?: number;
    imageTopPadding?: number;
    imageLeadingPadding?: number;
    imageBottomPadding?: number;
    imageTrailingPadding?: number;
};
export type LatexRenderResult = {
    buffer: Buffer;
    width: number;
    height: number;
};
/** Pecah kode menjadi token berwarna untuk rich message code block. */
export declare const tokenizeCode: (codeStr: string, language?: string) => CodeHighlightBlock[];
export type QuotedLike = {
    key?: {
        id?: string;
        participant?: string;
        remoteJid?: string;
    };
    sender?: string;
    message?: unknown;
};
export declare const buildRichContextInfo: (quoted?: QuotedLike, options?: RichComposerOptions) => RichContextInfo;
export declare const buildBotForwardedMessage: (submessages: unknown[], contextInfo: RichContextInfo, unifiedResponse?: unknown) => {
    botForwardedMessage: {
        message: {
            richResponseMessage: Record<string, unknown>;
        };
    };
};
export declare const generateTableContent: (title: string, headers: string[], rows: (string | number)[][], quoted?: QuotedLike, options?: RichComposerOptions) => {
    message: {
        botForwardedMessage: {
            message: {
                richResponseMessage: Record<string, unknown>;
            };
        };
    };
    messageId: string;
};
export declare const generateListContent: (title: string, items: (string | number | (string | number)[])[], quoted?: QuotedLike, options?: RichComposerOptions) => {
    message: {
        botForwardedMessage: {
            message: {
                richResponseMessage: Record<string, unknown>;
            };
        };
    };
    messageId: string;
};
export declare const generateCodeBlockContent: (code: string, quoted?: QuotedLike, options?: RichComposerOptions) => {
    message: {
        botForwardedMessage: {
            message: {
                richResponseMessage: Record<string, unknown>;
            };
        };
    };
    messageId: string;
};
export declare const generateLatexContent: (quoted?: QuotedLike, options?: RichComposerOptions) => {
    message: {
        botForwardedMessage: {
            message: {
                richResponseMessage: Record<string, unknown>;
            };
        };
    };
    messageId: string;
};
export declare const generateLatexImageContent: (quoted: QuotedLike | undefined, options: RichComposerOptions | undefined, uploadFn: (buffer: Buffer, type: string) => Promise<{
    url?: string;
    directPath?: string;
}>, renderLatexToPng: (latex: string) => Promise<LatexRenderResult>) => Promise<{
    message: {
        botForwardedMessage: {
            message: {
                richResponseMessage: Record<string, unknown>;
            };
        };
    };
    messageId: string;
}>;
export declare const generateLatexInlineImageContent: (quoted: QuotedLike | undefined, options: RichComposerOptions | undefined, uploadFn: (buffer: Buffer, type: string) => Promise<{
    url?: string;
    directPath?: string;
}>, renderLatexToPng: (latex: string) => Promise<LatexRenderResult>) => Promise<{
    message: {
        botForwardedMessage: {
            message: {
                richResponseMessage: Record<string, unknown>;
            };
        };
    };
    messageId: string;
}>;
export type CapturedUnifiedResponse = {
    unifiedResponse: {
        data: string;
    };
    submessages: unknown[];
    contextInfo: RichContextInfo;
};
export declare const captureUnifiedResponse: (msg: any) => CapturedUnifiedResponse | null;
export declare const generateUnifiedResponseContent: (quoted: QuotedLike | undefined, captured: CapturedUnifiedResponse) => {
    message: {
        botForwardedMessage: {
            message: {
                richResponseMessage: Record<string, unknown>;
            };
        };
    };
    messageId: string;
};
export declare const generateRichMessageContent: (submessages: unknown[], quoted?: QuotedLike, options?: RichComposerOptions) => {
    message: {
        botForwardedMessage: {
            message: {
                richResponseMessage: Record<string, unknown>;
            };
        };
    };
    messageId: string;
};
