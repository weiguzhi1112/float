// 单个会话的外观与回复偏好
export const CHAT_PREFS_EVENT = "chat-prefs-updated";
export type ChatPrefs = { autoReply?: boolean; antiRecall?: boolean; quoteTranslate?: boolean; preset?: string; meColor?: string; themColor?: string; meTextColor?: string; themTextColor?: string; timeColor?: string; opacity?: number; skin?: "classic" | "glass" | "mono" | "wechat" | "ios16" | "pickup" | "ios6" | "x" | "paper" | "ins" | "off"; paperStatus?: string; paperTitle?: string; paperStatusAuto?: boolean };

// 总开关：打开后所有聊天都按「关闭」显示，各聊天原来选的美化保留不动
const ALL_OFF_KEY = "chat-skin-off-all";
export function isAllSkinOff(): boolean {
    try { return localStorage.getItem(ALL_OFF_KEY) === "1"; } catch { return false; }
}
export function setAllSkinOff(on: boolean, sessionId: string) {
    try { if (on) localStorage.setItem(ALL_OFF_KEY, "1"); else localStorage.removeItem(ALL_OFF_KEY); } catch {}
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(CHAT_PREFS_EVENT, { detail: sessionId }));
}
export function getChatPrefs(sessionId?: string): ChatPrefs {
    const prefs = storedPrefs(sessionId);
    return isAllSkinOff() ? { ...prefs, skin: "off" } : prefs;
}
function storedPrefs(sessionId?: string): ChatPrefs {
    try {
        const prefs: ChatPrefs = JSON.parse(localStorage.getItem(`chat-prefs:${sessionId}`) || "{}");
        // “捡手机”原来放在美化预设里，现在是聊天室美化的一项
        if (prefs.preset === "pickup") {
            delete prefs.preset;
            if (!prefs.skin || prefs.skin === "classic") prefs.skin = "pickup";
        }
        return prefs;
    } catch { return {}; }
}
export function setChatPrefs(sessionId: string, patch: ChatPrefs): ChatPrefs {
    const next = { ...storedPrefs(sessionId), ...patch };
    try { localStorage.setItem(`chat-prefs:${sessionId}`, JSON.stringify(next)); } catch {}
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(CHAT_PREFS_EVENT, { detail: sessionId }));
    return getChatPrefs(sessionId);
}

/** 聊天室根节点的美化 class：真机和美化室预览共用，保证两边一致 */
export function skinClass(skin: ChatPrefs["skin"]): string {
    if (skin === "off") return "chat-plain";
    const extra = { glass: "chat-glass", mono: "chat-glass chat-mono", wechat: "chat-wechat", paper: "chat-paper", ios16: "chat-ios16", pickup: "chat-pickup", ios6: "chat-ios6", x: "chat-x", ins: "chat-ins", classic: "" }[skin || "classic"];
    return `chat-classic ${extra}`;
}
