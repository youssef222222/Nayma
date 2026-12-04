/*
# Add habit reminders (water, exercise, etc.)

Adds support for reminders that don't involve money — like "drink water 5 times a day".
These reminders are tracked by daily completion count (not by payment history).

1. Modified tables
- `reminders`: added `is_habit` (boolean, default false) and `daily_target` (int, default 1).
  When `is_habit` is true, the reminder is a recurring daily habit (e.g. "drink water").
  `daily_target` is how many times per day the habit should be done.
  `amount` stays null for habits — no payment is recorded.

2. New tables
- `reminder_habit_logs`: one row per habit completion (e.g. each glass of water).
  - `id` uuid PK
  - `user_id` uuid NOT NULL DEFAULT auth.uid() (owner)
  - `reminder_id` uuid FK to reminders ON DELETE CASCADE
  - `log_date` date NOT NULL (the day this completion counts toward)
  - `created_at` timestamptz DEFAULT now()

3. Security
- RLS enabled on `reminder_habit_logs`.
- CRUD granted to `authenticated` only (app has sign-in).
- Owner-scoped policies using auth.uid() = user_id.
- `is_habit` and `daily_target` columns on `reminders` are covered by existing reminder policies.
*/

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reminders' AND column_name = 'is_habit') THEN
    ALTER TABLE reminders ADD COLUMN is_habit boolean NOT NULL DEFAULT false;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reminders' AND column_name = 'daily_target') THEN
    ALTER TABLE reminders ADD COLUMN daily_target int NOT NULL DEFAULT 1;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS reminder_habit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  reminder_id uuid NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
  log_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_habit_logs_reminder_date ON reminder_habit_logs(reminder_id, log_date);

ALTER TABLE reminder_habit_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON reminder_habit_logs TO authenticated;

DROP POLICY IF EXISTS "select_own_habit_logs" ON reminder_habit_logs;
CREATE POLICY "select_own_habit_logs" ON reminder_habit_logs FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_habit_logs" ON reminder_habit_logs;
CREATE POLICY "insert_own_habit_logs" ON reminder_habit_logs FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_habit_logs" ON reminder_habit_logs;
CREATE POLICY "update_own_habit_logs" ON reminder_habit_logs FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_habit_logs" ON reminder_habit_logs;
CREATE POLICY "delete_own_habit_logs" ON reminder_habit_logs FOR DELETE
  TO authenticated USING (auth.uid() = user_id);
