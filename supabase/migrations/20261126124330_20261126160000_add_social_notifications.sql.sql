/*
# Add Social Notification Types

## Overview
Extends the user_notifications system to support social events:
1. friend_request — sent when someone sends a friend request
2. direct_message — sent when a friend sends a message
3. template_shared — sent when a friend shares a template

## Changes
### user_notifications table
- Drops the old CHECK constraint and adds a new one including the 3 new types
- Adds a `sender_id` column (nullable uuid → auth.users) to identify who triggered the social notification
- Adds a `resource_id` column (nullable uuid) for linking to the friendship/message/shared_template row

### New function: create_social_notification
- SECURITY DEFINER, callable by authenticated
- Inserts a notification for the recipient with the given type, title, body, sender_id, resource_id
- Prevents self-notifications

### Updated function: sync_user_notifications
- Re-created to also aggregate unread social notifications (friend requests, messages, templates)
- Social notifications are created inline by the app when actions happen, so sync just returns them alongside existing types

## Security
- Grants EXECUTE on create_social_notification to authenticated only
- RLS already on user_notifications (existing policies cover new rows)
*/

-- ─── Extend notification_type constraint ───
ALTER TABLE user_notifications DROP CONSTRAINT IF EXISTS user_notifications_notification_type_check;
ALTER TABLE user_notifications ADD CONSTRAINT user_notifications_notification_type_check
  CHECK (notification_type = ANY (ARRAY['announcement'::text, 'payment_due_24h'::text, 'payment_due_today'::text, 'reminder_due'::text, 'friend_request'::text, 'direct_message'::text, 'template_shared'::text]));

-- ─── Add sender_id and resource_id columns ───
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_notifications' AND column_name = 'sender_id') THEN
    ALTER TABLE user_notifications ADD COLUMN sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_notifications' AND column_name = 'resource_id') THEN
    ALTER TABLE user_notifications ADD COLUMN resource_id uuid;
  END IF;
END $$;

-- Grant access to new columns (existing table-level grant covers them but be explicit)
GRANT SELECT (id, user_id, notification_type, title, body, reminder_id, announcement_id, due_date, read_at, created_at, sender_id, resource_id) ON user_notifications TO authenticated;

-- ─── create_social_notification function ───
CREATE OR REPLACE FUNCTION create_social_notification(
  p_recipient_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_sender_id uuid DEFAULT NULL,
  p_resource_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_recipient_id = auth.uid() THEN
    RETURN NULL;
  END IF;
  IF p_type NOT IN ('friend_request', 'direct_message', 'template_shared') THEN
    RAISE EXCEPTION 'Invalid social notification type';
  END IF;

  INSERT INTO user_notifications (user_id, notification_type, title, body, sender_id, resource_id)
  VALUES (p_recipient_id, p_type, p_title, p_body, p_sender_id, p_resource_id)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_social_notification(uuid, text, text, text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_social_notification(uuid, text, text, text, uuid, uuid) TO authenticated;

-- ─── Updated sync_user_notifications ───
CREATE OR REPLACE FUNCTION sync_user_notifications()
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

  -- Sync announcements
  IF COALESCE((SELECT value #>> '{}' FROM public.system_settings WHERE key = 'announcements_enabled'), 'true')::boolean THEN
    INSERT INTO public.user_notifications (user_id, notification_type, title, body, announcement_id)
    SELECT v_user_id, 'announcement', a.title, a.body, a.id
    FROM public.announcements a
    WHERE a.is_active
    AND NOT EXISTS (
      SELECT 1 FROM public.user_notifications un
      WHERE un.user_id = v_user_id AND un.announcement_id = a.id
    );
  END IF;

  -- Sync payment reminders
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
  AND NOT EXISTS (
    SELECT 1 FROM public.user_notifications un
    WHERE un.user_id = v_user_id AND un.reminder_id = r.id AND un.due_date = r.due_date
  );

  -- Return all notifications (including social ones created by the app)
  SELECT COALESCE(json_agg(row_to_json(items) ORDER BY items.created_at DESC), '[]'::json)
  INTO result
  FROM (
    SELECT id, notification_type, title, body, reminder_id, announcement_id, due_date, read_at, created_at, sender_id, resource_id
    FROM public.user_notifications
    WHERE user_id = v_user_id
    ORDER BY created_at DESC
    LIMIT 100
  ) items;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION sync_user_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION sync_user_notifications() TO authenticated;

-- ─── get_unread_notification_counts function ───
CREATE OR REPLACE FUNCTION get_unread_notification_counts()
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
    RETURN json_build_object('total', 0, 'social', 0, 'general', 0);
  END IF;

  SELECT json_build_object(
    'total', COUNT(*),
    'social', COUNT(*) FILTER (WHERE notification_type IN ('friend_request', 'direct_message', 'template_shared')),
    'general', COUNT(*) FILTER (WHERE notification_type NOT IN ('friend_request', 'direct_message', 'template_shared'))
  )
  INTO result
  FROM public.user_notifications
  WHERE user_id = v_user_id AND read_at IS NULL;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_unread_notification_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_unread_notification_counts() TO authenticated;
