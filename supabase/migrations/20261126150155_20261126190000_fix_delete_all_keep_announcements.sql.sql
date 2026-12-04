/*
# Fix delete_all_notifications: exclude announcements

## Overview
Updates delete_all_notifications() so announcement notifications are preserved
when the user clears all their notifications. Only payment, reminder, and social
notifications get deleted.

## Security
- No changes to existing grants/policies.
*/

CREATE OR REPLACE FUNCTION delete_all_notifications()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  DELETE FROM user_notifications
  WHERE user_id = auth.uid()
    AND notification_type NOT IN ('announcement');

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION delete_all_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION delete_all_notifications() TO authenticated;
