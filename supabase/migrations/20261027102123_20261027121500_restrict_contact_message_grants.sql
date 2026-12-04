/*
# Restrict contact message browser access

1. Modified Tables
- `contact_messages` keeps the same columns and stored messages.
- Browser roles lose read, update, and delete access.

2. Security
- Revoke all table privileges from `anon` and `authenticated` first.
- Grant only column-limited INSERT access for the public contact form.
- The existing insert-only RLS policy remains the row-level gate.

3. Important Notes
- This prevents visitors from reading or modifying submitted messages through the browser.
- Administrative access is intentionally not exposed to the landing page.
*/

REVOKE ALL PRIVILEGES ON public.contact_messages FROM anon, authenticated;
GRANT INSERT (name, email, subject, message) ON public.contact_messages TO anon, authenticated;
