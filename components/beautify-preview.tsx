"use client";

// 美化室预览：直接用聊天室的 DOM 结构、class、样式表和文字组件，不另写一套样式
import { useEffect, useState } from "react";
import { MessageBubble } from "@/components/chat/message-bubble";
import { SessionCustomCSS } from "@/components/ui/session-custom-css";
import { buildBubbleCss } from "@/lib/chat-bubble-theme";
import { getChatPrefs, skinClass } from "@/lib/chat-prefs";
import { useChatScheme } from "@/lib/chat-scheme";
import { loadChatSessions, type ChatMessage, type ChatSession } from "@/lib/chat-storage";
import { loadCharacters } from "@/lib/character-storage";
import { customFontCSS, customHideCSS, loadCustomV } from "@/lib/custom-v";
import { themeBoxCSS } from "@/lib/theme-box";
// 顺序与 chat-room.tsx 保持一致
import "@/components/chat/chat-classic.css";
import "@/components/chat/chat-glass.css";
import "@/components/chat/chat-wechat.css";
import "@/components/chat/chat-paper.css";
import "@/components/chat/chat-ios16.css";
import "@/components/chat/chat-ins.css";
import "@/components/chat/chat-pickup.css";
import "@/components/chat/chat-ios6.css";
import "@/components/chat/chat-x.css";
import "@/components/chat/chat-plain.css";

const LONG = "这是一条比较长的消息，用来检查气泡拉伸后\n边角和文字位置是否正常。";

export function BubblePreview({ text, bubbleCSS }: { text: string; bubbleCSS: string }) {
    const scheme = useChatScheme();
    const [sessions, setSessions] = useState<ChatSession[]>([]);
    const [id, setId] = useState("");
    useEffect(() => {
        const list = loadChatSessions();
        setSessions(list);
        setId([...list].sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))[0]?.id || "");
    }, []);

    const session = sessions.find(s => s.id === id);
    const prefs = getChatPrefs(id);
    const chars = loadCharacters();
    const nameOf = (s: ChatSession) => s.isGroup ? s.groupName || "群聊" : s.alias || chars.find(c => c.id === s.contactId)?.name || "未命名";
    const avatar = chars.find(c => c.id === session?.contactId)?.avatar;
    const rows = [["assistant", text], ["user", "好"], ["user", LONG]] as const;

    return (
        <>
            {sessions.length > 1 && <label className="bt-row" style={{ padding: "0 16px 8px", fontSize: 13 }}>按这个聊天预览
                <select value={id} onChange={e => setId(e.target.value)} style={{ flex: 1, minWidth: 0, background: "#8881", color: "inherit", padding: 8, borderRadius: 10 }}>
                    {sessions.map(s => <option key={s.id} value={s.id}>{nameOf(s)}</option>)}
                </select>
            </label>}
            <div className={`bt-stage session-${id} chat-room-wrapper ${skinClass(prefs.skin)}`} data-scheme={scheme}>
                {prefs.skin !== "off" && <style dangerouslySetInnerHTML={{ __html: buildBubbleCss(prefs, `.session-${id}`) }} />}
                {prefs.skin === "wechat" && <style dangerouslySetInnerHTML={{ __html: themeBoxCSS() }} />}
                <style dangerouslySetInnerHTML={{ __html: bubbleCSS }} />
                <style dangerouslySetInnerHTML={{ __html: customFontCSS() }} />
                <style dangerouslySetInnerHTML={{ __html: customHideCSS(loadCustomV()) }} />
                {session?.customCSS && <SessionCustomCSS css={session.customCSS} scope={`.session-${id}`} />}
                <div className="page-body chat-room-main-pane flex flex-col gap-4" style={{ flex: "none", overflow: "visible" }}>
                    {rows.map(([role, content], i) => {
                        const consecutive = rows[i - 1]?.[0] === role;
                        const msg = { id: `bt-preview-${i}`, sessionId: id, role, content, createdAt: new Date().toISOString(), status: "sent" } as ChatMessage;
                        const head = <div className="chat-msg-avatar flex flex-col items-center gap-1 shrink-0">
                            <div className="w-[40px] h-[40px] rounded-[20px] overflow-hidden bg-[var(--c-page-body-bg)]">{role === "assistant" && avatar && <img src={avatar} alt="" className="w-full h-full object-cover" />}</div>
                        </div>;
                        return (
                            <div key={i}>
                                <div className="chat-msg-wrapper" data-role={role} {...(consecutive ? { "data-consecutive": "" } : {})} {...(rows[i + 1]?.[0] !== role ? { "data-tail": "" } : {})}>
                                    {role === "assistant" && head}
                                    <div className="chat-msg-content-wrap flex flex-col min-w-0 max-w-[70%]">
                                        <div className={`chat-bubble-role-${role} rounded-md break-words relative cursor-pointer select-none`} data-ui={role === "user" ? "bubble-user" : "bubble-bot"}>
                                            <MessageBubble msg={msg} />
                                        </div>
                                    </div>
                                    {role === "user" && head}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </>
    );
}
