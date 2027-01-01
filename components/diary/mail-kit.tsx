"use client";
// 从信箱里抽出来的三种样式：邮件式写信页、书架、合着的信封
import { useState, type ReactNode } from "react";
import { Envelope, waxFor } from "./envelope";
import "@/styles/bookshelf.css";

export function MailCompose({ heading, to, children, send, disabled, onSend, onCancel }: {
  heading: string; to: string; children: ReactNode; send: string; disabled?: boolean; onSend: () => void; onCancel: () => void;
}) {
  return (
    <section className="diary-app mail-new" style={{ background: "#fffdf8" }}>
      <header className="mail-bar"><button type="button" onClick={onCancel}>Cancel</button><h1>{heading}</h1><span style={{ width: 52 }} /></header>
      <main>
        <div className="mail-row"><span>To:</span><b>{to}</b></div>
        {children}
        <span className="env-hint">草稿自动保存</span>
        <button type="button" className="mail-send" disabled={disabled} onClick={onSend}>{send}</button>
      </main>
    </section>
  );
}

const COLORS = ["#8a6322", "#2f5d4a", "#2c4470", "#7c2f33", "#6b4a7d", "#a05a32", "#2f6670"];

export function Shelf({ books, open, onOpen }: { books: { name: string; count: number }[]; open: string; onOpen: (name: string) => void }) {
  const rows = Array.from({ length: Math.ceil(books.length / 6) }, (_, i) => books.slice(i * 6, i * 6 + 6));
  return (
    <div className="shelf">
      {rows.map((row, i) => <div key={i} className="shelf-row">
        {row.map((b, j) => <button type="button" key={b.name} className="shelf-book" aria-pressed={open === b.name} onClick={() => onOpen(b.name)}
          style={{ width: 36 + Math.min(b.count, 12), height: 114 + (j * 11) % 26, background: COLORS[(i * 6 + j) % COLORS.length] }}>
          <span className="shelf-name">{b.name}</span><small>{b.count}</small>
        </button>)}
      </div>)}
    </div>
  );
}

/** 平时折成信封，点开才看到里面 */
export function Fold({ name, seal = name, wax, note, caption, children }: { name: string; seal?: string; wax?: string; note: string; caption?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!open) return <div className="env-item"><Envelope name={seal} wax={wax ?? waxFor(name)} note={note} caption={caption} animate onOpen={() => setOpen(true)} /></div>;
  return <div className="env-item" style={{ textAlign: "left" }}>{children}<div className="env-chips"><button type="button" onClick={() => setOpen(false)}>合上信封</button></div></div>;
}
