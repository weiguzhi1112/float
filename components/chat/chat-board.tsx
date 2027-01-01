"use client";
// 加号面板里的“约定清单”和“冰箱贴”：角色发的从聊天记录里取，自己加的和勾选状态存本地
import { useState } from "react";
import { createPortal } from "react-dom";
import { loadChatMessages } from "@/lib/chat-storage";
import { useChatScheme } from "@/lib/chat-scheme";

export type BoardKind = "pact" | "sticky_note" | "journal_line";
type Saved = { mine: { id: string; kind: BoardKind; text: string }[]; done: Record<string, boolean>; gone: Record<string, boolean> };
const empty: Saved = { mine: [], done: {}, gone: {} };

export function ChatBoard({ sessionId, kind, onReply, onClose }: { sessionId: string; kind: BoardKind; onReply: (text: string) => void; onClose: () => void }) {
    const dark = useChatScheme() === "dark";
    const key = `chat-board:${sessionId}`;
    const [data, setData] = useState<Saved>(() => { try { return { ...empty, ...JSON.parse(localStorage.getItem(key) || "{}") }; } catch { return empty; } });
    const [theirs] = useState(() => loadChatMessages(sessionId).filter(m => (m.mediaType === "pact" || m.mediaType === "sticky_note" || m.mediaType === "journal_line") && m.role === "assistant" && !m.isRetracted));
    const [draft, setDraft] = useState("");
    const save = (next: Saved) => { setData(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* 本次仍然有效 */ } };
    const pact = kind === "pact";
    const journal = kind === "journal_line";
    const name = pact ? "约定清单" : journal ? "接力手账" : "冰箱贴";
    // 手账按先后排，12 条写满一页；0 是最新一页
    const [back, setBack] = useState(0);
    const lines = [
        ...theirs.filter(m => m.mediaType === "journal_line").map(m => ({ id: m.id, text: m.mediaData?.label || "", mine: false, at: Date.parse(m.createdAt) })),
        ...data.mine.filter(i => i.kind === "journal_line").map(i => ({ id: i.id, text: i.text, mine: true, at: Number(i.id.slice(3)) })),
    ].sort((a, b) => a.at - b.at);
    const pages = Math.max(1, Math.ceil(lines.length / 12));
    const page = pages - 1 - back;
    const items = [
        ...theirs.filter(m => m.mediaType === kind).map(m => ({ id: m.id, text: m.mediaData?.label || "", mine: false })),
        ...data.mine.filter(i => i.kind === kind).map(i => ({ id: i.id, text: i.text, mine: true })),
    ].filter(i => !data.gone[i.id]).reverse();
    const add = () => {
        const text = draft.trim();
        if (!text) return;
        save({ ...data, mine: [...data.mine, { id: `my-${Date.now()}`, kind, text }] });
        setDraft("");
        onReply(pact ? `我们约定：${text}` : journal ? `我在手账上写了：“${text}”，轮到你接了。` : `我在冰箱上贴了张便签：${text}`);
    };
    const plain = { background: "none", border: 0, color: "inherit", padding: 6, cursor: "pointer" } as const;

    return createPortal(
        <section role="dialog" aria-label={name} style={{ position: "fixed", inset: 0, zIndex: 9000, overflowY: "auto", background: dark ? "#111" : "#f2f2f7", color: dark ? "#eee" : "#222", padding: "calc(env(safe-area-inset-top,0px) + 48px) 20px 40px" }}>
            <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2 style={{ margin: 0, fontSize: 20 }}>{name}</h2>
                <button type="button" onClick={onClose} style={plain}>关闭</button>
            </header>
            <div style={{ display: "flex", gap: 8, margin: "14px 0" }}>
                <input value={draft} maxLength={60} onChange={e => setDraft(e.target.value)} placeholder={pact ? "写一个约定" : journal ? "接一句话或贴几个表情" : "写一张便签"} aria-label={name}
                    style={{ flex: 1, minWidth: 0, border: 0, borderRadius: 12, padding: "10px 14px", background: dark ? "#2c2c2e" : "#fff", color: "inherit" }} />
                <button type="button" disabled={!draft.trim()} onClick={add} style={plain}>{pact ? "添加" : journal ? "写上" : "贴上"}</button>
            </div>
            {journal && (
                <div style={{ minHeight: 420, padding: "18px 20px", borderRadius: 14, color: dark ? "#eee" : "#3a3322", background: `repeating-linear-gradient(transparent 0 31px, #8883 31px 32px), ${dark ? "#1f1e1b" : "#fffaf0"}` }}>
                    {lines.slice(page * 12, page * 12 + 12).map(l => (
                        <div key={l.id} style={{ lineHeight: "32px", textAlign: l.mine ? "right" : "left", color: l.mine ? (dark ? "#9ecbff" : "#1f5f99") : "inherit", wordBreak: "break-word" }}>{l.text}</div>
                    ))}
                    {!lines.length && <p style={{ opacity: .6 }}>这一页还空着，你先写第一句。</p>}
                </div>
            )}
            {journal && pages > 1 && (
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>
                    <button type="button" style={plain} disabled={page === 0} onClick={() => setBack(back + 1)}>上一页</button>
                    <span>{page + 1} / {pages}</span>
                    <button type="button" style={plain} disabled={back === 0} onClick={() => setBack(back - 1)}>下一页</button>
                </div>
            )}
            {!journal && <div style={pact ? undefined : { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                {items.map((i, n) => (
                    <div key={i.id} style={pact
                        ? { display: "flex", gap: 10, alignItems: "center", padding: "12px 4px", borderBottom: "1px solid #8883" }
                        : { minHeight: 130, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 14, color: "#3a3322", background: i.mine ? "#cfe8f7" : "#ffe98a", transform: `rotate(${n % 2 ? 1.5 : -1.5}deg)`, boxShadow: "0 6px 14px #0003" }}>
                        {pact && <input type="checkbox" aria-label="做到了" checked={!!data.done[i.id]} onChange={e => save({ ...data, done: { ...data.done, [i.id]: e.target.checked } })} />}
                        <span style={{ flex: 1, wordBreak: "break-word", textDecoration: data.done[i.id] ? "line-through" : "none", opacity: data.done[i.id] ? .5 : 1 }}>{i.text}</span>
                        <span style={{ fontSize: 12, display: "flex", justifyContent: "flex-end" }}>
                            {data.done[i.id] && <button type="button" style={plain} onClick={() => onReply(`约定“${i.text}”做到了，已经打勾。`)}>告诉TA</button>}
                            <button type="button" style={plain} onClick={() => save({ ...data, gone: { ...data.gone, [i.id]: true } })}>撕掉</button>
                        </span>
                    </div>
                ))}
            </div>}
            {!journal && !items.length && <p style={{ opacity: .6 }}>{pact ? "还没有约定。" : "冰箱上还是空的。"}</p>}
        </section>,
        document.body,
    );
}
