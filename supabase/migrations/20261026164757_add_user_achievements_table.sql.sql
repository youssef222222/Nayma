/*
# Add user_achievements table

1. New Tables
- `user_achievements`
  - `id` (uuid, primary key)
  - `user_id` (uuid, not null, defaults to auth.uid(), references auth.users ON DELETE CASCADE)
  - `achievement_key` (text, not null — e.g. "first_task", "week_streak")
  - `unlocked_at` (timestamptz, defaults to now())
  - Unique constraint on (user_id, achievement_key) so each achievement is recorded once per user

2. Security
- Enable RLS on `user_achievements`.
- Grant SELECT, INSERT, UPDATE, DELETE to `authenticated` only (app requires sign-in).
- Owner-scoped CRUD: each authenticated user can only access their own achievement rows.

3. Notes
- The frontend computes achievement eligibility from existing stats (doneTasks, streak, activeDays).
- This table persists the *record* of when each achievement was unlocked, so the user can
  view all unlocked achievements and the date they were earned.
- INSERT uses `user_id uuid NOT NULL DEFAULT auth.uid()` so the client can insert
  without explicitly passing user_id.
*/

CREATE TABLE IF NOT EXISTS user_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_key text NOT NULL,
  unlocked_at timestamptz DEFAULT now(),
  UNIQUE (user_id, achievement_key)
);

ALTER TABLE user_achievements ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON user_achievements TO authenticated;

DROP POLICY IF EXISTS "select_own_achievements" ON user_achievements;
CREATE POLICY "select_own_achievements"
ON user_achievements FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_achievements" ON user_achievements;
CREATE POLICY "insert_own_achievements"
ON user_achievements FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_achievements" ON user_achievements;
CREATE POLICY "update_own_achievements"
ON user_achievements FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_achievements" ON user_achievements;
CREATE POLICY "delete_own_achievements"
ON user_achievements FOR DELETE
TO authenticated USING (auth.uid() = user_id);
