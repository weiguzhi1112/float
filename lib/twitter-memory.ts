// 推特里和角色有关的内容记进时间线，和聊天一样攒够条数就总结进记忆库
import { kvGet, kvSet, registerDynamicPrefix } from "./kv-db";
import { incrementEventCounter } from "./memory-storage";

const PREFIX = "ai_phone_twitter_events_";
registerDynamicPrefix(PREFIX);

export type TwitterMemoryEvent = { id: string; timestamp: string; content: string };

export function loadTwitterMemoryEvents(characterId: string, options?: { afterTimestamp?: string }): TwitterMemoryEvent[] {
    try {
        const list = JSON.parse(kvGet(PREFIX + characterId) || "[]") as TwitterMemoryEvent[];
        return list.filter(e => !options?.afterTimestamp || e.timestamp > options.afterTimestamp);
    } catch { return []; }
}

export function recordTwitterMemory(characterId: string, id: string, content: string, at: number): void {
    if (typeof window === "undefined") return;
    const list = loadTwitterMemoryEvents(characterId).filter(e => e.id !== id);
    list.push({ id, timestamp: new Date(at).toISOString(), content: content.replace(/\s+/g, " ").slice(0, 300) });
    kvSet(PREFIX + characterId, JSON.stringify(list.slice(-200)));
    incrementEventCounter(characterId);
    // 动态引入：总结模块本身会读时间线，直接引用会循环依赖
    void Promise.all([import("./memory-summarizer"), import("./character-storage")])
        .then(([summarizer, characters]) => summarizer.maybeRunSummarization(characterId, characters.loadCharacters().find(c => c.id === characterId)?.name ?? "角色"))
        .catch(e => console.warn("[Twitter] memory summarize failed", e));
}
