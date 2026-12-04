/*
# Create secure profile setup function

1. Purpose
- Fix account creation when the browser has just completed email verification and the direct profile insert is rejected by row-level security.
- Keep the authorization decision inside the database, where the caller identity cannot be forged by the browser.

2. Database changes
- Create or replace `public.create_my_profile`.
- The function creates or updates only the profile belonging to the currently authenticated user.
- It accepts the user's category, display name, and phone number.
- It preserves staff, suspension, streak, banner, avatar, notification, and other protected profile values.

3. Security changes
- The function runs with the owner's privileges so it can complete the first profile write reliably.
- The function always uses `auth.uid()` and rejects calls without an authenticated user.
- The function validates the allowed user categories and limits text lengths.
- Anonymous callers cannot execute it; authenticated callers can execute it.

4. Important notes
- No existing rows are deleted or changed by this migration.
- Existing row-level security policies remain in place for normal profile reads and updates.
*/

CREATE OR REPLACE FUNCTION public.create_my_profile(
  p_user_type text,
  p_display_name text DEFAULT NULL,
  p_phone text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_user_type NOT IN ('student', 'freelancer', 'employee', 'other') THEN
    RAISE EXCEPTION 'Invalid user type';
  END IF;

  IF p_display_name IS NOT NULL AND char_length(btrim(p_display_name)) > 120 THEN
    RAISE EXCEPTION 'Display name is too long';
  END IF;

  IF p_phone IS NOT NULL AND char_length(btrim(p_phone)) > 40 THEN
    RAISE EXCEPTION 'Phone number is too long';
  END IF;

  INSERT INTO public.profiles (id, user_type, display_name, phone)
  VALUES (
    v_user_id,
    p_user_type,
    NULLIF(btrim(p_display_name), ''),
    NULLIF(btrim(p_phone), '')
  )
  ON CONFLICT (id) DO UPDATE SET
    user_type = EXCLUDED.user_type,
    display_name = EXCLUDED.display_name,
    phone = EXCLUDED.phone;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_my_profile(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_my_profile(text, text, text) TO authenticated;