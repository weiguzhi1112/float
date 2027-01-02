// “Ins” 聊天室美化用到的图标与时间格式（样式在 chat-ins.css）
const parse = (v?: string) => { const d = v ? new Date(v) : new Date(); return Number.isNaN(d.getTime()) ? new Date() : d; };
const isToday = (d: Date) => d.toDateString() === new Date().toDateString();

export function formatInsTime(value: string) {
    const d = parse(value);
    const clock = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return isToday(d) ? clock : `${d.getMonth() + 1}/${d.getDate()} ${d.toLocaleDateString("en-US", { weekday: "long" })} ${clock}`;
}

export function formatInsDay(value?: string) {
    const d = parse(value);
    return isToday(d) ? "Today" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function formatInsActive(value?: string) {
    if (!value) return "Active now";
    const minutes = Math.floor((Date.now() - parse(value).getTime()) / 60000);
    if (minutes < 5) return "Active now";
    if (minutes < 60) return `Active ${minutes}m ago`;
    if (minutes < 1440) return `Active ${Math.floor(minutes / 60)}h ago`;
    return `Active ${Math.floor(minutes / 1440)}d ago`;
}

const line = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

const traced = { viewBox: "0 0 600 600", width: 26, height: 26, fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
export const InsSmilePlus = () => <svg {...traced} strokeWidth="40"><path d="M380 68C460 68 510 135 510 215C510 295 460 365 385 388M380 68C310 68 250 120 250 185C250 250 305 262 340 300C365 330 370 360 362 400M232 153C162 165 103 238 103 325C103 413 162 480 232 480C300 480 362 428 362 400M378 145v88M334 189h88" /><path d="M192 385q40 40 84 0" /><path d="M187 330h.1M278 330h.1" strokeWidth="38" /></svg>;
export const InsSticker = () => <svg {...traced} strokeWidth="44"><path d="M180 65H425C495 65 528 110 528 180V330Q528 355 508 378L390 500Q370 520 340 520H180C110 520 75 480 75 410V180C75 105 110 65 180 65ZM355 515V425C355 380 385 347 435 347H520M212 378q60 66 140 38" /><path d="M215 243h.1M385 243h.1" strokeWidth="64" /></svg>;
// 开头卡片的两个图标，坐标为参考图的 10 倍
const card = { width: 14, height: 14, fill: "none", stroke: "currentColor", strokeWidth: 22, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
export const InsProfile = () => <svg {...card} viewBox="108 109 268 268"><circle cx="242" cy="243" r="123" /><circle cx="242" cy="207" r="33" /><path d="M173 338C185 298 208 276 242 276S299 298 311 338" /></svg>;
export const InsMedia = () => <svg {...card} viewBox="116 109 268 268"><rect x="131" y="142" width="238" height="205" rx="38" /><circle cx="197" cy="205" r="22" /><path d="M133 292L182 255Q195 246 207 258L228 280Q240 291 252 280L292 238Q307 222 325 234L368 268" /></svg>;
export const InsPlus = () => <svg {...line} width="25" height="25"><circle cx="12" cy="12" r="9.500" /><path d="M12 7.500v9M7.500 12h9" /></svg>;
export const InsCamera = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M8.500 3h7l1.800 2.500H19a4 4 0 0 1 4 4V17a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V9.500a4 4 0 0 1 4-4h1.700zM12 8a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 2.400a2.600 2.600 0 1 1 0 5.200 2.600 2.600 0 0 1 0-5.200z" /></svg>;
