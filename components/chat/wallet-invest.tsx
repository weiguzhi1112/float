"use client";

import { useEffect, useState } from "react";
import { formatWalletAmount } from "@/lib/wallet-storage";
import { buyStock, closeFixed, depositFlex, fixedValue, FLEX_RATE, flexInterest, loadInvest, openFixed, sellStock, STOCKS, stockPrice, TERMS, withdrawFlex } from "@/lib/wallet-invest";

const TABS = ["活期", "定期", "股票"] as const;
const box = "w-full min-w-0 rounded-xl border border-black/10 bg-transparent px-3 py-2 text-[16px]";
const btn = "shrink-0 rounded-full px-4 py-2 ts-12 font-semibold";
const main = { background: "var(--c-icon-active)", color: "#fff" };
const soft = { background: "color-mix(in srgb, var(--c-icon-active) 12%, var(--c-card))" };

export function WalletInvest() {
    const [tab, setTab] = useState<(typeof TABS)[number]>("活期");
    const [state, setState] = useState(() => loadInvest());
    const [input, setInput] = useState("");
    const [days, setDays] = useState(30);
    const [code, setCode] = useState("");
    const [note, setNote] = useState("");
    const [, setTick] = useState(0);
    useEffect(() => { const timer = setInterval(() => setTick(n => n + 1), 30_000); return () => clearInterval(timer); }, []);

    const done = (error: string) => { setNote(error || "已完成"); if (!error) setInput(""); setState(loadInvest()); };
    const value = Number(input);
    const flex = state.flex.amount + flexInterest(state);
    const total = flex
        + state.fixed.reduce((n, d) => n + d.amount, 0)
        + Object.entries(state.holdings).reduce((n, [c, h]) => n + stockPrice(c) * h.shares, 0);

    return (
        <section className="rounded-2xl bg-[var(--c-card)] p-4 flex flex-col gap-3 text-[var(--c-text)]">
            <div className="flex items-center justify-between">
                <h2 className="ts-15 font-bold text-[var(--c-text-title)]">理财</h2>
                <span className="ts-12 opacity-70">理财资产 {formatWalletAmount(total)}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
                {TABS.map(name => <button key={name} type="button" className={btn} style={tab === name ? main : soft} onClick={() => { setTab(name); setInput(""); setNote(""); }}>{name}</button>)}
            </div>

            {tab === "活期" && <>
                <div className="ts-26 font-bold text-[var(--c-text-title)]">{formatWalletAmount(flex)}</div>
                <div className="ts-12 opacity-65">年化 {(FLEX_RATE * 100).toFixed(1)}%，满一天计息，随时可取</div>
                <div className="flex gap-2">
                    <input className={box} type="number" inputMode="decimal" placeholder="金额" aria-label="活期金额" value={input} onChange={e => setInput(e.target.value)} />
                    <button type="button" className={btn} style={main} onClick={() => done(depositFlex(value))}>存入</button>
                    <button type="button" className={btn} style={soft} onClick={() => done(withdrawFlex(value))}>取出</button>
                </div>
            </>}

            {tab === "定期" && <>
                <div className="grid grid-cols-4 gap-2">
                    {TERMS.map(t => <button key={t.days} type="button" className="rounded-xl py-2 ts-12" style={days === t.days ? main : soft} onClick={() => setDays(t.days)}>{t.days}天<br />{(t.rate * 100).toFixed(1)}%</button>)}
                </div>
                <div className="flex gap-2">
                    <input className={box} type="number" inputMode="decimal" placeholder="金额" aria-label="定期金额" value={input} onChange={e => setInput(e.target.value)} />
                    <button type="button" className={btn} style={main} onClick={() => done(openFixed(value, days))}>存定期</button>
                </div>
                {state.fixed.map(d => {
                    const v = fixedValue(d);
                    return (
                        <div key={d.id} className="flex items-center justify-between gap-2 ts-12">
                            <span>{formatWalletAmount(d.amount)} · {d.days}天<br /><span className="opacity-60">{v.matured ? `已到期，可取 ${formatWalletAmount(v.total)}` : `${new Date(v.dueAt).toLocaleDateString("zh-CN")} 到期`}</span></span>
                            <button type="button" className={btn} style={soft} onClick={() => {
                                if (!v.matured && !window.confirm("还没到期，提前取出只按活期利率算利息。确定吗？")) return;
                                closeFixed(d.id); done("");
                            }}>{v.matured ? "取出" : "提前取出"}</button>
                        </div>
                    );
                })}
            </>}

            {tab === "股票" && <>
                <div className="ts-12 opacity-65">虚构公司、模拟行情，每 10 分钟变动，买卖手续费 0.1%</div>
                {STOCKS.map(stock => {
                    const price = stockPrice(stock.code);
                    const change = (price / stockPrice(stock.code, new Date().setHours(0, 0, 0, 0)) - 1) * 100;
                    const held = state.holdings[stock.code];
                    const gain = held ? price * held.shares - held.cost : 0;
                    return (
                        <div key={stock.code} className="flex flex-col gap-2">
                            <button type="button" className="flex items-center justify-between gap-2 text-left" aria-expanded={code === stock.code} onClick={() => { setCode(code === stock.code ? "" : stock.code); setInput(""); setNote(""); }}>
                                <span className="ts-15 text-[var(--c-text-title)]">{stock.name}<br /><span className="ts-11 opacity-60">{held ? `持有 ${held.shares} 股，${gain >= 0 ? "赚" : "亏"} ${formatWalletAmount(Math.abs(gain))}` : stock.code}</span></span>
                                <span className="text-right ts-15" style={{ color: change >= 0 ? "#e5484d" : "#30a46c" }}>{price.toFixed(2)}<br /><span className="ts-11">{change >= 0 ? "+" : ""}{change.toFixed(2)}%</span></span>
                            </button>
                            {code === stock.code && <div className="flex gap-2">
                                <input className={box} type="number" inputMode="numeric" placeholder="股数" aria-label="股数" value={input} onChange={e => setInput(e.target.value)} />
                                <button type="button" className={btn} style={main} onClick={() => done(buyStock(stock.code, value))}>买入</button>
                                <button type="button" className={btn} style={soft} onClick={() => done(sellStock(stock.code, value))}>卖出</button>
                            </div>}
                        </div>
                    );
                })}
            </>}
            {note && <p role="status" className="ts-12">{note}</p>}
        </section>
    );
}
