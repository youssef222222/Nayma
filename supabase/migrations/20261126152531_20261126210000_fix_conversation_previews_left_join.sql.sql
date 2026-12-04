/*
# Fix get_conversation_previews: LEFT JOIN so friends without messages still appear
*/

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

  SELECT COALESCE(json_agg(row_to_json(r) ORDER BY r.last_time DESC NULLS LAST), '[]'::json)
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
    LEFT JOIN LATERAL (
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
