import { useState, useRef, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { supabase, type Profile, type UserType } from '@/lib/supabase';
import {
  Calendar, CalendarDays, CalendarCheck2, BarChart3, User, LogOut, Settings, Bell, AlarmClock, Inbox, LayoutDashboard, Timer, Wallet, Users, Sparkles,
  ChevronDown, Moon, Sun,
} from 'lucide-react';

interface BadgeCounts {
  total: number;
  social: number;
  general: number;
}

export type NavTab = 'planner' | 'calendar' | 'stats' | 'notifications' | 'reminders' | 'pomodoro' | 'budget' | 'social' | 'ai' | 'profile' | 'settings' | 'admin';

const TYPE_EMOJIS: Record<UserType, string> = {
  student: '🎓', freelancer: '💻', employee: '💼', other: '✨',
};

interface SidebarProps {
  tab: NavTab;
  setTab: (t: NavTab) => void;
  dark: boolean;
  setDark: (v: boolean) => void;
  onSignOut: () => Promise<void>;
}

export default function Sidebar({ tab, setTab, dark, setDark, onSignOut }: SidebarProps) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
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
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const typeEmoji = profile ? TYPE_EMOJIS[profile.user_type] : TYPE_EMOJIS.other;
  const avatarUrl = profile?.avatar_url;

  const navItems: { key: NavTab; labelKey: string; label?: string; icon: typeof Calendar }[] = [
    { key: 'planner', labelKey: 'nav.planner', icon: Calendar },
    { key: 'calendar', labelKey: 'nav.calendar', icon: CalendarDays },
    { key: 'stats', labelKey: 'nav.stats', icon: BarChart3 },
    { key: 'notifications', labelKey: 'nav.notifications', icon: Bell },
    { key: 'reminders', labelKey: 'nav.reminders', icon: AlarmClock },
    { key: 'pomodoro', labelKey: 'nav.pomodoro', icon: Timer },
    { key: 'budget', labelKey: 'nav.budget', icon: Wallet },
    { key: 'social', labelKey: 'nav.social', icon: Users },
    { key: 'ai', labelKey: 'nav.ai', icon: Sparkles },
    { key: 'profile', labelKey: 'nav.profile', icon: User },
    { key: 'settings', labelKey: 'nav.settings', icon: Settings },
    ...(profile?.is_staff ? [{ key: 'admin' as NavTab, labelKey: 'admin.inbox', label: 'Dashboard Admin', icon: LayoutDashboard }] : []),
  ];

  return (
    <aside className="hidden md:flex flex-col w-64 h-screen sticky top-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30">
      {/* Logo */}
      <div className="px-6 py-6 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-[#3f55e8] via-[#6d4fe8] to-[#16c6a1] flex items-center justify-center shadow-lg shadow-blue-500/20">
            <CalendarCheck2 className="w-5 h-5 text-white" strokeWidth={2.5} />
            <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 border-2 border-white dark:border-slate-900" />
          </div>
          <div>
            <h1 className="font-extrabold text-slate-900 dark:text-white text-lg leading-none tracking-tight">{t('app.name')}</h1>
            <p className="text-[10px] text-slate-400 mt-0.5 font-medium">{t('app.tagline')}</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200 group relative overflow-hidden ${
                active
                  ? 'bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow-lg shadow-blue-500/25'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {active && <div className="absolute left-0 top-0 bottom-0 w-1 bg-white/40 rounded-r-full" />}
              <Icon className={`w-5 h-5 transition-transform group-hover:scale-110 ${active ? 'scale-105' : ''}`} />
              <span>{item.label ?? t(item.labelKey)}</span>
              {item.key === 'notifications' && badges.general > 0 && (
                <span className="ml-auto flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold">{badges.general > 99 ? '99+' : badges.general}</span>
              )}
              {item.key === 'social' && badges.social > 0 && (
                <span className="ml-auto flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-cyan-500 text-white text-[10px] font-extrabold">{badges.social > 99 ? '99+' : badges.social}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Theme toggle */}
      <div className="px-3 pb-2">
        <button
          onClick={() => setDark(!dark)}
          className="w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition group"
        >
          <span className="flex items-center gap-2">
            {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-blue-500" />}
            {dark ? t('theme.toggleLight') : t('theme.toggleDark')}
          </span>
          <span className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-300 flex-shrink-0 shadow-inner"
            style={{ backgroundColor: dark ? '#1e3a5f' : '#dbeafe' }}
          >
            <span
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-md transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
              style={{ transform: dark ? 'translateX(22px)' : 'translateX(2px)' }}
            >
              {dark
                ? <Moon className="w-3 h-3 text-slate-700" />
                : <Sun className="w-3 h-3 text-amber-500" />}
            </span>
          </span>
        </button>
      </div>

      {/* Profile section with dropdown */}
      <div className="relative px-3 pb-4 border-t border-slate-100 dark:border-slate-800 pt-3" ref={dropdownRef}>
        <button
          onClick={() => setDropdownOpen(!dropdownOpen)}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
            dropdownOpen ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <div className="relative w-10 h-10 rounded-full overflow-hidden bg-gradient-to-br from-blue-400 to-indigo-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0 ring-2 ring-white dark:ring-slate-800 shadow-md">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              <span className="text-lg">{typeEmoji}</span>
            )}
          </div>
          <div className="flex-1 text-left min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {profile?.display_name || user?.email?.split('@')[0] || 'User'}
            </p>
            <p className="text-[10px] text-slate-400 truncate">{user?.email}</p>
          </div>
          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`} />
        </button>

        {/* Dropdown */}
        {dropdownOpen && (
          <div className="absolute bottom-full left-3 right-3 mb-2 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 overflow-hidden animate-[grow_0.15s_ease-out] origin-bottom">
            <button
              onClick={() => { setTab('profile'); setDropdownOpen(false); }}
              className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
            >
              <User className="w-4 h-4 text-slate-400" />
              {t('nav.profile')}
            </button>
            <button
              onClick={() => { setTab('settings'); setDropdownOpen(false); }}
              className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
            >
              <Settings className="w-4 h-4 text-slate-400" />
              {t('nav.settings')}
            </button>
            {profile?.is_staff && (
              <button
                onClick={() => { setTab('admin'); setDropdownOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition ${tab === 'admin' ? 'text-blue-600 bg-blue-50 dark:bg-blue-950/30' : 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30'}`}
              >
                <LayoutDashboard className="w-4 h-4" />
                Dashboard Admin
              </button>
            )}
            <div className="h-px bg-slate-100 dark:bg-slate-700" />
            <button
              onClick={onSignOut}
              className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition"
            >
              <LogOut className="w-4 h-4" />
              {t('signout.title')}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
