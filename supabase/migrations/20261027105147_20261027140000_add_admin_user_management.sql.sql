/*
# Add admin user management: suspension, super-admin, presence tracking

1. Modified Tables
- `profiles.is_suspended` — when true, user is blocked from the app but data preserved.
- `profiles.is_super_admin` — principal admin who can manage admins and delete users.
- `profiles.last_seen_at` — updated by frontend for presence tracking.
- `profiles.suspended_at` — when suspension was applied.

2. New SECURITY DEFINER Functions
- `admin_list_profiles()` — returns json array of all profiles + email for staff dashboard.
- `admin_toggle_suspension(target, suspend)` — super-admin only.
- `admin_toggle_staff(target, grant)` — super-admin only.
- `admin_delete_user(target)` — super-admin only, cascades to all user data.
- `admin_update_last_seen()` — any authenticated user, updates presence timestamp.

3. Security
- is_suspended, is_super_admin, last_seen_at, suspended_at are NOT browser-writable.
- Admin functions verify caller permissions internally.
- Grants restricted to authenticated only.
*/

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_super_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_seen_at timestamptz,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz;

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (user_type, display_name, avatar_url, banner_url) ON public.profiles TO authenticated;
GRANT ALL PRIVILEGES ON public.profiles TO service_role;

CREATE OR REPLACE FUNCTION public.admin_list_profiles()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_staff = true) THEN
    RAISE EXCEPTION 'Permission denied: staff access required';
  END IF;

  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) INTO result
  FROM (
    SELECT
      pr.id,
      u.email::text AS email,
      pr.display_name,
      pr.user_type::text AS user_type,
      pr.is_staff,
      pr.is_super_admin,
      pr.is_suspended,
      pr.suspended_at,
      pr.last_seen_at,
      pr.created_at
    FROM public.profiles pr
    LEFT JOIN auth.users u ON u.id = pr.id
    ORDER BY pr.created_at DESC
  ) t;

  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_toggle_suspension(p_target uuid, p_suspend boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_super_admin = true) THEN
    RAISE EXCEPTION 'Permission denied: super-admin access required';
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

CREATE OR REPLACE FUNCTION public.admin_toggle_staff(p_target uuid, p_grant boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_super_admin = true) THEN
    RAISE EXCEPTION 'Permission denied: super-admin access required';
  END IF;

  IF p_target = auth.uid() AND p_grant = false THEN
    RAISE EXCEPTION 'You cannot revoke your own staff access';
  END IF;

  UPDATE public.profiles SET is_staff = p_grant WHERE id = p_target;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_user(p_target uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_super_admin = true) THEN
    RAISE EXCEPTION 'Permission denied: super-admin access required';
  END IF;

  IF p_target = auth.uid() THEN
    RAISE EXCEPTION 'You cannot delete your own account';
  END IF;

  DELETE FROM auth.users WHERE id = p_target;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_last_seen()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;
  UPDATE public.profiles SET last_seen_at = now() WHERE id = auth.uid();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_list_profiles() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_toggle_suspension(uuid, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_toggle_staff(uuid, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_update_last_seen() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.admin_list_profiles() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_toggle_suspension(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_toggle_staff(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_last_seen() TO authenticated;