"use client";
// MacroDroid 以外的三个通道：填密钥
import { VIA_LABEL, type MacroSetting, type Via } from "@/lib/macrodroid";

const FIELDS: { via: Exclude<Via, "macrodroid">; help: string; fields: [string, string, boolean?][] }[] = [
    { via: "join", help: "手机装 Tasker 和 Join。在 Join 网页版选中手机 → Join API 里拿密钥和设备 ID。Tasker 建事件配置：插件 → Join → 收到推送，文字过滤填动作标识。带内容时收到的是「标识=:=内容」。AutoJs6 脚本可以在 Tasker 里当插件调用。",
        fields: [["key", "API Key", true], ["device", "设备 ID"]] },
    { via: "automate", help: "手机装 Automate（需要 Google Play 服务）。到 llamalab.com/automate/cloud 用谷歌账号生成 secret。流程里用「Cloud message receive」接收，内容是 {\"action\":\"标识\",\"text\":\"内容\"}。",
        fields: [["secret", "Secret", true], ["to", "接收的谷歌邮箱"], ["device", "设备名（选填）"]] },
    { via: "hamibot", help: "手机装 Hamibot 并绑定账号。动作标识填「开发脚本 ID」，脚本里用 hamibot.env.text 取附带内容（需在脚本配置里声明 text）。调用次数有额度限制。",
        fields: [["token", "令牌（hmp 开头）", true], ["device", "设备 ID"], ["name", "设备名"]] },
];

export function PhoneChannelSettings({ setting, save }: { setting: MacroSetting; save: (patch: Partial<MacroSetting>) => void }) {
    return (
        <>
            {FIELDS.map(({ via, help, fields }) => (
                <details key={via} className="menu-group-desc">
                    <summary>{VIA_LABEL[via]}</summary>
                    <p>{help}</p>
                    {fields.map(([key, label, secret]) => (
                        <input key={key} className="ui-input" style={{ width: "100%", margin: "4px 0" }} type={secret ? "password" : "text"} aria-label={label} placeholder={label} autoComplete="off"
                            value={setting[via]?.[key] ?? ""} onChange={e => save({ [via]: { ...setting[via], [key]: e.target.value.trim() } })} />
                    ))}
                </details>
            ))}
        </>
    );
}
