"use client";

import { useEffect, useState } from "react";
import { Inbox, Camera, MapPin, Lock, Send, X, Settings, Pencil, MessageSquareText, BookmarkPlus, Share, MoreVertical, MoreHorizontal, Smile, Book, Crown, BookOpen, Globe, ChevronLeft, ChevronRight, Clock, Heart, MessageSquare, PenTool, Search, CalendarDays, Archive, Reply, Moon, UserRound } from "lucide-react";
import { kvGet, kvSet } from "@/lib/kv-db";
import { downloadFile } from "@/lib/download-utils";
import { loadCharacters } from "@/lib/character-storage";
import { loadDiaryEntries } from "@/lib/diary-entry-storage";
import { ask } from "@/lib/time-capsule";
import { icityHonor } from "@/lib/icity-honor";

type Post = { id: string; text: string; at: number; liked?: boolean; sealed?: boolean; comments: string[]; who?: string; title?: string; place?: string; photo?: string; secret?: boolean };
type View = "feed" | "me" | "write" | "detail" | "sealed" | "replies" | "calendar" | "months" | "world" | "profile" | "honor";

const KEY = "icity-posts-v1";
const MARKS = "icity-marks-v1"; // 角色日记上的喜欢和评论
const marksOf = (): Record<string, Partial<Post>> => { try { return JSON.parse(kvGet(MARKS) || "{}"); } catch { return {}; } };
const load = (): Post[] => { try { return JSON.parse(kvGet(KEY) || "[]"); } catch { return []; } };
const clock = (t: number) => new Date(t).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
const day = (t: number) => `${new Date(t).getMonth() + 1}月${new Date(t).getDate()}日 · 星期${"日一二三四五六"[new Date(t).getDay()]}`;

async function saveImage(post: Post) {
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d")!;
    g.font = "34px sans-serif";
    const lines: string[] = [""];
    for (const ch of post.text) {
        if (ch === "\n" || g.measureText(lines[lines.length - 1] + ch).width > 640) lines.push("");
        if (ch !== "\n") lines[lines.length - 1] += ch;
    }
    canvas.width = 720; canvas.height = 190 + lines.length * 52;
    g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = "#222"; g.font = "34px sans-serif";
    lines.forEach((l, i) => g.fillText(l, 40, 80 + i * 52));
    g.fillStyle = "#aaa"; g.font = "24px sans-serif";
    g.fillText(`${new Date(post.at).toLocaleString("zh-CN")} · icity`, 40, canvas.height - 40);
    canvas.toBlob(blob => { if (blob) void downloadFile(blob, `icity-${post.at}.png`); });
}

const CalStar = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 9h18M8 2v4M16 2v4" /><path d="m12 11.5 1 2.2 2.4.2-1.8 1.6.5 2.4-2.1-1.3-2.1 1.3.5-2.4-1.8-1.6 2.4-.2z" fill="currentColor" stroke="none" /></svg>;

// 照片压到 800px 再存，避免撑满本地存储
function shrink(file: File, done: (url: string) => void) {
    const img = new Image();
    img.onload = () => {
        const k = Math.min(1, 800 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = img.width * k; c.height = img.height * k;
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        done(c.toDataURL("image/jpeg", 0.8));
    };
    img.src = URL.createObjectURL(file);
}

export function ICityApp({ onBack }: { onBack: () => void }) {
    const [posts, setPosts] = useState(load);
    const [view, setView] = useState<View>("feed");
    const [openId, setOpenId] = useState("");
    const [draft, setDraft] = useState(() => kvGet("icity-draft") || "");
    const [comment, setComment] = useState("");
    const [query, setQuery] = useState<string | null>(null);
    const [confirm, setConfirm] = useState(false);
    const [form, setForm] = useState<{ title?: string; place?: string; photo?: string; secret?: boolean; sealed?: boolean }>(() => { try { return JSON.parse(kvGet("icity-draft-form") || "{}"); } catch { return {}; } });
    const [note, setNote] = useState(false);
    const [me, setMe] = useState(() => kvGet("icity-avatar") || "");
    const [name, setName] = useState(() => kvGet("icity-name") || "me");
    const [nick, setNick] = useState(() => kvGet("icity-nick") || "");
    const [bio, setBio] = useState(() => kvGet("icity-bio") || "");
    const [cover, setCover] = useState(() => kvGet("icity-cover") || "");
    const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const [picked, setPicked] = useState("");
    const [zoom, setZoom] = useState("");
    // 正在编辑的日记；同时暂存没发出去的草稿
    const [editing, setEditing] = useState<{ id: string; draft: string; form: typeof form } | null>(null);
    const edit = (p: Post) => { setEditing({ id: p.id, draft, form }); setDraft(p.text); setForm({ title: p.title, place: p.place, photo: p.photo, secret: p.secret, sealed: p.sealed }); setView("write"); };
    // 没发出去的草稿自动保存；编辑旧日记时不覆盖它
    useEffect(() => { if (!editing) { kvSet("icity-draft", draft); kvSet("icity-draft-form", JSON.stringify(form)); } }, [draft, form, editing]);
    const leaveWrite = () => { if (editing) { setDraft(editing.draft); setForm(editing.form); setEditing(null); setConfirm(false); setView("detail"); } else setView("feed"); };

    const save = (next: Post[]) => { setPosts(next); kvSet(KEY, JSON.stringify(next)); };
    const [marks, setMarks] = useState(marksOf);
    const [charId, setCharId] = useState("");
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [characters] = useState(loadCharacters);
    const byId = new Map(characters.map(c => [c.id, c]));
    // 角色已写的日记直接作为他们的动态
    const [diary] = useState<Post[]>(() => loadDiaryEntries().map(e => ({ id: `d${e.id}`, who: e.characterId, text: `${e.title}\n${e.body.slice(0, 160)}`, at: new Date(e.createdAt).getTime(), comments: [] })));
    const mine = posts.filter(p => !p.who);
    const theirs = [...posts.filter(p => p.who), ...diary.map(p => ({ ...p, ...marks[p.id] }))].filter(p => byId.has(p.who!)).sort((x, y) => y.at - x.at);
    // 回复是异步回来的，所以一律以存储里的最新数据为底
    const patch = (id: string, change: (p: Post) => Partial<Post>) => {
        if (load().some(p => p.id === id)) return save(load().map(p => p.id === id ? { ...p, ...change(p) } : p));
        const base = diary.find(p => p.id === id);
        if (!base) return;
        const next = { ...marksOf(), [id]: { ...marksOf()[id], ...change({ ...base, ...marksOf()[id] }) } };
        setMarks(next); kvSet(MARKS, JSON.stringify(next));
    };
    const run = async (key: string, id: string, instruction: string, done: (text: string) => void) => {
        setBusy(key); setError("");
        try { done((await ask(id, instruction)).trim()); }
        catch (e) { setError(e instanceof Error ? e.message : "生成失败"); }
        finally { setBusy(""); }
    };
    const reply = (post: Post, id: string) => run(id, id,
        `手机日记社区里，${post.who ? (post.who === id ? "你发了" : `${byId.get(post.who)?.name}发了`) : "用户发了"}这条动态：\n${post.text}\n已有评论：\n${post.comments.join("\n") || "无"}\n请以你的身份回一条评论，40字以内，只输出评论内容。`,
        text => patch(post.id, p => ({ comments: [...p.comments, `${byId.get(id)?.name}：${text}`] })));
    const face = (id?: string) => { const src = id ? byId.get(id)?.avatar : me; return src ? <img src={src} alt="" /> : <i />; };
    // 角色自动互动：打开 icity 时到点了才做一件事，默认关闭
    const [auto, setAuto] = useState(() => Number(kvGet("icity-auto-hours")) || 0);
    useEffect(() => {
        if (!auto || !characters.length || Date.now() - Number(kvGet("icity-auto-last") || 0) < auto * 3600000) return;
        kvSet("icity-auto-last", String(Date.now())); // 先记时间，避免重复触发或失败后连着重试
        const who = characters[Math.floor(Math.random() * characters.length)];
        const target = load().find(p => !p.who && !p.secret && !p.sealed && Date.now() - p.at < 3 * 86400000 && !p.comments.some(c => c.startsWith(`${who.name}：`)));
        if (target) void reply(target, who.id);
        else void run("post", who.id, "在手机日记社区发一条此刻的动态，60字以内，只输出正文。", text => save([{ id: String(Date.now()), who: who.id, text, at: Date.now(), comments: [] }, ...load()]));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auto]);
    const profile = (id: string) => { setCharId(id); setError(""); setView("profile"); };
    const open = (id: string) => { setOpenId(id); setComment(""); setConfirm(false); setView("detail"); };
    const live = mine.filter(p => !p.sealed);
    const honor = icityHonor(mine, characters.map(c => c.name));
    const [title, setTitle] = useState(() => kvGet("icity-title") || "");
    const worn = honor.titles.find(t => t.done && t.name === title)?.name;
    const current = [...mine, ...theirs].find(p => p.id === openId);

    const card = (p: Post) => (
        <article key={p.id} className="icy-card">
            <header onClick={() => p.who && profile(p.who)}>{face(p.who)}<small>{p.who ? byId.get(p.who)?.name : nick || `@${name}`}</small><span>{day(p.at)}<br />{new Date(p.at).getFullYear()}</span></header>
            <div className="icy-body" onClick={() => open(p.id)}>
                {p.title && <h3>{p.title}</h3>}<p>{p.text}</p>
                {p.photo && <img src={p.photo} alt="" />}
                {p.place && <small><MapPin size={12} />{p.place}</small>}
            </div>
            <footer>
                <button type="button" aria-label="喜欢" aria-pressed={!!p.liked} onClick={() => patch(p.id, x => ({ liked: !x.liked }))}><Heart size={20} fill={p.liked ? "currentColor" : "none"} /></button>
                <button type="button" aria-label="评论" onClick={() => open(p.id)}><MessageSquare size={20} />{p.comments.length || ""}</button>
                <span><Clock size={20} />{clock(p.at)}</span>
                <button type="button" aria-label="更多" onClick={() => open(p.id)}><MoreVertical size={20} /></button>
            </footer>
        </article>
    );
    const list = (items: Post[], empty: string) => items.length ? items.map(card) : <p className="icy-empty">{empty}</p>;
    const titles: Record<View, string> = { feed: "我的日记", me: "", write: "写日记", detail: "日记", sealed: "封存的日记", replies: "我的回复", calendar: "我的日历", months: "月度记录", world: "世界", profile: byId.get(charId)?.name ?? "", honor: "称号与勋章" };
    const root = view === "feed" || view === "me" || view === "world";
    const sub = !root;

    return (
        <section className="diary-app icy">
            {view !== "me" && view !== "write" && (
                <header className="icy-bar">
                    {view !== "world" && <button type="button" aria-label="返回" onClick={sub ? () => setView(view === "detail" ? "feed" : view === "profile" ? "world" : "me") : onBack}><ChevronLeft size={28} strokeWidth={1.5} /></button>}
                    {view === "feed" ? <h1><b>icity</b>·{titles.feed}</h1> : <h1 className="is-mid">{view === "detail" ? "· 日记" : titles[view]}</h1>}
                    {view === "feed" ? <>
                        <button type="button" aria-label="收件箱" onClick={() => setView("replies")}><Inbox size={24} />{mine.some(p => p.comments.length) && <em>{mine.filter(p => p.comments.length).length}</em>}</button>
                        <button type="button" aria-label="搜索" onClick={() => setQuery(query === null ? "" : null)}><Search size={26} /></button>
                        <button type="button" aria-label="日历" onClick={() => setView("calendar")}><CalStar /></button>
                    </> : view !== "world" && <i />}
                </header>
            )}
            <main className="icy-main">
                {view === "feed" && <>
                    {query !== null && <input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="搜索日记" />}
                    {!live.length && <button type="button" className="icy-start" onClick={() => setView("write")}>{face()}<span>写点什么</span></button>}
                    {live.filter(p => `${p.title ?? ""}${p.text}`.includes(query ?? "")).map(card)}
                </>}
                {view === "write" && <div className="icy-write">
                    <header>{face()}<input value={form.title ?? ""} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="标题 (可选)" /><button type="button" aria-label="关闭" onClick={leaveWrite}><X size={30} strokeWidth={1.5} /></button></header>
                    <textarea autoFocus value={draft} onChange={e => setDraft(e.target.value)} placeholder="写点什么吧" />
                    {form.photo && <img src={form.photo} alt="" onClick={() => setForm({ ...form, photo: undefined })} />}
                    {form.place !== undefined && <input value={form.place} onChange={e => setForm({ ...form, place: e.target.value })} placeholder="在哪里" />}
                    <footer>
                        <label aria-label="照片"><Camera size={26} /><input type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) shrink(f, photo => setForm(x => ({ ...x, photo }))); }} /></label>
                        <button type="button" aria-label="地点" onClick={() => setForm({ ...form, place: form.place === undefined ? "" : undefined })}><MapPin size={26} /></button>
                        <button type="button" aria-label="封存" aria-pressed={!!form.sealed} onClick={() => setForm({ ...form, sealed: !form.sealed })}><Book size={26} /></button>
                        <button type="button" className="icy-lock" aria-pressed={!!form.secret} onClick={() => setForm({ ...form, secret: !form.secret })}><Lock size={16} />私密</button>
                        <button type="button" className="icy-send" disabled={!draft.trim()} onClick={() => { if (editing) { save(load().map(p => p.id === editing.id ? { ...p, ...form, text: draft.trim() } : p)); leaveWrite(); return; } save([{ ...form, id: String(Date.now()), text: draft.trim(), at: Date.now(), comments: [] }, ...load()]); setDraft(""); setForm({}); setView("feed"); }}><Send size={18} />{editing ? "保存" : "发送"}</button>
                    </footer>
                </div>}
                {view === "detail" && current && <div className="icy-detail">
                    <article className="icy-card">
                        <div className="icy-who">{face(current.who)}<small>{current.who ? byId.get(current.who)?.name : `@${name}`}</small></div>
                        <div className="icy-body">{current.title && <h3>{current.title}</h3>}<p>{current.text}</p>{current.photo && <img src={current.photo} alt="" onClick={() => setZoom(current.photo ?? "")} />}</div>
                        {zoom && <button type="button" className="icy-zoom" aria-label="关闭大图" onClick={() => setZoom("")}><img src={zoom} alt="" /></button>}
                        <time><Clock size={18} />{new Date(current.at).toLocaleString("sv-SE").slice(0, 16)}</time>
                        <nav>
                            <button type="button" aria-pressed={!!current.liked} onClick={() => patch(current.id, x => ({ liked: !x.liked }))}><Heart size={20} fill={current.liked ? "currentColor" : "none"} />喜欢</button>
                            <button type="button" aria-pressed={note} onClick={() => setNote(!note)}><BookmarkPlus size={20} />小纸条</button>
                            <button type="button" onClick={() => void saveImage(current)}><Share size={20} />存为图片</button>
                            <button type="button" aria-label="更多" onClick={() => setConfirm(!confirm)}><MoreHorizontal size={22} /></button>
                        </nav>
                        {confirm && current.who && posts.some(p => p.id === current.id) && <nav>
                            <button type="button" onClick={() => { save(load().filter(p => p.id !== current.id)); setView("world"); }}>删除这条动态</button>
                        </nav>}
                        {confirm && !current.who && <nav>
                            <button type="button" onClick={() => edit(current)}>编辑</button>
                            <button type="button" onClick={() => patch(current.id, x => ({ sealed: !x.sealed }))}>{current.sealed ? "取消封存" : "封存"}</button>
                            <button type="button" onClick={() => { save(load().filter(p => p.id !== current.id)); setView("feed"); }}>删除这篇</button>
                        </nav>}
                    </article>
                    {!current.secret && <div className="icy-ask">
                        {(current.who ? [current.who] : characters.map(c => c.id)).map(id => (
                            <button type="button" key={id} disabled={!!busy} onClick={() => void reply(current, id)}>{face(id)}<span>{busy === id ? "正在输入" : `请${byId.get(id)?.name}回复`}</span></button>
                        ))}
                    </div>}
                    {error && <p role="alert" className="icy-empty">{error}</p>}
                    {current.comments.map((c, i) => <p key={i} className="icy-comment"><span>{c}</span>
                        <button type="button" aria-label="删除评论" onClick={() => { if (window.confirm("删除这条评论？")) patch(current.id, x => ({ comments: x.comments.filter((_, n) => n !== i) })); }}><X size={14} /></button>
                    </p>)}
                    <div className="icy-reply">
                        <input value={comment} onChange={e => setComment(e.target.value)} placeholder={note ? "写张小纸条" : "我要评论"} />
                        <button type="button" className="icy-send" disabled={!comment.trim()} onClick={() => { patch(current.id, x => ({ comments: [...x.comments, `${note ? "小纸条" : "我"}：${comment.trim()}`] })); setComment(""); }}><Send size={18} />发送</button>
                    </div>
                </div>}
                {view === "world" && <>
                    <div className="icy-people">{characters.map(c => <button type="button" key={c.id} onClick={() => profile(c.id)}>{face(c.id)}<span>{c.name}</span></button>)}</div>
                    {list(theirs, "点头像进入 TA 的主页，请 TA 写第一条")}
                </>}
                {view === "profile" && <>
                    <div className="icy-person">{face(charId)}<p><b>{theirs.filter(p => p.who === charId).length}</b> 动态</p>
                        <button type="button" className="icy-send" disabled={!!busy} onClick={() => void run("post", charId, "在手机日记社区发一条此刻的动态，60字以内，只输出正文。", text => save([{ id: String(Date.now()), who: charId, text, at: Date.now(), comments: [] }, ...load()]))}>{busy === "post" ? "正在写" : "请 TA 写一条"}</button></div>
                    {error && <p role="alert" className="icy-empty">{error}</p>}
                    {list(theirs.filter(p => p.who === charId), "还没有动态")}
                </>}
                {view === "honor" && <>
                    <div className="icy-row"><span>市民等级 Lv.{honor.level}</span><small>再写 {honor.toNext} 篇升级</small></div>
                    <div className="icy-row"><span>关注者：{honor.followers.join("、") || "回复过你的角色会出现在这里"}</span></div>
                    <h2>称号（点一下佩戴）</h2>
                    {honor.titles.map(t => <button type="button" key={t.name} className="icy-row" disabled={!t.done} aria-pressed={worn === t.name}
                        onClick={() => { kvSet("icity-title", t.name); setTitle(t.name); }}><span>{t.name}</span><small>{worn === t.name ? "佩戴中" : t.done ? "可佩戴" : "未解锁"}</small></button>)}
                    <h2>勋章</h2>
                    {honor.medals.map(m => <div key={m.name} className="icy-row"><span><b>{m.name}</b><br /><small>{m.how}</small></span><small>{m.done ? "已获得" : `${m.have}/${m.need}`}</small></div>)}
                </>}
                {view === "sealed" && list(mine.filter(p => p.sealed), "没有封存的日记")}
                {view === "replies" && list(mine.filter(p => p.comments.length), "还没有回复过")}
                {view === "calendar" && (() => {
                    const y = month.getFullYear(), m = month.getMonth();
                    const written = new Set(live.map(p => new Date(p.at).toDateString()));
                    const shown = live.filter(p => { const d = new Date(p.at); return picked ? d.toDateString() === picked : d.getFullYear() === y && d.getMonth() === m; });
                    const turn = (step: number) => { setMonth(new Date(y, m + step, 1)); setPicked(""); };
                    const inMonth = live.filter(p => { const d = new Date(p.at); return d.getFullYear() === y && d.getMonth() === m; });
                    // 连续天数从今天往回数；今天还没写就从昨天算起
                    const day = new Date(); let streak = 0;
                    if (!written.has(day.toDateString())) day.setDate(day.getDate() - 1);
                    while (written.has(day.toDateString())) { streak++; day.setDate(day.getDate() - 1); }
                    return <>
                        <div className="icy-cal">
                            <p><button type="button" aria-label="上个月" onClick={() => turn(-1)}><ChevronLeft size={20} /></button><b>{y}年{m + 1}月</b><button type="button" aria-label="下个月" onClick={() => turn(1)}><ChevronRight size={20} /></button></p>
                            <small className="icy-cal-stats">本月 {inMonth.length} 篇 · {inMonth.reduce((n, p) => n + Array.from(p.text.replace(/\s/g, "")).length, 0)} 字 · 连续记录 {streak} 天</small>
                            <div>
                                {Array.from("日一二三四五六", w => <small key={w}>{w}</small>)}
                                {Array.from({ length: new Date(y, m, 1).getDay() }, (_, n) => <span key={`gap${n}`} />)}
                                {Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, n) => {
                                    const key = new Date(y, m, n + 1).toDateString();
                                    return <button type="button" key={key} data-written={written.has(key) || undefined} data-today={key === new Date().toDateString() || undefined} aria-pressed={picked === key} onClick={() => setPicked(picked === key ? "" : key)}>{n + 1}</button>;
                                })}
                            </div>
                        </div>
                        {list(shown, picked ? "这一天没有写日记" : "这个月还没有写日记")}
                    </>;
                })()}
                {view === "months" && Object.entries(live.reduce<Record<string, number>>((m, p) => { const k = `${new Date(p.at).getFullYear()}年${new Date(p.at).getMonth() + 1}月`; m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, n]) => (
                    <div key={k} className="icy-row"><span>{k}</span><small>{n} 篇</small></div>
                ))}
                {view === "me" && <div className="icy-me">
                    <div className="icy-hero" style={cover ? { backgroundImage: `url(${cover})` } : undefined}>
                        <label className="icy-cover"><Camera size={14} />换封面<input type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) shrink(f, url => { kvSet("icity-cover", url); setCover(url); }); }} /></label>
                        <button type="button" aria-label="返回" onClick={onBack}><Settings size={32} /></button>
                        <span><Crown size={32} fill="#f5b52e" color="#e0463a" /><Send size={32} /></span>
                    </div>
                    <div className="icy-sheet">
                        <label className="icy-avatar">{face()}<input type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) shrink(f, url => { kvSet("icity-avatar", url); setMe(url); }); }} /></label>
                        <label className="icy-nick"><span className="icy-fit" data-v={nick || "昵称"}><input id="icy-nick" value={nick} size={1} maxLength={16} placeholder="昵称" aria-label="我的昵称" onChange={e => { setNick(e.target.value); kvSet("icity-nick", e.target.value); }} /></span></label>
                        <label className="icy-name">@<span className="icy-fit" data-v={name || "ID"}><input value={name} size={1} placeholder="ID" aria-label="我的 ID" onChange={e => { setName(e.target.value); kvSet("icity-name", e.target.value); }} /></span></label>
                        <label className="icy-bio"><input value={bio} maxLength={30} placeholder="写一句个性签名" aria-label="个性签名" onChange={e => { setBio(e.target.value); kvSet("icity-bio", e.target.value); }} /></label>
                        <p className="icy-pills">
                            <button type="button" onClick={() => setView("honor")}>{worn ?? "+ 我的市民称号"}</button>
                            <button type="button" onClick={() => setView("honor")}>勋章 {honor.medals.filter(m => m.done).length}/{honor.medals.length}</button>
                        </p>
                        <p className="icy-btns">
                            <label htmlFor="icy-nick"><Pencil size={20} />修改资料</label>
                            <button type="button" onClick={() => setView("replies")}><MessageSquareText size={20} />私信</button>
                            <button type="button" onClick={() => setView("honor")}><Crown size={22} fill="#f5b52e" color="#e0463a" />Lv.{honor.level}</button>
                            <label htmlFor="icy-nick" aria-label="设置"><Settings size={20} /></label>
                        </p>
                        <p className="icy-stats"><span><b>{honor.followers.length}</b>关注者</span><span><b>{characters.length}</b>朋友</span><span><b>{mine.length}</b>日记</span><span><b>{mine.filter(p => p.liked).length}</b>被喜欢</span></p>
                        {live[0] && card(live[0])}
                        <button type="button" className="icy-more" onClick={() => setView("feed")}>更多日记 <small>{live.length}</small><ChevronRight size={18} /></button>
                        <button type="button" className="icy-row" onClick={() => { const next = auto === 0 ? 6 : auto === 6 ? 1 : 0; kvSet("icity-auto-hours", String(next)); setAuto(next); }}>
                            <i style={{ background: "#6d9bd8" }}><Smile size={22} /></i><span>角色自动互动</span><small>{auto ? `最快每 ${auto} 小时` : "已关闭"}</small>
                        </button>
                        {error && <p role="alert" className="icy-empty">{error}</p>}
                        {([["sealed", "我封存的日记", Archive, "#c9d3e0"], ["replies", "我的回复", Reply, "#5b7fe0"], ["calendar", "我的日历", CalendarDays, "#f4727a"], ["months", "我的月度记录", Moon, "#f7d774"]] as const).map(([v, label, Icon, color]) => (
                            <button type="button" key={v} className="icy-row" onClick={() => setView(v)}><i style={{ background: color }}><Icon size={22} /></i><span>{label}</span><ChevronRight size={22} /></button>
                        ))}
                    </div>
                </div>}
            </main>
            {root && (
                <nav className="icy-tabs">
                    <button type="button" aria-label="日记" aria-current={view === "feed"} onClick={() => setView("feed")}><BookOpen size={36} fill="currentColor" fillOpacity={0.25} /></button>
                    <button type="button" aria-label="世界" aria-current={view === "world"} onClick={() => setView("world")}><Globe size={36} /></button>
                    <button type="button" aria-label="写日记" className="icy-pen" onClick={() => setView("write")}><PenTool size={32} fill="currentColor" /></button>
                    <button type="button" aria-label="消息" onClick={() => setView("replies")}><Smile size={36} /></button>
                    <button type="button" aria-label="我的" aria-current={view === "me"} onClick={() => setView("me")}>{face()}</button>
                </nav>
            )}
        </section>
    );
}
