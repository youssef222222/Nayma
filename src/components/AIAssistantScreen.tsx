import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase, type AIChatMessage, type AISuggestedTask, type Task, type Profile } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Sparkles, Send, Trash2, User, Bot, Plus, CheckCircle2, AlertCircle, Clock, Pencil, Check } from 'lucide-react';

interface ChatDisplayMessage {
  role: 'user' | 'assistant';
  content: string;
  suggestedTasks?: AISuggestedTask[];
  options?: string[];
}

export default function AIAssistantScreen() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [messages, setMessages] = useState<ChatDisplayMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [appliedTaskIds, setAppliedTaskIds] = useState<Set<number>>(new Set());
  const [editingTaskIds, setEditingTaskIds] = useState<Set<number>>(new Set());
  const [editedSuggestions, setEditedSuggestions] = useState<Record<number, AISuggestedTask[]>>({});
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchHistory = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('ai_chat_messages')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })
      .limit(50);
    if (data) {
      const display: ChatDisplayMessage[] = (data as AIChatMessage[]).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      setMessages(display);
    }
  }, [user]);

  const fetchProfile = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (data) setProfile(data as Profile);
  }, [user]);

  const fetchTasks = useCallback(async () => {
    if (!user) return;
    const today = new Date().toISOString().split('T')[0];
    const { data } = await supabase
      .from('tasks')
      .select('*')
      .eq('scheduled_date', today)
      .order('scheduled_time', { ascending: true, nullsFirst: false });
    if (data) setTasks(data as Task[]);
  }, [user]);

  useEffect(() => {
    fetchHistory();
    fetchProfile();
    fetchTasks();
  }, [fetchHistory, fetchProfile, fetchTasks]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (text: string) => {
    if (!user || !text.trim() || loading) return;

    const userMessage: ChatDisplayMessage = { role: 'user', content: text.trim() };
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setLoading(true);
    setError(null);

    const today = new Date().toISOString().split('T')[0];
    const { data: currentTasks } = await supabase
      .from('tasks')
      .select('title, category, scheduled_time, status')
      .eq('scheduled_date', today)
      .order('scheduled_time', { ascending: true, nullsFirst: false });

    const taskSnapshot = (currentTasks ?? []).map((tk) => ({
      title: tk.title,
      category: tk.category,
      scheduled_time: tk.scheduled_time,
      status: tk.status,
    }));

    const allMessages = [...messages, userMessage].map((m) => ({ role: m.role, content: m.content }));

    try {
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-assistant`;
      const { data: sessionData } = await supabase.auth.getSession();
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionData.session?.access_token ?? ''}`,
          'Content-Type': 'application/json',
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          messages: allMessages,
          tasks: taskSnapshot,
          userType: profile?.user_type ?? 'other',
          displayName: profile?.display_name ?? '',
        }),
      });

      const data = await response.json().catch(() => null);
      if (response.status === 429 || data?.error === 'rate_limit') {
        setError(t('ai.rateLimit'));
        setLoading(false);
        return;
      }
      if (data?.error === 'missing_api_key') {
        setError(t('ai.missingKey'));
        setLoading(false);
        return;
      }
      if (data?.error === 'invalid_api_key') {
        setError(t('ai.invalidKey'));
        setLoading(false);
        return;
      }
      if (data?.error === 'model_unavailable') {
        setError(t('ai.modelUnavailable'));
        setLoading(false);
        return;
      }
      if (!response.ok) {
        setError(t('ai.error'));
        setLoading(false);
        return;
      }

      if (!data) {
        setError(t('ai.error'));
        setLoading(false);
        return;
      }
      if (!data || typeof data.reply !== 'string') {
        setError(t('ai.error'));
        setLoading(false);
        return;
      }

      const assistantMessage: ChatDisplayMessage = {
        role: 'assistant',
        content: data.reply,
        suggestedTasks: data.suggestedTasks ?? undefined,
        options: Array.isArray(data.options) ? data.options : undefined,
      };
      setMessages((prev) => [...prev, assistantMessage]);
      fetchTasks();
    } catch {
      setError(t('ai.error'));
    } finally {
      setLoading(false);
    }
  };

  const updateSuggestedTask = (messageIdx: number, taskIdx: number, field: keyof AISuggestedTask, value: string) => {
    const current = editedSuggestions[messageIdx] ?? messages[messageIdx].suggestedTasks ?? [];
    const next = current.map((task, index) => index === taskIdx
      ? { ...task, [field]: field === 'duration_minutes' ? Number(value) || 0 : value }
      : task);
    setEditedSuggestions((prev) => ({ ...prev, [messageIdx]: next }));
  };

  const applySuggestedTasks = async (idx: number, suggested: AISuggestedTask[]) => {
    if (!user) return;
    const today = new Date().toISOString().split('T')[0];
    const rows = suggested.map((st, i) => ({
      user_id: user.id,
      title: st.title,
      category: st.category,
      is_fixed: false,
      duration_minutes: st.duration_minutes || 30,
      scheduled_time: st.scheduled_time,
      end_time: st.end_time ?? null,
      custom_color: null,
      scheduled_date: today,
      sort_order: i,
    }));
    const { error: insErr } = await supabase.from('tasks').insert(rows);
    if (insErr) {
      setError(t('ai.error'));
      return;
    }
    setAppliedTaskIds((prev) => new Set(prev).add(idx));
    setEditingTaskIds((prev) => {
      const next = new Set(prev);
      next.delete(idx);
      return next;
    });
    fetchTasks();
  };

  const clearChat = async () => {
    if (!user) return;
    await supabase.from('ai_chat_messages').delete().eq('user_id', user.id);
    setMessages([]);
    setShowClearConfirm(false);
    setAppliedTaskIds(new Set());
    setEditingTaskIds(new Set());
    setEditedSuggestions({});
  };

  const suggestions = [t('ai.suggestion1'), t('ai.suggestion2'), t('ai.suggestion3')];
  const isEmpty = messages.length === 0;

  return (
    <div className="min-h-screen transition-colors flex flex-col" style={{ height: '100vh' }}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 md:px-8 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-lg shadow-violet-500/25">
              <Sparkles className="w-5 h-5 text-white" />
            </span>
            {t('ai.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-1.5 ml-12">{t('ai.sub')}</p>
        </div>
        {messages.length > 0 && (
          <button
            onClick={() => setShowClearConfirm(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-500 dark:hover:text-rose-400 transition"
            title={t('ai.clearChat')}
          >
            <Trash2 className="w-4 h-4" />
            <span className="hidden sm:inline">{t('ai.clearChat')}</span>
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
        <div className="max-w-3xl mx-auto space-y-4">
          {isEmpty && !loading && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-xl shadow-violet-500/30 mb-5">
                <Sparkles className="w-10 h-10 text-white" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{t('ai.welcome')}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-8 max-w-md">{t('ai.welcomeHint')}</p>
              <div className="grid sm:grid-cols-3 gap-3 w-full max-w-2xl">
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => sendMessage(s)}
                    className="text-left p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-violet-300 dark:hover:border-violet-700 hover:shadow-md transition group"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-violet-100 dark:bg-violet-950/40 flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform">
                        <Sparkles className="w-4 h-4 text-violet-500" />
                      </div>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-snug">{s}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, idx) => (
            <div key={idx} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                msg.role === 'user'
                  ? 'bg-blue-500'
                  : 'bg-gradient-to-br from-violet-500 to-purple-600'
              }`}>
                {msg.role === 'user'
                  ? <User className="w-4 h-4 text-white" />
                  : <Bot className="w-4 h-4 text-white" />}
              </div>
              <div className={`max-w-[80%] ${msg.role === 'user' ? 'items-end' : ''}`}>
                <div className={`rounded-2xl px-4 py-3 ${
                  msg.role === 'user'
                    ? 'bg-blue-500 text-white rounded-tr-md'
                    : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-tl-md border border-slate-200 dark:border-slate-700'
                }`}>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                </div>

                {/* Quick answer options */}
                {msg.role === 'assistant' && msg.options && msg.options.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {msg.options.map((opt, i) => (
                      <button
                        key={i}
                        onClick={() => sendMessage(opt)}
                        disabled={loading}
                        className="px-3 py-1.5 rounded-full border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-800 text-violet-600 dark:text-violet-300 text-xs font-semibold hover:bg-violet-50 dark:hover:bg-violet-950/40 hover:border-violet-400 dark:hover:border-violet-600 disabled:opacity-50 transition"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}

                {/* Suggested tasks */}
                {msg.suggestedTasks && msg.suggestedTasks.length > 0 && (
                  <div className="mt-3 rounded-2xl border border-violet-200 dark:border-violet-800/50 bg-violet-50 dark:bg-violet-950/20 p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <Plus className="w-4 h-4 text-violet-500" />
                      <span className="text-xs font-bold text-violet-700 dark:text-violet-300 uppercase tracking-wide">{t('ai.suggestTasks')}</span>
                    </div>
                    <div className="space-y-2 mb-3">
                      {(editedSuggestions[idx] ?? msg.suggestedTasks).map((st, i) => (
                        <div key={i} className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                          {editingTaskIds.has(idx) ? (
                            <>
                              <input
                                value={st.scheduled_time ?? ''}
                                onChange={(e) => updateSuggestedTask(idx, i, 'scheduled_time', e.target.value)}
                                placeholder="09:00"
                                className="w-16 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                              />
                              <span className="text-xs text-slate-400">→</span>
                              <input
                                value={st.end_time ?? ''}
                                onChange={(e) => updateSuggestedTask(idx, i, 'end_time', e.target.value)}
                                placeholder="12:00"
                                className="w-16 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                              />
                              <input
                                value={st.title}
                                onChange={(e) => updateSuggestedTask(idx, i, 'title', e.target.value)}
                                className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                              />
                              <input
                                type="number"
                                min="1"
                                value={st.duration_minutes}
                                onChange={(e) => updateSuggestedTask(idx, i, 'duration_minutes', e.target.value)}
                                className="w-14 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                              />
                            </>
                          ) : (
                            <>
                              {st.scheduled_time && <span className="flex items-center gap-1 text-xs font-mono text-slate-400 flex-shrink-0"><Clock className="w-3 h-3" />{st.scheduled_time}{st.end_time ? `→${st.end_time}` : ''}</span>}
                              <span className="flex-1">{st.title}</span>
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 capitalize">{st.category}</span>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                    {appliedTaskIds.has(idx) ? (
                      <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        {t('ai.tasksAdded')}
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          onClick={() => setEditingTaskIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(idx)) next.delete(idx); else next.add(idx);
                            if (!editedSuggestions[idx]) setEditedSuggestions((current) => ({ ...current, [idx]: [...(msg.suggestedTasks ?? [])] }));
                            return next;
                          })}
                          className="flex-1 py-2 rounded-xl border border-violet-200 dark:border-violet-800 text-violet-600 dark:text-violet-300 text-sm font-semibold hover:bg-violet-100 dark:hover:bg-violet-950/40 transition flex items-center justify-center gap-2"
                        >
                          {editingTaskIds.has(idx) ? <Check className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                          {editingTaskIds.has(idx) ? t('ai.saveEdit') : t('ai.editTasks')}
                        </button>
                        <button
                          onClick={() => applySuggestedTasks(idx, editedSuggestions[idx] ?? msg.suggestedTasks!)}
                          className="flex-1 py-2 rounded-xl bg-violet-500 text-white text-sm font-semibold hover:bg-violet-600 transition flex items-center justify-center gap-2"
                        >
                          <Plus className="w-4 h-4" />
                          {t('ai.applyTasks')}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <span className={`text-[10px] text-slate-400 mt-1 block ${msg.role === 'user' ? 'text-right' : ''}`}>
                  {msg.role === 'user' ? t('ai.you') : t('ai.ai')}
                </span>
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center flex-shrink-0">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div className="bg-white dark:bg-slate-800 rounded-2xl rounded-tl-md border border-slate-200 dark:border-slate-700 px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                  <span className="text-xs text-slate-400 ml-2">{t('ai.thinking')}</span>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2.5 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50">
              <AlertCircle className="w-5 h-5 text-rose-500 flex-shrink-0" />
              <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input */}
      <div className="border-t border-slate-200 dark:border-slate-800 px-4 md:px-8 py-4 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
        <div className="max-w-3xl mx-auto">
          <form
            onSubmit={(e) => { e.preventDefault(); sendMessage(input); }}
            className="flex items-end gap-2.5"
          >
            <div className="flex-1 relative">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage(input);
                  }
                }}
                placeholder={t('ai.placeholder')}
                rows={1}
                disabled={loading}
                className="w-full resize-none rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-400 focus:border-transparent transition disabled:opacity-50"
                style={{ maxHeight: '120px' }}
              />
            </div>
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 text-white flex items-center justify-center shadow-lg shadow-violet-500/25 hover:scale-105 active:scale-95 transition-transform disabled:opacity-40 disabled:hover:scale-100 flex-shrink-0"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        </div>
      </div>

      {/* Clear confirmation modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowClearConfirm(false)}>
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl p-6 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/40 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-rose-500" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('ai.clearChat')}</h3>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">{t('ai.clearConfirm')}</p>
            <div className="flex gap-2.5">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-600 transition"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={clearChat}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 text-white text-sm font-semibold hover:bg-rose-600 transition"
              >
                {t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
