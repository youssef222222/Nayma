import { useCallback, useEffect, useState } from 'react';
import {
  Megaphone, Plus, Trash2, Power, PowerOff, X, RefreshCw,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';

interface Announcement {
  id: string;
  title: string;
  body: string;
  created_by: string | null;
  created_at: string;
  is_active: boolean;
}

export default function AnnouncementsPanel() {
  const { t } = useI18n();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.rpc('admin_list_announcements');
    if (data) setAnnouncements(data as Announcement[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const createAnnouncement = async () => {
    if (!title.trim() || !body.trim()) {
      setNotice({ type: 'error', text: t('admin.annMissingFields') });
      return;
    }
    setCreating(true);
    const { error } = await supabase.rpc('admin_create_announcement', { p_title: title.trim(), p_body: body.trim() });
    setCreating(false);
    if (error) {
      setNotice({ type: 'error', text: t('admin.annError') });
    } else {
      setNotice({ type: 'success', text: t('admin.annCreated') });
      setTitle('');
      setBody('');
      setShowCreate(false);
      await load();
    }
  };

  const toggleActive = async (ann: Announcement) => {
    const { error } = await supabase.rpc('admin_update_announcement', {
      p_id: ann.id,
      p_is_active: !ann.is_active,
    });
    if (error) {
      setNotice({ type: 'error', text: t('admin.annError') });
    } else {
      setNotice({ type: 'success', text: t('admin.annUpdated') });
      await load();
    }
  };

  const deleteAnnouncement = async () => {
    if (!deleteId) return;
    const { error } = await supabase.rpc('admin_delete_announcement', { p_id: deleteId });
    setDeleteId(null);
    if (error) {
      setNotice({ type: 'error', text: t('admin.annError') });
    } else {
      setNotice({ type: 'success', text: t('admin.annDeleted') });
      await load();
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className={`rounded-xl px-4 py-3 text-sm font-semibold ${notice.type === 'success' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300'}`}>
          {notice.text}
        </div>
      )}

      <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-4 text-white">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
          <Megaphone className="h-6 w-6" />
        </div>
        <div className="flex-1">
          <h2 className="text-lg font-extrabold">{t('admin.annTitle')}</h2>
          <p className="text-sm text-white/80">{t('admin.annSub')}</p>
        </div>
        <button
          onClick={load}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 transition"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-blue-600 transition hover:bg-blue-50"
        >
          <Plus className="h-4 w-4" />
          {t('admin.annCreate')}
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-slate-200 border-t-blue-500" />
        </div>
      ) : announcements.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-10 text-center">
          <Megaphone className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-400">{t('admin.annEmpty')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.map((ann) => (
            <div key={ann.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 shadow-sm transition hover:shadow-md fade-up">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-slate-900 dark:text-white">{ann.title}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${ann.is_active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>
                      {ann.is_active ? t('admin.annActive') : t('admin.annInactive')}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{ann.body}</p>
                  <p className="mt-2 text-[11px] text-slate-400">{new Date(ann.created_at).toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={() => toggleActive(ann)}
                    title={ann.is_active ? t('admin.annDeactivate') : t('admin.annActivate')}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${ann.is_active ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30' : 'text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'}`}
                  >
                    {ann.is_active ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
                  </button>
                  <button
                    onClick={() => setDeleteId(ann.id)}
                    title={t('admin.annDelete')}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowCreate(false)}>
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">{t('admin.annCreateTitle')}</h3>
              <button onClick={() => setShowCreate(false)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-500">{t('admin.annTitleField')}</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t('admin.annTitlePlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-500">{t('admin.annBodyField')}</label>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={t('admin.annBodyPlaceholder')}
                  rows={4}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white resize-none"
                />
              </div>
              <button
                onClick={createAnnouncement}
                disabled={creating}
                className="w-full rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-600 disabled:opacity-50"
              >
                {t('admin.annCreateBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDeleteId(null)}>
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-100 dark:bg-red-950/40">
              <Trash2 className="h-6 w-6 text-red-500" />
            </div>
            <h3 className="mb-5 text-lg font-extrabold text-slate-900 dark:text-white">{t('admin.annDeleteConfirm')}</h3>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                {t('common.cancel')}
              </button>
              <button onClick={deleteAnnouncement} className="flex-1 rounded-xl bg-red-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-600">
                {t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
