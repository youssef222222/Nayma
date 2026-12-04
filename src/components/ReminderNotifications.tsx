import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, type Reminder, type HabitLog } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Bell, X } from 'lucide-react';

type AlertKind = 'reminder' | 'habit' | 'payment_tomorrow' | 'payment_today';

interface ActiveAlert {
  reminder: Reminder;
  kind: AlertKind;
  dismissed: boolean;
}

function toReminderDateTime(date: string, time: string | null): Date {
  const parts = time ? time.split(':').map(Number) : [9, 0];
  const d = new Date(`${date}T00:00:00`);
  d.setHours(parts[0] ?? 9, parts[1] ?? 0, 0, 0);
  return d;
}


function playChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (start: number, freq: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(0.18, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration + 0.05);
    };

    playNote(0, 880, 0.25);
    playNote(0.18, 1175, 0.3);

    window.setTimeout(() => ctx.close(), 900);
  } catch {
    // Audio unavailable; alerts still render visually.
  }
}

export default function ReminderNotifications({ onOpenReminders }: { onOpenReminders: () => void }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [alerts, setAlerts] = useState<ActiveAlert[]>([]);
  const firedRef = useRef<Set<string>>(new Set());
  const notifiedTodayRef = useRef<Map<string, string>>(new Map());

  const requestPermission = useCallback(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  }, []);

  useEffect(() => { requestPermission(); }, [requestPermission]);

  const fireAlert = useCallback((reminder: Reminder, kind: AlertKind = 'reminder') => {
    const todayStr = new Date().toISOString().split('T')[0];
    const key = `${reminder.id}:${kind}:${kind === 'habit' ? todayStr : reminder.due_date}`;
    if (firedRef.current.has(key)) return;
    firedRef.current.add(key);
    notifiedTodayRef.current.set(reminder.id, todayStr);

    setAlerts((current) => [...current, { reminder, kind, dismissed: false }]);
    playChime();

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const body = kind === 'payment_tomorrow'
          ? `${t('notifications.paymentTomorrow')}: ${reminder.title}`
          : kind === 'payment_today'
            ? `${t('notifications.paymentToday')}: ${reminder.title}`
            : kind === 'habit'
              ? `${reminder.title} — ${reminder.daily_target}×/jour`
              : reminder.title;
        new Notification(t('app.name'), {
          body,
          tag: key,
        });
      } catch {
        // Notification failed; in-app alert still shown.
      }
    }
  }, [t]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const checkDue = async () => {
      const now = new Date();
      const todayStr = now.toISOString().split('T')[0];

      const { data } = await supabase
        .from('reminders')
        .select('*');
      if (cancelled || !data) return;

      const reminders = data as Reminder[];

      // Regular (non-habit) reminders: only incomplete ones
      const regularDue = reminders.filter((reminder) => {
        if (reminder.is_habit || reminder.is_completed || reminder.category === 'bills' || reminder.category === 'subscriptions') return false;
        const target = toReminderDateTime(reminder.due_date, reminder.due_time);
        const diffMs = now.getTime() - target.getTime();
        if (diffMs < 0 || diffMs > 90_000) return false;
        const key = `${reminder.id}:${reminder.due_date}`;
        return !firedRef.current.has(key);
      });

      // Habit reminders: fire at reminder time if target not yet reached today
      const habitReminders = reminders.filter((r) => r.is_habit && r.due_time);
      const { data: todayLogs } = await supabase
        .from('reminder_habit_logs')
        .select('*')
        .eq('log_date', todayStr);
      const habitLogCounts = new Map<string, number>();
      for (const log of (todayLogs as HabitLog[]) ?? []) {
        habitLogCounts.set(log.reminder_id, (habitLogCounts.get(log.reminder_id) ?? 0) + 1);
      }

      const paymentDue = reminders
        .filter((reminder) => {
          if (reminder.is_habit || reminder.is_completed || (reminder.category !== 'bills' && reminder.category !== 'subscriptions')) return false;
          return reminder.due_date === todayStr || reminder.due_date === new Date(Date.now() + 86400000).toISOString().split('T')[0];
        })
        .map((reminder) => ({ reminder, kind: reminder.due_date === todayStr ? 'payment_today' as const : 'payment_tomorrow' as const }));

      const habitDue = habitReminders.filter((reminder) => {
        const count = habitLogCounts.get(reminder.id) ?? 0;
        if (count >= reminder.daily_target) return false;
        const target = toReminderDateTime(reminder.due_date, reminder.due_time);
        const diffMs = now.getTime() - target.getTime();
        if (diffMs < 0 || diffMs > 90_000) return false;
        const key = `${reminder.id}:habit:${todayStr}`;
        return !firedRef.current.has(key);
      });

      regularDue.forEach((reminder) => fireAlert(reminder, 'reminder'));
      paymentDue.forEach(({ reminder, kind }) => fireAlert(reminder, kind));
      habitDue.forEach((reminder) => fireAlert(reminder, 'habit'));
    };

    void checkDue();
    const interval = window.setInterval(checkDue, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [user, fireAlert]);

  useEffect(() => {
    const todayKey = new Date().toISOString().split('T')[0];
    const activeForToday = new Set(alerts.map((a) => a.reminder.id));
    for (const [reminderId, notifiedDate] of notifiedTodayRef.current.entries()) {
      if (notifiedDate !== todayKey) {
        firedRef.current.delete(`${reminderId}:${notifiedDate}`);
      }
    }
    void activeForToday;
  }, [alerts]);

  const dismiss = (id: string) => {
    setAlerts((current) => current.filter((a) => a.reminder.id !== id));
  };

  const dismissAll = () => setAlerts([]);

  if (alerts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2">
      {alerts.slice(-3).map(({ reminder, kind }) => (
        <div
          key={reminder.id}
          className="animate-[grow_0.25s_ease-out] rounded-2xl border border-amber-200 bg-white p-4 shadow-xl shadow-amber-500/20 dark:border-amber-900/60 dark:bg-slate-900"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white">
              <Bell className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-amber-500">
                {kind === 'payment_tomorrow' ? t('notifications.paymentTomorrow') : kind === 'payment_today' ? t('notifications.paymentToday') : t('reminders.title')}
              </p>
              <h3 className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-white">{reminder.title}</h3>
              {reminder.description && (
                <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{reminder.description}</p>
              )}
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => { dismiss(reminder.id); onOpenReminders(); }}
                  className="flex-1 rounded-lg bg-blue-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-600 transition"
                >
                  {t('reminders.open')}
                </button>
                <button
                  onClick={() => dismiss(reminder.id)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 transition"
                >
                  {t('reminders.dismiss')}
                </button>
              </div>
            </div>
            <button
              onClick={() => dismiss(reminder.id)}
              className="rounded-lg p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-500 dark:hover:bg-slate-800"
              aria-label={t('common.close')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
      {alerts.length > 1 && (
        <button
          onClick={dismissAll}
          className="self-end rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition"
        >
          {t('reminders.dismissAll')} ({alerts.length})
        </button>
      )}
    </div>
  );
}
