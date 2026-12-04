/*
# Add user notifications and public app state

1. Purpose
- Give every signed-in user one durable Notifications area for announcements and payment reminders.
- Generate payment notifications for bills and subscriptions one day before the due date and on the due date.
- Expose only safe public feature flags so the application can actually enforce maintenance mode for non-staff users.

2. New table: user_notifications
- `id`: notification identifier.
- `user_id`: authenticated owner of the notification.
- `notification_type`: announcement, payment_due_24h, payment_due_today, or reminder_due.
- `title` and `body`: display content.
- `reminder_id` and `announcement_id`: optional source records.
- `due_date`: date used for deduplicating payment notifications.
- `read_at`: timestamp set when the user reads it.
- `created_at`: creation timestamp.

3. New functions
- `get_public_app_state()`: returns only maintenance, announcement, and registration flags.
- `sync_user_notifications()`: creates missing announcement and payment notifications for the signed-in user and returns their notification list.
- `mark_notification_read(uuid)`: marks one owned notification as read.
- `mark_all_notifications_read()`: marks all owned notifications as read.

4. Security
- Enable RLS on `user_notifications`.
- Authenticated users can only SELECT their own notification rows.
- Notification writes happen through SECURITY DEFINER functions that derive ownership from `auth.uid()`.
- Public app state exposes only non-sensitive feature toggles and is callable by anon and authenticated users.
- Revoke notification mutation functions from anon and grant them only to authenticated users.

5. Important notes
- All changes are additive and safe to re-run.
- Existing reminders, payments, announcements, and user data are preserved.
- Notifications are deduplicated by owner, type, source, and due date.
*/

CREATE OR REPLACE FUNCTION public.get_public_app_state()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  SELECT json_build_object(
    'maintenance_mode', COALESCE((SELECT value #>> '{}' FROM public.system_settings WHERE key = 'maintenance_mode'), 'false')::boolean,
    'announcements_enabled', COALESCE((SELECT value #>> '{}' FROM public.system_settings WHERE key = 'announcements_enabled'), 'true')::boolean,
    'registration_enabled', COALESCE((SELECT value #>> '{}' FROM public.system_settings WHERE key = 'registration_enabled'), 'true')::boolean
  ) INTO result;
  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_public_app_state() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_app_state() TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  notification_type text NOT NULL CHECK (notification_type IN ('announcement', 'payment_due_24h', 'payment_due_today', 'reminder_due')),
  title text NOT NULL,
  body text NOT NULL,
  reminder_id uuid REFERENCES public.reminders(id) ON DELETE CASCADE,
  announcement_id uuid REFERENCES public.announcements(id) ON DELETE CASCADE,
  due_date date,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.user_notifications TO authenticated;

DROP POLICY IF EXISTS "Users can read own notifications" ON public.user_notifications;
CREATE POLICY "Users can read own notifications"
ON public.user_notifications FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE UNIQUE INDEX IF NOT EXISTS user_notifications_dedupe_idx
ON public.user_notifications (
  user_id,
  notification_type,
  COALESCE(reminder_id, '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(announcement_id, '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(due_date, '1900-01-01'::date)
);

CREATE INDEX IF NOT EXISTS user_notifications_user_created_idx
ON public.user_notifications (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.sync_user_notifications()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  result json;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF COALESCE((SELECT value #>> '{}' FROM public.system_settings WHERE key = 'announcements_enabled'), 'true')::boolean THEN
    INSERT INTO public.user_notifications (user_id, notification_type, title, body, announcement_id)
    SELECT v_user_id, 'announcement', a.title, a.body, a.id
    FROM public.announcements a
    WHERE a.is_active
    ON CONFLICT DO NOTHING;
  END IF;

  INSERT INTO public.user_notifications (user_id, notification_type, title, body, reminder_id, due_date)
  SELECT
    v_user_id,
    CASE WHEN r.due_date = CURRENT_DATE THEN 'payment_due_today' ELSE 'payment_due_24h' END,
    r.title,
    CASE
      WHEN r.amount IS NULL THEN r.description
      ELSE COALESCE(r.description || ' · ', '') || 'Amount: ' || r.amount::text
    END,
    r.id,
    r.due_date
  FROM public.reminders r
  WHERE r.user_id = v_user_id
    AND r.is_habit = false
    AND r.is_completed = false
    AND r.category IN ('bills', 'subscriptions')
    AND r.due_date IN (CURRENT_DATE, CURRENT_DATE + 1)
  ON CONFLICT DO NOTHING;

  SELECT COALESCE(json_agg(row_to_json(items) ORDER BY items.created_at DESC), '[]'::json)
  INTO result
  FROM (
    SELECT id, notification_type, title, body, reminder_id, announcement_id, due_date, read_at, created_at
    FROM public.user_notifications
    WHERE user_id = v_user_id
    ORDER BY created_at DESC
    LIMIT 100
  ) items;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sync_user_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_user_notifications() TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_notification_read(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.user_notifications
  SET read_at = COALESCE(read_at, now())
  WHERE id = p_id AND user_id = auth.uid();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.mark_notification_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_notification_read(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.user_notifications
  SET read_at = COALESCE(read_at, now())
  WHERE user_id = auth.uid() AND read_at IS NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.mark_all_notifications_read() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;
