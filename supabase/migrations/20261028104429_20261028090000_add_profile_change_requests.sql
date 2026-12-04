/*
# Profile Change Requests & Admin Profile Management

## Overview
Adds a system where users can request email/phone changes that must be approved by a super admin.
Also adds admin functions to list and resolve these requests, and directly update user profiles.

## New Tables
- `profile_change_requests`
  - `id` (uuid, pk)
  - `user_id` (uuid, fk -> auth.users, not null)
  - `request_type` (text, not null) — 'email' or 'phone'
  - `current_value` (text, not null)
  - `requested_value` (text, not null)
  - `status` (text, not null, default 'pending')
  - `admin_id` (uuid, nullable)
  - `admin_note` (text, nullable)
  - `created_at` (timestamptz, default now())
  - `resolved_at` (timestamptz, nullable)

## New Functions (all SECURITY DEFINER, super admin only)
- `admin_list_change_requests()` — returns all change requests with user info as JSON
- `admin_resolve_change_request(p_request_id, p_approve, p_note)` — approve/reject; updates phone or auth.users.email on approve
- `admin_update_profile_fields(p_target, p_display_name, p_phone, p_user_type)` — direct profile edit
- `admin_update_user_email(p_target, p_new_email)` — direct auth.users email change

## Security
- RLS enabled on profile_change_requests.
- Users can SELECT/INSERT/DELETE their own requests (delete only if pending).
- Super admin can SELECT and UPDATE all requests.
- EXECUTE on admin functions revoked from PUBLIC/anon, granted to authenticated only.
*/

CREATE TABLE IF NOT EXISTS profile_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_type text NOT NULL CHECK (request_type IN ('email', 'phone')),
  current_value text NOT NULL,
  requested_value text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

ALTER TABLE profile_change_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE, UPDATE ON profile_change_requests TO authenticated;

DROP POLICY IF EXISTS "select_own_change_requests" ON profile_change_requests;
CREATE POLICY "select_own_change_requests"
ON profile_change_requests FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_change_requests" ON profile_change_requests;
CREATE POLICY "insert_own_change_requests"
ON profile_change_requests FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_change_requests" ON profile_change_requests;
CREATE POLICY "delete_own_change_requests"
ON profile_change_requests FOR DELETE
TO authenticated USING (auth.uid() = user_id AND status = 'pending');

DROP POLICY IF EXISTS "superadmin_select_all_change_requests" ON profile_change_requests;
CREATE POLICY "superadmin_select_all_change_requests"
ON profile_change_requests FOR SELECT
TO authenticated USING (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.is_super_admin = true)
);

DROP POLICY IF EXISTS "superadmin_update_all_change_requests" ON profile_change_requests;
CREATE POLICY "superadmin_update_all_change_requests"
ON profile_change_requests FOR UPDATE
TO authenticated USING (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.is_super_admin = true)
) WITH CHECK (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.is_super_admin = true)
);

-- Returns change requests as JSON array (avoids RETURN TABLE type matching issues)
CREATE OR REPLACE FUNCTION admin_list_change_requests()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_admin boolean;
  result json;
BEGIN
  SELECT is_super_admin INTO is_admin FROM profiles WHERE profiles.id = auth.uid();
  IF NOT COALESCE(is_admin, false) THEN
    RAISE EXCEPTION 'Permission denied: super admin only';
  END IF;

  SELECT COALESCE(json_agg(json_build_object(
    'id', cr.id,
    'user_id', cr.user_id,
    'request_type', cr.request_type,
    'current_value', cr.current_value,
    'requested_value', cr.requested_value,
    'status', cr.status,
    'admin_note', cr.admin_note,
    'created_at', cr.created_at,
    'resolved_at', cr.resolved_at,
    'user_email', au.email,
    'user_display_name', p.display_name
  ) ORDER BY cr.created_at DESC), '[]'::json) INTO result
  FROM profile_change_requests cr
  LEFT JOIN auth.users au ON au.id = cr.user_id
  LEFT JOIN profiles p ON p.id = cr.user_id;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_list_change_requests() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_list_change_requests() TO authenticated;

CREATE OR REPLACE FUNCTION admin_resolve_change_request(
  p_request_id uuid,
  p_approve boolean,
  p_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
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
  ELSE
    UPDATE profile_change_requests
    SET status = 'rejected', admin_id = auth.uid(), admin_note = p_note, resolved_at = now()
    WHERE profile_change_requests.id = p_request_id;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_resolve_change_request(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_resolve_change_request(uuid, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION admin_update_profile_fields(
  p_target uuid,
  p_display_name text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_user_type text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_admin boolean;
BEGIN
  SELECT is_super_admin INTO is_admin FROM profiles WHERE profiles.id = auth.uid();
  IF NOT COALESCE(is_admin, false) THEN
    RAISE EXCEPTION 'Permission denied: super admin only';
  END IF;

  UPDATE profiles SET
    display_name = COALESCE(p_display_name, display_name),
    phone = COALESCE(p_phone, phone),
    user_type = COALESCE(NULLIF(p_user_type, '')::user_type, user_type)
  WHERE profiles.id = p_target;
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_update_profile_fields(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_update_profile_fields(uuid, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION admin_update_user_email(
  p_target uuid,
  p_new_email text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  is_admin boolean;
BEGIN
  SELECT is_super_admin INTO is_admin FROM profiles WHERE profiles.id = auth.uid();
  IF NOT COALESCE(is_admin, false) THEN
    RAISE EXCEPTION 'Permission denied: super admin only';
  END IF;

  UPDATE auth.users SET email = p_new_email WHERE auth.users.id = p_target;
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_update_user_email(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_update_user_email(uuid, text) TO authenticated;
