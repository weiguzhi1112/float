"use client";

// 回忆录：把历史消息按停顿一条条弹出来，配合系统录屏保存
import { useEffect, useRef, useState } from "react";
import { playSound } from "@/lib/sound-effects";
import { downloadFile } from "@/lib/download-utils";

export type MemoirState = { from: number; shown: number; typing: boolean };
/** 把回放起点往前挪到这轮对话的开头：谁先开口就从谁起。隔超过 30 分钟算另一轮；系统提示不算谁说的话。 */
export function memoirStart(index: number, roleOf: (i: number) => string, timeOf: (i: number) => number): number {
    // 往前找同一轮里的上一句话，没有返回 -1
    const prev = (i: number) => {
        let p = i - 1;
        while (p >= 0 && roleOf(p) === "system") p--;
        return p >= 0 && timeOf(i) - timeOf(p) <= 30 * 60_000 ? p : -1;
    };
    // 退到同一个人这串连发的第一条
    const runStart = (i: number) => {
        for (let p = prev(i); p >= 0 && roleOf(p) === roleOf(i); p = prev(i)) i = p;
        return i;
    };
    const start = runStart(index);
    if (roleOf(start) !== "assistant") return start;
    const asked = prev(start); // 角色这串是在回我的话：连我那串一起带上
    return asked >= 0 && roleOf(asked) === "user" ? runStart(asked) : start;
}

type Props = { isMine: (i: number) => boolean; playEffect: (i: number) => number; typedOf: (i: number) => string; readInput: () => string; writeInput: (text: string) => void; startOf: (i: number) => number; total: number; isIncoming: (i: number) => boolean; lengthOf: (i: number) => number; onState: (s: MemoirState | null) => void; onClose: () => void };

export function MemoirReplay({ isMine, playEffect, typedOf, readInput, writeInput, startOf, total, isIncoming, lengthOf, onState, onClose }: Props) {
    const [count, setCount] = useState(Math.min(20, total));
    const [pause, setPause] = useState(1.5);
    const [byLength, setByLength] = useState(true);
    const [typeOn, setTypeOn] = useState(true);
    const [charMs, setCharMs] = useState(140);
    const canCapture = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getDisplayMedia) && typeof MediaRecorder !== "undefined";
    const [capture, setCapture] = useState(canCapture);
    const [phase, setPhase] = useState<"setup" | "countdown" | "play" | "paused" | "done">("setup");
    const [left, setLeft] = useState(3);
    const [shown, setShown] = useState(0);
    const recorder = useRef<MediaRecorder | null>(null);
    const from = startOf(total - count);
    const playing = total - from; // 实际回放条数，可能比滑块选的多几条
    const [sound, setSound] = useState(true);
    const [holding, setHolding] = useState(0); // 正在放特效，放完才出下一条
    const draft = useRef<string | null>(null); // 回放前输入框里没发的话，结束后还回去
    const restoreDraft = () => { if (draft.current !== null) writeInput(draft.current); draft.current = null; };
    const stopRecording = () => { if (recorder.current?.state === "recording") recorder.current.stop(); recorder.current = null; };

    useEffect(() => () => { stopRecording(); restoreDraft(); onState(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (phase !== "countdown") return;
        const timer = setTimeout(() => left > 1 ? setLeft(left - 1) : setPhase("play"), 1000);
        return () => clearTimeout(timer);
    }, [phase, left]);

    useEffect(() => {
        if (phase !== "play") return;
        if (holding) {
            const timer = setTimeout(() => setHolding(0), holding);
            return () => clearTimeout(timer);
        }
        if (shown >= playing) {
            const timer = setTimeout(() => { stopRecording(); restoreDraft(); setPhase("done"); }, 2000);
            return () => clearTimeout(timer);
        }
        const next = from + shown;
        const wait = pause * 1000 + (byLength ? Math.min(3000, lengthOf(next) * 60) : 0);
        onState({ from, shown, typing: isIncoming(next) });
        // 我发的文字消息：先在输入框里逐字打出来，再“发送”
        const chars = Array.from(typeOn ? typedOf(next) : "");
        const typingMs = Math.min(8000, chars.length * charMs);
        const began = Date.now();
        let typed = 0;
        const typer = chars.length ? setInterval(() => {
            const length = Math.ceil(chars.length * Math.min(1, (Date.now() - began) / typingMs));
            if (length === typed) return;
            typed = length;
            if (sound) playSound("typing");
            writeInput(chars.slice(0, length).join(""));
        }, 70) : undefined;
        if (chars.length) writeInput("");
        const total_ = chars.length ? pause * 1000 + typingMs : wait;
        const timer = setTimeout(() => { if (chars.length) writeInput(""); onState({ from, shown: shown + 1, typing: false }); setShown(shown + 1); setHolding(playEffect(next));
            if (sound && (isIncoming(next) || isMine(next))) playSound(isIncoming(next) ? "receive" : "send");
        }, total_);
        return () => { clearTimeout(timer); clearInterval(typer); };
    }, [phase, shown, holding]); // eslint-disable-line react-hooks/exhaustive-deps

    const start = async () => {
        if (capture && canCapture) {
            try {
                const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
                const chunks: Blob[] = [];
                const rec = new MediaRecorder(stream);
                rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
                rec.onstop = () => {
                    stream.getTracks().forEach(t => t.stop());
                    const type = rec.mimeType || "video/webm";
                    if (chunks.length) void downloadFile(new Blob(chunks, { type }), `回忆录-${Date.now()}.${type.includes("mp4") ? "mp4" : "webm"}`);
                };
                rec.start();
                recorder.current = rec;
            } catch { return; } // 没同意录屏就留在设置页
        }
        draft.current ??= readInput();
        writeInput("");
        onState({ from, shown: 0, typing: false });
        playEffect(-1); setHolding(0);
        setShown(0); setLeft(3); setPhase("countdown");
    };
    const exit = () => { playEffect(-1); stopRecording(); restoreDraft(); onState(null); onClose(); };

    const card = "w-[84%] max-w-[320px] rounded-2xl bg-neutral-900/95 p-4 text-white text-sm flex flex-col gap-3";
    const main = "rounded-full bg-white text-black py-2 font-bold";

    if (phase === "play") return <button type="button" aria-label="暂停回放" className="absolute inset-0 z-[60]" onClick={() => setPhase("paused")} />;
    if (phase === "countdown") return <div className="absolute inset-0 z-[60] grid place-items-center text-6xl font-bold text-white bg-black/30">{left}</div>;
    return (
        <div className="absolute inset-0 z-[60] grid place-items-center bg-black/40">
            {phase === "setup" ? (
                <div className={card}>
                    <b className="text-base">回忆录</b>
                    <label>回放最近 {playing} 条（从这轮开头起）<input type="range" className="w-full" min={1} max={total} value={count} onChange={e => setCount(Number(e.target.value))} /></label>
                    <label className="flex gap-2 items-center">直接填条数<input type="number" inputMode="numeric" min={1} max={total} className="w-24 rounded bg-white/10 px-2 py-1" onChange={e => { const n = Math.floor(Number(e.target.value)); if (n >= 1) setCount(Math.min(n, total)); }} />/ 共 {total} 条</label>
                    <label>每条停顿 {pause.toFixed(1)} 秒<input type="range" className="w-full" min={0.3} max={8} step={0.1} value={pause} onChange={e => setPause(Number(e.target.value))} /></label>
                    <label className="flex gap-2"><input type="checkbox" checked={byLength} onChange={e => setByLength(e.target.checked)} />长消息多停一会儿</label>
                    <label className="flex gap-2"><input type="checkbox" checked={typeOn} onChange={e => setTypeOn(e.target.checked)} />我的消息在输入框里打出来</label>
                    <label className="flex gap-2"><input type="checkbox" checked={sound} onChange={e => setSound(e.target.checked)} />播放提示音</label>
                    {typeOn && <label>打字速度：每字 {charMs} 毫秒<input type="range" className="w-full" min={50} max={300} step={10} value={charMs} onChange={e => setCharMs(Number(e.target.value))} /></label>}
                    {canCapture
                        ? <label className="flex gap-2"><input type="checkbox" checked={capture} onChange={e => setCapture(e.target.checked)} />请求录屏并保存视频</label>
                        : <p className="opacity-70">这台设备不支持网页内录屏。请先从下拉菜单打开系统录屏，再点开始。</p>}
                    <p className="opacity-70">开始后点屏幕可暂停。</p>
                    <button type="button" className={main} onClick={() => void start()}>开始（3 秒倒数）</button>
                    <button type="button" onClick={exit}>取消</button>
                </div>
            ) : (
                <div className={card}>
                    {phase === "paused" && <button type="button" className={main} onClick={() => setPhase("play")}>继续</button>}
                    <button type="button" className={phase === "done" ? main : ""} onClick={() => { playEffect(-1); stopRecording(); onState(null); setPhase("setup"); }}>重新设置</button>
                    <button type="button" onClick={exit}>退出回忆录</button>
                </div>
            )}
        </div>
    );
}
