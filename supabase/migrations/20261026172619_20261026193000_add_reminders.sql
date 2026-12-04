/*
# Add personal reminders

1. New Tables
- `reminders`
  - `id` (uuid, primary key)
  - `user_id` (uuid, owner, defaults to the authenticated user)
  - `title` (text, the reminder name)
  - `description` (text, optional extra details)
  - `due_date` (date, the date the reminder is due)
  - `due_time` (time, optional time for the reminder)
  - `category` (text, one of bills, subscriptions, health, nutrition, or other)
  - `repeat_type` (text, one of none, weekly, monthly, or yearly)
  - `is_completed` (boolean, whether the current reminder is completed)
  - `created_at` and `updated_at` (timestamps)

2. Security
- Enable RLS on `reminders`.
- Grant CRUD access to authenticated users only.
- Add separate owner-scoped SELECT, INSERT, UPDATE, and DELETE policies.
- The owner is filled from `auth.uid()` by default and cannot be changed to another user.

3. Important Notes
- Reminders are intentionally separate from daily tasks so the Planner remains focused on important activities scheduled into the day.
- Repeat settings describe the next due date; the first version keeps the record editable and does not create timeline tasks.
- This migration is safe to re-run because the table is created idempotently and policies are replaced by name.
*/

CREATE TABLE IF NOT EXISTS public.reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  due_date date NOT NULL,
  due_time time,
  category text NOT NULL DEFAULT 'other' CHECK (category IN ('bills', 'subscriptions', 'health', 'nutrition', 'other')),
  repeat_type text NOT NULL DEFAULT 'none' CHECK (repeat_type IN ('none', 'weekly', 'monthly', 'yearly')),
  is_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reminders TO authenticated;

DROP POLICY IF EXISTS "select_own_reminders" ON public.reminders;
CREATE POLICY "select_own_reminders" ON public.reminders FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_reminders" ON public.reminders;
CREATE POLICY "insert_own_reminders" ON public.reminders FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_reminders" ON public.reminders;
CREATE POLICY "update_own_reminders" ON public.reminders FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_reminders" ON public.reminders;
CREATE POLICY "delete_own_reminders" ON public.reminders FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS reminders_user_due_date_idx ON public.reminders (user_id, due_date);
