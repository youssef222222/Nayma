import { useCallback, useEffect, useState } from 'react';
import {
  Settings, RefreshCw, ToggleLeft, ToggleRight, Hash,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';

interface Setting {
  key: string;
  value: boolean | number | string;
  description: string | null;
  updated_at: string;
}

function normalizeSettingValue(value: boolean | number | string): boolean | number | string {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return value;
}

export default function SystemSettingsPanel() {
  const { t } = useI18n();
  const [settings, setSettings] = useState<Setting[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.rpc('admin_get_settings');
    if (data) setSettings(data as Setting[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const updateBoolSetting = async (key: string, current: boolean) => {
    setSaving(key);
    setNotice(null);
    const { error } = await supabase.rpc('admin_update_setting', {
      p_key: key,
      p_value: !current,
    });
    setSaving(null);
    if (error) {
      setNotice({ type: 'error', text: t('admin.settingsError') });
    } else {
      setNotice({ type: 'success', text: t('admin.settingsUpdated') });
      await load();
    }
  };

  const updateNumSetting = async (key: string, value: number) => {
    setSaving(key);
    setNotice(null);
    const { error } = await supabase.rpc('admin_update_setting', {
      p_key: key,
      p_value: value,
    });
    setSaving(null);
    if (error) {
      setNotice({ type: 'error', text: t('admin.settingsError') });
    } else {
      setNotice({ type: 'success', text: t('admin.settingsUpdated') });
      await load();
    }
  };

  const getLabel = (key: string): string => {
    const map: Record<string, string> = {
      maintenance_mode: t('admin.settingsMaintenance'),
      max_tasks_per_day: t('admin.settingsMaxTasks'),
      announcements_enabled: t('admin.settingsAnnEnabled'),
      registration_enabled: t('admin.settingsRegEnabled'),
    };
    return map[key] ?? key;
  };

  const getDesc = (key: string): string => {
    const map: Record<string, string> = {
      maintenance_mode: t('admin.settingsMaintenanceDesc'),
      max_tasks_per_day: t('admin.settingsMaxTasksDesc'),
      announcements_enabled: t('admin.settingsAnnEnabledDesc'),
      registration_enabled: t('admin.settingsRegEnabledDesc'),
    };
    return map[key] ?? '';
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className={`rounded-xl px-4 py-3 text-sm font-semibold ${notice.type === 'success' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300'}`}>
          {notice.text}
        </div>
      )}

      <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-slate-700 to-slate-900 px-5 py-4 text-white">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
          <Settings className="h-6 w-6" />
        </div>
        <div className="flex-1">
          <h2 className="text-lg font-extrabold">{t('admin.settingsTitle')}</h2>
          <p className="text-sm text-white/80">{t('admin.settingsSub')}</p>
        </div>
        <button
          onClick={load}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 transition"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-slate-200 border-t-blue-500" />
        </div>
      ) : settings.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-10 text-center">
          <Settings className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-400">No settings</p>
        </div>
      ) : (
        <div className="space-y-3">
          {settings.map((s) => {
            const normalizedValue = normalizeSettingValue(s.value);
            const isBool = typeof normalizedValue === 'boolean';
            const isNum = typeof normalizedValue === 'number';
            return (
              <div key={s.key} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 shadow-sm transition hover:shadow-md">
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-slate-900 dark:text-white">{getLabel(s.key)}</h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{getDesc(s.key)}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{t('admin.settingsDesc')}: {s.description ?? '—'}</p>
                </div>
                <div className="flex-shrink-0">
                  {isBool && (
                    <button
                      onClick={() => updateBoolSetting(s.key, normalizedValue as boolean)}
                      disabled={saving === s.key}
                      className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition disabled:opacity-50 ${
                        normalizedValue
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {normalizedValue ? <ToggleRight className="h-5 w-5" /> : <ToggleLeft className="h-5 w-5" />}
                      {normalizedValue ? 'ON' : 'OFF'}
                    </button>
                  )}
                  {isNum && (
                    <div className="flex items-center gap-2">
                      <Hash className="h-4 w-4 text-slate-400" />
                      <input
                        type="number"
                        defaultValue={normalizedValue as number}
                        onBlur={(e) => {
                          const v = parseInt(e.target.value, 10);
                          if (!isNaN(v) && v !== normalizedValue) updateNumSetting(s.key, v);
                        }}
                        className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
