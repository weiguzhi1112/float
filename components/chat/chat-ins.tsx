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

export const InsSmilePlus = () => <svg {...line} width="21" height="21"><path d="M13 5.2a8.5 8.5 0 1 0 6.8 6.8" /><circle cx="18" cy="6" r="4" /><path d="M18 4.4v3.2M16.4 6h3.2M7.8 12h.01M13.8 12h.01M8 15.5c1.600 1.8 4 1.8 5.600 0" /></svg>;
export const InsSticker = () => <svg {...line} width="25" height="25"><path d="M14 21H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v6c-1 3.500-3.500 6-7 7z" /><path d="M21 14c-4.500 0-7 2.500-7 7M8.5 9h.01M15.500 9h.01M8.5 13c1.8 2 4.8 2 6.500.3" /></svg>;
export const InsPlus = () => <svg {...line} width="25" height="25"><circle cx="12" cy="12" r="9.500" /><path d="M12 7.500v9M7.500 12h9" /></svg>;
export const InsCamera = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M8.500 3h7l1.800 2.500H19a4 4 0 0 1 4 4V17a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V9.500a4 4 0 0 1 4-4h1.700zM12 8a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 2.400a2.600 2.600 0 1 1 0 5.200 2.600 2.600 0 0 1 0-5.200z" /></svg>;
