import { NextRequest, NextResponse } from "next/server";
import {
  AIG_EVENTS,
  CAMPAIGN_EVENTS,
  PAGES,
  ROOMS,
  TARGETS,
  clip,
  insertCampaignEvent,
  supabaseConfigured,
} from "@/lib/campaign/events";
import { parseUa } from "@/lib/campaign/ua";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public, anonymous ingestion for the campaign pages. No cookies, no IP
// stored, no PII: a random session id plus what the visitor did.
//
// Two families share this endpoint:
//   nf2027_*  → /12/one, /12/v1, /12/two   (page = 12-one / 12-v1 / 12-two)
//   nfaig_*   → /aigeneration              (page = aigeneration)
// They are kept apart so /aigeneration traffic never lands inside the 12/one
// dashboard, which selects every nf2027_* row.

const WINDOW_MS = 60_000;
const MAX_PER_IP = 240;
const MAX_BODY = 4096;
const hits = new Map<string, { count: number; reset: number }>();

const AIG_NUM = new Set([
  "depth",
  "dwell_ms",
  "active_ms",
  "scroll_y",
  "max_scroll",
  "screen_w",
  "screen_h",
  "vw",
  "vh",
  "dpr",
  "mem",
  "cores",
  "n",
]);

const AIG_STR: Record<string, number> = {
  vid: 64,
  room: 16,
  target: 16,
  label: 60,
  href: 600,
  ref: 600,
  tz: 64,
  lang: 24,
  conn: 16,
  color: 16,
  ts: 24,
};

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.reset < now) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  if (hits.size > 5000) {
    for (const [key, value] of hits) if (value.reset < now) hits.delete(key);
  }
  return entry.count > MAX_PER_IP;
}

function ipOf(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function decodeHeader(value: string | null, max: number): string | undefined {
  if (!value) return undefined;
  try {
    return clip(decodeURIComponent(value), max);
  } catch {
    return clip(value, max);
  }
}

/** Pull the entry-source signals out of a URL without trusting the client's shape. */
function fromUrl(raw: unknown): Record<string, string> {
  if (typeof raw !== "string") return {};
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return {};
  }
  const out: Record<string, string> = {};
  out.path = clip(url.pathname, 200) ?? "";
  const src = url.searchParams.get("src");
  if (src) out.src = clip(src, 32) ?? "";
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
    const value = url.searchParams.get(key);
    if (value) out[key] = clip(value, 64) ?? "";
  }
  return out;
}

function fromReferrer(raw: unknown): Record<string, string> {
  if (typeof raw !== "string" || !raw) return { ref_kind: "direct" };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ref_kind: "direct" };
  }
  if (!url.hostname) return { ref_kind: "direct" };
  const selfHosts = /(^|\.)neuralfin\.(ai|com)$/;
  if (selfHosts.test(url.hostname)) return { ref_kind: "internal", ref_host: clip(url.hostname, 80) ?? "" };
  return { ref_kind: "external", ref_host: clip(url.hostname, 80) ?? "" };
}

export async function POST(request: NextRequest) {
  if (rateLimited(ipOf(request))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }
  if (!supabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) {
      return NextResponse.json({ ok: false, error: "too_large" }, { status: 413 });
    }
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const eventName = body.event_name;
  if (typeof eventName !== "string") {
    return NextResponse.json({ ok: false, error: "invalid_event" }, { status: 400 });
  }
  const isAig = (AIG_EVENTS as readonly string[]).includes(eventName);
  const isCampaign = (CAMPAIGN_EVENTS as readonly string[]).includes(eventName);
  if (!isAig && !isCampaign) {
    return NextResponse.json({ ok: false, error: "invalid_event" }, { status: 400 });
  }

  const sessionId = clip(body.session_id, 64);
  if (!sessionId || !/^[0-9a-zA-Z-]{8,64}$/.test(sessionId)) {
    return NextResponse.json({ ok: false, error: "invalid_session" }, { status: 400 });
  }

  const requestUa = request.headers.get("user-agent") ?? "";
  const ua = parseUa(requestUa);

  const params: Record<string, unknown> = { session_id: sessionId };
  params.device = ua.device;
  params.os = ua.os;
  params.browser = ua.browser;
  if (ua.webview) params.webview = ua.webview;

  if (isCampaign) {
    const room = typeof body.room === "string" && (ROOMS as readonly string[]).includes(body.room) ? body.room : undefined;
    const target =
      typeof body.target === "string" && (TARGETS as readonly string[]).includes(body.target) ? body.target : undefined;
    if (room) params.room = room;
    if (target) params.target = target;
    const label = clip(body.label, 40);
    if (label) params.label = label;
  } else {
    for (const [key, max] of Object.entries(AIG_STR)) {
      const value = clip(body[key], max);
      if (value !== undefined) params[key] = value;
    }
    for (const key of AIG_NUM) {
      const value = body[key];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0 && value < 1e9) {
        params[key] = Math.round(value * 100) / 100;
      }
    }
    Object.assign(params, fromUrl(body.href));
    Object.assign(params, fromReferrer(body.ref));
  }

  const page = (PAGES as readonly string[]).includes(String(body.page))
    ? String(body.page)
    : isAig
      ? "aigeneration"
      : "12-one";

  try {
    await insertCampaignEvent({
      event_name: eventName,
      page,
      lang: clip(body.lang, 16),
      url: clip(body.url, 500),
      ua: clip(requestUa, 300),
      country: clip(request.headers.get("x-vercel-ip-country"), 8),
      city: decodeHeader(request.headers.get("x-vercel-ip-city"), 64),
      params,
    });
  } catch (error) {
    console.error("[campaign-track] insert failed", error);
    return NextResponse.json({ ok: false, error: "insert_failed" }, { status: 500 });
  }

  return new NextResponse(null, { status: 204 });
}
