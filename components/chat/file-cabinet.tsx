"use client";
// 文件柜：本会话里收到过的信件和网页文件
import { useState } from "react";
import { createPortal } from "react-dom";
import { LetterFileCard } from "@/components/chat/letter-file-card";
import { ConfirmDialog } from "@/components/ui/modal";
import { deleteChatMessage, loadChatMessages, updateChatMessage, type ChatMessage } from "@/lib/chat-storage";
import { deleteMemoryEntry } from "@/lib/memory-storage";
import { useChatScheme } from "@/lib/chat-scheme";

export function FileCabinet({ sessionId, characterId, charName, userName, renderText, onReply, onChanged, onClose }: {
    sessionId: string; characterId?: string; charName?: string; userName?: string;
    renderText?: (text: string, placement: 2) => string; onReply: (text: string) => void; onChanged: () => void; onClose: () => void;
}) {
    const dark = useChatScheme() === "dark";
    const [tab, setTab] = useState("全部");
    const load = () => loadChatMessages(sessionId).filter(m => m.mediaType === "letter_file" && !m.isRetracted).reverse();
    const [files, setFiles] = useState(load);
    const [editing, setEditing] = useState<{ msg: ChatMessage; title: string; body: string } | null>(null);
    const [removing, setRemoving] = useState<ChatMessage | null>(null);
    const refresh = () => { setFiles(load()); onChanged(); };
    const saveEdit = () => {
        if (!editing) return;
        // 旧摘要对应旧内容，改过就丢掉
        updateChatMessage(editing.msg.id, { mediaData: { ...editing.msg.mediaData, fileTitle: editing.title.trim(), fileBody: editing.body, fileSummary: undefined } });
        setEditing(null);
        refresh();
    };
    const remove = (msg: ChatMessage) => {
        deleteChatMessage(msg.id);
        void deleteMemoryEntry(`letter-file-${msg.id}`);
        setRemoving(null);
        refresh();
    };
    const field = { width: "100%", font: "inherit", color: "inherit", background: "transparent", border: "1px solid #8886", borderRadius: 8, padding: 10, marginBottom: 10 } as const;
    const link = { background: "none", border: 0, color: "inherit", padding: "6px 0" } as const;
    const [query, setQuery] = useState("");
    const shown = files.filter(m => `${m.mediaData?.fileTitle ?? ""}\n${m.mediaData?.unlockAt && new Date(m.mediaData.unlockAt).getTime() > Date.now() ? "" : m.mediaData?.fileBody ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())).filter(m => tab === "全部" || (m.mediaData?.fileKind === "html") === (tab === "网页"));
    return createPortal(
        <section role="dialog" aria-label="文件柜" style={{ position: "fixed", inset: 0, zIndex: 9000, overflowY: "auto", background: dark ? "#111" : "#f2f2f7", color: dark ? "#eee" : "#222", padding: "calc(env(safe-area-inset-top,0px) + 48px) 20px 40px" }}>
            <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2 style={{ margin: 0, fontSize: 20 }}>文件柜</h2>
                <button type="button" onClick={onClose} style={{ background: "none", border: 0, color: "inherit", padding: 8 }}>关闭</button>
            </header>
            <div style={{ display: "flex", gap: 8, margin: "12px 0 16px" }}>
                {["全部", "信件", "网页"].map(t => <button type="button" key={t} aria-pressed={tab === t} onClick={() => setTab(t)}
                    style={{ border: 0, borderRadius: 999, padding: "6px 16px", color: "inherit", background: tab === t ? (dark ? "#3a3a3c" : "#fff") : "transparent" }}>{t}</button>)}
            </div>
            <input type="search" aria-label="搜索文件" placeholder="搜标题或正文" value={query} onChange={e => setQuery(e.target.value)} style={field} />
            {shown.length ? shown.map(m => (
                <div key={m.id} style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 12, opacity: .55, marginBottom: 4 }}>{new Date(m.createdAt).toLocaleString("zh-CN")}</div>
                    <LetterFileCard msg={m} characterId={characterId} charName={charName} userName={userName} renderText={renderText} onReply={onReply} />
                    <div style={{ display: "flex", gap: 20, fontSize: 13 }}>
                        {/* 还没到拆封时间的不给改，免得提前看到内容 */}
                        {!(m.mediaData?.unlockAt && new Date(m.mediaData.unlockAt).getTime() > Date.now()) &&
                            <button type="button" style={link} onClick={() => setEditing({ msg: m, title: m.mediaData?.fileTitle ?? "", body: m.mediaData?.fileBody ?? "" })}>修改</button>}
                        <button type="button" style={{ ...link, color: "#c0392b" }} onClick={() => setRemoving(m)}>删除</button>
                    </div>
                </div>
            )) : <p style={{ opacity: .6 }}>{files.length ? "没有找到匹配的文件。" : "还没有文件。可以让对方写一封信给你。"}</p>}
            {editing && (
                <div role="dialog" aria-label="修改文件" style={{ position: "fixed", inset: 0, overflowY: "auto", background: dark ? "#111" : "#f2f2f7", padding: "calc(env(safe-area-inset-top,0px) + 48px) 20px 40px" }}>
                    <input aria-label="标题" value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} style={field} />
                    <textarea aria-label="正文" value={editing.body} onChange={e => setEditing({ ...editing, body: e.target.value })} style={{ ...field, minHeight: "55vh" }} />
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <button type="button" style={link} onClick={() => setEditing(null)}>取消</button>
                        <button type="button" style={{ ...link, fontWeight: 700 }} onClick={saveEdit}>保存</button>
                    </div>
                </div>
            )}
            {removing && <ConfirmDialog title="删除这个文件？" message="聊天记录里的这条也会一起删掉，不能恢复。" variant="danger" confirmLabel="删除" onConfirm={() => remove(removing)} onCancel={() => setRemoving(null)} />}
        </section>,
        document.body,
    );
}
