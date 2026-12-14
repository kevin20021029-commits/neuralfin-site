import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Consent-based lead capture for /aigeneration.
//
// This is the only endpoint that stores personal data, and it stores it in its
// own table (`aigeneration_leads`) — never in `events`, which the analytics
// console reads broadly. Nothing is written unless the visitor typed a number
// AND ticked the consent box on the page.
//
// PDPO / GDPR posture:
//   - purpose: follow-up about this event, stated on the page next to the field
//   - consent: explicit checkbox, timestamped here
//   - retention: operator responsibility; see the SQL migration note
//   - access / deletion: by phone number, via the service role

const WINDOW_MS = 60_000;
const MAX_PER_IP = 10;
const hits = new Map<string, { count: number; reset: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.reset < now) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_PER_IP;
}

function ipOf(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function clean(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return v ? v.slice(0, max) : undefined;
}

/** Digits only, optional leading +. 6–15 digits is the ITU E.164 envelope. */
function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.replace(/[\s\-().]/g, "");
  if (!/^\+?\d{6,15}$/.test(v)) return null;
  return v;
}

function guessRegion(phone: string): string {
  if (phone.startsWith("+852") || (phone.startsWith("852") && phone.length === 11)) return "HK";
  if (phone.startsWith("+86")) return "CN";
  if (phone.startsWith("+853")) return "MO";
  if (phone.startsWith("+886")) return "TW";
  if (phone.startsWith("+65")) return "SG";
  if (phone.startsWith("+1")) return "US";
  return "";
}

export async function POST(request: NextRequest) {
  if (rateLimited(ipOf(request))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }

  const url = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!url || !key) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > 2048) return NextResponse.json({ ok: false, error: "too_large" }, { status: 413 });
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  if (body.consent !== true) {
    return NextResponse.json({ ok: false, error: "consent_required" }, { status: 422 });
  }

  const phone = normalizePhone(body.phone);
  if (!phone) {
    return NextResponse.json({ ok: false, error: "invalid_phone" }, { status: 422 });
  }

  const row = {
    phone,
    phone_region: guessRegion(phone),
    lang: clean(body.lang, 16) ?? null,
    session_id: clean(body.session_id, 64) ?? null,
    visitor_id: clean(body.vid, 64) ?? null,
    href: clean(body.href, 500) ?? null,
    referrer: clean(body.ref, 500) ?? null,
    country: request.headers.get("x-vercel-ip-country") ?? null,
    city: (() => {
      const raw = request.headers.get("x-vercel-ip-city");
      if (!raw) return null;
      try {
        return decodeURIComponent(raw).slice(0, 64);
      } catch {
        return raw.slice(0, 64);
      }
    })(),
    ua: (request.headers.get("user-agent") ?? "").slice(0, 300) || null,
    consent_at: new Date().toISOString(),
    source: "aigeneration",
  };

  const res = await fetch(`${url}/rest/v1/aigeneration_leads?on_conflict=phone`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal,resolution=merge-duplicates",
    },
    body: JSON.stringify([row]),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);

  if (!res) {
    console.error("[aigeneration-lead] network error");
    return NextResponse.json({ ok: false, error: "insert_failed" }, { status: 502 });
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error("[aigeneration-lead] insert failed", res.status, text.slice(0, 200));
    // 42P01 = table missing; the page shows a generic retry message either way.
    return NextResponse.json({ ok: false, error: "insert_failed" }, { status: 500 });
  }

  return new NextResponse(null, { status: 204 });
}
