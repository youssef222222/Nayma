import { useState, useEffect, type FormEvent } from 'react';
import {
  ArrowRight, BarChart3, BellRing, Bot, CalendarCheck2, CalendarDays, Check,
  CheckCircle2, ChevronDown, Clock3, Coins, Globe, ListTodo, Mail, Menu,
  MessageCircle, Moon, Play, Send, Share2, Sparkles, Sun, Target, Timer,
  Trophy, Wrench, X, Zap,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n, type Lang, LANGS } from '@/lib/i18n';

interface LandingPageProps { onAuth: (mode: 'signup' | 'login') => void; maintenanceMode?: boolean; }

const demoTasks = [
  { time: '09:00', labelKey: 'tmpl.employee.workMorning', color: 'bg-blue-500', done: true },
  { time: '11:30', labelKey: 'cat.break', color: 'bg-teal-400', done: true },
  { time: '14:00', labelKey: 'tmpl.other.personal', color: 'bg-orange-400', done: false },
  { time: '18:30', labelKey: 'cat.sport', color: 'bg-pink-400', done: false },
];

const heroFeatures = [
  { icon: CalendarCheck2, eyebrowKey: 'landing.feat1Eyebrow', titleKey: 'landing.feat1Title', bodyKey: 'landing.feat1Body', color: 'blue' },
  { icon: BellRing, eyebrowKey: 'landing.feat2Eyebrow', titleKey: 'landing.feat2Title', bodyKey: 'landing.feat2Body', color: 'teal' },
  { icon: BarChart3, eyebrowKey: 'landing.feat3Eyebrow', titleKey: 'landing.feat3Title', bodyKey: 'landing.feat3Body', color: 'orange' },
];

const gridFeatures = [
  { icon: Bot, titleKey: 'landing.feat4Title', bodyKey: 'landing.feat4Body', color: 'violet' },
  { icon: Timer, titleKey: 'landing.feat5Title', bodyKey: 'landing.feat5Body', color: 'red' },
  { icon: Coins, titleKey: 'landing.feat6Title', bodyKey: 'landing.feat6Body', color: 'green' },
  { icon: Trophy, titleKey: 'landing.feat7Title', bodyKey: 'landing.feat7Body', color: 'amber' },
  { icon: ListTodo, titleKey: 'landing.feat8Title', bodyKey: 'landing.feat8Body', color: 'cyan' },
  { icon: Globe, titleKey: 'landing.feat9Title', bodyKey: 'landing.feat9Body', color: 'blue' },
  { icon: Moon, titleKey: 'landing.feat10Title', bodyKey: 'landing.feat10Body', color: 'slate' },
  { icon: Share2, titleKey: 'landing.feat11Title', bodyKey: 'landing.feat11Body', color: 'pink' },
  { icon: CalendarDays, titleKey: 'landing.feat12Title', bodyKey: 'landing.feat12Body', color: 'teal' },
];

const stats = [
  { value: '500+', key: 'landing.statUsers' },
  { value: '12', key: 'landing.statFeatures' },
  { value: '4', key: 'landing.statLanguages' },
  { value: '10k+', key: 'landing.statReminders' },
];

const benefits = ['landing.howBenefit1', 'landing.howBenefit2', 'landing.howBenefit3'] as const;

const faqKeys = ['faq1', 'faq2', 'faq3', 'faq4'] as const;
const subjectKeys = ['subjectGeneral', 'subjectBug', 'subjectSuggestion', 'subjectPartner'] as const;

const colorMap: Record<string, { bg: string; text: string; darkBg: string; darkText: string }> = {
  blue: { bg: 'bg-blue-100', text: 'text-blue-600', darkBg: 'dark:bg-blue-950/50', darkText: 'dark:text-blue-400' },
  teal: { bg: 'bg-teal-100', text: 'text-teal-600', darkBg: 'dark:bg-teal-950/50', darkText: 'dark:text-teal-400' },
  orange: { bg: 'bg-orange-100', text: 'text-orange-500', darkBg: 'dark:bg-orange-950/50', darkText: 'dark:text-orange-400' },
  violet: { bg: 'bg-violet-100', text: 'text-violet-600', darkBg: 'dark:bg-violet-950/50', darkText: 'dark:text-violet-400' },
  red: { bg: 'bg-red-100', text: 'text-red-600', darkBg: 'dark:bg-red-950/50', darkText: 'dark:text-red-400' },
  green: { bg: 'bg-green-100', text: 'text-green-600', darkBg: 'dark:bg-green-950/50', darkText: 'dark:text-green-400' },
  amber: { bg: 'bg-amber-100', text: 'text-amber-600', darkBg: 'dark:bg-amber-950/50', darkText: 'dark:text-amber-400' },
  cyan: { bg: 'bg-cyan-100', text: 'text-cyan-600', darkBg: 'dark:bg-cyan-950/50', darkText: 'dark:text-cyan-400' },
  slate: { bg: 'bg-slate-200', text: 'text-slate-700', darkBg: 'dark:bg-slate-700/50', darkText: 'dark:text-slate-300' },
  pink: { bg: 'bg-pink-100', text: 'text-pink-600', darkBg: 'dark:bg-pink-950/50', darkText: 'dark:text-pink-400' },
};

export default function LandingPage({ onAuth, maintenanceMode }: LandingPageProps) {
  const { t, lang, setLang } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [contact, setContact] = useState({ name: '', email: '', subject: t('landing.subjectGeneral'), message: '' });
  const [contactStatus, setContactStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [faqOpen, setFaqOpen] = useState<number | null>(0);
  const [dark, setDark] = useState(() => localStorage.getItem('planner-theme') === 'dark');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('planner-theme', dark ? 'dark' : 'light');
  }, [dark]);

  const submitContact = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setContactStatus('sending');
    const { error } = await supabase.functions.invoke('contact-messages', { body: { action: 'submit', ...contact } });
    setContactStatus(error ? 'error' : 'sent');
    if (!error) setContact({ name: '', email: '', subject: t('landing.subjectGeneral'), message: '' });
  };

  const dayNames = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f8fbff] text-[#101936] transition-colors dark:bg-[#0a0f1e] dark:text-white">
      <div aria-hidden="true" className="landing-grid pointer-events-none absolute inset-0 opacity-60 dark:opacity-30" />
      <div aria-hidden="true" className="landing-orb landing-orb-blue pointer-events-none absolute -left-32 top-32 h-96 w-96 rounded-full" />
      <div aria-hidden="true" className="landing-orb landing-orb-teal pointer-events-none absolute right-[-10rem] top-[34rem] h-[28rem] w-[28rem] rounded-full" />
      {/* ===== NAV ===== */}
      <nav className="relative z-30 mx-auto flex max-w-[1800px] items-center justify-between px-5 py-4 sm:px-8 lg:px-12 xl:px-16">
        <a href="#top" className="flex items-center gap-2.5" aria-label="Nayma">
          <LogoMark />
          <span className="text-xl font-extrabold tracking-[-0.04em] dark:text-white">Nayma</span>
        </a>
        <div className="hidden items-center gap-8 text-sm xl:gap-10 font-semibold text-slate-500 dark:text-slate-300 lg:flex">
          <a href="#features" className="transition hover:text-blue-600 dark:hover:text-blue-400">{t('landing.navFeatures')}</a>
          <a href="#all-features" className="transition hover:text-blue-600 dark:hover:text-blue-400">{t('landing.allFeatTitle')}</a>
          <a href="#how" className="transition hover:text-blue-600 dark:hover:text-blue-400">{t('landing.navHow')}</a>
          <a href="#promise" className="transition hover:text-blue-600 dark:hover:text-blue-400">{t('landing.navPromise')}</a>
          <a href="#contact" className="transition hover:text-blue-600 dark:hover:text-blue-400">{t('landing.navContact')}</a>
        </div>
        <div className="hidden items-center gap-2.5 md:flex">
          <LangSwitcher lang={lang} setLang={setLang} open={langOpen} setOpen={setLangOpen} dark={dark} />
          <button
            onClick={() => setDark((v) => !v)}
            aria-label={dark ? 'Light mode' : 'Dark mode'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-blue-200 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-400"
          >
            {dark ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5" />}
          </button>
          <button onClick={() => onAuth('login')} className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-white hover:text-blue-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-400">{t('landing.navLogin')}</button>
          {!maintenanceMode && <button onClick={() => onAuth('signup')} className="rounded-xl bg-[#3f55e8] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-500/20 transition hover:-translate-y-0.5 hover:bg-[#3047d9]">{t('landing.navSignup')}</button>}
        </div>
        <div className="flex items-center gap-2 md:hidden">
          <button
            onClick={() => setDark((v) => !v)}
            aria-label={dark ? 'Light mode' : 'Dark mode'}
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
          <LangSwitcher lang={lang} setLang={setLang} open={langOpen} setOpen={setLangOpen} dark={dark} />
          <button onClick={() => setMenuOpen((open) => !open)} className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300" aria-label="Menu">
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
        {menuOpen && (
          <div className="absolute right-4 top-16 w-60 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-800 md:hidden">
            <a href="#features" onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700">{t('landing.navFeatures')}</a>
            <a href="#all-features" onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700">{t('landing.allFeatTitle')}</a>
            <a href="#how" onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700">{t('landing.navHow')}</a>
            <a href="#promise" onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700">{t('landing.navPromise')}</a>
            <a href="#contact" onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700">{t('landing.navContact')}</a>
            <button onClick={() => onAuth('login')} className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700">{t('landing.navLogin')}</button>
            {!maintenanceMode && <button onClick={() => onAuth('signup')} className="mt-1 block w-full rounded-xl bg-[#3f55e8] px-3 py-2.5 text-left text-sm font-bold text-white">{t('landing.navSignup')}</button>}
          </div>
        )}
      </nav>

      {/* ===== HERO ===== */}
      <section id="top" className="relative z-10 mx-auto grid max-w-[1800px] items-center gap-12 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-2 lg:gap-20 lg:px-12 lg:pb-28 lg:pt-12 xl:px-16">
        <div className="relative z-10 max-w-2xl animate-[fadeUp_0.7s_ease-out_both]">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-3 py-1.5 text-[10px] font-extrabold tracking-[0.16em] text-[#3f55e8] shadow-sm dark:border-blue-900/50 dark:bg-slate-800 dark:text-blue-400 sm:text-[11px]">
            <Sparkles className="h-3.5 w-3.5" /> {t('landing.eyebrow')}
          </div>
          <h1 className="max-w-xl text-[clamp(2.5rem,6.5vw,5.5rem)] font-extrabold leading-[0.95] tracking-[-0.075em] text-[#101936] dark:text-white">
            {t('landing.heroA')}
            <span className="relative mt-2 block w-fit text-[#3f55e8] dark:text-blue-400">
              {t('landing.heroB')}
              <span className="absolute -bottom-3 left-0 h-2 w-[82%] rounded-full bg-[#63d8bc]/70" />
            </span>
          </h1>
          <p className="mt-7 max-w-lg text-base leading-7 text-slate-500 dark:text-slate-400 sm:text-lg sm:leading-8">{t('landing.heroBody')}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {!maintenanceMode && <button onClick={() => onAuth('signup')} className="group flex items-center justify-center gap-3 rounded-2xl bg-[#3f55e8] px-6 py-3.5 text-sm font-extrabold text-white shadow-xl shadow-blue-500/25 transition hover:-translate-y-1 hover:bg-[#3047d9]">{t('landing.ctaSignup')} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></button>}
            {maintenanceMode && <div className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm font-bold text-amber-700 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-300"><Wrench className="h-5 w-5" /> {t('app.maintenanceTitle')}</div>}
            <button onClick={() => document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' })} className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-extrabold text-slate-600 transition hover:-translate-y-1 hover:border-blue-200 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-400"><Play className="h-4 w-4 fill-current text-teal-500" /> {t('landing.ctaDiscover')}</button>
          </div>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-xs font-semibold text-slate-400 dark:text-slate-500">
            <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal-500" /> {t('landing.bullet1')}</span>
            <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal-500" /> {t('landing.bullet2')}</span>
          </div>
        </div>

        {/* Hero demo card */}
        <div className="relative mx-auto w-full max-w-[720px] animate-[fadeUp_0.8s_0.15s_ease-out_both]">
          <div className="pointer-events-none absolute -left-6 top-14 z-20 hidden animate-[float_5s_ease-in-out_infinite] items-center gap-2 rounded-2xl border border-white/80 bg-white/90 px-3 py-2 text-xs font-extrabold text-slate-700 shadow-xl backdrop-blur sm:flex dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300"><Bot className="h-3.5 w-3.5" /></span>
            {t('landing.feat4Title')}
          </div>
          <div className="pointer-events-none absolute -right-5 top-10 z-20 hidden animate-[float_6s_0.8s_ease-in-out_infinite] items-center gap-2 rounded-2xl border border-white/80 bg-white/90 px-3 py-2 text-xs font-extrabold text-slate-700 shadow-xl backdrop-blur sm:flex dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-950/50 dark:text-red-300"><Timer className="h-3.5 w-3.5" /></span>
            {t('landing.feat5Title')}
          </div>
          <div className="pointer-events-none absolute -bottom-4 right-8 z-20 hidden animate-[float_5.5s_1.2s_ease-in-out_infinite] items-center gap-2 rounded-2xl border border-white/80 bg-white/90 px-3 py-2 text-xs font-extrabold text-slate-700 shadow-xl backdrop-blur sm:flex dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-teal-100 text-teal-600 dark:bg-teal-950/50 dark:text-teal-300"><Zap className="h-3.5 w-3.5" /></span>
            {t('landing.feat6Title')}
          </div>
          <div className="absolute -left-8 top-8 h-32 w-32 rounded-full bg-[#8b9cff]/25 blur-3xl" />
          <div className="absolute -right-4 bottom-0 h-40 w-40 rounded-full bg-[#63d8bc]/30 blur-3xl" />
          <div className="relative rounded-[2rem] border border-white/80 bg-white/80 p-2.5 shadow-[0_28px_80px_-24px_rgba(48,71,150,0.35)] backdrop-blur-xl dark:border-slate-700/60 dark:bg-slate-800/80 sm:p-4">
            <div className="overflow-hidden rounded-[1.5rem] bg-[#101936] p-4 text-white dark:bg-[#0d1530] sm:p-5">
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-2"><LogoMark light /><div><p className="text-sm font-extrabold">Nayma</p><p className="text-[10px] text-slate-400">{t('app.tagline')}</p></div></div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10"><BellRing className="h-4 w-4 text-[#7ce3c5]" /></div>
              </div>
              <div className="mb-4 flex items-end justify-between">
                <div><p className="text-xs text-slate-400">{t('landing.demoHello')}</p><h2 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl">{t('landing.demoTitle')}</h2></div>
                <div className="text-right"><p className="text-2xl font-extrabold text-[#7ce3c5] sm:text-3xl">62%</p><p className="text-[10px] text-slate-400">{t('landing.demoProgress')}</p></div>
              </div>
              <div className="mb-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full w-[62%] rounded-full bg-gradient-to-r from-[#3f55e8] to-[#63d8bc]" /></div>
              <div className="space-y-2">
                {demoTasks.map((task, index) => (
                  <div key={task.labelKey} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2.5 transition hover:translate-x-1 hover:bg-white/10" style={{ animation: `fadeUp 0.5s ${0.35 + index * 0.1}s ease-out both` }}>
                    <span className="w-10 text-[10px] font-bold text-slate-400">{task.time}</span>
                    <span className={`h-7 w-1.5 rounded-full ${task.color}`} />
                    <span className={`flex-1 text-sm font-semibold ${task.done ? 'text-slate-400 line-through' : 'text-white'}`}>{t(task.labelKey)}</span>
                    {task.done ? <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#63d8bc] text-[#101936]"><Check className="h-3.5 w-3.5" /></span> : <span className="h-6 w-6 rounded-full border border-white/20" />}
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <MiniStat icon={Target} value="4" label={t('landing.demoHabits')} color="text-[#63d8bc]" />
                <MiniStat icon={Clock3} value="6h" label={t('landing.demoPlanned')} color="text-[#8b9cff]" />
                <MiniStat icon={ListTodo} value="5/8" label={t('landing.demoTasks')} color="text-[#ffb45e]" />
              </div>
            </div>
          </div>
          <div className="absolute -bottom-4 -left-4 hidden animate-[float_4s_ease-in-out_infinite] rounded-2xl border border-white bg-white px-4 py-3 shadow-xl dark:border-slate-700 dark:bg-slate-800 sm:block">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-500 dark:bg-teal-950/40"><Check className="h-4 w-4" /></span>
              <div><p className="text-[10px] font-bold text-slate-400 dark:text-slate-500">{t('landing.demoToday')}</p><p className="text-xs font-extrabold text-slate-700 dark:text-slate-200">{t('landing.demoGoodProgress')}</p></div>
            </div>
          </div>
        </div>
      </section>

      {/* ===== STATS BAR ===== */}
      <section className="border-y border-slate-100 bg-white transition-colors dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid max-w-[1800px] grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 sm:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.key} className="flex flex-col items-center px-4 py-7 text-center sm:py-9">
              <p className="text-2xl font-extrabold tracking-tight text-[#3f55e8] dark:text-blue-400 sm:text-4xl">{stat.value}</p>
              <p className="mt-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500 sm:text-sm">{t(stat.key)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ===== HERO FEATURES (3 main) ===== */}
      <section id="features" className="relative z-10 bg-[#f8fbff] px-4 py-16 transition-colors dark:bg-slate-900 sm:px-6 sm:py-20 lg:px-8">
        <div className="mx-auto max-w-[1800px]">
          <div className="max-w-xl">
            <p className="text-xs font-extrabold tracking-[0.18em] text-[#3f55e8] dark:text-blue-400">{t('landing.featEyebrow')}</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-[#101936] dark:text-white sm:text-4xl lg:text-5xl">{t('landing.featTitle')}<br /><span className="text-[#3f55e8] dark:text-blue-400">{t('landing.featTitleAccent')}</span></h2>
          </div>
          <div className="mt-10 grid gap-4 sm:gap-5 md:grid-cols-3">
            {heroFeatures.map((feature, index) => {
              const c = colorMap[feature.color];
              return (
                <article key={feature.titleKey} className="rounded-3xl border border-slate-100 bg-white p-5 transition hover:shadow-xl hover:shadow-blue-900/5 dark:border-slate-700 dark:bg-slate-800 sm:p-7" style={{ animation: `fadeUp 0.6s ${index * 0.12}s ease-out both` }}>
                  <div className={`mb-7 flex h-12 w-12 items-center justify-center rounded-2xl ${c.bg} ${c.text} ${c.darkBg} ${c.darkText}`}><feature.icon className="h-5 w-5" /></div>
                  <p className="text-[10px] font-extrabold tracking-[0.16em] text-slate-400 dark:text-slate-500">{t(feature.eyebrowKey)}</p>
                  <h3 className="mt-2 text-lg font-extrabold tracking-tight text-[#101936] dark:text-white sm:text-xl">{t(feature.titleKey)}</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{t(feature.bodyKey)}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===== ALL FEATURES GRID (9 features) ===== */}
      <section id="all-features" className="relative z-10 border-y border-slate-100 bg-white px-4 py-16 transition-colors dark:border-slate-800 dark:bg-slate-900 sm:px-6 sm:py-20 lg:px-8">
        <div className="mx-auto max-w-[1800px]">
          <div className="text-center">
            <p className="text-xs font-extrabold tracking-[0.18em] text-[#3f55e8] dark:text-blue-400">{t('landing.allFeatEyebrow')}</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-[#101936] dark:text-white sm:text-4xl lg:text-5xl">
              {t('landing.allFeatTitle')} <span className="text-[#3f55e8] dark:text-blue-400">{t('landing.allFeatTitleAccent')}</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-slate-500 dark:text-slate-400 sm:text-base">{t('landing.allFeatSub')}</p>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {gridFeatures.map((feature, index) => {
              const c = colorMap[feature.color];
              return (
                <article key={feature.titleKey} className="group rounded-2xl border border-slate-100 bg-[#f8fbff] p-5 transition hover:-translate-y-1 hover:shadow-lg dark:border-slate-700 dark:bg-slate-800 sm:p-6" style={{ animation: `fadeUp 0.5s ${index * 0.08}s ease-out both` }}>
                  <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${c.bg} ${c.text} ${c.darkBg} ${c.darkText} transition group-hover:scale-110`}>
                    <feature.icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-extrabold tracking-tight text-[#101936] dark:text-white sm:text-lg">{t(feature.titleKey)}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t(feature.bodyKey)}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===== HOW IT WORKS ===== */}
      <section id="how" className="relative z-10 mx-auto grid max-w-[1800px] items-center gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-2 lg:gap-20 lg:px-12 lg:py-28 xl:px-16">
        <div className="relative order-2 lg:order-1">
          <div className="absolute inset-10 rounded-full bg-blue-100/60 blur-3xl dark:bg-blue-900/30" />
          <div className="relative rounded-[2rem] border border-slate-200 bg-white p-4 shadow-2xl shadow-blue-900/10 dark:border-slate-700 dark:bg-slate-800 sm:p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-700">
              <p className="text-sm font-extrabold text-[#101936] dark:text-white">{t('landing.howWeekLabel')}</p>
              <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">{t('landing.howWeekBadge')}</span>
            </div>
            <div className="mt-5 grid grid-cols-7 gap-1.5 sm:gap-2">
              {dayNames.map((day, i) => (
                <div key={day} className="text-center">
                  <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500">{day}</p>
                  <div className="mt-2 flex h-24 items-end justify-center rounded-xl bg-slate-50 p-1.5 dark:bg-slate-900 sm:h-28"><div className={`w-full rounded-lg ${i === 5 ? 'bg-orange-300' : i === 2 ? 'bg-teal-300' : 'bg-blue-200 dark:bg-blue-800'}`} style={{ height: `${35 + ((i * 17) % 55)}%` }} /></div>
                  <p className="mt-2 text-[10px] font-extrabold text-slate-500 dark:text-slate-400">{i === 5 ? '4/8' : `${5 + (i % 3)}/8`}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center gap-2 rounded-xl bg-teal-50 px-3 py-2.5 text-xs font-bold text-teal-700 dark:bg-teal-950/40 dark:text-teal-400"><Sparkles className="h-4 w-4" /> {t('landing.howConstancy')}</div>
          </div>
        </div>
        <div className="order-1 lg:order-2">
          <p className="text-xs font-extrabold tracking-[0.18em] text-[#3f55e8] dark:text-blue-400">{t('landing.howEyebrow')}</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-[#101936] dark:text-white sm:text-4xl lg:text-5xl">{t('landing.howTitle')}<br /><span className="text-teal-500 dark:text-teal-400">{t('landing.howTitleAccent')}</span></h2>
          <p className="mt-6 max-w-lg text-base leading-7 text-slate-500 dark:text-slate-400 sm:leading-8">{t('landing.howBody')}</p>
          <div className="mt-7 space-y-3.5 sm:space-y-4">{benefits.map((b) => <Benefit key={b} text={t(b)} />)}</div>
        </div>
      </section>

      {/* ===== FAQ ===== */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-20 lg:py-24">
        <div className="text-center">
          <p className="text-xs font-extrabold tracking-[0.18em] text-[#3f55e8] dark:text-blue-400">{t('landing.faqEyebrow')}</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-[#101936] dark:text-white sm:text-4xl lg:text-5xl">{t('landing.faqTitle')}</h2>
          <p className="mx-auto mt-4 max-w-lg text-sm leading-7 text-slate-500 dark:text-slate-400">{t('landing.faqSub')}</p>
        </div>
        <div className="mt-8 space-y-3 sm:mt-10">
          {faqKeys.map((fk, index) => {
            const open = faqOpen === index;
            return (
              <div key={fk} className={`overflow-hidden rounded-2xl border bg-white transition dark:bg-slate-800 ${open ? 'border-blue-200 shadow-lg shadow-blue-900/5 dark:border-blue-700' : 'border-slate-200 dark:border-slate-700'}`}>
                <button type="button" onClick={() => setFaqOpen(open ? null : index)} className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left text-sm font-extrabold text-[#101936] dark:text-white sm:px-6 sm:py-5">
                  <span>{t(`landing.${fk}Q`)}</span>
                  <ChevronDown className={`h-4 w-4 flex-shrink-0 text-[#3f55e8] transition-transform dark:text-blue-400 ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && <p className="px-4 pb-4 text-sm leading-7 text-slate-500 dark:text-slate-400 sm:px-6 sm:pb-5">{t(`landing.${fk}A`)}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {/* ===== CONTACT ===== */}
      <section id="contact" className="border-y border-slate-100 bg-white px-4 py-16 transition-colors dark:border-slate-800 dark:bg-slate-900 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="mx-auto grid max-w-[1800px] gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
          <div>
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400"><MessageCircle className="h-5 w-5" /></div>
            <p className="text-xs font-extrabold tracking-[0.18em] text-[#3f55e8] dark:text-blue-400">{t('landing.contactEyebrow')}</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-[#101936] dark:text-white sm:text-4xl lg:text-5xl">{t('landing.contactTitle')}</h2>
            <p className="mt-5 max-w-md text-base leading-7 text-slate-500 dark:text-slate-400">{t('landing.contactBody')}</p>
            <div className="mt-7 space-y-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-400"><Mail className="h-4 w-4" /></span>{t('landing.contactHuman')}</div>
              <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-500 dark:bg-orange-950/40 dark:text-orange-400"><Clock3 className="h-4 w-4" /></span>{t('landing.contactSupport')}</div>
            </div>
          </div>
          <form onSubmit={submitContact} className="rounded-[2rem] border border-slate-200 bg-[#f8fbff] p-4 shadow-xl shadow-blue-900/5 transition-colors dark:border-slate-700 dark:bg-slate-800 sm:p-6 lg:p-8">
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
              <label className="text-sm font-bold text-slate-700 dark:text-slate-200">{t('landing.contactName')}<input required minLength={2} maxLength={120} value={contact.name} onChange={(event) => setContact({ ...contact, name: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-slate-600 dark:bg-slate-900 dark:text-white" placeholder={t('landing.contactNamePlaceholder')} /></label>
              <label className="text-sm font-bold text-slate-700 dark:text-slate-200">{t('landing.contactEmail')}<input required type="email" maxLength={320} value={contact.email} onChange={(event) => setContact({ ...contact, email: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-slate-600 dark:bg-slate-900 dark:text-white" placeholder={t('landing.contactEmailPlaceholder')} /></label>
            </div>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200 sm:mt-5">{t('landing.contactSubject')}
              <select value={contact.subject} onChange={(event) => setContact({ ...contact, subject: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-slate-600 dark:bg-slate-900 dark:text-white">
                {subjectKeys.map((sk) => <option key={sk} value={t(`landing.${sk}`)}>{t(`landing.${sk}`)}</option>)}
              </select>
            </label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200 sm:mt-5">{t('landing.contactMessage')}<textarea required minLength={10} maxLength={5000} rows={5} value={contact.message} onChange={(event) => setContact({ ...contact, message: event.target.value })} className="mt-2 w-full resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-slate-600 dark:bg-slate-900 dark:text-white" placeholder={t('landing.contactMessagePlaceholder')} /></label>
            {contactStatus === 'sent' && <p className="mt-4 rounded-xl bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-700 dark:bg-teal-950/40 dark:text-teal-400">{t('landing.contactSent')}</p>}
            {contactStatus === 'error' && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600 dark:bg-red-950/40 dark:text-red-400">{t('landing.contactError')}</p>}
            <button disabled={contactStatus === 'sending'} type="submit" className="mt-4 inline-flex items-center gap-3 rounded-xl bg-[#3f55e8] px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-blue-500/20 transition hover:-translate-y-0.5 hover:bg-[#3047d9] disabled:cursor-wait disabled:opacity-60 sm:mt-5">{contactStatus === 'sending' ? t('landing.contactSending') : t('landing.contactSend')}<Send className="h-4 w-4" /></button>
          </form>
        </div>
      </section>

      {/* ===== PROMISE / CTA ===== */}
      <section id="promise" className="mx-5 mb-8 overflow-hidden rounded-[2rem] bg-[#101936] px-5 py-12 text-center text-white dark:bg-[#0d1530] dark:ring-1 dark:ring-slate-700 sm:mx-8 sm:px-10 sm:py-14 lg:mx-12 lg:max-w-[1800px] lg:py-16 xl:mx-auto xl:px-16">
        <div className="mx-auto max-w-2xl">
          <LogoMark light />
          <h2 className="mt-6 text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl lg:text-5xl">{t('landing.promiseTitle')}</h2>
          <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-slate-300 sm:text-base">{t('landing.promiseBody')}</p>
          {!maintenanceMode && <button onClick={() => onAuth('signup')} className="mt-8 inline-flex items-center gap-3 rounded-2xl bg-[#63d8bc] px-6 py-4 text-sm font-extrabold text-[#101936] transition hover:-translate-y-1 hover:bg-[#7ce3c5]">{t('landing.promiseCta')} <ArrowRight className="h-4 w-4" /></button>}
        </div>
      </section>

      {/* ===== FOOTER ===== */}
      <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid max-w-[1800px] gap-8 px-5 py-12 sm:px-8 md:grid-cols-[1.4fr_1fr] lg:px-12 xl:px-16">
          <div>
            <div className="flex items-center gap-2.5">
              <LogoMark small />
              <span className="text-lg font-extrabold tracking-[-0.03em] text-[#101936] dark:text-white">Nayma</span>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-7 text-slate-500 dark:text-slate-400">{t('landing.footerTagline')}</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-6 sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Nayma</p>
              <ul className="mt-4 space-y-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
                <li><a href="#features" className="transition hover:text-blue-600 dark:hover:text-blue-400">{t('landing.navFeatures')}</a></li>
                <li><a href="#how" className="transition hover:text-blue-600 dark:hover:text-blue-400">{t('landing.navHow')}</a></li>
                <li><a href="#promise" className="transition hover:text-blue-600 dark:hover:text-blue-400">{t('landing.navPromise')}</a></li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">{t('landing.navContact')}</p>
              <ul className="mt-4 space-y-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
                <li><a href="#faq" className="transition hover:text-blue-600 dark:hover:text-blue-400">FAQ</a></li>
                <li><a href="#contact" className="transition hover:text-blue-600 dark:hover:text-blue-400">{t('landing.navContact')}</a></li>
                <li><button type="button" onClick={() => onAuth('login')} className="transition hover:text-blue-600 dark:hover:text-blue-400">{t('landing.navLogin')}</button></li>
              </ul>
            </div>
          </nav>
        </div>
        <div className="border-t border-slate-100 dark:border-slate-800">
          <div className="mx-auto flex max-w-[1800px] flex-col gap-2 px-5 py-5 text-xs font-medium text-slate-400 dark:text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12 xl:px-16">
            <span>(c) {new Date().getFullYear()} Nayma. Tous droits reserves.</span>
            <span>{t('landing.footerTagline')}</span>
          </div>
        </div>
      </footer>
    </main>
  );
}

function LangSwitcher({ lang, setLang, open, setOpen, dark }: { lang: Lang; setLang: (l: Lang) => void; open: boolean; setOpen: (o: boolean) => void; dark: boolean }) {
  const current = LANGS.find((l) => l.key === lang) ?? LANGS[0];
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-600 transition hover:border-blue-200 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-400">
        <span>{current.flag}</span><span className="hidden sm:inline">{current.native}</span><ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className={`absolute right-0 top-11 z-50 w-40 rounded-2xl border p-1.5 shadow-xl ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-white'}`}>
          {LANGS.map((l) => (
            <button key={l.key} onClick={() => { setLang(l.key); setOpen(false); }} className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition ${l.key === lang ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700'}`}>
              <span>{l.flag}</span><span>{l.native}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function LogoMark({ light = false, small = false }: { light?: boolean; small?: boolean }) {
  return (
    <span className={`relative flex ${small ? 'h-5 w-5 rounded-md' : 'h-10 w-10 rounded-xl'} items-center justify-center bg-gradient-to-br from-[#3f55e8] via-[#6d4fe8] to-[#16c6a1] shadow-lg shadow-blue-500/20`}>
      <CalendarCheck2 className={`${small ? 'h-3 w-3' : 'h-5 w-5'} text-white`} strokeWidth={2.5} />
    </span>
  );
}

function MiniStat({ icon: Icon, value, label, color }: { icon: typeof Target; value: string; label: string; color: string }) {
  return <div className="rounded-xl bg-white/[0.07] p-2.5"><div className="flex items-center gap-1.5"><Icon className={`h-3 w-3 ${color}`} /><span className="text-sm font-extrabold text-white">{value}</span></div><p className="mt-1 text-[9px] text-slate-400">{label}</p></div>;
}

function Benefit({ text }: { text: string }) {
  return <div className="flex items-center gap-3 text-sm font-bold text-slate-700 dark:text-slate-200"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-100 text-teal-600 dark:bg-teal-950/50 dark:text-teal-400"><Check className="h-3.5 w-3.5" /></span>{text}</div>;
}
