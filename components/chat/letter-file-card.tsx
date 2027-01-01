"use client";
// 角色发来的文件：聊天里是一封火漆信封，点开按手记写信页的 To / From / Subject 展示
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, File as FileIcon } from "lucide-react";
import type { ChatMessage } from "@/lib/chat-storage";
import "@/styles/diary.css";
import { deleteMemoryEntry, loadMemoryEntries, saveMemoryEntry } from "@/lib/memory-storage";
import type { MemoryEntry } from "@/lib/memory-types";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function LetterFileCard({ msg, charName, userName, characterId }: { msg: ChatMessage; charName?: string; userName?: string; characterId?: string }) {
    const [open, setOpen] = useState(false);
    const { fileKind, fileTitle = "", fileBody = "" } = msg.mediaData ?? {};
    const from = msg.senderName || charName || "TA";
    const to = userName || "你";
    const isHtml = fileKind === "html";
    const title = fileTitle || (isHtml ? "一个网页" : "一封信");

    const memory = characterId ? <FileMemory msg={msg} characterId={characterId} from={from} title={title} /> : null;

    const bytes = new Blob([fileBody]).size;
    const size = bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;

    const save = () => {
        const doc = isHtml ? fileBody : `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><body style="background:#fffdf8;max-width:36em;margin:auto;padding:32px;font:17px/2 serif"><p>To: ${esc(to)}<br>From: ${esc(from)}<br>Subject: ${esc(title)}</p><hr><div style="white-space:pre-wrap">${esc(fileBody)}</div>`;
        const url = URL.createObjectURL(new Blob([doc], { type: "text/html" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `${title.replace(/[\\/:*?"<>|]/g, "_")}.html`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    return (
        <>
            {/* 文件一出现就记下来；open 时由面板接手 */}
            {!open && <div hidden>{memory}</div>}
            <button type="button" aria-label={`打开文件 ${title}`} onClick={e => { e.stopPropagation(); setOpen(true); }}
                style={{ width: 246, display: "block", textAlign: "left", border: "1px solid #0000000f", borderRadius: 10, background: "#fff", color: "#1a1a1a", padding: 0, cursor: "pointer" }}>
                <span style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 12px 10px" }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-all", fontSize: 15, lineHeight: 1.4 }}>{title}.html</span>
                        <span style={{ display: "block", marginTop: 4, fontSize: 12, color: "#999" }}>{size}</span>
                    </span>
                    <FileIcon size={42} strokeWidth={1} color={isHtml ? "#3478c6" : "#c2702d"} fill={isHtml ? "#e8f1fb" : "#fbf0e4"} aria-hidden="true" />
                </span>
                <span style={{ display: "block", borderTop: "1px solid #0000000f", padding: "5px 12px", fontSize: 11, color: "#999" }}>{isHtml ? "网页文件" : "信件"}</span>
            </button>
            {open && createPortal(
                <section className="diary-app mail-new" role="dialog" aria-label={title} onClick={e => e.stopPropagation()}
                    style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", flexDirection: "column", background: "#fffdf8", color: "#222" }}>
                    <header className="mail-bar">
                        <button type="button" onClick={() => setOpen(false)}>关闭</button>
                        <h1>{isHtml ? title : "来信"}</h1>
                        <button type="button" aria-label="保存文件" onClick={save}><Download size={22} /></button>
                    </header>
                    {isHtml ? (<>
                        // 不给 allow-same-origin：网页里的脚本读不到应用数据
                        <iframe title={title} srcDoc={fileBody} sandbox="allow-scripts" style={{ flex: 1, width: "100%", border: 0 }} />
                        <div style={{ padding: "0 22px 12px" }}>{memory}</div>
                    </>                    ) : (
                        <main>
                            <div className="mail-row"><span>To:</span><b>{to}</b></div>
                            <div className="mail-row"><span>From:</span><b>{from}</b></div>
                            <div className="mail-row"><span>Subject:</span><b>{title}</b></div>
                            <div style={{ whiteSpace: "pre-wrap", lineHeight: 2, padding: "16px 0", fontSize: 16 }}>{fileBody}</div>
                            {memory}
                        </main>
                    )}
                </section>,
                document.body,
            )}
        </>
    );
}

/** 这份文件在记忆库里的那一条：首次出现自动写入，可改可删；删过的不会自己回来 */
function FileMemory({ msg, characterId, from, title }: { msg: ChatMessage; characterId: string; from: string; title: string }) {
    const id = `letter-file-${msg.id}`;
    const flag = `letter-mem:${msg.id}`;
    const [entry, setEntry] = useState<MemoryEntry | null>(null);
    const [text, setText] = useState("");
    const [note, setNote] = useState("");

    const write = async (content: string, old?: MemoryEntry | null) => {
        const now = new Date().toISOString();
        const next: MemoryEntry = { id, characterId, sourceApp: "chat", type: "long_term", importance: 0.8, createdAt: msg.createdAt, sourceMessageIds: [msg.id], ...old, content, updatedAt: now };
        if (old && old.content !== content) delete next.embedding; // 内容改了，旧向量作废
        await saveMemoryEntry(next);
        localStorage.setItem(flag, "1");
        setEntry(next);
        setText(content);
    };

    const fresh = () => {
        const d = msg.mediaData ?? {};
        const excerpt = (d.fileBody ?? "").replace(/<(style|script)[\s\S]*?<\/\1>|<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
        return `${from}发过文件《${title}》：${d.fileSummary || excerpt}`;
    };

    useEffect(() => {
        let alive = true;
        void loadMemoryEntries(characterId).then(list => {
            if (!alive) return;
            const found = list.find(e => e.id === id);
            if (found) { setEntry(found); setText(found.content); }
            else if (!localStorage.getItem(flag)) void write(fresh());
        });
        return () => { alive = false; };
    }, [id, characterId]);

    const remove = async () => {
        await deleteMemoryEntry(id);
        setEntry(null);
        setNote("已从记忆里删除");
    };

    return (
        <div style={{ borderTop: "1px dashed #0003", paddingTop: 10, fontSize: 14 }}>
            <span className="env-hint">{from}记住的内容</span>
            {entry ? (<>
                <textarea aria-label="记忆内容" value={text} onChange={e => { setText(e.target.value); setNote(""); }} style={{ width: "100%", minHeight: 72, font: "inherit" }} />
                <div style={{ display: "flex", gap: 20 }}>
                    <button type="button" disabled={!text.trim()} onClick={() => void write(text.trim(), entry).then(() => setNote("已保存"))}>保存修改</button>
                    <button type="button" onClick={() => void remove()}>删除记忆</button>
                </div>
            </>) : <button type="button" onClick={() => void write(fresh()).then(() => setNote("已记住"))}>重新记住</button>}
            <span role="status"> {note}</span>
        </div>
    );
}
