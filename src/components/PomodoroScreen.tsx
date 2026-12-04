import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, type PomodoroSessionType, type PomodoroSession, type Task } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  Play, Pause, RotateCcw, SkipForward, Coffee, Brain, CheckCircle2, Timer, BarChart3, X,
} from 'lucide-react';

type Phase = 'focus' | 'short_break' | 'long_break';

const DEFAULT_DURATIONS: Record<Phase, number> = {
  focus: 25,
  short_break: 5,
  long_break: 15,
};

const PHASE_META: Record<Phase, { icon: typeof Brain; color: string; bg: string; ring: string }> = {
  focus: { icon: Brain, color: 'text-rose-600 dark:text-rose-400', bg: 'from-rose-500 to-red-600', ring: 'ring-rose-400' },
  short_break: { icon: Coffee, color: 'text-emerald-600 dark:text-emerald-400', bg: 'from-emerald-500 to-teal-600', ring: 'ring-emerald-400' },
  long_break: { icon: Coffee, color: 'text-blue-600 dark:text-blue-400', bg: 'from-blue-500 to-indigo-600', ring: 'ring-blue-400' },
};

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function PomodoroScreen() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const [phase, setPhase] = useState<Phase>('focus');
  const [durations, setDurations] = useState<Record<Phase, number>>(DEFAULT_DURATIONS);
  const [secondsLeft, setSecondsLeft] = useState(DEFAULT_DURATIONS.focus * 60);
  const [running, setRunning] = useState(false);
  const [completedFocus, setCompletedFocus] = useState(0);
  const [sessions, setSessions] = useState<PomodoroSession[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionStartRef = useRef<string | null>(null);

  const fetchSessions = useCallback(async () => {
    if (!user) return;
    const today = new Date().toISOString().split('T')[0];
    const { data } = await supabase
      .from('pomodoro_sessions')
      .select('*')
      .eq('session_type', 'focus')
      .eq('completed', true)
      .gte('completed_at', today + 'T00:00:00')
      .order('completed_at', { ascending: false });
    if (data) {
      setSessions(data);
      setCompletedFocus(data.length);
    }
  }, [user]);

  const fetchTasks = useCallback(async () => {
    if (!user) return;
    const today = new Date().toISOString().split('T')[0];
    const { data } = await supabase
      .from('tasks')
      .select('*')
      .eq('scheduled_date', today)
      .neq('status', 'done')
      .order('scheduled_time', { ascending: true });
    if (data) setTasks(data);
  }, [user]);

  useEffect(() => {
    fetchSessions();
    fetchTasks();
  }, [fetchSessions, fetchTasks]);

  // Timer tick
  useEffect(() => {
    if (!running) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }
    intervalRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [running]);

  // Auto-complete when timer hits 0
  const completeSession = useCallback(async () => {
    if (!user) return;
    const duration = durations[phase];
    const startedAt = sessionStartRef.current ?? new Date().toISOString();
    const { error: insErr } = await supabase.from('pomodoro_sessions').insert({
      user_id: user.id,
      task_id: phase === 'focus' ? selectedTaskId : null,
      duration_minutes: duration,
      session_type: phase,
      completed: true,
      started_at: startedAt,
      completed_at: new Date().toISOString(),
    });
    if (insErr) {
      setError(t('pomo.errSave'));
      setTimeout(() => setError(null), 3000);
    } else {
      if (phase === 'focus') {
        setCompletedFocus((c) => c + 1);
        fetchSessions();
        // Auto-advance: every 4 focus sessions → long break
        const nextCount = completedFocus + 1;
        const nextPhase: Phase = nextCount % 4 === 0 ? 'long_break' : 'short_break';
        setPhase(nextPhase);
        setSecondsLeft(durations[nextPhase] * 60);
      } else {
        setPhase('focus');
        setSecondsLeft(durations.focus * 60);
      }
    }
    setRunning(false);
    sessionStartRef.current = null;
  }, [user, phase, durations, selectedTaskId, completedFocus, fetchSessions, t]);

  useEffect(() => {
    if (secondsLeft === 0 && running) {
      completeSession();
    }
  }, [secondsLeft, running, completeSession]);

  const handleStart = () => {
    if (!running) {
      sessionStartRef.current = new Date().toISOString();
      setRunning(true);
    }
  };

  const handlePause = () => {
    setRunning(false);
  };

  const handleReset = () => {
    setRunning(false);
    sessionStartRef.current = null;
    setSecondsLeft(durations[phase] * 60);
  };

  const handleSkip = () => {
    setRunning(false);
    sessionStartRef.current = null;
    if (phase === 'focus') {
      const nextPhase: Phase = (completedFocus + 1) % 4 === 0 ? 'long_break' : 'short_break';
      setPhase(nextPhase);
      setSecondsLeft(durations[nextPhase] * 60);
    } else {
      setPhase('focus');
      setSecondsLeft(durations.focus * 60);
    }
  };

  const switchPhase = (newPhase: Phase) => {
    setRunning(false);
    sessionStartRef.current = null;
    setPhase(newPhase);
    setSecondsLeft(durations[newPhase] * 60);
  };

  const saveSettings = () => {
    setSecondsLeft(durations[phase] * 60);
    setShowSettings(false);
  };

  const meta = PHASE_META[phase];
  const PhaseIcon = meta.icon;
  const totalSeconds = durations[phase] * 60;
  const progress = totalSeconds > 0 ? ((totalSeconds - secondsLeft) / totalSeconds) * 100 : 0;
  const circumference = 2 * Math.PI * 130;
  const dashOffset = circumference - (progress / 100) * circumference;

  // Stats
  const todayFocusMinutes = sessions.reduce((sum, s) => sum + s.duration_minutes, 0);
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return d.toISOString().split('T')[0];
  });
  const weekData = last7Days.map((day) => {
    const daySessions = sessions.filter((s) => s.completed_at?.startsWith(day));
    return { day, minutes: daySessions.reduce((sum, s) => sum + s.duration_minutes, 0), count: daySessions.length };
  });
  const maxWeekMinutes = Math.max(...weekData.map((w) => w.minutes), 1);

  return (
    <div className="min-h-screen transition-colors p-4 md:p-8">
      {/* Header */}
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center shadow-lg shadow-rose-500/25">
              <Timer className="w-5 h-5 text-white" />
            </span>
            {t('pomo.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-1.5 ml-12">{t('pomo.sub')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowStats(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            title={t('pomo.stats')}
          >
            <BarChart3 className="w-4 h-4" />
            <span className="hidden sm:inline">{t('pomo.stats')}</span>
          </button>
          <button
            onClick={() => setShowSettings(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            title={t('pomo.settings')}
          >
            <Timer className="w-4 h-4" />
            <span className="hidden sm:inline">{t('pomo.settings')}</span>
          </button>
        </div>
      </div>

      {/* Phase tabs */}
      <div className="flex justify-center gap-2 mb-8">
        {(['focus', 'short_break', 'long_break'] as Phase[]).map((p) => {
          const pMeta = PHASE_META[p];
          const PIcon = pMeta.icon;
          return (
            <button
              key={p}
              onClick={() => switchPhase(p)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${
                phase === p
                  ? `bg-gradient-to-r ${pMeta.bg} text-white shadow-lg`
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <PIcon className="w-4 h-4" />
              {t(`pomo.${p}`)}
            </button>
          );
        })}
      </div>

      {/* Timer circle */}
      <div className="flex flex-col items-center mb-8">
        <div className="relative w-[300px] h-[300px] flex items-center justify-center">
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 300 300">
            <circle cx="150" cy="150" r="130" fill="none" stroke="currentColor" strokeWidth="10" className="text-slate-200 dark:text-slate-800" />
            <circle
              cx="150" cy="150" r="130" fill="none" strokeWidth="10" strokeLinecap="round"
              className={`bg-gradient-to-r ${meta.bg}`}
              stroke="url(#pomoGradient)"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 1s linear' }}
            />
            <defs>
              <linearGradient id="pomoGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={phase === 'focus' ? '#f43f5e' : phase === 'short_break' ? '#10b981' : '#3b82f6'} />
                <stop offset="100%" stopColor={phase === 'focus' ? '#dc2626' : phase === 'short_break' ? '#14b8a6' : '#6366f1'} />
              </linearGradient>
            </defs>
          </svg>
          <div className="flex flex-col items-center z-10">
            <div className={`mb-2 flex items-center gap-2 ${meta.color}`}>
              <PhaseIcon className="w-5 h-5" />
              <span className="text-sm font-semibold uppercase tracking-wide">{t(`pomo.${phase}`)}</span>
            </div>
            <div className="text-6xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {formatTime(secondsLeft)}
            </div>
            <div className="mt-2 text-sm text-slate-400">
              {completedFocus} {completedFocus === 1 ? t('pomo.sessionSingular') : t('pomo.sessionPlural')} {t('pomo.todayLabel')}
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3 mt-6">
          <button
            onClick={handleReset}
            className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition"
            title={t('pomo.reset')}
          >
            <RotateCcw className="w-5 h-5" />
          </button>
          {!running ? (
            <button
              onClick={handleStart}
              className={`w-16 h-16 rounded-full bg-gradient-to-br ${meta.bg} text-white shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-transform`}
              title={t('pomo.start')}
            >
              <Play className="w-7 h-7 ml-1" />
            </button>
          ) : (
            <button
              onClick={handlePause}
              className="w-16 h-16 rounded-full bg-gradient-to-br from-slate-600 to-slate-800 text-white shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
              title={t('pomo.pause')}
            >
              <Pause className="w-7 h-7" />
            </button>
          )}
          <button
            onClick={handleSkip}
            className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition"
            title={t('pomo.skip')}
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Task selector */}
      {phase === 'focus' && tasks.length > 0 && (
        <div className="max-w-md mx-auto mb-6">
          <label className="block text-sm font-semibold text-slate-600 dark:text-slate-400 mb-2 text-center">
            {t('pomo.linkTask')}
          </label>
          <div className="flex flex-wrap gap-2 justify-center">
            <button
              onClick={() => setSelectedTaskId(null)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                !selectedTaskId ? 'bg-slate-700 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t('pomo.noTask')}
            </button>
            {tasks.slice(0, 5).map((task) => (
              <button
                key={task.id}
                onClick={() => setSelectedTaskId(task.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition max-w-[200px] truncate ${
                  selectedTaskId === task.id ? 'bg-rose-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
                title={task.title}
              >
                {task.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Today's focus summary */}
      <div className="max-w-md mx-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            {t('pomo.todaySummary')}
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="text-center">
            <div className="text-3xl font-extrabold text-rose-600 dark:text-rose-400">{completedFocus}</div>
            <div className="text-xs text-slate-400 mt-1">{t('pomo.sessionPlural')}</div>
          </div>
          <div className="text-center">
            <div className="text-3xl font-extrabold text-rose-600 dark:text-rose-400">{todayFocusMinutes}</div>
            <div className="text-xs text-slate-400 mt-1">{t('pomo.minutes')}</div>
          </div>
        </div>
      </div>

      {/* Error toast */}
      {error && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-red-500 text-white text-sm font-semibold px-5 py-3 rounded-2xl shadow-lg shadow-red-500/30 animate-[grow_0.3s_ease]">
          {error}
        </div>
      )}

      {/* Settings modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm px-4" onClick={() => setShowSettings(false)}>
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-slate-900 dark:text-white">{t('pomo.settings')}</h2>
              <button onClick={() => setShowSettings(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-4">
              {(['focus', 'short_break', 'long_break'] as Phase[]).map((p) => (
                <div key={p}>
                  <label className="block text-sm font-semibold text-slate-600 dark:text-slate-400 mb-1.5">{t(`pomo.${p}`)}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number" min={1} max={120} value={durations[p]}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(120, parseInt(e.target.value) || 1));
                        setDurations((prev) => ({ ...prev, [p]: val }));
                      }}
                      className="w-20 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    />
                    <span className="text-sm text-slate-400">{t('pomo.minutes')}</span>
                  </div>
                </div>
              ))}
            </div>
            <button
              onClick={saveSettings}
              className="w-full mt-5 py-3 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 text-white font-bold hover:opacity-90 active:scale-[0.98] transition"
            >
              {t('common.save')}
            </button>
          </div>
        </div>
      )}

      {/* Stats modal */}
      {showStats && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm px-4" onClick={() => setShowStats(false)}>
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-rose-500" /> {t('pomo.stats')}
              </h2>
              <button onClick={() => setShowStats(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-4">
              {/* Week bar chart */}
              <div>
                <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-3">{t('pomo.weekChart')}</h3>
                <div className="flex items-end justify-between gap-2 h-32">
                  {weekData.map((w) => (
                    <div key={w.day} className="flex flex-col items-center gap-1 flex-1">
                      <div className="w-full flex-1 flex items-end">
                        <div
                          className="w-full rounded-t-lg bg-gradient-to-t from-rose-500 to-red-400 min-h-[2px] transition-all"
                          style={{ height: `${(w.minutes / maxWeekMinutes) * 100}%` }}
                          title={`${w.minutes} ${t('pomo.minutes')}`}
                        />
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {new Date(w.day + 'T00:00:00').toLocaleDateString(locale, { weekday: 'short' })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              {/* Summary */}
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-center">
                  <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400">
                    {weekData.reduce((sum, w) => sum + w.minutes, 0)}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">{t('pomo.totalWeekMinutes')}</div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-center">
                  <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400">
                    {weekData.reduce((sum, w) => sum + w.count, 0)}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">{t('pomo.totalWeekSessions')}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
