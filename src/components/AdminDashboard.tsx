import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3, CheckCircle2, Clock3, Inbox, LayoutDashboard, Mail, MessageCircle,
  Search, Send, ShieldAlert, ShieldCheck, Users, Headphones, ScrollText, Megaphone, Settings,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import SupportInbox from '@/components/admin/SupportInbox';
import UsersPanel from '@/components/admin/UsersPanel';
import OverviewPanel from '@/components/admin/OverviewPanel';
import ITServicesPanel from '@/components/admin/ITServicesPanel';
import ActivityLogPanel from '@/components/admin/ActivityLogPanel';
import AnnouncementsPanel from '@/components/admin/AnnouncementsPanel';
import SystemSettingsPanel from '@/components/admin/SystemSettingsPanel';

type AdminTab = 'overview' | 'users' | 'support' | 'it' | 'activity' | 'announcements' | 'settings';

interface AdminUser {
  id: string;
  email: string;
  display_name: string | null;
  user_type: string;
  is_staff: boolean;
  is_super_admin: boolean;
  is_suspended: boolean;
  suspended_at: string | null;
  last_seen_at: string | null;
  created_at: string;
}

type MessageStatus = 'new' | 'in_progress' | 'resolved';

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: MessageStatus;
  reply: string | null;
  created_at: string;
  replied_at: string | null;
}

export type { AdminUser, ContactMessage, MessageStatus };

export default function AdminDashboard() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [itPendingCount, setItPendingCount] = useState(0);

  const loadUsers = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_list_profiles');
    if (!error && data) setUsers(data as AdminUser[]);
  }, []);

  const loadMessages = useCallback(async () => {
    const { data, error } = await supabase.from('contact_messages').select('*').order('created_at', { ascending: false });
    if (!error && data) setMessages(data as ContactMessage[]);
  }, []);

  useEffect(() => {
    (async () => {
      await Promise.all([loadUsers(), loadMessages()]);
      if (user) {
        const { data } = await supabase.from('profiles').select('is_super_admin, is_staff').eq('id', user.id).maybeSingle();
        if (data) {
          setIsSuperAdmin(data.is_super_admin);
          setIsStaff(data.is_staff);
          if (data.is_super_admin) {
            const { data: reqData } = await supabase.rpc('admin_list_change_requests');
            if (reqData) setItPendingCount((reqData as { status: string }[]).filter((r) => r.status === 'pending').length);
          }
        }
      }
      setLoading(false);
    })();
  }, [user, loadUsers, loadMessages]);

  useEffect(() => {
    const interval = setInterval(() => {
      loadUsers();
    }, 30000);
    return () => clearInterval(interval);
  }, [loadUsers]);

  const onlineCount = useMemo(() => {
    const now = Date.now();
    return users.filter((u) => u.last_seen_at && now - new Date(u.last_seen_at).getTime() < 120000).length;
  }, [users]);

  const tabs: { key: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { key: 'overview', label: t('admin.tabOverview'), icon: LayoutDashboard },
    { key: 'users', label: t('admin.tabUsers'), icon: Users },
    { key: 'support', label: t('admin.tabSupport'), icon: Inbox },
    { key: 'it', label: t('admin.tabIT'), icon: Headphones },
    { key: 'activity', label: t('admin.tabActivity'), icon: ScrollText },
    { key: 'announcements', label: t('admin.tabAnnouncements'), icon: Megaphone },
    { key: 'settings', label: t('admin.tabSettings'), icon: Settings },
  ];

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-slate-200 border-t-blue-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 transition-colors md:p-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                <ShieldAlert className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{t('admin.title')}</h1>
                <p className="text-sm text-slate-500">{t('admin.sub')}</p>
              </div>
            </div>
          </div>
          <div className="flex gap-2 text-xs font-bold flex-wrap">
            <Stat label={t('admin.totalUsers')} value={users.length} />
            <Stat label={t('admin.onlineNow')} value={onlineCount} accent="emerald" />
            <Stat label={t('admin.openTickets')} value={messages.filter((m) => m.status !== 'resolved').length} accent="blue" />
            <Stat label={t('admin.itPending')} value={itPendingCount} accent="amber" />
          </div>
        </header>

        <div className="mb-6 flex gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800/60 w-fit max-w-full overflow-x-auto scrollbar-hide">
          {tabs.map((tb) => {
            const Icon = tb.icon;
            const active = tab === tb.key;
            return (
              <button
                key={tb.key}
                onClick={() => setTab(tb.key)}
                className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition flex-shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tb.label}
              </button>
            );
          })}
        </div>

        {tab === 'overview' && <OverviewPanel users={users} messages={messages} onlineCount={onlineCount} />}
        {tab === 'users' && <UsersPanel users={users} isSuperAdmin={isSuperAdmin} isStaff={isStaff} onRefresh={loadUsers} />}
        {tab === 'support' && <SupportInbox messages={messages} setMessages={setMessages} />}
        {tab === 'it' && isSuperAdmin && <ITServicesPanel />}
        {tab === 'activity' && <ActivityLogPanel />}
        {tab === 'announcements' && <AnnouncementsPanel />}
        {tab === 'settings' && <SystemSettingsPanel />}
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: 'emerald' | 'blue' | 'amber' }) {
  const colorClass = accent === 'emerald'
    ? 'text-emerald-600 dark:text-emerald-400'
    : accent === 'blue'
      ? 'text-blue-600 dark:text-blue-400'
      : accent === 'amber'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-slate-900 dark:text-white';
  return (
    <div className="rounded-xl bg-white px-3 py-2 text-center shadow-sm dark:bg-slate-900">
      <p className={`text-lg font-extrabold ${colorClass}`}>{value}</p>
      <p className="text-[9px] uppercase tracking-wider text-slate-400">{label}</p>
    </div>
  );
}
