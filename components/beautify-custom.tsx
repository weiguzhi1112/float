"use client";

import { useEffect, useState } from "react";
import { hydrateKvDb } from "@/lib/kv-db";
import { loadCustomV, saveCustomV, recallNotice, type CustomV } from "@/lib/custom-v";

const input = { padding: 10, borderRadius: 12, background: "#8881", color: "inherit" } as const;

export function BeautifyCustom() {
    const [v, setV] = useState<CustomV>({});
    const [tip, setTip] = useState("");
    useEffect(() => { void hydrateKvDb().then(() => setV(loadCustomV())); }, []);
    const patch = (p: CustomV) => { const next = { ...v, ...p }; setV(next); saveCustomV(next); };

    function loadFont(file?: File) {
        if (!file) return;
        // 字体以 data URL 存本地，太大会拖慢聊天页
        if (file.size > 8 * 1024 * 1024) return setTip("字体文件请控制在 8MB 以内");
        const reader = new FileReader();
        reader.onload = () => { patch({ font: String(reader.result), fontName: file.name }); setTip("字体已应用到聊天室"); };
        reader.onerror = () => setTip("读取字体失败");
        reader.readAsDataURL(file);
    }

    return (
        <div className="bt-body">
            <b>防撤回</b>
            <button type="button" aria-pressed={!!v.antiRecall} onClick={() => patch({ antiRecall: !v.antiRecall })}>{v.antiRecall ? "所有聊天：已开启" : "所有聊天：已关闭"}</button>
            <b>撤回提示语</b>
            <input aria-label="撤回提示语" style={input} value={v.recallText || ""} placeholder="{name}撤回了一条消息" onChange={e => patch({ recallText: e.target.value })} />
            <span style={{ opacity: 0.6 }}>{"{name}"} 会换成名字。效果：{recallNotice(v, "小明")}</span>
            <b>“正在输入”文字</b>
            <input aria-label="正在输入文字" style={input} value={v.typingText || ""} placeholder="对方正在输入" onChange={e => patch({ typingText: e.target.value })} />
            <b>时间戳</b>
            <div className="bt-row">
                {([["default", "默认"], ["seconds", "精确到秒"], ["hidden", "隐藏"]] as const).map(([id, label]) => <button type="button" key={id} style={{ flex: 1 }} aria-pressed={(v.timeStyle || "default") === id} onClick={() => patch({ timeStyle: id })}>{label}</button>)}
            </div>
            <b>顶部未读数</b>
            <button type="button" aria-pressed={!!v.hideUnread} onClick={() => patch({ hideUnread: !v.hideUnread })}>{v.hideUnread ? "已隐藏" : "显示中"}</button>
            <b>“拍一拍”后缀</b>
            <input aria-label="拍一拍后缀" style={input} value={v.pokeSuffix || ""} placeholder="例如：的小脑袋" onChange={e => patch({ pokeSuffix: e.target.value })} />
            <span style={{ opacity: 0.6 }}>效果：小明 拍了拍 你{v.pokeSuffix?.trim()}</span>
            <b>头像样式</b>
            <div className="bt-row">
                {([["default", "默认"], ["circle", "圆形"], ["square", "方形"], ["hidden", "隐藏"]] as const).map(([id, label]) => <button type="button" key={id} style={{ flex: 1 }} aria-pressed={(v.avatar || "default") === id} onClick={() => patch({ avatar: id })}>{label}</button>)}
            </div>
            <b>输入框提示文字</b>
            <input aria-label="输入框提示文字" style={input} value={v.inputHint || ""} placeholder="留空则用美化自带的" onChange={e => patch({ inputHint: e.target.value })} />
            <b>聊天字体</b>
            <div className="bt-row">
                <label className="bt-file" style={{ flex: 1 }}>导入字体 (ttf / otf / woff)<input type="file" accept=".ttf,.otf,.woff,.woff2" hidden onChange={e => { loadFont(e.target.files?.[0]); e.target.value = ""; }} /></label>
                {v.font && <button type="button" onClick={() => { patch({ font: undefined, fontName: undefined }); setTip("已恢复默认字体"); }}>恢复默认</button>}
            </div>
            {v.fontName && <span>当前字体：{v.fontName}</span>}
            {tip && <div role="status">{tip}</div>}
        </div>
    );
}
