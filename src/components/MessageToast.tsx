import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, type DirectMessage } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { MessageSquare, Send, X, Check } from 'lucide-react';

interface ToastMessage {
  message: DirectMessage;
  senderName: string;
  senderAvatar: string | null;
}

export interface SocialNavTarget {
  tab: 'messages' | 'friends' | 'templates';
  friendId?: string;
}

const TOAST_DURATION = 7000;

function playChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1047, now);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
    window.setTimeout(() => ctx.close(), 500);
  } catch { /* audio unavailable */ }
}

export default function MessageToast({ onOpenSocial }: { onOpenSocial: (target: SocialNavTarget) => void }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [replying, setReplying] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const seenRef = useRef<Set<string>>(new Set());

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((t) => t.message.id !== id));
    setReplying((current) => (current === id ? null : current));
  }, []);

  const fetchSenderInfo = useCallback(async (senderId: string): Promise<{ name: string; avatar: string | null }> => {
    const { data } = await supabase
      .from('profiles')
      .select('display_name, avatar_url')
      .eq('id', senderId)
      .maybeSingle();
    return { name: data?.display_name ?? 'Unknown', avatar: data?.avatar_url ?? null };
  }, []);

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel('message-toasts')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'direct_messages', filter: `recipient_id=eq.${user.id}` },
        async (payload) => {
          const msg = payload.new as DirectMessage;
          if (seenRef.current.has(msg.id)) return;
          seenRef.current.add(msg.id);
          const info = await fetchSenderInfo(msg.sender_id);
          setToasts((current) => [...current, { message: msg, senderName: info.name, senderAvatar: info.avatar }]);
          playChime();
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user, fetchSenderInfo]);

  // Auto-dismiss each toast after 7 seconds (unless replying)
  useEffect(() => {
    const timers = toasts
      .filter((t) => replying !== t.message.id)
      .map((t) => window.setTimeout(() => dismiss(t.message.id), TOAST_DURATION));
    return () => { timers.forEach(clearTimeout); };
  }, [toasts, replying, dismiss]);

  const markReadAndDismiss = async (id: string) => {
    await supabase.rpc('mark_social_notifications_read', { p_type: 'direct_message' });
    window.dispatchEvent(new CustomEvent('notifications-changed'));
    dismiss(id);
  };

  const openInSocial = (friendId: string, id: string) => {
    onOpenSocial({ tab: 'messages', friendId });
    void markReadAndDismiss(id);
  };

  const sendReply = async (id: string, recipientId: string) => {
    if (!user || !replyText.trim()) return;
    const body = replyText.trim();
    setReplyText('');
    setReplying(null);
    await supabase.from('direct_messages').insert({ sender_id: user.id, recipient_id: recipientId, body });
    await supabase.rpc('mark_social_notifications_read', { p_type: 'direct_message' });
    window.dispatchEvent(new CustomEvent('notifications-changed'));
    dismiss(id);
  };

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[70] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2">
      {toasts.slice(-3).map((toast) => {
        const isReplying = replying === toast.message.id;
        return (
          <div
            key={toast.message.id}
            className="animate-[grow_0.25s_ease-out] rounded-2xl border border-cyan-200 bg-white p-4 shadow-xl shadow-cyan-500/20 dark:border-cyan-900/60 dark:bg-slate-900"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-500 text-white">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wide text-cyan-500">{t('social.newMessage')}</p>
                <h3 className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-white">{toast.senderName}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{toast.message.body}</p>

                {isReplying ? (
                  <div className="mt-3 flex gap-2">
                    <input
                      autoFocus
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendReply(toast.message.id, toast.message.sender_id); } }}
                      placeholder={t('social.typeMessage')}
                      maxLength={2000}
                      className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-cyan-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      onClick={() => void sendReply(toast.message.id, toast.message.sender_id)}
                      disabled={!replyText.trim()}
                      className="flex items-center justify-center w-8 h-8 rounded-lg bg-cyan-500 text-white hover:bg-cyan-600 transition disabled:opacity-40 flex-shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => openInSocial(toast.message.sender_id, toast.message.id)}
                      className="flex-1 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-cyan-600 transition"
                    >
                      {t('social.open')}
                    </button>
                    <button
                      onClick={() => setReplying(toast.message.id)}
                      className="flex-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition"
                    >
                      {t('social.reply')}
                    </button>
                    <button
                      onClick={() => void markReadAndDismiss(toast.message.id)}
                      className="flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 text-slate-400 hover:text-emerald-500 hover:border-emerald-300 dark:border-slate-700 transition"
                      title={t('notifications.markRead')}
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
              <button
                onClick={() => dismiss(toast.message.id)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-500 dark:hover:bg-slate-800"
                aria-label={t('common.close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
