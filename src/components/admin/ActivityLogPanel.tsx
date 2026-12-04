import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban, CheckCircle2, Trash2, Shield, Pencil, Mail, Clock, RefreshCw, ScrollText, XCircle, UserCog, Download,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';

interface ActivityLogEntry {
  id: string;
  admin_id: string;
  admin_email: string;
  action: string;
  target_id: string | null;
  target_email: string | null;
  detail: string | null;
  created_at: string;
}

const ACTION_ICONS: Record<string, typeof Ban> = {
  suspend: Ban,
  unsuspend: CheckCircle2,
  delete_user: Trash2,
  grant_staff: Shield,
  revoke_staff: UserCog,
  edit_profile: Pencil,
  edit_email: Mail,
  approve_change: CheckCircle2,
  reject_change: XCircle,
};

const ACTION_COLORS: Record<string, string> = {
  suspend: 'text-amber-500 bg-amber-100 dark:bg-amber-950/40',
  unsuspend: 'text-emerald-500 bg-emerald-100 dark:bg-emerald-950/40',
  delete_user: 'text-red-500 bg-red-100 dark:bg-red-950/40',
  grant_staff: 'text-blue-500 bg-blue-100 dark:bg-blue-950/40',
  revoke_staff: 'text-slate-500 bg-slate-100 dark:bg-slate-800',
  edit_profile: 'text-indigo-500 bg-indigo-100 dark:bg-indigo-950/40',
  edit_email: 'text-indigo-500 bg-indigo-100 dark:bg-indigo-950/40',
  approve_change: 'text-emerald-500 bg-emerald-100 dark:bg-emerald-950/40',
  reject_change: 'text-red-500 bg-red-100 dark:bg-red-950/40',
};

function actionLabelKey(action: string): string {
  const map: Record<string, string> = {
    suspend: 'admin.actSuspend',
    unsuspend: 'admin.actUnsuspend',
    delete_user: 'admin.actDeleteUser',
    grant_staff: 'admin.actGrantStaff',
    revoke_staff: 'admin.actRevokeStaff',
    edit_profile: 'admin.actEditProfile',
    edit_email: 'admin.actEditEmail',
    approve_change: 'admin.actApproveChange',
    reject_change: 'admin.actRejectChange',
  };
  return map[action] ?? action;
}

export default function ActivityLogPanel() {
  const { t } = useI18n();
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc('admin_list_activity_log', {
      p_limit: 100,
      p_offset: 0,
    });
    if (!error && data) {
      setLogs(data as ActivityLogEntry[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const actions = useMemo(() => {
    const set = new Set(logs.map((l) => l.action));
    return Array.from(set).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    if (filter === 'all') return logs;
    return logs.filter((l) => l.action === filter);
  }, [logs, filter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-slate-800 to-slate-900 px-5 py-4 text-white">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
          <ScrollText className="h-6 w-6" />
        </div>
        <div className="flex-1">
          <h2 className="text-lg font-extrabold">{t('admin.activityTitle')}</h2>
          <p className="text-sm text-white/80">{t('admin.activitySub')}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-extrabold">{logs.length}</p>
          <p className="text-xs text-white/70">{t('admin.activityTotal')}</p>
        </div>
        <button
          onClick={loadLogs}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 transition"
          title={t('admin.activityRefresh')}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
        <button
          onClick={() => {
            const headers = ['Action', 'Admin Email', 'Target Email', 'Detail', 'Created At'];
            const rows = filtered.map((e) => [e.action, e.admin_email, e.target_email ?? '', e.detail ?? '', e.created_at]);
            const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `activity-log-${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 transition"
          title={t('admin.exportCsv')}
        >
          <Download className="h-4 w-4" />
        </button>
      </div>

      {actions.length > 0 && (
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/60 w-fit">
          <button
            onClick={() => setFilter('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              filter === 'all' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            {t('admin.activityFilterAll')}
          </button>
          {actions.map((a) => (
            <button
              key={a}
              onClick={() => setFilter(a)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                filter === a ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              {t(actionLabelKey(a))}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-slate-200 border-t-blue-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-10 text-center">
          <ScrollText className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-400">{t('admin.activityEmpty')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((entry) => {
            const Icon = ACTION_ICONS[entry.action] ?? ScrollText;
            const colorClass = ACTION_COLORS[entry.action] ?? 'text-slate-500 bg-slate-100 dark:bg-slate-800';
            return (
              <div key={entry.id} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 shadow-sm transition hover:shadow-md fade-up">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl flex-shrink-0 ${colorClass}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-sm text-slate-900 dark:text-white">
                      {t(actionLabelKey(entry.action))}
                    </p>
                    {entry.target_email && (
                      <span className="text-xs text-slate-400 truncate">
                        &rarr; {entry.target_email}
                      </span>
                    )}
                  </div>
                  {entry.detail && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {entry.detail}
                    </p>
                  )}
                  <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-400">
                    <span className="font-semibold text-slate-500 dark:text-slate-300">
                      {entry.admin_email}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(entry.created_at).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
