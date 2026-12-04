import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2, Inbox, Mail, MessageCircle, Search, Send,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';
import type { ContactMessage, MessageStatus } from '@/components/AdminDashboard';

interface Props {
  messages: ContactMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ContactMessage[]>>;
}

export default function SupportInbox({ messages, setMessages }: Props) {
  const { t } = useI18n();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | MessageStatus>('all');
  const [reply, setReply] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const filtered = useMemo(() => messages.filter((item) => {
    const matchesStatus = status === 'all' || item.status === status;
    const term = query.trim().toLowerCase();
    return matchesStatus && (!term || `${item.name} ${item.email} ${item.subject} ${item.message}`.toLowerCase().includes(term));
  }), [messages, query, status]);

  const selected = messages.find((item) => item.id === selectedId) ?? filtered[0] ?? null;

  useEffect(() => { if (selected && selected.id !== selectedId) setSelectedId(selected.id); }, [selected, selectedId]);
  useEffect(() => { setReply(selected?.reply ?? ''); }, [selected?.id, selected?.reply]);

  const updateStatus = async (nextStatus: MessageStatus) => {
    if (!selected) return;
    const { error } = await supabase.from('contact_messages').update({ status: nextStatus }).eq('id', selected.id);
    if (error) { setNotice(t('admin.couldNotUpdate')); return; }
    setMessages((items) => items.map((item) => item.id === selected.id ? { ...item, status: nextStatus } : item));
  };

  const sendReply = async () => {
    if (!selected || reply.trim().length < 1) return;
    setSaving(true); setNotice('');
    const { error } = await supabase.functions.invoke('contact-messages', { body: { action: 'reply', messageId: selected.id, reply } });
    if (error) setNotice(t('admin.replyError'));
    else {
      setNotice(t('admin.replySentOk'));
      setMessages((items) => items.map((item) => item.id === selected.id ? { ...item, reply: reply.trim(), status: 'resolved', replied_at: new Date().toISOString() } : item));
    }
    setSaving(false);
  };

  return (
    <div className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-[360px_1fr]">
      <aside className="border-b border-slate-200 dark:border-slate-800 lg:border-b-0 lg:border-r">
        <div className="space-y-3 border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('admin.search')} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value as 'all' | MessageStatus)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white">
            <option value="all">{t('admin.allMessages')}</option>
            <option value="new">{t('admin.statusNew')}</option>
            <option value="in_progress">{t('admin.statusInProgress')}</option>
            <option value="resolved">{t('admin.statusResolved')}</option>
          </select>
        </div>
        <div className="max-h-[620px] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              <Inbox className="mx-auto mb-3 h-8 w-8" />
              {t('admin.noMessagesFound')}
            </div>
          ) : filtered.map((item) => (
            <button
              key={item.id}
              onClick={() => setSelectedId(item.id)}
              className={`w-full border-b border-slate-100 p-4 text-left transition dark:border-slate-800 ${selected?.id === item.id ? 'bg-blue-50 dark:bg-blue-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-sm font-extrabold text-slate-800 dark:text-white">{item.name}</p>
                <StatusBadge status={item.status} />
              </div>
              <p className="mt-1 truncate text-xs font-semibold text-slate-500">{item.subject}</p>
              <p className="mt-2 truncate text-xs text-slate-400">{item.message}</p>
              <p className="mt-2 text-[10px] font-semibold text-slate-400">{new Date(item.created_at).toLocaleString()}</p>
            </button>
          ))}
        </div>
      </aside>

      <section className="min-h-[620px] p-5 sm:p-8">
        {selected ? (
          <>
            <div className="flex flex-col gap-5 border-b border-slate-100 pb-6 dark:border-slate-800 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-extrabold tracking-[0.16em] text-blue-600">{t('admin.contactMessage')}</p>
                <h2 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">{selected.subject}</h2>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-slate-500">
                  <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{selected.email}</span>
                  <span>{selected.name}</span>
                </div>
              </div>
              <select
                value={selected.status}
                onChange={(e) => updateStatus(e.target.value as MessageStatus)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="new">{t('admin.statusNew')}</option>
                <option value="in_progress">{t('admin.statusInProgress')}</option>
                <option value="resolved">{t('admin.statusResolved')}</option>
              </select>
            </div>

            <div className="py-7">
              <div className="rounded-2xl bg-slate-50 p-5 text-sm leading-7 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <div className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  <MessageCircle className="h-4 w-4" /> {t('admin.messageReceived')}
                </div>
                {selected.message}
              </div>
              {selected.reply && (
                <div className="mt-4 rounded-2xl bg-teal-50 p-5 text-sm leading-7 text-teal-900 dark:bg-teal-950/30 dark:text-teal-100">
                  <div className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-teal-600">
                    <CheckCircle2 className="h-4 w-4" /> {t('admin.replySent')}
                  </div>
                  {selected.reply}
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 pt-6 dark:border-slate-800">
              <label className="text-sm font-extrabold text-slate-800 dark:text-white">
                {t('admin.replyByEmail')}
                <textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  rows={5}
                  maxLength={5000}
                  placeholder={t('admin.replyPlaceholder')}
                  className="mt-2 w-full resize-none rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </label>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs text-slate-400">{t('admin.replySentTo', { email: selected.email })}</span>
                <button
                  disabled={saving || !reply.trim()}
                  onClick={sendReply}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {saving ? t('admin.sending') : t('admin.sendReply')}
                </button>
              </div>
              {notice && <p className="mt-3 rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700 dark:bg-blue-950/30 dark:text-blue-300">{notice}</p>}
            </div>
          </>
        ) : (
          <div className="flex h-full min-h-[500px] flex-col items-center justify-center text-center text-slate-400">
            <Inbox className="mb-4 h-10 w-10" />
            <p className="font-bold">{t('admin.selectMessage')}</p>
          </div>
        )}
      </section>
    </div>
  );
}

function StatusBadge({ status }: { status: MessageStatus }) {
  const { t } = useI18n();
  const styles = status === 'new' ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400' : status === 'in_progress' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400';
  const label = status === 'new' ? t('admin.statusNew') : status === 'in_progress' ? t('admin.statusInProgress') : t('admin.statusResolved');
  return <span className={`rounded-full px-2 py-1 text-[9px] font-extrabold ${styles}`}>{label}</span>;
}
