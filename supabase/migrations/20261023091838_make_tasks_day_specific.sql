/*
# Make task history day-specific

1. Data preservation
- Existing task rows are kept unchanged except for missing dates.
- Existing fixed tasks without a scheduled date are assigned to the current day so they remain visible instead of becoming an undated repeating routine.

2. Important behavior
- Every task is associated with a concrete `scheduled_date`.
- The application will use `is_fixed` only as the task's user-selected label/type; it will not automatically copy that task to other days.
- Routines are copied by creating new task rows for the selected day, preserving the original records and their historical status.

3. Security
- No tables, policies, grants, or permissions are changed.
*/

UPDATE tasks
SET scheduled_date = CURRENT_DATE
WHERE scheduled_date IS NULL;
