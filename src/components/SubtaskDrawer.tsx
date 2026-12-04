import { useState, useEffect, useCallback } from 'react';
import { supabase, type Task, type Subtask } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Plus, Check, X, ListTodo, Trash2, ChevronRight } from 'lucide-react';

interface SubtaskDrawerProps {
  task: Task | null;
  onClose: () => void;
  onTaskCompleted: () => void;
}

export default function SubtaskDrawer({ task, onClose, onTaskCompleted }: SubtaskDrawerProps) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchSubtasks = useCallback(async () => {
    if (!task) return;
    setLoading(true);
    const { data } = await supabase.from('subtasks').select('*').eq('task_id', task.id).order('sort_order', { ascending: true });
    setSubtasks(data ?? []);
    setLoading(false);
  }, [task]);

  useEffect(() => { fetchSubtasks(); }, [fetchSubtasks]);

  const allDone = subtasks.length > 0 && subtasks.every((s) => s.is_completed);

  useEffect(() => {
    if (allDone && task && task.status !== 'done') {
      supabase.from('tasks').update({ status: 'done' }).eq('id', task.id).then(() => {
        onTaskCompleted();
      });
    }
  }, [allDone, task, onTaskCompleted]);

  const addSubtask = async () => {
    if (!task || !user || !newSubtask.trim()) return;
    const { data } = await supabase.from('subtasks').insert({
      user_id: user.id, task_id: task.id, title: newSubtask.trim(), sort_order: subtasks.length,
    }).select().single();
    if (data) {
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

  const doneCount = subtasks.filter((s) => s.is_completed).length;
  const pct = subtasks.length > 0 ? Math.round((doneCount / subtasks.length) * 100) : 0;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />
      {/* Drawer */}
      <div className="fixed top-0 right-0 bottom-0 z-50 w-full max-w-sm bg-white dark:bg-slate-900 shadow-2xl flex flex-col animate-[slideInRight_0.3s_ease]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center flex-shrink-0 shadow-lg shadow-blue-500/25">
              <ListTodo className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-slate-900 dark:text-white text-sm truncate">{task?.title}</h2>
              <p className="text-[11px] text-slate-400">{t('task.subtasks')}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex-shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress */}
        {subtasks.length > 0 && (
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/50">
            <div className="flex justify-between text-xs text-slate-400 mb-1.5">
              <span>{doneCount}/{subtasks.length}</span>
              <span>{pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${allDone ? 'bg-gradient-to-r from-emerald-500 to-teal-600' : 'bg-gradient-to-r from-blue-500 to-indigo-600'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            {allDone && (
              <p className="text-xs text-emerald-500 mt-2 font-medium flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> {t('task.subtaskAllDone')}
              </p>
            )}
          </div>
        )}

        {/* Subtask list */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="text-center py-8 text-slate-400 text-sm">{t('common.loading')}</div>
          ) : subtasks.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-slate-800 mx-auto mb-3 flex items-center justify-center">
                <ListTodo className="w-7 h-7 text-slate-300" />
              </div>
              <p className="text-sm text-slate-400">{t('task.subtaskEmpty')}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {subtasks.map((st) => (
                <div key={st.id} className="flex items-center gap-3 rounded-xl bg-slate-50 dark:bg-slate-800 px-4 py-3 group hover:bg-slate-100 dark:hover:bg-slate-700/50 transition">
                  <button
                    onClick={() => toggleSubtask(st.id, st.is_completed)}
                    className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center flex-shrink-0 transition-all ${st.is_completed ? 'bg-emerald-500 border-emerald-500 scale-110' : 'border-slate-300 dark:border-slate-600 hover:border-emerald-400'}`}
                  >
                    {st.is_completed && <Check className="w-4 h-4 text-white" strokeWidth={3} />}
                  </button>
                  <span className={`flex-1 text-sm transition ${st.is_completed ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}`}>
                    {st.title}
                  </span>
                  <button
                    onClick={() => deleteSubtask(st.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-slate-400 hover:text-red-500 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add subtask input */}
        <div className="p-5 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newSubtask}
              onChange={(e) => setNewSubtask(e.target.value)}
              placeholder={t('task.subtaskPlaceholder')}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSubtask(); } }}
              className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
            <button
              onClick={addSubtask}
              disabled={!newSubtask.trim()}
              className="w-11 h-11 rounded-xl bg-blue-500 text-white flex items-center justify-center disabled:opacity-40 hover:bg-blue-600 active:scale-95 transition flex-shrink-0"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
