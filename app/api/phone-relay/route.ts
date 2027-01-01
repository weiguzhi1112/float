import { NextResponse } from "next/server";

export const runtime = "nodejs";

// Automate 和 Hamibot 的接口没法从网页直接调，这里代为转发。只发往下面两个固定地址，密钥不保存、不记日志
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const str = (v: unknown, max = 300) => typeof v === "string" ? v.slice(0, max) : "";

export async function POST(request: Request) {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return fail("请求格式不对");
    const id = str(body.id, 80), text = str(body.text, 200);
    let url: string, headers: Record<string, string> = { "Content-Type": "application/json" }, payload: unknown;
    if (body.via === "automate") {
        url = "https://llamalab.com/automate/cloud/message";
        payload = { secret: str(body.secret), to: str(body.to), device: str(body.device) || null, priority: "high", payload: JSON.stringify({ action: id, text }) };
    } else if (body.via === "hamibot") {
        if (!/^[0-9a-f]{24}$/i.test(id)) return fail("Hamibot 脚本 ID 应该是 24 位");
        url = `https://api.hamibot.com/v1/devscripts/${id}/run`;
        headers = { ...headers, authorization: str(body.token) };
        payload = { devices: [{ _id: str(body.device), name: str(body.name) || "手机" }], vars: { text } };
    } else return fail("不支持的通道");
    try {
        const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000) });
        return res.ok ? NextResponse.json({ ok: true }) : fail(`对方接口返回 ${res.status}，请核对密钥和 ID`, 502);
    } catch {
        return fail("连不上对方接口", 502);
    }
}
