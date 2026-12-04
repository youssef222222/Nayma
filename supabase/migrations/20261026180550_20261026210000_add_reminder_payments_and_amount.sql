/*
# Add reminder amount column and payment history

1. Changes to existing tables
- `reminders`: add `amount` (numeric, nullable) so the user can record how much a bill/subscription costs.
  Uses ADD COLUMN IF NOT EXISTS so it is safe to re-run.

2. New Tables
- `reminder_payments`
  - `id` (uuid, primary key)
  - `user_id` (uuid, owner, defaults to the authenticated user)
  - `reminder_id` (uuid, references reminders, cascade on delete)
  - `amount` (numeric, nullable — the amount paid, if recorded)
  - `paid_date` (date, the date the payment was made)
  - `periods` (integer, how many periods were paid in this payment, default 1)
  - `note` (text, optional note)
  - `created_at` (timestamptz)

3. Security
- Enable RLS on `reminder_payments`.
- Grant CRUD to `authenticated` only.
- Owner-scoped policies: a user can only access payment rows they own.
- `user_id` defaults to `auth.uid()` so inserts that omit it still satisfy WITH CHECK.

4. Important Notes
- Each time a recurring reminder is marked as paid, a payment row is recorded so the user can track history.
- The amount is optional — works for reminders with no known price.
- This migration is safe to re-run: column addition and table creation use IF NOT EXISTS, and policies are dropped before recreate.
*/

ALTER TABLE public.reminders ADD COLUMN IF NOT EXISTS amount numeric(10, 2);

CREATE TABLE IF NOT EXISTS public.reminder_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  reminder_id uuid NOT NULL REFERENCES public.reminders(id) ON DELETE CASCADE,
  amount numeric(10, 2),
  paid_date date NOT NULL DEFAULT CURRENT_DATE,
  periods integer NOT NULL DEFAULT 1,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.reminder_payments ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reminder_payments TO authenticated;

DROP POLICY IF EXISTS "select_own_payments" ON public.reminder_payments;
CREATE POLICY "select_own_payments" ON public.reminder_payments FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_payments" ON public.reminder_payments;
CREATE POLICY "insert_own_payments" ON public.reminder_payments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_payments" ON public.reminder_payments;
CREATE POLICY "update_own_payments" ON public.reminder_payments FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_payments" ON public.reminder_payments;
CREATE POLICY "delete_own_payments" ON public.reminder_payments FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS reminder_payments_user_idx ON public.reminder_payments (user_id, paid_date DESC);
CREATE INDEX IF NOT EXISTS reminder_payments_reminder_idx ON public.reminder_payments (reminder_id);
