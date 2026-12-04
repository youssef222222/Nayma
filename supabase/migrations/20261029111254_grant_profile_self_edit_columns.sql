/*
# Restore authenticated profile editing for user-owned presentation fields

1. Purpose
- Restore the Data API privileges required for signed-in users to save their own profile presentation settings.
- Keep the existing row-level security policy as the authorization boundary.

2. Modified table
- `public.profiles`
- Allow authenticated users to update only `display_name`, `avatar_url`, and `banner_url` through the Data API.
- No rows, columns, values, or existing policies are deleted or changed.

3. Security
- The existing `update_own_profile` policy continues to require `auth.uid() = id`.
- Sensitive columns such as staff status, suspension status, notification settings, and timestamps remain outside the user's column grant.

4. Important notes
- Grants control which columns can be reached; the existing row-level policy still controls which profile row can be changed.
- This fixes the permission-denied error shown when saving profile details after authentication.
*/

GRANT UPDATE (display_name, avatar_url, banner_url) ON public.profiles TO authenticated;