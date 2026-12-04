import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, CalendarClock, CheckCheck, Megaphone, Receipt, RefreshCw, Trash2, UserPlus, MessageSquare, Share2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';

interface UserNotification {
  id: string;
  notification_type: 'announcement' | 'payment_due_24h' | 'payment_due_today' | 'reminder_due' | 'friend_request' | 'direct_message' | 'template_shared';
  title: string;
  body: string;
  reminder_id: string | null;
  announcement_id: string | null;
  due_date: string | null;
  read_at: string | null;
  created_at: string;
  sender_id: string | null;
  resource_id: string | null;
}

interface NotificationsScreenProps {
  onOpenReminders: () => void;
  onOpenSocial: (socialTab?: 'friends' | 'messages' | 'templates') => void;
}

function typeLabel(type: UserNotification['notification_type'], t: (key: string) => string): string {
  if (type === 'announcement') return t('notifications.announcement');
  if (type === 'payment_due_24h') return t('notifications.paymentTomorrow');
  if (type === 'payment_due_today') return t('notifications.paymentToday');
  if (type === 'friend_request') return t('notifications.friendRequest');
  if (type === 'direct_message') return t('notifications.directMessage');
  if (type === 'template_shared') return t('notifications.templateShared');
  return t('notifications.reminder');
}

export default function NotificationsScreen({ onOpenReminders, onOpenSocial }: NotificationsScreenProps) {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    const { data, error: loadError } = await supabase.rpc('sync_user_notifications');
    if (loadError) {
      setError(true);
    } else if (Array.isArray(data)) {
      setItems(data as UserNotification[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const unreadCount = useMemo(() => items.filter((item) => !item.read_at).length, [items]);

  const markRead = async (id: string) => {
    const { error: markError } = await supabase.rpc('mark_notification_read', { p_id: id });
    if (!markError) {
      setItems((current) => current.map((item) => item.id === id ? { ...item, read_at: new Date().toISOString() } : item));
    }
  };

  const markAllRead = async () => {
    const { error: markError } = await supabase.rpc('mark_all_notifications_read');
    if (!markError) {
      const now = new Date().toISOString();
      setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? now })));
    }
  };

  const clearAll = async () => {
    if (!window.confirm(t('notifications.clearAllConfirm'))) return;
    const { error: delError } = await supabase.rpc('delete_all_notifications');
    if (!delError) {
      setItems([]);
      window.dispatchEvent(new CustomEvent('notifications-changed'));
    }
  };

  const deleteSingle = async (id: string) => {
    const { error: delError } = await supabase.rpc('delete_single_notification', { p_id: id });
    if (!delError) {
      setItems((current) => current.filter((item) => item.id !== id));
      window.dispatchEvent(new CustomEvent('notifications-changed'));
    }
  };

  const getIcon = (type: UserNotification['notification_type']) => {
    if (type === 'announcement') return Megaphone;
    if (type === 'payment_due_24h' || type === 'payment_due_today') return Receipt;
    if (type === 'friend_request') return UserPlus;
    if (type === 'direct_message') return MessageSquare;
    if (type === 'template_shared') return Share2;
    return CalendarClock;
  };

  const getColor = (type: UserNotification['notification_type']) => {
    if (type === 'announcement') return 'bg-blue-100 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300';
    if (type === 'payment_due_today') return 'bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300';
    if (type === 'payment_due_24h') return 'bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300';
    if (type === 'friend_request') return 'bg-violet-100 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300';
    if (type === 'direct_message') return 'bg-cyan-100 text-cyan-600 dark:bg-cyan-950/40 dark:text-cyan-300';
    if (type === 'template_shared') return 'bg-teal-100 text-teal-600 dark:bg-teal-950/40 dark:text-teal-300';
    return 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300';
  };

  return (
    <div className="min-h-screen p-4 pb-12 md:p-8">
      <div className="mx-auto max-w-3xl">
        <header className="mb-7 flex items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 shadow-lg shadow-blue-500/25">
                <Bell className="h-5 w-5 text-white" />
              </span>
              {t('notifications.title')}
              {unreadCount > 0 && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-extrabold text-white">{unreadCount}</span>}
            </h1>
            <p className="ml-12 mt-1.5 text-sm text-slate-500">{t('notifications.sub')}</p>
          </div>
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button onClick={() => void clearAll()} className="flex items-center gap-1.5 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-bold text-rose-600 transition hover:bg-rose-100 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/50">
                <Trash2 className="h-4 w-4" />
                <span className="hidden sm:inline">{t('notifications.clearAll')}</span>
              </button>
            )}
            {unreadCount > 0 && (
              <button onClick={() => void markAllRead()} className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">
                <CheckCheck className="h-4 w-4" />
                <span className="hidden sm:inline">{t('notifications.markAll')}</span>
              </button>
            )}
            <button onClick={() => void load()} className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700" aria-label={t('notifications.refresh')}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-300">
            {t('notifications.error')}
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-400">{t('common.loading')}</div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 dark:bg-blue-950/30"><Bell className="h-7 w-7 text-blue-500" /></div>
            <h2 className="font-bold text-slate-800 dark:text-white">{t('notifications.empty')}</h2>
            <p className="mt-1 text-sm text-slate-500">{t('notifications.emptySub')}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const Icon = getIcon(item.notification_type);
              const isPayment = item.notification_type === 'payment_due_24h' || item.notification_type === 'payment_due_today';
              const isSocial = item.notification_type === 'friend_request' || item.notification_type === 'direct_message' || item.notification_type === 'template_shared';
              return (
                <article key={item.id} className={`rounded-2xl border bg-white p-4 shadow-sm transition dark:bg-slate-900 ${item.read_at ? 'border-slate-200 dark:border-slate-800' : 'border-blue-200 shadow-blue-500/5 dark:border-blue-900/60'}`}>
                  <div className="flex items-start gap-3">
                    <div className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ${getColor(item.notification_type)}`}><Icon className="h-5 w-5" /></div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-400">{typeLabel(item.notification_type, t)}</span>
                        {!item.read_at && <span className="h-2 w-2 rounded-full bg-blue-500" />}
                      </div>
                      <h2 className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">{item.title}</h2>
                      {item.body && <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-500 dark:text-slate-400">{item.body}</p>}
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <span className="text-[11px] text-slate-400">{new Date(item.created_at).toLocaleString(locale)}</span>
                        {isPayment && <button onClick={onOpenReminders} className="text-xs font-bold text-blue-500 hover:underline">{t('notifications.openReminder')}</button>}
                        {isSocial && <button onClick={() => onOpenSocial(item.notification_type === 'direct_message' ? 'messages' : item.notification_type === 'friend_request' ? 'friends' : 'templates')} className="text-xs font-bold text-blue-500 hover:underline">{t('notifications.openSocial')}</button>}
                        {!item.read_at && <button onClick={() => void markRead(item.id)} className="text-xs font-bold text-slate-500 hover:text-blue-500 dark:text-slate-400">{t('notifications.markRead')}</button>}
                        <button onClick={() => void deleteSingle(item.id)} className="text-xs font-bold text-slate-400 hover:text-rose-500 dark:text-slate-500">{t('notifications.delete')}</button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
