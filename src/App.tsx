import { useState, useEffect, useRef } from 'react';
import { Ban, Wrench, LogOut } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import AuthScreen from '@/components/AuthScreen';
import ResetPasswordScreen from '@/components/ResetPasswordScreen';
import CompleteProfile from '@/components/CompleteProfile';
import LandingPage from '@/components/LandingPage';
import PlannerScreen from '@/components/PlannerScreen';
import CalendarScreen from '@/components/CalendarScreen';
import ProfileScreen from '@/components/ProfileScreen';
import SettingsScreen from '@/components/SettingsScreen';
import RemindersScreen from '@/components/RemindersScreen';
import StatsView from '@/components/StatsView';
import AdminDashboard from '@/components/AdminDashboard';
import Sidebar, { type NavTab } from '@/components/Sidebar';
import MobileTopBar from '@/components/MobileTopBar';
import ReminderNotifications from '@/components/ReminderNotifications';
import NotificationsScreen from '@/components/NotificationsScreen';
import PomodoroScreen from '@/components/PomodoroScreen';
import BudgetScreen from '@/components/BudgetScreen';
import SocialScreen from '@/components/SocialScreen';
import AIAssistantScreen from '@/components/AIAssistantScreen';
import MessageToast, { type SocialNavTarget } from '@/components/MessageToast';
import { supabase } from '@/lib/supabase';

function MainApp() {
  const { signOut, user, themePreference } = useAuth();
  const [tab, setTab] = useState<NavTab>('planner');
  const [plannerDate, setPlannerDate] = useState<string | undefined>(undefined);
  const [socialInitialTab, setSocialInitialTab] = useState<'friends' | 'messages' | 'templates' | undefined>(undefined);
  const [socialFriendId, setSocialFriendId] = useState<string | undefined>(undefined);

  // Initialize dark from localStorage synchronously — avoids flash on reload
  const [dark, setDark] = useState(() => {
    const stored = localStorage.getItem('planner-theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    return stored ? stored === 'dark' : prefersDark;
  });

  // Track whether we've applied the DB preference yet
  const dbPrefApplied = useRef(false);

  // When DB preference arrives, apply it (DB is source of truth for logged-in users)
  useEffect(() => {
    if (!themePreference || dbPrefApplied.current) return;
    dbPrefApplied.current = true;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const dbDark = themePreference === 'system' ? prefersDark : themePreference === 'dark';
    // Only skip save if we're actually changing the value
    if (dbDark !== dark) {
      skipNextSave.current = true;
      setDark(dbDark);
    }
  }, [themePreference]);

  // Apply dark class + persist to localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('planner-theme', dark ? 'dark' : 'light');
  }, [dark]);

  // Save theme to DB when user toggles (skip the initial mount + DB-apply transitions)
  const skipNextSave = useRef(true);
  useEffect(() => {
    if (!user) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    const newPref = dark ? 'dark' : 'light';
    supabase.from('profiles').update({ theme_preference: newPref }).eq('id', user.id).then(() => {});
  }, [dark, user]);

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors">
      <Sidebar
        tab={tab}
        setTab={setTab}
        dark={dark}
        setDark={setDark}
        onSignOut={signOut}
      />
      <MobileTopBar
        tab={tab}
        setTab={setTab}
        dark={dark}
        setDark={setDark}
        onSignOut={signOut}
      />

      <div className="flex-1 min-w-0">
        <div className="max-w-5xl mx-auto">
          {tab === 'planner' && <PlannerScreen key={plannerDate ?? 'default'} dark={dark} setDark={setDark} initialDate={plannerDate} />}
          {tab === 'calendar' && <CalendarScreen dark={dark} onJumpToDate={(ds) => { setPlannerDate(ds); setTab('planner'); }} />}
          {tab === 'stats' && <StatsView />}
          {tab === 'notifications' && <NotificationsScreen onOpenReminders={() => setTab('reminders')} onOpenSocial={(socialTab) => { setSocialInitialTab(socialTab); setSocialFriendId(undefined); setTab('social'); }} />}
          {tab === 'profile' && <ProfileScreen dark={dark} setDark={setDark} onSignOut={signOut} />}
          {tab === 'settings' && <SettingsScreen dark={dark} setDark={setDark} onSignOut={signOut} />}
          {tab === 'reminders' && <RemindersScreen />}
          {tab === 'pomodoro' && <PomodoroScreen />}
          {tab === 'budget' && <BudgetScreen />}
          {tab === 'social' && <SocialScreen key={socialInitialTab ?? 'social'} initialTab={socialInitialTab} initialFriendId={socialFriendId} />}
          {tab === 'ai' && <AIAssistantScreen />}
          {tab === 'admin' && <AdminDashboard />}
        </div>
      </div>

      <ReminderNotifications onOpenReminders={() => setTab('reminders')} />
      <MessageToast onOpenSocial={(target: SocialNavTarget) => { setSocialInitialTab(target.tab); setSocialFriendId(target.friendId); setTab('social'); }} />
    </div>
  );
}

function App() {
  const { session, loading, isSuspended, suspensionChecked, needsProfileCompletion, isPasswordRecovery, signOut, themePreference } = useAuth();
  const { t } = useI18n();
  const [authMode, setAuthMode] = useState<'signup' | 'login' | null>(null);
  const [maintenanceChecked, setMaintenanceChecked] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [isStaff, setIsStaff] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadAppState = async () => {
      const { data } = await supabase.rpc('get_public_app_state');
      let staff = false;
      if (session?.user?.id) {
        const { data: profile } = await supabase.from('profiles').select('is_staff').eq('id', session.user.id).maybeSingle();
        staff = Boolean(profile?.is_staff);
      }
      if (!cancelled) {
        setMaintenanceMode(Boolean((data as { maintenance_mode?: boolean } | null)?.maintenance_mode));
        setIsStaff(staff);
        setMaintenanceChecked(true);
      }
    };
    void loadAppState();
    return () => { cancelled = true; };
  }, [session?.user?.id]);

  if (loading || !maintenanceChecked || (session && !suspensionChecked)) {
    const prefersDark = typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const stored = typeof window !== 'undefined' ? localStorage.getItem('planner-theme') : null;
    const initialDark = stored ? stored === 'dark' : prefersDark;
    if (initialDark && typeof document !== 'undefined') {
      document.documentElement.classList.add('dark');
    } else if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('dark');
    }
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="w-8 h-8 border-[3px] border-slate-200 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (isPasswordRecovery) {
    return <ResetPasswordScreen />;
  }

  if (isSuspended) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-800 p-8 text-center">
          <div className="w-14 h-14 mx-auto mb-5 rounded-2xl bg-red-100 dark:bg-red-950/40 flex items-center justify-center">
            <Ban className="w-7 h-7 text-red-500" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white mb-2">{t('app.suspendedTitle')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {t('app.suspendedBody')}
          </p>
        </div>
      </div>
    );
  }

  if (!session) {
    if (authMode) {
      return <AuthScreen initialMode={authMode} onBack={() => setAuthMode(null)} maintenanceMode={maintenanceMode} />;
    }
    return <LandingPage onAuth={setAuthMode} maintenanceMode={maintenanceMode} />;
  }
  if (maintenanceMode && !isStaff) {
    return <MaintenanceScreen onSignOut={async () => { await signOut(); setAuthMode(null); }} />;
  }
  if (needsProfileCompletion) return <CompleteProfile />;
  return <MainApp />;
}

function MaintenanceScreen({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-950/40">
          <Wrench className="h-7 w-7 text-amber-600" />
        </div>
        <h1 className="mb-2 text-xl font-extrabold text-slate-900 dark:text-white">{t('app.maintenanceTitle')}</h1>
        <p className="mb-6 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t('app.maintenanceBody')}</p>
        <button onClick={onSignOut} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">
          <LogOut className="h-4 w-4" />
          {t('signout.title')}
        </button>
      </div>
    </div>
  );
}

export default App;
