/*
# Add public contact messages

1. New Tables
- `contact_messages` stores messages submitted through the public Nayma contact form.
- `id` is the generated message identifier.
- `name` stores the visitor's name.
- `email` stores the visitor's reply address.
- `subject` stores the selected or entered reason for contact.
- `message` stores the visitor's support request.
- `created_at` records when the message was submitted.

2. Security
- Row level security is enabled on `contact_messages`.
- Anonymous and signed-in visitors may insert a message, which is required for a public contact form.
- No browser role can read, update, or delete contact messages; administrative access remains server-side.
- Insert grants are limited to the columns needed by the form.

3. Validation
- Name, email, subject, and message are required.
- Database checks limit field sizes and reject blank values.
*/

CREATE TABLE IF NOT EXISTS public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  email text NOT NULL CHECK (char_length(btrim(email)) BETWEEN 5 AND 320),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 2 AND 160),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 10 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

GRANT INSERT (name, email, subject, message) ON public.contact_messages TO anon, authenticated;

DROP POLICY IF EXISTS "Public can submit contact messages" ON public.contact_messages;
CREATE POLICY "Public can submit contact messages"
ON public.contact_messages
FOR INSERT
TO anon, authenticated
WITH CHECK (
  char_length(btrim(name)) BETWEEN 2 AND 120
  AND char_length(btrim(email)) BETWEEN 5 AND 320
  AND char_length(btrim(subject)) BETWEEN 2 AND 160
  AND char_length(btrim(message)) BETWEEN 10 AND 5000
);
