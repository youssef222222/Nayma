/*
# Add fitness and mindfulness habit categories

Habit reminders (water, exercise, meditation) need categories that
better describe them than the existing payment-oriented ones.

1. Modified tables
- `reminders`: dropped the old CHECK constraint on category and added a new one
  that also allows 'fitness' and 'mindfulness'.

2. Notes
- Existing rows keep their current category value — all old values are still valid.
- The two new categories are intended primarily for habits but can be used by
  any reminder.
*/

ALTER TABLE public.reminders DROP CONSTRAINT IF EXISTS reminders_category_check;

ALTER TABLE public.reminders ADD CONSTRAINT reminders_category_check
  CHECK (category IN ('bills', 'subscriptions', 'health', 'nutrition', 'fitness', 'mindfulness', 'other'));
