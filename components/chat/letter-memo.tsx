"use client";
// 信件的“备忘录”样式：深色底 + 悬浮的液态玻璃按钮
import { useState, type CSSProperties, type ReactNode } from "react";
import { useChatScheme } from "@/lib/chat-scheme";
import { Bookmark, ChevronLeft, Download, Share, Sparkles } from "lucide-react";

const darkGlass: CSSProperties = {
    background: "linear-gradient(160deg, rgba(255,255,255,.16), rgba(255,255,255,.05))",
    backdropFilter: "blur(18px) saturate(180%)", WebkitBackdropFilter: "blur(18px) saturate(180%)",
    border: "1px solid rgba(255,255,255,.12)", borderRadius: 999,
    boxShadow: "inset 0 1px 1px rgba(255,255,255,.28), inset 0 -1px 1px rgba(255,255,255,.08), 0 8px 24px rgba(0,0,0,.45)",
    display: "flex", alignItems: "center",
};
const lightGlass: CSSProperties = {
    ...darkGlass,
    background: "linear-gradient(160deg, rgba(255,255,255,.85), rgba(255,255,255,.55))",
    border: "1px solid rgba(0,0,0,.06)",
    boxShadow: "inset 0 1px 1px #fff, 0 8px 24px rgba(0,0,0,.12)",
};
const btn: CSSProperties = { width: 48, height: 48, display: "grid", placeItems: "center", background: "none", border: 0, color: "inherit", padding: 0, cursor: "pointer" };

/** ~~划掉的字~~ 显示成删除线 */
const strike = (s: string) => s.split(/~~([\s\S]+?)~~/g).map((p, i) => (i % 2 ? <s key={i} style={{ opacity: .6 }}>{p}</s> : p));

export function LetterMemo({ title, text, memory, footer, onClose, onSave, onSwitch }: {
    title: string; text: string; memory: ReactNode; footer?: ReactNode; onClose: () => void; onSave: () => void; onSwitch: () => void;
}) {
    const [showMemory, setShowMemory] = useState(false);
    const dark = useChatScheme() === "dark";
    const glass = dark ? darkGlass : lightGlass;
    const [note, setNote] = useState("");
    const pieces = text.split(/\[展开[：:]([^\]\n]*)\]([\s\S]*?)(?:\[\/展开\]|$)/);

    const share = async () => {
        const full = `《${title}》\n${text}`;
        try {
            if (navigator.share) await navigator.share({ title, text: full });
            else { await navigator.clipboard.writeText(full); setNote("已复制全文"); }
        } catch (e) {
            if ((e as Error).name !== "AbortError") setNote("分享失败，可以用下载保存");
        }
    };

    return (
        <section role="dialog" aria-label={title} onClick={e => e.stopPropagation()}
            style={{ position: "fixed", inset: 0, zIndex: 9999, background: dark ? "#000" : "#fff", color: dark ? "#f2f2f2" : "#1c1c1e", colorScheme: dark ? "dark" : "light", fontFamily: "-apple-system, 'PingFang SC', sans-serif" }}>
            <div style={{ height: "100%", overflowY: "auto", padding: "calc(env(safe-area-inset-top,0px) + 110px) 24px calc(env(safe-area-inset-bottom,0px) + 110px)", fontSize: 17, lineHeight: 1.65, userSelect: "text" }}>
                <div style={{ fontWeight: 700 }}>《{title}》</div>
                {pieces.map((p, i) => i % 3 === 0 ? (p.trim() && <div key={i} style={{ whiteSpace: "pre-wrap" }}>{strike(p.trim())}</div>)
                    : i % 3 === 1 ? (
                        <details key={i} style={{ ...glass, display: "block", borderRadius: 20, padding: "10px 16px", marginTop: 12 }}>
                            <summary style={{ cursor: "pointer" }}>{p}</summary>
                            <div style={{ whiteSpace: "pre-wrap", paddingTop: 8 }}>{strike(pieces[i + 1].trim())}</div>
                        </details>
                    ) : null)}
                {footer}
            </div>
            <div style={{ position: "absolute", top: "calc(env(safe-area-inset-top,0px) + 44px)", left: 20, right: 20, display: "flex", justifyContent: "space-between" }}>
                <div style={glass}><button type="button" style={btn} aria-label="返回" onClick={onClose}><ChevronLeft size={28} /></button></div>
                <div style={{ ...glass, padding: "0 6px" }}>
                    <button type="button" style={btn} aria-label="分享" onClick={() => void share()}><Share size={22} /></button>
                    <button type="button" style={btn} aria-label="下载" onClick={onSave}><Download size={22} /></button>
                </div>
            </div>
            {showMemory && (
                <div style={{ position: "absolute", left: 16, right: 16, bottom: "calc(env(safe-area-inset-bottom,0px) + 90px)", maxHeight: "50%", overflowY: "auto", background: dark ? "#1c1c1e" : "#f2f2f7", borderRadius: 24, padding: 16 }}>
                    <div className="diary-app mail-new" style={{ position: "static", display: "block", minHeight: 0, height: "auto", background: "transparent", color: "inherit" }}>{memory}</div>
                </div>
            )}
            <div style={{ position: "absolute", bottom: "calc(env(safe-area-inset-bottom,0px) + 24px)", left: 20, right: 20, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={glass}><button type="button" style={btn} aria-label="记忆" aria-expanded={showMemory} onClick={() => setShowMemory(v => !v)}><Bookmark size={22} /></button></div>
                <span role="status" style={{ fontSize: 13 }}>{note}</span>
                <div style={glass}><button type="button" style={btn} aria-label="换成美化样式" onClick={onSwitch}><Sparkles size={22} /></button></div>
            </div>
        </section>
    );
}
