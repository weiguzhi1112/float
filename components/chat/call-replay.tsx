"use client";

import { useEffect, useRef, useState } from "react";
import { loadChatMessages } from "@/lib/chat-storage";
import { loadMediaBlob } from "@/lib/media-cache-storage";
import { playAudioBlobViaMediaElement } from "@/lib/tts-service";
import { downloadFile } from "@/lib/download-utils";
import { stripSpeechTags } from "@/lib/speech-tags";

// 没有声音的句子按字数留白：约每秒 4.5 个字，最短 1 秒、最长 15 秒
const silentMs = (text: string) => Math.min(15000, Math.max(1000, Array.from(text.replace(/[\s\p{P}]/gu, "")).length * 220));

/** 把各段录音按顺序拼成一个 WAV（单声道 24kHz），段间留 0.4 秒 */
async function mergeToWav(blobs: Blob[]): Promise<Blob | null> {
    const rate = 24000;
    const context = new OfflineAudioContext(1, 1, rate); // 解码时自动重采样到同一采样率
    const parts: Float32Array[] = [];
    for (const blob of blobs) {
        try {
            const audio = await context.decodeAudioData(await blob.arrayBuffer());
            const mono = new Float32Array(audio.length);
            for (let c = 0; c < audio.numberOfChannels; c++) audio.getChannelData(c).forEach((v, i) => { mono[i] += v / audio.numberOfChannels; });
            parts.push(mono, new Float32Array(rate * 0.4));
        } catch {} // 解不开的片段跳过
    }
    const length = parts.reduce((n, p) => n + p.length, 0);
    if (!length) return null;
    const view = new DataView(new ArrayBuffer(44 + length * 2));
    const tag = (at: number, text: string) => [...text].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
    tag(0, "RIFF"); view.setUint32(4, 36 + length * 2, true); tag(8, "WAVEfmt ");
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    tag(36, "data"); view.setUint32(40, length * 2, true);
    let at = 44;
    for (const part of parts) for (const v of part) { view.setInt16(at, Math.max(-1, Math.min(1, v)) * 0x7fff, true); at += 2; }
    return new Blob([view], { type: "audio/wav" });
}

/** 展开通话记录后出现的回听列表：点某一句，从那句起连着往下播。有录音的播录音，没有的按字数静音停顿 */
export function CallReplay({ sessionId, messageIds, otherName }: { sessionId: string; messageIds: string[]; otherName: string }) {
    // 展开时直接读库里的消息，拿到通话中后补上的录音引用
    const [clips] = useState(() => {
        const wanted = new Set(messageIds);
        return loadChatMessages(sessionId)
            .filter(m => wanted.has(m.id))
            .map(m => ({
                id: m.id,
                refs: m.callAudio || [],
                who: m.role === "user" ? "我" : m.senderName || otherName,
                text: m.content.replace(/[\[【]旁白[:：][^\]】]*[\]】]/g, "").trim(),
            }))
            .filter(clip => clip.text || clip.refs.length);
    });
    const [playing, setPlaying] = useState(-1);
    const [notice, setNotice] = useState("");
    const run = useRef(0);
    const abort = useRef<(() => void) | null>(null);

    const stop = () => {
        run.current += 1;
        abort.current?.();
        abort.current = null;
        setPlaying(-1);
    };
    // 收起记录或离开聊天室时停止播放
    useEffect(() => () => { run.current += 1; abort.current?.(); }, []);

    const download = async () => {
        setNotice("正在合成音频…");
        try {
            const blobs: Blob[] = [];
            let missing = 0;
            for (const ref of clips.flatMap(c => c.refs)) {
                const media = await loadMediaBlob(ref);
                if (media) blobs.push(media.blob); else missing++;
            }
            const wav = await mergeToWav(blobs);
            if (!wav) { setNotice("这通电话没有可下载的声音"); return; }
            await downloadFile(wav, `通话-${otherName.replace(/[\\/:*?"<>|\s]+/g, "")}-${Date.now()}.wav`);
            setNotice(missing ? `已开始下载，${missing} 段声音已被清理` : "已开始下载");
        } catch (error) {
            console.warn("[call-replay] 下载失败", error);
            setNotice("下载失败，请重试");
        }
    };

    const playFrom = async (start: number) => {
        stop();
        setNotice("");
        const mine = run.current;
        for (let i = start; i < clips.length; i++) {
            setPlaying(i);
            let played = false;
            for (const ref of clips[i].refs) {
                try {
                    const media = await loadMediaBlob(ref);
                    if (run.current !== mine) return;
                    if (!media) { setNotice("有一段声音已被清理"); continue; }
                    const player = playAudioBlobViaMediaElement(media.blob);
                    abort.current = player.abort;
                    await player.promise;
                    played = true;
                } catch {
                    if (run.current === mine) setNotice("有一段声音播放失败");
                }
                if (run.current !== mine) return;
            }
            if (!played) {
                await new Promise<void>(done => {
                    const timer = window.setTimeout(done, silentMs(clips[i].text));
                    abort.current = () => { window.clearTimeout(timer); done(); };
                });
                if (run.current !== mine) return;
            }
        }
        setPlaying(-1);
    };

    if (!clips.length) return <div className="chat-sys-msg mx-auto">这通电话没有可回听的内容</div>;

    return (
        <div className="call-replay">
            <button type="button" className="call-replay-main" onClick={() => playing < 0 ? void playFrom(0) : stop()}>
                {playing < 0 ? `▶ 回听整通（${clips.length} 段）` : `■ 停止（${playing + 1}/${clips.length}）`}
            </button>
            {clips.some(c => c.refs.length) && (
                <button type="button" className="call-replay-main" onClick={() => void download()}>下载通话音频</button>
            )}
            {clips.map((clip, i) => (
                <button type="button" key={clip.id} className="call-replay-row" data-playing={playing === i || undefined} onClick={() => void playFrom(i)}>
                    <b>{clip.who}</b><span>{stripSpeechTags(clip.text)}</span>
                </button>
            ))}
            {notice && <small>{notice}</small>}
        </div>
    );
}
