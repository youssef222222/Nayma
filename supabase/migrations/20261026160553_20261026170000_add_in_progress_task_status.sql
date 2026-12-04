/*
# Add the in-progress task status

1. Purpose
- Add a clear database-supported state for tasks the user has started but not finished.
- Preserve every existing task and keep the current pending, done, and skipped states.

2. Modified Tables
- `tasks.status`
- The existing text column now accepts `pending`, `in_progress`, `done`, or `skipped`.
- Existing rows are not deleted or rewritten.

3. Security
- No tables, ownership rules, grants, or RLS policies are changed.
- The existing authenticated-user policies continue to protect task updates.

4. Important Notes
- `in_progress` is intentionally stored as a regular task status so it survives refreshes and sign-ins.
- The constraint is added only when missing, making this migration safe to re-run.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'tasks_status_check'
      AND conrelid = 'public.tasks'::regclass
  ) THEN
    ALTER TABLE public.tasks
      ADD CONSTRAINT tasks_status_check
      CHECK (status IN ('pending', 'in_progress', 'done', 'skipped'));
  END IF;
END $$;
