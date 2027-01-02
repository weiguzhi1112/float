// 钱包理财：活期、定期、模拟股票。钱都从钱包余额进出，行情是程序模拟的
import { kvGet, kvSet } from "./kv-db";
import { creditWalletBalance, payWithWalletBalance } from "./wallet-storage";

const KEY = "ai_phone_wallet_invest";
const DAY = 86_400_000;
export const FLEX_RATE = 0.018;
export const TERMS = [{ days: 7, rate: 0.02 }, { days: 30, rate: 0.026 }, { days: 90, rate: 0.032 }, { days: 365, rate: 0.04 }];
export const STOCKS = [
    { code: "XY01", name: "星云科技", base: 48 },
    { code: "NM02", name: "奶糖食品", base: 16 },
    { code: "HY03", name: "海月航运", base: 9.5 },
    { code: "QM04", name: "青木医药", base: 72 },
    { code: "MW05", name: "喵喵传媒", base: 27 },
];
const FEE = 0.001;

export type FixedDeposit = { id: string; amount: number; days: number; rate: number; startedAt: number };
export type InvestState = {
    flex: { amount: number; since: number };
    fixed: FixedDeposit[];
    holdings: Record<string, { shares: number; cost: number }>;
};

const round = (n: number) => Math.round(n * 100) / 100;

export function loadInvest(): InvestState {
    const empty: InvestState = { flex: { amount: 0, since: Date.now() }, fixed: [], holdings: {} };
    try { return { ...empty, ...JSON.parse(kvGet(KEY) || "{}") }; } catch { return empty; }
}
const save = (state: InvestState) => kvSet(KEY, JSON.stringify(state));

const fullDays = (since: number, now: number) => Math.max(0, Math.floor((now - since) / DAY));
export const flexInterest = (s: InvestState, now = Date.now()) => round(s.flex.amount * FLEX_RATE * fullDays(s.flex.since, now) / 365);

export function fixedValue(d: FixedDeposit, now = Date.now()) {
    const matured = now >= d.startedAt + d.days * DAY;
    // 提前取出按活期利率算
    const interest = matured ? d.amount * d.rate * d.days / 365 : d.amount * FLEX_RATE * fullDays(d.startedAt, now) / 365;
    return { matured, total: round(d.amount + interest), dueAt: d.startedAt + d.days * DAY };
}

// 同一时刻算出来的价格固定，每 10 分钟变一次
function noise(seed: number, x: number): number {
    const at = (n: number) => { const v = Math.sin(seed * 131.7 + n * 78.233) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
    const i = Math.floor(x), f = x - i;
    return at(i) + (at(i + 1) - at(i)) * f * f * (3 - 2 * f);
}
export function stockPrice(code: string, now = Date.now()): number {
    const index = STOCKS.findIndex(s => s.code === code);
    const t = Math.floor(now / 600_000) * 600_000, seed = index + 1;
    const move = noise(seed, t / (DAY * 20)) * 0.25 + noise(seed + 10, t / DAY) * 0.08 + noise(seed + 20, t / 3_600_000) * 0.025;
    return round(STOCKS[index].base * Math.exp(move));
}

/** 返回空串表示成功，否则是给用户看的原因 */
function pay(amount: number, title: string): string {
    if (!(amount > 0)) return "请输入正确的金额";
    const result = payWithWalletBalance({ amount, title, detail: title, category: "理财" });
    return result.ok ? "" : result.error ?? "付款失败";
}

export function depositFlex(input: number): string {
    const amount = round(input), error = pay(amount, "存入活期");
    if (error) return error;
    const s = loadInvest();
    save({ ...s, flex: { amount: round(s.flex.amount + flexInterest(s) + amount), since: Date.now() } });
    return "";
}

export function withdrawFlex(input: number): string {
    const s = loadInvest(), amount = round(input), total = round(s.flex.amount + flexInterest(s));
    if (!(amount > 0) || amount > total) return "超出活期里的金额";
    save({ ...s, flex: { amount: round(total - amount), since: Date.now() } });
    creditWalletBalance(amount, "活期取出", "活期取出", "理财");
    return "";
}

export function openFixed(input: number, days: number): string {
    const term = TERMS.find(t => t.days === days), amount = round(input);
    if (!term) return "请选择期限";
    const error = pay(amount, `存定期 ${days} 天`);
    if (error) return error;
    const s = loadInvest();
    save({ ...s, fixed: [{ id: `fd_${Date.now()}`, amount, days, rate: term.rate, startedAt: Date.now() }, ...s.fixed] });
    return "";
}

export function closeFixed(id: string): void {
    const s = loadInvest(), found = s.fixed.find(d => d.id === id);
    if (!found) return;
    save({ ...s, fixed: s.fixed.filter(d => d.id !== id) });
    creditWalletBalance(fixedValue(found).total, "定期取出", `定期 ${found.days} 天`, "理财");
}

export function buyStock(code: string, shares: number): string {
    if (!Number.isInteger(shares) || shares <= 0) return "股数要填正整数";
    const cost = round(stockPrice(code) * shares * (1 + FEE));
    const error = pay(cost, `买入 ${STOCKS.find(x => x.code === code)?.name} ${shares} 股`);
    if (error) return error;
    const s = loadInvest(), held = s.holdings[code] ?? { shares: 0, cost: 0 };
    save({ ...s, holdings: { ...s.holdings, [code]: { shares: held.shares + shares, cost: round(held.cost + cost) } } });
    return "";
}

export function sellStock(code: string, shares: number): string {
    const s = loadInvest(), held = s.holdings[code];
    if (!Number.isInteger(shares) || shares <= 0) return "股数要填正整数";
    if (!held || shares > held.shares) return "持股不够";
    const holdings = { ...s.holdings };
    if (shares === held.shares) delete holdings[code];
    else holdings[code] = { shares: held.shares - shares, cost: round(held.cost * (held.shares - shares) / held.shares) };
    save({ ...s, holdings });
    creditWalletBalance(round(stockPrice(code) * shares * (1 - FEE)), "卖出股票", `${STOCKS.find(x => x.code === code)?.name} ${shares} 股`, "理财");
    return "";
}
