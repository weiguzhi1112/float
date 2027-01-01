"use client";
// 定时发布（推特打开时到点发出）和那年今日
import { useEffect, useState } from "react";
import { kvGet, kvSet } from "@/lib/kv-db";
import { loadProfileFeed } from "@/lib/twitter-queries";
import { AS_USER, createPost, newTwitterId } from "@/lib/twitter-service";
import { useTw } from "./tw-ui";
import { Feed } from "./tw-post";
import { PageHeader, Empty } from "./tw-ui";

type Job = { id: string; accountId: string; text: string; at: number; error?: string };
const KEY = "tw-scheduled-posts";
const read = (): Job[] => { try { return JSON.parse(kvGet(KEY) || "[]"); } catch { return []; } };
const write = (jobs: Job[]) => kvSet(KEY, JSON.stringify(jobs));

let sending = false;
async function flush() {
    if (sending) return;
    sending = true;
    try {
        for (const job of read().filter(j => j.at <= Date.now() && !j.error)) {
            try {
                // 帖子 id 沿用任务 id，重复执行也只会发一次
                await createPost(AS_USER, { id: job.id, accountId: job.accountId, text: job.text });
                write(read().filter(j => j.id !== job.id));
            } catch (e) {
                write(read().map(j => j.id === job.id ? { ...j, error: e instanceof Error ? e.message : "发送失败" } : j));
            }
        }
    } finally { sending = false; }
}
export function useScheduledPosts() {
    useEffect(() => {
        void flush();
        const timer = setInterval(() => void flush(), 20_000);
        return () => clearInterval(timer);
    }, []);
}

export function ExtrasPage() {
    const { viewer, back } = useTw();
    const [jobs, setJobs] = useState(read);
    const [text, setText] = useState("");
    const [when, setWhen] = useState("");
    useEffect(() => { const t = setInterval(() => setJobs(read()), 5000); return () => clearInterval(t); }, []);
    const save = (next: Job[]) => { write(next); setJobs(next); };
    const at = new Date(when).getTime();
    const box = { width: "100%", font: "inherit", color: "inherit", background: "transparent", border: "1px solid #8886", borderRadius: 8, padding: 10, marginBottom: 8 } as const;
    return (
        <>
            <PageHeader title="定时与回忆" sub="推特开着时到点发出；错过的下次打开时补发" onBack={back} />
            <div style={{ padding: 16 }}>
                <textarea aria-label="推文内容" placeholder="想晚点发什么？" value={text} onChange={e => setText(e.target.value)} style={{ ...box, minHeight: 80 }} />
                <input aria-label="发送时间" type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} style={box} />
                <button type="button" disabled={!text.trim() || !(at > Date.now())} onClick={() => { save([...read(), { id: newTwitterId("post"), accountId: viewer.id, text: text.trim(), at }]); setText(""); setWhen(""); }}>定时发送</button>
                {jobs.filter(j => j.accountId === viewer.id).map(j => (
                    <div key={j.id} style={{ borderTop: "1px solid #8884", padding: "10px 0" }}>
                        <small>{new Date(j.at).toLocaleString("zh-CN")}{j.error && ` · ${j.error}`}</small>
                        <div style={{ whiteSpace: "pre-wrap" }}>{j.text}</div>
                        <button type="button" onClick={() => { setText(j.text); setWhen(new Date(j.at - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)); save(read().filter(x => x.id !== j.id)); }}>撤回修改</button>
                    </div>
                ))}
                <h3>那年今日</h3>
            </div>
            <Feed deps={[viewer.id]} empty={<Empty title="今天还没有往事" text="往年今天发过的推会出现在这里。" />}
                load={async () => {
                    const today = new Date();
                    const { items } = await loadProfileFeed(viewer.id, viewer.id, "posts", 2000);
                    return { more: false, items: items.filter(i => {
                        const d = new Date(i.view.post.createdAt);
                        return d.getFullYear() < today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
                    }) };
                }} />
        </>
    );
}
