"use client";

import { AtSign, Heart, MessageCircle, Quote, Repeat2, UserRound } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, ArrowLeftRight, Camera, Check, Undo2, ChevronLeft, Copy, Gift, ImagePlus, Heart, MapPin, MoreHorizontal, Phone, Plus, Reply, Search, Trash2, Video, X } from "lucide-react";
import { SessionCustomCSS } from "@/components/ui/session-custom-css";
import { loadChatBackgroundUrl } from "@/lib/chat-background";
import { buildBubbleCss } from "@/lib/chat-bubble-theme";
import { getChatPrefs } from "@/lib/chat-prefs";
import { clearChatSessionMessages, loadChatMessages, loadChatSessions, pushChatMessage } from "@/lib/chat-storage";
import { loadCharacters } from "@/lib/character-storage";
import { startSmsCall } from "@/components/sms-call-host";
import { creditWalletBalance, payWithWalletBalance } from "@/lib/wallet-storage";
import { chatBubbleCSS } from "@/lib/nine-patch";
import "@/components/chat/chat-classic.css";
import { twitterDb as db } from "@/lib/twitter-db";
import { markRead, sendDm, thread } from "@/lib/twitter-dm";
import { loadNotices } from "@/lib/twitter-notifications";
import { TwitterError } from "@/lib/twitter-service";
import { Empty, LoadError, PageHeader, Avatar, compressImage, shortTime, Skeleton, MediaView, Tabs, useLive, useTw, SheetItem, ConfirmSheet } from "./tw-ui";
import { RelationItems } from "./tw-post";

const LABEL = { like: "赞了你的推文", repost: "转发了你的推文", reply: "回复了你", quote: "引用了你", mention: "提到了你", follow: "关注了你" };

const ICON = { like: <Heart size={24} />, repost: <Repeat2 size={24} />, reply: <MessageCircle size={24} />, quote: <Quote size={24} />, mention: <AtSign size={24} />, follow: <UserRound size={24} /> };

export function NotificationsPage({ root }: { root?: boolean }) {
    const { world, viewer, push, back } = useTw();
    const [only, setOnly] = useState<"all" | "mention">("all");
    const { data, error, retry } = useLive(async () => {
        const notices = await loadNotices(world, viewer.id);
        const people = await db.accounts.bulkGet(notices.map(n => n.fromId));
        return notices.map((n, i) => ({ ...n, who: people[i], name: people[i]?.name ?? "已删除账号" }));
    }, [world.id, viewer.id]);
    useEffect(() => () => { localStorage.setItem(`tw-seen:${viewer.id}`, String(Date.now())); }, [viewer.id]);
    return (
        <>
            <PageHeader onBack={root ? undefined : back} title="通知" />
            <Tabs<"all" | "mention"> items={[["all", "全部"], ["mention", "提及"]]} value={only} onChange={setOnly} />
            {error ? <LoadError retry={retry} /> : !data ? <Skeleton /> : data.some(n => only === "all" || n.kind === "mention" || n.kind === "reply") ? data.filter(n => only === "all" || n.kind === "mention" || n.kind === "reply").map(n => (
                <button type="button" className="tw-row" key={n.key} onClick={() => push(n.postId ? { page: "thread", id: n.postId } : { page: "profile", id: n.fromId })}>
                    <i className={`tw-row-icon is-${n.kind}`}>{ICON[n.kind]}</i>
                    <span className="tw-row-body">
                        {n.who && <Avatar account={n.who} size={32} />}
                        <span><b>{n.name}</b> {LABEL[n.kind]}<time> · {shortTime(n.at)}</time></span>
                        {n.text && <small>{n.text}</small>}
                    </span>
                </button>
            )) : <Empty title="还没有通知" text="有人和你互动后会出现在这里。" />}
        </>
    );
}

export function MessagesPage({ root }: { root?: boolean }) {
    const { world, accounts, push, back } = useTw();
    const me = accounts.user.id;
    const [box, setBox] = useState<"main" | "request">("main");
    const [q, setQ] = useState("");
    const { data, error, retry } = useLive(async () => {
        const all = (await db.messages.where("worldId").equals(world.id).toArray()).filter(m => m.fromId === me || m.toId === me).sort((a, b) => b.createdAt - a.createdAt);
        const ids = [...new Set([accounts.char.id, ...all.map(m => m.fromId === me ? m.toId : m.fromId)])];
        const followed = new Set((await db.follows.where("fromId").equals(me).toArray()).map(f => f.toId));
        const blocked = new Set([...(await db.blocks.where("fromId").equals(me).toArray()).map(b => b.toId), ...(await db.blocks.where("toId").equals(me).toArray()).map(b => b.fromId)]);
        return (await db.accounts.bulkGet(ids)).flatMap(a => a && !blocked.has(a.id) ? [{ a, request: a.id !== accounts.char.id && !followed.has(a.id) && !all.some(m => m.fromId === me && m.toId === a.id), texts: all.filter(m => m.fromId === a.id || m.toId === a.id).map(m => m.text), last: all.find(m => m.fromId === a.id || m.toId === a.id), unread: all.filter(m => m.fromId === a.id && !m.readAt).length }] : []);
    }, [world.id]);
    return (
        <>
            <PageHeader onBack={root ? undefined : back} title="私信" sub={`@${accounts.user.handle}`} />
            <Tabs<"main" | "request"> items={[["main", "收件箱"], ["request", `消息请求${data?.some(r => r.request) ? `（${data.filter(r => r.request).length}）` : ""}`]]} value={box} onChange={setBox} />
            <div className="tw-list-new"><input aria-label="搜索私信" placeholder="搜索姓名或消息" value={q} onChange={e => setQ(e.target.value)} /></div>
            {error ? <LoadError retry={retry} /> : !data ? <Skeleton /> : data.filter(r => q.trim() ? [r.a.name, r.a.handle, ...r.texts].some(t => t.toLowerCase().includes(q.trim().toLowerCase())) : r.request === (box === "request")).map(({ a, last, unread }) => (
                <button type="button" className="tw-row" key={a.id} onClick={() => push({ page: "chat", id: a.id })}>
                    <Avatar account={a} size={48} />
                    <span className="tw-row-body">
                        <span className="tw-row-head"><b>{a.name}</b><small>@{a.handle}</small>{last && <time>{shortTime(last.createdAt)}</time>}</span>
                        <small className={unread ? "is-unread" : ""}>{last ? `${last.fromId === me ? "你：" : ""}${last.text}` : "还没有聊过，打个招呼吧"}</small>
                    </span>
                    {unread > 0 && <em className="tw-row-count">{unread}</em>}
                </button>
            ))}
        </>
    );
}

// 加号面板里要填内容的几项。发出去的是带前缀的文字，角色回复时能读到
const EXTRAS = {
    位置: { icon: MapPin, hint: "在哪里" },
    打赏: { icon: Heart, hint: "留言，如 今天的推很好看" },
    红包: { icon: Gift, hint: "祝福语，如 恭喜发财" },
} as const;
type Extra = keyof typeof EXTRAS;

const isMoney = (kind: Extra) => kind === "打赏" || kind === "红包";

function ExtraForm({ kind, onSend }: { kind: Extra; onSend: (text: string, amount?: number) => void }) {
    const [value, setValue] = useState("");
    const [sum, setSum] = useState("");
    const amount = Math.round(Number(sum) * 100) / 100;
    const ready = isMoney(kind) ? amount > 0 : Boolean(value.trim());
    return (
        <div className="tw-confirm">
            <h2>发{kind}</h2>
            {isMoney(kind) && <input className="tw-dm-extra-input" autoFocus type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="金额（从钱包余额扣）" aria-label="金额" value={sum} onChange={e => setSum(e.target.value)} />}
            <input className="tw-dm-extra-input" autoFocus={!isMoney(kind)} maxLength={60} placeholder={EXTRAS[kind].hint} aria-label={EXTRAS[kind].hint} value={value} onChange={e => setValue(e.target.value)} />
            <button type="button" className="tw-btn" disabled={!ready} onClick={() => isMoney(kind) ? onSend(`[${kind}] ¥${amount.toFixed(2)} ${value.trim() || kind}`, amount) : onSend(`[${kind}] ${value.trim()}`)}>发送</button>
        </div>
    );
}

// 角色常写成 [转账:20元:奶茶]，统一成卡片用的写法
const asCard = (text: string) => text.replace(/^\[(转账|红包|打赏)[：:]\s*([^\]]+)\]$/, (_, kind: string, body: string) => `[${kind}] ${body.replace(/[：:]/g, " ")}`);
// 只有红包要收款或退还；打赏发出就到账
const MONEY = /^\[(红包)\] ([\s\S]+)$/;

/** 第 k 笔相同的款项，对应第 k 条相同的收款/退还记录 */
function moneyState(list: { fromId: string; text: string }[], index: number): string {
    const card = list[index], found = MONEY.exec(asCard(card.text));
    if (!found) return "";
    const body = found[2];
    const nth = list.slice(0, index).filter(m => m.fromId === card.fromId && asCard(m.text) === asCard(card.text)).length;
    const done = list.filter(m => m.fromId !== card.fromId && (m.text === `[收款] ${body}` || m.text === `[退还] ${body}`))[nth];
    return done ? (done.text.startsWith("[收款]") ? "已收款" : "已退还") : "";
}

function DmText({ text, state }: { text: string; state?: string }) {
    // 引用回复：第一行是「谁：原话」
    const quoted = /^「([^\n]+)」\n([\s\S]+)$/.exec(text);
    if (quoted) return <><span className="tw-dm-quote">{quoted[1]}</span>{quoted[2]}</>;
    const found = /^\[(位置|转账|打赏|红包|语音通话|视频通话|收款|退还)\] ([\s\S]+)$/.exec(asCard(text));
    if (!found) return <>{text}</>;
    const Icon = found[1] === "语音通话" ? Phone : found[1] === "视频通话" ? Video : found[1] === "收款" ? Check : found[1] === "退还" ? Undo2 : found[1] === "转账" ? ArrowLeftRight : EXTRAS[found[1] as Extra].icon;
    return <span className="tw-dm-card"><Icon size={26} /><span>{found[2]}<small>{found[1]}{state ? ` · ${state}` : ""}</small></span></span>;
}

export function ChatPage({ id }: { id: string }) {
    const { world, accounts, back, push, toast, openSheet, closeSheet } = useTw();
    const me = accounts.user.id;
    const [text, setText] = useState("");
    const [failed, setFailed] = useState("");
    const [find, setFind] = useState<string | null>(null);
    const [panel, setPanel] = useState(false);
    const [quote, setQuote] = useState("");
    const [wallpaper, setWallpaper] = useState<string | null>(null);
    const body = useRef<HTMLDivElement>(null);
    const { data, error, retry } = useLive(async () => {
        const other = await db.accounts.get(id);
        return { other: other?.worldId === world.id ? other : undefined, messages: await thread(me, id) };
    }, [id, me]);
    const count = data?.messages.length;
    useEffect(() => { void markRead(me, id); }, [me, id, count]);
    useEffect(() => { body.current?.scrollTo({ top: body.current.scrollHeight }); }, [count]);

    // 和这个角色的聊天室共用美化：气泡预设、点九气泡、自定义 CSS、聊天背景
    const characterId = data?.other?.characterId;
    const session = useMemo(() => characterId ? loadChatSessions().find(s => !s.isGroup && s.contactId === characterId) : undefined, [characterId]);
    useEffect(() => {
        let gone = false;
        setWallpaper(null);
        if (session?.backgroundImage) void loadChatBackgroundUrl(session.backgroundImage).then(url => { if (!gone) setWallpaper(url); });
        return () => { gone = true; };
    }, [session?.backgroundImage]);

    const send = (image?: Blob) => !image && /^\[(转账|打赏|红包|收款|退还)/.test(text.trim()) ? setFailed("打赏和红包请从加号面板里发") : sendDm(me, id, image ? "" : quote && text.trim() ? `「${quote}」\n${text.trim()}` : text, Date.now(), image).then(
        () => { if (!image) { setText(""); setQuote(""); } setFailed(""); },
        e => setFailed(e instanceof TwitterError ? e.message : "发送失败，请重试"));
    const sendExtra = (content: string) => { closeSheet(); setPanel(false); sendDm(me, id, content).then(() => setFailed(""), e => setFailed(e instanceof TwitterError ? e.message : "发送失败，请重试")); };
    // 通话过程记在推特专用的会话号下，不进微信聊天室；挂断后在私信里留一条记录
    const dial = (type: "voice" | "video") => {
        const character = loadCharacters().find(c => c.id === characterId);
        if (!character) { toast("只有角色账号可以通话"); return; }
        const sid = `tw_call_${id}_${me}`, since = Date.now(), label = type === "video" ? "视频通话" : "语音通话";
        setPanel(false);
        // 把最近的私信带给通话里的角色
        const recent = (data?.messages ?? []).slice(-12).map(m => `${m.fromId === me ? "对方" : "我"}：${m.text}`).join("\n");
        if (recent) pushChatMessage({ sessionId: sid, role: "user", content: `[打电话前，我们在推特私信里聊到]\n${recent}` });
        startSmsCall({
            type, character,
            session: { ...(session ?? { unreadCount: 0, isPinned: false, updatedAt: new Date().toISOString() }), id: sid, contactId: character.id },
            onEnd: () => {
                const end = loadChatMessages(sid).filter(m => m.mediaData?.callDuration && Date.parse(m.createdAt) >= since).at(-1);
                void sendDm(me, id, `[${label}] ${end ? `通话时长 ${end.mediaData?.callDuration}` : "未接通"}`).catch(() => toast("通话记录没有保存"));
            },
        });
    };
    // 转账和红包先扣钱包余额，发不出去就退回
    const sendMoney = (content: string, amount?: number) => {
        if (!amount) return sendExtra(content);
        closeSheet(); setPanel(false);
        const paid = payWithWalletBalance({ amount, title: `推特${content.startsWith("[打赏]") ? "打赏" : "红包"}`, detail: content, category: "转账" });
        if (!paid.ok) { toast(paid.error ?? "付款失败"); return; }
        sendDm(me, id, content).catch(() => { creditWalletBalance(amount, "推特退款", content, "聊天退款"); toast("发送失败，钱已退回余额"); });
    };
    const receive = (body: string) => {
        closeSheet();
        const amount = Number(/^¥?\s*(\d+(?:\.\d+)?)/.exec(body)?.[1] ?? 0);
        sendDm(me, id, `[收款] ${body}`).then(() => { if (amount > 0) { creditWalletBalance(amount, "推特收款", body, "聊天收款"); toast("已存入钱包余额"); } }, () => toast("收款失败"));
    };
    async function pick(file?: File) {
        if (!file) return;
        setPanel(false);
        try { await send((await compressImage(file)).blob); }
        catch { toast("无法读取这张图片"); }
    }

    // 点一下文字气泡：复制或删除
    const menu = (messageId: string, content: string, mine: boolean) => openSheet(
        <>
            {(() => {
                const list = data?.messages ?? [], index = list.findIndex(m => m.id === messageId), money = MONEY.exec(asCard(content));
                if (mine || !money || index < 0 || moneyState(list, index)) return null;
                return <>
                    <SheetItem icon={<Check size={20} />} onClick={() => receive(money[2])}>收款</SheetItem>
                    <SheetItem icon={<Undo2 size={20} />} onClick={() => sendExtra(`[退还] ${money[2]}`)}>退还</SheetItem>
                </>;
            })()}
            <SheetItem icon={<Reply size={20} />} onClick={() => {
                closeSheet();
                // 引用一条引用消息时只取它自己说的那部分
                const said = content.replace(/^「[^\n]+」\n/, "").replace(/\s+/g, " ");
                setQuote(`${mine ? "我" : data?.other?.name ?? "对方"}：${said.length > 40 ? `${said.slice(0, 40)}…` : said}`);
            }}>引用回复</SheetItem>
            <SheetItem icon={<Copy size={20} />} onClick={() => { closeSheet(); navigator.clipboard.writeText(content).then(() => toast("已复制"), () => toast("复制失败")); }}>复制</SheetItem>
            <SheetItem icon={<Trash2 size={20} />} danger onClick={() => { closeSheet(); void db.messages.delete(messageId).then(() => toast("已删除"), () => toast("删除失败")); }}>删除这条消息</SheetItem>
        </>);

    const clear = () => { clearChatSessionMessages(`tw_call_${id}_${me}`); void thread(me, id).then(list => db.messages.bulkDelete(list.map(m => m.id))).then(() => toast("聊天记录已清空"), () => toast("清空失败")); };
    const more = () => data?.other && openSheet(
        <>
            <SheetItem icon={<Search size={20} />} onClick={() => { closeSheet(); setFind(""); }}>查找聊天记录</SheetItem>
            <SheetItem danger icon={<Trash2 size={20} />} onClick={() => openSheet(<ConfirmSheet title="清空聊天记录？" text="这段私信的文字和图片会全部删除，无法恢复。" action="清空" onConfirm={clear} />)}>清空聊天记录</SheetItem>
            <RelationItems target={data.other} />
        </>);

    if (error) return <><PageHeader onBack={back} title="私信" /><LoadError retry={retry} /></>;
    if (!data) return <><PageHeader onBack={back} title="私信" /><Skeleton /></>;
    const other = data.other;
    if (!other) return <><PageHeader onBack={back} title="私信" /><Empty title="账号不存在" text="它可能属于另一个世界。" /></>;
    const bubbleCSS = session ? buildBubbleCss(getChatPrefs(session.id), `.session-${session.id}`) : "";
    return (
        <div className={`${session ? `session-${session.id} ` : ""}chat-room-wrapper chat-classic page-shell tw-dm`}
            style={wallpaper ? { backgroundImage: `url("${wallpaper}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
            {...(wallpaper ? { "data-has-bg-image": "" } : {})}>
            {bubbleCSS && <style dangerouslySetInnerHTML={{ __html: bubbleCSS }} />}
            <style dangerouslySetInnerHTML={{ __html: chatBubbleCSS() }} />
            {session?.customCSS && <SessionCustomCSS css={session.customCSS} scope={`.session-${session.id}`} />}
            <header className="page-header" data-ui="header">
                <div className="page-header-safe-area" />
                <div className="page-header-content">
                    <button className="page-back-btn" type="button" onClick={back} aria-label="返回"><ChevronLeft size={24} strokeWidth={1.5} /></button>
                    <span className="page-title" onClick={() => push({ page: "profile", id: other.id })}>
                        <span className="chat-classic-avatar"><Avatar account={other} size={56} /></span>
                        <span className="chat-classic-name">{other.name}</span>
                    </span>
                    <button className="page-back-btn" type="button" onClick={more} aria-label="更多"><MoreHorizontal size={22} /></button>
                </div>
            </header>
            {find !== null && <div className="tw-list-new tw-dm-find">
                <input autoFocus aria-label="查找聊天记录" placeholder="输入要找的文字" value={find} onChange={e => setFind(e.target.value)} />
                <button type="button" className="tw-icon-btn" aria-label="关闭查找" onClick={() => setFind(null)}><X size={18} /></button>
            </div>}
            <div className="page-body" data-ui="body" ref={body}>
                {data.messages.filter(m => !find?.trim() || m.text.toLowerCase().includes(find.trim().toLowerCase())).map((m, i, shown) => {
                    const mine = m.fromId === me, prev = shown[i - 1], next = shown[i + 1];
                    const gap = !prev || m.createdAt - prev.createdAt > 5 * 60_000;
                    const joined = !gap && prev.fromId === m.fromId;
                    const tail = !next || next.fromId !== m.fromId || next.createdAt - m.createdAt > 5 * 60_000;
                    const role = mine ? "user" : "assistant";
                    return (
                        <Fragment key={m.id}>
                            {gap && <div className="chat-sys-msg tw-dm-time">{shortTime(m.createdAt)}</div>}
                            <div className="chat-msg-wrapper" data-role={role} {...(joined ? { "data-consecutive": "" } : {})} {...(tail ? { "data-tail": "" } : {})}>
                                <div className={`chat-msg-content-wrap tw-dm-col${mine ? " is-mine" : ""}`}>
                                    {m.image
                                        ? <div className={`chat-bubble-role-${role} chat-bubble-media tw-dm-image`}><MediaView media={{ kind: "image", blob: m.image }} /></div>
                                        : <div className={`chat-bubble-role-${role} rounded-md break-words`} data-ui={mine ? "bubble-user" : "bubble-bot"} onClick={() => menu(m.id, m.text, mine)}><DmText text={m.text} state={moneyState(data.messages, data.messages.indexOf(m))} /></div>}
                                    {m.image && <button type="button" className="tw-dm-quote-image" onClick={() => setQuote(`${mine ? "我" : other.name}：[图片]`)}><Reply size={12} />引用</button>}
                                    {mine && !next && m.readAt ? <small>已读</small> : null}
                                </div>
                            </div>
                        </Fragment>
                    );
                })}
            </div>
            <div className="chat-input-bar" data-ui="input">
                {failed && <p role="alert" className="tw-form-error">{failed}</p>}
                {quote && <div className="tw-dm-quoting"><span>{quote}</span><button type="button" className="tw-icon-btn" aria-label="取消引用" onClick={() => setQuote("")}><X size={16} /></button></div>}
                <div className="chat-classic-row">
                    <button type="button" className="chat-classic-plus" aria-label="更多功能" aria-expanded={panel} onClick={() => setPanel(open => !open)}><Plus size={22} strokeWidth={1.7} /></button>
                    <div className="chat-classic-box">
                        <div className="chat-classic-line">
                            <textarea className="chat-input-textarea" rows={1} aria-label="私信内容" placeholder="发私信" value={text} onChange={e => setText(e.target.value)} onFocus={() => setPanel(false)}
                                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (text.trim()) void send(); } }} />
                            <div className="chat-input-actions">
                                <button type="button" className="ui-bare-btn chat-classic-send" aria-label="发送" disabled={!text.trim()} onClick={() => void send()}><ArrowUp size={20} /></button>
                            </div>
                        </div>
                    </div>
                </div>
                {panel && <div className="tw-dm-panel">
                    <label><i><ImagePlus size={26} /></i>相册<input type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
                    <label><i><Camera size={26} /></i>拍摄<input type="file" accept="image/*" capture="environment" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
                    {characterId && <button type="button" onClick={() => dial("voice")}><i><Phone size={26} /></i>语音通话</button>}
                    {characterId && <button type="button" onClick={() => dial("video")}><i><Video size={26} /></i>视频通话</button>}
                    {(Object.keys(EXTRAS) as Extra[]).map(kind => { const Icon = EXTRAS[kind].icon; return <button type="button" key={kind} onClick={() => openSheet(<ExtraForm kind={kind} onSend={sendMoney} />)}><i><Icon size={26} /></i>{kind}</button>; })}
                </div>}
            </div>
        </div>
    );
}
