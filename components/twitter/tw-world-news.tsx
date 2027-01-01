"use client";

// 首页顶部：离线摘要与世界事件。所有数字都从本地数据库里的真实记录算出来。
import { twitterDb as db } from "@/lib/twitter-db";
import { Bell, Inbox, Mail, Newspaper, X } from "lucide-react";
import { loadNotices } from "@/lib/twitter-notifications";
import { eventPhase } from "@/lib/twitter-world";
import { useLive, useTw } from "./tw-ui";

export function WorldNews() {
    const { world, viewer, accounts, push } = useTw();
    const unread = useLive(async () => {
        const seen = Number(localStorage.getItem(`tw-seen:${viewer.id}`) ?? 0);
        return {
            notices: (await loadNotices(world, viewer.id)).filter(n => n.at > seen).length,
            pending: await db.submissions.where("worldId").equals(world.id).filter(s => s.status === "pending").count(),
            dms: await db.messages.where("toId").equals(accounts.user.id).filter(m => !m.readAt).count(),
        };
    }, [world.id, viewer.id]).data;
    const { data, error, retry } = useLive(async () => {
        const now = Date.now();
        const from = (await db.agentState.get(world.id))?.awayFrom;
        const events = await db.events.where("worldId").equals(world.id).toArray();
        const recent = await Promise.all(events.sort((a, b) => b.startAt - a.startAt).slice(0, 3).map(async e => {
            const posts = await db.posts.where("tagKeys").equals(`${world.id}#${e.tag.toLowerCase()}`).toArray();
            return { event: e, phase: eventPhase(e, now), posts: posts.length, people: new Set(posts.map(p => p.signedBy ?? p.authorId)).size };
        }));
        if (!from) return { recent, away: null };
        const posts = await db.posts.where("[worldId+createdAt]").between([world.id, from], [world.id, Infinity]).toArray();
        const mine = new Set((await db.posts.where("[authorId+createdAt]").between([world.userAccountId, 0], [world.userAccountId, Infinity]).toArray()).map(p => p.id));
        const followers = await db.follows.where("toId").equals(world.userAccountId).filter(f => f.createdAt >= from).count();
        const others = posts.filter(p => p.authorId !== world.userAccountId);
        return {
            recent,
            away: {
                posts: others.length,
                char: others.filter(p => p.authorId === world.charAccountId).length,
                replies: others.filter(p => p.replyToId && mine.has(p.replyToId)).length,
                followers,
            },
        };
    }, [world.id]);

    if (error) return <button type="button" className="tw-trend" onClick={retry}>世界动态读取失败，点这里重试</button>;
    if (!data) return null;
    const { away, recent } = data;
    const links = [
        { page: "notifications", label: "通知", Icon: Bell, n: unread?.notices },
        { page: "messages", label: "私信", Icon: Mail, n: unread?.dms },
        { page: "daily", label: "日报", Icon: Newspaper, n: 0 },
        { page: "submissions", label: "投稿箱", Icon: Inbox, n: unread?.pending },
    ] as const;
    return (
        <>
            <div className="tw-shortcuts">
                {links.map(({ page, label, Icon, n }) => (
                    <button type="button" key={page} onClick={() => push({ page })}>
                        <span><Icon size={20} />{n ? <i aria-label={`${n} 条`}>{n > 99 ? "99+" : n}</i> : null}</span>{label}
                    </button>
                ))}
            </div>
            {away && (
                <button type="button" className="tw-away" onClick={() => void db.agentState.where("worldId").equals(world.id).modify(s => { delete s.awayFrom; })}>
                    <span><b>你离开的这段时间</b><small>{away.posts} 条新推文 · Char 发了 {away.char} 条 · {away.replies} 条回复你 · {away.followers} 位新粉丝</small></span>
                    <X size={16} aria-label="收起" />
                </button>
            )}
            {recent.length > 0 && (
                <div className="tw-events">
                    {recent.map(({ event, phase, posts, people }) => (
                        <button type="button" key={event.id} onClick={() => push({ page: "search", q: `#${event.tag}` })}>
                            <small>{phase} · {people} 人 · {posts} 条</small>
                            <b>{event.title}</b>
                            <small>{event.summary}</small>
                        </button>
                    ))}
                </div>
            )}
        </>
    );
}
