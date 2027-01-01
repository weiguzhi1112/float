"use client";
// 文件柜：本会话里收到过的信件和网页文件
import { useState } from "react";
import { createPortal } from "react-dom";
import { LetterFileCard } from "@/components/chat/letter-file-card";
import { loadChatMessages } from "@/lib/chat-storage";
import { useChatScheme } from "@/lib/chat-scheme";

export function FileCabinet({ sessionId, characterId, charName, userName, renderText, onReply, onClose }: {
    sessionId: string; characterId?: string; charName?: string; userName?: string;
    renderText?: (text: string, placement: 2) => string; onReply: (text: string) => void; onClose: () => void;
}) {
    const dark = useChatScheme() === "dark";
    const [tab, setTab] = useState("全部");
    const [files] = useState(() => loadChatMessages(sessionId).filter(m => m.mediaType === "letter_file" && !m.isRetracted).reverse());
    const shown = files.filter(m => tab === "全部" || (m.mediaData?.fileKind === "html") === (tab === "网页"));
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
            {shown.length ? shown.map(m => (
                <div key={m.id} style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 12, opacity: .55, marginBottom: 4 }}>{new Date(m.createdAt).toLocaleString("zh-CN")}</div>
                    <LetterFileCard msg={m} characterId={characterId} charName={charName} userName={userName} renderText={renderText} onReply={onReply} />
                </div>
            )) : <p style={{ opacity: .6 }}>还没有文件。可以让对方写一封信给你。</p>}
        </section>,
        document.body,
    );
}
