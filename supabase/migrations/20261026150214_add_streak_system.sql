/*
# Add Streak System

1. New Tables
- `streak_freezes` — records each "freeze" a user applies to protect their streak on a missed day.
  - `id` (uuid, PK)
  - `user_id` (uuid, FK -> auth.users, DEFAULT auth.uid())
  - `freeze_date` (date, the day the freeze covers)
  - `created_at` (timestamptz)
  - Unique constraint on (user_id, freeze_date) — one freeze per day.

2. Modified Tables
- `profiles` — add two columns:
  - `streak_freezes_granted` (integer, default 2) — how many freezes the user currently has available.
  - `best_streak` (integer, default 0) — longest streak ever achieved (updated automatically).

3. Security
- Enable RLS on `streak_freezes`.
- Grant SELECT, INSERT to `authenticated`.
- Owner-scoped policies: users can only see/insert their own freezes.
- Grant UPDATE on `profiles` for the new streak columns (column-restricted).
- No DELETE on streak_freezes — a freeze is permanent once used.
*/

-- Add streak columns to profiles
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'streak_freezes_granted'
  ) THEN
    ALTER TABLE profiles ADD COLUMN streak_freezes_granted integer NOT NULL DEFAULT 2;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'best_streak'
  ) THEN
    ALTER TABLE profiles ADD COLUMN best_streak integer NOT NULL DEFAULT 0;
  END IF;
END $$;

-- Create streak_freezes table
CREATE TABLE IF NOT EXISTS streak_freezes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  freeze_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, freeze_date)
);

ALTER TABLE streak_freezes ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON streak_freezes TO authenticated;

DROP POLICY IF EXISTS "select_own_freezes" ON streak_freezes;
CREATE POLICY "select_own_freezes"
ON streak_freezes FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_freezes" ON streak_freezes;
CREATE POLICY "insert_own_freezes"
ON streak_freezes FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

-- Allow updating the new streak columns on profiles
-- (existing UPDATE grant on profiles already covers all columns, but be explicit)
GRANT UPDATE (streak_freezes_granted, best_streak) ON profiles TO authenticated;

-- Index for fast lookups
CREATE INDEX IF NOT EXISTS idx_streak_freezes_user_date ON streak_freezes (user_id, freeze_date);