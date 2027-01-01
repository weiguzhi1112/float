"use client";

import { loadSulk, setSulkEnabled } from "@/lib/sulk";
import { MoodPanel } from "./mood-panel";
import { ExchangeDiaryApp } from "./exchange-diary-app";
import { WishlistApp } from "./wishlist-app";
import { TimeCapsuleApp } from "./time-capsule-app";
import { loadPages } from "@/lib/exchange-diary";
import { loadCapsules } from "@/lib/time-capsule";
import { loadWishes } from "@/lib/wishlist";
import { loadCharacters } from "@/lib/character-storage";
import { LettersApp } from "./letters-app";
import { loadLetters } from "@/lib/letters";
import { useState } from "react";
import { kvGet } from "@/lib/kv-db";
import { HolidayCardApp } from "@/components/holiday-cards";
import { PhotoBoothApp } from "./photo-booth-app";
import { KeepsakeApp } from "./keepsake-apps";
import { BookOpenText, Mail, Camera, BarChart3, ChevronLeft, ChevronRight, Gift, Hourglass, ListChecks, NotebookPen } from "lucide-react";

import { DiaryEntriesApp } from "./diary-entries-app";
import { ICityApp } from "./icity-app";
import { loadDiaryEntries } from "@/lib/diary-entry-storage";

type DiaryAppProps = {
  onClose: () => void;
  onNotice?: (message: string) => void;
};

type DiaryView = "letters" | "exchange" | "wishlist" | "capsule" | "booth" | "report" | "holiday" | "home" | "entries" | "icity";

const ENTRIES = [
  { view: "icity", label: "icity", hint: "我自己的日记", Icon: NotebookPen },
  { view: "letters", label: "信箱", hint: "给每个人单独写信", Icon: Mail },
  { view: "exchange", label: "交换日记", hint: "一人一篇，轮流写", Icon: NotebookPen },
  { view: "capsule", label: "时间胶囊", hint: "各写一封信，到期再拆", Icon: Hourglass },
  { view: "wishlist", label: "愿望清单", hint: "聊天里说过的“下次”", Icon: ListChecks },
  { view: "booth", label: "合照机", hint: "和 TA 拍一张大头贴", Icon: Camera },
  { view: "report", label: "关系年报", hint: "这一年聊过、听过的", Icon: BarChart3 },
  { view: "holiday", label: "节日卡片", hint: "节日里的心意", Icon: Gift },
] as const;

export function DiaryApp({ onClose, onNotice }: DiaryAppProps) {
  const [view, setView] = useState<DiaryView>("home");
  const [sulkOn, setSulkOn] = useState(() => loadSulk().enabled);
  const now = new Date();
  const all = view === "home" ? [...loadDiaryEntries()].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) : [];
  const latest = all[0];
  const written = new Set(all.map(e => new Date(e.createdAt).toDateString()));
  const blanks = (new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 6) % 7; // 周一开头
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  // 首页直接写出有什么在等着处理；没有就显示原来的说明
  const status = (target: DiaryView) => {
    if (view !== "home") return "";
    const ids = new Set(loadCharacters().map(c => c.id));
    if (target === "letters") {
      const unread = loadLetters().filter(l => l.unread && ids.has(l.characterId)).length;
      return unread ? `${unread} 封新回信` : "";
    }
    if (target === "exchange") {
      const pages = loadPages().filter(p => ids.has(p.characterId));
      const failed = pages.filter(p => p.author === "user" && !p.replied && p.error).length;
      const waiting = pages.filter(p => p.author === "user" && !p.replied && !p.error).length;
      return failed ? `${failed} 篇没回成，点开重试` : waiting ? `${waiting} 本在 TA 那里` : "";
    }
    if (target === "capsule") {
      const due = loadCapsules().filter(c => !c.reply && c.openAt <= Date.now()).length;
      return due ? `${due} 个到期了，可以拆` : "";
    }
    if (target === "wishlist") {
      const open = loadWishes().filter(w => !w.removed && !w.doneAt && ids.has(w.characterId)).length;
      return open ? `${open} 件还没做` : "";
    }
    return "";
  };

  if (view === "letters") {
    return <LettersApp onBack={() => setView("home")} />;
  }

  if (view === "exchange") {
    return <ExchangeDiaryApp onBack={() => setView("home")} />;
  }

  if (view === "wishlist") {
    return <WishlistApp onBack={() => setView("home")} onNotice={onNotice} />;
  }

  if (view === "capsule") {
    return <TimeCapsuleApp onBack={() => setView("home")} onNotice={onNotice} />;
  }

  if (view === "booth") {
    return <PhotoBoothApp onBack={() => setView("home")} />;
  }

  if (view === "report") {
    return <KeepsakeApp onBack={() => setView("home")} />;
  }

  if (view === "holiday") {
    return <HolidayCardApp onBack={() => setView("home")} />;
  }

  if (view === "icity") {
    return <ICityApp onBack={() => setView("home")} />;
  }

  if (view === "entries") {
    return <DiaryEntriesApp onBack={() => setView("home")} onNotice={onNotice} />;
  }

  const names = new Map(loadCharacters().map(c => [c.id, c.name]));
  let mine: { id: string; text: string; at: number; sealed?: boolean; who?: string }[] = [];
  try { mine = JSON.parse(kvGet("icity-posts-v1") || "[]"); } catch {}
  // 日记、icity、来信、胶囊、愿望按时间串成一条
  const stream = [
    ...all.map(e => ({ key: `d${e.id}`, view: "entries" as const, who: e.characterName, kind: "日记", text: e.title, at: new Date(e.createdAt).getTime() })),
    ...mine.filter(p => !p.sealed).map(p => ({ key: `i${p.id}`, view: "icity" as const, who: p.who ? names.get(p.who) ?? "" : "我", kind: "icity", text: p.text, at: p.at })),
    ...loadLetters().filter(l => names.has(l.characterId)).map(l => ({ key: `l${l.id}`, view: "letters" as const, who: l.from === "user" ? "我" : names.get(l.characterId)!, kind: "信", text: l.title || l.text, at: l.createdAt })),
    ...loadCapsules().filter(c => names.has(c.characterId)).map(c => ({ key: `c${c.id}`, view: "capsule" as const, who: names.get(c.characterId)!, kind: "胶囊", text: c.openAt > Date.now() ? "还没到开启的日子" : "可以拆开了", at: c.createdAt })),
    ...loadWishes().filter(w => !w.removed && names.has(w.characterId)).map(w => ({ key: `w${w.id}`, view: "wishlist" as const, who: names.get(w.characterId)!, kind: "愿望", text: w.text, at: new Date(w.createdAt).getTime() })),
  ].sort((a, b) => b.at - a.at).slice(0, 6);

  return (
    <section className="diary-app mg">
      <header className="mg-top">
        <button type="button" onClick={onClose} aria-label="返回桌面"><ChevronLeft size={20} strokeWidth={1.25} /></button>
        <span>{now.getFullYear()}</span>
      </header>

      <main className="mg-main">
        <div className="mg-mast">
          <h1>手记</h1>
          <p><strong>{now.getDate()}</strong>{now.toLocaleDateString("zh-CN", { month: "long" })}<br />{now.toLocaleDateString("zh-CN", { weekday: "long" })}</p>
        </div>

        <div className="mg-stream">
          {stream.map(item => (
            <button type="button" key={item.key} onClick={() => setView(item.view)}>
              <small>{item.who}　{item.kind}　{new Date(item.at).getMonth() + 1}.{new Date(item.at).getDate()}</small>
              <span>{item.text.slice(0, 48)}</span>
            </button>
          ))}
          {!stream.length && <p>这里还很安静。</p>}
        </div>

        <nav className="mg-index">
          {[{ view: "entries" as const, label: "日记", hint: "角色写下的纸页", Icon: BookOpenText }, ...ENTRIES].map(({ view: target, label, Icon }) => (
            <button type="button" key={target} onClick={() => setView(target)}>
              <Icon size={16} strokeWidth={1.1} />
              <b>{label}</b>
              <small>{status(target)}</small>
            </button>
          ))}
        </nav>

        <label className="diary-switch">
          <span><b>吵架与和好</b><small>角色会闹别扭；关闭即和好</small></span>
          <input type="checkbox" role="switch" checked={sulkOn} onChange={e => { setSulkEnabled(e.target.checked); setSulkOn(e.target.checked); }} />
        </label>
        <MoodPanel key={String(sulkOn)} />
      </main>
    </section>
  );
}
