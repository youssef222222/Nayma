import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, type Friendship, type DirectMessage, type SharedTemplate, type SearchedUser, type FriendUser, type UserTemplate, type UserTemplateTask, type ConversationPreview } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  Users, MessageSquare, Share2, Search, UserPlus, Check, X, Send,
  Clock, MailOpen, Mail, Download, Trash2, MessageCircle, ArrowLeft,
  LayoutList,
} from 'lucide-react';

type SocialTab = 'friends' | 'messages' | 'templates';

export default function SocialScreen({ initialTab, initialFriendId }: { initialTab?: 'friends' | 'messages' | 'templates'; initialFriendId?: string }) {
  const { t } = useI18n();
  const [tab, setTab] = useState<SocialTab>(initialTab ?? 'friends');

  return (
    <div className="min-h-screen transition-colors pb-12 p-4 md:p-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-6 fade-up">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow-lg">
              <Users className="w-5 h-5 text-white" />
            </div>
            {t('social.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-1.5 ml-12">{t('social.subtitle')}</p>
        </div>

        {/* Tab switcher */}
        <div className="flex gap-1.5 mb-6 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl fade-up">
          {([
            { key: 'friends', icon: Users, label: t('social.friends') },
            { key: 'messages', icon: MessageSquare, label: t('social.messages') },
            { key: 'templates', icon: Share2, label: t('social.templates') },
          ] as { key: SocialTab; icon: typeof Users; label: string }[]).map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                tab === item.key
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'friends' && <FriendsTab />}
        {tab === 'messages' && <MessagesTab initialFriendId={initialFriendId} />}
        {tab === 'templates' && <TemplatesTab />}
      </div>
    </div>
  );
}

// ─── Friends Tab ───

function FriendsTab() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [friends, setFriends] = useState<FriendUser[]>([]);
  const [pendingRequests, setPendingRequests] = useState<Friendship[]>([]);
  const [sentRequests, setSentRequests] = useState<Friendship[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchedUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [profiles, setProfiles] = useState<Map<string, { display_name: string; avatar_url: string | null }>>(new Map());

  const fetchFriends = useCallback(async () => {
    const { data } = await supabase.rpc('get_friends');
    setFriends((data as FriendUser[]) ?? []);
  }, []);

  const fetchPendingRequests = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('friendships')
      .select('*')
      .eq('addressee_id', user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    setPendingRequests(data ?? []);
    if (data && data.length > 0) {
      const ids = data.map((r) => r.requester_id);
      const { data: profs } = await supabase.from('profiles').select('id, display_name, avatar_url').in('id', ids);
      if (profs) {
        setProfiles((prev) => {
          const m = new Map(prev);
          profs.forEach((p) => m.set(p.id, { display_name: p.display_name, avatar_url: p.avatar_url }));
          return m;
        });
      }
    }
  }, [user]);

  const fetchSentRequests = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('friendships')
      .select('*')
      .eq('requester_id', user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    setSentRequests(data ?? []);
    if (data && data.length > 0) {
      const ids = data.map((r) => r.addressee_id);
      const { data: profs } = await supabase.from('profiles').select('id, display_name, avatar_url').in('id', ids);
      if (profs) {
        setProfiles((prev) => {
          const m = new Map(prev);
          profs.forEach((p) => m.set(p.id, { display_name: p.display_name, avatar_url: p.avatar_url }));
          return m;
        });
      }
    }
  }, [user]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchFriends(), fetchPendingRequests(), fetchSentRequests()]);
    setLoading(false);
  }, [fetchFriends, fetchPendingRequests, fetchSentRequests]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  // Debounced search
  useEffect(() => {
    if (!searchQuery.trim()) { setSearchResults([]); return; }
    setSearching(true);
    const timer = setTimeout(async () => {
      const { data } = await supabase.rpc('search_users', { query: searchQuery.trim() });
      setSearchResults((data as SearchedUser[]) ?? []);
      setSearching(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const sendRequest = async (targetId: string) => {
    if (!user) return;
    const { data: friendship } = await supabase.from('friendships').insert({ requester_id: user.id, addressee_id: targetId }).select().single();
    const myName = profiles.get(user.id)?.display_name ?? user.email?.split('@')[0] ?? 'Someone';
    await supabase.rpc('create_social_notification', {
      p_recipient_id: targetId,
      p_type: 'friend_request',
      p_title: myName,
      p_body: t('social.notifFriendRequest'),
      p_sender_id: user.id,
      p_resource_id: friendship?.id ?? null,
    });
    setSearchResults((prev) => prev.filter((u) => u.id !== targetId));
    void loadAll();
  };

  const respondRequest = async (id: string, status: 'accepted' | 'declined') => {
    await supabase.from('friendships').update({ status, responded_at: new Date().toISOString() }).eq('id', id);
    void supabase.rpc('mark_social_notifications_read', { p_type: 'friend_request' }).then(() => {
      window.dispatchEvent(new CustomEvent('notifications-changed'));
    });
    void loadAll();
  };

  const cancelRequest = async (id: string) => {
    await supabase.from('friendships').delete().eq('id', id);
    void loadAll();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-slate-700 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 fade-up">
      {/* Search */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('social.searchPlaceholder')}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-400"
          />
          {searching && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 border-2 border-slate-200 dark:border-slate-700 border-t-blue-500 rounded-full animate-spin" />
          )}
        </div>
        {searchResults.length > 0 && (
          <div className="mt-3 space-y-2">
            {searchResults.map((u) => (
              <div key={u.id} className="flex items-center gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5">
                <Avatar url={u.avatar_url} name={u.display_name} size={36} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{u.display_name}</p>
                </div>
                <button
                  onClick={() => sendRequest(u.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500 text-white text-xs font-semibold hover:bg-blue-600 transition"
                >
                  <UserPlus className="w-3.5 h-3.5" /> {t('social.add')}
                </button>
              </div>
            ))}
          </div>
        )}
        {searchQuery.trim() && !searching && searchResults.length === 0 && (
          <p className="mt-3 text-sm text-slate-400 text-center py-4">{t('social.noResults')}</p>
        )}
      </div>

      {/* Pending requests */}
      {pendingRequests.length > 0 && (
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3 px-1">{t('social.pendingRequests')}</h2>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {pendingRequests.map((req) => {
              const p = profiles.get(req.requester_id);
              return (
                <div key={req.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar url={p?.avatar_url} name={p?.display_name ?? '?'} size={40} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{p?.display_name ?? 'Unknown'}</p>
                    <p className="text-[11px] text-slate-400">{t('social.wantsToConnect')}</p>
                  </div>
                  <button onClick={() => respondRequest(req.id, 'accepted')} className="flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 transition">
                    <Check className="w-4 h-4" />
                  </button>
                  <button onClick={() => respondRequest(req.id, 'declined')} className="flex items-center justify-center w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-500 hover:bg-red-100 hover:text-red-500 dark:hover:bg-red-950/40 transition">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sent requests */}
      {sentRequests.length > 0 && (
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3 px-1">{t('social.sentRequests')}</h2>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {sentRequests.map((req) => {
              const p = profiles.get(req.addressee_id);
              return (
                <div key={req.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar url={p?.avatar_url} name={p?.display_name ?? '?'} size={40} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{p?.display_name ?? 'Unknown'}</p>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1"><Clock className="w-3 h-3" /> {t('social.pending')}</p>
                  </div>
                  <button onClick={() => cancelRequest(req.id)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs font-semibold hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30 transition">
                    <X className="w-3.5 h-3.5" /> {t('social.cancel')}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Friends list */}
      <div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3 px-1">{t('social.friendsList')} ({friends.length})</h2>
        {friends.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-8 text-center">
            <Users className="w-10 h-10 mx-auto mb-3 text-slate-300 dark:text-slate-600" />
            <p className="text-sm text-slate-400">{t('social.noFriends')}</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {friends.map((f) => (
              <div key={f.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar url={f.avatar_url} name={f.display_name} size={40} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{f.display_name}</p>
                  {f.friends_since && (
                    <p className="text-[11px] text-slate-400">{t('social.friendsSince')} {new Date(f.friends_since).toLocaleDateString()}</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Messages Tab ───

function MessagesTab({ initialFriendId }: { initialFriendId?: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [selectedFriend, setSelectedFriend] = useState<ConversationPreview | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchConversations = useCallback(async () => {
    const { data } = await supabase.rpc('get_conversation_previews');
    const list = (data as ConversationPreview[]) ?? [];
    setConversations(list);
    setLoading(false);
    return list;
  }, []);

  useEffect(() => {
    void (async () => {
      const list = await fetchConversations();
      if (initialFriendId) {
        const target = list.find((c) => c.friend_id === initialFriendId);
        if (target) setSelectedFriend(target);
      }
    })();
  }, [initialFriendId, fetchConversations]);

  const fetchMessages = useCallback(async (friendId: string) => {
    if (!user) return;
    const { data } = await supabase
      .from('direct_messages')
      .select('*')
      .or(`and(sender_id.eq.${user.id},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${user.id}))`)
      .order('created_at', { ascending: true });
    setMessages(data ?? []);
    // Mark unread as read
    const unread = (data ?? []).filter((m) => m.recipient_id === user.id && !m.read_at);
    if (unread.length > 0) {
      await supabase.from('direct_messages').update({ read_at: new Date().toISOString() }).in('id', unread.map((m) => m.id));
    }
  }, [user]);

  useEffect(() => {
    if (selectedFriend) {
      void fetchMessages(selectedFriend.friend_id);
      // Opening the chat clears that friend's unread message notifications
      void supabase.rpc('mark_social_notifications_read', { p_type: 'direct_message' }).then(() => {
        window.dispatchEvent(new CustomEvent('notifications-changed'));
      });
      const interval = setInterval(() => fetchMessages(selectedFriend.friend_id), 5000);
      return () => clearInterval(interval);
    }
  }, [selectedFriend, fetchMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async () => {
    if (!user || !selectedFriend || !newMessage.trim()) return;
    setSending(true);
    const body = newMessage.trim();
    setNewMessage('');
    const { data: msg } = await supabase.from('direct_messages').insert({ sender_id: user.id, recipient_id: selectedFriend.friend_id, body }).select().single();
    await supabase.rpc('create_social_notification', {
      p_recipient_id: selectedFriend.friend_id,
      p_type: 'direct_message',
      p_title: selectedFriend.display_name,
      p_body: body.slice(0, 100),
      p_sender_id: user.id,
      p_resource_id: msg?.id ?? null,
    });
    setSending(false);
    void fetchMessages(selectedFriend.friend_id);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-slate-700 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (selectedFriend) {
    return (
      <div className="fade-up flex flex-col" style={{ minHeight: 'calc(100vh - 220px)' }}>
        {/* Chat header */}
        <div className="flex items-center gap-3 mb-4 px-1">
          <button onClick={() => setSelectedFriend(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition">
            <ArrowLeft className="w-5 h-5 text-slate-500" />
          </button>
          <Avatar url={selectedFriend.avatar_url} name={selectedFriend.display_name} size={36} />
          <p className="text-sm font-bold text-slate-900 dark:text-white">{selectedFriend.display_name}</p>
        </div>

        {/* Messages */}
        <div className="flex-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 overflow-y-auto space-y-3" style={{ maxHeight: '50vh' }}>
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center py-8">
              <MessageCircle className="w-10 h-10 mb-3 text-slate-300 dark:text-slate-600" />
              <p className="text-sm text-slate-400">{t('social.noMessages')}</p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.sender_id === user?.id;
              return (
                <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm ${
                    isMe
                      ? 'bg-blue-500 text-white rounded-br-md'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white rounded-bl-md'
                  }`}>
                    <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                    <p className={`text-[10px] mt-1 ${isMe ? 'text-blue-200' : 'text-slate-400'}`}>
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      {isMe && msg.read_at && ' · '}
                      {isMe && msg.read_at && <MailOpen className="w-3 h-3 inline" />}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="mt-4 flex gap-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendMessage(); } }}
            placeholder={t('social.typeMessage')}
            maxLength={2000}
            className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-400"
          />
          <button
            onClick={sendMessage}
            disabled={!newMessage.trim() || sending}
            className="flex items-center justify-center w-11 h-11 rounded-xl bg-blue-500 text-white hover:bg-blue-600 transition disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  // Conversation list
  return (
    <div className="fade-up">
      {conversations.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-8 text-center">
          <MessageSquare className="w-10 h-10 mx-auto mb-3 text-slate-300 dark:text-slate-600" />
          <p className="text-sm text-slate-400">{t('social.noFriendsForMessages')}</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {conversations.map((c) => (
            <button
              key={c.friend_id}
              onClick={() => setSelectedFriend(c)}
              className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition text-left"
            >
              <Avatar url={c.avatar_url} name={c.display_name} size={42} />
              <div className="flex-1 min-w-0">
                <p className={`text-sm truncate ${c.unread_count > 0 ? 'font-extrabold text-slate-900 dark:text-white' : 'font-semibold text-slate-700 dark:text-slate-300'}`}>{c.display_name}</p>
                <p className={`text-[11px] truncate ${c.unread_count > 0 ? 'font-semibold text-slate-600 dark:text-slate-300' : 'text-slate-400'}`}>
                  {c.last_sender_id === user?.id ? t('social.you') + ': ' : ''}{c.last_message}
                </p>
              </div>
              {c.unread_count > 0 ? (
                <span className="flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-cyan-500 text-white text-[10px] font-extrabold flex-shrink-0">{c.unread_count > 99 ? '99+' : c.unread_count}</span>
              ) : (
                <MessageCircle className="w-5 h-5 text-slate-300 dark:text-slate-600 flex-shrink-0" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Templates Tab ───

function TemplatesTab() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [friends, setFriends] = useState<FriendUser[]>([]);
  const [myTemplates, setMyTemplates] = useState<UserTemplate[]>([]);
  const [sharedToMe, setSharedToMe] = useState<SharedTemplate[]>([]);
  const [sharedByMe, setSharedByMe] = useState<SharedTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showShareModal, setShowShareModal] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<UserTemplate | null>(null);
  const [selectedFriendId, setSelectedFriendId] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [sharing, setSharing] = useState(false);
  const [sharerProfiles, setSharerProfiles] = useState<Map<string, { display_name: string; avatar_url: string | null }>>(new Map());

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [friendsRes, templatesRes, receivedRes, sentRes] = await Promise.all([
      supabase.rpc('get_friends'),
      supabase.from('user_templates').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
      supabase.from('shared_templates').select('*').eq('recipient_id', user.id).order('created_at', { ascending: false }),
      supabase.from('shared_templates').select('*').eq('sharer_id', user.id).order('created_at', { ascending: false }),
    ]);
    setFriends((friendsRes.data as FriendUser[]) ?? []);
    setMyTemplates((templatesRes.data as UserTemplate[]) ?? []);
    setSharedToMe((receivedRes.data as SharedTemplate[]) ?? []);
    setSharedByMe((sentRes.data as SharedTemplate[]) ?? []);

    // Load sharer profiles
    const received = (receivedRes.data as SharedTemplate[]) ?? [];
    if (received.length > 0) {
      const ids = [...new Set(received.map((s) => s.sharer_id))];
      const { data: profs } = await supabase.from('profiles').select('id, display_name, avatar_url').in('id', ids);
      if (profs) {
        const m = new Map<string, { display_name: string; avatar_url: string | null }>();
        profs.forEach((p) => m.set(p.id, { display_name: p.display_name, avatar_url: p.avatar_url }));
        setSharerProfiles(m);
      }
    }
    setLoading(false);
  }, [user]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const shareTemplate = async () => {
    if (!user || !selectedTemplate || !selectedFriendId) return;
    setSharing(true);
    const { data: shared } = await supabase.from('shared_templates').insert({
      sharer_id: user.id,
      recipient_id: selectedFriendId,
      template_id: selectedTemplate.id,
      template_name: selectedTemplate.name,
      template_tasks: selectedTemplate.tasks,
      message: shareMessage.trim() || null,
    }).select().single();
    const friend = friends.find((f) => f.id === selectedFriendId);
    await supabase.rpc('create_social_notification', {
      p_recipient_id: selectedFriendId,
      p_type: 'template_shared',
      p_title: selectedTemplate.name,
      p_body: (friend?.display_name ?? '') + ' ' + t('social.notifTemplateShared'),
      p_sender_id: user.id,
      p_resource_id: shared?.id ?? null,
    });
    setSharing(false);
    setShowShareModal(false);
    setSelectedTemplate(null);
    setSelectedFriendId('');
    setShareMessage('');
    void loadAll();
  };

  const acceptTemplate = async (shared: SharedTemplate) => {
    if (!user) return;
    // Import as a new template
    await supabase.from('user_templates').insert({
      user_id: user.id,
      name: shared.template_name,
      tasks: shared.template_tasks,
    });
    await supabase.from('shared_templates').update({ accepted_at: new Date().toISOString() }).eq('id', shared.id);
    void supabase.rpc('mark_social_notifications_read', { p_type: 'template_shared' }).then(() => {
      window.dispatchEvent(new CustomEvent('notifications-changed'));
    });
    void loadAll();
  };

  const deleteShared = async (id: string) => {
    await supabase.from('shared_templates').delete().eq('id', id);
    void supabase.rpc('mark_social_notifications_read', { p_type: 'template_shared' }).then(() => {
      window.dispatchEvent(new CustomEvent('notifications-changed'));
    });
    void loadAll();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-slate-700 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 fade-up">
      {/* My templates - share section */}
      <div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3 px-1">{t('social.myTemplates')}</h2>
        {myTemplates.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-8 text-center">
            <LayoutList className="w-10 h-10 mx-auto mb-3 text-slate-300 dark:text-slate-600" />
            <p className="text-sm text-slate-400">{t('social.noTemplates')}</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {myTemplates.map((tmpl) => {
              const sharedCount = sharedByMe.filter((s) => s.template_id === tmpl.id).length;
              return (
                <div key={tmpl.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/40 flex items-center justify-center flex-shrink-0">
                    <LayoutList className="w-5 h-5 text-blue-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{tmpl.name}</p>
                    <p className="text-[11px] text-slate-400">{(tmpl.tasks as UserTemplateTask[]).length} {t('social.tasksCount')}</p>
                  </div>
                  {sharedCount > 0 && (
                    <span className="text-[11px] text-slate-400 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">
                      {sharedCount} {t('social.shared')}
                    </span>
                  )}
                  <button
                    onClick={() => { setSelectedTemplate(tmpl); setShowShareModal(true); }}
                    disabled={friends.length === 0}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500 text-white text-xs font-semibold hover:bg-blue-600 transition disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Share2 className="w-3.5 h-3.5" /> {t('social.share')}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Received templates */}
      <div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3 px-1">{t('social.receivedTemplates')}</h2>
        {sharedToMe.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-8 text-center">
            <Download className="w-10 h-10 mx-auto mb-3 text-slate-300 dark:text-slate-600" />
            <p className="text-sm text-slate-400">{t('social.noReceivedTemplates')}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sharedToMe.map((shared) => {
              const sharer = sharerProfiles.get(shared.sharer_id);
              return (
                <div key={shared.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <Avatar url={sharer?.avatar_url} name={sharer?.display_name ?? '?'} size={36} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{sharer?.display_name ?? 'Unknown'}</p>
                      <p className="text-[11px] text-slate-400">{new Date(shared.created_at).toLocaleDateString()}</p>
                    </div>
                    {shared.accepted_at ? (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-500 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/30">
                        <Check className="w-3 h-3" /> {t('social.imported')}
                      </span>
                    ) : (
                      <button
                        onClick={() => deleteShared(shared.id)}
                        className="flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5 mb-3">
                    <div className="flex items-center gap-2 mb-1">
                      <LayoutList className="w-4 h-4 text-blue-500" />
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{shared.template_name}</p>
                    </div>
                    <p className="text-[11px] text-slate-400">{shared.template_tasks.length} {t('social.tasksCount')}</p>
                  </div>
                  {shared.message && (
                    <p className="text-sm text-slate-600 dark:text-slate-300 italic mb-3 px-1">"{shared.message}"</p>
                  )}
                  {!shared.accepted_at && (
                    <button
                      onClick={() => acceptTemplate(shared)}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-semibold hover:bg-blue-600 transition"
                    >
                      <Download className="w-4 h-4" /> {t('social.importTemplate')}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Share modal */}
      {showShareModal && selectedTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowShareModal(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 max-w-md w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/40 flex items-center justify-center">
                <Share2 className="w-5 h-5 text-blue-500" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">{t('social.shareTemplate')}</h3>
                <p className="text-xs text-slate-400">{selectedTemplate.name}</p>
              </div>
            </div>

            {/* Friend selection */}
            <label className="text-xs font-semibold text-slate-500 mb-1.5 block">{t('social.selectFriend')}</label>
            <div className="space-y-2 mb-4 max-h-48 overflow-y-auto">
              {friends.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSelectedFriendId(f.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border-2 transition text-left ${
                    selectedFriendId === f.id
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <Avatar url={f.avatar_url} name={f.display_name} size={32} />
                  <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{f.display_name}</span>
                  {selectedFriendId === f.id && <Check className="w-4 h-4 text-blue-500 ml-auto" />}
                </button>
              ))}
            </div>

            {/* Optional message */}
            <label className="text-xs font-semibold text-slate-500 mb-1.5 block">{t('social.optionalMessage')}</label>
            <textarea
              value={shareMessage}
              onChange={(e) => setShareMessage(e.target.value)}
              placeholder={t('social.messagePlaceholder')}
              maxLength={500}
              rows={3}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-400 resize-none mb-4"
            />

            <div className="flex gap-2">
              <button
                onClick={() => { setShowShareModal(false); setSelectedFriendId(''); setShareMessage(''); }}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              >
                {t('social.cancel')}
              </button>
              <button
                onClick={shareTemplate}
                disabled={!selectedFriendId || sharing}
                className="flex-1 px-4 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-semibold hover:bg-blue-600 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sharing ? t('social.sharing') : t('social.send')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Avatar helper ───

function Avatar({ url, name, size }: { url: string | null; name: string; size: number }) {
  const initials = name.slice(0, 2).toUpperCase();
  if (url) {
    return <img src={url} alt={name} className="rounded-full object-cover flex-shrink-0" style={{ width: size, height: size }} />;
  }
  return (
    <div
      className="rounded-full bg-gradient-to-br from-blue-400 to-cyan-500 flex items-center justify-center text-white font-bold flex-shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.35 }}
    >
      {initials}
    </div>
  );
}
