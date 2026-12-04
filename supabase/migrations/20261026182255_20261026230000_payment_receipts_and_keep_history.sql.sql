/*
# Keep payment history when reminders are deleted + receipt images

1. Changes to existing tables
- `reminder_payments.reminder_id`: drop the CASCADE foreign key and recreate it as
  nullable with ON DELETE SET NULL, so deleting a reminder keeps the old payment
  rows (the user explicitly wants history preserved).
- `reminder_payments`: add `reminder_title` (text) and `reminder_category` (text)
  snapshot columns so the history still shows a name + category after the parent
  reminder is gone.
- `reminder_payments`: add `receipt_url` (text) for an optional receipt photo path
  stored in the `receipts` storage bucket.

2. Security
- No new RLS policies needed: reminder_payments already has owner-scoped CRUD.
- A private storage bucket `receipts` is created with an INSERT/SELECT/UPDATE/DELETE
  policy scoped to the authenticated owner of the object path (`user_id`).

3. Important Notes
- Existing payment rows get NULL snapshot columns; the frontend falls back to the
  live reminder when the FK is still present, and to the snapshot when it is not.
- This migration is safe to re-run: column additions use IF NOT EXISTS, the FK is
  dropped before recreate, and storage policies are dropped before recreate.
*/

-- 1. Add snapshot + receipt columns
ALTER TABLE public.reminder_payments
  ADD COLUMN IF NOT EXISTS reminder_title text,
  ADD COLUMN IF NOT EXISTS reminder_category text CHECK (reminder_category IS NULL OR reminder_category IN ('bills', 'subscriptions', 'health', 'nutrition', 'other')),
  ADD COLUMN IF NOT EXISTS receipt_url text;

-- 2. Make reminder_id nullable (so we can SET NULL on delete)
ALTER TABLE public.reminder_payments ALTER COLUMN reminder_id DROP NOT NULL;

-- 3. Replace the CASCADE FK with a SET NULL FK
ALTER TABLE public.reminder_payments
  DROP CONSTRAINT IF EXISTS reminder_payments_reminder_id_fkey;

ALTER TABLE public.reminder_payments
  ADD CONSTRAINT reminder_payments_reminder_id_fkey
  FOREIGN KEY (reminder_id) REFERENCES public.reminders(id) ON DELETE SET NULL;

-- 4. Backfill snapshot columns for existing rows from the current reminders
UPDATE public.reminder_payments p
SET
  reminder_title = r.title,
  reminder_category = r.category
FROM public.reminders r
WHERE p.reminder_id = r.id
  AND p.reminder_title IS NULL;

-- 5. Create a private storage bucket for receipts
INSERT INTO storage.buckets (id, name, public)
VALUES ('receipts', 'receipts', false)
ON CONFLICT (id) DO NOTHING;

-- 6. Storage policies: only the owning user can manage their receipts
DROP POLICY IF EXISTS "select_own_receipts" ON storage.objects;
CREATE POLICY "select_own_receipts" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "insert_own_receipts" ON storage.objects;
CREATE POLICY "insert_own_receipts" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "update_own_receipts" ON storage.objects;
CREATE POLICY "update_own_receipts" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "delete_own_receipts" ON storage.objects;
CREATE POLICY "delete_own_receipts" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text);
