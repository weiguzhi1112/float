import { loadChatMessages, type ChatMessage } from "./chat-storage";

/** 引用的是表情包时，找回那张图；不是表情包返回 null */
export function quotedSticker(msg: ChatMessage): { url?: string; label: string } | null {
    if (msg.mediaType !== "quote") return null;
    const { quoteMessageId, quotePreview = "" } = msg.mediaData ?? {};
    const name = quotePreview.match(/^\[表情包?[:：]\s*([^\]]+)\]?$/)?.[1];
    if (!quoteMessageId && !name) return null;
    const list = loadChatMessages(msg.sessionId);
    // 角色的引用只带文字，按名字找最近发过的那张
    const source = quoteMessageId
        ? list.find(m => m.id === quoteMessageId)
        : [...list].reverse().find(m => m.mediaType === "sticker" && m.mediaData?.label === name);
    if (source?.mediaType !== "sticker") return null;
    return { url: source.mediaData?.stickerUrl, label: source.mediaData?.label || name || "" };
}
