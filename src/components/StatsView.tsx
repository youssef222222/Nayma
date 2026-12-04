import { useState, useEffect, useCallback } from 'react';
import { supabase, type Task, type AppEvent } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { getStreakInfo, type StreakInfo } from '@/lib/streak';
import { BarChart3, TrendingUp, Flame, Target, ChevronLeft, ChevronRight, Calendar, CalendarDays, Award } from 'lucide-react';

type ViewMode = 'week' | 'month' | 'year';

function getWeekDays(monday: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

function getMonday(weekOffset: number): Date {
  const today = new Date();
  const day = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (day === 0 ? 6 : day - 1) + weekOffset * 7);
  return monday;
}

function dateStr(d: Date): string {
  return d.toISOString().split('T')[0];
}

const catColor = (c: string): string => {
  const colors: Record<string, string> = {
    work: '#2f6fed', study: '#7c3aed', sport: '#059669',
    personal: '#d97706', break: '#6b7280', other: '#db2777',
  };
  return colors[c] ?? '#6b7280';
};

interface StatsProps {}

export default function StatsView({}: StatsProps) {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [allEvents, setAllEvents] = useState<AppEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [yearOffset, setYearOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [streak, setStreak] = useState<StreakInfo | null>(null);

  const todayStr = dateStr(new Date());

  const dayShortFmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const dayLongFmt = new Intl.DateTimeFormat(locale, { weekday: 'long' });
  const monthShortFmt = new Intl.DateTimeFormat(locale, { month: 'short' });
  const monthLongFmt = new Intl.DateTimeFormat(locale, { month: 'long' });
  const dayNumMonthShortFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });

  const catLabel = (c: string): string => t(`cat.${c}`);

  const fetchAllTasks = useCallback(async () => {
    if (!user) return;
    const [tasksRes, eventsRes] = await Promise.all([
      supabase.from('tasks').select('*').order('created_at', { ascending: true }),
      supabase.from('events').select('*').eq('user_id', user.id),
    ]);
    if (!tasksRes.error && tasksRes.data) setAllTasks(tasksRes.data);
    if (!eventsRes.error && eventsRes.data) setAllEvents(eventsRes.data);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    fetchAllTasks();
  }, [fetchAllTasks]);

  useEffect(() => {
    if (user) getStreakInfo(user.id).then(setStreak);
  }, [user]);

  // === WEEK VIEW ===
  const monday = getMonday(weekOffset);
  const weekDays = getWeekDays(monday);

  const perDay = weekDays.map((d) => {
    const ds = dateStr(d);
    const isToday = ds === todayStr;
    const doneTasks = allTasks.filter((tk) => {
      if (tk.status !== 'done') return false;
      return tk.scheduled_date === ds;
    });
    const dayEvents = allEvents.filter((ev) => ev.event_date === ds);
    const done = doneTasks.length;
    const isActive = done > 0 || dayEvents.length > 0;
    return { date: d, done, isToday, tasks: doneTasks, events: dayEvents, isActive };
  });

  const maxDone = Math.max(...perDay.map((d) => d.done), 1);
  const totalDone = perDay.reduce((s, d) => s + d.done, 0);
  const activeDays = perDay.filter((d) => d.isActive).length;
  const todayDone = perDay.find((d) => d.isToday)?.done ?? 0;

  const byCategory = perDay
    .flatMap((d) => d.tasks)
    .reduce<Record<string, number>>((acc, tk) => {
      acc[tk.category] = (acc[tk.category] ?? 0) + 1;
      return acc;
    }, {});
  const catEntries = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(...catEntries.map((e) => e[1]), 1);

  const weekLabel = `${dayNumMonthShortFmt.format(weekDays[0])} - ${dayNumMonthShortFmt.format(weekDays[6])}`;
  const selectedDayData = selectedDay !== null ? perDay[selectedDay] : null;

  // === MONTH VIEW ===
  const now = new Date();
  const monthDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const monthYear = monthDate.getFullYear();
  const monthMonth = monthDate.getMonth();
  const daysInMonth = new Date(monthYear, monthMonth + 1, 0).getDate();
  const firstDayOfMonth = new Date(monthYear, monthMonth, 1).getDay();

  const monthCells: (number | null)[] = [];
  for (let i = 0; i < firstDayOfMonth; i++) monthCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) monthCells.push(d);
  while (monthCells.length % 7 !== 0) monthCells.push(null);

  const monthDayData = Array.from({ length: daysInMonth }, (_, i) => {
    const d = new Date(monthYear, monthMonth, i + 1);
    const ds = dateStr(d);
    const isToday = ds === todayStr;
    const doneTasks = allTasks.filter((tk) => {
      if (tk.status !== 'done') return false;
      return tk.scheduled_date === ds;
    });
    const dayEvents = allEvents.filter((ev) => ev.event_date === ds);
    const done = doneTasks.length;
    const isActive = done > 0 || dayEvents.length > 0;
    const isPast = ds < todayStr;
    const isFuture = ds > todayStr;
    const intensity = isActive ? Math.min(1, (done + dayEvents.length) / 5) : 0;
    return { day: i + 1, date: d, done, total: done, isActive, isToday, isPast, isFuture, dayTasks: doneTasks, dayEvents, intensity };
  });

  const monthDoneTasks = monthDayData.reduce((s, d) => s + d.done, 0);
  const monthActiveDays = monthDayData.filter((d) => d.isActive).length;
  const monthTodayDone = monthDayData.find((d) => d.isToday)?.done ?? 0;

  // === YEAR VIEW ===
  const yearValue = now.getFullYear() + yearOffset;
  const yearData = Array.from({ length: 12 }, (_, m) => {
    const daysInM = new Date(yearValue, m + 1, 0).getDate();
    let doneTasks = 0;
    let activeDaysCount = 0;
    for (let d = 1; d <= daysInM; d++) {
      const date = new Date(yearValue, m, d);
      const ds = dateStr(date);
      const dayDone = allTasks.filter((tk) => {
        if (tk.status !== 'done') return false;
        return tk.scheduled_date === ds;
      });
      const dayHasEvent = allEvents.some((ev) => ev.event_date === ds);
      if (dayDone.length > 0 || dayHasEvent) {
        doneTasks += dayDone.length;
        activeDaysCount++;
      }
    }
    return { month: m, totalTasks: doneTasks, activeDays: activeDaysCount };
  });

  const yearTotalTasks = yearData.reduce((s, m) => s + m.totalTasks, 0);
  const yearActiveDays = yearData.reduce((s, m) => s + m.activeDays, 0);
  const maxMonthTasks = Math.max(...yearData.map((m) => m.totalTasks), 1);

  const handleViewChange = (mode: ViewMode) => {
    setViewMode(mode);
    setSelectedDay(null);
  };

  const monthName = monthLongFmt.format(monthDate);

  return (
    <div className="min-h-screen transition-colors p-4 md:p-8">
      {/* Page header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/25">
            <BarChart3 className="w-5 h-5 text-white" />
          </div>
          {t('stats.title')}
        </h1>
        <p className="text-sm text-slate-500 mt-1.5 ml-12">{t('stats.sub')}</p>
      </div>

      {/* View mode tabs */}
      <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 rounded-xl p-1 mb-6 max-w-xs">
        {([
          { key: 'week' as const, label: t('stats.week') },
          { key: 'month' as const, label: t('stats.month') },
          { key: 'year' as const, label: t('stats.year') },
        ]).map((tabItem) => (
          <button
            key={tabItem.key}
            onClick={() => handleViewChange(tabItem.key)}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${viewMode === tabItem.key ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
          >
            {tabItem.label}
          </button>
        ))}
      </div>

        {loading ? (
          <div className="text-center py-12 text-slate-400 animate-pulse">{t('common.loading')}</div>
        ) : viewMode === 'week' ? (
          <>
            {/* Week navigation */}
            <div className="flex items-center justify-between mb-5">
              <button onClick={() => { setWeekOffset(weekOffset - 1); setSelectedDay(null); }} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">{weekLabel}</span>
              <button onClick={() => { setWeekOffset(weekOffset + 1); setSelectedDay(null); }} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Summary cards */}
            <div className="grid grid-cols-4 gap-3 mb-6">
              <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
                <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/30 mx-auto mb-2 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5 text-blue-600" />
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white">{totalDone}</div>
                <div className="text-[10px] text-slate-500">{t('stats.tasksDone')}</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
                <div className="w-9 h-9 rounded-full bg-orange-100 dark:bg-orange-900/30 mx-auto mb-2 flex items-center justify-center">
                  <Flame className="w-5 h-5 text-orange-600" />
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white">{activeDays}</div>
                <div className="text-[10px] text-slate-500">{t('stats.activeDays')}</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
                <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/30 mx-auto mb-2 flex items-center justify-center">
                  <Target className="w-5 h-5 text-emerald-600" />
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white">{todayDone}</div>
                <div className="text-[10px] text-slate-500">{t('stats.today')}</div>
              </div>
              <div className="bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/30 dark:to-amber-950/30 rounded-xl p-3 text-center border border-orange-200/50 dark:border-orange-900/30">
                <div className="w-9 h-9 rounded-full bg-orange-100 dark:bg-orange-900/40 mx-auto mb-2 flex items-center justify-center">
                  <Flame className="w-5 h-5 text-orange-500" />
                </div>
                <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">{streak?.current ?? 0}</div>
                <div className="text-[10px] text-orange-500/70 font-medium">{t('streak.current')}</div>
              </div>
            </div>

            {/* Best streak badge */}
            {streak && streak.best > 0 && (
              <div className="mb-6 flex items-center gap-3 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 rounded-2xl p-4 border border-amber-200/50 dark:border-amber-900/30">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white flex-shrink-0 shadow-lg shadow-orange-500/20">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-slate-900 dark:text-white text-sm">{t('streak.best')}: {streak.best} {streak.best === 1 ? t('streak.day') : t('streak.days')}</p>
                  <p className="text-xs text-slate-500">{t('streak.freezesAvailable')}: {streak.freezesAvailable}</p>
                </div>
              </div>
            )}

            {/* Per-day bar chart */}
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-900/40 sm:p-5">
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">{t('stats.perDay')}</h3>
                  <p className="mt-1 text-[11px] text-slate-400">{totalDone} {t('stats.tasksUnit').toLowerCase()} · {activeDays} {t('stats.activeDays').toLowerCase()}</p>
                </div>
                <div className="rounded-lg bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
                  {maxDone} {t('stats.tasksUnit').toLowerCase()}
                </div>
              </div>

              <div className="grid grid-cols-7 items-end gap-1.5 sm:gap-3">
                {perDay.map((d, i) => {
                  const barHeight = d.done > 0 ? Math.max(10, (d.done / maxDone) * 100) : 0;
                  const isSelected = selectedDay === i;
                  const completion = maxDone > 0 ? Math.round((d.done / maxDone) * 100) : 0;
                  return (
                    <button
                      key={i}
                      onClick={() => setSelectedDay(isSelected ? null : i)}
                      aria-label={`${dayLongFmt.format(d.date)}: ${d.done}`}
                      className={`group flex min-w-0 flex-col items-center gap-2 rounded-xl px-1.5 py-2 transition-all duration-200 ${isSelected ? 'bg-blue-50 ring-1 ring-blue-200 dark:bg-blue-950/40 dark:ring-blue-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'}`}
                    >
                      <span className={`text-xs font-bold ${d.done > 0 ? 'text-slate-700 dark:text-slate-200' : 'text-slate-300 dark:text-slate-600'}`}>
                        {d.done}
                      </span>
                      <div className="relative h-32 w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800 sm:h-40">
                        <div className="absolute inset-x-0 bottom-0 rounded-xl bg-gradient-to-t from-blue-600 via-blue-500 to-emerald-400 transition-all duration-700 ease-out group-hover:brightness-110" style={{ height: `${barHeight}%` }} />
                        {d.done > 0 && <span className="absolute inset-x-0 bottom-2 text-center text-[9px] font-bold text-white/90">{completion}%</span>}
                      </div>
                      <span className={`text-[10px] capitalize ${d.isToday ? 'font-bold text-blue-600 dark:text-blue-400' : 'text-slate-400'}`}>
                        {dayShortFmt.format(d.date)}
                      </span>
                      {d.isToday && <span className="h-1 w-1 rounded-full bg-blue-500" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected day details */}
            {selectedDayData && (
              <div className="mt-4 mb-6 bg-slate-50 dark:bg-slate-800 rounded-2xl p-4">
                <h4 className="font-semibold text-slate-900 dark:text-white text-sm mb-3">
                  {dayLongFmt.format(selectedDayData.date)} {selectedDayData.date.getDate()}
                </h4>
                {selectedDayData.tasks.length === 0 && selectedDayData.events.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-4">{t('stats.noTasksDay')}</p>
                ) : (
                  <div className="space-y-2">
                    {selectedDayData.tasks.map((tk) => (
                      <div key={tk.id} className="flex items-center gap-2 text-sm">
                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: catColor(tk.category) }} />
                        <span className="flex-1 truncate text-slate-700 dark:text-slate-300">{tk.title}</span>
                        <span className="text-xs text-slate-400">{tk.scheduled_time}</span>
                        <span className="text-emerald-500 text-xs">✓</span>
                      </div>
                    ))}
                    {selectedDayData.events.map((ev) => (
                      <div key={ev.id} className="flex items-center gap-2 text-sm">
                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: ev.color ?? '#db2777' }} />
                        <span className="flex-1 truncate text-slate-700 dark:text-slate-300">{ev.emoji} {ev.title}</span>
                        <span className="text-xs text-rose-400">{t('nav.calendar')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Category breakdown */}
            {catEntries.length > 0 && (
              <>
                <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-3">{t('stats.whatMost')}</h3>
                <div className="space-y-2.5 mb-4">
                  {catEntries.map(([cat, count]) => (
                    <div key={cat} className="flex items-center gap-3">
                      <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: catColor(cat) }} />
                      <span className="text-sm text-slate-600 dark:text-slate-300 w-20">{catLabel(cat)}</span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(count / maxCat) * 100}%`, backgroundColor: catColor(cat) }} />
                      </div>
                      <span className="text-xs font-semibold text-slate-500 w-6 text-right">{count}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {totalDone === 0 && activeDays === 0 && (
              <div className="text-center py-8 text-slate-400 text-sm">{t('stats.noTasksWeek')}</div>
            )}
          </>
        ) : viewMode === 'month' ? (
          <>
            {/* Month navigation */}
            <div className="flex items-center justify-between mb-5">
              <button onClick={() => setMonthOffset(monthOffset - 1)} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">{monthName} {monthYear}</span>
              <button onClick={() => setMonthOffset(monthOffset + 1)} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Month summary cards */}
            <div className="grid grid-cols-3 gap-3 mb-6">
              <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
                <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/30 mx-auto mb-2 flex items-center justify-center">
                  <CalendarDays className="w-5 h-5 text-blue-600" />
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white">{monthActiveDays}</div>
                <div className="text-[10px] text-slate-500">{t('stats.monthActiveDays')}</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
                <div className="w-9 h-9 rounded-full bg-orange-100 dark:bg-orange-900/30 mx-auto mb-2 flex items-center justify-center">
                  <Flame className="w-5 h-5 text-orange-600" />
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white">{monthDoneTasks}</div>
                <div className="text-[10px] text-slate-500">{t('stats.tasksDone')}</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
                <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/30 mx-auto mb-2 flex items-center justify-center">
                  <Target className="w-5 h-5 text-emerald-600" />
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white">{monthTodayDone}</div>
                <div className="text-[10px] text-slate-500">{t('stats.today')}</div>
              </div>
            </div>

            {/* Month heatmap grid */}
            <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-3">{t('stats.tasksIn', { month: monthName })}</h3>
            <div className="bg-slate-50 dark:bg-slate-800 rounded-2xl p-3 mb-4">
              <div className="grid grid-cols-7 gap-1 mb-2">
                {[0, 1, 2, 3, 4, 5, 6].map((di) => {
                  const d = new Date(2024, 0, 7 + di);
                  return <div key={di} className="text-center text-[10px] font-semibold text-slate-400 py-1">{dayShortFmt.format(d)}</div>;
                })}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthCells.map((day, i) => {
                  if (day === null) return <div key={i} className="aspect-square" />;
                  const dd = monthDayData[day - 1];
                  const ds = dateStr(dd.date);
                  const isToday = ds === todayStr;
                  const hasActivity = dd.isActive;
                  const isFuture = dd.isFuture;
                  let bg = '';
                  if (hasActivity) {
                    const opacity = isToday ? Math.max(0.3, dd.done / Math.max(dd.total, 1)) : 0.15 + dd.intensity * 0.7;
                    bg = `rgba(47, 111, 237, ${opacity})`;
                  }
                  return (
                    <div
                      key={i}
                      className={`aspect-square rounded-lg flex flex-col items-center justify-center text-[10px] transition relative ${isToday ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-800' : ''} ${!hasActivity && !isFuture ? 'bg-white dark:bg-slate-700' : ''} ${isFuture && !hasActivity ? 'bg-white/30 dark:bg-slate-700/30' : ''}`}
                      style={{ backgroundColor: bg || undefined }}
                      title={`${day} ${monthName} - ${dd.done} ${t('stats.tasksUnit').toLowerCase()}${dd.dayEvents.length > 0 ? ` + ${dd.dayEvents.length} ${t('nav.calendar').toLowerCase()}` : ''}`}
                    >
                      <span className={`font-medium ${hasActivity && (isToday || dd.isPast) ? 'text-white' : 'text-slate-400'}`}>{day}</span>
                      {hasActivity && <span className={`text-[8px] ${isToday || dd.isPast ? 'text-white/80' : 'text-slate-400'}`}>{dd.done > 0 ? dd.done : ''}{dd.dayEvents.length > 0 ? '★' : ''}</span>}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Legend */}
            <div className="flex items-center justify-center gap-2 mb-6">
              <span className="text-[10px] text-slate-400">{t('stats.legendLess')}</span>
              <div className="flex gap-1">
                {[0.15, 0.35, 0.55, 0.75, 0.95].map((o) => (
                  <div key={o} className="w-4 h-4 rounded" style={{ backgroundColor: `rgba(47, 111, 237, ${o})` }} />
                ))}
              </div>
              <span className="text-[10px] text-slate-400">{t('stats.legendMore')}</span>
            </div>

            {monthDoneTasks === 0 && monthActiveDays === 0 && (
              <div className="text-center py-8 text-slate-400 text-sm">{t('stats.noTasksMonth')}</div>
            )}
          </>
        ) : (
          <>
            {/* Year navigation */}
            <div className="flex items-center justify-between mb-5">
              <button onClick={() => setYearOffset(yearOffset - 1)} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">{yearValue}</span>
              <button onClick={() => setYearOffset(yearOffset + 1)} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Year summary cards */}
            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 text-center">
                <div className="w-10 h-10 rounded-full bg-orange-100 dark:bg-orange-900/30 mx-auto mb-2 flex items-center justify-center">
                  <Flame className="w-5 h-5 text-orange-600" />
                </div>
                <div className="text-3xl font-bold text-slate-900 dark:text-white">{yearTotalTasks}</div>
                <div className="text-xs text-slate-500">{t('stats.tasksInYear', { year: yearValue })}</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 text-center">
                <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900/30 mx-auto mb-2 flex items-center justify-center">
                  <Calendar className="w-5 h-5 text-emerald-600" />
                </div>
                <div className="text-3xl font-bold text-slate-900 dark:text-white">{yearActiveDays}</div>
                <div className="text-xs text-slate-500">{t('stats.activeDays')}</div>
              </div>
            </div>

            {/* Monthly bar chart */}
            <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-3">{t('stats.perMonth')}</h3>
            <div className="flex items-end justify-between gap-1.5 mb-2 h-40">
              {yearData.map((m, i) => {
                const barHeight = m.totalTasks > 0 ? (m.totalTasks / maxMonthTasks) * 100 : 0;
                const isCurrentMonth = m.month === now.getMonth() && yearValue === now.getFullYear();
                return (
                  <div key={i} className="flex flex-col items-center gap-1.5 flex-1">
                    <div className="text-[8px] font-semibold text-slate-500">{m.totalTasks > 0 ? m.totalTasks : ''}</div>
                    <div className="relative w-full h-28 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-hidden flex items-end">
                      <div
                        className="absolute bottom-0 left-0 right-0 rounded-lg transition-all duration-500"
                        style={{
                          height: `${barHeight}%`,
                          background: isCurrentMonth ? 'linear-gradient(to top, #2f6fed, #059669)' : '#93c5fd',
                        }}
                      />
                    </div>
                    <div className={`text-[9px] ${isCurrentMonth ? 'font-bold text-blue-500' : 'text-slate-400'}`}>{monthShortFmt.format(new Date(yearValue, m.month, 15))}</div>
                  </div>
                );
              })}
            </div>

            {/* Active days per month */}
            <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-3 mt-6">{t('stats.activePerMonth')}</h3>
            <div className="space-y-2 mb-4">
              {yearData.map((m, i) => {
                const maxDays = new Date(yearValue, m.month + 1, 0).getDate();
                const pct = maxDays > 0 ? (m.activeDays / maxDays) * 100 : 0;
                const isCurrentMonth = m.month === now.getMonth() && yearValue === now.getFullYear();
                return (
                  <div key={i} className="flex items-center gap-3">
                    <span className={`text-xs w-10 ${isCurrentMonth ? 'font-bold text-blue-500' : 'text-slate-500'}`}>{monthShortFmt.format(new Date(yearValue, m.month, 15))}</span>
                    <div className="flex-1 h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${pct}%`, backgroundColor: isCurrentMonth ? '#2f6fed' : '#93c5fd' }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-slate-500 w-12 text-right">{m.activeDays}/{maxDays}</span>
                  </div>
                );
              })}
            </div>

            {yearTotalTasks === 0 && yearActiveDays === 0 && (
              <div className="text-center py-8 text-slate-400 text-sm">{t('stats.noTasksYear')}</div>
            )}
          </>
        )}
    </div>
  );
}
