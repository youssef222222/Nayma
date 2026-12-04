import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, type Profile, type UserType } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { getStreakInfo, type StreakInfo } from '@/lib/streak';
import { BANNERS, getBanner, DEFAULT_BANNER } from '@/lib/banners';
import AvatarCropper from './AvatarCropper';
import {
  Camera, LogOut, Check, AlertCircle, User,
  Mail, CalendarDays, Sparkles, Shield,
  CheckCircle2, Calendar, BarChart3, Flame, TrendingUp, Target,
  Award, Snowflake, Zap, Trophy, Lock, ImageIcon, Check as CheckIcon,
  Rocket, Star, Crown, Medal, Moon, Sun, Heart, BookMarked, PartyPopper, Swords, Leaf, X,
  Clock, Phone as PhoneIcon,
} from 'lucide-react';

const TYPE_META: Record<UserType, { emoji: string; color: string; ring: string }> = {
  student: { emoji: '🎓', color: 'from-violet-500 to-purple-600', ring: 'shadow-violet-500/30' },
  freelancer: { emoji: '💻', color: 'from-blue-500 to-cyan-600', ring: 'shadow-blue-500/30' },
  employee: { emoji: '💼', color: 'from-emerald-500 to-teal-600', ring: 'shadow-emerald-500/30' },
  other: { emoji: '✨', color: 'from-amber-500 to-orange-600', ring: 'shadow-amber-500/30' },
};

interface ProfileScreenProps {
  dark: boolean;
  setDark: (v: boolean) => void;
  onSignOut: () => Promise<void>;
}

interface Stats {
  totalTasks: number;
  doneTasks: number;
  totalEvents: number;
  activeDays: number;
  weekendActiveDays: number;
  morningTasks: number;
  nightTasks: number;
  templateCount: number;
}

export default function ProfileScreen({ dark: _dark, setDark: _setDark, onSignOut }: ProfileScreenProps) {
  const { user } = useAuth();
  const { t, locale, lang } = useI18n();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [stats, setStats] = useState<Stats>({ totalTasks: 0, doneTasks: 0, totalEvents: 0, activeDays: 0, weekendActiveDays: 0, morningTasks: 0, nightTasks: 0, templateCount: 0 });
  const [streak, setStreak] = useState<StreakInfo | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [bannerId, setBannerId] = useState<string>(DEFAULT_BANNER);
  const [bannerPickerOpen, setBannerPickerOpen] = useState(false);
  const [achModalOpen, setAchModalOpen] = useState(false);
  const [unlockedAch, setUnlockedAch] = useState<Record<string, string>>({});
  const [pendingRequests, setPendingRequests] = useState<{ id: string; request_type: string; requested_value: string; status: string }[]>([]);
  const [changeModal, setChangeModal] = useState<null | 'email' | 'phone'>(null);
  const [changeValue, setChangeValue] = useState('');
  const [changeLoading, setChangeLoading] = useState(false);
  const [changeMsg, setChangeMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const fetchProfile = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (data) {
      setProfile(data);
      setDisplayName(data.display_name ?? '');
      setAvatarUrl(data.avatar_url ?? null);
      setBannerId(data.banner_url ?? DEFAULT_BANNER);
    }
    setLoading(false);
  }, [user]);

  const fetchStats = useCallback(async () => {
    if (!user) return;
    const [tasksRes, doneRes, eventsRes, doneDatesRes, eventDatesRes, doneTimesRes, templatesRes] = await Promise.all([
      supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
      supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('status', 'done'),
      supabase.from('events').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
      supabase.from('tasks').select('scheduled_date').eq('user_id', user.id).eq('status', 'done'),
      supabase.from('events').select('event_date').eq('user_id', user.id),
      supabase.from('tasks').select('scheduled_date, scheduled_time').eq('user_id', user.id).eq('status', 'done').not('scheduled_time', 'is', null),
      supabase.from('user_day_templates').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    ]);
    const activeSet = new Set<string>();
    const weekendSet = new Set<string>();
    for (const tk of doneDatesRes.data ?? []) {
      if (tk.scheduled_date) {
        activeSet.add(tk.scheduled_date);
        const day = new Date(tk.scheduled_date + 'T00:00:00').getDay();
        if (day === 0 || day === 6) weekendSet.add(tk.scheduled_date);
      }
    }
    for (const ev of eventDatesRes.data ?? []) {
      if (ev.event_date) {
        activeSet.add(ev.event_date);
        const day = new Date(ev.event_date + 'T00:00:00').getDay();
        if (day === 0 || day === 6) weekendSet.add(ev.event_date);
      }
    }
    let morningTasks = 0;
    let nightTasks = 0;
    for (const tk of doneTimesRes.data ?? []) {
      if (!tk.scheduled_time) continue;
      const hour = parseInt(tk.scheduled_time.split(':')[0], 10);
      if (hour < 12) morningTasks++;
      if (hour >= 20) nightTasks++;
    }
    setStats({
      totalTasks: tasksRes.count ?? 0,
      doneTasks: doneRes.count ?? 0,
      totalEvents: eventsRes.count ?? 0,
      activeDays: activeSet.size,
      weekendActiveDays: weekendSet.size,
      morningTasks,
      nightTasks,
      templateCount: templatesRes.count ?? 0,
    });
  }, [user]);

  const fetchUnlockedAch = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('user_achievements').select('achievement_key, unlocked_at').eq('user_id', user.id);
    const map: Record<string, string> = {};
    for (const row of data ?? []) {
      map[row.achievement_key] = row.unlocked_at;
    }
    setUnlockedAch(map);
  }, [user]);

  const fetchStreak = useCallback(async () => {
    if (!user) return;
    const info = await getStreakInfo(user.id);
    setStreak(info);
  }, [user]);

  const fetchPendingRequests = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('profile_change_requests').select('id, request_type, requested_value, status').eq('user_id', user.id).order('created_at', { ascending: false });
    setPendingRequests(data ?? []);
  }, [user]);

  useEffect(() => {
    fetchProfile();
    fetchStats();
    fetchStreak();
    fetchUnlockedAch();
    fetchPendingRequests();
  }, [fetchProfile, fetchStats, fetchStreak, fetchUnlockedAch, fetchPendingRequests]);

  // Sync newly-unlocked achievements to DB (runs after stats/streak load)
  // achievements array is defined below; we use a ref-style pattern by putting
  // the sync in a separate useEffect after achievements is computed.

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    setError('');
    setSaved(false);
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName.trim() || null })
      .eq('id', user.id);
    if (error) {
      setError(error.message);
    } else {
      setProfile((prev) => prev ? { ...prev, display_name: displayName.trim() || null } : prev);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    }
    setSaving(false);
  };

  const handleSelectBanner = async (id: string) => {
    if (!user) return;
    setBannerId(id);
    setBannerPickerOpen(false);
    const { error: updateError } = await supabase.from('profiles').update({ banner_url: id }).eq('id', user.id);
    if (updateError) {
      setError(updateError.message);
    } else {
      setProfile((prev) => prev ? { ...prev, banner_url: id } : prev);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError(t('profile.imgTooBig'));
      return;
    }
    setPendingFile(file);
    e.target.value = '';
  };

  const handleCropConfirm = async (blob: Blob) => {
    if (!user) return;
    setUploading(true);
    setError('');
    const path = `${user.id}/avatar.jpg`;

    if (avatarUrl) {
      const oldPath = avatarUrl.split('/avatars/')[1];
      if (oldPath) {
        await supabase.storage.from('avatars').remove([oldPath]);
      }
    }

    const { error: uploadError } = await supabase.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
    if (uploadError) {
      setError(uploadError.message);
      setUploading(false);
      setPendingFile(null);
      return;
    }

    const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);
    const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`;

    const { error: updateError } = await supabase.from('profiles').update({ avatar_url: urlData.publicUrl }).eq('id', user.id);
    if (updateError) {
      setError(updateError.message);
    } else {
      setAvatarUrl(publicUrl);
      setProfile((prev) => prev ? { ...prev, avatar_url: urlData.publicUrl } : prev);
    }
    setUploading(false);
    setPendingFile(null);
  };

  const userTypeKey = profile ? profile.user_type : 'other';
  const typeMeta = TYPE_META[userTypeKey];
  const typeLabel = t(`type.${userTypeKey}`);
  const banner = getBanner(bannerId);
  const bannerQuote = banner.quote[lang];
  const bannerAuthor = banner.author[lang];
  const memberSince = profile ? new Date(profile.created_at).toLocaleDateString(locale, { month: 'long', year: 'numeric' }) : '';
  const completionRate = stats.totalTasks > 0 ? Math.round((stats.doneTasks / stats.totalTasks) * 100) : 0;

  const achievements = [
    { key: 'first_task', icon: Zap, label: t('profile.achFirstTask'), desc: t('profile.achFirstTaskDesc'), unlocked: stats.doneTasks >= 1, color: 'from-amber-400 to-orange-500' },
    { key: 'ten_tasks', icon: Target, label: t('profile.achTenTasks'), desc: t('profile.achTenTasksDesc'), unlocked: stats.doneTasks >= 10, color: 'from-blue-400 to-cyan-500' },
    { key: 'fifty_tasks', icon: Rocket, label: t('profile.achFiftyTasks'), desc: t('profile.achFiftyTasksDesc'), unlocked: stats.doneTasks >= 50, color: 'from-emerald-400 to-teal-500' },
    { key: 'hundred_tasks', icon: Crown, label: t('profile.achHundredTasks'), desc: t('profile.achHundredTasksDesc'), unlocked: stats.doneTasks >= 100, color: 'from-yellow-400 to-amber-500' },
    { key: 'week_streak', icon: Flame, label: t('profile.achWeekStreak'), desc: t('profile.achWeekStreakDesc'), unlocked: (streak?.best ?? 0) >= 7, color: 'from-orange-400 to-red-500' },
    { key: 'month_streak', icon: Medal, label: t('profile.achMonthStreak'), desc: t('profile.achMonthStreakDesc'), unlocked: (streak?.best ?? 0) >= 30, color: 'from-rose-400 to-pink-500' },
    { key: 'hundred_streak', icon: Trophy, label: t('profile.achHundredStreak'), desc: t('profile.achHundredStreakDesc'), unlocked: (streak?.best ?? 0) >= 100, color: 'from-orange-500 to-yellow-600' },
    { key: 'month_active', icon: TrendingUp, label: t('profile.achMonthActive'), desc: t('profile.achMonthActiveDesc'), unlocked: stats.activeDays >= 20, color: 'from-blue-400 to-indigo-500' },
    { key: 'fifty_active', icon: Star, label: t('profile.achFiftyActive'), desc: t('profile.achFiftyActiveDesc'), unlocked: stats.activeDays >= 50, color: 'from-violet-400 to-purple-500' },
    { key: 'hundred_active', icon: Heart, label: t('profile.achHundredActive'), desc: t('profile.achHundredActiveDesc'), unlocked: stats.activeDays >= 100, color: 'from-pink-400 to-rose-500' },
    { key: 'all_done', icon: PartyPopper, label: t('profile.achAllDone'), desc: t('profile.achAllDoneDesc'), unlocked: stats.totalTasks > 0 && stats.doneTasks === stats.totalTasks, color: 'from-green-400 to-emerald-500' },
    { key: 'weekend_warrior', icon: Swords, label: t('profile.achWeekendWarrior'), desc: t('profile.achWeekendWarriorDesc'), unlocked: stats.weekendActiveDays >= 5, color: 'from-slate-400 to-gray-600' },
    { key: 'event_planner', icon: Calendar, label: t('profile.achEventPlanner'), desc: t('profile.achEventPlannerDesc'), unlocked: stats.totalEvents >= 5, color: 'from-rose-400 to-red-500' },
    { key: 'early_bird', icon: Sun, label: t('profile.achEarlyBird'), desc: t('profile.achEarlyBirdDesc'), unlocked: stats.morningTasks >= 3, color: 'from-yellow-300 to-orange-400' },
    { key: 'night_owl', icon: Moon, label: t('profile.achNightOwl'), desc: t('profile.achNightOwlDesc'), unlocked: stats.nightTasks >= 3, color: 'from-indigo-400 to-blue-600' },
    { key: 'template_master', icon: BookMarked, label: t('profile.achTemplateMaster'), desc: t('profile.achTemplateMasterDesc'), unlocked: stats.templateCount >= 1, color: 'from-cyan-400 to-sky-500' },
    { key: 'freeze_used', icon: Snowflake, label: t('profile.achFreezeUsed'), desc: t('profile.achFreezeUsedDesc'), unlocked: (streak?.freezesUsed ?? 0) >= 1, color: 'from-cyan-400 to-blue-500' },
    { key: 'comeback', icon: Leaf, label: t('profile.achComeback'), desc: t('profile.achComebackDesc'), unlocked: (streak?.current ?? 0) >= 1 && (streak?.best ?? 0) > (streak?.current ?? 0), color: 'from-green-400 to-lime-500' },
  ];

  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  // Sync newly-unlocked achievements to DB
  useEffect(() => {
    if (!user) return;
    const newlyUnlocked = achievements
      .filter((a) => a.unlocked && !unlockedAch[a.key])
      .map((a) => ({ user_id: user.id, achievement_key: a.key }));
    if (newlyUnlocked.length > 0) {
      supabase.from('user_achievements').upsert(newlyUnlocked, { onConflict: 'user_id,achievement_key' }).then(({ error }) => {
        if (!error) fetchUnlockedAch();
      });
    }
  }, [user, unlockedAch, fetchUnlockedAch, stats, streak]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-slate-700 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen transition-colors pb-12">
      {pendingFile && (
        <AvatarCropper
          file={pendingFile}
          onCancel={() => setPendingFile(null)}
          onConfirm={handleCropConfirm}
        />
      )}

      {/* Hero banner — motivational gradient with quote */}
      <div className={`relative h-64 md:h-80 bg-gradient-to-br ${banner.gradient} overflow-hidden`}>
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, rgba(255,255,255,0.5) 0%, transparent 50%), radial-gradient(circle at 80% 20%, rgba(255,255,255,0.35) 0%, transparent 40%), radial-gradient(circle at 60% 80%, rgba(255,255,255,0.25) 0%, transparent 45%)' }} />
        <div className="absolute inset-0" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)', backgroundSize: '28px 28px' }} />
        <div className="absolute -top-8 -right-8 w-40 h-40 rounded-full bg-white/10 blur-2xl animate-pulse" style={{ animationDuration: '4s' }} />
        <div className="absolute top-12 left-1/3 w-24 h-24 rounded-full bg-white/10 blur-xl animate-pulse" style={{ animationDuration: '5s', animationDelay: '1s' }} />

        {/* Quote overlay */}
        <div className="absolute inset-0 flex items-center justify-center px-6">
          <div className="text-center max-w-xl">
            <p className="text-white text-lg md:text-2xl font-bold leading-tight drop-shadow-lg" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.3)' }}>
              "{bannerQuote}"
            </p>
            {bannerAuthor && (
              <p className="text-white/70 text-sm mt-2 font-medium">— {bannerAuthor}</p>
            )}
          </div>
        </div>

        {/* Banner picker button */}
        <button
          onClick={() => setBannerPickerOpen(true)}
          className="absolute top-4 right-4 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/20 backdrop-blur-md text-white text-xs font-semibold hover:bg-white/30 transition border border-white/20"
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t('profile.bannerSection')}</span>
        </button>
      </div>

      {/* Banner picker modal */}
      {bannerPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setBannerPickerOpen(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden fade-up max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('profile.bannerSection')}</h3>
                <p className="text-xs text-slate-400">{t('profile.bannerSub')}</p>
              </div>
              <button onClick={() => setBannerPickerOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {BANNERS.map((b) => {
                const isActive = b.id === bannerId;
                return (
                  <button
                    key={b.id}
                    onClick={() => handleSelectBanner(b.id)}
                    className={`relative h-28 rounded-2xl overflow-hidden bg-gradient-to-br ${b.gradient} transition-all ${isActive ? 'ring-4 ring-blue-500 scale-[0.98]' : 'hover:scale-[1.02] ring-0'}`}
                  >
                    <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 30% 40%, rgba(255,255,255,0.6) 0%, transparent 50%)' }} />
                    <div className="absolute inset-0 flex items-center justify-center px-4">
                      <p className="text-white text-sm font-bold text-center drop-shadow line-clamp-2">"{b.quote[lang]}"</p>
                    </div>
                    {isActive && (
                      <div className="absolute top-2 right-2 w-7 h-7 rounded-full bg-blue-500 text-white flex items-center justify-center shadow-lg">
                        <CheckIcon className="w-4 h-4" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="max-w-3xl mx-auto px-4 md:px-6 -mt-28">
        {/* Profile header card */}
        <div className="relative z-10 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-visible fade-up">
          <div className="px-6 pt-6 pb-6 flex flex-col md:flex-row md:items-end gap-5">
            <div className="relative flex-shrink-0 group">
              {/* Glowing ring behind avatar */}
              <div className={`absolute -inset-1 rounded-full bg-gradient-to-br ${typeMeta.color} opacity-40 blur-md transition-opacity group-hover:opacity-60`} />
              {/* Avatar circle */}
              <div className={`relative w-32 h-32 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 ring-4 ring-white dark:ring-slate-900 shadow-xl -mt-14 ${typeMeta.ring}`}>
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <div className={`w-full h-full flex items-center justify-center text-5xl bg-gradient-to-br ${typeMeta.color}`}>
                    {typeMeta.emoji}
                  </div>
                )}
              </div>
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-blue-500 text-white flex items-center justify-center shadow-lg hover:bg-blue-600 hover:scale-110 active:scale-95 transition disabled:opacity-50 ring-3 ring-white dark:ring-slate-900"
                title={t('profile.avatarBtn')}
              >
                {uploading ? (
                  <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
              </button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFileSelect} />
            </div>

            <div className="flex-1 min-w-0 md:pb-1">
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {displayName || user?.email?.split('@')[0] || 'User'}
              </h1>
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r ${typeMeta.color} text-white text-xs font-bold shadow-sm`}>
                  {typeMeta.emoji} {typeLabel}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <CalendarDays className="w-3.5 h-3.5" /> {t('profile.memberSince', { date: memberSince })}
                </span>
              </div>
            </div>
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-3 border-t border-slate-100 dark:border-slate-800 rounded-b-3xl overflow-hidden">
            <StatCell
              icon={CheckCircle2}
              value={stats.doneTasks}
              sub={t('profile.tasksSub', { count: stats.totalTasks })}
              accent="text-emerald-500"
              label={t('profile.tasks')}
            />
            <StatCell
              icon={Calendar}
              value={stats.totalEvents}
              sub={t('profile.eventsSub')}
              accent="text-rose-500"
              label={t('profile.events')}
              border
            />
            <StatCell
              icon={BarChart3}
              value={`${completionRate}%`}
              sub={t('profile.rateSub')}
              accent="text-blue-500"
              label={t('profile.rate')}
              progress={completionRate}
            />
          </div>
        </div>

        {/* Streak section */}
        <div className="mt-6 flex items-center gap-2.5 mb-3 px-1">
          <div className="w-7 h-7 rounded-lg bg-orange-50 dark:bg-orange-950/40 flex items-center justify-center">
            <Flame className="w-4 h-4 text-orange-500" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t('profile.streakSection')}</h2>
            <p className="text-xs text-slate-400">{t('profile.streakSub')}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-6">
          {/* Current streak */}
          <div className="relative bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/30 dark:to-amber-950/30 rounded-2xl p-4 border border-orange-200/50 dark:border-orange-900/30 overflow-hidden fade-up">
            <div className="absolute -top-4 -right-4 w-16 h-16 rounded-full bg-orange-200/30 dark:bg-orange-800/20 blur-xl" />
            <div className="relative">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center mb-2 shadow-lg shadow-orange-500/20">
                <Flame className="w-5 h-5 text-white" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{streak?.current ?? 0}</p>
              <p className="text-[10px] text-slate-500 font-medium">{t('profile.currentStreak')}</p>
            </div>
          </div>

          {/* Best streak */}
          <div className="relative bg-gradient-to-br from-amber-50 to-yellow-50 dark:from-amber-950/30 dark:to-yellow-950/30 rounded-2xl p-4 border border-amber-200/50 dark:border-amber-900/30 overflow-hidden fade-up" style={{ animationDelay: '0.05s' }}>
            <div className="absolute -top-4 -right-4 w-16 h-16 rounded-full bg-amber-200/30 dark:bg-amber-800/20 blur-xl" />
            <div className="relative">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-yellow-500 flex items-center justify-center mb-2 shadow-lg shadow-amber-500/20">
                <Award className="w-5 h-5 text-white" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{streak?.best ?? 0}</p>
              <p className="text-[10px] text-slate-500 font-medium">{t('profile.bestStreak')}</p>
            </div>
          </div>

          {/* Freezes */}
          <div className="relative bg-gradient-to-br from-cyan-50 to-sky-50 dark:from-cyan-950/30 dark:to-sky-950/30 rounded-2xl p-4 border border-cyan-200/50 dark:border-cyan-900/30 overflow-hidden fade-up" style={{ animationDelay: '0.1s' }}>
            <div className="absolute -top-4 -right-4 w-16 h-16 rounded-full bg-cyan-200/30 dark:bg-cyan-800/20 blur-xl" />
            <div className="relative">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-sky-500 flex items-center justify-center mb-2 shadow-lg shadow-cyan-500/20">
                <Snowflake className="w-5 h-5 text-white" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{streak?.freezesAvailable ?? 0}</p>
              <p className="text-[10px] text-slate-500 font-medium">{t('profile.freezes')}</p>
            </div>
          </div>
        </div>

        {/* Achievements */}
        <div className="flex items-center justify-between mb-3 px-1">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-violet-50 dark:bg-violet-950/40 flex items-center justify-center">
              <Trophy className="w-4 h-4 text-violet-500" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t('profile.achievements')}</h2>
              <p className="text-[11px] text-slate-400">{unlockedCount}/{achievements.length} {t('profile.achUnlocked')}</p>
            </div>
          </div>
          <button
            onClick={() => setAchModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900/50 text-violet-600 dark:text-violet-400 text-xs font-semibold hover:bg-violet-100 dark:hover:bg-violet-900/40 transition"
          >
            <Trophy className="w-3.5 h-3.5" />
            {t('profile.achViewAll')}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
          {achievements.slice(0, 6).map((ach, i) => (
            <div
              key={ach.key}
              className={`relative rounded-2xl p-4 border overflow-hidden fade-up transition-all ${ach.unlocked ? 'border-transparent shadow-md hover:scale-[1.03] cursor-default' : 'border-slate-200 dark:border-slate-800 opacity-60'}`}
              style={{ animationDelay: `${0.15 + i * 0.05}s` }}
            >
              {ach.unlocked ? (
                <div className={`absolute inset-0 bg-gradient-to-br ${ach.color} opacity-10`} />
              ) : null}
              <div className="relative flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${ach.unlocked ? `bg-gradient-to-br ${ach.color} shadow-lg` : 'bg-slate-100 dark:bg-slate-800'}`}>
                  {ach.unlocked ? (
                    <ach.icon className="w-5 h-5 text-white" />
                  ) : (
                    <Lock className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className={`text-sm font-bold ${ach.unlocked ? 'text-slate-900 dark:text-white' : 'text-slate-500'}`}>{ach.label}</p>
                  <p className="text-[11px] text-slate-400 truncate">{ach.desc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Achievements modal — all achievements, locked & unlocked */}
        {achModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setAchModalOpen(false)}>
            <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden fade-up max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('profile.achievements')}</h3>
                  <p className="text-xs text-slate-400">{unlockedCount}/{achievements.length} {t('profile.achUnlocked')}</p>
                </div>
                <button onClick={() => setAchModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {achievements.map((ach, i) => (
                  <div
                    key={ach.key}
                    className={`relative rounded-2xl p-4 border overflow-hidden fade-up transition-all ${ach.unlocked ? 'border-transparent shadow-md' : 'border-slate-200 dark:border-slate-800 opacity-60'}`}
                    style={{ animationDelay: `${i * 0.04}s` }}
                  >
                    {ach.unlocked ? (
                      <div className={`absolute inset-0 bg-gradient-to-br ${ach.color} opacity-10`} />
                    ) : null}
                    <div className="relative flex items-center gap-3">
                      <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${ach.unlocked ? `bg-gradient-to-br ${ach.color} shadow-lg` : 'bg-slate-100 dark:bg-slate-800'}`}>
                        {ach.unlocked ? (
                          <ach.icon className="w-5 h-5 text-white" />
                        ) : (
                          <Lock className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-bold ${ach.unlocked ? 'text-slate-900 dark:text-white' : 'text-slate-500'}`}>{ach.label}</p>
                        <p className="text-[11px] text-slate-400 truncate">{ach.desc}</p>
                        {ach.unlocked && unlockedAch[ach.key] && (
                          <p className="text-[10px] text-emerald-500 font-medium mt-0.5">
                            {t('profile.achEarnedOn')} {new Date(unlockedAch[ach.key]).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Identity section */}
        <div className="mt-6 flex items-center gap-2.5 mb-3 px-1">
          <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/40 flex items-center justify-center">
            <User className="w-4 h-4 text-blue-500" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t('profile.sectionTitle')}</h2>
            <p className="text-xs text-slate-400">{t('profile.sectionDesc')}</p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm mb-6 fade-up">
          <div className="space-y-4">
            {/* Display name */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-1.5">
                <User className="w-3.5 h-3.5" /> {t('profile.name')}
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t('profile.namePlaceholder')}
                maxLength={50}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition"
              />
            </div>

            {/* Email — read only with change request button */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-1.5">
                <Mail className="w-3.5 h-3.5" /> Email
              </label>
              <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <span className="text-sm text-slate-600 dark:text-slate-300 truncate">{user?.email}</span>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-[10px] font-bold text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <Shield className="w-3 h-3" /> {t('profile.verified')}
                  </span>
                  <button
                    onClick={() => { setChangeModal('email'); setChangeValue(''); setChangeMsg(null); }}
                    className="text-xs font-bold text-blue-500 hover:text-blue-600 transition flex items-center gap-1"
                  >
                    <Mail className="w-3 h-3" /> {t('profile.requestChange')}
                  </button>
                </div>
              </div>
              {pendingRequests.filter((r) => r.request_type === 'email' && r.status === 'pending').length > 0 && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-500 font-medium">
                  <Clock className="w-3 h-3" /> {t('profile.changePending')}
                </p>
              )}
            </div>

            {/* Phone — read only with change request button */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-1.5">
                <PhoneIcon className="w-3.5 h-3.5" /> {t('auth.phone')}
              </label>
              <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <span className="text-sm text-slate-600 dark:text-slate-300 truncate tabular-nums">{profile?.phone || '—'}</span>
                <button
                  onClick={() => { setChangeModal('phone'); setChangeValue(''); setChangeMsg(null); }}
                  className="text-xs font-bold text-blue-500 hover:text-blue-600 transition flex items-center gap-1 flex-shrink-0"
                >
                  <PhoneIcon className="w-3 h-3" /> {t('profile.requestChange')}
                </button>
              </div>
              {pendingRequests.filter((r) => r.request_type === 'phone' && r.status === 'pending').length > 0 && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-500 font-medium">
                  <Clock className="w-3 h-3" /> {t('profile.changePending')}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 mt-4">
            {saved && (
              <span className="text-sm text-emerald-500 font-medium flex items-center gap-1.5 animate-[grow_0.2s_ease-out]">
                <Check className="w-4 h-4" /> {t('profile.saved')}
              </span>
            )}
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 text-white text-sm font-bold disabled:opacity-50 hover:opacity-90 hover:scale-[1.02] active:scale-[0.98] transition flex items-center gap-2 shadow-lg shadow-blue-500/20"
            >
              {saving ? t('common.loading') : t('common.save')}
            </button>
          </div>
          {error && (
            <p className="text-red-500 text-sm mt-3 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" /> {error}
            </p>
          )}
        </div>

        {/* Mini highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          <HighlightCard
            icon={Flame}
            label={t('profile.hlActive')}
            value={String(stats.activeDays)}
            tint="from-orange-50 to-amber-50 dark:from-orange-950/20 dark:to-amber-950/20"
            iconBg="bg-orange-100 dark:bg-orange-900/30"
            iconColor="text-orange-600"
          />
          <HighlightCard
            icon={TrendingUp}
            label={t('profile.hlDone')}
            value={String(stats.doneTasks)}
            tint="from-blue-50 to-indigo-50 dark:from-blue-950/20 dark:to-indigo-950/20"
            iconBg="bg-blue-100 dark:bg-blue-900/30"
            iconColor="text-blue-600"
          />
          <HighlightCard
            icon={Target}
            label={t('profile.hlEvents')}
            value={String(stats.totalEvents)}
            tint="from-rose-50 to-pink-50 dark:from-rose-950/20 dark:to-pink-950/20"
            iconBg="bg-rose-100 dark:bg-rose-900/30"
            iconColor="text-rose-600"
          />
        </div>

        {/* Sign out — isolated */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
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

        {/* Footer */}
        <div className="flex items-center justify-center gap-1.5 text-xs text-slate-300 dark:text-slate-600 mt-8">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{t('app.footer')}</span>
        </div>
      </div>

      {/* Change request modal */}
      {changeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setChangeModal(null)}>
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {changeModal === 'email' ? t('profile.changeEmailTitle') : t('profile.changePhoneTitle')}
              </h3>
              <button onClick={() => setChangeModal(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">{t('profile.changeBody')}</p>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              {changeModal === 'email' ? t('profile.newEmail') : t('profile.newPhone')}
            </label>
            <input
              type={changeModal === 'email' ? 'email' : 'tel'}
              value={changeValue}
              onChange={(e) => setChangeValue(e.target.value)}
              placeholder={changeModal === 'email' ? 'youssefjebari60@gmail.com' : '+212 7 07 86 25 14'}
              autoFocus
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition"
            />
            {changeMsg && (
              <p className={`mt-3 text-sm font-medium flex items-center gap-1.5 ${changeMsg.type === 'success' ? 'text-emerald-500' : 'text-red-500'}`}>
                {changeMsg.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                {changeMsg.text}
              </p>
            )}
            <div className="flex gap-3 mt-5">
              <button
                onClick={() => { setChangeModal(null); setChangeMsg(null); }}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('admin.cancel')}
              </button>
              <button
                onClick={async () => {
                  if (!user || !changeValue.trim()) return;
                  setChangeLoading(true);
                  setChangeMsg(null);
                  const currentValue = changeModal === 'email' ? (user.email ?? '') : (profile?.phone ?? '');
                  const { error: insertError } = await supabase.from('profile_change_requests').insert({
                    user_id: user.id,
                    request_type: changeModal,
                    current_value: currentValue,
                    requested_value: changeValue.trim(),
                  });
                  if (insertError) {
                    setChangeMsg({ type: 'error', text: insertError.message });
                  } else {
                    setChangeMsg({ type: 'success', text: t('profile.changeSubmitted') });
                    setChangeValue('');
                    fetchPendingRequests();
                    setTimeout(() => setChangeModal(null), 1800);
                  }
                  setChangeLoading(false);
                }}
                disabled={changeLoading || !changeValue.trim()}
                className="flex-1 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-600 disabled:opacity-50 transition"
              >
                {changeLoading ? t('common.loading') : t('profile.submitChange')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCell({
  icon: Icon, value, sub, accent, label, border, progress,
}: {
  icon: typeof User; value: string | number; sub: string; accent: string; label: string; border?: boolean; progress?: number;
}) {
  return (
    <div className={`px-4 py-4 text-center ${border ? 'border-r border-slate-100 dark:border-slate-800' : ''}`}>
      <div className="flex items-center justify-center gap-1.5 text-slate-400 mb-1">
        <Icon className={`w-3.5 h-3.5 ${accent}`} />
        <span className="text-[11px] font-semibold uppercase tracking-wide">{label}</span>
      </div>
      <p className="text-xl font-extrabold text-slate-900 dark:text-white">{value}</p>
      <p className="text-[10px] text-slate-400">{sub}</p>
      {progress !== undefined && (
        <div className="mt-1 h-1 w-16 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all duration-700" style={{ width: `${progress}%` }} />
        </div>
      )}
    </div>
  );
}

function HighlightCard({
  icon: Icon, label, value, tint, iconBg, iconColor,
}: {
  icon: typeof User; label: string; value: string; tint: string; iconBg: string; iconColor: string;
}) {
  return (
    <div className={`rounded-2xl p-4 bg-gradient-to-br ${tint} border border-white/40 dark:border-slate-800 flex items-center gap-3 fade-up hover:scale-[1.02] transition-transform`}>
      <div className={`w-10 h-10 rounded-xl ${iconBg} flex items-center justify-center flex-shrink-0`}>
        <Icon className={`w-5 h-5 ${iconColor}`} />
      </div>
      <div className="min-w-0">
        <p className="text-lg font-extrabold text-slate-900 dark:text-white leading-none">{value}</p>
        <p className="text-[11px] text-slate-500 mt-1 truncate">{label}</p>
      </div>
    </div>
  );
}
