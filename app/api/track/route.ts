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
  "px",
  "py",
  "rtt",
  "downlink",
  "touch",
  "reduced",
  "android",
  "after_ms",
  "ttfb",
  "dcl",
  "load",
  "fcp",
  "lcp",
  "streams",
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
  // client environment / device hints
  langs: 120,
  display: 16,
  net_type: 16,
  uad: 120,
  uadm: 4,
  uadp: 32,
  hw_model: 64,
  plat_ver: 32,
  arch: 24,
  bitness: 8,
  // ad attribution (current click + first touch)
  gclid: 120,
  fbclid: 120,
  ft_path: 200,
  ft_ref: 80,
  ft_src: 32,
  ft_us: 64,
  ft_um: 64,
  ft_uc: 64,
  ft_gclid: 120,
  ft_fbclid: 120,
  ft_ts: 24,
  // click heatmap / download funnel / room sequence
  ty: 16,
  lbl: 60,
  store: 16,
  via: 16,
  seq: 120,
  // server-derived (headers win over body)
  region: 64,
  continent: 8,
  tz_geo: 64,
  postal: 16,
  lat: 16,
  lon: 16,
  accept_lang: 200,
  referer: 600,
  ch_ua: 200,
  ch_mobile: 4,
  ch_platform: 40,
  ch_model: 64,
  ch_platv: 32,
  ch_arch: 24,
  ch_bitness: 8,
  model: 64,
  osv: 16,
  bv: 16,
  asn: 16,
  asn_org: 80,
};

// ASN / network org is not sent by Vercel — resolve it from ipinfo.io with a
// short timeout and an in-memory cache. Failure never blocks the event.
const NET_TTL_MS = 6 * 3600_000;
const netCache = new Map<string, { asn: string; org: string; exp: number }>();
const IPINFO_TOKEN = process.env.IPINFO_TOKEN ?? "";

async function lookupNet(ip: string): Promise<{ asn?: string; asn_org?: string }> {
  if (!ip || ip === "unknown" || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc|fd)/i.test(ip)) return {};
  const now = Date.now();
  const cached = netCache.get(ip);
  if (cached && cached.exp > now) {
    return { asn: cached.asn || undefined, asn_org: cached.org || undefined };
  }
  const remember = (asn: string, org: string, ttl: number) => {
    if (netCache.size > 5000) netCache.clear();
    netCache.set(ip, { asn, org, exp: Date.now() + ttl });
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const ctrl = new AbortController();
    timer = setTimeout(() => ctrl.abort(), 1200);
    const url = `https://ipinfo.io/${encodeURIComponent(ip)}/json${IPINFO_TOKEN ? `?token=${encodeURIComponent(IPINFO_TOKEN)}` : ""}`;
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: "application/json" } });
    clearTimeout(timer);
    if (!res.ok) {
      remember("", "", 5 * 60_000);
      return {};
    }
    const data = (await res.json()) as { org?: unknown };
    const raw = typeof data.org === "string" ? data.org : "";
    const m = /^(AS\d+)\s+(.*)$/.exec(raw);
    const asn = m ? m[1] : "";
    const org = clip(m ? m[2] : raw, 80) ?? "";
    remember(asn, org, NET_TTL_MS);
    return { asn: asn || undefined, asn_org: org || undefined };
  } catch {
    if (timer) clearTimeout(timer);
    remember("", "", 5 * 60_000);
    return {};
  }
}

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
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid"]) {
    const value = url.searchParams.get(key);
    if (value) out[key] = clip(value, key === "gclid" || key === "fbclid" ? 120 : 64) ?? "";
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
  if (ua.model) params.model = ua.model;
  if (ua.osv) params.osv = ua.osv;
  if (ua.bv) params.bv = ua.bv;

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

    // Server-observed signals (headers win over anything the client claimed).
    const h = request.headers;
    const headerMap: [string, string][] = [
      ["region", "x-vercel-ip-country-region"],
      ["continent", "x-vercel-ip-continent"],
      ["tz_geo", "x-vercel-ip-timezone"],
      ["lat", "x-vercel-ip-latitude"],
      ["lon", "x-vercel-ip-longitude"],
      ["postal", "x-vercel-ip-postal-code"],
      ["accept_lang", "accept-language"],
      ["referer", "referer"],
      ["ch_ua", "sec-ch-ua"],
      ["ch_mobile", "sec-ch-ua-mobile"],
      ["ch_platform", "sec-ch-ua-platform"],
      ["ch_model", "sec-ch-ua-model"],
      ["ch_platv", "sec-ch-ua-platform-version"],
      ["ch_arch", "sec-ch-ua-arch"],
      ["ch_bitness", "sec-ch-ua-bitness"],
    ];
    for (const [key, header] of headerMap) {
      const value = decodeHeader(h.get(header), key === "referer" || key === "accept_lang" || key === "ch_ua" ? 600 : 80);
      const max = AIG_STR[key];
      if (value) params[key] = clip(value, max);
    }
    Object.assign(params, await lookupNet(ipOf(request)));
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
