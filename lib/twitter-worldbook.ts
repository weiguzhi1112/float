// 推特绑定的世界书：常驻条目直接带上，其余按关键词在本次内容里命中
import { loadWorldBooks } from "@/lib/settings-storage";

export function twitterWorldBookText(bookIds: string[], scan: string): string {
    const haystack = scan.toLowerCase();
    const hit = (key: string, regex: boolean) => {
        if (regex) {
            try { return new RegExp(key, "i").test(scan); } catch { return false; }
        }
        return key.split(/[,，]/).some(k => k.trim() && haystack.includes(k.trim().toLowerCase()));
    };
    return loadWorldBooks()
        .filter(book => bookIds.includes(book.id))
        .flatMap(book => book.entries)
        .filter(e => !e.disable && e.content.trim() && (e.constant || (e.key && hit(e.key, e.use_regex))))
        .sort((a, b) => a.insertion_order - b.insertion_order)
        .map(e => e.content.trim())
        .join("\n\n")
        .slice(0, 6000);
}
