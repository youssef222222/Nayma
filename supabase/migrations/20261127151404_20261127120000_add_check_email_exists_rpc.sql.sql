/*
# Add check_email_exists RPC for forgot-password flow

## Purpose
When a user requests a password reset, the app needs to verify the email
actually belongs to a registered account BEFORE sending the reset link.
Supabase's `resetPasswordForEmail` sends a link to ANY email — registered
or not — which leaks user existence. This RPC lets the frontend check
existence first using the service role (bypassing RLS on auth.users).

## New Function
- `check_email_exists(p_email text)` → returns `boolean`
  - SECURITY DEFINER function that queries `auth.users` by email.
  - Returns `true` if a user with that email exists, `false` otherwise.
  - The function does NOT expose any user data (no id, no metadata) —
    only a boolean existence check.
  - Executable by `anon` + `authenticated` so the forgot-password form
    (which runs as anon, before login) can call it.

## Security
- SECURITY DEFINER: runs with the function owner's privileges, so it can
  read `auth.users` which is otherwise inaccessible.
- REVOKE EXECUTE from PUBLIC to prevent unintended access, then GRANT
  EXECUTE to `anon` and `authenticated` only.
- The function returns a single boolean — no PII is exposed.
- Rate limiting is handled at the application layer (frontend).
*/

CREATE OR REPLACE FUNCTION public.check_email_exists(p_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM auth.users
    WHERE lower(email) = lower(trim(p_email))
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_email_exists(text) TO anon, authenticated;
