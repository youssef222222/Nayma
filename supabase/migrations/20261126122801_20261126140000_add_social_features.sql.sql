/*
# Add Social Features: Friends, Messages, Shared Templates

## Overview
Adds three new tables to support social features:
1. `friendships` — tracks friend requests and accepted friendships between users
2. `direct_messages` — 1-to-1 messages between friends
3. `shared_templates` — users can share their day templates with friends

## New Tables

### friendships
- `id` (uuid, PK)
- `requester_id` (uuid, FK → auth.users) — user who sent the request
- `addressee_id` (uuid, FK → auth.users) — user who received the request
- `status` (text, check: 'pending' | 'accepted' | 'declined') — default 'pending'
- `created_at` (timestamptz)
- `responded_at` (timestamptz, nullable) — when the addressee accepted/declined

### direct_messages
- `id` (uuid, PK)
- `sender_id` (uuid, FK → auth.users, DEFAULT auth.uid())
- `recipient_id` (uuid, FK → auth.users)
- `body` (text, 1-2000 chars)
- `read_at` (timestamptz, nullable)
- `created_at` (timestamptz)

### shared_templates
- `id` (uuid, PK)
- `sharer_id` (uuid, FK → auth.users, DEFAULT auth.uid())
- `recipient_id` (uuid, FK → auth.users)
- `template_id` (uuid, FK → user_templates) — the original template
- `template_name` (text) — snapshot of template name at share time
- `template_tasks` (jsonb) — snapshot of tasks at share time
- `message` (text, nullable, max 500 chars) — optional personal note
- `accepted_at` (timestamptz, nullable) — when recipient imported it
- `created_at` (timestamptz)

## Security
- RLS enabled on all three tables.
- Grants to `authenticated` only (app has sign-in).
- `friendships`: both parties can see a row; only requester can insert; only addressee can update status.
- `direct_messages`: sender and recipient can see; only sender can insert; only recipient can mark read.
- `shared_templates`: sharer and recipient can see; only sharer can insert; only recipient can update accepted_at.
- Indexes on user-id columns for performance.
- `shared_templates` checks that sharer and recipient are friends via a SECURITY DEFINER function `are_friends`.
*/

-- ─── friendships ───
CREATE TABLE IF NOT EXISTS friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  addressee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);

ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_friendships_requester ON friendships(requester_id);
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON friendships(addressee_id);
CREATE INDEX IF NOT EXISTS idx_friendships_status ON friendships(status);

GRANT SELECT, INSERT, UPDATE, DELETE ON friendships TO authenticated;

DROP POLICY IF EXISTS "select_friendships" ON friendships;
CREATE POLICY "select_friendships"
ON friendships FOR SELECT
TO authenticated
USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

DROP POLICY IF EXISTS "insert_friendships" ON friendships;
CREATE POLICY "insert_friendships"
ON friendships FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = requester_id AND auth.uid() <> addressee_id);

DROP POLICY IF EXISTS "update_friendships" ON friendships;
CREATE POLICY "update_friendships"
ON friendships FOR UPDATE
TO authenticated
USING (auth.uid() = addressee_id)
WITH CHECK (auth.uid() = addressee_id);

DROP POLICY IF EXISTS "delete_friendships" ON friendships;
CREATE POLICY "delete_friendships"
ON friendships FOR DELETE
TO authenticated
USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

-- Prevent duplicate friend requests
CREATE UNIQUE INDEX IF NOT EXISTS idx_friendships_unique_pair
ON friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));

-- ─── direct_messages ───
CREATE TABLE IF NOT EXISTS direct_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) >= 1 AND char_length(body) <= 2000),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE direct_messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_dm_sender ON direct_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_dm_recipient ON direct_messages(recipient_id);
CREATE INDEX IF NOT EXISTS idx_dm_created ON direct_messages(created_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON direct_messages TO authenticated;

DROP POLICY IF EXISTS "select_dm" ON direct_messages;
CREATE POLICY "select_dm"
ON direct_messages FOR SELECT
TO authenticated
USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "insert_dm" ON direct_messages;
CREATE POLICY "insert_dm"
ON direct_messages FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = sender_id
  AND EXISTS (
    SELECT 1 FROM friendships f
    WHERE f.status = 'accepted'
    AND (
      (f.requester_id = auth.uid() AND f.addressee_id = direct_messages.recipient_id)
      OR (f.addressee_id = auth.uid() AND f.requester_id = direct_messages.recipient_id)
    )
  )
);

DROP POLICY IF EXISTS "update_dm" ON direct_messages;
CREATE POLICY "update_dm"
ON direct_messages FOR UPDATE
TO authenticated
USING (auth.uid() = recipient_id)
WITH CHECK (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "delete_dm" ON direct_messages;
CREATE POLICY "delete_dm"
ON direct_messages FOR DELETE
TO authenticated
USING (auth.uid() = sender_id);

-- ─── shared_templates ───
CREATE TABLE IF NOT EXISTS shared_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sharer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  template_id uuid REFERENCES user_templates(id) ON DELETE SET NULL,
  template_name text NOT NULL,
  template_tasks jsonb NOT NULL DEFAULT '[]'::jsonb,
  message text CHECK (message IS NULL OR char_length(message) <= 500),
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE shared_templates ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_shared_templates_sharer ON shared_templates(sharer_id);
CREATE INDEX IF NOT EXISTS idx_shared_templates_recipient ON shared_templates(recipient_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON shared_templates TO authenticated;

DROP POLICY IF EXISTS "select_shared_templates" ON shared_templates;
CREATE POLICY "select_shared_templates"
ON shared_templates FOR SELECT
TO authenticated
USING (auth.uid() = sharer_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "insert_shared_templates" ON shared_templates;
CREATE POLICY "insert_shared_templates"
ON shared_templates FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = sharer_id
  AND EXISTS (
    SELECT 1 FROM friendships f
    WHERE f.status = 'accepted'
    AND (
      (f.requester_id = auth.uid() AND f.addressee_id = shared_templates.recipient_id)
      OR (f.addressee_id = auth.uid() AND f.requester_id = shared_templates.recipient_id)
    )
  )
);

DROP POLICY IF EXISTS "update_shared_templates" ON shared_templates;
CREATE POLICY "update_shared_templates"
ON shared_templates FOR UPDATE
TO authenticated
USING (auth.uid() = recipient_id)
WITH CHECK (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "delete_shared_templates" ON shared_templates;
CREATE POLICY "delete_shared_templates"
ON shared_templates FOR DELETE
TO authenticated
USING (auth.uid() = sharer_id);

-- ─── Helper function: search users by email or display_name ───
CREATE OR REPLACE FUNCTION search_users(query text)
RETURNS TABLE (
  id uuid,
  display_name text,
  avatar_url text,
  user_type text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.display_name, p.avatar_url, p.user_type
  FROM profiles p
  WHERE p.id <> auth.uid()
    AND p.is_suspended = false
    AND (
      p.display_name ILIKE '%' || trim(query) || '%'
      OR
      EXISTS (
        SELECT 1 FROM auth.users u
        WHERE u.id = p.id AND u.email ILIKE '%' || trim(query) || '%'
      )
    )
  LIMIT 10;
$$;

REVOKE EXECUTE ON FUNCTION search_users(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION search_users(text) TO authenticated;

-- ─── Helper function: get friends list ───
CREATE OR REPLACE FUNCTION get_friends()
RETURNS TABLE (
  id uuid,
  display_name text,
  avatar_url text,
  user_type text,
  friends_since timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    CASE WHEN f.requester_id = auth.uid() THEN f.addressee_id ELSE f.requester_id END AS id,
    p.display_name,
    p.avatar_url,
    p.user_type,
    f.responded_at AS friends_since
  FROM friendships f
  JOIN profiles p ON p.id = (CASE WHEN f.requester_id = auth.uid() THEN f.addressee_id ELSE f.requester_id END)
  WHERE f.status = 'accepted'
    AND (f.requester_id = auth.uid() OR f.addressee_id = auth.uid());
$$;

REVOKE EXECUTE ON FUNCTION get_friends() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_friends() TO authenticated;
