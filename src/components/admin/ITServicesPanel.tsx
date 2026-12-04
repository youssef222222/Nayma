import { useCallback, useEffect, useState } from 'react';
import {
  Check, X, Clock, Mail, Phone, RefreshCw, Headphones, CheckCircle2, XCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';

interface ChangeRequest {
  id: string;
  user_id: string;
  request_type: string;
  current_value: string;
  requested_value: string;
  status: string;
  admin_note: string | null;
  created_at: string;
  resolved_at: string | null;
  user_email: string;
  user_display_name: string | null;
}

export default function ITServicesPanel() {
  const { t } = useI18n();
  const [requests, setRequests] = useState<ChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [filter, setFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [note, setNote] = useState('');
  const [resolveTarget, setResolveTarget] = useState<ChangeRequest | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadRequests = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_list_change_requests');
    if (!error && data) {
      setRequests(data as ChangeRequest[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleResolve = async (req: ChangeRequest, approve: boolean) => {
    setActionLoading(req.id);
    setNotice(null);
    const { error } = await supabase.rpc('admin_resolve_change_request', {
      p_request_id: req.id,
      p_approve: approve,
      p_note: note.trim() || null,
    });
    if (error) {
      setNotice({ type: 'error', text: t('admin.actionFailed') });
    } else {
      setNotice({ type: 'success', text: t('admin.itRequestResolved') });
      await loadRequests();
    }
    setActionLoading(null);
    setResolveTarget(null);
    setNote('');
  };

  const filtered = requests.filter((r) => filter === 'all' || r.status === filter);
  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  const filterTabs: { key: typeof filter; label: string }[] = [
    { key: 'pending', label: t('admin.itFilterPending') },
    { key: 'approved', label: t('admin.itFilterApproved') },
    { key: 'rejected', label: t('admin.itFilterRejected') },
    { key: 'all', label: t('admin.itFilterAll') },
  ];

  return (
    <div className="space-y-4">
      {notice && (
        <div className={`rounded-xl px-4 py-3 text-sm font-semibold ${notice.type === 'success' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300'}`}>
          {notice.text}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-blue-500 to-indigo-600 px-5 py-4 text-white">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
          <Headphones className="h-6 w-6" />
        </div>
        <div className="flex-1">
          <h2 className="text-lg font-extrabold">{t('admin.itTitle')}</h2>
          <p className="text-sm text-white/80">{t('admin.itSub')}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-extrabold">{pendingCount}</p>
          <p className="text-xs text-white/70">{t('admin.itPending')}</p>
        </div>
        <button
          onClick={loadRequests}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/20 hover:bg-white/30 transition"
          title={t('admin.itRefresh')}
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/60 w-fit">
        {filterTabs.map((ft) => (
          <button
            key={ft.key}
            onClick={() => setFilter(ft.key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              filter === ft.key ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            {ft.label}
          </button>
        ))}
      </div>

      {/* Requests list */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-slate-200 border-t-blue-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-10 text-center">
          <Headphones className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-400">{t('admin.itNoRequests')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((req) => {
            const isEmail = req.request_type === 'email';
            const Icon = isEmail ? Mail : Phone;
            const statusColor =
              req.status === 'pending' ? 'amber' :
              req.status === 'approved' ? 'emerald' : 'red';
            const statusBg =
              statusColor === 'amber' ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400' :
              statusColor === 'emerald' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400' :
              'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400';
            return (
              <div key={req.id} className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl flex-shrink-0 ${isEmail ? 'bg-blue-100 dark:bg-blue-950/40' : 'bg-emerald-100 dark:bg-emerald-950/40'}`}>
                    <Icon className={`h-5 w-5 ${isEmail ? 'text-blue-500' : 'text-emerald-500'}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {req.user_display_name || req.user_email?.split('@')[0] || t('admin.unknown')}
                      </p>
                      <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${statusBg}`}>
                        {req.status === 'pending' ? t('admin.itStatusPending') :
                         req.status === 'approved' ? t('admin.itStatusApproved') :
                         t('admin.itStatusRejected')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-2">{req.user_email}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3 py-2">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-0.5">{t('admin.itCurrent')}</p>
                        <p className="text-sm text-slate-700 dark:text-slate-300 break-all">{req.current_value}</p>
                      </div>
                      <div className="rounded-lg bg-blue-50 dark:bg-blue-950/20 px-3 py-2">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-blue-400 mb-0.5">{t('admin.itRequested')}</p>
                        <p className="text-sm text-blue-700 dark:text-blue-300 break-all">{req.requested_value}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 mt-2 text-xs text-slate-400">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(req.created_at).toLocaleString()}
                    </div>

                    {req.admin_note && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 italic">
                        {t('admin.itAdminNote')}: {req.admin_note}
                      </p>
                    )}
                  </div>
                </div>

                {req.status === 'pending' && (
                  <div className="flex items-center justify-end gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => setResolveTarget(req)}
                      disabled={actionLoading === req.id}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition disabled:opacity-50"
                    >
                      {t('admin.itReview')}
                    </button>
                    <button
                      onClick={() => handleResolve(req, true)}
                      disabled={actionLoading === req.id}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-emerald-500 hover:bg-emerald-600 transition disabled:opacity-50"
                    >
                      {actionLoading === req.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      {t('admin.itApprove')}
                    </button>
                    <button
                      onClick={() => handleResolve(req, false)}
                      disabled={actionLoading === req.id}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-red-500 hover:bg-red-600 transition disabled:opacity-50"
                    >
                      {actionLoading === req.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                      {t('admin.itReject')}
                    </button>
                  </div>
                )}

                {req.status !== 'pending' && req.resolved_at && (
                  <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-400">
                    {req.status === 'approved' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <XCircle className="w-3.5 h-3.5 text-red-500" />}
                    {t('admin.itResolvedOn')} {new Date(req.resolved_at).toLocaleString()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Resolve modal with note */}
      {resolveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => { setResolveTarget(null); setNote(''); }}>
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-3 text-lg font-extrabold text-slate-900 dark:text-white">{t('admin.itResolveTitle')}</h3>
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
              {t('admin.itResolveBody', {
                type: resolveTarget.request_type === 'email' ? t('admin.itEmailChange') : t('admin.itPhoneChange'),
                user: resolveTarget.user_display_name || resolveTarget.user_email,
              })}
            </p>
            <div className="mb-4 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3 py-2">
                <p className="text-[10px] font-bold uppercase text-slate-400">{t('admin.itCurrent')}</p>
                <p className="text-slate-700 dark:text-slate-300 break-all">{resolveTarget.current_value}</p>
              </div>
              <div className="rounded-lg bg-blue-50 dark:bg-blue-950/20 px-3 py-2">
                <p className="text-[10px] font-bold uppercase text-blue-400">{t('admin.itRequested')}</p>
                <p className="text-blue-700 dark:text-blue-300 break-all">{resolveTarget.requested_value}</p>
              </div>
            </div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('admin.itNotePlaceholder')}
              rows={3}
              className="w-full mb-4 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition resize-none"
            />
            <div className="flex gap-3">
              <button
                onClick={() => { setResolveTarget(null); setNote(''); }}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('admin.cancel')}
              </button>
              <button
                onClick={() => handleResolve(resolveTarget, false)}
                disabled={actionLoading === resolveTarget.id}
                className="flex-1 rounded-xl bg-red-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-600 disabled:opacity-50"
              >
                {t('admin.itReject')}
              </button>
              <button
                onClick={() => handleResolve(resolveTarget, true)}
                disabled={actionLoading === resolveTarget.id}
                className="flex-1 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                {t('admin.itApprove')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
