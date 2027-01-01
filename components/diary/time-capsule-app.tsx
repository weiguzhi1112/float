"use client";
import { useState } from "react";
import { Fold, MailCompose, Shelf } from "./mail-kit";
import { ItemActions } from "./item-actions";
import { Envelope, LetterPaper, WaxSeal, WAXES } from "./envelope";
import { Chips, Desk, Who, useCharacter, useDraft } from "./desk";
import { loadCharacters } from "@/lib/character-storage";
import { createCapsule, loadCapsules, openCapsule } from "@/lib/time-capsule";

export function TimeCapsuleApp({ onBack, onNotice, only }: { onBack: () => void; onNotice?: (m: string) => void; /** 只看、只写给这个角色（情侣空间用） */ only?: string }) {
  const chars = loadCharacters();
  const [charId, setCharId] = useCharacter(only);
  const [letter, setLetter] = useDraft("capsule-draft-v1", charId);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [wax, setWax] = useState<string>(WAXES[0].id);
  const [, setTick] = useState(0);
  const openAt = date ? new Date(`${date}T00:00:00`).getTime() : 0;

  const run = async (job: () => Promise<void>, done?: () => void) => {
    setBusy(true);
    try { await job(); done?.(); }
    catch (e) { onNotice?.(e instanceof Error ? e.message : "操作失败"); }
    finally { setBusy(false); setTick(t => t + 1); }
  };
  const SPANS = { "明天": 1, "一周后": 7, "一个月后": 30, "半年后": 182, "一年后": 365 } as const;
  const inDays = (n: number) => new Date(Date.now() + n * 86400000).toLocaleDateString("sv-SE");

  const [writing, setWriting] = useState(false);
  const [book, setBook] = useState<CapsuleState>("封存中");
  const mine = loadCapsules().filter(c => c.characterId === charId);
  const name = chars.find(c => c.id === charId)?.name ?? "TA";

  if (writing) return (
    <MailCompose heading="Time Capsule" to={name} send={busy ? "封缄中…" : "盖上火漆"} disabled={busy || !charId || !letter.trim() || openAt <= Date.now()} onCancel={() => setWriting(false)}
      onSend={() => { void run(() => createCapsule(charId, letter.trim(), openAt, wax), () => { setLetter(""); setWriting(false); setBook("封存中"); }); }}>
      <div className="mail-row"><span>开启:</span><input type="date" aria-label="开启日期" value={date} onChange={e => setDate(e.target.value)} /></div>
      <Chips label="多久以后" options={Object.keys(SPANS) as (keyof typeof SPANS)[]}
        value={(Object.keys(SPANS) as (keyof typeof SPANS)[]).filter(k => inDays(SPANS[k]) === date)} onPick={k => setDate(inDays(SPANS[k]))} />
      <div className="env-waxes" role="group" aria-label="火漆颜色">
        {WAXES.map(w => <button type="button" key={w.id} aria-label={w.label} aria-pressed={wax === w.id} onClick={() => setWax(w.id)}><WaxSeal text="封" wax={w.id} size={40} /></button>)}
      </div>
      <textarea aria-label="信的内容" value={letter} onChange={e => setLetter(e.target.value)} placeholder="写给以后的话…" />
    </MailCompose>
  );

  return (
    <Desk title="时间胶囊" hint="各写一封信，到期再拆" onBack={onBack}>
        {!only && <Who value={charId} onChange={setCharId} />}
        <button type="button" className="env-btn" disabled={!charId} onClick={() => setWriting(true)}>写一颗胶囊</button>
        <Shelf books={STATES.map(s => ({ name: s, count: mine.filter(c => capsuleState(c) === s).length }))} open={book} onOpen={s => setBook(s as CapsuleState)} />
        {charId && <CapsuleList characterId={charId} onNotice={onNotice} only={book} />}
    </Desk>
  );
}

const STATES = ["封存中", "可以拆", "已拆开"] as const;
type CapsuleState = (typeof STATES)[number];
const capsuleState = (c: { reply?: string; openAt: number }): CapsuleState => c.reply ? "已拆开" : c.openAt <= Date.now() ? "可以拆" : "封存中";

/** 只列一个角色的胶囊；时间胶囊页和信箱共用 */
export function CapsuleList({ characterId, onNotice, only }: { characterId: string; onNotice?: (m: string) => void; only?: CapsuleState }) {
  const chars = loadCharacters();
  const [opening, setOpening] = useState("");
  const [error, setError] = useState("");
  const [, setTick] = useState(0);
  const refresh = () => setTick(t => t + 1);
  const who = (id: string) => chars.find(x => x.id === id)?.name ?? "已删除的角色";
  const dayText = (n: number) => new Date(n).toLocaleDateString("sv-SE");
  const daysLeft = (n: number) => Math.max(1, Math.ceil((n - Date.now()) / 86400000));
  const open = async (id: string) => {
    setOpening(id); setError("");
    try { await openCapsule(id); }
    catch (e) { const m = e instanceof Error ? e.message : "操作失败"; setError(m); onNotice?.(m); }
    finally { setOpening(""); }
  };

  return (
    <>
      {error && <p role="alert">{error}</p>}
        <div className="env-list">
          {!loadCapsules().some(c => c.characterId === characterId) && <div className="env-card"><p>还没有和 TA 埋下的胶囊。</p></div>}
          {loadCapsules().filter(c => c.characterId === characterId && (!only || capsuleState(c) === only)).sort((a, b) => a.openAt - b.openAt).map(c => {
            const due = c.openAt <= Date.now();
            return (
              <div key={c.id} className="env-item">
                {c.reply ? (<Fold name={c.characterId} seal={who(c.characterId)} wax={c.wax} note={`${dayText(c.openAt)} 开启`} caption="已拆开，点开重读">
                  <LetterPaper heading="我当时写的" date={dayText(c.createdAt)} sign="我">{c.userLetter}</LetterPaper>
                  <LetterPaper heading={`${who(c.characterId)}当时写的`} date={dayText(c.createdAt)} sign={who(c.characterId)}>{c.charLetter}</LetterPaper>
                  <LetterPaper heading="拆开后的回应" date={dayText(c.openAt)} sign={who(c.characterId)}>{c.reply}</LetterPaper>
                </Fold>) : (
                  <>
                  <div className="env-progress" aria-label="距离开启的进度"><i style={{ width: `${Math.min(100, Math.max(0, (Date.now() - c.createdAt) / Math.max(1, c.openAt - c.createdAt) * 100))}%` }} /></div>
                  <Envelope name={who(c.characterId)} wax={c.wax} busy={opening === c.id} disabled={Boolean(opening)}
                    note={due ? "到期了，点火漆拆开" : `还有 ${daysLeft(c.openAt)} 天`}
                    caption={`给 ${who(c.characterId)}，${dayText(c.openAt)} 开启`}
                    onOpen={due ? () => { void open(c.id); } : undefined} />
                  </>
                )}
                <ItemActions kind="capsule" characterId={c.characterId} id={c.id} onChange={refresh} />
              </div>
            );
          })}
        </div>
    </>
  );
}
