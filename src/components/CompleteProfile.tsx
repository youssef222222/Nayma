import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import type { UserType } from '@/lib/supabase';
import { ArrowLeft, ArrowRight, Check, User, Mail, Phone, Lock, KeyRound } from 'lucide-react';

const TYPES: { key: UserType; labelKey: string; hintKey: string; emoji: string }[] = [
  { key: 'student', labelKey: 'type.student', hintKey: 'type.student.hint', emoji: '🎓' },
  { key: 'freelancer', labelKey: 'type.freelancer', hintKey: 'type.freelancer.hint', emoji: '💻' },
  { key: 'employee', labelKey: 'type.employee', hintKey: 'type.employee.hint', emoji: '💼' },
  { key: 'other', labelKey: 'type.other', hintKey: 'type.other.hint', emoji: '✨' },
];

const TOTAL_STEPS = 3;

export default function CompleteProfile() {
  const { user, createProfile, setPassword } = useAuth();
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPasswordVal] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [selType, setSelType] = useState<UserType>('student');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const googleEmail = user?.email ?? '';
  const googleName = (user?.user_metadata?.full_name as string) || (user?.user_metadata?.name as string) || '';

  useEffect(() => {
    if (googleName && !fullName) {
      const parts = googleName.trim().split(/\s+/);
      setFullName(googleName.trim());
      if (parts.length > 1) setNickname('');
    }
  }, [googleName]);

  const stepLabels = [
    t('complete.step1'),
    t('complete.step2'),
    t('complete.step3'),
  ];
  const stepSubs = [
    t('complete.sub1'),
    t('complete.sub2'),
    t('complete.sub3'),
  ];

  const validateStep = (): boolean => {
    setErrorMsg('');
    if (step === 0) {
      if (!fullName.trim() || !nickname.trim()) {
        setErrorMsg(t('complete.required'));
        return false;
      }
    }
    if (step === 1) {
      if (!password.trim() || !phone.trim()) {
        setErrorMsg(t('complete.required'));
        return false;
      }
      if (password.length < 6) {
        setErrorMsg(t('settings.passwordTooShort'));
        return false;
      }
      if (password !== confirmPass) {
        setErrorMsg(t('auth.passwordMismatch'));
        return false;
      }
    }
    return true;
  };

  const nextStep = () => {
    if (validateStep()) {
      setStep((s) => Math.min(s + 1, TOTAL_STEPS - 1));
    }
  };

  const prevStep = () => {
    setErrorMsg('');
    setStep((s) => Math.max(s - 1, 0));
  };

  const handleFinish = async () => {
    if (!validateStep()) return;
    setErrorMsg('');
    setLoading(true);

    {
      const { error: passError } = await setPassword(password);
      if (passError) {
        setErrorMsg(passError);
        setLoading(false);
        return;
      }
    }

    const normalizedFullName = fullName.trim();
    const normalizedNickname = nickname.trim();
    const displayName = normalizedFullName.toLowerCase().includes(normalizedNickname.toLowerCase())
      ? normalizedFullName
      : `${normalizedFullName} ${normalizedNickname}`;
    const { error: profileError } = await createProfile(selType, displayName, phone.trim());
    if (profileError) {
      setErrorMsg(t('complete.error'));
      setLoading(false);
      return;
    }

    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600 to-blue-900 p-6">
      <div className="w-full max-w-[440px]">
        <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-7 md:p-8">
          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 dark:bg-blue-950/40">
              <KeyRound className="h-6 w-6 text-blue-500" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">{t('complete.title')}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">{t('complete.sub')}</p>
            </div>
          </div>

          {/* Google email badge */}
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 mb-5">
            <Mail className="h-4 w-4 text-blue-500 shrink-0" />
            <span className="text-xs font-semibold text-slate-400">{t('complete.emailAuto')}:</span>
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">{googleEmail}</span>
          </div>

          {/* Step indicator */}
          <div className="mb-5 flex items-center gap-1.5">
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i <= step ? 'flex-1 bg-blue-500' : 'flex-1 bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>

          {/* Step title */}
          <h2 className="text-lg font-bold mb-1 text-slate-900 dark:text-white">{stepLabels[step]}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">{stepSubs[step]}</p>

          {/* Step 0: Name + nickname */}
          {step === 0 && (
            <div className="animate-[grow_0.25s_ease-out]">
              <label className="block text-sm font-semibold mb-1 text-slate-700 dark:text-slate-300">{t('auth.fullName')}</label>
              <div className="relative">
                <User className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  type="text"
                  autoComplete="name"
                  placeholder={t('auth.fullNamePlaceholder')}
                  value={fullName}
                  required
                  onChange={(e) => setFullName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && nextStep()}
                  autoFocus
                  className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
                />
              </div>
              <label className="block text-sm font-semibold mb-1 mt-3 text-slate-700 dark:text-slate-300">{t('auth.nickname')}</label>
              <input
                type="text"
                autoComplete="nickname"
                placeholder={t('auth.nicknamePlaceholder')}
                value={nickname}
                required
                onChange={(e) => setNickname(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && nextStep()}
                className="w-full px-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
              />
            </div>
          )}

          {/* Step 1: Password + phone */}
          {step === 1 && (
            <div className="animate-[grow_0.25s_ease-out]">
              <label className="block text-sm font-semibold mb-1 text-slate-700 dark:text-slate-300">
                {t('auth.password')} <span className="text-xs font-normal text-red-400">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder={t('auth.passwordPlaceholder')}
                  value={password}
                  required
                  onChange={(e) => setPasswordVal(e.target.value)}
                  className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
                />
              </div>
              {password && (
                <>
                  <label className="block text-sm font-semibold mb-1 mt-3 text-slate-700 dark:text-slate-300">{t('auth.confirmPassword')}</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder={t('auth.confirmPasswordPlaceholder')}
                      value={confirmPass}
                      required
                      onChange={(e) => setConfirmPass(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && nextStep()}
                      className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
                    />
                  </div>
                </>
              )}
              <label className="block text-sm font-semibold mb-1 mt-3 text-slate-700 dark:text-slate-300">
                {t('auth.phone')} <span className="text-xs font-normal text-red-400">*</span>
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  type="tel"
                  autoComplete="tel"
                  placeholder={t('auth.phonePlaceholder')}
                  value={phone}
                  required
                  onChange={(e) => setPhone(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && nextStep()}
                  className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
                />
              </div>
            </div>
          )}

          {/* Step 2: User type */}
          {step === 2 && (
            <div className="animate-[grow_0.25s_ease-out]">
              <label className="block text-sm font-semibold mb-1 text-slate-700 dark:text-slate-300">{t('auth.whoAreYou')}</label>
              <div className="grid grid-cols-2 gap-2">
                {TYPES.map((tp) => (
                  <button
                    key={tp.key}
                    type="button"
                    className={`text-left px-3 py-2.5 rounded-xl border-[1.5px] transition-all flex flex-col gap-0.5 ${
                      selType === tp.key
                        ? 'border-blue-500 ring-[3px] ring-blue-500/25 bg-blue-50 dark:bg-blue-950/40'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                    onClick={() => setSelType(tp.key)}
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">{tp.emoji} {t(tp.labelKey)}</span>
                    <span className="text-slate-500 text-xs">{t(tp.hintKey)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Error message */}
          {errorMsg && <p className="text-red-500 text-sm mt-3 min-h-[1.4em]">{errorMsg}</p>}
          {!errorMsg && <div className="min-h-[1.4em] mt-3" />}

          {/* Navigation */}
          <div className="flex gap-2 mt-2">
            <button
              onClick={prevStep}
              disabled={loading || step === 0}
              className="flex items-center gap-1.5 px-5 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-base transition hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ArrowLeft className="h-4 w-4" />
              {t('auth.back')}
            </button>
            {step < TOTAL_STEPS - 1 ? (
              <button
                onClick={nextStep}
                disabled={loading}
                className="flex-1 flex items-center justify-center gap-1.5 py-3.5 rounded-xl text-white font-bold text-base transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50 bg-blue-600 hover:bg-blue-700"
              >
                {t('auth.next')}
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={handleFinish}
                disabled={loading}
                className="flex-1 flex items-center justify-center gap-1.5 py-3.5 rounded-xl text-white font-bold text-base transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50 bg-blue-600 hover:bg-blue-700"
              >
                {loading ? t('common.loading') : <>{t('complete.finish')} <Check className="h-4 w-4" /></>}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
