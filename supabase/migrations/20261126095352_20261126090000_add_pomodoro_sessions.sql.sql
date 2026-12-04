/*
# Add Pomodoro sessions table

1. New Tables
- `pomodoro_sessions`
  - `id` (uuid, PK)
  - `user_id` (uuid, NOT NULL, DEFAULT auth.uid(), FK to auth.users ON DELETE CASCADE)
  - `task_id` (uuid, nullable, FK to tasks ON DELETE SET NULL — links a pomodoro to a specific task)
  - `duration_minutes` (int, NOT NULL, check >= 1 and <= 120)
  - `session_type` (text, NOT NULL, CHECK in 'focus','short_break','long_break')
  - `completed` (boolean, NOT NULL, DEFAULT false)
  - `started_at` (timestamptz, NOT NULL, DEFAULT now())
  - `completed_at` (timestamptz, nullable)
  - `created_at` (timestamptz, DEFAULT now())

2. Security
- Enable RLS on `pomodoro_sessions`.
- GRANT SELECT, INSERT, UPDATE, DELETE TO authenticated only (app has sign-in).
- Owner-scoped CRUD policies: each authenticated user can only access their own sessions.
- Index on user_id + started_at for stats queries.

3. Notes
- `session_type` distinguishes focus sessions from breaks.
- `task_id` is optional — a pomodoro can be free-floating or tied to a task.
- `completed` tracks whether the session ran to completion (vs interrupted).
*/

CREATE TABLE IF NOT EXISTS pomodoro_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  task_id uuid REFERENCES tasks(id) ON DELETE SET NULL,
  duration_minutes int NOT NULL CHECK (duration_minutes >= 1 AND duration_minutes <= 120),
  session_type text NOT NULL CHECK (session_type IN ('focus','short_break','long_break')),
  completed boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE pomodoro_sessions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON pomodoro_sessions TO authenticated;

CREATE INDEX IF NOT EXISTS idx_pomodoro_user_started ON pomodoro_sessions (user_id, started_at DESC);

DROP POLICY IF EXISTS "select_own_pomodoro" ON pomodoro_sessions;
CREATE POLICY "select_own_pomodoro"
  ON pomodoro_sessions FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_pomodoro" ON pomodoro_sessions;
CREATE POLICY "insert_own_pomodoro"
  ON pomodoro_sessions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_pomodoro" ON pomodoro_sessions;
CREATE POLICY "update_own_pomodoro"
  ON pomodoro_sessions FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_pomodoro" ON pomodoro_sessions;
CREATE POLICY "delete_own_pomodoro"
  ON pomodoro_sessions FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
