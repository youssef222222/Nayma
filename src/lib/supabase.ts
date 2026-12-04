import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type UserType = 'student' | 'freelancer' | 'employee' | 'other';

export type TaskCategory = 'work' | 'study' | 'sport' | 'personal' | 'break' | 'other';

export type TaskStatus = 'pending' | 'in_progress' | 'done' | 'skipped';
export type ReminderCategory = 'bills' | 'subscriptions' | 'health' | 'nutrition' | 'fitness' | 'mindfulness' | 'other';
export type ReminderRepeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface Profile {
  id: string;
  user_type: UserType;
  display_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  is_staff: boolean;
  is_super_admin: boolean;
  is_suspended: boolean;
  suspended_at: string | null;
  last_seen_at: string | null;
  notifications_enabled: boolean;
  created_at: string;
}

export type EventType = 'birthday' | 'trip' | 'match' | 'holiday' | 'other';

export interface AppEvent {
  id: string;
  user_id: string;
  title: string;
  event_date: string;
  event_type: EventType;
  color: string | null;
  emoji: string | null;
  created_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  title: string;
  category: TaskCategory;
  is_fixed: boolean;
  duration_minutes: number;
  scheduled_time: string | null;
  end_time: string | null;
  scheduled_date: string | null;
  status: TaskStatus;
  sort_order: number;
  custom_color: string | null;
  created_at: string;
}

export interface Reminder {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  due_date: string;
  due_time: string | null;
  category: ReminderCategory;
  repeat_type: ReminderRepeat;
  is_completed: boolean;
  amount: number | null;
  is_habit: boolean;
  daily_target: number;
  created_at: string;
  updated_at: string;
}

export interface HabitLog {
  id: string;
  user_id: string;
  reminder_id: string;
  log_date: string;
  created_at: string;
}

export interface ReminderPayment {
  id: string;
  user_id: string;
  reminder_id: string | null;
  amount: number | null;
  paid_date: string;
  periods: number;
  note: string | null;
  reminder_title: string | null;
  reminder_category: ReminderCategory | null;
  receipt_url: string | null;
  created_at: string;
}

export interface UserTemplateTask {
  title: string;
  category: TaskCategory;
  is_fixed: boolean;
  scheduled_time: string | null;
  end_time: string | null;
  custom_color: string | null;
  sort_order: number;
}

export interface Subtask {
  id: string;
  user_id: string;
  task_id: string;
  title: string;
  is_completed: boolean;
  sort_order: number;
  created_at: string;
}

export type PomodoroSessionType = 'focus' | 'short_break' | 'long_break';

export interface PomodoroSession {
  id: string;
  user_id: string;
  task_id: string | null;
  duration_minutes: number;
  session_type: PomodoroSessionType;
  completed: boolean;
  started_at: string;
  completed_at: string | null;
  created_at: string;
}

export interface UserTemplate {
  id: string;
  user_id: string;
  name: string;
  tasks: UserTemplateTask[];
  created_at: string;
}

export interface BudgetCategory {
  id: string;
  user_id: string;
  name: string;
  color: string;
  monthly_limit: number | null;
  sort_order: number;
  created_at: string;
}

export interface BudgetExpense {
  id: string;
  user_id: string;
  category_id: string;
  title: string;
  amount: number;
  expense_date: string;
  note: string | null;
  created_at: string;
}

export type FriendshipStatus = 'pending' | 'accepted' | 'declined';

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendshipStatus;
  created_at: string;
  responded_at: string | null;
}

export interface DirectMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface ConversationPreview {
  friend_id: string;
  display_name: string;
  avatar_url: string | null;
  last_message: string;
  last_time: string;
  last_sender_id: string;
  unread_count: number;
}

export interface SharedTemplate {
  id: string;
  sharer_id: string;
  recipient_id: string;
  template_id: string | null;
  template_name: string;
  template_tasks: UserTemplateTask[];
  message: string | null;
  accepted_at: string | null;
  created_at: string;
}

export interface SearchedUser {
  id: string;
  display_name: string;
  avatar_url: string | null;
  user_type: UserType;
}

export interface FriendUser {
  id: string;
  display_name: string;
  avatar_url: string | null;
  user_type: UserType;
  friends_since: string | null;
}

export interface AIChatMessage {
  id: string;
  user_id: string;
  role: 'user' | 'assistant';
  content: string;
  tasks_snapshot: string | null;
  created_at: string;
}

export interface AISuggestedTask {
  title: string;
  category: TaskCategory;
  scheduled_time: string | null;
  end_time: string | null;
  duration_minutes: number;
}
