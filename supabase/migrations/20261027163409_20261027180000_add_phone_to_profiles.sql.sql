/*
# Add phone column to profiles

1. Changes to `profiles` table
- Add `phone` text column (nullable) so users can store their phone number at signup.
2. Security
- No policy changes needed; existing UPDATE/INSERT policies on profiles already cover the new column.
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone text;
