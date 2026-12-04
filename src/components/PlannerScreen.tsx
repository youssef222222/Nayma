import { useState, useEffect, useCallback } from 'react';
import { supabase, type Task, type TaskCategory, type Profile, type UserTemplate } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { TEMPLATES } from '@/lib/templates';
import { getStreakInfo, useFreeze, type StreakInfo } from '@/lib/streak';
import { playCompleteSound } from '@/lib/sound';
import TaskModal, { type TaskFormData } from '@/components/TaskModal';
import SubtaskDrawer from '@/components/SubtaskDrawer';
import {
  Check, PlayCircle, SkipForward, Clock, Calendar, CalendarDays, Zap, Bookmark,
  Sparkles, Plus, Pencil, AlertTriangle, Copy, ListChecks, ChevronLeft, ChevronRight, GripVertical, ListTodo,
  Flame, Snowflake, Save, BookMarked, Trash2, AlertCircle, X,
} from 'lucide-react';

const CATEGORIES: { key: TaskCategory; labelKey: string; color: string; bg: string }[] = [
  { key: 'work', labelKey: 'cat.work', color: '#2f6fed', bg: '#dbeafe' },
  { key: 'study', labelKey: 'cat.study', color: '#7c3aed', bg: '#ede9fe' },
  { key: 'sport', labelKey: 'cat.sport', color: '#059669', bg: '#d1fae5' },
  { key: 'personal', labelKey: 'cat.personal', color: '#d97706', bg: '#fef3c7' },
  { key: 'break', labelKey: 'cat.break', color: '#6b7280', bg: '#f3f4f6' },
  { key: 'other', labelKey: 'cat.other', color: '#db2777', bg: '#fce7f3' },
];

const catColor = (c: TaskCategory) => CATEGORIES.find((x) => x.key === c)?.color ?? '#6b7280';
const catBg = (c: TaskCategory) => CATEGORIES.find((x) => x.key === c)?.bg ?? '#f3f4f6';
const catLabelKey = (c: TaskCategory) => CATEGORIES.find((x) => x.key === c)?.labelKey ?? 'cat.other';

const DAY_START = 6;
const DAY_END = 24;
const DAY_RANGE = DAY_END - DAY_START;

function timeToDec(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h + m / 60;
}

function minutesToHM(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h${m}`;
}

function decimalToTime(dec: number): string {
  const totalMinutes = Math.round(dec * 60);
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getEffectiveColor(task: Task): string {
  return task.custom_color ?? catColor(task.category);
}

function getEffectiveBg(task: Task): string {
  if (task.custom_color) return task.custom_color + '22';
  return catBg(task.category);
}

interface DisplaySlot {
  task: Task;
  startHour: number;
  endHour: number;
}

interface PendingConflict {
  data: TaskFormData;
  conflicts: Task[];
}

interface PlannerScreenProps {
  dark: boolean;
  setDark: (v: boolean) => void;
  initialDate?: string;
}

export default function PlannerScreen({ dark: _dark, initialDate }: PlannerScreenProps) {
  const { user } = useAuth();
  const { t, locale, lang } = useI18n();
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [showTemplate, setShowTemplate] = useState(false);
  const [showRoutine, setShowRoutine] = useState(false);
  const [pendingConflict, setPendingConflict] = useState<PendingConflict | null>(null);
  const [selectedDate, setSelectedDate] = useState(() => initialDate ?? new Date().toISOString().split('T')[0]);
  const [dateStripStart, setDateStripStart] = useState(() => {
    const base = initialDate ? new Date(initialDate + 'T00:00:00') : new Date();
    return new Date(base.getFullYear(), base.getMonth(), base.getDate());
  });
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [dragOverTimeline, setDragOverTimeline] = useState<number | null>(null);
  const [streak, setStreak] = useState<StreakInfo | null>(null);
  const [showFreeze, setShowFreeze] = useState(false);
  const [freezeMsg, setFreezeMsg] = useState<string | null>(null);
  const [userTemplates, setUserTemplates] = useState<UserTemplate[]>([]);
  const [showMyTemplates, setShowMyTemplates] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [pendingApply, setPendingApply] = useState<UserTemplate | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [subtaskCounts, setSubtaskCounts] = useState<Record<string, { total: number; done: number }>>({});
  const [subtaskDrawerTask, setSubtaskDrawerTask] = useState<Task | null>(null);

  const fetchTasks = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from('tasks').select('*').order('created_at', { ascending: true });
    if (error) console.error(error);
    else setAllTasks(data || []);
    setLoading(false);
  }, [user]);

  const fetchProfile = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (data) setProfile(data);
  }, [user]);

  const fetchStreak = useCallback(async () => {
    if (!user) return;
    const info = await getStreakInfo(user.id);
    setStreak(info);
  }, [user]);

  const fetchUserTemplates = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('user_templates')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) console.error(error);
    else setUserTemplates(data || []);
  }, [user]);

  useEffect(() => {
    fetchTasks();
    fetchProfile();
    fetchStreak();
    fetchUserTemplates();
  }, [fetchTasks, fetchProfile, fetchStreak, fetchUserTemplates]);

  useEffect(() => {
    if (displayTasks.length === 0) return;
    const taskIds = displayTasks.map((s) => s.task.id);
    supabase.from('subtasks').select('task_id, is_completed').in('task_id', taskIds).then(({ data }) => {
      if (!data) return;
      const counts: Record<string, { total: number; done: number }> = {};
      for (const row of data) {
        if (!counts[row.task_id]) counts[row.task_id] = { total: 0, done: 0 };
        counts[row.task_id].total++;
        if (row.is_completed) counts[row.task_id].done++;
      }
      setSubtaskCounts(counts);
    });
  }, [allTasks, selectedDate]);

  // Auto-complete in_progress tasks when end_time has passed
  useEffect(() => {
    const checkAutoComplete = async () => {
      const now = new Date();
      const nowStr = now.toISOString().split('T')[0];
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const toComplete = allTasks.filter((t) => {
        if (t.status !== 'in_progress') return false;
        if (!t.end_time || !t.scheduled_date) return false;
        if (t.scheduled_date !== nowStr) return false;
        const [eh, em] = t.end_time.split(':').map(Number);
        return eh * 60 + em <= nowMins;
      });
      if (toComplete.length > 0) {
        const ids = toComplete.map((t) => t.id);
        const { error } = await supabase.from('tasks').update({ status: 'done' }).in('id', ids);
        if (error) {
          console.error('Auto-complete failed:', error.message);
          return;
        }
        setAllTasks((prev) => prev.map((t) => ids.includes(t.id) ? { ...t, status: 'done' as const } : t));
        playCompleteSound();
        fetchStreak();
      }
    };
    checkAutoComplete();
    const interval = setInterval(checkAutoComplete, 30000);
    return () => clearInterval(interval);
  }, [allTasks, fetchStreak]);

  // Determine today's display tasks:
  // - Fixed tasks: show on weekdays (Mon-Fri, getDay 1-5), excluded on weekend (Sat=6, Sun=0)
  // - Flexible tasks: show only if scheduled_date is today (or null as fallback for today)
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  const selectedDateObj = new Date(selectedDate + 'T00:00:00');
  const dayOfWeek = selectedDateObj.getDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const isToday = selectedDate === todayStr;
  const isPast = selectedDate < todayStr;
  const isFuture = selectedDate > todayStr;

  const displayTasks: DisplaySlot[] = allTasks
    .filter((t) => t.scheduled_date === selectedDate && t.scheduled_time)
    .map((t) => {
      const startHour = timeToDec(t.scheduled_time!);
      const endHour = t.end_time ? (() => { const e = timeToDec(t.end_time!); return e < startHour ? e + 24 : e; })() : startHour + 1;
      return { task: t, startHour, endHour };
    })
    .sort((a, b) => a.startHour - b.startHour);

  const totalCount = displayTasks.length;
  const doneCount = displayTasks.filter((s) => s.task.status === 'done').length;

  const getTaskHours = (startTime: string, endTime: string | null): { start: number; end: number } => {
    const start = timeToDec(startTime);
    if (!endTime) return { start, end: start + 1 };
    const rawEnd = timeToDec(endTime);
    return { start, end: rawEnd < start ? rawEnd + 24 : rawEnd };
  };

  const persistTask = async (data: TaskFormData, conflictIds: string[] = []) => {
    if (!user) return;
    if (conflictIds.length > 0) {
      const { error: skipError } = await supabase.from('tasks').update({ status: 'skipped' }).in('id', conflictIds);
      if (skipError) {
        setDbError(skipError.message);
        setTimeout(() => setDbError(null), 3500);
        return;
      }
    }
    if (editingTask) {
      const { error } = await supabase.from('tasks').update({
        title: data.title,
        category: data.category,
        is_fixed: data.is_fixed,
        scheduled_time: data.scheduled_time,
        end_time: data.end_time,
        custom_color: data.custom_color,
        scheduled_date: data.scheduled_date ?? selectedDate,
      }).eq('id', editingTask.id);
      if (error) {
        setDbError(error.message);
        setTimeout(() => setDbError(null), 3500);
        return;
      }
      setEditingTask(null);
    } else {
      const { error } = await supabase.from('tasks').insert({
        user_id: user.id,
        title: data.title,
        category: data.category,
        is_fixed: data.is_fixed,
        scheduled_time: data.scheduled_time,
        end_time: data.end_time,
        custom_color: data.custom_color,
        scheduled_date: data.scheduled_date ?? selectedDate,
        sort_order: 0,
      });
      if (error) {
        setDbError(error.message);
        setTimeout(() => setDbError(null), 3500);
        return;
      }
      setShowAdd(false);
    }
    setPendingConflict(null);
    fetchTasks();
  };

  const saveTask = async (data: TaskFormData) => {
    const { start, end } = getTaskHours(data.scheduled_time, data.end_time);
    const conflicts = displayTasks
      .filter((slot) => slot.task.id !== editingTask?.id && slot.task.status !== 'skipped')
      .filter((slot) => start < slot.endHour && end > slot.startHour)
      .map((slot) => slot.task);

    if (conflicts.length > 0) {
      setPendingConflict({ data, conflicts });
      return;
    }
    await persistTask(data);
  };

  const deleteTask = async (id: string) => {
    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (error) {
      setDbError(error.message);
      setTimeout(() => setDbError(null), 3500);
      return;
    }
    setEditingTask(null);
    fetchTasks();
  };

  const updateStatus = async (id: string, status: 'done' | 'skipped' | 'pending' | 'in_progress') => {
    const prevTask = allTasks.find((t) => t.id === id);
    if (!prevTask) return;
    const prevStatus = prevTask.status;
    setAllTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
    const { error } = await supabase.from('tasks').update({ status }).eq('id', id);
    if (error) {
      setAllTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status: prevStatus } : t)));
      setDbError(error.message);
      setTimeout(() => setDbError(null), 3500);
      return;
    }
    if (status === 'done') {
      playCompleteSound();
      fetchStreak();
    }
  };

  const swapTaskTimes = async (idA: string, idB: string) => {
    const taskA = allTasks.find((t) => t.id === idA);
    const taskB = allTasks.find((t) => t.id === idB);
    if (!taskA || !taskB || idA === idB) return;
    setAllTasks((prev) => prev.map((t) => {
      if (t.id === idA) return { ...t, scheduled_time: taskB.scheduled_time, end_time: taskB.end_time };
      if (t.id === idB) return { ...t, scheduled_time: taskA.scheduled_time, end_time: taskA.end_time };
      return t;
    }));
    await Promise.all([
      supabase.from('tasks').update({ scheduled_time: taskB.scheduled_time, end_time: taskB.end_time }).eq('id', idA),
      supabase.from('tasks').update({ scheduled_time: taskA.scheduled_time, end_time: taskA.end_time }).eq('id', idB),
    ]);
  };

  const moveTaskToTime = async (taskId: string, newStartHour: number) => {
    const task = allTasks.find((t) => t.id === taskId);
    if (!task || !task.scheduled_time || !task.end_time) return;
    const durStart = timeToDec(task.scheduled_time);
    const durEnd = timeToDec(task.end_time);
    const duration = (durEnd < durStart ? durEnd + 24 : durEnd) - durStart;
    const newEndHour = newStartHour + duration;
    const newStartStr = decimalToTime(newStartHour);
    const newEndStr = decimalToTime(newEndHour);
    setAllTasks((prev) => prev.map((t) => t.id === taskId ? { ...t, scheduled_time: newStartStr, end_time: newEndStr } : t));
    await supabase.from('tasks').update({ scheduled_time: newStartStr, end_time: newEndStr }).eq('id', taskId);
  };

  const applyTemplate = async (templateKey: string) => {
    if (!user) return;
    const tmpl = TEMPLATES[templateKey];
    if (!tmpl) return;
    const rows = tmpl.tasks.map((tt) => ({
      user_id: user.id,
      title: t(tt.titleKey),
      category: tt.category,
      is_fixed: tt.is_fixed,
      scheduled_time: tt.scheduled_time,
      end_time: tt.end_time,
      scheduled_date: selectedDate,
      sort_order: 0,
    }));
    const { error } = await supabase.from('tasks').insert(rows);
    if (error) console.error(error);
    else {
      setShowTemplate(false);
      fetchTasks();
    }
  };

  const saveCurrentDayAsTemplate = async () => {
    if (!user || !templateName.trim()) return;
    setSavingTemplate(true);
    const dayTasks = displayTasks.map((slot) => ({
      title: slot.task.title,
      category: slot.task.category,
      is_fixed: slot.task.is_fixed,
      scheduled_time: slot.task.scheduled_time,
      end_time: slot.task.end_time,
      custom_color: slot.task.custom_color,
      sort_order: slot.task.sort_order,
    }));
    const { error } = await supabase.from('user_templates').insert({
      user_id: user.id,
      name: templateName.trim(),
      tasks: dayTasks,
    });
    setSavingTemplate(false);
    if (error) {
      console.error(error);
      return;
    }
    setShowSaveTemplate(false);
    setTemplateName('');
    fetchUserTemplates();
    setToastMsg(t('mytmpl.savedToast'));
    setTimeout(() => setToastMsg(null), 2500);
  };

  const applyUserTemplate = async (tmpl: UserTemplate) => {
    if (!user) return;
    const rows = tmpl.tasks.map((tt) => ({
      user_id: user.id,
      title: tt.title,
      category: tt.category,
      is_fixed: tt.is_fixed,
      scheduled_time: tt.scheduled_time,
      end_time: tt.end_time,
      custom_color: tt.custom_color,
      scheduled_date: selectedDate,
      status: 'pending' as const,
      sort_order: tt.sort_order ?? 0,
    }));
    const { error } = await supabase.from('tasks').insert(rows);
    if (error) console.error(error);
    else {
      setPendingApply(null);
      setShowMyTemplates(false);
      fetchTasks();
    }
  };

  const deleteUserTemplate = async (id: string) => {
    const { error } = await supabase.from('user_templates').delete().eq('id', id);
    if (error) console.error(error);
    else fetchUserTemplates();
  };

  const nowHour = today.getHours() + today.getMinutes() / 60;
  const nowPercent = Math.min(100, Math.max(0, ((nowHour - DAY_START) / DAY_RANGE) * 100));
  const hasTemplate = profile ? TEMPLATES[profile.user_type] : null;

  const hasAnyTasks = displayTasks.length > 0;
  const routineDays = Array.from(new Set(
    allTasks
      .filter((task) => task.scheduled_date && task.scheduled_date !== selectedDate)
      .map((task) => task.scheduled_date as string),
  )).sort((a, b) => b.localeCompare(a));

  return (
    <div className="min-h-screen transition-colors p-4 md:p-8">
      {/* Page header */}
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <button
              onClick={() => setSelectedDate(todayStr)}
              className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-500/25 hover:scale-105 active:scale-95 transition-transform"
              title={t('nav.planner')}
            >
              <Calendar className="w-5 h-5 text-white" />
            </button>
            {t('nav.planner')}
          </h1>
          <p className="text-sm text-slate-500 mt-1.5 ml-12">
            {isWeekend ? t('planner.weekend') : `${doneCount}/${totalCount} ${t('planner.done')}`}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {hasAnyTasks && (
            <button
              onClick={() => setShowSaveTemplate(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 text-blue-600 dark:text-blue-400 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/40 transition"
              title={t('mytmpl.saveDay')}
            >
              <Save className="w-4 h-4" />
              <span className="hidden sm:inline">{t('mytmpl.saveDay')}</span>
            </button>
          )}
          <button
            onClick={() => setShowMyTemplates(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            title={t('mytmpl.title')}
          >
            <BookMarked className="w-4 h-4" />
            <span className="hidden sm:inline">{t('mytmpl.title')}</span>
          </button>
          {streak && streak.current > 0 && (
            <div className="flex items-center gap-2 bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/30 dark:to-amber-950/30 rounded-2xl px-4 py-2.5 border border-orange-200 dark:border-orange-900/50 shadow-sm">
              <Flame className="w-6 h-6 text-orange-500 animate-pulse" style={{ animationDuration: '2s' }} />
              <div className="text-left">
                <div className="text-xl font-extrabold text-orange-600 dark:text-orange-400 leading-none">{streak.current}</div>
                <div className="text-[10px] text-orange-500/70 font-medium">{streak.current === 1 ? t('streak.day') : t('streak.days')}</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Date selector strip */}
      <div className="sticky top-0 md:top-0 z-10 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-2xl mb-6">
        <div className="max-w-4xl mx-auto px-4 py-2 flex items-center gap-2">
          <button
            onClick={() => {
              const newStart = new Date(dateStripStart.getFullYear(), dateStripStart.getMonth(), dateStripStart.getDate() - 7);
              setDateStripStart(newStart);
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex-shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex-1 flex gap-1.5 overflow-x-auto scrollbar-hide">
            {Array.from({ length: 14 }, (_, i) => {
              const d = new Date(dateStripStart);
              d.setDate(dateStripStart.getDate() + i);
              const ds = d.toISOString().split('T')[0];
              const isSel = ds === selectedDate;
              const isTodayBtn = ds === todayStr;
              const dayName = d.toLocaleDateString(locale, { weekday: 'short' });
              const dayNum = d.getDate();
              return (
                <button
                  key={ds}
                  onClick={() => setSelectedDate(ds)}
                  className={`flex-shrink-0 flex flex-col items-center justify-center w-12 py-1.5 rounded-xl transition-all ${
                    isSel
                      ? 'bg-blue-500 text-white shadow-md shadow-blue-500/30'
                      : isTodayBtn
                      ? 'bg-blue-50 dark:bg-blue-950/30 text-blue-600'
                      : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className={`text-[10px] font-medium capitalize ${isSel ? 'text-blue-100' : ''}`}>{dayName}</span>
                  <span className={`text-sm font-bold ${isSel ? '' : isTodayBtn ? 'text-blue-600' : 'text-slate-700 dark:text-slate-300'}`}>{dayNum}</span>
                </button>
              );
            })}
          </div>
          <button
            onClick={() => setDateStripStart((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7))}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex-shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <label
            className="flex-shrink-0 p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/30 dark:hover:text-blue-400 transition cursor-pointer relative"
            title={t('common.today')}
          >
            <CalendarDays className="w-5 h-5" />
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => {
                const v = event.target.value;
                if (v) {
                  setSelectedDate(v);
                  const d = new Date(v + 'T00:00:00');
                  d.setDate(d.getDate() - 6);
                  setDateStripStart(d);
                }
              }}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
          </label>
        </div>
      </div>

      <main className="pb-12">
        {/* Past day notice */}
        {isPast && (
          <div className="mb-6 bg-slate-100 dark:bg-slate-800/50 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-500">
              <Pencil className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-semibold text-blue-700 dark:text-blue-300">{t('planner.pastTitle')}</h3>
              <p className="text-sm text-blue-600/80 dark:text-blue-400 mt-1">{t('planner.pastBody')}</p>
            </div>
          </div>
        )}

        {/* Progress bar + freeze */}
        {totalCount > 0 && (
          <div className="mb-6 flex items-center gap-3">
            <div className="flex-1">
              <div className="flex justify-between text-sm text-slate-500 mb-1.5">
                <span>{t('planner.progressToday')}</span>
                <span>{Math.round((doneCount / totalCount) * 100)}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all duration-500"
                  style={{ width: `${(doneCount / totalCount) * 100}%` }} />
              </div>
            </div>
            {streak && !streak.todayDone && streak.freezesAvailable > 0 && (
              <button
                onClick={() => setShowFreeze(true)}
                className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-900/50 text-cyan-600 dark:text-cyan-400 text-xs font-semibold hover:bg-cyan-100 dark:hover:bg-cyan-900/40 transition"
                title={t('streak.freezeTitle')}
              >
                <Snowflake className="w-4 h-4" />
                {streak.freezesAvailable}
              </button>
            )}
          </div>
        )}

        {/* Template suggestion */}
        {!loading && !hasAnyTasks && hasTemplate && isToday && (
          <button onClick={() => setShowTemplate(true)}
            className="w-full mb-4 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 rounded-2xl p-4 border border-blue-200 dark:border-blue-900 flex items-center gap-3 hover:scale-[1.01] active:scale-[0.99] transition-transform">
            <div className="w-10 h-10 rounded-xl bg-blue-500 flex items-center justify-center text-white flex-shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="text-left">
              <p className="font-semibold text-slate-900 dark:text-white text-sm">
                {t('planner.templateReady', { emoji: hasTemplate.emoji, label: t(hasTemplate.labelKey) })}
              </p>
              <p className="text-xs text-slate-500">{t('planner.templateReadySub')}</p>
            </div>
          </button>
        )}

        {/* Weekend notice */}
        {isWeekend && (
          <div className="mb-4 bg-amber-50 dark:bg-amber-950/20 rounded-2xl p-4 border border-amber-200 dark:border-amber-900 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400 flex items-center justify-center text-white flex-shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <p className="font-semibold text-amber-700 dark:text-amber-400 text-sm">{t('planner.weekendNoticeTitle')}</p>
              <p className="text-xs text-amber-600 dark:text-amber-500">{t('planner.weekendNoticeBody')}</p>
            </div>
          </div>
        )}

        {/* Timeline */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 mb-6">
          <h2 className="text-sm font-semibold text-slate-500 mb-4 flex items-center gap-1.5">
            <Clock className="w-4 h-4" /> {t('planner.timeline')}
          </h2>
          <div className="relative h-16 rounded-xl bg-slate-100 dark:bg-slate-800 mb-6 overflow-hidden">
            {Array.from({ length: DAY_RANGE + 1 }, (_, i) => i + DAY_START).map((h) => (
              <div key={h} className="absolute top-0 bottom-0 w-px bg-slate-200 dark:bg-slate-700" style={{ left: `${((h - DAY_START) / DAY_RANGE) * 100}%` }} />
            ))}
            {displayTasks.map((slot, i) => {
              const left = ((slot.startHour - DAY_START) / DAY_RANGE) * 100;
              const width = ((slot.endHour - slot.startHour) / DAY_RANGE) * 100;
              const isDone = slot.task.status === 'done';
              const isSkipped = slot.task.status === 'skipped';
              const isInProgress = slot.task.status === 'in_progress';
              const color = getEffectiveColor(slot.task);
              const isDragging = draggedId === slot.task.id;
              return (
                <div key={slot.task.id}
                  draggable={slot.task.status !== 'done' && slot.task.status !== 'skipped'}
                  onDragStart={(e) => { setDraggedId(slot.task.id); e.dataTransfer.effectAllowed = 'move'; }}
                  onDragEnd={() => { setDraggedId(null); setDragOverTimeline(null); }}
                  className={`absolute top-1.5 bottom-1.5 rounded-lg flex items-center px-2 overflow-hidden transition-all cursor-pointer hover:top-0.5 hover:bottom-0.5 ${isDone ? 'opacity-50' : isSkipped ? 'opacity-30' : isInProgress ? 'ring-2 ring-blue-400/60 inprogress-breathe' : ''} ${isDragging ? 'opacity-40 ring-2 ring-blue-500 scale-[0.97]' : ''}`}
                  style={{ left: `${left}%`, width: `${width}%`, backgroundColor: getEffectiveBg(slot.task), borderLeft: `3px solid ${color}`, animation: isInProgress ? undefined : `grow 0.5s ${i * 0.06}s cubic-bezier(0.2,0.8,0.2,1) both` }}
                  onClick={() => setEditingTask(slot.task)}
                  title={slot.task.title}
                >
                  <span className="text-[10px] font-semibold truncate flex items-center gap-1" style={{ color }}>
                    {isInProgress && <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0 inprogress-dot" />}
                    {slot.task.title}
                  </span>
                </div>
              );
            })}
            {/* Drop zone overlay for timeline */}
            {draggedId && (
              <div
                className="absolute inset-0 z-20"
                onDragOver={(e) => {
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pct = (e.clientX - rect.left) / rect.width;
                  const hour = DAY_START + pct * DAY_RANGE;
                  setDragOverTimeline(Math.round(hour * 2) / 2);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedId && dragOverTimeline !== null) {
                    moveTaskToTime(draggedId, dragOverTimeline);
                  }
                  setDraggedId(null);
                  setDragOverTimeline(null);
                }}
              >
                {dragOverTimeline !== null && dragOverTimeline >= DAY_START && dragOverTimeline <= DAY_END && (
                  <div className="absolute top-0 bottom-0 w-1 bg-blue-500 rounded-full pointer-events-none" style={{ left: `${((dragOverTimeline - DAY_START) / DAY_RANGE) * 100}%` }}>
                    <div className="absolute -top-1 -left-1 w-3 h-3 rounded-full bg-blue-500" />
                    <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-[10px] font-bold text-blue-500 whitespace-nowrap bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded-md shadow">
                      {decimalToTime(dragOverTimeline)}
                    </div>
                  </div>
                )}
              </div>
            )}
            {isToday && nowHour >= DAY_START && nowHour <= DAY_END && (
              <div className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-10" style={{ left: `${nowPercent}%` }}>
                <div className="absolute -top-1 -left-1 w-2 h-2 rounded-full bg-red-500" />
              </div>
            )}
          </div>
          <div className="relative h-5 text-[10px] text-slate-400 mb-4">
            {[6, 9, 12, 15, 18, 21].map((h) => (
              <span key={h} className="absolute font-medium" style={{ left: `${((h - DAY_START) / DAY_RANGE) * 100}%`, transform: 'translateX(-50%)' }}>
                {String(h).padStart(2, '0')}h
              </span>
            ))}
            <span className="absolute right-0 font-medium">24h</span>
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            {CATEGORIES.map((c) => (
              <span key={c.key} className="flex items-center gap-1.5 text-slate-500">
                <i className="w-3 h-3 rounded" style={{ backgroundColor: c.color }} />
                {t(c.labelKey)}
              </span>
            ))}
          </div>
        </div>

        {/* Tasks list */}
        <div className="space-y-3">
          {loading && (
            <div className="text-center py-12 text-slate-400">
              <div className="animate-pulse">{t('common.loading')}</div>
            </div>
          )}
          {!loading && displayTasks.length === 0 && (
            <div className="text-center py-16">
              <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 mx-auto mb-4 flex items-center justify-center">
                <Plus className="w-8 h-8 text-slate-300" />
              </div>
              <h3 className="font-semibold text-slate-700 dark:text-slate-300 mb-1">{isWeekend ? t('planner.emptyWeekend') : t('planner.emptyDay')}</h3>
              <p className="text-sm text-slate-400 mb-4">{t('planner.emptyBody')}</p>
              {routineDays.length > 0 && (
                <button
                  onClick={() => setShowRoutine(true)}
                  className="mx-auto rounded-xl bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-600 hover:bg-blue-100 dark:bg-blue-950/30 dark:text-blue-400 dark:hover:bg-blue-900/40 transition flex items-center gap-2"
                >
                  <Copy className="w-4 h-4" /> {t('planner.copyRoutine')}
                </button>
              )}
            </div>
          )}
          {!loading && displayTasks.map((slot) => {
            const color = getEffectiveColor(slot.task);
            const bg = getEffectiveBg(slot.task);
            const duration = Math.round((slot.endHour - slot.startHour) * 60);
            const isDraggable = slot.task.status !== 'done' && slot.task.status !== 'skipped';
            const isInProgress = slot.task.status === 'in_progress';
            const isDragged = draggedId === slot.task.id;
            const isDragOver = dragOverId === slot.task.id && draggedId !== null && draggedId !== slot.task.id;
            return (
              <div key={slot.task.id}
                draggable={isDraggable}
                onDragStart={(e) => { setDraggedId(slot.task.id); e.dataTransfer.effectAllowed = 'move'; }}
                onDragEnd={() => { setDraggedId(null); setDragOverId(null); }}
                onDragOver={(e) => { if (draggedId && draggedId !== slot.task.id) { e.preventDefault(); setDragOverId(slot.task.id); } }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedId && draggedId !== slot.task.id) {
                    swapTaskTimes(draggedId, slot.task.id);
                  }
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3 transition-all relative overflow-hidden ${
                  slot.task.status === 'done' ? 'opacity-60' : slot.task.status === 'skipped' ? 'opacity-40' : isInProgress ? 'ring-2 ring-blue-400/50 bg-blue-50/40 dark:bg-blue-950/20 inprogress-pulse inprogress-shimmer' : ''
                } ${isDragged ? 'opacity-40 scale-[0.98] ring-2 ring-blue-500' : ''} ${isDragOver ? 'ring-2 ring-blue-400 bg-blue-50 dark:bg-blue-950/30 scale-[1.02]' : ''} ${isDraggable ? 'cursor-grab active:cursor-grabbing' : ''}`}
              >
                {isDraggable && (
                  <GripVertical className="w-4 h-4 text-slate-300 flex-shrink-0" />
                )}
                <div className="flex-shrink-0 text-center w-14">
                  <div className="text-sm font-bold text-slate-700 dark:text-slate-200">{decimalToTime(slot.startHour)}</div>
                  <div className="text-[10px] text-slate-400">{slot.task.end_time ? minutesToHM(duration) : '?'}</div>
                </div>
                <div className="w-1 h-12 rounded-full flex-shrink-0 relative" style={{ backgroundColor: color }}>
                  {isInProgress && <span className="absolute inset-0 rounded-full bg-blue-500 inprogress-dot" />}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className={`font-semibold text-slate-900 dark:text-white truncate flex items-center gap-2 ${slot.task.status === 'done' ? 'line-through text-slate-400' : ''}`}>
                    {slot.task.title}
                    {isInProgress && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-950/50 px-1.5 py-0.5 rounded-full flex-shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500 inprogress-dot" />
                        {t('task.startProgress')}
                      </span>
                    )}
                  </h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[10px] px-1.5 py-0.5 rounded font-medium" style={{ color, backgroundColor: bg }}>
                      {slot.task.category === 'other' && slot.task.custom_color ? t('cat.other') : t(catLabelKey(slot.task.category))}
                    </span>
                    {slot.task.is_fixed ? (
                      <span className="text-[10px] text-slate-400 flex items-center gap-0.5"><Bookmark className="w-3 h-3" /> {t('task.fixed')}</span>
                    ) : (
                      <span className="text-[10px] text-slate-400 flex items-center gap-0.5"><Zap className="w-3 h-3" /> {t('task.flexible')}</span>
                    )}
                    <span className="text-[10px] text-slate-400">{decimalToTime(slot.startHour)} → {slot.task.end_time ? decimalToTime(slot.endHour) : '?'}</span>
                    {subtaskCounts[slot.task.id] && (
                      <span className="text-[10px] text-slate-400 flex items-center gap-0.5">
                        <ListChecks className="w-3 h-3" />
                        {subtaskCounts[slot.task.id].done}/{subtaskCounts[slot.task.id].total}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button onClick={() => setSubtaskDrawerTask(slot.task)} className="p-1.5 rounded-lg text-slate-400 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/30 transition" title={t('task.subtasks')}>
                    <ListTodo className="w-4 h-4" />
                  </button>
                  <button onClick={() => setEditingTask(slot.task)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-500 transition" title={t('common.edit')}>
                    <Pencil className="w-4 h-4" />
                  </button>
                  {slot.task.status !== 'done' ? (
                    <button onClick={() => updateStatus(slot.task.id, 'done')} className="p-1.5 rounded-lg text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-950/30 transition" title={isInProgress ? t('task.finish') : t('task.markDone')}>
                      <Check className="w-4 h-4" />
                    </button>
                  ) : (
                    <button onClick={() => updateStatus(slot.task.id, 'pending')} className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition" title={t('task.reopen')}>
                      <Check className="w-4 h-4" />
                    </button>
                  )}
                  {slot.task.status === 'pending' && (
                    <button onClick={() => updateStatus(slot.task.id, 'in_progress')} className="p-1.5 rounded-lg text-slate-400 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/30 transition" title={t('task.startProgress')}>
                      <PlayCircle className="w-4 h-4" />
                    </button>
                  )}
                  {slot.task.status !== 'skipped' && slot.task.status !== 'done' && (
                    <button onClick={() => updateStatus(slot.task.id, 'skipped')} className="p-1.5 rounded-lg text-slate-400 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/30 transition" title={t('task.skip')}>
                      <SkipForward className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Freeze modal */}
      {showFreeze && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm px-4" onClick={() => { setShowFreeze(false); setFreezeMsg(null); }}>
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-cyan-200 dark:border-cyan-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3 mb-4">
              <div className="w-12 h-12 rounded-xl bg-cyan-100 dark:bg-cyan-900/30 flex items-center justify-center flex-shrink-0">
                <Snowflake className="w-6 h-6 text-cyan-600" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 dark:text-white">{t('streak.freezeTitle')}</h2>
                <p className="text-sm text-slate-500 mt-1">{t('streak.freezeBody')}</p>
              </div>
            </div>
            {freezeMsg && (
              <div className="mb-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400 font-medium">
                {freezeMsg}
              </div>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => { setShowFreeze(false); setFreezeMsg(null); }}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-3 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={async () => {
                  if (!user) return;
                  const result = await useFreeze(user.id);
                  if (result.success) {
                    setFreezeMsg(t('streak.freezeSuccess'));
                    fetchStreak();
                  } else if (result.error === 'no_freezes') {
                    setFreezeMsg(t('streak.noFreezes'));
                  } else if (result.error === 'already_done') {
                    setFreezeMsg(t('streak.alreadyDone'));
                  } else if (result.error === 'already_frozen') {
                    setFreezeMsg(t('streak.alreadyFrozen'));
                  }
                }}
                className="flex-1 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 text-sm font-bold text-white hover:opacity-90 active:scale-[0.98] transition flex items-center justify-center gap-2"
              >
                <Snowflake className="w-4 h-4" />
                {t('streak.useFreeze')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FAB */}
      <button onClick={() => setShowAdd(true)}
        className="fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-xl shadow-blue-500/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform z-30">
        <Plus className="w-6 h-6" />
      </button>

      {/* Add / Edit modal */}
      {(showAdd || editingTask) && (
        <TaskModal
          onClose={() => { setShowAdd(false); setEditingTask(null); setPendingConflict(null); }}
          onSave={saveTask}
          onDelete={async (id) => { setEditingTask(null); setShowAdd(false); setDeleteConfirmId(id); }}
          editingTask={editingTask}
          initialDate={selectedDate}
        />
      )}

      {/* Overlap warning */}
      {pendingConflict && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm px-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-amber-200 dark:border-amber-900">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 dark:text-white">{t('planner.conflictTitle')}</h2>
                <p className="text-sm text-slate-500 mt-1">
                  {t('planner.conflictBody', { count: pendingConflict.conflicts.length })}:
                </p>
              </div>
            </div>
            <div className="space-y-2 mb-5">
              {pendingConflict.conflicts.map((task) => (
                <div key={task.id} className="rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5 flex items-center justify-between gap-3">
                  <span className="font-semibold text-sm text-slate-800 dark:text-slate-200 truncate">{task.title}</span>
                  <span className="text-xs text-slate-400 flex-shrink-0">{task.scheduled_time} → {task.end_time ?? '?'}</span>
                </div>
              ))}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
              {t('planner.conflictPrompt', { count: pendingConflict.conflicts.length })}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setPendingConflict(null)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-3 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              >
                {t('planner.conflictNo')}
              </button>
              <button
                onClick={() => persistTask(pendingConflict.data, pendingConflict.conflicts.map((task) => task.id))}
                className="flex-1 rounded-xl bg-amber-500 py-3 text-sm font-bold text-white hover:bg-amber-600 transition"
              >
                {t('planner.conflictYes')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Routine source modal */}
      {showRoutine && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setShowRoutine(false)}>
          <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 m-0 sm:m-4 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2"><ListChecks className="w-5 h-5 text-blue-500" /> {t('planner.copyRoutineTitle')}</h2>
              <button onClick={() => setShowRoutine(false)} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
            </div>
            <p className="text-sm text-slate-500 mb-4">{t('planner.copyRoutineBody')}</p>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {routineDays.map((day) => {
                const sourceTasks = allTasks.filter((task) => task.scheduled_date === day);
                return (
                  <button
                    key={day}
                    onClick={async () => {
                      const rows = sourceTasks.map((task) => ({
                        user_id: user?.id,
                        title: task.title,
                        category: task.category,
                        is_fixed: task.is_fixed,
                        duration_minutes: task.duration_minutes,
                        scheduled_time: task.scheduled_time,
                        end_time: task.end_time,
                        scheduled_date: selectedDate,
                        status: 'pending' as const,
                        sort_order: task.sort_order,
                        custom_color: task.custom_color,
                      }));
                      const { error } = await supabase.from('tasks').insert(rows);
                      if (error) console.error(error);
                      else {
                        setShowRoutine(false);
                        fetchTasks();
                      }
                    }}
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 px-4 py-3 text-left hover:bg-blue-50 dark:hover:bg-blue-950/30 transition flex items-center justify-between"
                  >
                    <span className="font-semibold text-sm text-slate-800 dark:text-slate-200">{new Date(day + 'T00:00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                    <span className="text-xs text-slate-400">{sourceTasks.length} {sourceTasks.length !== 1 ? t('planner.tasksUnitPlural') : t('planner.tasksUnit')}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Template modal */}
      {showTemplate && hasTemplate && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setShowTemplate(false)}>
          <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 m-0 sm:m-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-blue-500" /> {t('planner.templateTitle', { emoji: hasTemplate.emoji, label: t(hasTemplate.labelKey) })}
              </h2>
              <button onClick={() => setShowTemplate(false)} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
            </div>
            <p className="text-sm text-slate-500 mb-4">
              {t('planner.templateBody', { count: hasTemplate.tasks.length })}
            </p>
            <div className="space-y-2 mb-5 max-h-60 overflow-y-auto">
              {hasTemplate.tasks.map((tt, i) => (
                <div key={i} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <div className="w-1 h-8 rounded-full flex-shrink-0" style={{ backgroundColor: catColor(tt.category) }} />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{t(tt.titleKey)}</p>
                    <p className="text-[10px] text-slate-400">
                      {tt.is_fixed ? t('task.fixed') : t('task.flexible')} - {tt.scheduled_time} → {tt.end_time}
                    </p>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded font-medium" style={{ color: catColor(tt.category), backgroundColor: catBg(tt.category) }}>
                    {t(catLabelKey(tt.category))}
                  </span>
                </div>
              ))}
            </div>
            <button onClick={() => applyTemplate(profile!.user_type)} className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 text-white font-bold hover:opacity-90 active:scale-[0.98] transition">
              {t('planner.templateApply')}
            </button>
          </div>
        </div>
      )}

      {/* Save current day as template modal */}
      {showSaveTemplate && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setShowSaveTemplate(false)}>
          <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 m-0 sm:m-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Save className="w-5 h-5 text-blue-500" /> {t('mytmpl.saveDay')}
              </h2>
              <button onClick={() => setShowSaveTemplate(false)} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
            </div>
            <p className="text-sm text-slate-500 mb-4">{t('mytmpl.saveDaySub')} — {displayTasks.length} {displayTasks.length !== 1 ? t('planner.tasksUnitPlural') : t('planner.tasksUnit')}</p>
            <label className="block text-sm font-semibold mb-1 text-slate-600 dark:text-slate-400">{t('mytmpl.name')}</label>
            <input
              type="text" value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder={t('mytmpl.namePlaceholder')}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 mb-4"
              autoFocus onKeyDown={(e) => e.key === 'Enter' && templateName.trim() && !savingTemplate && saveCurrentDayAsTemplate()}
            />
            <div className="flex gap-2">
              <button onClick={() => { setShowSaveTemplate(false); setTemplateName(''); }}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-3 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                {t('common.cancel')}
              </button>
              <button onClick={saveCurrentDayAsTemplate} disabled={!templateName.trim() || savingTemplate}
                className="flex-1 py-3.5 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 text-white font-bold disabled:opacity-50 hover:opacity-90 active:scale-[0.98] transition">
                {savingTemplate ? t('common.loading') : t('mytmpl.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* My templates library modal */}
      {showMyTemplates && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setShowMyTemplates(false)}>
          <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 m-0 sm:m-4 shadow-xl max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BookMarked className="w-5 h-5 text-blue-500" /> {t('mytmpl.title')}
              </h2>
              <button onClick={() => setShowMyTemplates(false)} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
            </div>
            {userTemplates.length === 0 ? (
              <div className="text-center py-10">
                <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-slate-800 mx-auto mb-3 flex items-center justify-center">
                  <BookMarked className="w-7 h-7 text-slate-300" />
                </div>
                <p className="text-sm text-slate-400">{t('mytmpl.empty')}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {userTemplates.map((tmpl) => (
                  <div key={tmpl.id} className="rounded-xl bg-slate-50 dark:bg-slate-800 px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-slate-800 dark:text-slate-200 truncate">{tmpl.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {tmpl.tasks.length} {tmpl.tasks.length !== 1 ? t('planner.tasksUnitPlural') : t('planner.tasksUnit')} · {new Date(tmpl.created_at).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button onClick={() => setPendingApply(tmpl)}
                        className="px-3 py-1.5 rounded-lg bg-blue-500 text-white text-xs font-semibold hover:bg-blue-600 transition">
                        {t('mytmpl.apply')}
                      </button>
                      <button onClick={() => deleteUserTemplate(tmpl.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30 transition" title={t('mytmpl.delete')}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Apply template confirmation */}
      {pendingApply && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm px-4" onClick={() => setPendingApply(null)}>
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-blue-200 dark:border-blue-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0">
                <BookMarked className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 dark:text-white">{t('mytmpl.applyTitle')}</h2>
                <p className="text-sm text-slate-500 mt-1">{t('mytmpl.applyBody', { count: pendingApply.tasks.length })}</p>
              </div>
            </div>
            <div className="mb-5 rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5">
              <p className="font-semibold text-sm text-slate-800 dark:text-slate-200">{pendingApply.name}</p>
              <p className="text-[11px] text-slate-400">{pendingApply.tasks.length} {pendingApply.tasks.length !== 1 ? t('planner.tasksUnitPlural') : t('planner.tasksUnit')}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setPendingApply(null)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-3 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                {t('common.cancel')}
              </button>
              <button onClick={() => applyUserTemplate(pendingApply)}
                className="flex-1 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 py-3 text-sm font-bold text-white hover:opacity-90 active:scale-[0.98] transition">
                {t('mytmpl.confirmApply')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white text-sm font-semibold px-5 py-3 rounded-2xl shadow-lg shadow-emerald-600/30 animate-[grow_0.3s_ease]">
          {toastMsg}
        </div>
      )}

      {/* DB error toast */}
      {dbError && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-red-500 text-white text-sm font-semibold px-5 py-3 rounded-2xl shadow-lg shadow-red-500/30 flex items-center gap-2 animate-[grow_0.3s_ease]">
          <AlertCircle className="w-4 h-4" />
          {dbError}
        </div>
      )}

      {/* Delete confirmation */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm px-4" onClick={() => setDeleteConfirmId(null)}>
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-red-200 dark:border-red-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-red-100 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 dark:text-white">{t('planner.deleteTitle')}</h2>
                <p className="text-sm text-slate-500 mt-1">{t('planner.deleteBody')}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-3 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={() => { deleteTask(deleteConfirmId); setDeleteConfirmId(null); }}
                className="flex-1 rounded-xl bg-red-500 py-3 text-sm font-bold text-white hover:bg-red-600 active:scale-[0.98] transition"
              >
                {t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtask drawer */}
      {subtaskDrawerTask && (
        <SubtaskDrawer
          task={subtaskDrawerTask}
          onClose={() => setSubtaskDrawerTask(null)}
          onTaskCompleted={() => { fetchTasks(); fetchStreak(); }}
        />
      )}

    </div>
  );
}
