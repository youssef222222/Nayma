/*
# Fix repeat_type constraint to allow daily habits

The original reminders table had a CHECK constraint on repeat_type
that only allowed 'none', 'weekly', 'monthly', 'yearly'.
Habit reminders need repeat_type = 'daily', which was rejected by the constraint,
making it impossible to save habit reminders.

1. Modified tables
- `reminders`: dropped the old CHECK constraint on repeat_type and added a new one
  that also allows 'daily'.
*/

ALTER TABLE public.reminders DROP CONSTRAINT IF EXISTS reminders_repeat_type_check;

ALTER TABLE public.reminders ADD CONSTRAINT reminders_repeat_type_check
  CHECK (repeat_type IN ('none', 'daily', 'weekly', 'monthly', 'yearly'));
