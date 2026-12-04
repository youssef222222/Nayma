/*
# Tighten notification and announcement access

1. Purpose
- Remove inherited broad table grants from the new user notification table.
- Keep notification reads owner-scoped and force notification writes through the protected RPC functions.
- Ensure direct announcement reads return only active announcements while preserving staff RPC management.

2. Modified tables
- `user_notifications`: revoke direct mutation access and grant only SELECT to authenticated users.
- `announcements`: revoke direct Data API access from anon and authenticated; staff and user flows continue through SECURITY DEFINER functions.

3. Security
- `user_notifications` remains protected by owner-scoped RLS.
- `announcements` direct SELECT policy is limited to active announcements and the announcements feature flag.
- No data is deleted or modified.

4. Important notes
- This is an additive permission correction and is safe to re-run.
- `sync_user_notifications`, `mark_notification_read`, and `mark_all_notifications_read` remain the only notification mutation paths.
*/

REVOKE ALL ON public.user_notifications FROM anon, authenticated;
GRANT SELECT ON public.user_notifications TO authenticated;

REVOKE ALL ON public.announcements FROM anon, authenticated;
GRANT SELECT ON public.announcements TO authenticated;

DROP POLICY IF EXISTS "Authenticated can read announcements" ON public.announcements;
CREATE POLICY "Authenticated can read active announcements"
ON public.announcements FOR SELECT
TO authenticated
USING (
  is_active
  AND COALESCE((SELECT value #>> '{}' FROM public.system_settings WHERE key = 'announcements_enabled'), 'true')::boolean
);
