import { useState, useEffect, useCallback } from 'react';
import { supabase, type AppEvent, type EventType, type Task, type TaskCategory } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import EventModal, { type EventFormData } from '@/components/EventModal';
import { ChevronLeft, ChevronRight, Plus, CalendarDays, Clock, Tag, CheckCircle2, Circle, SkipForward, PlayCircle } from 'lucide-react';

const TODAY_STR = new Date().toISOString().split('T')[0];

const EVENT_META: Record<EventType, { color: string; bg: string; emoji: string; labelKey: string }> = {
  birthday: { color: '#ec4899', bg: '#fdf2f8', emoji: '🎂', labelKey: 'ev.birthday' },
  trip:     { color: '#0ea5e9', bg: '#f0f9ff', emoji: '✈️', labelKey: 'ev.trip' },
  match:    { color: '#059669', bg: '#ecfdf5', emoji: '⚽', labelKey: 'ev.match' },
  holiday:  { color: '#f59e0b', bg: '#fffbeb', emoji: '🎉', labelKey: 'ev.holiday' },
  other:    { color: '#6b7280', bg: '#f9fafb', emoji: '📌', labelKey: 'ev.other' },
};

const TASK_CAT_COLOR: Record<TaskCategory, string> = {
  work: '#2f6fed',
  study: '#7c3aed',
  sport: '#059669',
  personal: '#d97706',
  break: '#6b7280',
  other: '#db2777',
};

function StatusIcon({ status }: { status: Task['status'] }) {
  if (status === 'done') return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />;
  if (status === 'skipped') return <SkipForward className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />;
  if (status === 'in_progress') return <PlayCircle className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />;
  return <Circle className="w-3.5 h-3.5 text-slate-300 flex-shrink-0" />;
}

interface CalendarScreenProps {
  dark: boolean;
  onJumpToDate?: (date: string) => void;
}

export default function CalendarScreen({ dark, onJumpToDate }: CalendarScreenProps) {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewDate, setViewDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(TODAY_STR);
  const [showAdd, setShowAdd] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AppEvent | null>(null);

  const fetchEvents = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from('events').select('*').order('event_date', { ascending: true });
    if (error) console.error(error);
    else setEvents(data || []);
    setLoading(false);
  }, [user]);

  const fetchTasks = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from('tasks').select('*').order('scheduled_time', { ascending: true });
    if (error) console.error(error);
    else setTasks(data || []);
  }, [user]);

  useEffect(() => {
    fetchEvents();
    fetchTasks();
  }, [fetchEvents, fetchTasks]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const calendarCells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) calendarCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) calendarCells.push(d);
  while (calendarCells.length % 7 !== 0) calendarCells.push(null);

  const eventsByDate = events.reduce<Record<string, AppEvent[]>>((acc, e) => {
    const key = e.event_date;
    if (!acc[key]) acc[key] = [];
    acc[key].push(e);
    return acc;
  }, {});

  const tasksByDate = tasks.reduce<Record<string, Task[]>>((acc, tk) => {
    if (!tk.scheduled_date) return acc;
    if (!acc[tk.scheduled_date]) acc[tk.scheduled_date] = [];
    acc[tk.scheduled_date].push(tk);
    return acc;
  }, {});

  const dateStr = (day: number) => {
    const m = String(month + 1).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${year}-${m}-${d}`;
  };

  const selectedEvents = selectedDate ? eventsByDate[selectedDate] ?? [] : [];
  const selectedTasks = selectedDate ? tasksByDate[selectedDate] ?? [] : [];

  const saveEvent = async (data: EventFormData) => {
    if (editingEvent) {
      const { error } = await supabase.from('events').update({
        title: data.title,
        event_date: data.event_date,
        event_type: data.event_type,
        emoji: data.emoji,
      }).eq('id', editingEvent.id);
      if (error) console.error(error);
      setEditingEvent(null);
    } else {
      const { error } = await supabase.from('events').insert({
        title: data.title,
        event_date: data.event_date,
        event_type: data.event_type,
        emoji: data.emoji,
      });
      if (error) console.error(error);
      setShowAdd(false);
    }
    fetchEvents();
  };

  const deleteEvent = async (id: string) => {
    await supabase.from('events').delete().eq('id', id);
    setEditingEvent(null);
    fetchEvents();
  };

  const prevMonth = () => setViewDate(new Date(year, month - 1, 1));
  const nextMonth = () => setViewDate(new Date(year, month + 1, 1));
  const goToday = () => { setViewDate(new Date()); setSelectedDate(TODAY_STR); };

  const dayHasItems = (ds: string) => (eventsByDate[ds]?.length ?? 0) > 0 || (tasksByDate[ds]?.length ?? 0) > 0;

  return (
    <div className="min-h-screen transition-colors p-4 md:p-8">
      {/* Page header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-400 to-pink-600 flex items-center justify-center shadow-lg shadow-rose-500/25">
            <CalendarDays className="w-5 h-5 text-white" />
          </div>
          {t('calendar.title')}
        </h1>
        <p className="text-sm text-slate-500 mt-1.5 ml-12">{t('calendar.sub')}</p>
      </div>

      <div className="grid lg:grid-cols-[1fr_320px] gap-6">
        {/* Calendar grid */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 md:p-6 shadow-sm">
          {/* Month navigation */}
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              {new Date(year, month, 1).toLocaleDateString(locale, { month: 'long' })} <span className="text-slate-400 font-normal">{year}</span>
            </h2>
            <div className="flex items-center gap-1.5">
              <button onClick={prevMonth} className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button onClick={goToday} className="px-4 py-1.5 rounded-xl text-xs font-semibold text-blue-600 bg-blue-50 dark:bg-blue-950/30 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                {t('common.today')}
              </button>
              <button onClick={nextMonth} className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Day names */}
          <div className="grid grid-cols-7 gap-1 mb-2">
            {Array.from({ length: 7 }, (_, i) => {
              const d = new Date(2024, 0, 7 + i);
              return d.toLocaleDateString(locale, { weekday: 'short' }).slice(0, 3);
            }).map((d, i) => (
              <div key={i} className="text-center text-xs font-bold text-slate-400 py-2 uppercase tracking-wide">{d}</div>
            ))}
          </div>

          {/* Calendar cells */}
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((day, i) => {
              if (day === null) return <div key={i} className="min-h-[72px] md:min-h-[96px]" />;
              const ds = dateStr(day);
              const isToday = ds === TODAY_STR;
              const isSelected = ds === selectedDate;
              const dayEvents = eventsByDate[ds] ?? [];
              const dayTasks = tasksByDate[ds] ?? [];
              const totalItems = dayEvents.length + dayTasks.length;
              const maxChips = 3;
              const visibleEvents = dayEvents.slice(0, maxChips);
              const remainingSlots = maxChips - visibleEvents.length;
              const visibleTasks = dayTasks.slice(0, Math.max(0, remainingSlots));
              const overflow = totalItems - visibleEvents.length - visibleTasks.length;

              return (
                <button
                  key={i}
                  onClick={() => setSelectedDate(ds)}
                  onDoubleClick={() => onJumpToDate?.(ds)}
                  className={`min-h-[72px] md:min-h-[96px] rounded-xl p-1.5 flex flex-col gap-0.5 transition-all duration-200 text-left relative group ${
                    isSelected
                      ? 'bg-blue-500/10 ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900'
                      : isToday
                      ? 'bg-blue-50/50 dark:bg-blue-950/20'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span className={`text-xs font-bold mb-0.5 ${
                    isSelected ? 'text-blue-600 dark:text-blue-400'
                    : isToday ? 'text-blue-500'
                    : 'text-slate-600 dark:text-slate-300'
                  }`}>{day}</span>
                  {totalItems > 0 && (
                    <div className="flex flex-col gap-0.5 overflow-hidden">
                      {visibleEvents.map((e) => {
                        const meta = EVENT_META[e.event_type] ?? EVENT_META.other;
                        return (
                          <div
                            key={e.id}
                            className="text-[9px] md:text-[10px] font-semibold truncate px-1.5 py-0.5 rounded-md transition-transform group-hover:scale-[1.02]"
                            style={{ color: meta.color, backgroundColor: dark ? meta.color + '15' : meta.bg }}
                            title={e.title}
                          >
                            <span className="mr-0.5">{e.emoji ?? meta.emoji}</span>
                            {e.title}
                          </div>
                        );
                      })}
                      {visibleTasks.map((tk) => {
                        const color = tk.custom_color ?? TASK_CAT_COLOR[tk.category];
                        return (
                          <div
                            key={tk.id}
                            className="text-[9px] md:text-[10px] font-semibold truncate px-1.5 py-0.5 rounded-md flex items-center gap-0.5"
                            style={{ color, backgroundColor: dark ? color + '15' : color + '18' }}
                            title={tk.title}
                          >
                            <span className="w-1 h-1 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                            <span className="truncate">{tk.title}</span>
                          </div>
                        );
                      })}
                      {overflow > 0 && (
                        <span className="text-[9px] text-slate-400 font-medium px-1.5">{t('planner.otherTaskCount', { count: overflow })}</span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-3 mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
            {Object.entries(EVENT_META).map(([key, meta]) => (
              <span key={key} className="flex items-center gap-1.5 text-xs text-slate-500">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                {t(meta.labelKey)}
              </span>
            ))}
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="w-2.5 h-2.5 rounded-sm border-2 border-blue-500" />
              {t('calendar.tasksLegend')}
            </span>
          </div>
        </div>

        {/* Selected day panel */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          {selectedDate ? (
            <>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-500 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  {new Date(selectedDate + 'T00:00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}
                </h3>
                <button
                  onClick={() => { setEditingEvent(null); setShowAdd(true); }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/30 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> {t('common.add')}
                </button>
              </div>

              {selectedTasks.length === 0 && selectedEvents.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 mx-auto mb-3 flex items-center justify-center">
                    <Tag className="w-6 h-6 text-slate-300" />
                  </div>
                  <p className="text-sm text-slate-400">{t('calendar.emptyDay')}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Tasks section */}
                  {selectedTasks.length > 0 && (
                    <>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">{t('calendar.tasksSection')}</p>
                      {selectedTasks.map((tk) => {
                        const color = tk.custom_color ?? TASK_CAT_COLOR[tk.category];
                        return (
                          <div
                            key={tk.id}
                            onClick={() => onJumpToDate?.(selectedDate)}
                            className="rounded-2xl px-3.5 py-3 flex items-center gap-3 cursor-pointer hover:scale-[1.02] active:scale-[0.98] transition-transform"
                            style={{ backgroundColor: dark ? color + '10' : color + '14', borderLeft: `3px solid ${color}` }}
                          >
                            <StatusIcon status={tk.status} />
                            <div className="flex-1 min-w-0">
                              <h4 className={`font-semibold text-sm truncate ${tk.status === 'done' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>{tk.title}</h4>
                              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                                {tk.scheduled_time && <span className="font-mono">{tk.scheduled_time}</span>}
                                {tk.scheduled_time && tk.end_time && <span>→ {tk.end_time}</span>}
                                <span className="text-slate-300">·</span>
                                <span>{t(`cat.${tk.category}`)}</span>
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </>
                  )}

                  {/* Events section */}
                  {selectedEvents.length > 0 && (
                    <>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1 mt-3">{t('calendar.eventsSection')}</p>
                      {selectedEvents.map((e) => {
                        const meta = EVENT_META[e.event_type] ?? EVENT_META.other;
                        return (
                          <div
                            key={e.id}
                            className="rounded-2xl px-3.5 py-3 flex items-center gap-3 cursor-pointer hover:scale-[1.02] active:scale-[0.98] transition-transform"
                            style={{ backgroundColor: dark ? meta.color + '12' : meta.bg, borderLeft: `3px solid ${meta.color}` }}
                            onClick={() => setEditingEvent(e)}
                          >
                            <span className="text-2xl flex-shrink-0">{e.emoji ?? meta.emoji}</span>
                            <div className="flex-1 min-w-0">
                              <h4 className="font-semibold text-slate-900 dark:text-white text-sm truncate">{e.title}</h4>
                              <p className="text-xs text-slate-500">{t(meta.labelKey)}</p>
                            </div>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12 text-slate-400 text-sm">{t('calendar.pickDay')}</div>
          )}

          {/* Quick add button */}
          <button
            onClick={() => { setEditingEvent(null); setShowAdd(true); }}
            className="w-full mt-4 py-3 rounded-2xl bg-gradient-to-r from-blue-500 to-blue-600 text-white font-bold text-sm hover:opacity-90 active:scale-[0.98] transition flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20"
          >
            <Plus className="w-4 h-4" /> {t('calendar.addEvent')}
          </button>
        </div>
      </div>

      {/* FAB */}
      <button
        onClick={() => { setEditingEvent(null); setShowAdd(true); }}
        className="fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-xl shadow-rose-500/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform z-30 lg:hidden"
      >
        <Plus className="w-6 h-6" />
      </button>

      {(showAdd || editingEvent) && (
        <EventModal
          onClose={() => { setShowAdd(false); setEditingEvent(null); }}
          onSave={saveEvent}
          onDelete={deleteEvent}
          editingEvent={editingEvent}
          initialDate={selectedDate}
        />
      )}
    </div>
  );
}
