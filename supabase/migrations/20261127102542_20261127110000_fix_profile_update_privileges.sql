/*
# Restore safe self-profile updates

1. Purpose
- Fix the permission error that prevents signed-in users from saving their own profile preferences.

2. Modified table
- `profiles`
- Allow authenticated users to update only their own user-editable fields:
  `user_type`, `display_name`, `avatar_url`, `banner_url`, `notifications_enabled`, and `theme_preference`.
- Keep sensitive role, suspension, activity, ownership, and streak fields outside direct client updates.

3. Security
- The existing `update_own_profile` row policy remains the row-level ownership check.
- Column-level privileges limit what an authenticated browser can change even on its own row.
- No privileges are granted to `anon`.

4. Notes
- Profile fields that require administrator approval, such as phone changes, remain handled by the existing request flow.
*/

REVOKE UPDATE ON profiles FROM authenticated;
GRANT UPDATE (user_type, display_name, avatar_url, banner_url, notifications_enabled, theme_preference) ON profiles TO authenticated;
