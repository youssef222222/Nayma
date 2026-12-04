import { supabase } from './supabase';

export interface StreakInfo {
  current: number;
  best: number;
  freezesAvailable: number;
  freezesUsed: number;
  todayDone: boolean;
  todayActive: boolean;
}

export interface StreakDay {
  date: string;
  hasDoneTask: boolean;
  isFrozen: boolean;
  hasEvent: boolean;
}

/**
 * Get all days that have at least one done task, plus all freeze dates.
 * Returns a map of dateStr -> StreakDay for easy lookup.
 */
export async function fetchStreakData(userId: string): Promise<{
  days: Map<string, StreakDay>;
  freezesAvailable: number;
  bestStreak: number;
}> {
  const [tasksRes, freezesRes, eventsRes, profileRes] = await Promise.all([
    supabase.from('tasks').select('scheduled_date, status').eq('user_id', userId).eq('status', 'done'),
    supabase.from('streak_freezes').select('freeze_date').eq('user_id', userId),
    supabase.from('events').select('event_date').eq('user_id', userId),
    supabase.from('profiles').select('streak_freezes_granted, best_streak').eq('id', userId).maybeSingle(),
  ]);

  const days = new Map<string, StreakDay>();

  // Mark days with done tasks
  for (const task of tasksRes.data ?? []) {
    if (!task.scheduled_date) continue;
    const existing = days.get(task.scheduled_date);
    if (existing) {
      existing.hasDoneTask = true;
    } else {
      days.set(task.scheduled_date, {
        date: task.scheduled_date,
        hasDoneTask: true,
        isFrozen: false,
        hasEvent: false,
      });
    }
  }

  // Mark frozen days
  for (const freeze of freezesRes.data ?? []) {
    const existing = days.get(freeze.freeze_date);
    if (existing) {
      existing.isFrozen = true;
    } else {
      days.set(freeze.freeze_date, {
        date: freeze.freeze_date,
        hasDoneTask: false,
        isFrozen: true,
        hasEvent: false,
      });
    }
  }

  // Mark days with events
  for (const ev of eventsRes.data ?? []) {
    if (!ev.event_date) continue;
    const existing = days.get(ev.event_date);
    if (existing) {
      existing.hasEvent = true;
    } else {
      days.set(ev.event_date, {
        date: ev.event_date,
        hasDoneTask: false,
        isFrozen: false,
        hasEvent: true,
      });
    }
  }

  return {
    days,
    freezesAvailable: profileRes.data?.streak_freezes_granted ?? 2,
    bestStreak: profileRes.data?.best_streak ?? 0,
  };
}

function dateStr(d: Date): string {
  return d.toISOString().split('T')[0];
}

/**
 * Calculate current streak by walking backwards from today.
 * A day "counts" if it has a done task OR is frozen.
 * Streak breaks on the first day (going back) that has neither,
 * but we skip today if it's not yet completed (grace period).
 */
export function calculateStreak(days: Map<string, StreakDay>): { current: number; best: number } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = dateStr(today);

  const todayDay = days.get(todayStr);
  const todayActive = todayDay?.hasDoneTask || todayDay?.isFrozen || todayDay?.hasEvent || false;

  // If today is active, streak includes today.
  // If today is not active, streak is counted from yesterday.
  // (grace period — today isn't over yet)
  let cursor = new Date(today);
  if (!todayActive) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let current = 0;
  const visited: string[] = [];

  // Walk backwards counting consecutive "good" days
  while (true) {
    const ds = dateStr(cursor);
    const day = days.get(ds);

    if (day?.hasDoneTask || day?.isFrozen || day?.hasEvent) {
      current++;
      visited.push(ds);
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  // Calculate best streak by scanning all known days
  // Sort all day entries by date, find longest run of "good" consecutive days
  const allDates = Array.from(days.values()).sort((a, b) => a.date.localeCompare(b.date));
  let best = 0;
  let run = 0;
  let prev: Date | null = null;

  for (const day of allDates) {
    if (!day.hasDoneTask && !day.isFrozen && !day.hasEvent) continue;
    const d = new Date(day.date + 'T00:00:00');
    if (prev) {
      const diff = Math.round((d.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
      if (diff === 1) {
        run++;
      } else {
        run = 1;
      }
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = d;
  }

  // Best is the stored value or the calculated one, whichever is higher
  return { current, best };
}

export async function getStreakInfo(userId: string): Promise<StreakInfo> {
  const { days, freezesAvailable, bestStreak } = await fetchStreakData(userId);
  const { current, best } = calculateStreak(days);

  const todayStr = dateStr(new Date());
  const todayDay = days.get(todayStr);

  // Update best_streak in DB if current calculation beats stored value
  const effectiveBest = Math.max(best, bestStreak, current);
  if (effectiveBest > bestStreak) {
    await supabase.from('profiles').update({ best_streak: effectiveBest }).eq('id', userId);
  }

  // Count freezes used
  let freezesUsed = 0;
  for (const day of days.values()) {
    if (day.isFrozen) freezesUsed++;
  }

  return {
    current,
    best: effectiveBest,
    freezesAvailable,
    freezesUsed,
    todayDone: todayDay?.hasDoneTask ?? false,
    todayActive: todayDay?.hasDoneTask || todayDay?.isFrozen || todayDay?.hasEvent || false,
  };
}

/**
 * Use a freeze for yesterday (the most recent missed day).
 * Returns { success: boolean; error?: string; frozenDate?: string }
 */
export async function useFreeze(userId: string): Promise<{ success: boolean; error?: string; frozenDate?: string }> {
  // Check available freezes
  const { data: profile } = await supabase
    .from('profiles')
    .select('streak_freezes_granted')
    .eq('id', userId)
    .maybeSingle();

  if (!profile || profile.streak_freezes_granted <= 0) {
    return { success: false, error: 'no_freezes' };
  }

  // Find yesterday
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(0, 0, 0, 0);
  const yesterdayStr = dateStr(yesterday);

  // Check if yesterday already has a done task or a freeze
  const { days } = await fetchStreakData(userId);
  const yesterdayDay = days.get(yesterdayStr);
  if (yesterdayDay?.hasDoneTask || yesterdayDay?.hasEvent) {
    return { success: false, error: 'already_done' };
  }
  if (yesterdayDay?.isFrozen) {
    return { success: false, error: 'already_frozen' };
  }

  // Insert freeze
  const { error: insertError } = await supabase.from('streak_freezes').insert({
    user_id: userId,
    freeze_date: yesterdayStr,
  });

  if (insertError) {
    return { success: false, error: insertError.message };
  }

  // Decrement available freezes
  await supabase
    .from('profiles')
    .update({ streak_freezes_granted: profile.streak_freezes_granted - 1 })
    .eq('id', userId);

  return { success: true, frozenDate: yesterdayStr };
}

/**
 * Grant a new freeze (e.g. weekly reward). Called from client.
 */
export async function grantFreeze(userId: string): Promise<void> {
  const { data: profile } = await supabase
    .from('profiles')
    .select('streak_freezes_granted')
    .eq('id', userId)
    .maybeSingle();

  const current = profile?.streak_freezes_granted ?? 0;
  await supabase
    .from('profiles')
    .update({ streak_freezes_granted: Math.min(current + 1, 5) })
    .eq('id', userId);
}
