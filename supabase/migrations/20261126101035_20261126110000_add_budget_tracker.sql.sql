/*
# Add budget tracker tables

1. New Tables
- `budget_categories`
  - `id` (uuid, PK)
  - `user_id` (uuid, NOT NULL, DEFAULT auth.uid(), FK to auth.users ON DELETE CASCADE)
  - `name` (text, NOT NULL)
  - `color` (text, NOT NULL, DEFAULT '#6b7280')
  - `monthly_limit` (numeric, nullable — spending limit per month, null = unlimited)
  - `sort_order` (int, NOT NULL, DEFAULT 0)
  - `created_at` (timestamptz, DEFAULT now())

- `budget_expenses`
  - `id` (uuid, PK)
  - `user_id` (uuid, NOT NULL, DEFAULT auth.uid(), FK to auth.users ON DELETE CASCADE)
  - `category_id` (uuid, NOT NULL, FK to budget_categories ON DELETE CASCADE)
  - `title` (text, NOT NULL)
  - `amount` (numeric, NOT NULL, CHECK >= 0)
  - `expense_date` (date, NOT NULL, DEFAULT CURRENT_DATE)
  - `note` (text, nullable)
  - `created_at` (timestamptz, DEFAULT now())

2. Security
- Enable RLS on both tables.
- GRANT SELECT, INSERT, UPDATE, DELETE TO authenticated only.
- Owner-scoped CRUD: each authenticated user can only access their own rows.
- Indexes on user_id for efficient queries.

3. Notes
- Budget categories are user-created with optional monthly spending limits.
- Expenses are tied to a category and dated.
- Monthly limit helps users track if they're over/under budget.
*/

CREATE TABLE IF NOT EXISTS budget_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#6b7280',
  monthly_limit numeric(12,2),
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE budget_categories ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON budget_categories TO authenticated;
CREATE INDEX IF NOT EXISTS idx_budget_cat_user ON budget_categories (user_id, sort_order);

DROP POLICY IF EXISTS "select_own_budget_cat" ON budget_categories;
CREATE POLICY "select_own_budget_cat" ON budget_categories FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_budget_cat" ON budget_categories;
CREATE POLICY "insert_own_budget_cat" ON budget_categories FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_budget_cat" ON budget_categories;
CREATE POLICY "update_own_budget_cat" ON budget_categories FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_budget_cat" ON budget_categories;
CREATE POLICY "delete_own_budget_cat" ON budget_categories FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS budget_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES budget_categories(id) ON DELETE CASCADE,
  title text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  note text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE budget_expenses ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON budget_expenses TO authenticated;
CREATE INDEX IF NOT EXISTS idx_budget_exp_user_date ON budget_expenses (user_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_budget_exp_cat ON budget_expenses (category_id);

DROP POLICY IF EXISTS "select_own_budget_exp" ON budget_expenses;
CREATE POLICY "select_own_budget_exp" ON budget_expenses FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_budget_exp" ON budget_expenses;
CREATE POLICY "insert_own_budget_exp" ON budget_expenses FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_budget_exp" ON budget_expenses;
CREATE POLICY "update_own_budget_exp" ON budget_expenses FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_budget_exp" ON budget_expenses;
CREATE POLICY "delete_own_budget_exp" ON budget_expenses FOR DELETE TO authenticated USING (auth.uid() = user_id);
