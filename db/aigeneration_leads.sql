-- /aigeneration — consent-based lead capture.
--
-- Run once in Supabase → SQL Editor. Safe to re-run.
--
-- Why a separate table: the analytics console reads `events` broadly, and a
-- phone number must never sit next to a behavioural trail. Keeping leads apart
-- also makes the retention rule enforceable — deleting a lead is one row here,
-- and no analytics row can be used to reconstruct it.

create table if not exists public.aigeneration_leads (
  id            bigserial primary key,
  created_at    timestamptz not null default now(),
  consent_at    timestamptz not null,
  phone         text not null,
  phone_region  text,
  lang          text,
  session_id    text,
  visitor_id    text,
  href          text,
  referrer      text,
  country       text,
  city          text,
  ua            text,
  source        text not null default 'aigeneration'
);

-- One row per number; a repeat submission refreshes the contact time instead of
-- stacking duplicates. The API uses ?on_conflict=phone, so this index is required.
create unique index if not exists aigeneration_leads_phone_key
  on public.aigeneration_leads (phone);

create index if not exists aigeneration_leads_created_at_idx
  on public.aigeneration_leads (created_at desc);

-- Service role only. No anon/authenticated access: the public page writes
-- through /api/aigeneration/lead, which runs server-side.
alter table public.aigeneration_leads enable row level security;

-- Retention: decide a period (for example 12 months after the event) and run
-- it on a schedule, or delete on request:
--   delete from public.aigeneration_leads where phone = '+85212345678';
