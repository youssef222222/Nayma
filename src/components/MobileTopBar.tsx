import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { supabase, type Profile, type UserType } from '@/lib/supabase';
import { CalendarCheck2, ChevronDown, Inbox, LogOut, Moon, Sun, User, AlarmClock, Timer, Wallet, Users, Sparkles } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import type { NavTab } from '@/components/Sidebar';

interface BadgeCounts {
  total: number;
  social: number;
  general: number;
}

const TYPE_EMOJIS: Record<UserType, string> = {
  student: '🎓', freelancer: '💻', employee: '💼', other: '✨',
};

interface MobileTopBarProps {
  tab: NavTab;
  setTab: (t: NavTab) => void;
  dark: boolean;
  setDark: (v: boolean) => void;
  onSignOut: () => Promise<void>;
}

export default function MobileTopBar({ tab, setTab, dark, setDark, onSignOut }: MobileTopBarProps) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [badges, setBadges] = useState<BadgeCounts>({ total: 0, social: 0, general: 0 });

  useEffect(() => {
    if (!user) return;
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle().then(({ data }) => {
      if (data) setProfile(data);
    });
    const refresh = () => {
      supabase.rpc('get_unread_notification_counts').then(({ data }) => {
        if (data) setBadges(data as BadgeCounts);
      });
    };
    refresh();
    const interval = setInterval(refresh, 30000);
    const onNotificationsChanged = () => refresh();
    window.addEventListener('notifications-changed', onNotificationsChanged);
    return () => { clearInterval(interval); window.removeEventListener('notifications-changed', onNotificationsChanged); };
  }, [user, tab]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const avatarUrl = profile?.avatar_url;
  const emoji = profile ? TYPE_EMOJIS[profile.user_type] : '✨';

  const tabs: { key: NavTab; labelKey: string; label?: string; icon: typeof User }[] = [
    { key: 'planner', labelKey: 'nav.planner', icon: User },
    { key: 'calendar', labelKey: 'nav.calendar', icon: User },
    { key: 'stats', labelKey: 'nav.stats', icon: User },
    { key: 'notifications', labelKey: 'nav.notifications', icon: User },
    { key: 'reminders', labelKey: 'nav.reminders', icon: AlarmClock },
    { key: 'pomodoro', labelKey: 'nav.pomodoro', icon: Timer },
    { key: 'budget', labelKey: 'nav.budget', icon: Wallet },
    { key: 'social', labelKey: 'nav.social', icon: Users },
    { key: 'ai', labelKey: 'nav.ai', icon: Sparkles },
    { key: 'profile', labelKey: 'nav.profile', icon: User },
    { key: 'settings', labelKey: 'nav.settings', icon: User },
    ...(profile?.is_staff ? [{ key: 'admin' as NavTab, labelKey: 'admin.inbox', label: 'Dashboard Admin', icon: Inbox }] : []),
  ];

  return (
    <header className="md:hidden sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-[#3f55e8] via-[#6d4fe8] to-[#16c6a1] flex items-center justify-center shadow-lg shadow-blue-500/20">
            <CalendarCheck2 className="w-5 h-5 text-white" strokeWidth={2.5} />
          </div>
          <span className="font-extrabold text-slate-900 dark:text-white tracking-tight">{t('app.name')}</span>
        </div>

        <div className="flex items-center gap-1">
          <button onClick={() => setDark(!dark)}
            className="relative inline-flex h-7 w-12 items-center rounded-full transition-colors duration-300 flex-shrink-0 shadow-inner"
            style={{ backgroundColor: dark ? '#1e3a5f' : '#dbeafe' }}
            title={dark ? t('theme.toggleLight') : t('theme.toggleDark')}
          >
            <span
              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-md transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
              style={{ transform: dark ? 'translateX(22px)' : 'translateX(2px)' }}
            >
              {dark
                ? <Moon className="w-3.5 h-3.5 text-slate-700" />
                : <Sun className="w-3.5 h-3.5 text-amber-500" />}
            </span>
          </button>
          <div className="relative" ref={menuRef}>
            <button onClick={() => setMenuOpen(!menuOpen)} className="flex items-center gap-1 pl-1 pr-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition">
              <div className="w-8 h-8 rounded-full overflow-hidden bg-gradient-to-br from-blue-400 to-indigo-600 flex items-center justify-center text-white text-sm font-bold ring-2 ring-white dark:ring-slate-800 shadow">
                {avatarUrl ? <img src={avatarUrl} alt="" className="w-full h-full object-cover" /> : <span>{emoji}</span>}
              </div>
              <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full mt-2 w-52 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 overflow-hidden">
                {tabs.map((tabItem) => {
                  const Icon = tabItem.icon;
                  return (
                    <button key={tabItem.key} onClick={() => { setTab(tabItem.key); setMenuOpen(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition ${tab === tabItem.key ? 'text-blue-600 bg-blue-50 dark:bg-blue-950/30' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
                      <Icon className="w-4 h-4 text-slate-400" />
                      {tabItem.label ?? t(tabItem.labelKey)}
                      {tabItem.key === 'notifications' && badges.general > 0 && (
                        <span className="ml-auto flex items-center justify-center min-w-[18px] h-4.5 px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold" style={{ minHeight: 18 }}>{badges.general > 99 ? '99+' : badges.general}</span>
                      )}
                      {tabItem.key === 'social' && badges.social > 0 && (
                        <span className="ml-auto flex items-center justify-center min-w-[18px] h-4.5 px-1 rounded-full bg-cyan-500 text-white text-[9px] font-extrabold" style={{ minHeight: 18 }}>{badges.social > 99 ? '99+' : badges.social}</span>
                      )}
                    </button>
                  );
                })}
                <div className="h-px bg-slate-100 dark:bg-slate-700" />
                <button onClick={onSignOut} className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition">
                  <LogOut className="w-4 h-4" />
                  {t('signout.title')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tab strip */}
      <div className="flex px-4 pb-2 gap-1">
        {tabs.map((tabItem) => (
          <button key={tabItem.key} onClick={() => setTab(tabItem.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 ${tab === tabItem.key ? 'bg-blue-500 text-white shadow-md shadow-blue-500/30' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
            {tabItem.label ?? t(tabItem.labelKey)}
            {tabItem.key === 'notifications' && badges.general > 0 && (
              <span className="flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold">{badges.general > 99 ? '99+' : badges.general}</span>
            )}
            {tabItem.key === 'social' && badges.social > 0 && (
              <span className="flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-white text-cyan-600 text-[9px] font-extrabold">{badges.social > 99 ? '99+' : badges.social}</span>
            )}
          </button>
        ))}
      </div>
    </header>
  );
}
