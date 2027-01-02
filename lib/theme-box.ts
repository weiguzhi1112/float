// 主题盒子：把微信 iOS 主题包（zip，里面是按原版资源名命名的 png）套到内置「微信」聊天室美化上
import { kvGet, kvSet } from "@/lib/kv-db";
import { loadBubbles } from "@/lib/nine-patch";

export const THEME_BOX_STORE = "beautify-theme-box";
export const THEME_BOX_EVENT = "theme-box-updated";

export type Slot = { id: string; label: string; names: string[]; bubble?: "user" | "assistant"; dark?: boolean; menu?: string };
export type ThemeImage = { src: string; w: number; h: number; scale: number };
export type ThemeBox = { name: string; enabled: boolean; images: Record<string, ThemeImage> };

const menu = (id: string, label: string, ...names: string[]): Slot => ({ id, label, menu: label, names });
export const SLOTS: Slot[] = [
    { id: "back", label: "返回", names: ["icons_outlined_back", "icons_filled_back", "ui-resource_back"] },
    { id: "more", label: "右上角更多", names: ["icons_outlined_more", "icons_filled_more"] },
    { id: "voice", label: "语音键", names: ["icons_outlined_voice", "Voice"] },
    { id: "smile", label: "表情键", names: ["icons_outlined_sticker", "smile_regular", "expression"] },
    { id: "plus", label: "加号键", names: ["icons_outlined_add2", "plus_regular", "icons_outlined_add"] },
    { id: "me", label: "我的气泡", bubble: "user", names: ["ChatRoom_Bubble_Text_Sender_Green"] },
    { id: "them", label: "对方气泡", bubble: "assistant", names: ["ChatRoom_Bubble_Text_Receiver_White"] },
    { id: "meDark", label: "我的气泡（夜间）", bubble: "user", dark: true, names: ["ChatRoom_Bubble_Text_Sender_Green_Dark"] },
    { id: "themDark", label: "对方气泡（夜间）", bubble: "assistant", dark: true, names: ["ChatRoom_Bubble_Text_Receiver_Dark"] },
    menu("album", "照片墙", "icons_filled_album", "icons_outlined_album", "picture_regular"),
    menu("camera", "拍照", "icons_filled_camera", "icons_outlined_camera"),
    menu("video", "视频通话", "icons_filled_video_call", "icons_outlined_video_call"),
    menu("call", "语音通话", "icons_filled_call", "icons_outlined_call"),
    menu("location", "位置", "icons_filled_location", "icons_outlined_location"),
    menu("redpacket", "红包", "icons_filled_red_envelope", "icons_outlined_red_envelope"),
    menu("transfer", "转账", "icons_filled_transfer", "icons_outlined_pay_transfer"),
    menu("voicemsg", "语音条", "icons_filled_voiceinput_white", "icons_outlined_voiceinput_white", "icons_filled_voice"),
    menu("favorite", "收藏语音", "icons_filled_favorites", "icons_outlined_favorites"),
    menu("cabinet", "文件柜", "icons_outlined_folder", "icons_filled_folder"),
    menu("gift", "礼物", "gift_filled_icon", "new_gift_filled_icon"),
    menu("emoji", "表情", "smile_filled", "icons_outlined_sticker"),
    menu("sticker", "表情包", "icons_filled_sticker", "icons_outlined_othersticker"),
];

export function loadThemeBox(): ThemeBox | null {
    try {
        const box = JSON.parse(kvGet(THEME_BOX_STORE) || "null");
        return box?.images ? box : null;
    } catch { return null; }
}
export function saveThemeBox(box: ThemeBox | null) {
    kvSet(THEME_BOX_STORE, JSON.stringify(box));
    window.dispatchEvent(new Event(THEME_BOX_EVENT));
}

/** 把一张图读成存储用的 data URL；宽高按 @2x / @3x 换算成屏幕尺寸 */
export async function readThemeImage(blob: Blob, fileName: string): Promise<ThemeImage> {
    if (blob.size > 400 * 1024) throw new Error("单张图片请控制在 400KB 以内");
    const bitmap = await createImageBitmap(blob);
    const scale = Number(/@(\d)x/i.exec(fileName)?.[1]) || 2;
    const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("读取图片失败"));
        reader.readAsDataURL(new Blob([blob], { type: "image/png" }));
    });
    return { src, w: bitmap.width / scale, h: bitmap.height / scale, scale };
}

export type ZipIcon = { name: string; file: string; read: () => Promise<Blob> };

/** 列出 zip 里的图标，同名只保留倍率最高的一张 */
export async function openThemeZip(file: File): Promise<ZipIcon[]> {
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(file);
    const best = new Map<string, ZipIcon & { scale: number }>();
    zip.forEach((path, entry) => {
        const base = path.split("/").pop() || "";
        const match = /^(.+?)(?:@(\d)x)?\.png$/i.exec(base);
        if (entry.dir || !match || base.startsWith("._") || path.startsWith("__MACOSX")) return;
        const scale = Number(match[2]) || 1;
        if (scale > (best.get(match[1])?.scale ?? 0)) best.set(match[1], { name: match[1], file: base, scale, read: () => entry.async("blob") });
    });
    return [...best.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function matchThemeZip(icons: ZipIcon[]): Promise<Record<string, ThemeImage>> {
    const byName = new Map(icons.map(i => [i.name, i]));
    const images: Record<string, ThemeImage> = {};
    for (const slot of SLOTS) {
        const icon = slot.names.map(n => byName.get(n)).find(Boolean);
        if (!icon) continue;
        try { images[slot.id] = await readThemeImage(await icon.read(), icon.file); } catch { /* 坏图跳过，保留默认图标 */ }
    }
    return images;
}

const ROOT = ".chat-room-wrapper.chat-classic.chat-wechat.chat-wechat";
const TARGET: Record<string, [string, number]> = {
    back: [".page-header-content > .page-back-btn", 30],
    more: ['.page-header-right > .page-back-btn[aria-label="聊天信息"]', 30],
    voice: [".chat-classic-row > .wx-voice", 30],
    smile: [".chat-classic-row > .wx-smile", 30],
    plus: [".chat-classic-row > .chat-classic-plus", 30],
};

/** 只对「微信」美化生效；美化室里单独导入过点九气泡的那一侧不覆盖 */
export function themeBoxCSS(): string {
    const box = loadThemeBox();
    if (!box?.enabled) return "";
    const own = loadBubbles();
    let css = "";
    for (const slot of SLOTS) {
        const img = box.images[slot.id];
        if (!img?.src.startsWith("data:image/")) continue;
        if (slot.bubble) {
            if (own[slot.bubble]) continue;
            // 从正中间拉伸，四角装饰保持原样
            const sx = Math.floor((img.w - 1) / 2), sy = Math.floor((img.h - 1) / 2);
            const scale = img.scale;
            // 主题包没给夜间气泡时，夜间保留默认气泡，免得浅色字压在浅色图上
            const hasDark = !!box.images[`${slot.id}Dark`];
            const root = slot.dark ? `${ROOT}[data-scheme="dark"]` : hasDark ? ROOT : `${ROOT}[data-scheme="light"]`;
            const bubble = `${root} .chat-msg-wrapper .chat-bubble-role-${slot.bubble}:not(.chat-bubble-media)`;
            css += `${bubble}{background:transparent;position:relative;z-index:0}`
                + `${bubble}::after{content:"";position:absolute;inset:0;width:auto;height:auto;z-index:-1;transform:none;background:none;-webkit-mask:none;mask:none;`
                + `border-style:solid;border-width:${sy}px ${sx}px;border-image:url("${img.src}") ${sy * scale} ${sx * scale} fill stretch}`;
            continue;
        }
        const [selector, size] = slot.menu ? [`.cc-vmenu-item[data-label="${slot.menu}"] .cc-vmenu-icon`, 24] : TARGET[slot.id];
        const target = `${ROOT} ${selector}`;
        css += `${target} > svg{display:none}${target}::before{content:"";display:block;width:${size}px;height:${size}px;background:url("${img.src}") center/contain no-repeat}`;
    }
    return css;
}
