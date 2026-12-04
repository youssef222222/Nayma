/*
# Add end_time + custom_color to tasks

## Overview
Tasks now use start_time + end_time (the user picks a time range, which can exceed 4h).
Fixed tasks apply to all weekdays (Mon-Fri) excluding weekends.
Flexible tasks apply only to the specific scheduled_date.

## Changes to tasks table
- `end_time` (time) — when the task ends. For flexible tasks without a specific time this can be null.
- `custom_color` (text) — optional hex color for "autre" category tasks the user customizes.
*/

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS end_time time;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS custom_color text;

-- Update constraint: scheduled_time is no longer required for fixed tasks at the DB level
-- (application enforces it). Keep duration_minutes for backwards reference but it's now derived.

COMMENT ON COLUMN tasks.end_time IS 'End time for the task. Required for fixed tasks.';
COMMENT ON COLUMN tasks.custom_color IS 'Optional hex color override for the task (used by "autre" category).';
