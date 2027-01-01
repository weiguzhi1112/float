"use client";
// 角色发来的文件：聊天里是一封火漆信封，点开按手记写信页的 To / From / Subject 展示
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, File as FileIcon } from "lucide-react";
import type { ChatMessage } from "@/lib/chat-storage";
import "@/styles/diary.css";
import { useChatScheme } from "@/lib/chat-scheme";
import { LetterMemo } from "@/components/chat/letter-memo";
import { deleteMemoryEntry, loadMemoryEntries, saveMemoryEntry } from "@/lib/memory-storage";
import type { MemoryEntry } from "@/lib/memory-types";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function LetterFileCard({ msg, charName, userName, characterId, renderText, onReply }: { msg: ChatMessage; charName?: string; userName?: string; characterId?: string; renderText?: (text: string, placement: 2) => string; onReply?: (text: string) => void }) {
    const [open, setOpen] = useState(false);
    const dark = useChatScheme() === "dark";
    // 信件两种样式：memo = 玻璃备忘录，web = 正则/网页美化（没有命中正则时是手记信纸）
    const [look, setLook] = useState(() => { try { return localStorage.getItem("letter-look") || "memo"; } catch { return "memo"; } });
    const pick = (next: "memo" | "web") => { setLook(next); try { localStorage.setItem("letter-look", next); } catch { /* 记不住就算了 */ } };
    const { fileKind, fileTitle = "", fileBody: rawBody = "" } = msg.mediaData ?? {};
    // 和普通气泡一样过一遍当前绑定的正则；美化正则常会包一层 ```html，去掉围栏
    const shown = renderText ? renderText(rawBody, 2) : rawBody;
    const fileBody = shown.replace(/```(?:html)?[ \t]*\n?/g, "").trim();
    const from = msg.senderName || charName || "TA";
    const to = userName || "你";
    // 信件被正则改成了网页代码时，也按网页打开
    const isHtml = fileKind === "html" || /<(!doctype|html|style|div|section|table|details|span|p)\b/i.test(fileBody);
    const title = fileTitle || (isHtml ? "一个网页" : "一封信");

    const memory = characterId ? <FileMemory msg={msg} characterId={characterId} from={from} title={title} /> : null;

    const bytes = new Blob([fileBody]).size;
    const size = bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;

    // 正文里的 [展开:标题]内容[/展开]：切开后依次是 正文、标题、内容、正文…
    const pieces = fileBody.split(/\[展开[：:]([^\]\n]*)\]([\s\S]*?)(?:\[\/展开\]|$)/);
    const letterHtml = pieces.map((p, i) => i % 3 === 0
        ? `<div style="white-space:pre-wrap">${esc(p.trim())}</div>`
        : i % 3 === 1 ? `<details><summary>${esc(p)}</summary><div style="white-space:pre-wrap">${esc(pieces[i + 1].trim())}</div></details>` : "").join("");

    const webDoc = fileBody.replace(/\[展开[：:]([^\]\n]*)\]([\s\S]*?)(?:\[\/展开\]|$)/g, "<details><summary>$1</summary>$2</details>");

    // 签收 / 打回：把话填进输入框，发不发、补不补理由由用户决定
    const [signed, setSigned] = useState(() => { try { return localStorage.getItem(`letter-sign:${msg.id}`) || ""; } catch { return ""; } });
    const sign = (result: "已原谅" | "已打回") => {
        try { localStorage.setItem(`letter-sign:${msg.id}`, result); } catch { /* 记不住就算了 */ }
        setSigned(result);
        setOpen(false);
        onReply?.(result === "已原谅" ? `我签收了《${title}》：这次原谅你了。` : `《${title}》打回重写！理由：`);
    };
    const pill = { border: "1px solid currentColor", borderRadius: 999, padding: "8px 22px", background: "none", color: "inherit" } as const;
    const signBar = onReply ? (
        <div style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "center", padding: "20px 0" }}>
            {signed && <span role="status" style={{ color: "#c0392b", fontWeight: 700 }}>{signed}</span>}
            <button type="button" style={pill} onClick={() => sign("已原谅")}>原谅你</button>
            <button type="button" style={pill} onClick={() => sign("已打回")}>打回重写</button>
        </div>
    ) : null;

    const save = () => {
        const doc = isHtml ? webDoc : `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><body style="background:#fffdf8;max-width:36em;margin:auto;padding:32px;font:17px/2 serif"><p>To: ${esc(to)}<br>From: ${esc(from)}<br>Subject: ${esc(title)}</p><hr>${letterHtml}`;
        const url = URL.createObjectURL(new Blob([doc], { type: "text/html" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `${title.replace(/[\\/:*?"<>|]/g, "_")}.html`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    // 没到时间只看得到封面：不渲染查看器，也不写记忆
    const unlockAt = msg.mediaData?.unlockAt;
    const [now, setNow] = useState(() => Date.now());
    const locked = !!unlockAt && new Date(unlockAt).getTime() > now;
    useEffect(() => {
        if (!locked) return;
        const timer = setInterval(() => setNow(Date.now()), 30000);
        return () => clearInterval(timer);
    }, [locked]);
    if (locked) {
        return (
            <div style={{ width: 246, padding: "14px 12px", borderRadius: 10, border: "1px dashed #8886", background: dark ? "#2c2c2e" : "#fff", color: dark ? "#f2f2f2" : "#1a1a1a" }}>
                <div style={{ fontSize: 15 }}>🔒 {title}</div>
                <div style={{ marginTop: 4, fontSize: 12, opacity: .6 }}>{new Date(unlockAt!).toLocaleString("zh-CN")} 才能拆开</div>
            </div>
        );
    }

    return (
        <>
            {/* 文件一出现就记下来；open 时由面板接手 */}
            {!open && <div hidden>{memory}</div>}
            <button type="button" aria-label={`打开文件 ${title}`} onClick={e => { e.stopPropagation(); setOpen(true); }}
                style={{ width: 246, display: "block", textAlign: "left", border: "1px solid #0000000f", borderRadius: 10, background: dark ? "#2c2c2e" : "#fff", color: dark ? "#f2f2f2" : "#1a1a1a", padding: 0, cursor: "pointer" }}>
                <span style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 12px 10px" }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-all", fontSize: 15, lineHeight: 1.4 }}>{title}.html</span>
                        <span style={{ display: "block", marginTop: 4, fontSize: 12, color: "#999" }}>{size}</span>
                    </span>
                    <FileIcon size={42} strokeWidth={1} color={isHtml ? "#3478c6" : "#c2702d"} fill={isHtml ? "#e8f1fb" : "#fbf0e4"} aria-hidden="true" />
                </span>
                <span style={{ display: "block", borderTop: "1px solid #0000000f", padding: "5px 12px", fontSize: 11, color: "#999" }}>{isHtml ? "网页文件" : "信件"}</span>
            </button>
            {open && fileKind !== "html" && look === "memo" && createPortal(
                <LetterMemo title={title} text={isHtml ? rawBody : fileBody} memory={memory} footer={signBar} onClose={() => setOpen(false)} onSave={save} onSwitch={() => pick("web")} />,
                document.body,
            )}
            {open && (fileKind === "html" || look !== "memo") && createPortal(
                <section className="diary-app mail-new" role="dialog" aria-label={title} onClick={e => e.stopPropagation()}
                    style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", flexDirection: "column", background: dark ? "#151517" : "#fffdf8", color: dark ? "#eee" : "#222", colorScheme: dark ? "dark" : "light" }}>
                    <header className="mail-bar">
                        <button type="button" onClick={() => setOpen(false)}>关闭</button>
                        <h1 style={{ color: "inherit" }}>{isHtml ? title : "来信"}</h1>
                        <span style={{ display: "flex", gap: 14 }}>
                            {fileKind !== "html" && <button type="button" onClick={() => pick("memo")}>备忘录</button>}
                            <button type="button" aria-label="保存文件" onClick={save}><Download size={22} /></button>
                        </span>
                    </header>
                    {isHtml ? (<>
                        <iframe title={title} srcDoc={webDoc} sandbox="allow-scripts" style={{ flex: 1, width: "100%", border: 0 }} />
                        {/* 网页文件以阅读为主，记忆面板默认收起 */}
                        <details style={{ padding: "8px 22px calc(env(safe-area-inset-bottom,0px) + 8px)", maxHeight: "50%", overflowY: "auto", flex: "none" }}>
                            <summary style={{ fontSize: 14, color: "#8a8a8a" }}>记忆</summary>
                            {memory}
                        </details>
                    </>                    ) : (
                        <main>
                            <div className="mail-row"><span>To:</span><b>{to}</b></div>
                            <div className="mail-row"><span>From:</span><b>{from}</b></div>
                            <div className="mail-row"><span>Subject:</span><b>{title}</b></div>
                            <div style={{ lineHeight: 2, padding: "16px 0", fontSize: 16 }}>
                                {pieces.map((p, i) => i % 3 === 0 ? (p.trim() && <div key={i} style={{ whiteSpace: "pre-wrap" }}>{p.trim()}</div>)
                                    : i % 3 === 1 ? (
                                        <details key={i} style={{ marginTop: 10, padding: "6px 14px", border: "1px solid #0000001a", borderRadius: 10, background: dark ? "#232326" : "#fbf6ea", borderColor: dark ? "#ffffff1f" : "#0000001a" }}>
                                            <summary style={{ cursor: "pointer", fontWeight: 600 }}>{p}</summary>
                                            <div style={{ whiteSpace: "pre-wrap", paddingTop: 6 }}>{pieces[i + 1].trim()}</div>
                                        </details>
                                    ) : null)}
                            </div>
                            {signBar}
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
                <textarea aria-label="记忆内容" value={text} onChange={e => { setText(e.target.value); setNote(""); }} style={{ width: "100%", minHeight: 72, font: "inherit", color: "inherit", background: "transparent" }} />
                <div style={{ display: "flex", gap: 20 }}>
                    <button type="button" disabled={!text.trim()} onClick={() => void write(text.trim(), entry).then(() => setNote("已保存"))}>保存修改</button>
                    <button type="button" onClick={() => void remove()}>删除记忆</button>
                </div>
            </>) : <button type="button" onClick={() => void write(fresh()).then(() => setNote("已记住"))}>重新记住</button>}
            <span role="status"> {note}</span>
        </div>
    );
}
