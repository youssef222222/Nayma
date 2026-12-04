/*
# Enable realtime on direct_messages + fix social badge count + conversation previews
*/

-- 1. Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.direct_messages;

-- 2. Fix social badge count to use actual unread message count
CREATE OR REPLACE FUNCTION get_unread_notification_counts()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_social integer := 0;
  v_general integer := 0;
  v_unread_msgs integer := 0;
  v_friend_reqs integer := 0;
  v_templates integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('total', 0, 'social', 0, 'general', 0);
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE notification_type = 'friend_request'),
    COUNT(*) FILTER (WHERE notification_type = 'template_shared')
  INTO v_friend_reqs, v_templates
  FROM public.user_notifications
  WHERE user_id = v_user_id AND read_at IS NULL
    AND notification_type IN ('friend_request', 'template_shared');

  SELECT COUNT(*) INTO v_unread_msgs
  FROM public.direct_messages
  WHERE recipient_id = v_user_id AND read_at IS NULL;

  v_social := v_friend_reqs + v_templates + v_unread_msgs;

  SELECT COUNT(*) INTO v_general
  FROM public.user_notifications
  WHERE user_id = v_user_id AND read_at IS NULL
    AND notification_type NOT IN ('friend_request', 'direct_message', 'template_shared');

  RETURN json_build_object(
    'total', v_social + v_general,
    'social', v_social,
    'general', v_general
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION get_unread_notification_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_unread_notification_counts() TO authenticated;

-- 3. Conversation previews: last message + unread count per friend
CREATE OR REPLACE FUNCTION get_conversation_previews()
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
    RETURN '[]'::json;
  END IF;

  SELECT COALESCE(json_agg(row_to_json(r) ORDER BY r.last_time DESC), '[]'::json)
  INTO result
  FROM (
    SELECT
      friends.friend_id,
      prof.display_name,
      prof.avatar_url,
      lm.body AS last_message,
      lm.created_at AS last_time,
      lm.sender_id AS last_sender_id,
      COALESCE(unread.cnt, 0) AS unread_count
    FROM (
      SELECT
        CASE WHEN requester_id = v_user_id THEN addressee_id ELSE requester_id END AS friend_id
      FROM public.friendships
      WHERE status = 'accepted' AND (requester_id = v_user_id OR addressee_id = v_user_id)
    ) friends
    JOIN public.profiles prof ON prof.id = friends.friend_id
    JOIN LATERAL (
      SELECT body, created_at, sender_id
      FROM public.direct_messages dm
      WHERE (dm.sender_id = v_user_id AND dm.recipient_id = friends.friend_id)
         OR (dm.sender_id = friends.friend_id AND dm.recipient_id = v_user_id)
      ORDER BY created_at DESC
      LIMIT 1
    ) lm ON true
    LEFT JOIN LATERAL (
      SELECT COUNT(*) AS cnt
      FROM public.direct_messages dm
      WHERE dm.sender_id = friends.friend_id AND dm.recipient_id = v_user_id AND dm.read_at IS NULL
    ) unread ON true
  ) r;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_conversation_previews() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_conversation_previews() TO authenticated;
