import { useState, useEffect, useCallback } from 'react';
import { supabase, type Profile, type UserType } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n, LANGS, type Lang } from '@/lib/i18n';
import {
  Settings, Moon, Sun, Globe, Bell, Palette, Shield, LogOut, Coins,
  Check, Sparkles, SlidersHorizontal, KeyRound, Trash2, AlertTriangle,
  Eye, EyeOff, Download, FileText, Table, ListTodo, AlarmClock, Timer, Wallet,
} from 'lucide-react';
import { CURRENCIES, getCurrencyCode, setCurrency } from '@/lib/currency';
import { exportData, type ExportDataType, type ExportFormat } from '@/lib/export';

const TYPE_META: Record<UserType, { labelKey: string; emoji: string; color: string }> = {
  student: { labelKey: 'type.student', emoji: '🎓', color: 'from-violet-500 to-purple-600' },
  freelancer: { labelKey: 'type.freelancer', emoji: '💻', color: 'from-blue-500 to-cyan-600' },
  employee: { labelKey: 'type.employee', emoji: '💼', color: 'from-emerald-500 to-teal-600' },
  other: { labelKey: 'type.other', emoji: '✨', color: 'from-amber-500 to-orange-600' },
};

interface SettingsScreenProps {
  dark: boolean;
  setDark: (v: boolean) => void;
  onSignOut: () => Promise<void>;
}

export default function SettingsScreen({ dark, setDark, onSignOut }: SettingsScreenProps) {
  const { user } = useAuth();
  const { t, lang, setLang } = useI18n();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userType, setUserType] = useState<UserType>('other');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currencyCode, setCurrencyCode] = useState(getCurrencyCode());
  const [notificationsOn, setNotificationsOn] = useState(true);

  // Change password state
  const [showPassForm, setShowPassForm] = useState(false);
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPasses, setShowPasses] = useState(false);
  const [passLoading, setPassLoading] = useState(false);
  const [passMsg, setPassMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Delete account state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState(false);

  // Export state
  const [exporting, setExporting] = useState<ExportDataType | null>(null);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const isSuperAdmin = profile?.is_super_admin ?? false;
  const isStaff = profile?.is_staff ?? false;

  const fetchProfile = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (data) {
      setProfile(data);
      setUserType(data.user_type);
      setNotificationsOn(data.notifications_enabled ?? true);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const saveUserType = async (type: UserType) => {
    if (!user) return;
    setUserType(type);
    setSaving(true);
    setSaved(false);
    const { error } = await supabase.from('profiles').update({ user_type: type }).eq('id', user.id);
    if (!error) {
      setProfile((prev) => prev ? { ...prev, user_type: type } : prev);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    }
    setSaving(false);
  };

  const toggleNotifications = async () => {
    if (!user) return;
    const newValue = !notificationsOn;
    setNotificationsOn(newValue);
    await supabase.from('profiles').update({ notifications_enabled: newValue }).eq('id', user.id);
    setProfile((prev) => prev ? { ...prev, notifications_enabled: newValue } : prev);
  };

  const handleChangePassword = async () => {
    setPassMsg(null);
    if (newPass.length < 6) {
      setPassMsg({ type: 'error', text: t('settings.passwordTooShort') });
      return;
    }
    if (newPass !== confirmPass) {
      setPassMsg({ type: 'error', text: t('settings.passwordMismatch') });
      return;
    }
    setPassLoading(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: user!.email!,
      password: currentPass,
    });
    if (signInError) {
      setPassMsg({ type: 'error', text: t('settings.passwordError') });
      setPassLoading(false);
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password: newPass });
    if (updateError) {
      setPassMsg({ type: 'error', text: t('settings.passwordError') });
    } else {
      setPassMsg({ type: 'success', text: t('settings.passwordUpdated') });
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      setTimeout(() => { setShowPassForm(false); setPassMsg(null); }, 2500);
    }
    setPassLoading(false);
  };

  const handleDeleteAccount = async () => {
    setDeleteLoading(true);
    setDeleteError(false);
    const { error } = await supabase.rpc('self_delete_account');
    if (error) {
      setDeleteError(true);
      setDeleteLoading(false);
      return;
    }
    await onSignOut();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-slate-700 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  const typeMeta = profile ? TYPE_META[profile.user_type] : TYPE_META.other;

  return (
    <div className="min-h-screen transition-colors pb-12 p-4 md:p-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-6 fade-up">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 dark:from-slate-200 dark:to-white flex items-center justify-center shadow-lg">
              <Settings className="w-5 h-5 text-white dark:text-slate-900" />
            </div>
            {t('settings.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-1.5 ml-12">{t('settings.sub')}</p>
        </div>

        {/* Apparence section */}
        <SectionTitle icon={SlidersHorizontal} title={t('settings.appearance')} desc={t('settings.appearanceDesc')} />
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm mb-6 overflow-hidden fade-up">
          <div className="px-5 py-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0">
              {dark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-amber-500" />}
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{dark ? t('settings.modeDark') : t('settings.modeLight')}</p>
              <p className="text-xs text-slate-400">{t('settings.modeSub')}</p>
            </div>
            <Toggle dark={dark} setDark={setDark} />
          </div>
        </div>

        {/* Type section */}
        <SectionTitle icon={Sparkles} title={t('settings.yourType')} desc={t('settings.yourTypeDesc')} />
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm mb-6 p-5 fade-up">
          <div className="flex items-center gap-3 mb-4">
            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${typeMeta.color} flex items-center justify-center text-white text-lg flex-shrink-0`}>
              {typeMeta.emoji}
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('settings.yourTypeQ')}</p>
              <p className="text-xs text-slate-400">{t('settings.yourTypeSub')}</p>
            </div>
            {saving && <span className="text-xs text-slate-400">{t('common.loading')}</span>}
            {saved && (
              <span className="text-xs text-emerald-500 font-medium flex items-center gap-1 animate-[grow_0.2s_ease-out]">
                <Check className="w-3.5 h-3.5" /> {t('settings.saved')}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(Object.keys(TYPE_META) as UserType[]).map((ut) => {
              const meta = TYPE_META[ut];
              const active = ut === userType;
              return (
                <button
                  key={ut}
                  onClick={() => saveUserType(ut)}
                  className={`flex flex-col items-center gap-1.5 px-2 py-3 rounded-xl border-2 transition-all hover:scale-[1.03] active:scale-[0.98] ${
                    active
                      ? `border-transparent bg-gradient-to-br ${meta.color} text-white shadow-md`
                      : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="text-xl">{meta.emoji}</span>
                  <span className="text-[11px] font-bold">{t(meta.labelKey)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Language section */}
        <SectionTitle icon={Globe} title={t('settings.languageSection')} desc={t('settings.languageSectionDesc')} />
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm mb-6 p-5 fade-up">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {LANGS.map((l) => {
              const active = l.key === lang;
              return (
                <button
                  key={l.key}
                  onClick={() => setLang(l.key as Lang)}
                  className={`flex flex-col items-center gap-1.5 px-2 py-3 rounded-xl border-2 transition-all hover:scale-[1.03] active:scale-[0.98] ${
                    active
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 shadow-md ring-2 ring-blue-500/25'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="text-2xl">{l.flag}</span>
                  <span className="text-[11px] font-bold">{l.native}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Currency section */}
        <SectionTitle icon={Coins} title={t('settings.currency')} desc={t('settings.currencyDesc')} />
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm mb-6 p-5 fade-up">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CURRENCIES.map((c) => {
              const active = c.code === currencyCode;
              return (
                <button
                  key={c.code}
                  onClick={() => { setCurrencyCode(c.code); setCurrency(c.code); }}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border-2 transition-all hover:scale-[1.03] active:scale-[0.98] ${
                    active
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 shadow-md ring-2 ring-amber-500/25'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="text-base font-extrabold text-slate-700 dark:text-slate-200 flex-shrink-0 w-8 text-center">{c.symbol}</span>
                  <span className="text-[11px] font-semibold truncate">{c.code}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Préférences section */}
        <SectionTitle icon={Palette} title={t('settings.prefs')} desc={t('settings.prefsDesc')} />
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm mb-6 overflow-hidden fade-up">
          {/* Notifications */}
          <div className="w-full flex items-center gap-3 px-5 py-4">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0">
              <Bell className="w-5 h-5 text-slate-400" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('settings.notifications')}</p>
              <p className="text-xs text-slate-400">{t('settings.notificationsSub')}</p>
            </div>
            <button
              onClick={toggleNotifications}
              className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-300 flex-shrink-0 shadow-inner"
              style={{ backgroundColor: notificationsOn ? '#1e3a5f' : '#cbd5e1' }}
              aria-label="Toggle notifications"
            >
              <span
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-md transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
                style={{ transform: notificationsOn ? 'translateX(22px)' : 'translateX(2px)' }}
              >
                {notificationsOn
                  ? <Bell className="w-3 h-3 text-blue-600" />
                  : <Bell className="w-3 h-3 text-slate-400" />}
              </span>
            </button>
          </div>
        </div>

        {/* Data export section */}
        <SectionTitle icon={Download} title={t('export.title')} desc={t('export.desc')} />
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm mb-6 p-5 fade-up">
          {exportMsg && (
            <div className="mb-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-sm text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-2">
              <Check className="w-4 h-4" /> {exportMsg}
            </div>
          )}
          <div className="space-y-3">
            {([
              { key: 'tasks', icon: ListTodo, label: t('export.tasks'), desc: t('export.tasksDesc') },
              { key: 'reminders', icon: AlarmClock, label: t('export.reminders'), desc: t('export.remindersDesc') },
              { key: 'payments', icon: Coins, label: t('export.payments'), desc: t('export.paymentsDesc') },
              { key: 'pomodoro', icon: Timer, label: t('export.pomodoro'), desc: t('export.pomodoroDesc') },
              { key: 'budget', icon: Wallet, label: t('export.budget'), desc: t('export.budgetDesc') },
            ] as { key: ExportDataType; icon: typeof Download; label: string; desc: string }[]).map((item) => (
              <div key={item.key} className="flex items-center gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3">
                <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-800 flex items-center justify-center flex-shrink-0 shadow-sm">
                  <item.icon className="w-4.5 h-4.5 text-slate-500 dark:text-slate-300" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.label}</p>
                  <p className="text-[11px] text-slate-400 truncate">{item.desc}</p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    onClick={async () => {
                      setExporting(item.key);
                      setExportMsg(null);
                      await exportData(item.key, 'csv');
                      setExporting(null);
                      setExportMsg(t('export.doneCsv'));
                      setTimeout(() => setExportMsg(null), 3000);
                    }}
                    disabled={exporting !== null}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 hover:border-blue-400 hover:text-blue-600 dark:hover:border-blue-500 dark:hover:text-blue-400 transition disabled:opacity-40"
                    title="CSV"
                  >
                    <Table className="w-3.5 h-3.5" /> CSV
                  </button>
                  <button
                    onClick={async () => {
                      setExporting(item.key);
                      setExportMsg(null);
                      await exportData(item.key, 'pdf');
                      setExporting(null);
                      setExportMsg(t('export.donePdf'));
                      setTimeout(() => setExportMsg(null), 3000);
                    }}
                    disabled={exporting !== null}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-500 hover:bg-blue-600 transition disabled:opacity-40"
                    title="PDF"
                  >
                    <FileText className="w-3.5 h-3.5" /> PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
          {exporting && (
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
              <div className="w-4 h-4 border-2 border-slate-200 dark:border-slate-700 border-t-blue-500 rounded-full animate-spin" />
              {t('export.loading')}
            </div>
          )}
        </div>

        {/* Compte section */}
        <SectionTitle icon={Shield} title={t('settings.account')} desc={t('settings.accountDesc')} />
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm mb-6 overflow-hidden fade-up">
          {/* User ID */}
          <div className="px-5 py-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0">
              <Palette className="w-5 h-5 text-slate-400" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('settings.yourId')}</p>
              <p className="text-[11px] text-slate-400 font-mono truncate">{user?.id.slice(0, 8)}…{user?.id.slice(-4)}</p>
            </div>
          </div>

          <div className="h-px bg-slate-100 dark:bg-slate-800" />

          {/* Change password */}
          <div className="px-5 py-4">
            <button
              onClick={() => { setShowPassForm(!showPassForm); setPassMsg(null); }}
              className="w-full flex items-center gap-3 text-left"
            >
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0">
                <KeyRound className="w-5 h-5 text-slate-400" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('settings.changePassword')}</p>
                <p className="text-xs text-slate-400">{t('settings.changePasswordSub')}</p>
              </div>
            </button>

            {showPassForm && (
              <div className="mt-4 ml-[52px] space-y-3 animate-[grow_0.2s_ease-out]">
                <div className="relative">
                  <input
                    type={showPasses ? 'text' : 'password'}
                    placeholder={t('settings.currentPassword')}
                    value={currentPass}
                    onChange={(e) => setCurrentPass(e.target.value)}
                    className="w-full px-3 py-2.5 pr-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasses(!showPasses)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPasses ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <input
                  type={showPasses ? 'text' : 'password'}
                  placeholder={t('settings.newPassword')}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-400"
                />
                <input
                  type={showPasses ? 'text' : 'password'}
                  placeholder={t('settings.confirmPassword')}
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-400"
                />
                {passMsg && (
                  <p className={`text-xs font-medium ${passMsg.type === 'success' ? 'text-emerald-500' : 'text-red-500'}`}>
                    {passMsg.text}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    onClick={handleChangePassword}
                    disabled={passLoading || !currentPass || !newPass || !confirmPass}
                    className="px-4 py-2 rounded-lg bg-blue-500 text-white text-sm font-semibold hover:bg-blue-600 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {passLoading ? t('common.loading') : t('settings.updatePassword')}
                  </button>
                  <button
                    onClick={() => { setShowPassForm(false); setPassMsg(null); setCurrentPass(''); setNewPass(''); setConfirmPass(''); }}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                  >
                    {t('settings.cancel')}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="h-px bg-slate-100 dark:bg-slate-800" />

          {/* Delete account */}
          <div className="px-5 py-4">
            <button
              onClick={() => {
                if (isSuperAdmin) return;
                setShowDeleteConfirm(true);
                setDeleteError(false);
              }}
              disabled={isSuperAdmin}
              className="w-full flex items-center gap-3 text-left group disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950/40 flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition">
                <Trash2 className="w-5 h-5 text-red-500" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-red-500">{t('settings.deleteAccount')}</p>
                <p className="text-xs text-red-400/70">
                  {isSuperAdmin ? t('settings.cannotDeleteSuperAdmin') : t('settings.deleteAccountSub')}
                </p>
              </div>
            </button>
          </div>

          <div className="h-px bg-slate-100 dark:bg-slate-800" />

          {/* Sign out */}
          <button
            onClick={onSignOut}
            className="w-full flex items-center gap-3 px-5 py-4 hover:bg-red-50 dark:hover:bg-red-950/30 transition group"
          >
            <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950/40 flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition">
              <LogOut className="w-5 h-5 text-red-500" />
            </div>
            <div className="flex-1 text-left">
              <p className="text-sm font-semibold text-red-500">{t('signout.title')}</p>
              <p className="text-xs text-red-400/70">{t('signout.sub')}</p>
            </div>
          </button>
        </div>

        {/* Delete confirmation modal */}
        {showDeleteConfirm && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => !deleteLoading && setShowDeleteConfirm(false)}
          >
            <div
              className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 max-w-sm w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-xl bg-red-100 dark:bg-red-950/40 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-6 h-6 text-red-500" />
                </div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">{t('settings.deleteConfirmTitle')}</h3>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
                {t('settings.deleteConfirmBody')}
              </p>
              {isStaff && (
                <p className="text-sm text-amber-600 dark:text-amber-400 font-medium mb-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30">
                  {t('settings.deleteConfirmStaff')}
                </p>
              )}
              {deleteError && (
                <p className="text-sm text-red-500 font-medium mb-4">
                  {t('settings.deleteError')}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={deleteLoading}
                  className="flex-1 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                >
                  {t('settings.cancel')}
                </button>
                <button
                  onClick={handleDeleteAccount}
                  disabled={deleteLoading}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-red-500 text-white text-sm font-semibold hover:bg-red-600 transition disabled:opacity-50"
                >
                  {deleteLoading ? t('common.loading') : t('settings.deletePermanently')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-center gap-1.5 text-xs text-slate-300 dark:text-slate-600 mt-8">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{t('app.name')} · {t('app.tagline')}</span>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ icon: Icon, title, desc }: { icon: typeof Settings; title: string; desc: string }) {
  return (
    <div className="flex items-center gap-2.5 mb-3 px-1">
      <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
        <Icon className="w-4 h-4 text-slate-500 dark:text-slate-300" />
      </div>
      <div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h2>
        <p className="text-xs text-slate-400">{desc}</p>
      </div>
    </div>
  );
}

function Toggle({ dark, setDark }: { dark: boolean; setDark: (v: boolean) => void }) {
  return (
    <button
      onClick={() => setDark(!dark)}
      className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-300 flex-shrink-0 shadow-inner"
      style={{ backgroundColor: dark ? '#1e3a5f' : '#dbeafe' }}
      aria-label="Toggle theme"
    >
      <span
        className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-md transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
        style={{ transform: dark ? 'translateX(22px)' : 'translateX(2px)' }}
      >
        {dark ? <Moon className="w-3 h-3 text-slate-700" /> : <Sun className="w-3 h-3 text-amber-500" />}
      </span>
    </button>
  );
}
