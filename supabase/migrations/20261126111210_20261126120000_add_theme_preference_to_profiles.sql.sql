/*
# Add theme preference to profiles

## Summary
Adds a `theme_preference` column to the `profiles` table so each user's
dark/light mode choice is persisted in the database. When a user logs in
from a new browser, the app reads this column and applies the saved theme
instead of defaulting to the system preference.

## Changes
1. New column on `profiles`:
   - `theme_preference` (text, NOT NULL, DEFAULT 'system')
     - Values: 'dark', 'light', or 'system'
     - 'system' means follow the browser/OS preference (current behavior)

2. Grants:
   - Grant UPDATE on `theme_preference` column to `authenticated` so users
     can save their own theme choice via the Data API.

3. RLS:
   - No new policies needed — existing profile UPDATE policy already
     covers ownership checks (auth.uid() = id).
*/

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS theme_preference text NOT NULL DEFAULT 'system'
  CHECK (theme_preference IN ('dark', 'light', 'system'));

GRANT UPDATE (theme_preference) ON public.profiles TO authenticated;
