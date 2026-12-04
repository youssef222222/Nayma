import { useEffect, useState } from 'react';
import {
  X, Mail, Phone, Calendar, Clock, CheckCircle2, Circle, ListTodo, Bell,
  TrendingUp, Shield, Flame, Eye, EyeOff,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';
import type { AdminUser } from '@/components/AdminDashboard';

interface UserDetail {
  profile: {
    id: string;
    email: string;
    display_name: string | null;
    phone: string | null;
    user_type: string;
    is_staff: boolean;
    is_super_admin: boolean;
    is_suspended: boolean;
    suspended_at: string | null;
    last_seen_at: string | null;
    created_at: string;
    notifications_enabled: boolean;
    avatar_url: string | null;
    banner_url: string | null;
    streak_freezes_granted: number;
    best_streak: number;
  };
  task_stats: {
    total: number; done: number; pending: number; in_progress: number; skipped: number;
    fixed_count: number; flexible_count: number;
  };
  reminder_stats: {
    total: number; active: number; completed: number; habit_count: number; total_amount: number;
  };
  event_count: number;
  payment_stats: { total_payments: number; total_amount: number };
  recent_tasks: { title: string; status: string; category: string; scheduled_date: string | null; is_fixed: boolean; created_at: string }[];
  recent_reminders: { title: string; category: string; due_date: string; is_completed: boolean; is_habit: boolean; amount: number | null; created_at: string }[];
}

interface Props {
  user: AdminUser;
  onClose: () => void;
}

export default function UserDetailDrawer({ user, onClose }: Props) {
  const { t } = useI18n();
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError('');
      const { data, error: rpcError } = await supabase.rpc('admin_get_user_detail', { p_target: user.id });
      if (rpcError) {
        setError(rpcError.message);
      } else if (data) {
        setDetail(data as UserDetail);
      }
      setLoading(false);
    })();
  }, [user.id]);

  const profile = detail?.profile;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <div
        className="w-full max-w-md h-full bg-white dark:bg-slate-900 shadow-2xl overflow-y-auto"
        style={{ animation: 'slideInRight 0.25s ease-out' }}
        onClick={(e) => e.stopPropagation()}
      >
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-slate-200 border-t-blue-500" />
          </div>
        ) : error ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-sm text-red-500">{error}</p>
            <button onClick={onClose} className="text-sm font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
              {t('common.close')}
            </button>
          </div>
        ) : profile ? (
          <>
            <div className="relative">
              <div className="relative h-32 overflow-hidden bg-gradient-to-br from-blue-600 via-blue-500 to-teal-500">
                {profile.banner_url && (
                  <img src={profile.banner_url} alt="" className="h-full w-full object-cover" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/30 to-transparent" />
                <button
                  onClick={onClose}
                  aria-label={t('common.close')}
                  className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950/30 text-white backdrop-blur-sm transition hover:bg-slate-950/50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="relative px-5 pb-5">
                <div className="-mt-11 flex items-end gap-3">
                  <div className="relative flex h-[88px] w-[88px] shrink-0 items-center justify-center overflow-hidden rounded-3xl border-4 border-white bg-gradient-to-br from-blue-500 to-teal-500 text-3xl font-extrabold text-white shadow-lg dark:border-slate-900">
                    {profile.avatar_url ? (
                      <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      (profile.display_name || profile.email || '?').charAt(0).toUpperCase()
                    )}
                    {profile.last_seen_at && Date.now() - new Date(profile.last_seen_at).getTime() < 120000 && (
                      <span className="absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-white bg-emerald-400 dark:border-slate-900" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 pb-1.5">
                    <h2 className="truncate text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                      {profile.display_name || profile.email?.split('@')[0]}
                    </h2>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{profile.email}</p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  <Badge color="blue">{t(`type.${profile.user_type}`)}</Badge>
                  {profile.is_super_admin && <Badge color="indigo">{t('admin.badgeSuperAdmin')}</Badge>}
                  {profile.is_staff && !profile.is_super_admin && <Badge color="amber">{t('admin.badgeStaff')}</Badge>}
                  {profile.is_suspended && <Badge color="red">{t('admin.badgeSuspended')}</Badge>}
                </div>
              </div>
            </div>

            {/* Contact info */}
            <div className="px-5 mt-4 space-y-2">
              <InfoRow icon={Mail} label={t('admin.detailEmail')} value={profile.email} />
              <InfoRow icon={Phone} label={t('admin.detailPhone')} value={profile.phone || '—'} />
              <InfoRow icon={Clock} label={t('admin.detailJoined')} value={new Date(profile.created_at).toLocaleDateString()} />
              <InfoRow
                icon={profile.last_seen_at ? (Date.now() - new Date(profile.last_seen_at).getTime() < 120000 ? TrendingUp : Clock) : Clock}
                label={t('admin.detailLastSeen')}
                value={profile.last_seen_at
                  ? (Date.now() - new Date(profile.last_seen_at).getTime() < 120000
                    ? t('admin.onlineNowLabel')
                    : new Date(profile.last_seen_at).toLocaleString())
                  : t('admin.never')}
              />
              <InfoRow icon={Flame} label={t('admin.detailBestStreak')} value={String(profile.best_streak ?? 0)} />
              <InfoRow icon={Shield} label={t('admin.detailUserType')} value={t(`type.${profile.user_type}`)} />
              <InfoRow
                icon={profile.notifications_enabled ? Eye : EyeOff}
                label={t('admin.detailNotifications')}
                value={profile.notifications_enabled ? t('admin.detailNotifOn') : t('admin.detailNotifOff')}
              />
            </div>

            {/* Stats grid */}
            <div className="px-5 mt-5">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-400 mb-3">{t('admin.detailOverview')}</h3>
              <div className="grid grid-cols-3 gap-2">
                <StatCard icon={ListTodo} label={t('admin.detailTasks')} value={detail!.task_stats.total} color="blue" />
                <StatCard icon={Bell} label={t('admin.detailReminders')} value={detail!.reminder_stats.total} color="amber" />
                <StatCard icon={Calendar} label={t('admin.detailEvents')} value={detail!.event_count} color="emerald" />
              </div>
            </div>

            {/* Task breakdown */}
            <div className="px-5 mt-5">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-400 mb-3">{t('admin.detailTaskBreakdown')}</h3>
              <div className="grid grid-cols-2 gap-2">
                <MiniStat label={t('admin.detailDone')} value={detail!.task_stats.done} color="emerald" />
                <MiniStat label={t('admin.detailPending')} value={detail!.task_stats.pending} color="amber" />
                <MiniStat label={t('admin.detailInProgress')} value={detail!.task_stats.in_progress} color="blue" />
                <MiniStat label={t('admin.detailSkipped')} value={detail!.task_stats.skipped} color="slate" />
              </div>
            </div>

            {/* Payment summary */}
            {(detail!.payment_stats.total_payments > 0 || detail!.reminder_stats.total_amount > 0) && (
              <div className="px-5 mt-5">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-400 mb-3">{t('admin.detailPayments')}</h3>
                <div className="grid grid-cols-2 gap-2">
                  <MiniStat label={t('admin.detailPaymentCount')} value={detail!.payment_stats.total_payments} color="blue" />
                  <MiniStat label={t('admin.detailPaymentTotal')} value={detail!.payment_stats.total_amount} color="emerald" />
                </div>
              </div>
            )}

            {/* Recent tasks */}
            {detail!.recent_tasks.length > 0 && (
              <div className="px-5 mt-5">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-400 mb-3">{t('admin.detailRecentTasks')}</h3>
                <div className="space-y-2">
                  {detail!.recent_tasks.map((task, i) => (
                    <div key={i} className="flex items-center gap-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3 py-2">
                      {task.status === 'done' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                      ) : task.status === 'in_progress' ? (
                        <Clock className="h-4 w-4 text-blue-500 flex-shrink-0" />
                      ) : (
                        <Circle className="h-4 w-4 text-slate-300 flex-shrink-0" />
                      )}
                      <span className="text-sm text-slate-700 dark:text-slate-300 truncate flex-1">{task.title}</span>
                      {task.is_fixed && <span className="text-[9px] font-bold text-slate-400">FIXED</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent reminders */}
            {detail!.recent_reminders.length > 0 && (
              <div className="px-5 mt-5 pb-8">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-400 mb-3">{t('admin.detailRecentReminders')}</h3>
                <div className="space-y-2">
                  {detail!.recent_reminders.map((rem, i) => (
                    <div key={i} className="flex items-center gap-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3 py-2">
                      {rem.is_habit ? (
                        <Flame className="h-4 w-4 text-orange-500 flex-shrink-0" />
                      ) : rem.is_completed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                      ) : (
                        <Bell className="h-4 w-4 text-amber-500 flex-shrink-0" />
                      )}
                      <span className="text-sm text-slate-700 dark:text-slate-300 truncate flex-1">{rem.title}</span>
                      <span className="text-[10px] text-slate-400">{new Date(rem.due_date).toLocaleDateString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detail!.recent_tasks.length === 0 && detail!.recent_reminders.length === 0 && (
              <div className="px-5 mt-5 pb-8 text-center text-sm text-slate-400">
                {t('admin.detailNoActivity')}
              </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <Icon className="h-4 w-4 text-slate-400 flex-shrink-0" />
      <span className="text-xs font-semibold text-slate-400 flex-shrink-0">{label}</span>
      <span className="text-sm text-slate-700 dark:text-slate-300 truncate ml-auto text-right">{value}</span>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }: { icon: typeof Mail; label: string; value: number; color: 'blue' | 'emerald' | 'amber' }) {
  const colorMap = {
    blue: 'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400',
  };
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-center">
      <div className={`mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg mx-auto ${colorMap[color]}`}>
        <Icon className="h-4 w-4" />
      </div>
      <p className="text-lg font-extrabold text-slate-900 dark:text-white">{value}</p>
      <p className="text-[9px] uppercase tracking-wider text-slate-400">{label}</p>
    </div>
  );
}

function MiniStat({ label, value, color }: { label: string; value: number; color: 'blue' | 'emerald' | 'amber' | 'slate' }) {
  const colorMap = {
    blue: 'text-blue-600 dark:text-blue-400',
    emerald: 'text-emerald-600 dark:text-emerald-400',
    amber: 'text-amber-600 dark:text-amber-400',
    slate: 'text-slate-500 dark:text-slate-400',
  };
  return (
    <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3 py-2">
      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`text-sm font-extrabold ${colorMap[color]}`}>{value}</span>
    </div>
  );
}

function Badge({ color, children }: { color: 'amber' | 'red' | 'indigo' | 'slate' | 'blue'; children: React.ReactNode }) {
  const colorMap = {
    amber: 'bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400',
    red: 'bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400',
    indigo: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-400',
    slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
    blue: 'bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400',
  };
  return <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${colorMap[color]}`}>{children}</span>;
}
