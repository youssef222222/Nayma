/*
# Add staff contact workflow

1. Modified Tables
- `profiles.is_staff` marks staff accounts and defaults to false. It is not writable by browser users.
- `contact_messages.status` tracks whether a message is new, in progress, or resolved.
- `contact_messages.reply` stores the staff response.
- `contact_messages.replied_at` records when a response was sent.
- `contact_messages.replied_by` records the staff account that replied.

2. Security
- Only authenticated staff accounts can read contact messages.
- Only authenticated staff accounts can update status and reply fields.
- Browser users cannot change `profiles.is_staff`.
- Public visitors retain insert-only access for new contact messages.
- The edge function receives service-role access for server-side contact processing.

3. Validation
- Status is restricted to `new`, `in_progress`, and `resolved`.
- Replies are limited to 5000 characters.
*/

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_staff boolean NOT NULL DEFAULT false;

ALTER TABLE public.contact_messages
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'in_progress', 'resolved')),
  ADD COLUMN IF NOT EXISTS reply text
    CHECK (reply IS NULL OR char_length(reply) <= 5000),
  ADD COLUMN IF NOT EXISTS replied_at timestamptz,
  ADD COLUMN IF NOT EXISTS replied_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (user_type, display_name, avatar_url, banner_url) ON public.profiles TO authenticated;

REVOKE ALL PRIVILEGES ON public.contact_messages FROM anon, authenticated;
GRANT SELECT ON public.contact_messages TO authenticated;
GRANT UPDATE (status, reply, replied_at, replied_by) ON public.contact_messages TO authenticated;
GRANT INSERT (name, email, subject, message) ON public.contact_messages TO anon, authenticated;
GRANT ALL PRIVILEGES ON public.contact_messages TO service_role;

DROP POLICY IF EXISTS "Staff can read contact messages" ON public.contact_messages;
CREATE POLICY "Staff can read contact messages"
ON public.contact_messages FOR SELECT
TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.is_staff = true));

DROP POLICY IF EXISTS "Staff can update contact messages" ON public.contact_messages;
CREATE POLICY "Staff can update contact messages"
ON public.contact_messages FOR UPDATE
TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.is_staff = true))
WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.is_staff = true)
  AND status IN ('new', 'in_progress', 'resolved')
  AND (reply IS NULL OR char_length(reply) <= 5000)
);

GRANT INSERT (name, email, subject, message) ON public.contact_messages TO service_role;
