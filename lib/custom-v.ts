// 美化室“定制”页：对所有聊天生效的小功能
import { kvGet, kvSet } from "@/lib/kv-db";

const STORE = "beautify-custom-v";
export const CUSTOM_V_EVENT = "custom-v-updated";
export type CustomV = { antiRecall?: boolean; recallText?: string; typingText?: string; font?: string; fontName?: string; timeStyle?: "default" | "seconds" | "hidden"; hideUnread?: boolean; pokeSuffix?: string; inputHint?: string; avatar?: "default" | "circle" | "square" | "hidden" };

export function loadCustomV(): CustomV {
    try { return JSON.parse(kvGet(STORE) || "{}") || {}; } catch { return {}; }
}
export function saveCustomV(next: CustomV) {
    kvSet(STORE, JSON.stringify(next));
    window.dispatchEvent(new Event(CUSTOM_V_EVENT));
}
export const recallNotice = (v: CustomV, name: string) => (v.recallText?.trim() || "{name}撤回了一条消息").replaceAll("{name}", name);
export function formatFullTime(value: string) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}
export const customHideCSS = (v: CustomV) =>
    (v.hideUnread ? ".chat-room-wrapper .page-header .i16-unread{display:none}" : "")
    + (v.timeStyle === "hidden" ? ".chat-room-wrapper .page-body .chat-time-label{display:none}" : "")
    + avatarCSS(v.avatar);

function avatarCSS(shape: CustomV["avatar"]): string {
    const box = ".chat-room-wrapper.chat-room-wrapper .chat-msg-wrapper .chat-msg-avatar";
    if (shape === "hidden") return `${box}{display:none!important}`;
    if (shape === "circle" || shape === "square") return `${box},${box} > div,${box} img{border-radius:${shape === "circle" ? "50%" : "6px"}!important}`;
    return "";
}

export function customFontCSS(v: CustomV = loadCustomV()): string {
    if (!v.font?.startsWith("data:")) return "";
    return `@font-face{font-family:"custom-v-font";src:url("${v.font}")}`
        + `.chat-room-wrapper,.chat-room-wrapper :is(div,span,p,b,small,em,strong,li,button,textarea){font-family:"custom-v-font",sans-serif!important}`;
}
