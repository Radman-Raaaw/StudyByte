/*
# Add quest rewards and daily reminder settings

1. New Tables
- `quest_claims` records which daily quest rewards have been claimed.
- `daily_reminders` stores the shared demo workspace reminder preference and the last date a nudge was sent.
2. Columns
- `quest_claims.id`, `quest_date`, `quest_code`, `xp`, and `claimed_at` identify a claimed quest reward.
- `daily_reminders.id`, `enabled`, `reminder_time`, `last_notified_date`, `created_at`, and `updated_at` store the reminder setting and delivery checkpoint.
3. Security
- Row-level security is enabled on both tables.
- This no-sign-in demo workspace intentionally allows anon and authenticated roles to read and manage these shared demo rows.
- CRUD policies are separated by operation and grants are limited to the operations used by the app.
4. Important Notes
- A unique date/code pair prevents a daily quest reward from being claimed twice.
- The browser can show a notification while the study space is open after permission is granted; the app also shows an in-app nudge when the reminder is due.
*/

CREATE TABLE IF NOT EXISTS public.quest_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_date date NOT NULL,
  quest_code text NOT NULL,
  xp integer NOT NULL CHECK (xp > 0),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quest_date, quest_code)
);

CREATE TABLE IF NOT EXISTS public.daily_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enabled boolean NOT NULL DEFAULT true,
  reminder_time time NOT NULL DEFAULT '16:00',
  last_notified_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.quest_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_reminders ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.quest_claims TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_reminders TO anon, authenticated;

DROP POLICY IF EXISTS "Shared workspace quest claims read" ON public.quest_claims;
CREATE POLICY "Shared workspace quest claims read" ON public.quest_claims FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Shared workspace quest claims create" ON public.quest_claims;
CREATE POLICY "Shared workspace quest claims create" ON public.quest_claims FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Shared workspace quest claims update" ON public.quest_claims;
CREATE POLICY "Shared workspace quest claims update" ON public.quest_claims FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Shared workspace quest claims delete" ON public.quest_claims;
CREATE POLICY "Shared workspace quest claims delete" ON public.quest_claims FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Shared workspace reminders read" ON public.daily_reminders;
CREATE POLICY "Shared workspace reminders read" ON public.daily_reminders FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Shared workspace reminders create" ON public.daily_reminders;
CREATE POLICY "Shared workspace reminders create" ON public.daily_reminders FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Shared workspace reminders update" ON public.daily_reminders;
CREATE POLICY "Shared workspace reminders update" ON public.daily_reminders FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Shared workspace reminders delete" ON public.daily_reminders;
CREATE POLICY "Shared workspace reminders delete" ON public.daily_reminders FOR DELETE TO anon, authenticated USING (true);

INSERT INTO public.daily_reminders (enabled, reminder_time)
SELECT true, '16:00'
WHERE NOT EXISTS (SELECT 1 FROM public.daily_reminders);