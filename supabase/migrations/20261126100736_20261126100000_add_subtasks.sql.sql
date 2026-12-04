/*
# Add subtasks table

1. New Tables
- `subtasks`
  - `id` (uuid, PK)
  - `user_id` (uuid, NOT NULL, DEFAULT auth.uid(), FK to auth.users ON DELETE CASCADE)
  - `task_id` (uuid, NOT NULL, FK to tasks ON DELETE CASCADE)
  - `title` (text, NOT NULL)
  - `is_completed` (boolean, NOT NULL, DEFAULT false)
  - `sort_order` (int, NOT NULL, DEFAULT 0)
  - `created_at` (timestamptz, DEFAULT now())

2. Security
- Enable RLS on `subtasks`.
- GRANT SELECT, INSERT, UPDATE, DELETE TO authenticated only.
- Owner-scoped CRUD: each authenticated user can only access subtasks for tasks they own.
- Index on task_id for efficient joins.

3. Notes
- Subtasks belong to a parent task and are deleted with it (CASCADE).
- `is_completed` tracks individual subtask completion.
- The parent task's completion is independent of subtask states.
*/

CREATE TABLE IF NOT EXISTS subtasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title text NOT NULL,
  is_completed boolean NOT NULL DEFAULT false,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE subtasks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON subtasks TO authenticated;

CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks (task_id, sort_order);

DROP POLICY IF EXISTS "select_own_subtasks" ON subtasks;
CREATE POLICY "select_own_subtasks"
  ON subtasks FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_subtasks" ON subtasks;
CREATE POLICY "insert_own_subtasks"
  ON subtasks FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_subtasks" ON subtasks;
CREATE POLICY "update_own_subtasks"
  ON subtasks FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_subtasks" ON subtasks;
CREATE POLICY "delete_own_subtasks"
  ON subtasks FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
