import { useState, useEffect } from 'react';
import { supabase, type Task, type TaskCategory, type Subtask } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Zap, Bookmark, Trash2, Infinity as InfinityIcon, Plus, Check, X, ListTodo } from 'lucide-react';

const CATEGORIES: { key: TaskCategory; labelKey: string; color: string; bg: string }[] = [
  { key: 'work', labelKey: 'cat.work', color: '#2f6fed', bg: '#dbeafe' },
  { key: 'study', labelKey: 'cat.study', color: '#7c3aed', bg: '#ede9fe' },
  { key: 'sport', labelKey: 'cat.sport', color: '#059669', bg: '#d1fae5' },
  { key: 'personal', labelKey: 'cat.personal', color: '#d97706', bg: '#fef3c7' },
  { key: 'break', labelKey: 'cat.break', color: '#6b7280', bg: '#f3f4f6' },
  { key: 'other', labelKey: 'cat.other', color: '#db2777', bg: '#fce7f3' },
];

const COLOR_PALETTE = [
  '#2f6fed', '#7c3aed', '#059669', '#d97706',
  '#db2777', '#6b7280', '#e8794a', '#0ea5e9',
  '#f59e0b', '#10b981', '#ef4444', '#8b5cf6',
];

interface TaskModalProps {
  onClose: () => void;
  onSave: (data: TaskFormData) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  editingTask?: Task | null;
  initialDate?: string;
}

export interface TaskFormData {
  title: string;
  category: TaskCategory;
  is_fixed: boolean;
  scheduled_time: string;
  end_time: string | null;
  custom_color: string | null;
  scheduled_date: string | null;
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function minutesToHM(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h${m}`;
}

export default function TaskModal({ onClose, onSave, onDelete, editingTask, initialDate }: TaskModalProps) {
  const { t } = useI18n();
  const { user } = useAuth();
  const isEdit = !!editingTask;
  const [title, setTitle] = useState(editingTask?.title ?? '');
  const [category, setCategory] = useState<TaskCategory>(editingTask?.category ?? 'work');
  const [isFixed, setIsFixed] = useState(editingTask?.is_fixed ?? false);
  const [startTime, setStartTime] = useState(editingTask?.scheduled_time ?? '08:00');
  const [endTime, setEndTime] = useState(editingTask?.end_time ?? '09:00');
  const [noEnd, setNoEnd] = useState(editingTask ? !editingTask.end_time : false);
  const [customColor, setCustomColor] = useState(editingTask?.custom_color ?? null);
  const [scheduledDate, setScheduledDate] = useState(editingTask?.scheduled_date ?? initialDate ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtask, setNewSubtask] = useState('');

  useEffect(() => {
    if (!editingTask) return;
    supabase.from('subtasks').select('*').eq('task_id', editingTask.id).order('sort_order', { ascending: true }).then(({ data }) => {
      if (data) setSubtasks(data);
    });
  }, [editingTask]);

  const addSubtask = async () => {
    if (!editingTask || !user || !newSubtask.trim()) return;
    const { data, error: insErr } = await supabase.from('subtasks').insert({
      user_id: user.id,
      task_id: editingTask.id,
      title: newSubtask.trim(),
      sort_order: subtasks.length,
    }).select().single();
    if (!insErr && data) {
      setSubtasks((prev) => [...prev, data]);
      setNewSubtask('');
    }
  };

  const toggleSubtask = async (id: string, completed: boolean) => {
    setSubtasks((prev) => prev.map((s) => s.id === id ? { ...s, is_completed: !completed } : s));
    await supabase.from('subtasks').update({ is_completed: !completed }).eq('id', id);
  };

  const deleteSubtask = async (id: string) => {
    setSubtasks((prev) => prev.filter((s) => s.id !== id));
    await supabase.from('subtasks').delete().eq('id', id);
  };

  useEffect(() => {
    if (category === 'other' && !customColor) {
      setCustomColor(COLOR_PALETTE[5]);
    }
    if (category !== 'other') {
      setCustomColor(null);
    }
  }, [category, customColor]);

  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  const crossesMidnight = endMin < startMin;
  const duration = noEnd ? 0 : crossesMidnight ? endMin + 24 * 60 - startMin : endMin - startMin;
  const valid = title.trim() && (noEnd || duration > 0);

  const handleSave = async () => {
    if (!valid) {
      setError(!title.trim() ? t('task.errorNoTitle') : t('task.errorTime'));
      return;
    }
    setSaving(true);
    setError('');
    await onSave({
      title: title.trim(),
      category,
      is_fixed: isFixed,
      scheduled_time: startTime,
      end_time: endTime,
      custom_color: category === 'other' ? customColor : null,
      scheduled_date: isFixed ? null : scheduledDate,
    });
    setSaving(false);
  };

  const handleDelete = async () => {
    if (editingTask && onDelete) {
      await onDelete(editingTask.id);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 m-0 sm:m-4 shadow-xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isEdit ? t('planner.editTask') : t('planner.newTask')}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
        </div>

        {/* Title */}
        <label className="block text-sm font-semibold mb-1 text-slate-600 dark:text-slate-400">{t('task.title')}</label>
        <input
          type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('task.titlePlaceholder')}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 mb-3"
          autoFocus onKeyDown={(e) => e.key === 'Enter' && valid && !saving && handleSave()}
        />

        {/* Category */}
        <label className="block text-sm font-semibold mb-1 text-slate-600 dark:text-slate-400">{t('task.type')}</label>
        <div className="grid grid-cols-3 gap-2 mb-3">
          {CATEGORIES.map((c) => (
            <button key={c.key} type="button"
              className={`px-2 py-2 rounded-lg text-xs font-medium border transition-all ${category === c.key ? 'border-transparent ring-2' : 'border-slate-200 dark:border-slate-700'}`}
              style={{
                backgroundColor: category === c.key ? c.bg : undefined,
                color: category === c.key ? c.color : undefined,
                // @ts-expect-error CSS var for ring color
                '--tw-ring-color': c.color,
              }}
              onClick={() => setCategory(c.key)}
            >{t(c.labelKey)}</button>
          ))}
        </div>

        {/* Custom color for "autre" */}
        {category === 'other' && (
          <div className="mb-3">
            <label className="block text-sm font-semibold mb-1.5 text-slate-600 dark:text-slate-400">{t('task.color')}</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((c) => (
                <button key={c} type="button"
                  className={`w-8 h-8 rounded-full transition-transform hover:scale-110 ${customColor === c ? 'ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-slate-900 scale-110' : ''}`}
                  style={{ backgroundColor: c }}
                  onClick={() => setCustomColor(c)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Time range */}
        <label className="block text-sm font-semibold mb-1 text-slate-600 dark:text-slate-400">
          {t('task.time')}: {noEnd ? t('task.noEndDesc') : duration > 0 ? minutesToHM(duration) : '—'}
        </label>
        <div className="flex items-center gap-2 mb-2">
          <div className="flex-1">
            <span className="text-[10px] text-slate-400 block mb-1">{t('task.start')}</span>
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-blue-500" />
          </div>
          <div className="text-slate-300 mt-5">→</div>
          <div className="flex-1">
            <span className="text-[10px] text-slate-400 block mb-1">{t('task.end')}</span>
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} disabled={noEnd}
              className={`w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-blue-500 transition ${noEnd ? 'opacity-40 cursor-not-allowed' : ''}`} />
          </div>
        </div>
        {/* No end time toggle */}
        <button type="button"
          className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl border mb-2 transition-all ${noEnd ? 'border-blue-400 bg-blue-50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-700 hover:border-blue-300'}`}
          onClick={() => setNoEnd((v) => !v)}>
          <span className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
            <InfinityIcon className="w-4 h-4" /> {t('task.noEnd')}
          </span>
          <span className="text-[11px] text-slate-400">{t('task.noEndDesc')}</span>
          <div className={`w-9 h-5 rounded-full transition-colors flex-shrink-0 ${noEnd ? 'bg-blue-500' : 'bg-slate-300 dark:bg-slate-700'} relative`}>
            <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${noEnd ? 'translate-x-4' : 'translate-x-0.5'}`} />
          </div>
        </button>
        {noEnd && (
          <div className="mb-3 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs text-blue-700 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-400">
            {t('task.noEndDesc')}
          </div>
        )}
        {crossesMidnight && duration > 0 && (
          <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-400">
            {t('task.crossMidnight')}
          </div>
        )}

        {/* Fixed vs flexible */}
        <div className="flex gap-2 mb-2">
          <button type="button"
            className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-all ${!isFixed ? 'bg-blue-500 text-white border-blue-500' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
            onClick={() => setIsFixed(false)}>
            <Zap className="w-4 h-4 inline mr-1" /> {t('task.flexible')}
          </button>
          <button type="button"
            className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-all ${isFixed ? 'bg-blue-500 text-white border-blue-500' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
            onClick={() => setIsFixed(true)}>
            <Bookmark className="w-4 h-4 inline mr-1" /> {t('task.fixed')}
          </button>
        </div>
        <p className="text-[11px] text-slate-400 mb-4 px-1">
          {isFixed
            ? t('task.fixedDesc')
            : t('task.flexibleDesc')}
        </p>

        {/* Date picker for flexible tasks */}
        {!isFixed && (
          <div className="mb-4">
            <label className="block text-sm font-semibold mb-1 text-slate-600 dark:text-slate-400">{t('task.day')}</label>
            <input
              type="date"
              value={scheduledDate ?? new Date().toISOString().split('T')[0]}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-blue-500"
            />
          </div>
        )}

        {error && <p className="text-red-500 text-sm mb-3">{error}</p>}

        {/* Subtasks section (edit mode only) */}
        {isEdit && (
          <div className="mb-4">
            <label className="block text-sm font-semibold mb-2 text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <ListTodo className="w-4 h-4" /> {t('task.subtasks')}
            </label>
            {subtasks.length > 0 && (
              <div className="space-y-1.5 mb-2">
                {subtasks.map((st) => (
                  <div key={st.id} className="flex items-center gap-2 rounded-lg bg-slate-50 dark:bg-slate-800 px-3 py-2 group">
                    <button
                      onClick={() => toggleSubtask(st.id, st.is_completed)}
                      className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition ${st.is_completed ? 'bg-emerald-500 border-emerald-500' : 'border-slate-300 dark:border-slate-600 hover:border-emerald-400'}`}
                    >
                      {st.is_completed && <Check className="w-3 h-3 text-white" />}
                    </button>
                    <span className={`flex-1 text-sm ${st.is_completed ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}`}>
                      {st.title}
                    </span>
                    <button
                      onClick={() => deleteSubtask(st.id)}
                      className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                placeholder={t('task.subtaskPlaceholder')}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSubtask())}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
              <button
                onClick={addSubtask}
                disabled={!newSubtask.trim()}
                className="w-10 h-10 rounded-xl bg-blue-500 text-white flex items-center justify-center disabled:opacity-40 hover:bg-blue-600 transition flex-shrink-0"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2">
          {isEdit && onDelete && (
            <button onClick={handleDelete} disabled={saving}
              className="px-4 py-3.5 rounded-xl border border-red-200 dark:border-red-900 text-red-500 font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 transition flex items-center gap-1.5">
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button onClick={handleSave} disabled={!valid || saving}
            className="flex-1 py-3.5 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 text-white font-bold disabled:opacity-50 hover:opacity-90 active:scale-[0.98] transition">
            {saving ? t('common.loading') : isEdit ? t('task.saveChanges') : t('task.addToTimeline')}
          </button>
        </div>
      </div>
    </div>
  );
}
