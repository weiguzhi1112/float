"use client";
// 匿名提问箱、舆论风波、打赏
import { useState } from "react";
import { kvGet, kvSet } from "@/lib/kv-db";
import { loadProfileFeed, worldAccounts } from "@/lib/twitter-queries";
import { AS_USER, createPost } from "@/lib/twitter-service";
import { askTwitterModel } from "@/lib/twitter-agent-service";
import { creditWalletBalance } from "@/lib/wallet-storage";
import { PageHeader, useTw } from "./tw-ui";

const load = <T,>(key: string, fallback: T): T => { try { return JSON.parse(kvGet(key) || "") as T; } catch { return fallback; } };
const lines = (text: string) => text.split("\n").map(s => s.replace(/^[\s\-*\d.、]+/, "").trim()).filter(Boolean);

export function PlayPage() {
    const { viewer, world, back } = useTw();
    const qKey = `tw-box:${viewer.id}`, tipKey = `tw-tipped:${viewer.id}`;
    const [questions, setQuestions] = useState<string[]>(() => load(qKey, []));
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [storm, setStorm] = useState<{ postId: string; text: string; comments: string[] } | null>(null);
    const [log, setLog] = useState("");
    const [draftReply, setDraftReply] = useState<{ choice: string; text: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const run = async (job: () => Promise<void>) => {
        if (busy) return;
        setBusy(true); setLog("");
        try { await job(); } catch (e) { setLog(e instanceof Error ? e.message : "失败了，再试一次"); } finally { setBusy(false); }
    };
    const keep = (next: string[]) => { setQuestions(next); kvSet(qKey, JSON.stringify(next)); };
    const cast = async () => { const c = (await worldAccounts(world))?.char; return c ? `${c.name}：${c.bio}` : "（暂无角色）"; };
    const myPosts = async () => (await loadProfileFeed(viewer.id, viewer.id, "posts", 20)).items.filter(i => i.view.post.authorId === viewer.id);

    const ask = () => run(async () => {
        const out = await askTwitterModel(world, "你在给匿名提问箱出题。按角色各自的性格写提问，不署名、不透露身份。只输出 3 行，每行一个问题。", `角色：\n${await cast()}\n被提问的人：${viewer.name}，简介：${viewer.bio}`);
        keep([...new Set([...questions, ...lines(String(out)).slice(0, 3)])]);
    });
    const answer = (q: string) => run(async () => {
        await createPost(AS_USER, { accountId: viewer.id, text: `匿名提问：${q}\n\n答：${answers[q].trim()}` });
        keep(questions.filter(x => x !== q));
        setLog("回答已公开发布");
    });
    const brew = () => run(async () => {
        const post = (await myPosts())[0]?.view.post;
        if (!post) throw new Error("先发一条推文，才吵得起来");
        const out = await askTwitterModel(world, "这条推文突然被转疯了。写 4 条路人的质疑或阴阳怪气评论，不带脏话和人身威胁。每行一条。", post.text);
        setDraftReply(null);
        setStorm({ postId: post.id, text: post.text, comments: lines(String(out)).slice(0, 4) });
    });
    // 先出草稿给你看，确认了才公开
    const draft = (choice: string) => run(async () => {
        if (!storm) return;
        const text = choice === "装死" ? "" : String(await askTwitterModel(world, `替当事人写一条${choice}的公开回应，80 字以内，只输出正文。`, `原推：${storm.text}\n评论：${storm.comments.join("；")}`)).trim();
        setDraftReply({ choice, text });
    });
    const settle = () => run(async () => {
        if (!storm || !draftReply) return;
        const { choice } = draftReply, reply = draftReply.text.trim();
        if (reply) await createPost(AS_USER, { accountId: viewer.id, text: reply, replyToId: storm.postId });
        // 回应一发出就收掉这场风波，后面角色表态失败也不会重复发帖
        const { text, comments } = storm;
        setStorm(null); setDraftReply(null);
        const lost = Math.floor(Math.random() * (choice === "道歉" ? 30 : choice === "硬刚" ? 200 : 80));
        const result = `风波过去了，掉了 ${lost} 个路人粉（仅剧情数字）。`;
        setLog(result);
        const talk = await askTwitterModel(world, "写出角色看到这场风波后对当事人说的话，一行，格式“名字：话”。", `角色：\n${await cast()}\n原推：${text}\n评论：${comments.join("；")}\n当事人选择：${choice} ${reply}`);
        setLog(`${result}\n\n${String(talk).trim()}`);
    });
    const tips = () => run(async () => {
        const done = load<string[]>(tipKey, []);
        const fresh = (await myPosts()).filter(i => !done.includes(i.view.post.id));
        if (!fresh.length) { setLog("暂时没有新的打赏，发条新推再来"); return; }
        const total = fresh.reduce((sum) => sum + 1 + Math.floor(Math.random() * 20), 0);
        const char = (await worldAccounts(world))?.char;
        const secret = char && Math.random() < 0.3 ? char : null;
        const amount = total + (secret ? 52 : 0);
        const result = creditWalletBalance(amount, "推特打赏", `${fresh.length} 条推文`);
        if (!result.ok) throw new Error("钱包入账失败");
        kvSet(tipKey, JSON.stringify([...done, ...fresh.map(i => i.view.post.id)].slice(-500)));
        setLog(`到账 ${amount}${secret ? `。其中 52 来自一个小号……像是 ${secret.name}` : ""}`);
    });

    const box = { width: "100%", font: "inherit", color: "inherit", background: "transparent", border: "1px solid #8886", borderRadius: 8, padding: 10 } as const;
    return (
        <>
            <PageHeader title="玩法" sub={busy ? "处理中…" : "提问箱、风波、打赏"} onBack={back} />
            <div style={{ padding: 16, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10 }}>
                {log && <p role="status" style={{ whiteSpace: "pre-wrap" }}>{log}</p>}
                <h3>匿名提问箱</h3>
                <button type="button" disabled={busy} onClick={ask}>收一批提问</button>
                {questions.map(q => (
                    <div key={q} style={{ width: "100%" }}>
                        <div>{q}</div>
                        <textarea aria-label={`回答 ${q}`} value={answers[q] ?? ""} onChange={e => setAnswers({ ...answers, [q]: e.target.value })} style={box} />
                        <button type="button" disabled={busy || !answers[q]?.trim()} onClick={() => answer(q)}>公开回答</button>{" "}
                        <button type="button" onClick={() => keep(questions.filter(x => x !== q))}>忽略</button>
                    </div>
                ))}
                <h3>舆论风波</h3>
                <button type="button" disabled={busy} onClick={brew}>让最新一条推被转疯</button>
                {storm && <>
                    {storm.comments.map((c, i) => <div key={i}>· {c}</div>)}
                    <div style={{ display: "flex", gap: 20 }}>{["道歉", "硬刚", "装死"].map(c => <button type="button" key={c} disabled={busy} onClick={() => draft(c)}>{c}</button>)}</div>
                    {draftReply && <>
                        {draftReply.choice === "装死" ? <p>什么都不发，等风头过去。</p>
                            : <textarea aria-label="回应草稿" value={draftReply.text} onChange={e => setDraftReply({ ...draftReply, text: e.target.value })} style={{ ...box, minHeight: 80 }} />}
                        <button type="button" disabled={busy} onClick={settle}>{draftReply.choice === "装死" ? "就这么办" : "确认发出"}</button>
                    </>}
                </>}
                <h3>打赏收益</h3>
                <button type="button" disabled={busy} onClick={tips}>领取打赏（进钱包余额）</button>
            </div>
        </>
    );
}
