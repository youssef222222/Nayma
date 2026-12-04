/*
# Add notifications_enabled column and self_delete_account RPC

1. Changes to `profiles` table
- Add `notifications_enabled` boolean column (default true) so users can toggle notifications on/off from settings.

2. New RPC: `self_delete_account`
- SECURITY DEFINER function that allows an authenticated user to delete their own account.
- Deletes the user's profile row, then deletes the auth.users entry.
- Super admin accounts are protected and cannot self-delete.
- Revoked from PUBLIC/anon, granted to authenticated only.

3. Security
- The `notifications_enabled` column is user-editable via standard UPDATE RLS on profiles (already exists).
- `self_delete_account` is SECURITY DEFINER because deleting from `auth.users` requires elevated privileges.
- The function checks `is_super_admin` before proceeding and refuses to delete super admin accounts.
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS notifications_enabled boolean NOT NULL DEFAULT true;

-- Self-delete account RPC
CREATE OR REPLACE FUNCTION self_delete_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_super_admin boolean;
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT is_super_admin INTO v_is_super_admin FROM profiles WHERE id = v_user_id;
  IF v_is_super_admin THEN
    RAISE EXCEPTION 'Super admin accounts cannot be deleted';
  END IF;

  DELETE FROM profiles WHERE id = v_user_id;
  DELETE FROM auth.users WHERE id = v_user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION self_delete_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION self_delete_account() TO authenticated;
