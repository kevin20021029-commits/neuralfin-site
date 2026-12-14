import { NextRequest, NextResponse } from "next/server";
import { requestAuthed } from "@/lib/backend/auth";
import { loadAigeneration } from "@/lib/backend/aigeneration";
import { RANGES, type RangeKey } from "@/lib/backend/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 30_000;
const STALE_MAX_MS = 10 * 60_000;
const cache = new Map<string, { at: number; payload: Awaited<ReturnType<typeof loadAigeneration>> }>();
const pending = new Map<string, Promise<Awaited<ReturnType<typeof loadAigeneration>>>>();

export async function GET(request: NextRequest) {
  if (!requestAuthed(request)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const raw = new URL(request.url).searchParams.get("range") ?? "7";
  const range: RangeKey = (RANGES as readonly string[]).includes(raw) ? (raw as RangeKey) : "7";

  const hit = cache.get(range);
  const now = Date.now();
  if (hit && now - hit.at < CACHE_TTL_MS) {
    return NextResponse.json(hit.payload, { headers: { "cache-control": "no-store", "x-cache": "hit" } });
  }

  let task = pending.get(range);
  if (!task) {
    task = loadAigeneration(range, now).finally(() => pending.delete(range));
    pending.set(range, task);
  }

  try {
    const payload = await task;
    cache.set(range, { at: Date.now(), payload });
    return NextResponse.json(payload, { headers: { "cache-control": "no-store", "x-cache": "miss" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (hit && Date.now() - hit.at < STALE_MAX_MS) {
      return NextResponse.json(hit.payload, { headers: { "cache-control": "no-store", "x-cache": "stale" } });
    }
    return NextResponse.json({ ok: false, error: "load_failed", message }, { status: 500 });
  }
}
