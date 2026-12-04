/*
# Add personal day templates

1. New Tables
- `user_templates`
  - `id` (uuid, primary key)
  - `user_id` (uuid, owner, defaults to the authenticated user)
  - `name` (text, the name the user gives this saved day)
  - `tasks` (jsonb, array of task snapshots: title, category, is_fixed, scheduled_time, end_time, custom_color, sort_order)
  - `created_at` (timestamptz)
- Each authenticated user can save any day's tasks as a named template and re-apply it to another day.

2. Security
- Enable RLS on `user_templates`.
- Grant CRUD to `authenticated` only (the app requires sign-in).
- Owner-scoped CRUD: each user can only access rows they own.
- `user_id` defaults to `auth.uid()` so inserts that omit it still satisfy the WITH CHECK.

3. Important Notes
- Task snapshots are stored as jsonb so a template is self-contained and does not break if task rows are later edited or deleted.
- Re-applying a template creates brand-new pending task rows for the selected date; it never overwrites existing tasks.
- This migration is safe to re-run: the table is created with IF NOT EXISTS and policies are dropped before recreate.
*/

CREATE TABLE IF NOT EXISTS public.user_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  tasks jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_templates ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_templates TO authenticated;

DROP POLICY IF EXISTS "select_own_templates" ON public.user_templates;
CREATE POLICY "select_own_templates"
ON public.user_templates FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_templates" ON public.user_templates;
CREATE POLICY "insert_own_templates"
ON public.user_templates FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_templates" ON public.user_templates;
CREATE POLICY "update_own_templates"
ON public.user_templates FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_templates" ON public.user_templates;
CREATE POLICY "delete_own_templates"
ON public.user_templates FOR DELETE
TO authenticated USING (auth.uid() = user_id);
