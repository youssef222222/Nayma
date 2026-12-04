import { useMemo, useState } from 'react';
import {
  Ban, CheckCircle2, Search, Shield, ShieldCheck, Trash2, Users as UsersIcon, Pencil, Eye,
  CheckSquare, Square, X, Download,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';
import type { AdminUser } from '@/components/AdminDashboard';
import EditUserModal from '@/components/admin/EditUserModal';
import UserDetailDrawer from '@/components/admin/UserDetailDrawer';

interface Props {
  users: AdminUser[];
  isSuperAdmin: boolean;
  isStaff: boolean;
  onRefresh: () => Promise<void>;
}

export default function UsersPanel({ users, isSuperAdmin, isStaff, onRefresh }: Props) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'online' | 'suspended' | 'staff'>('all');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminUser | null>(null);
  const [editUser, setEditUser] = useState<AdminUser | null>(null);
  const [detailUser, setDetailUser] = useState<AdminUser | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);

  const filterLabels: Record<'all' | 'online' | 'staff' | 'suspended', string> = {
    all: t('admin.filterAll'),
    online: t('admin.filterOnline'),
    staff: t('admin.filterStaff'),
    suspended: t('admin.filterSuspended'),
  };

  const filtered = useMemo(() => {
    const now = Date.now();
    return users.filter((u) => {
      const matchesQuery = !query.trim() || `${u.display_name ?? ''} ${u.email} ${u.user_type}`.toLowerCase().includes(query.trim().toLowerCase());
      const matchesFilter =
        filter === 'all' ||
        (filter === 'online' && u.last_seen_at && now - new Date(u.last_seen_at).getTime() < 120000) ||
        (filter === 'suspended' && u.is_suspended) ||
        (filter === 'staff' && u.is_staff);
      return matchesQuery && matchesFilter;
    });
  }, [users, query, filter]);

  const actionableUsers = useMemo(() => filtered.filter((u) => !u.is_super_admin), [filtered]);
  const allActionableSelected = actionableUsers.length > 0 && actionableUsers.every((u) => selected.has(u.id));
  const selectedCount = selected.size;

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allActionableSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(actionableUsers.map((u) => u.id)));
    }
  };

  const clearSelection = () => setSelected(new Set());

  const handleAction = async (userId: string, action: () => Promise<{ error: unknown }>) => {
    setActionLoading(userId);
    setNotice(null);
    try {
      const result = await action();
      if (result.error) {
        setNotice({ type: 'error', text: t('admin.actionFailed') });
      } else {
        setNotice({ type: 'success', text: t('admin.actionOk') });
        await onRefresh();
      }
    } catch {
      setNotice({ type: 'error', text: t('admin.actionFailed') });
    }
    setActionLoading(null);
  };

  const toggleSuspend = (user: AdminUser) =>
    handleAction(user.id, async () => {
      const { error } = await supabase.rpc('admin_toggle_suspension', { p_target: user.id, p_suspend: !user.is_suspended });
      return { error };
    });

  const toggleStaff = (user: AdminUser) =>
    handleAction(user.id, async () => {
      const { error } = await supabase.rpc('admin_toggle_staff', { p_target: user.id, p_grant: !user.is_staff });
      return { error };
    });

  const deleteUser = async (user: AdminUser) => {
    setConfirmDelete(null);
    await handleAction(user.id, async () => {
      const { error } = await supabase.rpc('admin_delete_user', { p_target: user.id });
      return { error };
    });
  };

  const bulkSuspend = async (suspend: boolean) => {
    if (selectedCount === 0) { setNotice({ type: 'error', text: t('admin.bulkNone') }); return; }
    setBulkLoading(true);
    setNotice(null);
    let errors = 0;
    for (const id of selected) {
      const { error } = await supabase.rpc('admin_toggle_suspension', { p_target: id, p_suspend: suspend });
      if (error) errors++;
    }
    setBulkLoading(false);
    clearSelection();
    setNotice({ type: errors > 0 ? 'error' : 'success', text: errors > 0 ? t('admin.actionFailed') : t('admin.bulkDone') });
    await onRefresh();
  };

  const bulkDelete = async () => {
    setBulkDeleteConfirm(false);
    if (selectedCount === 0) { setNotice({ type: 'error', text: t('admin.bulkNone') }); return; }
    setBulkLoading(true);
    setNotice(null);
    let errors = 0;
    for (const id of selected) {
      const { error } = await supabase.rpc('admin_delete_user', { p_target: id });
      if (error) errors++;
    }
    setBulkLoading(false);
    clearSelection();
    setNotice({ type: errors > 0 ? 'error' : 'success', text: errors > 0 ? t('admin.actionFailed') : t('admin.bulkDone') });
    await onRefresh();
  };

  const exportCsv = () => {
    const headers = ['Email', 'Display Name', 'Type', 'Staff', 'Super Admin', 'Suspended', 'Last Seen', 'Created At'];
    const rows = filtered.map((u) => [
      u.email,
      u.display_name ?? '',
      u.user_type,
      u.is_staff ? 'yes' : 'no',
      u.is_super_admin ? 'yes' : 'no',
      u.is_suspended ? 'yes' : 'no',
      u.last_seen_at ?? '',
      u.created_at,
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `users-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className={`rounded-xl px-4 py-3 text-sm font-semibold ${notice.type === 'success' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300'}`}>
          {notice.text}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('admin.searchUsers')}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/60">
          {(['all', 'online', 'staff', 'suspended'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                filter === f ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {filterLabels[f]}
            </button>
          ))}
        </div>
        <button
          onClick={exportCsv}
          className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          title={t('admin.exportCsv')}
        >
          <Download className="h-3.5 w-3.5" />
          CSV
        </button>
      </div>

      {/* Bulk action bar */}
      {isSuperAdmin && actionableUsers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
          <button
            onClick={toggleSelectAll}
            className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition"
          >
            {allActionableSelected
              ? <CheckSquare className="h-4 w-4 text-blue-500" />
              : <Square className="h-4 w-4 text-slate-400" />}
            {allActionableSelected ? t('admin.deselectAll') : t('admin.selectAll')}
          </button>
          {selectedCount > 0 && (
            <>
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{t('admin.bulkSelected', { count: selectedCount })}</span>
              <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
              <BulkButton onClick={() => bulkSuspend(true)} disabled={bulkLoading} color="amber" icon={Ban} label={t('admin.bulkSuspend')} />
              <BulkButton onClick={() => bulkSuspend(false)} disabled={bulkLoading} color="emerald" icon={CheckCircle2} label={t('admin.bulkUnsuspend')} />
              <BulkButton onClick={() => setBulkDeleteConfirm(true)} disabled={bulkLoading} color="red" icon={Trash2} label={t('admin.bulkDelete')} />
              <button onClick={clearSelection} className="ml-auto flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition">
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <UsersIcon className="mx-auto mb-3 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-400">{t('admin.noUsersFound')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  {isSuperAdmin && (
                    <th className="w-10 px-4 py-3">
                      <button onClick={toggleSelectAll} className="flex items-center">
                        {allActionableSelected
                          ? <CheckSquare className="h-4 w-4 text-blue-500" />
                          : <Square className="h-4 w-4 text-slate-300 dark:text-slate-600" />}
                      </button>
                    </th>
                  )}
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-400">{t('admin.colUser')}</th>
                  <th className="hidden px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-400 sm:table-cell">{t('admin.colStatus')}</th>
                  <th className="hidden px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-400 lg:table-cell">{t('admin.colLastSeen')}</th>
                  <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-slate-400">{t('admin.colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => {
                  const isOnline = u.last_seen_at && Date.now() - new Date(u.last_seen_at).getTime() < 120000;
                  const loading = actionLoading === u.id;
                  const isSelected = selected.has(u.id);
                  const canSelect = isSuperAdmin && !u.is_super_admin;
                  return (
                    <tr
                      key={u.id}
                      className={`border-b border-slate-50 dark:border-slate-800/50 last:border-0 transition ${isSelected ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''}`}
                    >
                      {isSuperAdmin && (
                        <td className="px-4 py-3">
                          {canSelect && (
                            <button onClick={() => toggleSelect(u.id)} className="flex items-center">
                              {isSelected
                                ? <CheckSquare className="h-4 w-4 text-blue-500" />
                                : <Square className="h-4 w-4 text-slate-300 dark:text-slate-600 hover:text-slate-400 transition" />}
                            </button>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-400 to-cyan-500 text-xs font-bold text-white">
                            {(u.display_name || u.email || '?').charAt(0).toUpperCase()}
                            {isOnline && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-slate-900 bg-emerald-400" />}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-800 dark:text-white">
                              {u.display_name || u.email?.split('@')[0] || t('admin.unknown')}
                            </p>
                            <p className="truncate text-xs text-slate-400">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 sm:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {u.is_super_admin && <Badge color="indigo">{t('admin.badgeSuperAdmin')}</Badge>}
                          {u.is_staff && !u.is_super_admin && <Badge color="amber">{t('admin.badgeStaff')}</Badge>}
                          {u.is_suspended && <Badge color="red">{t('admin.badgeSuspended')}</Badge>}
                          {!u.is_staff && !u.is_suspended && !u.is_super_admin && <Badge color="slate">{t('admin.badgeUser')}</Badge>}
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 text-xs text-slate-400 lg:table-cell">
                        {u.last_seen_at ? (isOnline ? t('admin.onlineNowLabel') : new Date(u.last_seen_at).toLocaleString()) : t('admin.never')}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {u.is_super_admin && (
                            <>
                              <ActionButton
                                onClick={() => setDetailUser(u)}
                                loading={loading}
                                title={t('admin.viewDetail')}
                                color="slate"
                                icon={Eye}
                              />
                              <span className="flex items-center gap-1 text-xs font-bold text-indigo-500">
                                <ShieldCheck className="h-4 w-4" /> {t('admin.protected')}
                              </span>
                            </>
                          )}
                          {!u.is_super_admin && (isSuperAdmin || isStaff) && (
                            <>
                              <ActionButton
                                onClick={() => setDetailUser(u)}
                                loading={loading}
                                title={t('admin.viewDetail')}
                                color="slate"
                                icon={Eye}
                              />
                              {isSuperAdmin && (
                                <ActionButton
                                  onClick={() => setEditUser(u)}
                                  loading={loading}
                                  title={t('admin.editUser')}
                                  color="blue"
                                  icon={Pencil}
                                />
                              )}
                              <ActionButton
                                onClick={() => toggleSuspend(u)}
                                loading={loading}
                                title={u.is_suspended ? t('admin.unsuspend') : t('admin.suspend')}
                                color={u.is_suspended ? 'emerald' : 'amber'}
                                icon={u.is_suspended ? CheckCircle2 : Ban}
                              />
                              {isSuperAdmin && (
                                <ActionButton
                                  onClick={() => toggleStaff(u)}
                                  loading={loading}
                                  title={u.is_staff ? t('admin.revokeStaff') : t('admin.grantStaff')}
                                  color={u.is_staff ? 'slate' : 'blue'}
                                  icon={Shield}
                                />
                              )}
                              <ActionButton
                                onClick={() => setConfirmDelete(u)}
                                loading={loading}
                                title={t('admin.deleteUser')}
                                color="red"
                                icon={Trash2}
                              />
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isStaff && !isSuperAdmin && (
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-400 dark:bg-slate-800/40">
          {t('admin.staffManageNotice')}
        </p>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setConfirmDelete(null)}>
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-100 dark:bg-red-950/40">
              <Trash2 className="h-6 w-6 text-red-500" />
            </div>
            <h3 className="mb-2 text-lg font-extrabold text-slate-900 dark:text-white">{t('admin.deleteConfirmTitle')}</h3>
            <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
              {t('admin.deleteConfirmBody', { email: confirmDelete.email })}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('admin.cancel')}
              </button>
              <button
                onClick={() => deleteUser(confirmDelete)}
                className="flex-1 rounded-xl bg-red-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-600"
              >
                {t('admin.deletePermanently')}
              </button>
            </div>
          </div>
        </div>
      )}

      {bulkDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setBulkDeleteConfirm(false)}>
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-100 dark:bg-red-950/40">
              <Trash2 className="h-6 w-6 text-red-500" />
            </div>
            <h3 className="mb-2 text-lg font-extrabold text-slate-900 dark:text-white">{t('admin.deleteConfirmTitle')}</h3>
            <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
              {t('admin.bulkDeleteConfirm', { count: selectedCount })}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setBulkDeleteConfirm(false)}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('admin.cancel')}
              </button>
              <button
                onClick={bulkDelete}
                disabled={bulkLoading}
                className="flex-1 rounded-xl bg-red-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-600 disabled:opacity-50"
              >
                {t('admin.deletePermanently')}
              </button>
            </div>
          </div>
        </div>
      )}

      {editUser && (
        <EditUserModal user={editUser} onClose={() => setEditUser(null)} onSaved={onRefresh} />
      )}
      {detailUser && (
        <UserDetailDrawer user={detailUser} onClose={() => setDetailUser(null)} />
      )}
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

function ActionButton({ onClick, loading, title, color, icon: Icon }: { onClick: () => void; loading: boolean; title: string; color: 'emerald' | 'amber' | 'blue' | 'red' | 'slate'; icon: typeof Ban }) {
  const colorMap = {
    emerald: 'hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-950/30',
    amber: 'hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/30',
    blue: 'hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/30',
    red: 'hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30',
    slate: 'hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800',
  };
  return (
    <button
      onClick={onClick}
      disabled={loading}
      title={title}
      className={`flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition disabled:opacity-50 ${colorMap[color]}`}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

function BulkButton({ onClick, disabled, color, icon: Icon, label }: { onClick: () => void; disabled: boolean; color: 'amber' | 'emerald' | 'red'; icon: typeof Ban; label: string }) {
  const colorMap = {
    amber: 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/30 dark:text-amber-400 dark:hover:bg-amber-950/50',
    emerald: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400 dark:hover:bg-emerald-950/50',
    red: 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/50',
  };
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-50 ${colorMap[color]}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
