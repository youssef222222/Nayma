import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth';
import { useI18n, LANGS, type Lang } from '@/lib/i18n';
import type { UserType } from '@/lib/supabase';
import { supabase } from '@/lib/supabase';
import { Globe, ChevronDown, Moon, Sun, ArrowLeft, ArrowRight, Check, User, Mail, Phone, Lock, KeyRound, MailWarning } from 'lucide-react';

const TYPES: { key: UserType; labelKey: string; hintKey: string; emoji: string }[] = [
  { key: 'student', labelKey: 'type.student', hintKey: 'type.student.hint', emoji: '🎓' },
  { key: 'freelancer', labelKey: 'type.freelancer', hintKey: 'type.freelancer.hint', emoji: '💻' },
  { key: 'employee', labelKey: 'type.employee', hintKey: 'type.employee.hint', emoji: '💼' },
  { key: 'other', labelKey: 'type.other', hintKey: 'type.other.hint', emoji: '✨' },
];

const TOTAL_FORM_STEPS = 4;

const COUNTRY_CODES = [
  { code: '+212', flag: '🇲🇦', name: 'Maroc' },
  { code: '+33', flag: '🇫🇷', name: 'France' },
  { code: '+34', flag: '🇪🇸', name: 'España' },
  { code: '+213', flag: '🇩🇿', name: 'Algérie' },
  { code: '+216', flag: '🇹🇳', name: 'Tunisie' },
  { code: '+218', flag: '🇱🇾', name: 'ليبيا' },
  { code: '+20', flag: '🇪🇬', name: 'مصر' },
  { code: '+966', flag: '🇸🇦', name: 'السعودية' },
  { code: '+971', flag: '🇦🇪', name: 'الإمارات' },
  { code: '+974', flag: '🇶🇦', name: 'قطر' },
  { code: '+49', flag: '🇩🇪', name: 'Deutschland' },
  { code: '+44', flag: '🇬🇧', name: 'UK' },
  { code: '+32', flag: '🇧🇪', name: 'Belgique' },
  { code: '+39', flag: '🇮🇹', name: 'Italia' },
  { code: '+351', flag: '🇵🇹', name: 'Portugal' },
  { code: '+31', flag: '🇳🇱', name: 'Nederland' },
  { code: '+1', flag: '🇺🇸', name: 'USA' },
  { code: '+1', flag: '🇨🇦', name: 'Canada' },
];

function formatPhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.length === 0) return '';
  if (d.length === 1) return d;
  return d[0] + ' ' + d.slice(1).replace(/(\d{2})(?=\d)/g, '$1 ');
}

function GoogleIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

function useClock() {
  const [time, setTime] = useState('');
  useEffect(() => {
    const tick = () => {
      const n = new Date();
      const h = String(n.getHours()).padStart(2, '0');
      const m = String(n.getMinutes()).padStart(2, '0');
      setTime(`${h}:${m}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return time;
}

function getPalette() {
  const h = new Date().getHours();
  if (h >= 5 && h < 9) return ['#e8794a', '#5a4bb8'];
  if (h >= 9 && h < 17) return ['#2f6fed', '#1b3fa6'];
  if (h >= 17 && h < 21) return ['#d9482b', '#4b1f78'];
  return ['#1c2b66', '#0a0f2e'];
}

function getNeedlePos() {
  const n = new Date();
  const h = n.getHours() + n.getMinutes() / 60;
  return Math.min(100, Math.max(0, ((h - 6) / 18) * 100));
}

const BLOCKS: [number, number, 'f' | 'x'][] = [
  [8, 10, 'f'],
  [10.5, 11.5, 'x'],
  [12.5, 13.5, 'f'],
  [14, 16.5, 'f'],
  [17, 18, 'x'],
  [19, 20.5, 'x'],
];

const TICKS = [6, 9, 12, 15, 18, 21, 24];

const Underline = ({ yellow }: { yellow?: boolean }) => (
  <svg viewBox="0 0 100 14" preserveAspectRatio="none" className="absolute left-[-3%] bottom-[-0.34em] w-[106%] h-[0.42em] overflow-visible pointer-events-none">
    <path
      pathLength={1}
      d="M2 8 C 14 3, 26 12, 40 7 S 68 4, 98 8"
      fill="none"
      stroke={yellow ? '#ffd166' : 'currentColor'}
      strokeWidth={2.4}
      strokeLinecap="round"
      style={{ strokeDasharray: 1, strokeDashoffset: 1, animation: 'draw 0.7s 0.6s ease-out forwards' }}
    />
  </svg>
);

type Phase = 'method' | 'form' | 'otp' | 'forgot';

export default function AuthScreen({ initialMode = 'signup', onBack, maintenanceMode = false }: { initialMode?: 'signup' | 'login'; onBack?: () => void; maintenanceMode?: boolean }) {
  const { signUp, createProfile, signIn, signInWithGoogle, verifyOtp, resendOtp, resetPassword } = useAuth();
  const { t } = useI18n();
  const [mode, setMode] = useState<'signup' | 'login'>(maintenanceMode ? 'login' : initialMode);
  const [phase, setPhase] = useState<Phase>('method');
  const [step, setStep] = useState(0);
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [phone, setPhone] = useState('');
  const [countryCode, setCountryCode] = useState('+212');
  const [phoneOpen, setPhoneOpen] = useState(false);
  const phoneDropdownRef = useRef<HTMLDivElement>(null);
  const [selType, setSelType] = useState<UserType>('student');
  const [forgotEmail, setForgotEmail] = useState('');
  const [emailNotFound, setEmailNotFound] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpEmail, setOtpEmail] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem('planner-theme') === 'dark');
  const clock = useClock();
  const [palette] = useState(getPalette);
  const needleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (needleRef.current) needleRef.current.style.left = getNeedlePos() + '%';
  }, [clock]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('planner-theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (phoneDropdownRef.current && !phoneDropdownRef.current.contains(e.target as Node)) setPhoneOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const switchMode = (m: 'signup' | 'login') => {
    setMode(m);
    setErrorMsg('');
    setOkMsg('');
    setPhase('method');
    setStep(0);
  };

  const handleForgotPassword = async () => {
    setErrorMsg('');
    setOkMsg('');
    setEmailNotFound(false);
    if (!/^\S+@\S+\.\S+$/.test(forgotEmail)) {
      setErrorMsg(t('auth.errorInvalid'));
      return;
    }
    setLoading(true);
    const { error } = await resetPassword(forgotEmail.trim().toLowerCase());
    if (error) {
      if (error === 'EMAIL_NOT_FOUND') {
        setEmailNotFound(true);
      } else {
        setErrorMsg(error);
      }
    } else {
      setOkMsg(t('auth.resetSent'));
    }
    setLoading(false);
  };

  const goToSignupWithEmail = () => {
    setEmail(forgotEmail);
    setEmailNotFound(false);
    setErrorMsg('');
    setOkMsg('');
    setMode('signup');
    setPhase('method');
    setStep(0);
  };

  const handleGoogle = async () => {
    setErrorMsg('');
    setLoading(true);
    const { error } = await signInWithGoogle();
    if (error) {
      setErrorMsg(t('auth.googleError'));
      setLoading(false);
    }
  };

  const validateStep = (): boolean => {
    setErrorMsg('');
    if (mode !== 'signup') return true;
    if (step === 0) {
      if (!lastName.trim() || !firstName.trim()) {
        setErrorMsg(t('auth.nameRequired'));
        return false;
      }
      return true;
    }
    if (step === 1) {
      if (!/^\S+@\S+\.\S+$/.test(email)) {
        setErrorMsg(t('auth.errorInvalid'));
        return false;
      }
      if (password.length < 6) {
        setErrorMsg(t('auth.errorInvalid'));
        return false;
      }
      if (password !== confirmPass) {
        setErrorMsg(t('auth.passwordMismatch'));
        return false;
      }
      return true;
    }
    return true;
  };

  const nextStep = () => {
    if (validateStep()) {
      setStep((s) => Math.min(s + 1, TOTAL_FORM_STEPS - 1));
    }
  };

  const prevStep = () => {
    setErrorMsg('');
    if (step > 0) {
      setStep((s) => s - 1);
    } else {
      setPhase('method');
    }
  };

  const handleFormSubmit = async () => {
    if (!validateStep()) return;
    setErrorMsg('');
    setOkMsg('');
    setLoading(true);
    const lowerEmail = email.trim().toLowerCase();

    const { data: emailExists } = await supabase.rpc('check_email_exists', { p_email: lowerEmail });
    if (emailExists) {
      setErrorMsg(t('auth.errorEmailExists'));
      setLoading(false);
      return;
    }

    const displayName = `${lastName.trim()} ${firstName.trim()}`;
    const normalizedPhone = phone.trim() ? `${countryCode} ${phone.trim()}` : undefined;
    const { error } = await signUp(lowerEmail, password, {
      displayName,
      phone: normalizedPhone,
      userType: selType,
    });
    if (error) {
      if (error.toLowerCase().includes('already') || error.toLowerCase().includes('registered')) {
        setErrorMsg(t('auth.errorEmailExists'));
      } else {
        setErrorMsg(error);
      }
      setLoading(false);
      return;
    }
    const { error: signInError } = await signIn(lowerEmail, password);
    if (!signInError) {
      const displayName = `${lastName.trim()} ${firstName.trim()}`;
      const { error: profileError } = await createProfile(selType, displayName, phone.trim() ? `${countryCode} ${phone.trim()}` : undefined);
      if (profileError) {
        setErrorMsg(profileError);
        setLoading(false);
        return;
      }
      setOkMsg(t('auth.accountCreated'));
      setLoading(false);
      return;
    }
    setOtpEmail(lowerEmail);
    setPhase('otp');
    setOkMsg(t('auth.otpSent'));
    setLoading(false);
  };

  const handleResendOtp = async () => {
    setErrorMsg('');
    setOkMsg('');
    setLoading(true);
    const { error } = await resendOtp(otpEmail);
    if (error) {
      setErrorMsg(error);
    } else {
      setOkMsg(t('auth.otpSent'));
    }
    setLoading(false);
  };

  const handleOtpVerify = async () => {
    setErrorMsg('');
    setOkMsg('');
    if (otpCode.length !== 6) {
      setErrorMsg(t('auth.otpError'));
      return;
    }
    setLoading(true);
    const { error } = await verifyOtp(otpEmail, otpCode);
    if (error) {
      setErrorMsg(t('auth.otpError'));
      setLoading(false);
    } else {
      const displayName = `${lastName.trim()} ${firstName.trim()}`;
      const { error: profileError } = await createProfile(selType, displayName, phone.trim() ? `${countryCode} ${phone.trim()}` : undefined);
      if (profileError) {
        setErrorMsg(profileError);
        setLoading(false);
        return;
      }
      setOkMsg(t('auth.accountCreated'));
      setLoading(false);
      setTimeout(() => {
        setMode('login');
        setPhase('method');
        setStep(0);
        setPassword('');
        setConfirmPass('');
        setOtpCode('');
      }, 1500);
    }
  };

  const handleLogin = async () => {
    setErrorMsg('');
    setOkMsg('');
    if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 6) {
      setErrorMsg(t('auth.errorInvalid'));
      return;
    }
    setLoading(true);
    const { error } = await signIn(email.trim().toLowerCase(), password);
    if (error) {
      setErrorMsg(error);
    }
    setLoading(false);
  };

  const isSignup = mode === 'signup' && !maintenanceMode;

  const stepSubs = [
    t('auth.stepIdentitySub'),
    t('auth.stepContactSub'),
    t('auth.stepPhoneSub'),
    t('auth.stepTypeSub'),
  ];

  const showStepIndicator = isSignup && phase === 'form';

  return (
    <div className="min-h-screen grid md:grid-cols-[1.15fr_1fr]" style={{ background: `linear-gradient(160deg, ${palette[0]}, ${palette[1]})` }}>
      {/* Hero side */}
      <section className="hidden md:flex flex-col justify-center gap-2.5 p-8 md:p-9 text-white" style={{ background: `linear-gradient(160deg, ${palette[0]}, ${palette[1]})` }}>
        <div className="font-bold tracking-wide opacity-90 text-sm">{t('app.name')}</div>
        <div className="font-extrabold leading-none tabular-nums tracking-tight" style={{ fontSize: 'clamp(4rem, 15vw, 9rem)' }}>
          {clock}
        </div>
        <h1 className="font-semibold leading-tight" style={{ fontSize: 'clamp(1.6rem, 4vw, 2.4rem)' }}>
          {t('auth.heroTitleA')} <span className="relative inline-block whitespace-nowrap">
            <span className="relative">{t('auth.heroTitleB')}</span>
            <Underline yellow />
          </span>{' '}🔥
        </h1>
        <p className="m-0 mb-5 max-w-[34ch] opacity-90 text-base">
          {t('auth.heroBody')}
        </p>
        <div className="max-w-[560px] w-full">
          <div className="relative h-14 rounded-2xl bg-white/15">
            {BLOCKS.map((b, i) => (
              <i
                key={i}
                className={`absolute top-2 bottom-2 rounded-lg origin-left ${b[2] === 'f' ? 'bg-white' : 'border-2 border-dashed border-white bg-white/15'}`}
                style={{
                  left: `${((b[0] - 6) / 18) * 100}%`,
                  width: `${((b[1] - b[0]) / 18) * 100}%`,
                  animation: `grow 0.7s ${0.25 + i * 0.18}s cubic-bezier(0.2,0.8,0.2,1) both`,
                  ...(b[2] === 'x' ? { animationName: 'drop' } : {}),
                }}
              />
            ))}
            <div
              ref={needleRef}
              className="absolute -top-2 -bottom-2 w-[3px] -ml-[1.5px] bg-white rounded-sm shadow-[0_0_0_3px_rgba(255,255,255,0.25)] transition-[left] duration-1000 ease-linear animate-pulse"
              style={{ animationDuration: '3s' }}
            />
          </div>
          <div className="relative h-5 mt-2 text-xs opacity-90">
            {TICKS.map((h, i) => (
              <span
                key={h}
                className="absolute"
                style={{
                  left: `${((h - 6) / 18) * 100}%`,
                  transform: i === 0 ? 'none' : i === TICKS.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)',
                }}
              >
                {String(h % 24).padStart(2, '0')}
              </span>
            ))}
          </div>
          <div className="flex gap-4 text-sm mt-1.5 opacity-90">
            <span className="flex items-center gap-1.5">
              <i className="w-[18px] h-2.5 rounded bg-white inline-block" /> {t('auth.fixed')}
            </span>
            <span className="flex items-center gap-1.5">
              <i className="w-[18px] h-2.5 rounded border-2 border-dashed border-white inline-block" /> {t('auth.flexible')}
            </span>
          </div>
        </div>
      </section>

      {/* Form side */}
      <section className="flex items-center justify-center p-8 py-12 bg-[var(--bg,theme(colors.slate.50))] dark:bg-slate-950 relative">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={t('auth.back')}
            className="absolute top-5 left-6 z-10 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-400"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}
        <div className="absolute top-5 right-6 z-10 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDark((value) => !value)}
            aria-label={dark ? t('theme.toggleLight') : t('theme.toggleDark')}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-400"
          >
            {dark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-amber-500" />}
          </button>
          <LanguageSelector />
        </div>
        <div className="w-full max-w-[400px]">
          {/* Switcher */}
          <div className="flex gap-5 mb-4.5">
            <button
              className={`pb-1 font-semibold border-b-[3px] transition-colors ${isSignup && !maintenanceMode ? 'text-slate-900 dark:text-white border-blue-500' : 'text-slate-500 border-transparent'}`}
              onClick={() => switchMode('signup')}
              disabled={maintenanceMode}
              style={maintenanceMode ? { cursor: 'not-allowed', opacity: 0.4 } : undefined}
            >
              {t('auth.signup')}
            </button>
            <button
              className={`pb-1 font-semibold border-b-[3px] transition-colors ${!isSignup ? 'text-slate-900 dark:text-white border-blue-500' : 'text-slate-500 border-transparent'}`}
              onClick={() => switchMode('login')}
            >
              {t('auth.login')}
            </button>
          </div>

          {/* Step indicator for signup form phase */}
          {showStepIndicator && (
            <div className="mb-4 flex items-center gap-1.5">
              {Array.from({ length: TOTAL_FORM_STEPS }).map((_, i) => (
                <div
                  key={i}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    i <= step ? 'flex-1 bg-blue-500' : 'flex-1 bg-slate-200 dark:bg-slate-700'
                  }`}
                />
              ))}
            </div>
          )}

          <h2 className="text-2xl font-bold mb-1 text-slate-900 dark:text-white">
            {isSignup ? (
              phase === 'otp' ? (
                <>{t('auth.otpTitle')} <span className="relative inline-block whitespace-nowrap text-blue-500">
                  <span className="relative">{t('auth.otpSub')}</span>
                </span></>
              ) : phase === 'method' ? (
                <>{t('auth.chooseMethod')}</>
              ) : (
                <>{t('auth.signupTitleA')} <span className="relative inline-block whitespace-nowrap text-blue-500">
                  <span className="relative">{t('auth.signupTitleB')}</span>
                  <Underline />
                </span> {t('auth.signupTitleC')} 💪</>
              )
            ) : phase === 'forgot' ? (
              <>{t('auth.forgotTitle')}</>
            ) : (
              <>{t('auth.loginTitleA')} <span className="relative inline-block whitespace-nowrap text-blue-500">
                <span className="relative">{t('auth.loginTitleB')}</span>
                <Underline />
              </span> 👋</>
            )}
          </h2>
          <p className="text-slate-500 text-sm mb-4">
            {isSignup
              ? phase === 'otp'
                ? t('auth.otpSub')
                : phase === 'method'
                  ? t('auth.signupSub')
                  : stepSubs[step]
              : phase === 'forgot'
                ? t('auth.forgotSub')
                : t('auth.loginSub')}
          </p>

          {/* ===== LOGIN MODE ===== */}
          {!isSignup && phase !== 'forgot' && (
            <>
              <label className="block text-sm font-semibold mb-1 mt-2.5 text-slate-700 dark:text-slate-300">{t('auth.email')}</label>
              <input
                type="email"
                autoComplete="email"
                placeholder={t('auth.emailPlaceholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
              />
              <label className="block text-sm font-semibold mb-1 mt-2.5 text-slate-700 dark:text-slate-300">{t('auth.password')}</label>
              <input
                type="password"
                autoComplete="current-password"
                placeholder={t('auth.passwordPlaceholder')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                className="w-full px-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
              />
              <div className="flex justify-end mt-1.5">
                <button
                  type="button"
                  onClick={() => { setPhase('forgot'); setForgotEmail(email); setErrorMsg(''); setOkMsg(''); }}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition"
                >
                  {t('auth.forgotPassword')}
                </button>
              </div>
            </>
          )}

          {/* ===== FORGOT PASSWORD PHASE ===== */}
          {!isSignup && phase === 'forgot' && (
            <div className="animate-[grow_0.25s_ease-out]">
              <div className="flex justify-center mb-5">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-950/40">
                  <MailWarning className="h-8 w-8 text-amber-500" />
                </div>
              </div>
              <label className="block text-sm font-semibold mb-1 text-slate-700 dark:text-slate-300">{t('auth.email')}</label>
              <div className="relative">
                <Mail className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder={t('auth.emailPlaceholder')}
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleForgotPassword()}
                  autoFocus
                  className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
                />
              </div>
            </div>
          )}

          {/* ===== SIGNUP: METHOD CHOOSER ===== */}
          {isSignup && phase === 'method' && (
            <div className="animate-[grow_0.25s_ease-out] space-y-3">
              <button
                onClick={handleGoogle}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 py-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-white font-bold text-base transition hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 disabled:opacity-50"
              >
                <GoogleIcon className="h-5 w-5" />
                {t('auth.continueGoogle')}
              </button>
              <p className="text-xs text-slate-400 text-center px-2">{t('auth.googleExistsHint')}</p>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
                <span className="text-xs text-slate-400 font-semibold">—</span>
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
              </div>
              <button
                onClick={() => { setPhase('form'); setStep(0); setErrorMsg(''); }}
                className="w-full flex items-center justify-center gap-3 py-3.5 rounded-xl text-white font-bold text-base transition-all hover:opacity-90 active:scale-[0.98]"
                style={{ background: `linear-gradient(135deg, ${palette[0]}, ${palette[1]})` }}
              >
                <Mail className="h-5 w-5" />
                {t('auth.continueEmail')}
              </button>
            </div>
          )}

          {/* ===== SIGNUP: FORM STEP 0 — Last name + first name ===== */}
          {isSignup && phase === 'form' && step === 0 && (
            <div className="animate-[grow_0.25s_ease-out]">
              <label className="block text-sm font-semibold mb-1 text-slate-700 dark:text-slate-300">{t('auth.fullName')}</label>
              <div className="relative">
                <User className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  type="text"
                  autoComplete="family-name"
                  placeholder={t('auth.fullNamePlaceholder')}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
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
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && nextStep()}
                className="w-full px-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
              />
            </div>
          )}

          {/* ===== SIGNUP: FORM STEP 1 — Email + password + confirm ===== */}
          {isSignup && phase === 'form' && step === 1 && (
            <div className="animate-[grow_0.25s_ease-out]">
              <label className="block text-sm font-semibold mb-1 text-slate-700 dark:text-slate-300">{t('auth.email')}</label>
              <div className="relative">
                <Mail className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder={t('auth.emailPlaceholder')}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && nextStep()}
                  autoFocus
                  className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
                />
              </div>
              <label className="block text-sm font-semibold mb-1 mt-3 text-slate-700 dark:text-slate-300">{t('auth.password')}</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder={t('auth.passwordPlaceholder')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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
                  onKeyDown={(e) => e.key === 'Enter' && nextStep()}
                  className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
                />
              </div>
            </div>
          )}

          {/* ===== SIGNUP: FORM STEP 2 — Phone ===== */}
          {isSignup && phase === 'form' && step === 2 && (
            <div className="animate-[grow_0.25s_ease-out]">
              <label className="block text-sm font-semibold mb-1 text-slate-700 dark:text-slate-300">
                {t('auth.phone')} <span className="text-xs font-normal text-slate-400">({t('auth.phoneOptional')})</span>
              </label>
              <div className="flex gap-2">
                <div ref={phoneDropdownRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setPhoneOpen((v) => !v)}
                    className="flex items-center gap-1.5 px-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold text-sm transition hover:border-blue-400 dark:hover:border-blue-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                  >
                    <span className="text-base">{COUNTRY_CODES.find((c) => c.code === countryCode)?.flag ?? '🌐'}</span>
                    <span className="tabular-nums">{countryCode}</span>
                    <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${phoneOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {phoneOpen && (
                    <div className="absolute left-0 top-full mt-1.5 w-56 max-h-64 overflow-y-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl z-30 animate-[grow_0.15s_ease-out]">
                      {COUNTRY_CODES.map((c) => (
                        <button
                          key={c.code + c.name}
                          type="button"
                          onClick={() => { setCountryCode(c.code); setPhoneOpen(false); }}
                          className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm transition ${
                            countryCode === c.code
                              ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-semibold'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="text-base">{c.flag}</span>
                          <span className="flex-1 text-left">{c.name}</span>
                          <span className="tabular-nums text-slate-400">{c.code}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative flex-1">
                  <Phone className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                  <input
                    type="tel"
                    autoComplete="tel-national"
                    placeholder={t('auth.phonePlaceholder')}
                    value={phone}
                    onChange={(e) => setPhone(formatPhone(e.target.value))}
                    onKeyDown={(e) => e.key === 'Enter' && nextStep()}
                    autoFocus
                    className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition tabular-nums"
                  />
                </div>
              </div>
              {phone.trim() && (
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                  {countryCode} {phone}
                </p>
              )}
            </div>
          )}

          {/* ===== SIGNUP: FORM STEP 3 — User type ===== */}
          {isSignup && phase === 'form' && step === 3 && (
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

          {/* ===== SIGNUP: OTP VERIFICATION ===== */}
          {isSignup && phase === 'otp' && (
            <div className="animate-[grow_0.25s_ease-out]">
              <div className="flex justify-center mb-6">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 dark:bg-blue-950/40">
                  <KeyRound className="h-8 w-8 text-blue-500" />
                </div>
              </div>
              <label className="block text-sm font-semibold mb-2 text-center text-slate-700 dark:text-slate-300">{t('auth.otpTitle')}</label>
              <p className="text-xs text-slate-400 text-center mb-4">{otpEmail}</p>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder={t('auth.otpPlaceholder')}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && handleOtpVerify()}
                autoFocus
                className="w-full text-center text-2xl font-extrabold tracking-[0.5em] px-3 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition"
              />
              <button
                onClick={handleOtpVerify}
                disabled={loading || otpCode.length !== 6}
                className="w-full mt-4 flex items-center justify-center gap-1.5 py-3.5 rounded-xl text-white font-bold text-base transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
                style={{ background: `linear-gradient(135deg, ${palette[0]}, ${palette[1]})` }}
              >
                {loading ? t('common.loading') : <>{t('auth.verifyOtp')} <Check className="h-4 w-4" /></>}
              </button>
              <button
                onClick={() => { handleResendOtp(); }}
                disabled={loading}
                className="w-full mt-2 py-2.5 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition"
              >
                {t('auth.resendOtp')}
              </button>
            </div>
          )}

          {/* Messages */}
          {emailNotFound ? (
            <div className="mt-2.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-4 py-3 flex items-center justify-between gap-3">
              <p className="text-sm text-red-600 dark:text-red-400 font-medium">{t('auth.emailNotFound')}</p>
              <button
                type="button"
                onClick={goToSignupWithEmail}
                className="flex items-center gap-1.5 text-sm font-bold text-white bg-red-500 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-500 px-3.5 py-2 rounded-lg whitespace-nowrap transition active:scale-95"
              >
                {t('auth.signup')}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              {errorMsg && <p className="text-red-500 text-sm mt-2.5 min-h-[1.4em]">{errorMsg}</p>}
              {okMsg && <p className="text-green-600 text-sm mt-2.5 font-semibold min-h-[1.4em]">{okMsg}</p>}
              {!errorMsg && !okMsg && <div className="min-h-[1.4em] mt-2.5" />}
            </>
          )}

          {/* Navigation buttons */}
          {isSignup && phase === 'form' && (
            <div className="flex gap-2 mt-3.5">
              <button
                onClick={prevStep}
                disabled={loading}
                className="flex items-center gap-1.5 px-5 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-base transition hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <ArrowLeft className="h-4 w-4" />
                {t('auth.back')}
              </button>
              {step < TOTAL_FORM_STEPS - 1 ? (
                <button
                  onClick={nextStep}
                  disabled={loading}
                  className="flex-1 flex items-center justify-center gap-1.5 py-3.5 rounded-xl text-white font-bold text-base transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
                  style={{ background: `linear-gradient(135deg, ${palette[0]}, ${palette[1]})` }}
                >
                  {t('auth.next')}
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  onClick={handleFormSubmit}
                  disabled={loading}
                  className="flex-1 flex items-center justify-center gap-1.5 py-3.5 rounded-xl text-white font-bold text-base transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
                  style={{ background: `linear-gradient(135deg, ${palette[0]}, ${palette[1]})` }}
                >
                  {loading ? t('common.loading') : <>{t('auth.createAccount')} <ArrowRight className="h-4 w-4" /></>}
                </button>
              )}
            </div>
          )}

          {isSignup && phase === 'otp' && (
            <div className="flex gap-2 mt-3.5">
              <button
                onClick={() => { setPhase('form'); setStep(3); setErrorMsg(''); setOtpCode(''); }}
                disabled={loading}
                className="flex items-center gap-1.5 px-5 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-base transition hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <ArrowLeft className="h-4 w-4" />
                {t('auth.back')}
              </button>
            </div>
          )}

          {!isSignup && phase !== 'forgot' && (
            <button
              onClick={handleLogin}
              disabled={loading}
              className="w-full mt-3.5 py-3.5 rounded-xl text-white font-bold text-base transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
              style={{ background: `linear-gradient(135deg, ${palette[0]}, ${palette[1]})` }}
            >
              {loading ? t('common.loading') : t('auth.loginBtn')}
            </button>
          )}

          {!isSignup && phase === 'forgot' && (
            <div className="flex gap-2 mt-3.5">
              <button
                onClick={() => { setPhase('method'); setErrorMsg(''); setOkMsg(''); }}
                disabled={loading}
                className="flex items-center gap-1.5 px-5 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-base transition hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <ArrowLeft className="h-4 w-4" />
                {t('auth.back')}
              </button>
              <button
                onClick={handleForgotPassword}
                disabled={loading}
                className="flex-1 flex items-center justify-center gap-1.5 py-3.5 rounded-xl text-white font-bold text-base transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
                style={{ background: `linear-gradient(135deg, ${palette[0]}, ${palette[1]})` }}
              >
                {loading ? t('common.loading') : <>{t('auth.sendResetLink')} <ArrowRight className="h-4 w-4" /></>}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function LanguageSelector() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const current = LANGS.find((l) => l.key === lang) ?? LANGS[0];

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 hover:border-blue-400 dark:hover:border-blue-500 transition"
      >
        <Globe className="w-4 h-4 text-blue-500" />
        <span className="hidden sm:inline">{current.native}</span>
        <span className="sm:hidden">{current.flag}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-44 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden z-20 animate-[grow_0.15s_ease-out]">
          {LANGS.map((l) => (
            <button
              key={l.key}
              onClick={() => { setLang(l.key as Lang); setOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm transition ${
                lang === l.key
                  ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span className="text-base">{l.flag}</span>
              <span>{l.native}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
