/*
# Add banner column to profiles

1. Changes
- Add `banner_url` column (text, nullable) to `profiles` table.
- This stores a gradient/banner identifier that the user picks on their profile page.

2. Security
- No new tables. RLS already enabled on `profiles`.
- Existing UPDATE policy covers this column (users can update their own profile).
- Grant UPDATE on `banner_url` column to `authenticated` so the Data API can write it.
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS banner_url text;

GRANT UPDATE (banner_url) ON profiles TO authenticated;