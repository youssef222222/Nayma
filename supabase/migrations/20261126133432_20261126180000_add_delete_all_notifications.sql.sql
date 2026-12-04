/*
# Allow users to clear all their notifications

## Overview
Adds a "clear all" capability for the notifications screen:
1. New SECURITY DEFINER function `delete_all_notifications` — deletes ALL notifications
   belonging to the current user (read and unread). The announcements sync will
   re-create active announcements on next sync (expected, since they are global),
   while social + payment notifications stay deleted until new events happen.
2. Adds a table-level DELETE grant for authenticated on user_notifications and a
   DELETE RLS policy scoped to owner, so the function pattern stays consistent.

## Security
- Function restricted to authenticated; uses auth.uid() so a user can only ever
  delete their own notifications.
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
  WHERE user_id = auth.uid();

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION delete_all_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION delete_all_notifications() TO authenticated;

GRANT DELETE ON user_notifications TO authenticated;

DROP POLICY IF EXISTS "Users can delete own notifications" ON user_notifications;
CREATE POLICY "Users can delete own notifications"
ON user_notifications FOR DELETE
TO authenticated
USING (auth.uid() = user_id);
