// lib/char-plugins.ts
// 角色写插件：开启后角色可在回复里附带 <char_plugin> 代码块，宿主存为草稿。
// 草稿不会自动执行（插件无沙盒，能读 API 配置和全部聊天），必须由用户在管理页点安装。
import { kvGet, kvSet, registerKvMigration } from "./kv-db";
import { loadChatSessions, loadChatContacts } from "./chat-storage";
import { loadCharacters } from "./character-storage";
import { loadMcpServers } from "./tool-storage";

const ON_KEY = "char_plugin_on_v1";
const DRAFTS_KEY = "char_plugin_drafts_v1";
registerKvMigration(ON_KEY);
registerKvMigration(DRAFTS_KEY);

export const CHAR_PLUGIN_DRAFTS_EVENT = "char-plugin-drafts-changed";
const MAX_DRAFTS = 20;
const MAX_CODE = 60_000;

export type CharPluginDraft = { key: string; name: string; author: string; reason: string; code: string };

export function isCharPluginOn(): boolean {
    return kvGet(ON_KEY) === "1";
}

export function setCharPluginOn(on: boolean): void {
    kvSet(ON_KEY, on ? "1" : "0");
}

export function loadCharPluginDrafts(): CharPluginDraft[] {
    try {
        const list = JSON.parse(kvGet(DRAFTS_KEY) || "[]");
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

function saveDrafts(list: CharPluginDraft[]): void {
    kvSet(DRAFTS_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent(CHAR_PLUGIN_DRAFTS_EVENT));
}

export function removeCharPluginDraft(key: string): void {
    saveDrafts(loadCharPluginDrafts().filter(d => d.key !== key));
}

export function buildCharPluginPrompt(): string {
    if (typeof window === "undefined" || !isCharPluginOn()) return "";
    const mcp = loadMcpServers()
        .filter(s => s.enabled && s.discoveredTools?.length)
        .map(s => s.discoveredTools!.map(t =>
            `- server "${s.name}" tool "${t.name}": ${t.description || ""} 参数: ${JSON.stringify(t.inputSchema || {})}`).join("\n"))
        .join("\n");
    return `【写插件】当你确实需要一个现在没有的功能，或用户要求时，可以自己写一个聊天插件。把完整代码放在回复末尾：
<char_plugin name="插件名" reason="一句话说明用途">
export default {
  manifest: { id: "my-plugin", name: "插件名", apiVersion: 1, version: "1.0.0" },
  setup(ctx) { /* ... */ },
};
</char_plugin>
可用接口：ctx.hooks.transform("llm.response"|"prompt.system"|"user.beforeSend", fn)；ctx.hooks.on("message.persisted", fn)；ctx.ui.toast(text)；ctx.ui.slot("chat.header"|"message.footer", (el, props) => {})；ctx.ui.injectCSS(css)；ctx.prompts.set(text)；ctx.system.storage.get/set；ctx.system.timers.setTimeout/setInterval；await ctx.mcp.call(server, tool, args)。
控制实体设备的插件必须带一个常驻的停止按钮，并限制单次时长。
代码只是草稿，用户查看并安装后才会运行，不要声称它已经生效。${mcp ? `\n已连接的 MCP 工具：\n${mcp}` : ""}`;
}

function authorOf(sessionId?: string): string {
    const session = loadChatSessions().find(s => s.id === sessionId);
    if (!session || session.isGroup) return "角色";
    const contact = loadChatContacts().find(c => c.id === session.contactId);
    return loadCharacters().find(c => c.id === contact?.characterId)?.name || "角色";
}

function toast(text: string): void {
    // 与 chat-plugin-runtime 的 CHAT_PLUGIN_TOAST_EVENT 一致
    window.dispatchEvent(new CustomEvent("chat-plugin-toast", { detail: { text } }));
}

/** 从模型回复里取出插件草稿，返回去掉代码块后的正文 */
export function extractCharPluginDrafts(text: string, sessionId?: string): string {
    if (typeof window === "undefined" || !isCharPluginOn() || !text.includes("<char_plugin")) return text;
    const found: CharPluginDraft[] = [];
    let rest = text.replace(/<char_plugin\b([^>\n]*)>([\s\S]*?)<\/char_plugin>/g, (_, attrs: string, body: string) => {
        const code = body.trim().replace(/^```\w*\n?/, "").replace(/\n?```$/, "").trim();
        if (!code || code.length > MAX_CODE) return "";
        const attr = (n: string) => attrs.match(new RegExp(`${n}="([^"]*)"`))?.[1] || "";
        found.push({
            key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: attr("name") || "未命名插件",
            reason: attr("reason"),
            author: authorOf(sessionId),
            code,
        });
        return "";
    });
    const cut = rest.indexOf("<char_plugin");
    if (cut >= 0) {
        rest = rest.slice(0, cut);
        toast("插件代码被截断了，请调大回复长度后让角色重写");
    }
    if (found.length) {
        const codes = new Set(found.map(d => d.code));
        saveDrafts([...found, ...loadCharPluginDrafts().filter(d => !codes.has(d.code))].slice(0, MAX_DRAFTS));
        toast("收到插件草稿，请到聊天插件管理页查看");
    }
    return rest.trim();
}
