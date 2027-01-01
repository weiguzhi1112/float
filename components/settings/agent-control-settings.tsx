"use client";
import { useEffect, useState } from "react";
import { getAgent, runAgentTask } from "@/lib/agent-control";
import { AGENT_PRESETS } from "@/lib/agent-presets";
import { pushChatMessage } from "@/lib/chat-storage";
import { kvGet, kvSet } from "@/lib/kv-db";
import { getAgentChat, setAgentChat } from "@/lib/agent-directive";
import { getAppLock, lockPartners, type InstalledApp } from "@/lib/app-lock";

const LAST_KEY = "agent-control-last";
const last = (): { pkg?: string; sessionId?: string } => { try { return JSON.parse(kvGet(LAST_KEY) || "{}"); } catch { return {}; } };

export function AgentControlSettings({ onNotice }: { onNotice: (msg: string) => void }) {
    const agent = getAgent();
    const [enabled, setEnabled] = useState(false);
    const [shizuku, setShizuku] = useState({ supported: false, running: false, granted: false });
    const [apps, setApps] = useState<InstalledApp[]>([]);
    const [pkg, setPkg] = useState(() => last().pkg || "");
    const [sessionId, setSessionId] = useState(() => last().sessionId || "");
    const [task, setTask] = useState("");
    const [busy, setBusy] = useState(false);
    const [lines, setLines] = useState<string[]>([]);
    const partners = lockPartners();

    const [saved, setSaved] = useState<{ pkg: string; sessionId: string; task: string }[]>(() => {
        try { return JSON.parse(kvGet("agent-saved-tasks") || "[]"); } catch { return []; }
    });
    const [chat, setChat] = useState(getAgentChat);
    const [ballOn, setBallOn] = useState(() => kvGet("agent-ball-on") === "1");
    // 常用任务有变化时同步给悬浮球
    useEffect(() => {
        if (enabled) void agent?.setBall?.({ enabled: ballOn, tasks: JSON.stringify(saved.map(x => x.task)) })?.catch(() => {});
    }, [agent, enabled, ballOn, saved]);
    useEffect(() => {
        if (!agent) return;
        const refresh = () => void agent.status().then(s => {
            setEnabled(s.enabled);
            setShizuku({ supported: s.shizukuRunning !== undefined, running: !!s.shizukuRunning, granted: !!s.shizukuGranted });
        }).catch(() => {});
        refresh();
        document.addEventListener("visibilitychange", refresh);
        void getAppLock()?.listApps().then(r => setApps(r.apps)).catch(() => onNotice("读取应用列表失败"));
        return () => document.removeEventListener("visibilitychange", refresh);
    }, [agent, onNotice]);

    if (!agent) return null;

    const presets = AGENT_PRESETS.flatMap(p => {
        const found = apps.find(a => p.pkgs.includes(a.pkg));
        return found ? [{ ...p, pkg: found.pkg }] : [];
    });
    const preset = presets.find(p => p.pkg === pkg);

    const useShizuku = async () => {
        try {
            if (!shizuku.granted) await agent.requestShizuku?.();
            await agent.enableByShizuku?.();
            onNotice("已通过 Shizuku 开启代操作");
        } catch (error) {
            onNotice(error instanceof Error ? error.message : String(error));
        }
        const s = await agent.status().catch(() => null);
        if (s) {
            setEnabled(s.enabled);
            setShizuku({ supported: true, running: !!s.shizukuRunning, granted: !!s.shizukuGranted });
        }
    };

    const toggleBall = (on: boolean) => {
        setBallOn(on);
        kvSet("agent-ball-on", on ? "1" : "");
    };
    const allowChat = (on: boolean) => {
        setAgentChat(on ? sessionId : "", on ? pkg : "");
        setChat(getAgentChat());
    };
    const keep = (next: typeof saved) => { setSaved(next); kvSet("agent-saved-tasks", JSON.stringify(next)); };

    const start = async () => {
        const character = partners.find(p => p.sessionId === sessionId)?.character;
        if (!character || !pkg || !task.trim()) { onNotice("请先选角色、应用并写下任务"); return; }
        kvSet(LAST_KEY, JSON.stringify({ pkg, sessionId }));
        setBusy(true);
        setLines([]);
        const log = (line: string) => setLines(prev => [...prev, line]);
        try {
            const say = await runAgentTask(character, pkg, task.trim(), log);
            log(`${character.name}：${say}`);
            // 结果发到聊天里，之后聊天时 TA 记得这件事
            pushChatMessage({ sessionId, role: "assistant", content: say });
        } catch (error) {
            log(error instanceof Error ? error.message : String(error));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="page-menu lock-compact">
            <p className="menu-group-desc">代操作：让 TA 在指定应用里帮你回消息、点按钮。屏幕文字（读不到时是截图）会发给模型接口；微信、QQ 等可能把自动操作判为外挂。</p>
            <p className="menu-group-desc" role="status">无障碍状态：{enabled ? "● 已连接" : "○ 未连接"}</p>
            {!enabled && <details className="menu-group-desc">
                <summary>开不了或老是断开？</summary>
                <p>1. 开关是灰的或提示“受限制的设置”：到系统设置 → 应用 → Float，点右上角菜单里的“允许受限制的设置”，再回无障碍里开。</p>
                <p>2. 开着但显示未连接：把开关关掉再打开一次。</p>
                <p>3. 过一会儿就断：给 Float 打开“自启动”，省电策略改成“无限制”，并在最近任务里锁住它。</p>
            </details>}
            {!enabled && <button type="button" className="ui-btn ui-btn-action" onClick={() => void agent.openAccessibility()}>开启「Float 代操作」权限</button>}
            {shizuku.supported && (shizuku.running
                ? <button type="button" className="ui-btn ui-btn-action" onClick={() => void useShizuku()}>{shizuku.granted ? (enabled ? "用 Shizuku 重连代操作" : "用 Shizuku 一键开启") : "授权 Shizuku"}</button>
                : <p className="menu-group-desc">可选：安装并启动 Shizuku 后，这里能一键开启权限，个别点不动的按钮也能点。</p>)}
            <select className="ui-input" style={{ width: "100%", margin: "8px 0" }} value={sessionId} onChange={e => setSessionId(e.target.value)}>
                <option value="">选择角色</option>
                {partners.map(p => <option key={p.sessionId} value={p.sessionId}>{p.character.name}</option>)}
            </select>
            <select className="ui-input" style={{ width: "100%" }} value={pkg} onChange={e => setPkg(e.target.value)}>
                <option value="">选择应用</option>
                {apps.map(a => <option key={a.pkg} value={a.pkg}>{a.label}</option>)}
            </select>
            {presets.length > 0 && <>
                <p className="menu-group-desc">常见用法（点应用，再点一句话；〔 〕里的内容改成你的）</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {presets.map(p => <button type="button" key={p.label} className={`ui-btn ${p.pkg === pkg ? "ui-btn-action" : "ui-btn-outline"}`} aria-pressed={p.pkg === pkg} onClick={() => setPkg(p.pkg)}>{p.label}</button>)}
                </div>
                {preset?.tasks.map(t => <button type="button" key={t} className="ui-btn ui-btn-ghost" style={{ width: "100%", textAlign: "left" }} onClick={() => setTask(t)}>{t}</button>)}
            </>}
            <textarea className="ui-textarea" style={{ width: "100%", margin: "8px 0" }} rows={3} value={task} onChange={e => setTask(e.target.value)} placeholder="例如：打开和小王的聊天，看看他说了什么，帮我回一句晚点到" />
            <button type="button" className="ui-btn ui-btn-action" disabled={busy || !enabled || /〔.*〕/.test(task)} onClick={() => void start()}>{busy ? "进行中…" : "开始"}</button>
            <button type="button" className="ui-btn ui-btn-ghost" disabled={!pkg || !sessionId || !task.trim()} onClick={() => keep([...saved.filter(s => s.task !== task.trim()), { pkg, sessionId, task: task.trim() }])}>存为常用任务</button>
            {saved.map(s => (
                <div key={s.task} style={{ display: "flex", gap: 8 }}>
                    <button type="button" className="ui-btn ui-btn-outline" style={{ flex: 1, minWidth: 0 }} onClick={() => { setPkg(s.pkg); setSessionId(s.sessionId); setTask(s.task); }}>{s.task.slice(0, 24)}</button>
                    <button type="button" className="ui-btn ui-btn-ghost" onClick={() => keep(saved.filter(x => x !== s))}>删除</button>
                </div>
            ))}
            <label><input type="checkbox" checked={!!chat.sessionId} disabled={!chat.sessionId && (!sessionId || !pkg)} onChange={e => allowChat(e.target.checked)} /> 允许在聊天里吩咐（用上面选的角色和应用）</label>
            <label><input type="checkbox" checked={ballOn} disabled={!saved.length} onChange={e => toggleBall(e.target.checked)} /> 显示悬浮球（点它运行常用任务，最多 6 个）</label>
            {lines.length > 0 && <button type="button" className="ui-btn ui-btn-ghost" onClick={() => {
                // 聊天内容和打的字一律打码
                const safe = lines.map(l => l.replace(/^纠正：.*$/, "纠正：…")).map(l => l.replace(/「[^」]*」/g, "「…」").replace(/^((?:type|tap|click|long_press)[^：]*|[^ ：]{1,20})：.*$/, "$1：…"));
                void navigator.clipboard.writeText(safe.join("\n")).then(() => onNotice("记录已复制"), () => onNotice("复制失败"));
            }}>复制记录</button>}
            {lines.map((line, i) => <p key={i} className="menu-group-desc">{line}</p>)}
        </div>
    );
}
