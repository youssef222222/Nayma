/*
# Allow staff to suspend and delete non-super-admin users

1. Changes to `admin_toggle_suspension` RPC
- Permission check changed from `is_super_admin` to `is_staff` (staff can now suspend/unsuspend users).
- Super admin accounts remain protected: staff cannot suspend a super admin.
- Self-suspension protection kept.

2. Changes to `admin_delete_user` RPC
- Permission check changed from `is_super_admin` to `is_staff` (staff can now delete users).
- Super admin accounts are now protected: staff cannot delete a super admin.
- Self-deletion protection kept.

3. `admin_toggle_staff` stays super-admin-only
- Granting/revoking staff status remains a super-admin privilege.

4. `admin_list_profiles` stays staff-accessible (already is).
*/

CREATE OR REPLACE FUNCTION admin_toggle_suspension(p_target uuid, p_suspend boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_staff = true) THEN
    RAISE EXCEPTION 'Permission denied: staff access required';
  END IF;

  IF p_target = auth.uid() THEN
    RAISE EXCEPTION 'You cannot suspend your own account';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = p_target AND pr.is_super_admin = true) THEN
    RAISE EXCEPTION 'Cannot suspend a super-admin account';
  END IF;

  IF p_suspend THEN
    UPDATE public.profiles SET is_suspended = true, suspended_at = now() WHERE id = p_target;
  ELSE
    UPDATE public.profiles SET is_suspended = false, suspended_at = NULL WHERE id = p_target;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION admin_delete_user(p_target uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_staff = true) THEN
    RAISE EXCEPTION 'Permission denied: staff access required';
  END IF;

  IF p_target = auth.uid() THEN
    RAISE EXCEPTION 'You cannot delete your own account';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = p_target AND pr.is_super_admin = true) THEN
    RAISE EXCEPTION 'Cannot delete a super-admin account';
  END IF;

  DELETE FROM auth.users WHERE id = p_target;
END;
$$;
