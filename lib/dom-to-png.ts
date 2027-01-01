// 把页面上的一块 DOM 按当前实际样式导出成 PNG（含气泡尾巴等伪元素），不依赖第三方库
// 做法：逐元素内联计算样式 → SVG foreignObject → canvas

const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** 代理把图片包成 {_binary, data: base64} 返回，要拆开；类型不准的按文件头纠正，否则 GIF 会变成坏图 */
async function readBlob(res: Response): Promise<Blob | null> {
    let blob = await res.blob();
    if (blob.type.includes("json")) {
        const wrapped = await blob.text().then(JSON.parse).catch(() => null);
        if (wrapped?._binary) blob = new Blob([Uint8Array.from(atob(wrapped.data), c => c.charCodeAt(0))], { type: wrapped.contentType });
    }
    if (blob.type.includes("json") || blob.type.startsWith("text/html")) return null;
    const head = await blob.slice(0, 12).text();
    const type = head.startsWith("GIF8") ? "image/gif" : head.slice(1, 4) === "PNG" ? "image/png"
        : head.includes("WEBP") ? "image/webp" : "";
    return type && blob.type !== type ? new Blob([blob], { type }) : blob;
}

function toDataUrl(url: string, cache: Map<string, Promise<string>>): Promise<string> {
    if (url.startsWith("data:")) return Promise.resolve(url);
    let hit = cache.get(url);
    if (!hit) {
        hit = (async () => {
            let res = await fetch(url).catch(() => null);
            // 跨域图片走站内代理，和保存图片功能一致
            if (!res?.ok && /^https?:\/\//.test(url)) {
                res = await fetch("/api/tool-proxy", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ url, method: "GET" }),
                }).catch(() => null);
            }
            if (!res?.ok) return BLANK;
            const blob = await readBlob(res);
            if (!blob) return BLANK;
            return new Promise<string>(resolve => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.onerror = () => resolve(BLANK);
                reader.readAsDataURL(blob);
            });
        })();
        cache.set(url, hit);
    }
    return hit;
}

async function cssText(style: CSSStyleDeclaration, cache: Map<string, Promise<string>>): Promise<string> {
    let out = "";
    for (let i = 0; i < style.length; i += 1) {
        const prop = style[i];
        if (prop.startsWith("--") || prop.startsWith("transition") || prop.startsWith("animation")) continue;
        let value = style.getPropertyValue(prop);
        if (value.includes("url(")) {
            for (const [all, , url] of [...value.matchAll(/url\((["']?)(.*?)\1\)/g)]) {
                if (!url.startsWith("#")) value = value.replace(all, `url("${await toDataUrl(url, cache)}")`);
            }
        }
        out += `${prop}:${value};`;
    }
    return out;
}

/** 用到的自定义字体要内嵌进 SVG，否则导出的图会退回系统默认字体 */
async function fontRules(doc: Document, families: Set<string>, text: string, cache: Map<string, Promise<string>>): Promise<string> {
    const codes = [...new Set(text)].map(c => c.codePointAt(0)!);
    const covers = (range: string) => !range || range.split(",").some(part => {
        const [from, to] = part.trim().replace(/^u\+/i, "").split("-");
        const low = parseInt(from.replace(/\?/g, "0"), 16);
        const high = parseInt(to || from.replace(/\?/g, "f"), 16);
        return codes.some(code => code >= low && code <= high);
    });
    const faces: { css: string; base: string }[] = [];
    const walk = async (rules: CSSRuleList, base: string) => {
        for (const rule of [...rules]) {
            if (rule.cssText.startsWith("@font-face")) faces.push({ css: rule.cssText, base });
            else if ("styleSheet" in rule) await read((rule as CSSImportRule).styleSheet);
            else if ("cssRules" in rule) await walk((rule as CSSGroupingRule).cssRules, base);
        }
    };
    const read = async (sheet: CSSStyleSheet | null) => {
        if (!sheet) return;
        const base = sheet.href || doc.baseURI;
        try { await walk(sheet.cssRules, base); }
        catch {
            // 跨域样式表（网络字体）读不到规则，改为下载原文
            const css = sheet.href ? await fetch(sheet.href).then(r => r.ok ? r.text() : "").catch(() => "") : "";
            for (const face of css.match(/@font-face\s*\{[^}]*\}/g) ?? []) faces.push({ css: face, base });
        }
    };
    for (const sheet of [...doc.styleSheets]) await read(sheet);

    let out = "";
    for (const { css, base } of faces) {
        const family = css.match(/font-family\s*:\s*([^;}]+)/i)?.[1].trim().replace(/^["']|["']$/g, "").toLowerCase();
        if (!family || !families.has(family) || !covers(css.match(/unicode-range\s*:\s*([^;}]+)/i)?.[1] ?? "")) continue;
        const src = css.match(/url\((["']?)(.*?)\1\)/);
        if (!src) continue;
        let url = src[2];
        try { url = new URL(url, base).href; } catch { continue; }
        const data = await toDataUrl(url, cache);
        if (data === BLANK) continue;
        // 只留内嵌的这一个来源
        out += css.replace(/src\s*:(?:[^;}"']|"[^"]*"|'[^']*')+;?/gi, "").replace(/\}\s*$/, `;src:url("${data}");}`);
    }
    return out;
}

/** 元素里的文字现在是不是只占一行 */
function isOneLine(el: Element): boolean {
    const doc = el.ownerDocument;
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent?.trim())) return false;
    const walker = doc.createTreeWalker(el, 4 /* 只看文字节点 */);
    const range = doc.createRange();
    // 不能用“各段矩形有没有重叠”来判断：中文字体的文字框常比行高高，相邻两行也会重叠
    let first = Infinity;
    let last = -Infinity;
    let size = Infinity;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
            if (!rect.width || !rect.height) continue;
            const middle = rect.top + rect.height / 2;
            first = Math.min(first, middle);
            last = Math.max(last, middle);
            size = Math.min(size, rect.height);
        }
    }
    // 同一行里大小字号的中线很接近；换行后中线至少差一个行高
    return last - first < size / 2;
}

/** 伪元素文字是否该保持单行：行内的跟随本体，成块的看自身高度 */
function pseudoOneLine(style: CSSStyleDeclaration, hostOneLine: boolean): boolean {
    const content = style.getPropertyValue("content");
    if (content === '""' || content.includes("\\a") || content.includes("\\A") || content.includes("\n")) return false;
    if (style.whiteSpace.startsWith("pre")) return false;
    if (style.display === "inline") return hostOneLine;
    const height = parseFloat(style.height);
    const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
    return height > 0 && height < line * 1.6;
}

/** node 必须已经在文档里（样式是现场量出来的） */
export async function domToPng(node: HTMLElement): Promise<Blob> {
    const doc = node.ownerDocument;
    const view = doc.defaultView || window;
    await doc.fonts?.ready;
    const cache = new Map<string, Promise<string>>();
    const { width, height } = node.getBoundingClientRect();
    const clone = node.cloneNode(true) as HTMLElement;
    const sources = [node, ...node.querySelectorAll<HTMLElement>("*")];
    const copies = [clone, ...clone.querySelectorAll<HTMLElement>("*")];
    let pseudoRules = "";
    const families = new Set<string>();
    const addFamilies = (style: CSSStyleDeclaration) => {
        for (const name of style.fontFamily.split(",")) families.add(name.trim().replace(/^["']|["']$/g, "").toLowerCase());
    };

    for (let i = 0; i < sources.length; i += 1) {
        const source = sources[i];
        let copy = copies[i];
        const computed = view.getComputedStyle(source);
        addFamilies(computed);
        // 图里的字体宽度可能和屏幕上差一点，而宽度是写死的：原本一行的字要禁止换行
        const oneLine = isOneLine(source);
        const keepLine = !oneLine ? "" : computed.whiteSpace.startsWith("pre") || computed.whiteSpace === "break-spaces"
            ? "white-space:pre;" : "white-space:nowrap;";
        const css = await cssText(computed, cache) + keepLine;
        let frameShot: { box: HTMLElement; extra: string } | null = null;
        if (/^(iframe|video|canvas|audio)$/i.test(source.localName)) {
            // 这些内容拍不进图里，留一个同样大小的空位
            const box = doc.createElement("div");
            copy.replaceWith(box);
            copy = box;
            // 读得到内容的网页卡片单独拍一张，贴回原位置
            const body = source.localName === "iframe" ? (source as HTMLIFrameElement).contentDocument?.body : null;
            if (body) {
                try {
                    const rect = body.getBoundingClientRect();
                    const inner = URL.createObjectURL(await domToPng(body));
                    const image = doc.createElement("img");
                    image.setAttribute("src", await toDataUrl(inner, cache));
                    URL.revokeObjectURL(inner);
                    image.setAttribute("style", `display:block;margin:0;width:${rect.width}px;height:${rect.height}px;transform:translate(${rect.left}px,${rect.top}px)`);
                    box.append(image);
                    const win = body.ownerDocument.defaultView!;
                    const colors = [body, body.ownerDocument.documentElement].map(el => win.getComputedStyle(el).backgroundColor);
                    const color = colors.find(c => c !== "rgba(0, 0, 0, 0)" && c !== "transparent");
                    frameShot = { box, extra: `overflow:hidden;${color ? `background-color:${color};` : ""}` };
                } catch (err) { console.warn("[dom-to-png] frame skipped", err); }
            }
        }
        if (copy.localName === "img") {
            const image = copy as HTMLImageElement;
            const src = (source as HTMLImageElement).currentSrc || (source as HTMLImageElement).src;
            image.removeAttribute("srcset");
            image.removeAttribute("loading");
            image.src = src ? await toDataUrl(src, cache) : BLANK;
        }
        copy.removeAttribute("class");
        copy.setAttribute("style", css + (frameShot?.extra ?? ""));
        // 输入框占位文字的颜色和字重也是伪元素，单独带上
        if (source.hasAttribute("placeholder")) {
            copy.setAttribute("data-png", String(i));
            pseudoRules += `[data-png="${i}"]::placeholder{${await cssText(view.getComputedStyle(source, "::placeholder"), cache)}}`;
        }
        for (const pseudo of ["::before", "::after"]) {
            const style = view.getComputedStyle(source, pseudo);
            const content = style.getPropertyValue("content");
            if (!content || content === "none" || content === "normal") continue;
            addFamilies(style);
            copy.setAttribute("data-png", String(i));
            const nowrap = pseudoOneLine(style, oneLine) ? "white-space:nowrap;" : "";
            pseudoRules += `[data-png="${i}"]${pseudo}{content:${content};${await cssText(style, cache)}${nowrap}}`;
        }
    }

    // 离屏定位用的样式不能带进图里
    clone.style.position = "static";
    clone.style.margin = "0";

    const styleEl = document.createElement("style");
    clone.prepend(styleEl);
    const text = (node.textContent || "") + pseudoRules;
    const fonts = await fontRules(doc, families, text, cache).catch(() => "");
    const img = new Image();
    const render = (css: string) => new Promise<void>((resolve, reject) => {
        styleEl.textContent = css;
        const xhtml = new XMLSerializer().serializeToString(clone);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">`
            + `<foreignObject x="0" y="0" width="100%" height="100%">${xhtml}</foreignObject></svg>`;
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("截图渲染失败"));
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    });
    // 字体太大导致渲染失败时，退回不带字体，至少能出图
    try { await render(fonts + pseudoRules); }
    catch (err) { if (!fonts) throw err; await render(pseudoRules); }

    // 手机浏览器画布有面积上限，长截图自动降一点清晰度
    const scale = Math.min(3, Math.sqrt(12_000_000 / (width * height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("当前浏览器不支持生成图片");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // Safari 第一次绘制时内嵌图片可能还没解码完，稍等再画一遍
    await new Promise(resolve => setTimeout(resolve, 250));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) =>
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("生成图片失败")), "image/png"));
}
