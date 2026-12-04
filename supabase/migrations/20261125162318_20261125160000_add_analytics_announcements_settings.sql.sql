/*
# Add analytics RPC, announcements, and system settings

1. Purpose
- Give the admin dashboard richer analytics: task completion rate, active/inactive user split, per-day task stats for the last 7 days.
- Add an announcements system: staff can create announcements visible to all users.
- Add a system_settings key-value table for global feature toggles and limits.

2. New functions
- `admin_get_analytics()` — SECURITY DEFINER, staff-only. Returns JSON with task_completion, daily_tasks (7 days), user_activity, retention (DAU/WAU/MAU).

3. New table: announcements
- id, title, body, created_by, created_at, is_active, dismissed_by (jsonb array of user ids)

4. New table: system_settings
- key (PK), value (jsonb), updated_by, updated_at, description

5. Security
- admin_get_analytics: REVOKE from PUBLIC, anon; GRANT to authenticated.
- announcements: RLS enabled, SELECT to authenticated. CRUD via staff-only SECURITY DEFINER functions.
- system_settings: RLS enabled, SELECT to authenticated (staff-only policy). Updates via staff-only SECURITY DEFINER function.
- Seeded defaults: maintenance_mode, max_tasks_per_day, announcements_enabled, registration_enabled.

6. Important notes
- No existing tables modified or data lost.
- All new tables are additive.
*/

-- ============ ANALYTICS RPC ============

CREATE OR REPLACE FUNCTION public.admin_get_analytics()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
  v_task_completion json;
  v_daily_tasks json;
  v_user_activity json;
  v_retention json;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_staff = true) THEN
    RAISE EXCEPTION 'Permission denied: staff access required';
  END IF;

  SELECT json_build_object(
    'total', COUNT(*),
    'done', COUNT(*) FILTER (WHERE status = 'done'),
    'pending', COUNT(*) FILTER (WHERE status = 'pending'),
    'in_progress', COUNT(*) FILTER (WHERE status = 'in_progress'),
    'skipped', COUNT(*) FILTER (WHERE status = 'skipped')
  ) INTO v_task_completion
  FROM public.tasks;

  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) INTO v_daily_tasks
  FROM (
    SELECT
      day_date AS date,
      to_char(day_date, 'Dy') AS label,
      COUNT(tk.id) AS total,
      COUNT(tk.id) FILTER (WHERE tk.status = 'done') AS done
    FROM (
      SELECT generate_series(
        (CURRENT_DATE - INTERVAL '6 days')::date,
        CURRENT_DATE::date,
        INTERVAL '1 day'
      )::date AS day_date
    ) AS cal
    LEFT JOIN public.tasks tk ON tk.scheduled_date = cal.day_date
    GROUP BY cal.day_date
    ORDER BY cal.day_date
  ) t;

  SELECT json_build_object(
    'total', COUNT(*),
    'active_1d', COUNT(*) FILTER (WHERE last_seen_at >= now() - INTERVAL '1 day'),
    'active_7d', COUNT(*) FILTER (WHERE last_seen_at >= now() - INTERVAL '7 days'),
    'inactive', COUNT(*) FILTER (WHERE last_seen_at IS NULL OR last_seen_at < now() - INTERVAL '7 days')
  ) INTO v_user_activity
  FROM public.profiles;

  SELECT json_build_object(
    'dau', COUNT(*) FILTER (WHERE last_seen_at >= now() - INTERVAL '1 day'),
    'wau', COUNT(*) FILTER (WHERE last_seen_at >= now() - INTERVAL '7 days'),
    'mau', COUNT(*) FILTER (WHERE last_seen_at >= now() - INTERVAL '30 days')
  ) INTO v_retention
  FROM public.profiles;

  result := json_build_object(
    'task_completion', v_task_completion,
    'daily_tasks', v_daily_tasks,
    'user_activity', v_user_activity,
    'retention', v_retention
  );

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_get_analytics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_analytics() TO authenticated;

-- ============ ANNOUNCEMENTS TABLE ============

CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true,
  dismissed_by jsonb NOT NULL DEFAULT '[]'::jsonb
);

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.announcements TO authenticated;

DROP POLICY IF EXISTS "Authenticated can read announcements" ON public.announcements;
CREATE POLICY "Authenticated can read announcements"
ON public.announcements FOR SELECT
TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.admin_create_announcement(
  p_title text,
  p_body text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_staff = true) THEN
    RAISE EXCEPTION 'Permission denied: staff access required';
  END IF;

  INSERT INTO public.announcements (title, body, created_by)
  VALUES (p_title, p_body, auth.uid())
  RETURNING id INTO v_id;

  PERFORM public.log_admin_action('create_announcement', NULL, NULL, 'Created announcement: ' || p_title);

  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_create_announcement(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_announcement(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_announcement(
  p_id uuid,
  p_title text DEFAULT NULL,
  p_body text DEFAULT NULL,
  p_is_active boolean DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_staff = true) THEN
    RAISE EXCEPTION 'Permission denied: staff access required';
  END IF;

  UPDATE public.announcements
  SET
    title = COALESCE(p_title, title),
    body = COALESCE(p_body, body),
    is_active = COALESCE(p_is_active, is_active)
  WHERE id = p_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_update_announcement(uuid, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_announcement(uuid, text, text, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_announcement(
  p_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_staff = true) THEN
    RAISE EXCEPTION 'Permission denied: staff access required';
  END IF;

  SELECT title INTO v_title FROM public.announcements WHERE id = p_id;

  DELETE FROM public.announcements WHERE id = p_id;

  PERFORM public.log_admin_action('delete_announcement', NULL, NULL, 'Deleted announcement: ' || COALESCE(v_title, 'unknown'));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_delete_announcement(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_announcement(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_announcements()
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
    SELECT id, title, body, created_by, created_at, is_active
    FROM public.announcements
    ORDER BY created_at DESC
  ) t;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_list_announcements() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_announcements() TO authenticated;

CREATE OR REPLACE FUNCTION public.dismiss_announcement(
  p_announcement_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.announcements
  SET dismissed_by = dismissed_by || jsonb_build_array(auth.uid()::text)
  WHERE id = p_announcement_id
    AND NOT dismissed_by ? auth.uid()::text;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.dismiss_announcement(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dismiss_announcement(uuid) TO authenticated;

-- ============ SYSTEM SETTINGS TABLE ============

CREATE TABLE IF NOT EXISTS public.system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  description text
);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.system_settings TO authenticated;

DROP POLICY IF EXISTS "Staff can read system settings" ON public.system_settings;
CREATE POLICY "Staff can read system settings"
ON public.system_settings FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.is_staff = true
  )
);

INSERT INTO public.system_settings (key, value, description) VALUES
  ('maintenance_mode', 'false'::jsonb, 'When true, the app shows a maintenance screen to non-staff users'),
  ('max_tasks_per_day', '50'::jsonb, 'Maximum number of tasks a user can create per day'),
  ('announcements_enabled', 'true'::jsonb, 'Master toggle for the announcements feature'),
  ('registration_enabled', 'true'::jsonb, 'Whether new user sign-ups are allowed')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.admin_get_settings()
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
    SELECT key, value, description, updated_at
    FROM public.system_settings
    ORDER BY key
  ) t;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_get_settings() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_settings() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_setting(
  p_key text,
  p_value jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_staff = true) THEN
    RAISE EXCEPTION 'Permission denied: staff access required';
  END IF;

  INSERT INTO public.system_settings (key, value, updated_by, updated_at)
  VALUES (p_key, p_value, auth.uid(), now())
  ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at;

  PERFORM public.log_admin_action('update_setting', NULL, NULL, 'Updated setting: ' || p_key || ' = ' || p_value::text);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_update_setting(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_setting(text, jsonb) TO authenticated;
