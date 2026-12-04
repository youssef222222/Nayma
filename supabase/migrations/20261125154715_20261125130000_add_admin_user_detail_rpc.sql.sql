/*
# Add admin_get_user_detail RPC

1. Purpose
- Give staff members a complete overview of any user: profile, task stats, reminder stats, event count, payment totals, recent activity.
- Used by the User Detail Drawer in the admin dashboard.

2. New function
- `admin_get_user_detail(p_target uuid)` — SECURITY DEFINER, staff-only.
- Returns a JSON object with:
  - profile: id, email, display_name, phone, user_type, is_staff, is_super_admin, is_suspended, suspended_at, last_seen_at, created_at, notifications_enabled, avatar_url, banner_url, streak_freezes_granted, best_streak
  - task_stats: total, done, pending, in_progress, skipped, fixed_count, flexible_count
  - reminder_stats: total, active, completed, habit_count, total_amount
  - event_count: number of events
  - payment_stats: total_payments, total_amount
  - recent_tasks: last 10 tasks (title, status, category, scheduled_date, created_at)
  - recent_reminders: last 10 reminders (title, category, due_date, is_completed, is_habit)

3. Security
- SECURITY DEFINER so it can read auth.users for the email.
- REVOKE EXECUTE from PUBLIC, anon; GRANT to authenticated.
- Staff check inside the function body.

4. Important notes
- No tables created, no rows modified.
- All data is read-only.
*/

CREATE OR REPLACE FUNCTION public.admin_get_user_detail(
  p_target uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
  v_profile json;
  v_task_stats json;
  v_reminder_stats json;
  v_event_count int;
  v_payment_stats json;
  v_recent_tasks json;
  v_recent_reminders json;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = auth.uid() AND pr.is_staff = true) THEN
    RAISE EXCEPTION 'Permission denied: staff access required';
  END IF;

  SELECT json_build_object(
    'id', pr.id,
    'email', u.email,
    'display_name', pr.display_name,
    'phone', pr.phone,
    'user_type', pr.user_type,
    'is_staff', pr.is_staff,
    'is_super_admin', pr.is_super_admin,
    'is_suspended', pr.is_suspended,
    'suspended_at', pr.suspended_at,
    'last_seen_at', pr.last_seen_at,
    'created_at', pr.created_at,
    'notifications_enabled', pr.notifications_enabled,
    'avatar_url', pr.avatar_url,
    'banner_url', pr.banner_url,
    'streak_freezes_granted', pr.streak_freezes_granted,
    'best_streak', pr.best_streak
  ) INTO v_profile
  FROM public.profiles pr
  LEFT JOIN auth.users u ON u.id = pr.id
  WHERE pr.id = p_target;

  IF v_profile IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  SELECT json_build_object(
    'total', COUNT(*),
    'done', COUNT(*) FILTER (WHERE status = 'done'),
    'pending', COUNT(*) FILTER (WHERE status = 'pending'),
    'in_progress', COUNT(*) FILTER (WHERE status = 'in_progress'),
    'skipped', COUNT(*) FILTER (WHERE status = 'skipped'),
    'fixed_count', COUNT(*) FILTER (WHERE is_fixed = true),
    'flexible_count', COUNT(*) FILTER (WHERE is_fixed = false)
  ) INTO v_task_stats
  FROM public.tasks WHERE user_id = p_target;

  SELECT json_build_object(
    'total', COUNT(*),
    'active', COUNT(*) FILTER (WHERE is_completed = false),
    'completed', COUNT(*) FILTER (WHERE is_completed = true),
    'habit_count', COUNT(*) FILTER (WHERE is_habit = true),
    'total_amount', COALESCE(SUM(amount), 0)
  ) INTO v_reminder_stats
  FROM public.reminders WHERE user_id = p_target;

  SELECT COUNT(*) INTO v_event_count FROM public.events WHERE user_id = p_target;

  SELECT json_build_object(
    'total_payments', COUNT(*),
    'total_amount', COALESCE(SUM(amount), 0)
  ) INTO v_payment_stats
  FROM public.reminder_payments WHERE user_id = p_target;

  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) INTO v_recent_tasks
  FROM (
    SELECT title, status, category, scheduled_date, is_fixed, created_at
    FROM public.tasks WHERE user_id = p_target
    ORDER BY created_at DESC LIMIT 10
  ) t;

  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) INTO v_recent_reminders
  FROM (
    SELECT title, category, due_date, is_completed, is_habit, amount, created_at
    FROM public.reminders WHERE user_id = p_target
    ORDER BY created_at DESC LIMIT 10
  ) t;

  result := json_build_object(
    'profile', v_profile,
    'task_stats', v_task_stats,
    'reminder_stats', v_reminder_stats,
    'event_count', v_event_count,
    'payment_stats', v_payment_stats,
    'recent_tasks', v_recent_tasks,
    'recent_reminders', v_recent_reminders
  );

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_get_user_detail(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_user_detail(uuid) TO authenticated;
