/*
# Fix social notification dedup and read-marking

## Overview
1. create_social_notification: for 'direct_message', instead of inserting a new row each time,
   update the existing unread direct_message notification from the same sender (keeps one
   unread message notification per sender, refreshes body + timestamp).
2. New RPC mark_social_notifications_read(p_type): marks all unread notifications of the
   given social type read for the current user. Used when the user opens the chat
   (direct_message) or responds to friend requests (friend_request).

## Security
- Both functions SECURITY DEFINER, EXECUTE granted to authenticated only.
*/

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

  IF p_type = 'direct_message' THEN
    -- Collapse: one unread message notification per sender
    UPDATE user_notifications
    SET body = p_body, created_at = now(), resource_id = p_resource_id, title = p_title
    WHERE user_id = p_recipient_id
      AND notification_type = 'direct_message'
      AND sender_id = p_sender_id
      AND read_at IS NULL
    RETURNING id INTO v_id;

    IF v_id IS NOT NULL THEN
      RETURN v_id;
    END IF;
  END IF;

  INSERT INTO user_notifications (user_id, notification_type, title, body, sender_id, resource_id)
  VALUES (p_recipient_id, p_type, p_title, p_body, p_sender_id, p_resource_id)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_social_notification(uuid, text, text, text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_social_notification(uuid, text, text, text, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION mark_social_notifications_read(p_type text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_type NOT IN ('friend_request', 'direct_message', 'template_shared') THEN
    RAISE EXCEPTION 'Invalid social notification type';
  END IF;

  UPDATE user_notifications
  SET read_at = now()
  WHERE user_id = auth.uid()
    AND notification_type = p_type
    AND read_at IS NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION mark_social_notifications_read(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION mark_social_notifications_read(text) TO authenticated;
