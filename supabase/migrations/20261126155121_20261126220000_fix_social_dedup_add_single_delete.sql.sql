/*
# Fix social notification dedup + add single notification delete

## Overview
1. Replace dedup index to include sender_id + resource_id, so multiple
   direct_message notifications from the same sender are allowed (one per message).
2. create_social_notification: always INSERT for direct_message (no more collapsing).
3. New RPC delete_single_notification(p_id): deletes one owned notification.
*/

-- 1. Replace dedup index to allow multiple social notifications per message
DROP INDEX IF EXISTS user_notifications_dedupe_idx;
CREATE UNIQUE INDEX user_notifications_dedupe_idx
ON public.user_notifications (
  user_id,
  notification_type,
  COALESCE(reminder_id, '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(announcement_id, '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(due_date, '1900-01-01'::date),
  COALESCE(sender_id, '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(resource_id, '00000000-0000-0000-0000-000000000000'::uuid)
);

-- 2. create_social_notification: always INSERT (no collapsing for direct_message)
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
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_social_notification(uuid, text, text, text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_social_notification(uuid, text, text, text, uuid, uuid) TO authenticated;

-- 3. delete_single_notification RPC
CREATE OR REPLACE FUNCTION delete_single_notification(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  DELETE FROM user_notifications
  WHERE id = p_id AND user_id = auth.uid();
END;
$$;

REVOKE EXECUTE ON FUNCTION delete_single_notification(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION delete_single_notification(uuid) TO authenticated;
