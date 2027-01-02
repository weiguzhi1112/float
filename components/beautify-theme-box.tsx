"use client";

import { useEffect, useRef, useState } from "react";
import { hydrateKvDb } from "@/lib/kv-db";
import { SLOTS, loadThemeBox, saveThemeBox, openThemeZip, matchThemeZip, readThemeImage, type Slot, type ThemeBox, type ZipIcon } from "@/lib/theme-box";

// 选图列表里的缩略图：滚到才解压，图标上千张也不卡
function Thumb({ icon, onPick }: { icon: ZipIcon; onPick: () => void }) {
    const ref = useRef<HTMLButtonElement>(null);
    const [url, setUrl] = useState("");
    useEffect(() => {
        let made = "", gone = false;
        const watch = new IntersectionObserver(([e]) => {
            if (!e.isIntersecting) return;
            watch.disconnect();
            void icon.read().then(blob => { if (!gone) setUrl(made = URL.createObjectURL(new Blob([blob], { type: "image/png" }))); });
        });
        watch.observe(ref.current!);
        return () => { gone = true; watch.disconnect(); if (made) URL.revokeObjectURL(made); };
    }, [icon]);
    return <button ref={ref} type="button" className="tb-cell" onClick={onPick}><span>{url && <img src={url} alt="" />}</span><small>{icon.name}</small></button>;
}

const CSS = `
.bt .tb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px}
.bt .tb-cell{display:flex;flex-direction:column;gap:4px;padding:8px 4px;border-radius:12px;min-width:0;height:auto}
.bt .tb-cell span{width:44px;height:44px;display:grid;place-items:center;border-radius:10px;background:#8884}
.bt .tb-cell img{max-width:36px;max-height:36px}
.bt .tb-cell small{width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:11px}
`;

export function BeautifyThemeBox() {
    const [box, setBox] = useState<ThemeBox | null>(null);
    const [icons, setIcons] = useState<ZipIcon[]>([]);
    const [editing, setEditing] = useState<Slot | null>(null);
    const [query, setQuery] = useState("");
    const [tip, setTip] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => { void hydrateKvDb().then(() => setBox(loadThemeBox())); }, []);
    const keep = (next: ThemeBox | null) => { setBox(next); saveThemeBox(next); };

    async function importZip(file?: File) {
        if (!file) return;
        setBusy(true); setTip("正在读取…");
        try {
            const found = await openThemeZip(file);
            const images = await matchThemeZip(found);
            const count = Object.keys(images).length;
            if (!count) throw new Error("压缩包里没有找到微信资源名的图标");
            setIcons(found); setEditing(null);
            keep({ name: file.name.replace(/\.zip$/i, ""), enabled: true, images });
            setTip(`已替换 ${count} 个位置。点下面任意一格可以换别的图`);
        } catch (e) {
            setTip(e instanceof Error ? e.message : "读取压缩包失败");
        }
        setBusy(false);
    }

    async function setSlot(slot: Slot, blob: Blob, fileName: string) {
        try {
            const image = await readThemeImage(blob, fileName);
            keep({ name: box?.name || "自定义", enabled: true, images: { ...box?.images, [slot.id]: image } });
            setEditing(null); setTip(`已更换“${slot.label}”`);
        } catch (e) {
            setTip(e instanceof Error ? e.message : "读取图片失败");
        }
    }

    if (editing) {
        const list = icons.filter(i => i.name.toLowerCase().includes(query.trim().toLowerCase()));
        return (
            <div className="bt-body">
                <style>{CSS}</style>
                <b>更换“{editing.label}”</b>
                {tip && <div role="status">{tip}</div>}
                <div className="bt-row">
                    <label className="bt-file" style={{ flex: 1 }}>上传一张图<input type="file" accept="image/png,image/webp,image/jpeg" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void setSlot(editing, f, f.name); e.target.value = ""; }} /></label>
                    {box?.images[editing.id] && <button type="button" onClick={() => { const images = { ...box.images }; delete images[editing.id]; keep({ ...box, images }); setEditing(null); }}>用默认</button>}
                    <button type="button" onClick={() => setEditing(null)}>返回</button>
                </div>
                {icons.length ? <>
                    <input aria-label="搜索图标" placeholder="按文件名搜索" value={query} onChange={e => setQuery(e.target.value)} style={{ padding: 10, borderRadius: 12, background: "#8881", color: "inherit" }} />
                    <div className="tb-grid">{list.map(icon => <Thumb key={icon.name} icon={icon} onPick={() => void icon.read().then(blob => setSlot(editing, blob, icon.file))} />)}</div>
                </> : <p style={{ opacity: 0.6 }}>想从主题包里挑图，先返回重新导入一次 zip。</p>}
            </div>
        );
    }

    return (
        <div className="bt-body">
            <style>{CSS}</style>
            <b>内置预设：微信</b>
            <span style={{ opacity: 0.6 }}>导入后，聊天设置 → 聊天室美化 选了“微信”的聊天就会用这套图标。</span>
            <div className="bt-row">
                <label className="bt-file" style={{ flex: 1 }}>{busy ? "读取中…" : "导入主题盒子 (zip)"}<input type="file" accept=".zip,application/zip" hidden disabled={busy} onChange={e => { void importZip(e.target.files?.[0]); e.target.value = ""; }} /></label>
                {box && <button type="button" onClick={() => { keep(null); setIcons([]); setTip("已恢复微信默认图标"); }}>恢复默认</button>}
            </div>
            {tip && <div role="status">{tip}</div>}
            {box && <button type="button" aria-pressed={box.enabled} onClick={() => keep({ ...box, enabled: !box.enabled })}>{box.enabled ? `正在使用：${box.name}` : `已停用：${box.name}（点一下启用）`}</button>}
            <div className="tb-grid">
                {SLOTS.map(slot => <button type="button" key={slot.id} className="tb-cell" onClick={() => { setEditing(slot); setQuery(""); setTip(""); }}>
                    <span>{box?.images[slot.id] ? <img src={box.images[slot.id].src} alt="" /> : "默认"}</span><small>{slot.label}</small>
                </button>)}
            </div>
        </div>
    );
}
