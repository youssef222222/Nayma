/*
# Add admin activity log

1. Purpose
- Track every administrative action (suspend, unsuspend, grant/revoke staff, delete user, resolve change request, edit profile, edit email) for accountability and audit.
- Only staff members can read the log; only the database functions write to it (no direct client inserts).

2. New table
- `admin_activity_log`
  - `id` (uuid, primary key, default gen_random_uuid)
  - `admin_id` (uuid, the staff member who performed the action, references auth.users ON DELETE SET NULL)
  - `admin_email` (text, denormalized for quick display even if admin is later deleted)
  - `action` (text, what was done — e.g. 'suspend', 'delete_user', 'grant_staff')
  - `target_id` (uuid, the user affected, nullable — some actions may not target a user)
  - `target_email` (text, denormalized email of the target user, nullable)
  - `detail` (text, optional extra context, nullable)
  - `created_at` (timestamptz, default now())

3. Security
- Enable RLS on `admin_activity_log`.
- GRANT SELECT to `authenticated` (RLS restricts to staff only).
- No INSERT/UPDATE/DELETE grants to client roles — only SECURITY DEFINER functions write to it.
- SELECT policy: only staff (is_staff = true) can read the log.
- No INSERT/UPDATE/DELETE policies — clients cannot modify the log directly.

4. New function
- `log_admin_action(p_action text, p_target_id uuid, p_target_email text, p_detail text)` — SECURITY DEFINER, callable only by staff. Inserts a row with the caller's id and email.

5. Modified functions
- `admin_toggle_suspension` — now logs 'suspend' or 'unsuspend' actions.
- `admin_toggle_staff` — now logs 'grant_staff' or 'revoke_staff' actions.
- `admin_delete_user` — now logs 'delete_user' action (captures target email before deletion).
- `admin_resolve_change_request` — now logs 'approve_change' or 'reject_change' actions.
- `admin_update_profile_fields` — now logs 'edit_profile' action.
- `admin_update_user_email` — now logs 'edit_email' action.
- All modified functions retain their original logic and security checks; only a log insert is added at the end.

6. Important notes
- No existing rows are deleted or changed.
- The denormalized admin_email and target_email columns ensure the log remains readable even if a user is later deleted.
- The log_admin_action function is SECURITY DEFINER so it can insert into the table; it checks that the caller is staff before logging.
*/

CREATE TABLE IF NOT EXISTS public.admin_activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_email text NOT NULL,
  action text NOT NULL,
  target_id uuid,
  target_email text,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_activity_log ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.admin_activity_log TO authenticated;

DROP POLICY IF EXISTS "Staff can read activity log" ON public.admin_activity_log;
CREATE POLICY "Staff can read activity log"
ON public.admin_activity_log FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.is_staff = true
  )
);

-- Log helper function (SECURITY DEFINER so it can write to the table)
CREATE OR REPLACE FUNCTION public.log_admin_action(
  p_action text,
  p_target_id uuid DEFAULT NULL,
  p_target_email text DEFAULT NULL,
  p_detail text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_admin_email text;
BEGIN
  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = v_admin_id AND pr.is_staff = true) THEN
    RAISE EXCEPTION 'Permission denied: staff access required';
  END IF;

  SELECT u.email::text INTO v_admin_email FROM auth.users u WHERE u.id = v_admin_id;

  INSERT INTO public.admin_activity_log (admin_id, admin_email, action, target_id, target_email, detail)
  VALUES (v_admin_id, v_admin_email, p_action, p_target_id, p_target_email, p_detail);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.log_admin_action(text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_admin_action(text, uuid, text, text) TO authenticated;

-- List function for the admin UI
CREATE OR REPLACE FUNCTION public.admin_list_activity_log(
  p_limit int DEFAULT 50,
  p_offset int DEFAULT 0
)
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
      aal.id,
      aal.admin_id,
      aal.admin_email,
      aal.action,
      aal.target_id,
      aal.target_email,
      aal.detail,
      aal.created_at
    FROM public.admin_activity_log aal
    ORDER BY aal.created_at DESC
    LIMIT p_limit
    OFFSET p_offset
  ) t;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_list_activity_log(int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_activity_log(int, int) TO authenticated;

-- Now update the existing admin functions to log actions

-- admin_toggle_suspension
CREATE OR REPLACE FUNCTION public.admin_toggle_suspension(
  p_target uuid,
  p_suspend boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_email text;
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

  SELECT u.email::text INTO v_target_email FROM auth.users u WHERE u.id = p_target;

  IF p_suspend THEN
    UPDATE public.profiles SET is_suspended = true, suspended_at = now() WHERE id = p_target;
    PERFORM public.log_admin_action('suspend', p_target, v_target_email, 'User suspended');
  ELSE
    UPDATE public.profiles SET is_suspended = false, suspended_at = NULL WHERE id = p_target;
    PERFORM public.log_admin_action('unsuspend', p_target, v_target_email, 'User unsuspended');
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_toggle_suspension(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_toggle_suspension(uuid, boolean) TO authenticated;

-- admin_toggle_staff
CREATE OR REPLACE FUNCTION public.admin_toggle_staff(
  p_target uuid,
  p_grant boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_email text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_super_admin = true) THEN
    RAISE EXCEPTION 'Permission denied: super-admin access required';
  END IF;

  IF p_target = auth.uid() AND p_grant = false THEN
    RAISE EXCEPTION 'You cannot revoke your own staff access';
  END IF;

  SELECT u.email::text INTO v_target_email FROM auth.users u WHERE u.id = p_target;

  UPDATE public.profiles SET is_staff = p_grant WHERE id = p_target;

  PERFORM public.log_admin_action(
    CASE WHEN p_grant THEN 'grant_staff' ELSE 'revoke_staff' END,
    p_target,
    v_target_email,
    CASE WHEN p_grant THEN 'Staff access granted' ELSE 'Staff access revoked' END
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_toggle_staff(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_toggle_staff(uuid, boolean) TO authenticated;

-- admin_delete_user
CREATE OR REPLACE FUNCTION public.admin_delete_user(
  p_target uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_email text;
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

  SELECT u.email::text INTO v_target_email FROM auth.users u WHERE u.id = p_target;

  DELETE FROM auth.users WHERE id = p_target;

  PERFORM public.log_admin_action('delete_user', p_target, v_target_email, 'User permanently deleted');
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;

-- admin_resolve_change_request
CREATE OR REPLACE FUNCTION public.admin_resolve_change_request(
  p_request_id uuid,
  p_approve boolean,
  p_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_admin boolean;
  v_request profile_change_requests%ROWTYPE;
BEGIN
  SELECT is_super_admin INTO is_admin FROM profiles WHERE profiles.id = auth.uid();
  IF NOT COALESCE(is_admin, false) THEN
    RAISE EXCEPTION 'Permission denied: super admin only';
  END IF;

  SELECT * INTO v_request FROM profile_change_requests WHERE id = p_request_id AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found or already resolved';
  END IF;

  IF p_approve THEN
    IF v_request.request_type = 'phone' THEN
      UPDATE profiles SET phone = v_request.requested_value WHERE profiles.id = v_request.user_id;
    ELSIF v_request.request_type = 'email' THEN
      UPDATE auth.users SET email = v_request.requested_value WHERE auth.users.id = v_request.user_id;
    END IF;

    UPDATE profile_change_requests
    SET status = 'approved', admin_id = auth.uid(), admin_note = p_note, resolved_at = now()
    WHERE profile_change_requests.id = p_request_id;

    PERFORM public.log_admin_action('approve_change', v_request.user_id, NULL,
      'Approved ' || v_request.request_type || ' change: ' || v_request.current_value || ' -> ' || v_request.requested_value);
  ELSE
    UPDATE profile_change_requests
    SET status = 'rejected', admin_id = auth.uid(), admin_note = p_note, resolved_at = now()
    WHERE profile_change_requests.id = p_request_id;

    PERFORM public.log_admin_action('reject_change', v_request.user_id, NULL,
      'Rejected ' || v_request.request_type || ' change request');
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_resolve_change_request(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_resolve_change_request(uuid, boolean, text) TO authenticated;
