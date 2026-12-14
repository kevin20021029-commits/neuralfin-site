// /aigeneration telemetry roll-up for the operator dashboard.
//
// Reads only the `nfaig_*` event family (see lib/campaign/events.ts), plus the
// consent-based lead table. Everything here is aggregated in memory because a
// single campaign page stays well under the 20k-row budget; if it ever grows
// past that, move the aggregation into SQL.

import { sbSelect } from "./supabase";
import { rangeStart, shanghaiDay, type RangeKey } from "./time";

type Row = {
  ts: string;
  event_name: string;
  lang: string | null;
  country: string | null;
  city: string | null;
  ua: string | null;
  params: Record<string, unknown> | null;
};

type LeadRow = {
  phone: string;
  phone_region: string | null;
  lang: string | null;
  country: string | null;
  city: string | null;
  created_at: string;
};

const EVENT_LIMIT = 20000;

const ROOM_LABEL: Record<string, string> = {
  arti: "AI 智能投研",
  play: "趣玩投资",
  up: "系统升级",
};

const DEVICE_LABEL: Record<string, string> = {
  mobile: "手机",
  tablet: "平板",
  desktop: "桌面",
  bot: "爬虫",
  unknown: "未知",
};

const SOURCE_LABEL: Record<string, string> = {
  qr: "二维码",
  direct: "直接访问",
  internal: "站内跳转",
  external: "外部链接",
};

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function top(map: Map<string, number>, n: number): { key: string; label: string; count: number }[] {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([key, count]) => ({ key, label: key, count }));
}

function bump<K>(map: Map<K, number>, key: K, by = 1) {
  map.set(key, (map.get(key) ?? 0) + by);
}

function maskPhone(phone: string): string {
  if (phone.length <= 4) return "••••";
  return `${phone.slice(0, 3)}••••${phone.slice(-3)}`;
}

export type AigPayload = {
  ok: boolean;
  range: RangeKey;
  generatedAt: string;
  truncated: boolean;
  kpi: {
    visits: number;
    visitors: number;
    leads: number;
    avgDwell: number;
    bounceRate: number;
    roomRate: number;
    ctaRate: number;
    leadRate: number;
    qrRate: number;
  };
  funnel: { key: string; label: string; count: number; rate: number }[];
  daily: { day: string; visits: number; visitors: number }[];
  hourly: { hour: number; count: number }[];
  sources: { key: string; label: string; count: number }[];
  devices: { key: string; label: string; count: number }[];
  os: { key: string; label: string; count: number }[];
  browsers: { key: string; label: string; count: number }[];
  langs: { key: string; label: string; count: number }[];
  countries: { key: string; label: string; count: number }[];
  cities: { key: string; label: string; count: number }[];
  rooms: { key: string; label: string; opens: number; avgDwell: number }[];
  scroll: { depth: number; count: number }[];
  recent: {
    sid: string;
    first: string;
    last: string;
    span: number;
    active: number;
    source: string;
    device: string;
    os: string;
    browser: string;
    lang: string;
    country: string;
    city: string;
    href: string;
    trail: string[];
  }[];
  leadsRecent: { phone: string; at: string; lang: string; region: string; country: string }[];
};

export async function loadAigeneration(range: RangeKey, now = Date.now()): Promise<AigPayload> {
  const from = rangeStart(range, now);
  const params: Record<string, string> = {
    select: "ts,event_name,lang,country,city,ua,params",
    event_name: "like.nfaig_*",
    order: "ts.asc",
  };
  if (from) params.ts = `gte.${from.toISOString()}`;

  let rows: Row[] = [];
  let truncated = false;
  try {
    const res = await sbSelect<Row>("events", params, EVENT_LIMIT);
    rows = res.rows;
    truncated = res.truncated;
  } catch (error) {
    console.error("[aigeneration-stats] events read failed", error);
  }

  type Session = {
    id: string;
    vid: string;
    first: number;
    last: number;
    active: number;
    viewed: boolean;
    scrolled: boolean;
    roomed: boolean;
    ctaed: boolean;
    leaded: boolean;
    source: string;
    device: string;
    os: string;
    browser: string;
    lang: string;
    country: string;
    city: string;
    href: string;
    qrSeen: boolean;
    trail: string[];
    rooms: Map<string, number>;
  };

  const sessions = new Map<string, Session>();
  const daily = new Map<string, { visits: Set<string>; visitors: Set<string> }>();
  const hourly = new Map<number, number>();
  const devices = new Map<string, number>();
  const os = new Map<string, number>();
  const browsers = new Map<string, number>();
  const langs = new Map<string, number>();
  const countries = new Map<string, number>();
  const cities = new Map<string, number>();
  const sources = new Map<string, number>();
  const roomOpens = new Map<string, number>();
  const roomDwell = new Map<string, { total: number; n: number }>();
  const scroll = new Map<number, number>();

  for (const row of rows) {
    const p = row.params ?? {};
    const sid = str(p.session_id) || "unknown";
    const ts = Date.parse(row.ts);
    if (!Number.isFinite(ts)) continue;

    let s = sessions.get(sid);
    if (!s) {
      const utm = str(p.utm_source);
      const src = str(p.src);
      const refKind = str(p.ref_kind);
      const refHost = str(p.ref_host);
      const source = utm || src || (refKind === "external" ? refHost || "external" : refKind) || "direct";
      s = {
        id: sid,
        vid: str(p.vid),
        first: ts,
        last: ts,
        active: 0,
        viewed: false,
        scrolled: false,
        roomed: false,
        ctaed: false,
        leaded: false,
        source,
        device: str(p.device) || "unknown",
        os: str(p.os) || "unknown",
        browser: str(p.browser) || "unknown",
        lang: row.lang || "",
        country: row.country || "",
        city: row.city || "",
        href: str(p.path),
        qrSeen: false,
        trail: [],
        rooms: new Map(),
      };
      sessions.set(sid, s);
      bump(sources, source);
    }

    s.last = Math.max(s.last, ts);
    s.first = Math.min(s.first, ts);
    s.active = Math.max(s.active, num(p.active_ms));

    const ev = row.event_name;
    if (ev === "nfaig_view") {
      s.viewed = true;
      bump(devices, s.device);
      bump(os, s.os);
      bump(browsers, s.browser);
      bump(langs, s.lang || "unknown");
      if (s.country) bump(countries, s.country);
      if (s.city) bump(cities, s.city);
    }
    if (ev === "nfaig_scroll") {
      const depth = num(p.depth);
      if (depth >= 50) s.scrolled = true;
      if (depth) bump(scroll, depth);
    }
    if (ev === "nfaig_room_open") {
      s.roomed = true;
      const room = str(p.room) || "unknown";
      bump(roomOpens, room);
      s.rooms.set(room, ts);
      s.trail.push(`开 ${ROOM_LABEL[room] ?? room}`);
    }
    if (ev === "nfaig_room_close") {
      const room = str(p.room) || "unknown";
      const dwell = num(p.dwell_ms);
      const acc = roomDwell.get(room) ?? { total: 0, n: 0 };
      acc.total += dwell;
      acc.n += 1;
      roomDwell.set(room, acc);
      s.trail.push(`关 ${ROOM_LABEL[room] ?? room} ${Math.round(dwell / 1000)}s`);
    }
    if (ev === "nfaig_cta_click") {
      s.ctaed = true;
      const target = str(p.target) || "other";
      s.trail.push(`点 ${target}`);
    }
    if (ev === "nfaig_lead") {
      s.leaded = true;
      s.trail.push("留资");
    }
    if (ev === "nfaig_qr_view") {
      s.qrSeen = true;
      s.trail.push("看到二维码");
    }

    const day = shanghaiDay(row.ts);
    const d = daily.get(day) ?? { visits: new Set<string>(), visitors: new Set<string>() };
    if (s.viewed) {
      d.visits.add(sid);
      if (s.vid) d.visitors.add(s.vid);
    }
    daily.set(day, d);

    // hour-of-day in Shanghai time
    const hour = new Date(ts + 8 * 3600_000).getUTCHours();
    bump(hourly, hour);
  }

  const list = [...sessions.values()].filter((s) => s.viewed);
  const visits = list.length;
  const visitors = new Set(list.map((s) => s.vid).filter(Boolean)).size;

  const scrolled = list.filter((s) => s.scrolled).length;
  const roomed = list.filter((s) => s.roomed).length;
  const ctaed = list.filter((s) => s.ctaed).length;
  const leaded = list.filter((s) => s.leaded).length;
  const bounced = list.filter((s) => !s.roomed && !s.ctaed).length;
  const dwellTotal = list.reduce((acc, s) => acc + s.active, 0);

  const rate = (n: number) => (visits ? Math.round((n / visits) * 1000) / 10 : 0);

  // leads (consent-based table; may not exist yet)
  let leadsRecent: AigPayload["leadsRecent"] = [];
  let leadsTotal = leaded;
  try {
    const leadParams: Record<string, string> = {
      select: "phone,phone_region,lang,country,city,created_at",
      order: "created_at.desc",
    };
    if (from) leadParams.created_at = `gte.${from.toISOString()}`;
    const { rows: leadRows } = await sbSelect<LeadRow>("aigeneration_leads", leadParams, 500);
    leadsTotal = leadRows.length;
    leadsRecent = leadRows.slice(0, 30).map((l) => ({
      phone: maskPhone(l.phone),
      at: l.created_at,
      lang: l.lang ?? "",
      region: l.phone_region ?? "",
      country: l.country ?? "",
    }));
  } catch {
    /* table absent → keep the event-derived count */
  }

  return {
    ok: true,
    range,
    generatedAt: new Date(now).toISOString(),
    truncated,
    kpi: {
      visits,
      visitors,
      leads: leadsTotal,
      avgDwell: visits ? Math.round(dwellTotal / visits / 100) / 10 : 0,
      bounceRate: rate(bounced),
      roomRate: rate(roomed),
      ctaRate: rate(ctaed),
      leadRate: rate(leadsTotal),
      qrRate: rate(list.filter((s) => s.qrSeen).length),
    },
    funnel: [
      { key: "view", label: "访问页面", count: visits, rate: 100 },
      { key: "room", label: "展开板块", count: roomed, rate: rate(roomed) },
      { key: "cta", label: "点击下载/外链", count: ctaed, rate: rate(ctaed) },
      { key: "lead", label: "留下联系方式", count: leadsTotal, rate: rate(leadsTotal) },
    ],
    daily: [...daily.entries()]
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([day, d]) => ({ day, visits: d.visits.size, visitors: d.visitors.size })),
    hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, count: hourly.get(hour) ?? 0 })),
    sources: top(sources, 12).map((s) => ({
      ...s,
      label: SOURCE_LABEL[s.key] ?? s.key,
    })),
    devices: top(devices, 8).map((d) => ({ ...d, label: DEVICE_LABEL[d.key] ?? d.key })),
    os: top(os, 10),
    browsers: top(browsers, 10),
    langs: top(langs, 8),
    countries: top(countries, 10),
    cities: top(cities, 10),
    rooms: [...roomOpens.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([key, opens]) => {
        const acc = roomDwell.get(key);
        return {
          key,
          label: ROOM_LABEL[key] ?? key,
          opens,
          avgDwell: acc && acc.n ? Math.round(acc.total / acc.n / 100) / 10 : 0,
        };
      }),
    scroll: [25, 50, 75, 100].map((depth) => ({ depth, count: scroll.get(depth) ?? 0 })),
    recent: list
      .sort((a, b) => b.last - a.last)
      .slice(0, 60)
      .map((s) => ({
        sid: s.id.length > 12 ? `${s.id.slice(0, 4)}…${s.id.slice(-4)}` : s.id,
        first: new Date(s.first).toISOString(),
        last: new Date(s.last).toISOString(),
        span: Math.round((s.last - s.first) / 1000),
        active: Math.round(s.active / 1000),
        source: SOURCE_LABEL[s.source] ?? s.source,
        device: DEVICE_LABEL[s.device] ?? s.device,
        os: s.os,
        browser: s.browser,
        lang: s.lang,
        country: s.country,
        city: s.city,
        href: s.href,
        trail: s.trail.slice(0, 12),
      })),
    leadsRecent,
  };
}
