"use client";

// 缩小后的通话小窗：可拖动，旁边气泡显示角色最新消息
import { useEffect, useRef, useState } from "react";
import { stripSpeechTags } from "@/lib/speech-tags";
import { getDevice } from "@/lib/device";
import { restorePetOnDesktop } from "@/lib/pet-desktop";

type Props = { image: string; name: string; label: string; message?: { id: string; text: string }; onRestore?: () => void };

export function CallMiniWindow({ image, name, label, message, onRestore }: Props) {
    const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
    const [visible, setVisible] = useState(true);
    const [rightHalf, setRightHalf] = useState(false);
    const drag = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null);
    const dragged = useRef(false);
    // APK 里借用桌宠的系统悬浮窗：浮在所有应用上层，长按回到应用
    const [hasOverlay, setHasOverlay] = useState(false);
    const [floating, setFloating] = useState(false);
    const hadPet = useRef(false);
    useEffect(() => { setHasOverlay(Boolean(getDevice()?.petStatus)); }, []);
    const line = message ? stripSpeechTags(message.text).slice(0, 60) : "通话中";
    useEffect(() => {
        if (!floating) return;
        void showOverlay().catch(() => setFloating(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [floating, message?.id]);
    useEffect(() => {
        if (!floating) return;
        return () => {
            const done = hadPet.current ? restorePetOnDesktop() : getDevice()?.stopPet();
            // 放不回桌宠时至少把通话头像收掉
            void done?.catch(() => getDevice()?.stopPet());
        };
    }, [floating]);

    async function showOverlay() {
        let avatar = "";
        if (image) {
            const face = new Image();
            face.crossOrigin = "anonymous";
            await new Promise<void>(done => { face.onload = face.onerror = () => done(); face.src = image; });
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 144;
            const side = Math.min(face.naturalWidth, face.naturalHeight);
            if (side) {
                canvas.getContext("2d")?.drawImage(face, (face.naturalWidth - side) / 2, (face.naturalHeight - side) / 2, side, side, 0, 0, 144, 144);
                avatar = canvas.toDataURL("image/png").split(",")[1] ?? "";
            }
        }
        await getDevice()!.startPet({ name: `${name} 通话中`, avatar, lines: [line] });
    }
    async function toggleOverlay() {
        if (floating) { setFloating(false); return; }
        const device = getDevice();
        try {
            const status = await device?.petStatus?.();
            if (!status?.permitted) {
                window.alert("请先允许“显示在其他应用上层”，回来后再点一次");
                await device?.openOverlaySettings();
                return;
            }
            // 记住原来桌面上有没有桌宠
            hadPet.current = status.running;
            setFloating(true);
        } catch { window.alert("悬浮窗打不开"); }
    }
    // 系统画中画：把头像和最新一句话画到画布上，当作视频悬浮
    const latest = useRef("");
    latest.current = message ? stripSpeechTags(message.text) : "";
    const stopPip = useRef<(() => void) | null>(null);
    const [canPip, setCanPip] = useState(false);
    useEffect(() => {
        setCanPip(Boolean(document.pictureInPictureEnabled && "captureStream" in HTMLCanvasElement.prototype));
        return () => stopPip.current?.();
    }, []);

    async function openPip() {
        stopPip.current?.();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 360;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const face = new Image();
        face.crossOrigin = "anonymous";
        if (image) await new Promise<void>(done => { face.onload = face.onerror = () => done(); face.src = image; });
        const draw = () => {
            ctx.fillStyle = "#111"; ctx.fillRect(0, 0, 360, 360);
            if (face.naturalWidth) {
                const side = Math.min(face.naturalWidth, face.naturalHeight);
                ctx.drawImage(face, (face.naturalWidth - side) / 2, (face.naturalHeight - side) / 2, side, side, 0, 0, 360, 360);
            }
            ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(0, 260, 360, 100);
            ctx.fillStyle = "#fff"; ctx.textAlign = "center";
            ctx.font = "600 28px sans-serif"; ctx.fillText(name, 180, 300, 340);
            ctx.font = "20px sans-serif"; ctx.fillText(latest.current.slice(0, 16) || "通话中", 180, 338, 340);
        };
        draw();
        const video = document.createElement("video");
        video.muted = true; video.playsInline = true;
        const timer = setInterval(draw, 500);
        const stop = () => {
            clearInterval(timer);
            if (document.pictureInPictureElement === video) void document.exitPictureInPicture().catch(() => {});
            video.srcObject = null;
        };
        stopPip.current = stop;
        try {
            video.srcObject = canvas.captureStream(2);
            await video.play();
            await video.requestPictureInPicture();
            video.addEventListener("leavepictureinpicture", stop, { once: true });
        } catch {
            stop();
            window.alert("当前环境打不开画中画");
        }
    }

    useEffect(() => {
        setVisible(true);
        const timer = setTimeout(() => setVisible(false), 12_000);
        return () => clearTimeout(timer);
    }, [message?.id]);

    return (
        <div className="absolute z-[90]" style={pos ? { left: pos.x, top: pos.y } : { left: 12, top: "40%" }}>
            <button
                type="button"
                className="call-mini-window"
                style={{ position: "relative", left: 0, top: 0, transform: "none", touchAction: "none", backgroundImage: `url(${image})` }}
                aria-label={label}
                title="拖动可移动，点击返回通话"
                onPointerDown={(e) => {
                    const box = e.currentTarget.parentElement as HTMLElement;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragged.current = false;
                    drag.current = { px: e.clientX, py: e.clientY, x: box.offsetLeft, y: box.offsetTop, moved: false };
                }}
                onPointerMove={(e) => {
                    const d = drag.current;
                    if (!d) return;
                    const dx = e.clientX - d.px, dy = e.clientY - d.py;
                    if (!d.moved && Math.hypot(dx, dy) < 6) return;
                    d.moved = dragged.current = true;
                    const box = e.currentTarget.parentElement as HTMLElement;
                    const area = box.offsetParent as HTMLElement | null;
                    const maxX = (area?.clientWidth ?? window.innerWidth) - e.currentTarget.offsetWidth;
                    const maxY = (area?.clientHeight ?? window.innerHeight) - e.currentTarget.offsetHeight;
                    const x = Math.max(0, Math.min(maxX, d.x + dx));
                    setPos({ x, y: Math.max(0, Math.min(maxY, d.y + dy)) });
                    setRightHalf(x > maxX / 2);
                }}
                onPointerUp={() => { drag.current = null; }}
                onPointerCancel={() => { drag.current = null; }}
                onClick={() => { if (!dragged.current) onRestore?.(); }}
            >
                <span className="call-mini-window-overlay" />
                <span className="call-mini-window-name">{name}</span>
            </button>
            {hasOverlay && (
                <button type="button" onClick={() => void toggleOverlay()} className="mt-1 block w-full rounded-full bg-black/70 py-1 text-xs text-white">{floating ? "收起悬浮" : "悬浮到桌面"}</button>
            )}
            {canPip && !hasOverlay && (
                <button type="button" onClick={() => void openPip()} className="mt-1 block w-full rounded-full bg-black/70 py-1 text-xs text-white">画中画</button>
            )}
            {visible && message && (
                <button
                    type="button"
                    onClick={() => setVisible(false)}
                    className={`absolute top-0 w-48 rounded-2xl bg-black/80 px-3 py-2 text-left text-sm text-white shadow-lg line-clamp-4 ${rightHalf ? "right-full mr-2" : "left-full ml-2"}`}
                >
                    {stripSpeechTags(message.text)}
                </button>
            )}
        </div>
    );
}
