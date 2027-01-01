"use client";
import { useEffect, useRef, useState } from "react";
import { Fold, MailCompose, Shelf } from "./mail-kit";
import { ItemActions } from "./item-actions";
import { Chips, Desk, Who, useCharacter, useDraft } from "./desk";
import { loadCharacters } from "@/lib/character-storage";
import { isReplying, loadPages, paragraphs, replyDue, replyTo, writePage } from "@/lib/exchange-diary";

const WEATHER = ["晴", "阴", "雨", "雪", "风"] as const;
const MOODS = ["开心", "平静", "想你", "累了", "委屈"] as const;
const TOPICS = ["今天最想分享的一件小事", "最近反复在听的一首歌", "如果明天放假，想怎么过", "有一句话一直没好意思说", "今天吃到了什么好吃的"];
const day = (t: number) => new Date(t).toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "short" });

export function ExchangeDiaryApp({ onBack }: { onBack: () => void }) {
  const chars = loadCharacters();
  const [charId, setCharId] = useCharacter();
  const [draft, setDraft] = useDraft("exchange-draft-v1", charId);
  const [tab, setTab] = useState<"翻本子" | "写一页" | "书架">("翻本子");
  const [pageId, setPageId] = useState(""); // 空着就停在最新一页
  const [weather, setWeather] = useState<(typeof WEATHER)[number]>("晴");
  const [mood, setMood] = useState<(typeof MOODS)[number]>("平静");
  const [topic, setTopic] = useState("");
  const touch = useRef({ x: 0, y: 0 });
  const [, setTick] = useState(0);
  const refresh = () => setTick(t => t + 1);
  useEffect(() => {
    replyDue();
    const timer = window.setInterval(refresh, 3000);
    return () => window.clearInterval(timer);
  }, []);

  const pages = loadPages().filter(p => p.characterId === charId).sort((a, b) => a.createdAt - b.createdAt);
  const found = pages.findIndex(p => p.id === pageId);
  const index = found < 0 ? pages.length - 1 : found;
  const page = pages[index];
  const waiting = pages.find(p => p.author === "user" && !p.replied);
  const name = chars.find(c => c.id === charId)?.name ?? "TA";
  const turn = (step: number) => { const next = pages[index + step]; if (next) setPageId(next.id); };

  const [book, setBook] = useState("");
  const month = (t: number) => { const d = new Date(t); return `${d.getFullYear()}.${d.getMonth() + 1}`; };
  const months = [...new Set(pages.map(p => month(p.createdAt)))];
  const shelved = book || months[months.length - 1] || "";

  if (tab === "写一页" && !waiting) return (
    <MailCompose heading="New Page" to={name} send="写好了，交给TA" disabled={!charId || !draft.trim()} onCancel={() => setTab("翻本子")}
      onSend={() => { writePage(charId, draft.trim(), `${weather}，${mood}`); setDraft(""); setPageId(""); setTab("翻本子"); }}>
      <div className="mail-row"><span>天气:</span><Chips label="天气" options={WEATHER} value={[weather]} onPick={setWeather} /></div>
      <div className="mail-row"><span>心情:</span><Chips label="心情" options={MOODS} value={[mood]} onPick={setMood} /></div>
      <div className="mail-row"><span>Subject:</span><b>{topic || "自由发挥"}</b>
        <button type="button" onClick={() => setTopic(TOPICS[(TOPICS.indexOf(topic) + 1) % TOPICS.length])}>换个题目</button></div>
      <textarea aria-label="日记内容" value={draft} onChange={e => setDraft(e.target.value)} placeholder={topic || "今天想写点什么…换行分段"} />
    </MailCompose>
  );

  return (
    <Desk title="交换日记" hint="一人一篇，轮流写" onBack={onBack}>
      <Who value={charId} onChange={id => { setCharId(id); setPageId(""); }} />
      <Chips label="页面" options={["翻本子", "写一页", "书架"] as const} value={[tab]} onPick={setTab} />
      {waiting && <div className="env-card">
        <p>{isReplying(waiting.id) ? `${name}正在写…` : waiting.error ?? `本子在${name}那里，晚点再来看。`}</p>
        <button type="button" className="env-btn" disabled={isReplying(waiting.id)} onClick={() => { void replyTo(waiting.id); refresh(); }}>{waiting.error ? "重试" : "催一下"}</button>
      </div>}

      {tab === "翻本子" && (page ? <>
        <div className="env-card" style={{ minHeight: 340, borderLeft: `12px solid ${page.author === "user" ? "#5d6f8f" : "#9e2b2f"}`, backgroundColor: "#fffdf8", backgroundImage: "repeating-linear-gradient(transparent 0 29px, #e8e0d2 29px 30px)", fontFamily: '"Songti SC", "Noto Serif SC", serif' }}
          onTouchStart={e => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
          onTouchEnd={e => {
            const dx = e.changedTouches[0].clientX - touch.current.x, dy = e.changedTouches[0].clientY - touch.current.y;
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) turn(dx < 0 ? 1 : -1);
          }}>
          <p><b>{day(page.createdAt)}</b><br /><small>{page.author === "user" ? "我" : name}写的{page.mood && ` · ${page.mood}`}</small></p>
          {paragraphs(page.text).map((text, i) => (
            <div key={i}>
              <p style={{ lineHeight: "30px" }}>{text}</p>
              {page.notes?.[i] && <p className="env-note-red">{name}批：{page.notes[i]}</p>}
            </div>
          ))}
          <ItemActions key={page.id} kind="diary" characterId={charId} id={page.id} onChange={refresh} />
        </div>
        <div className="env-chips" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <button type="button" disabled={index <= 0} onClick={() => turn(-1)}>‹ 上一页</button>
          <span className="env-hint">第 {index + 1} / {pages.length} 页</span>
          <button type="button" disabled={index >= pages.length - 1} onClick={() => turn(1)}>下一页 ›</button>
        </div>
      </> : <div className="env-card"><p>本子还是空的，点“写一页”开始。</p></div>)}

      {tab === "写一页" && <div className="env-card"><p>等{name}写完这一页，再轮到你。草稿会留着。</p></div>}

      {tab === "书架" && <>
        {!pages.length ? <div className="env-card"><p>还没有任何一页。</p></div> :
          <Shelf books={months.map(m => ({ name: m, count: pages.filter(p => month(p.createdAt) === m).length }))} open={shelved} onOpen={setBook} />}
        {pages.filter(p => month(p.createdAt) === shelved).reverse().map(p => (
          <Fold key={p.id} name={charId} seal={p.author === "user" ? "我" : name} note={day(p.createdAt)} caption={`${p.author === "user" ? "我" : name}写的`}>
            <button type="button" className="env-card" style={{ textAlign: "left" }} onClick={() => { setPageId(p.id); setTab("翻本子"); }}>
              {p.text.slice(0, 80)}{p.text.length > 80 && "…"}<br /><small>点这里翻到这一页</small>
            </button>
          </Fold>
        ))}
      </>}
    </Desk>
  );
}
