// 网页版代操作：角色写 [手机:动作名]，网页调 MacroDroid 的 Webhook，手机上对应的宏去执行
import { kvGet, kvSet } from "./kv-db";

export type Via = "macrodroid" | "join" | "automate" | "hamibot";
export const VIA_LABEL: Record<Via, string> = { macrodroid: "MacroDroid", join: "Tasker + Join", automate: "Automate", hamibot: "Hamibot" };
type Creds = Record<string, string>;
export type MacroAction = { name: string; id: string; note?: string; via?: Via; off?: boolean }; // 没写 via 的是以前的 MacroDroid 动作
export type MacroSetting = { url: string; sessionId: string; actions: MacroAction[]; auto?: boolean; join?: Creds; automate?: Creds; hamibot?: Creds };

const KEY = "macrodroid-v1";
export function getMacro(): MacroSetting {
    try { return { url: "", sessionId: "", actions: [], ...JSON.parse(kvGet(KEY) || "{}") }; } catch { return { url: "", sessionId: "", actions: [] }; }
}
export const setMacro = (setting: MacroSetting) => kvSet(KEY, JSON.stringify(setting));

const LOG_KEY = "macrodroid-log";
export function getMacroLog(): string[] {
    try { return JSON.parse(kvGet(LOG_KEY) || "[]"); } catch { return []; }
}
export const clearMacroLog = () => kvSet(LOG_KEY, "[]");
// 只记动作名和结果，不记附带的文字
const log = (line: string) => kvSet(LOG_KEY, JSON.stringify([`${new Date().toLocaleString()}　${line}`, ...getMacroLog()].slice(0, 20)));

export const validMacroUrl = (url: string) => /^https:\/\/trigger\.macrodroid\.com\/[\w-]+\/?$/.test(url.trim());

/** 实际发送的完整网址，设置页也用它来核对 */
export function macroLink(url: string, id: string, text = ""): string {
    const query = text ? `?text=${encodeURIComponent(text)}` : "";
    return `${url.trim().replace(/\/$/, "")}/${encodeURIComponent(id)}${query}`;
}

/** 浏览器读不到回应（no-cors），只能确认请求发出去了 */
export async function fireMacro(url: string, id: string, text = ""): Promise<void> {
    if (!validMacroUrl(url)) throw new Error("Webhook 地址格式不对");
    await fetch(macroLink(url, id, text), { mode: "no-cors", cache: "no-store" });
}

export function viaReady(s: MacroSetting, via: Via = "macrodroid"): boolean {
    if (via === "join") return !!(s.join?.key && s.join?.device);
    if (via === "automate") return !!(s.automate?.secret && s.automate?.to);
    if (via === "hamibot") return !!(s.hamibot?.token && s.hamibot?.device);
    return validMacroUrl(s.url);
}

/** 按动作选的通道发出去。MacroDroid 和 Join 只能确认请求已发出；另外两个经服务器转发，能知道接口是否收下 */
export async function fireAction(s: MacroSetting, action: MacroAction, text = ""): Promise<void> {
    const via = action.via ?? "macrodroid";
    if (!viaReady(s, via)) throw new Error(`${VIA_LABEL[via]} 还没填好`);
    if (via === "macrodroid") return fireMacro(s.url, action.id, text);
    if (via === "join") {
        const query = new URLSearchParams({ apikey: s.join!.key, deviceId: s.join!.device, text: text ? `${action.id}=:=${text}` : action.id });
        await fetch(`https://joinjoaomgcd.appspot.com/_ah/api/messaging/v1/sendPush?${query}`, { mode: "no-cors", cache: "no-store" });
        return;
    }
    const res = await fetch("/api/phone-relay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...s[via], via, id: action.id, text }) });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "转发失败");
}

const readyActions = (s: MacroSetting) => s.actions.filter(a => !a.off && viaReady(s, a.via));
const allowed = (s: MacroSetting, sessionId?: string) => !!sessionId && s.sessionId === sessionId && readyActions(s).length > 0;

// 按顺序一步步发，中间等手机做完；某步发不出去就停下
let queue: Promise<void> = Promise.resolve();
type Step = MacroAction & { text: string };
function runSteps(setting: MacroSetting, steps: Step[], auto: boolean, notify: (text: string) => void) {
    queue = queue.then(async () => {
        const names = (list: Step[]) => list.map(s => s.name).join("、");
        const list = steps.map(s => s.text ? `${s.name}：${s.text}` : s.name).join("\n");
        if (!auto && !window.confirm(`角色想操作你的手机：\n${list}\n\n允许吗？`)) {
            steps.forEach(s => log(`${s.name}　已拒绝`));
            return notify(`你拒绝了手机动作：${names(steps)}`);
        }
        for (let i = 0; i < steps.length; i += 1) {
            const step = steps[i];
            try { await fireAction(setting, step, step.text); }
            catch (e) {
                log(`${step.name}　发送失败：${e instanceof Error ? e.message : String(e)}`);
                const done = i ? `动了一下你的手机：${names(steps.slice(0, i))}；` : "";
                return notify(`${done}手机动作没发出去：${names(steps.slice(i))}`);
            }
            log(`${step.name}　已发出`);
            if (i < steps.length - 1) await new Promise(done => setTimeout(done, 2500));
        }
        // 整组做完只提示一次，写明做了哪些
        notify(`动了一下你的手机：${names(steps)}`);
    }).catch(e => console.warn("[macrodroid]", e));
}

export function macroPrompt(sessionId?: string): string {
    const s = getMacro();
    return allowed(s, sessionId)
        ? `【手机动作】你可以触发对方手机上的这些动作：${readyActions(s).map(a => a.note ? `${a.name}（${a.note}）` : a.name).join("、")}。只在对方要求或明确同意时，单独一行写 [手机:动作名]，需要附带内容时写 [手机:动作名|内容]。动作名照抄。要连续操作就按顺序写多行（最多 5 步）。发出、失败或被拒绝会以系统提示告诉你；看到提示前不要说已经做好，失败或被拒绝时不要自行重试。`
        : "";
}

export function takeMacroDirective(content: string, sessionId: string, createdAt: string, notify: (text: string) => void): string {
    const s = getMacro();
    // 绑定的聊天里，即使动作刚被停用，指令原文也不该露出来
    if (!sessionId || s.sessionId !== sessionId) return content;
    const calls: Step[] = [];
    const unknown: string[] = [];
    const key = (v: string) => v.replace(/[\s"'“”「」]/g, "").toLowerCase();
    const rest = content.replace(/[\[【]手机[:：]\s*([^\]】\n|｜]{1,40})(?:[|｜]([^\]】\n]{0,200}))?[\]】]/g, (_, name: string, text = "") => {
        const action = readyActions(s).find(a => key(a.name) === key(name));
        if (action) calls.push({ ...action, text: text.trim() });
        else unknown.push(name.trim());
        return "";
    });
    if (rest === content) return content;
    // 补进来的旧消息不触发；一条消息最多 5 步
    if (Date.now() - new Date(createdAt).getTime() < 5 * 60_000) {
        setTimeout(() => {
            if (unknown.length) notify(`没有可用的手机动作：${unknown.join("、")}`);
            if (calls.length) runSteps(s, calls.slice(0, 5), !!s.auto, notify);
        }, 0);
    }
    // 只有指令的消息留空（聊天室会隐藏空气泡），提示改由系统消息显示
    return rest.trim();
}
