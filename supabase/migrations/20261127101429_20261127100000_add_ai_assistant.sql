/*
# Add AI Assistant chat tables

1. New Tables
- `ai_chat_messages`
  - `id` (uuid, primary key)
  - `user_id` (uuid, not null, references auth.users, defaults to auth.uid())
  - `role` (text, not null): 'user' | 'assistant'
  - `content` (text, not null): message body
  - `tasks_snapshot` (jsonb, nullable): optional snapshot of user's tasks at time of message
  - `created_at` (timestamptz, defaults to now())

2. Security
- Enable RLS on `ai_chat_messages`.
- Grant CRUD to `authenticated` only (app requires sign-in).
- Owner-scoped CRUD: each authenticated user can only access their own chat messages.

3. Notes
- Chat history is per-user, stored in the database.
- `tasks_snapshot` lets the assistant see the user's current tasks without re-querying.
*/

CREATE TABLE IF NOT EXISTS ai_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  tasks_snapshot jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ai_chat_messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON ai_chat_messages TO authenticated;

DROP POLICY IF EXISTS "select_own_ai_messages" ON ai_chat_messages;
CREATE POLICY "select_own_ai_messages"
ON ai_chat_messages FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_ai_messages" ON ai_chat_messages;
CREATE POLICY "insert_own_ai_messages"
ON ai_chat_messages FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_ai_messages" ON ai_chat_messages;
CREATE POLICY "update_own_ai_messages"
ON ai_chat_messages FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_ai_messages" ON ai_chat_messages;
CREATE POLICY "delete_own_ai_messages"
ON ai_chat_messages FOR DELETE
TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_user_created ON ai_chat_messages (user_id, created_at DESC);
