import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Lock, Check, ArrowLeft } from 'lucide-react';

function getPalette() {
  const h = new Date().getHours();
  if (h >= 5 && h < 9) return ['#e8794a', '#5a4bb8'];
  if (h >= 9 && h < 17) return ['#2f6fed', '#1b3fa6'];
  if (h >= 17 && h < 21) return ['#d9482b', '#4b1f78'];
  return ['#1c2b66', '#0a0f2e'];
}

export default function ResetPasswordScreen() {
  const { updatePassword, clearPasswordRecovery, signOut } = useAuth();
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem('planner-theme') === 'dark');
  const [palette] = useState(getPalette);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  const handleReset = async () => {
    setErrorMsg('');
    setOkMsg('');
    if (password.length < 6) {
      setErrorMsg(t('auth.errorInvalid'));
      return;
    }
    if (password !== confirmPass) {
      setErrorMsg(t('auth.passwordMismatch'));
      return;
    }
    setLoading(true);
    const { error } = await updatePassword(password);
    if (error) {
      setErrorMsg(error);
      setLoading(false);
    } else {
      setOkMsg(t('auth.passwordReset'));
      setLoading(false);
      setTimeout(() => {
        clearPasswordRecovery();
        window.location.hash = '';
      }, 2000);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-[420px]">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl p-8">
          <div className="flex justify-center mb-5">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: `linear-gradient(135deg, ${palette[0]}22, ${palette[1]}22)` }}>
              <Lock className="h-8 w-8" style={{ color: palette[0] }} />
            </div>
          </div>

          <h1 className="text-2xl font-bold text-center text-slate-900 dark:text-white mb-2">{t('auth.resetTitle')}</h1>
          <p className="text-sm text-slate-500 text-center mb-6">{t('auth.resetSub')}</p>

          <label className="block text-sm font-semibold mb-1 text-slate-700 dark:text-slate-300">{t('auth.newPassword')}</label>
          <div className="relative">
            <Lock className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
            <input
              type="password"
              autoComplete="new-password"
              placeholder={t('auth.passwordPlaceholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleReset()}
              autoFocus
              className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
            />
          </div>

          <label className="block text-sm font-semibold mb-1 mt-3 text-slate-700 dark:text-slate-300">{t('auth.confirmPassword')}</label>
          <div className="relative">
            <Lock className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
            <input
              type="password"
              autoComplete="new-password"
              placeholder={t('auth.confirmPasswordPlaceholder')}
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleReset()}
              className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
            />
          </div>

          {errorMsg && <p className="text-red-500 text-sm mt-3 min-h-[1.4em]">{errorMsg}</p>}
          {okMsg && (
            <div className="mt-3 flex items-center gap-2 text-green-600 text-sm font-semibold">
              <Check className="w-4 h-4" />
              {okMsg}
            </div>
          )}
          {!errorMsg && !okMsg && <div className="min-h-[1.4em] mt-3" />}

          <button
            onClick={handleReset}
            disabled={loading}
            className="w-full mt-3 py-3.5 rounded-xl text-white font-bold text-base transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
            style={{ background: `linear-gradient(135deg, ${palette[0]}, ${palette[1]})` }}
          >
            {loading ? t('common.loading') : t('auth.resetPassword')}
          </button>

          <button
            onClick={async () => { await signOut(); clearPasswordRecovery(); window.location.hash = ''; }}
            className="w-full mt-2 py-2.5 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('auth.backToLogin')}
          </button>
        </div>
      </div>
    </div>
  );
}
