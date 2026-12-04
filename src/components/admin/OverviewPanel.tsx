import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3, Clock3, Inbox, ShieldCheck, TrendingUp, Users, Activity, Target, CalendarDays, Gauge,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import type { AdminUser, ContactMessage } from '@/components/AdminDashboard';

interface AnalyticsData {
  task_completion: { total: number; done: number; pending: number; in_progress: number; skipped: number };
  daily_tasks: { date: string; label: string; total: number; done: number }[];
  user_activity: { total: number; active_1d: number; active_7d: number; inactive: number };
  retention: { dau: number; wau: number; mau: number };
}

interface Props {
  users: AdminUser[];
  messages: ContactMessage[];
  onlineCount: number;
}

const TYPE_COLORS: Record<string, string> = {
  student: '#3b82f6',
  freelancer: '#06b6d4',
  employee: '#10b981',
  other: '#f59e0b',
};

const TYPE_ORDER = ['student', 'freelancer', 'employee', 'other'];

export default function OverviewPanel({ users, messages, onlineCount }: Props) {
  const { t } = useI18n();
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc('admin_get_analytics');
      if (data) setAnalytics(data as AnalyticsData);
    })();
  }, []);
  const newMessages = messages.filter((m) => m.status === 'new').length;
  const resolvedMessages = messages.filter((m) => m.status === 'resolved').length;
  const inProgressMessages = messages.filter((m) => m.status === 'in_progress').length;
  const suspendedCount = users.filter((u) => u.is_suspended).length;
  const staffCount = users.filter((u) => u.is_staff).length;

  const recentUsers = useMemo(() => users.slice(0, 5), [users]);
  const recentMessages = useMemo(() => messages.slice(0, 5), [messages]);

  const typeBreakdown = useMemo(() => {
    const map: Record<string, number> = { student: 0, freelancer: 0, employee: 0, other: 0 };
    for (const u of users) {
      const key = u.user_type in map ? u.user_type : 'other';
      map[key]++;
    }
    return TYPE_ORDER.map((k) => ({ type: k, count: map[k] }));
  }, [users]);

  const totalUsers = users.length || 1;

  const signupData = useMemo(() => {
    const days: { label: string; count: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const next = new Date(d);
      next.setDate(next.getDate() + 1);
      const count = users.filter((u) => {
        const created = new Date(u.created_at);
        return created >= d && created < next;
      }).length;
      days.push({
        label: d.toLocaleDateString(undefined, { weekday: 'short' }),
        count,
      });
    }
    return days;
  }, [users]);

  const maxSignup = Math.max(1, ...signupData.map((d) => d.count));

  const msgStatusData = [
    { key: 'new', count: newMessages, color: '#3b82f6' },
    { key: 'in_progress', count: inProgressMessages, color: '#f59e0b' },
    { key: 'resolved', count: resolvedMessages, color: '#10b981' },
  ];
  const maxMsgStatus = Math.max(1, ...msgStatusData.map((d) => d.count));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard icon={Users} label={t('admin.totalUsers')} value={users.length} color="blue" />
        <MetricCard icon={TrendingUp} label={t('admin.onlineNow')} value={onlineCount} color="emerald" />
        <MetricCard icon={ShieldCheck} label={t('admin.staffMembers')} value={staffCount} color="amber" />
        <MetricCard icon={BarChart3} label={t('admin.suspended')} value={suspendedCount} color="red" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MetricCard icon={Inbox} label={t('admin.newTickets')} value={newMessages} color="blue" />
        <MetricCard icon={Clock3} label={t('admin.inProgress')} value={inProgressMessages} color="amber" />
        <MetricCard icon={ShieldCheck} label={t('admin.resolved')} value={resolvedMessages} color="emerald" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* User type donut */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-extrabold text-slate-900 dark:text-white">{t('admin.chartUserTypes')}</h3>
          <div className="flex items-center gap-5">
            <Donut data={typeBreakdown} total={totalUsers} />
            <div className="flex-1 space-y-2">
              {typeBreakdown.map((item) => (
                <div key={item.type} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: TYPE_COLORS[item.type] }} />
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex-1">{t(`type.${item.type}`)}</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{item.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Ticket status bars */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-extrabold text-slate-900 dark:text-white">{t('admin.chartMsgStatus')}</h3>
          <div className="space-y-4">
            {msgStatusData.map((item) => (
              <div key={item.key}>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {item.key === 'new' ? t('admin.statusNew') : item.key === 'in_progress' ? t('admin.statusInProgress') : t('admin.statusResolved')}
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{item.count}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{ width: `${(item.count / maxMsgStatus) * 100}%`, backgroundColor: item.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Signups bar chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-extrabold text-slate-900 dark:text-white">{t('admin.chartSignups')}</h3>
          <div className="flex items-end justify-between gap-2 h-32">
            {signupData.map((d, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">{d.count > 0 ? d.count : ''}</span>
                <div className="flex w-full items-end justify-center" style={{ height: '70px' }}>
                  <div
                    className="w-full max-w-[28px] rounded-t-md bg-gradient-to-t from-blue-500 to-cyan-400 transition-all duration-700 ease-out"
                    style={{ height: `${(d.count / maxSignup) * 100}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-400">{d.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Analytics row */}
      {analytics && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Task completion donut */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2">
              <Target className="h-4 w-4 text-blue-500" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{t('admin.analyticsTaskCompletion')}</h3>
            </div>
            <div className="flex items-center gap-5">
              <TaskCompletionDonut data={analytics.task_completion} />
              <div className="flex-1 space-y-2">
                {[
                  { key: 'done', label: t('admin.detailDone'), color: '#10b981' },
                  { key: 'pending', label: t('admin.detailPending'), color: '#f59e0b' },
                  { key: 'in_progress', label: t('admin.detailInProgress'), color: '#3b82f6' },
                  { key: 'skipped', label: t('admin.detailSkipped'), color: '#94a3b8' },
                ].map((item) => (
                  <div key={item.key} className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex-1">{item.label}</span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{analytics.task_completion[item.key as keyof typeof analytics.task_completion]}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Daily tasks stacked bars */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-emerald-500" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{t('admin.analyticsDailyTasks')}</h3>
            </div>
            <DailyTasksChart data={analytics.daily_tasks} />
          </div>

          {/* User activity bars */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2">
              <Activity className="h-4 w-4 text-blue-500" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{t('admin.analyticsUserActivity')}</h3>
            </div>
            <div className="space-y-4">
              {[
                { key: 'active_1d', label: t('admin.analyticsActive1d'), color: '#10b981' },
                { key: 'active_7d', label: t('admin.analyticsActive7d'), color: '#3b82f6' },
                { key: 'inactive', label: t('admin.analyticsInactive'), color: '#94a3b8' },
              ].map((item) => {
                const val = analytics.user_activity[item.key as keyof typeof analytics.user_activity];
                const maxVal = Math.max(1, analytics.user_activity.total);
                return (
                  <div key={item.key}>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{item.label}</span>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{val}</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-full rounded-full transition-all duration-700 ease-out" style={{ width: `${(val / maxVal) * 100}%`, backgroundColor: item.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Retention DAU/WAU/MAU */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2">
              <Gauge className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{t('admin.analyticsRetention')}</h3>
            </div>
            <div className="space-y-3">
              {[
                { key: 'dau', label: t('admin.analyticsDau'), color: '#10b981' },
                { key: 'wau', label: t('admin.analyticsWau'), color: '#3b82f6' },
                { key: 'mau', label: t('admin.analyticsMau'), color: '#f59e0b' },
              ].map((item) => {
                const val = analytics.retention[item.key as keyof typeof analytics.retention];
                const maxVal = Math.max(1, analytics.retention.mau);
                return (
                  <div key={item.key} className="flex items-center gap-3">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex-1">{item.label}</span>
                    <span className="text-xl font-extrabold text-slate-900 dark:text-white">{val}</span>
                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-full rounded-full transition-all duration-700 ease-out" style={{ width: `${(val / maxVal) * 100}%`, backgroundColor: item.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-extrabold text-slate-900 dark:text-white">{t('admin.recentUsers')}</h3>
          <div className="space-y-3">
            {recentUsers.length === 0 ? (
              <p className="text-sm text-slate-400">{t('admin.noUsers')}</p>
            ) : recentUsers.map((u) => (
              <div key={u.id} className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-400 to-cyan-500 text-xs font-bold text-white">
                  {(u.display_name || u.email || '?').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800 dark:text-white">
                    {u.display_name || u.email?.split('@')[0] || t('admin.unknown')}
                  </p>
                  <p className="truncate text-xs text-slate-400">{u.email}</p>
                </div>
                {u.is_suspended && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[9px] font-bold text-red-600">{t('admin.badgeSuspended')}</span>}
                {u.is_staff && !u.is_suspended && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-bold text-amber-600">{t('admin.badgeStaff')}</span>}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-extrabold text-slate-900 dark:text-white">{t('admin.recentMessages')}</h3>
          <div className="space-y-3">
            {recentMessages.length === 0 ? (
              <p className="text-sm text-slate-400">{t('admin.noMessages')}</p>
            ) : recentMessages.map((m) => (
              <div key={m.id} className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
                  <Inbox className="h-4 w-4 text-slate-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800 dark:text-white">{m.subject}</p>
                  <p className="truncate text-xs text-slate-400">{m.name} · {new Date(m.created_at).toLocaleDateString()}</p>
                </div>
                <StatusDot status={m.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Donut({ data, total }: { data: { type: string; count: number }[]; total: number }) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="relative h-[96px] w-[96px] flex-shrink-0">
      <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90">
        <circle cx="48" cy="48" r={radius} fill="none" strokeWidth="12" className="stroke-slate-100 dark:stroke-slate-800" />
        {data.map((item, i) => {
          if (item.count === 0) return null;
          const fraction = item.count / total;
          const dash = fraction * circumference;
          const seg = (
            <circle
              key={i}
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              strokeWidth="12"
              stroke={TYPE_COLORS[item.type]}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              strokeLinecap="round"
            />
          );
          offset += dash;
          return seg;
        })}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-lg font-extrabold text-slate-900 dark:text-white">{total}</span>
      </div>
    </div>
  );
}

function MetricCard({ icon: Icon, label, value, color }: { icon: typeof Users; label: string; value: number; color: 'blue' | 'emerald' | 'amber' | 'red' }) {
  const colorMap = {
    blue: 'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400',
    red: 'bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400',
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${colorMap[color]}`}>
        <Icon className="h-5 w-5" />
      </div>
      <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{value}</p>
      <p className="text-xs font-semibold text-slate-400">{label}</p>
    </div>
  );
}

function StatusDot({ status }: { status: string }) {
  const color = status === 'new' ? 'bg-blue-500' : status === 'in_progress' ? 'bg-amber-500' : 'bg-emerald-500';
  return <span className={`h-2 w-2 rounded-full ${color}`} />;
}

function TaskCompletionDonut({ data }: { data: { total: number; done: number; pending: number; in_progress: number; skipped: number } }) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const total = data.total || 1;
  const segments = [
    { value: data.done, color: '#10b981' },
    { value: data.pending, color: '#f59e0b' },
    { value: data.in_progress, color: '#3b82f6' },
    { value: data.skipped, color: '#94a3b8' },
  ];
  let offset = 0;
  return (
    <div className="relative h-[96px] w-[96px] flex-shrink-0">
      <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90">
        <circle cx="48" cy="48" r={radius} fill="none" strokeWidth="12" className="stroke-slate-100 dark:stroke-slate-800" />
        {segments.map((seg, i) => {
          if (seg.value === 0) return null;
          const fraction = seg.value / total;
          const dash = fraction * circumference;
          const el = (
            <circle
              key={i}
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              strokeWidth="12"
              stroke={seg.color}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              strokeLinecap="round"
            />
          );
          offset += dash;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-lg font-extrabold text-slate-900 dark:text-white">{data.total}</span>
      </div>
    </div>
  );
}

function DailyTasksChart({ data }: { data: { date: string; label: string; total: number; done: number }[] }) {
  const maxTotal = Math.max(1, ...data.map((d) => d.total));
  return (
    <div className="flex items-end justify-between gap-2 h-32">
      {data.map((d, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">{d.total > 0 ? d.total : ''}</span>
          <div className="flex w-full items-end justify-center" style={{ height: '70px' }}>
            {d.total > 0 ? (
              <div className="relative w-full max-w-[28px] rounded-t-md overflow-hidden" style={{ height: `${(d.total / maxTotal) * 100}%` }}>
                <div className="absolute bottom-0 w-full bg-emerald-500 transition-all duration-700 ease-out" style={{ height: `${d.total > 0 ? (d.done / d.total) * 100 : 0}%` }} />
                <div className="absolute inset-0 bg-blue-200 dark:bg-blue-900/40" />
              </div>
            ) : (
              <div className="w-full max-w-[28px] h-1 rounded bg-slate-100 dark:bg-slate-800" />
            )}
          </div>
          <span className="text-[10px] text-slate-400">{d.label}</span>
        </div>
      ))}
    </div>
  );
}
