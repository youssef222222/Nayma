import { useState } from 'react';
import {
  X, Mail, Phone, User, Save, KeyRound, AlertCircle, Check,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';
import type { AdminUser } from '@/components/AdminDashboard';

interface Props {
  user: AdminUser;
  onClose: () => void;
  onSaved: () => void;
}

export default function EditUserModal({ user, onClose, onSaved }: Props) {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState(user.display_name ?? '');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user.email);
  const [userType, setUserType] = useState(user.user_type);
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  // Load current phone from profiles
  useState(() => {
    (async () => {
      const { data } = await supabase.from('profiles').select('phone').eq('id', user.id).maybeSingle();
      if (data?.phone) setPhone(data.phone);
    })();
  });

  const handleSaveProfile = async () => {
    setSaving(true);
    setError('');
    setSaved(false);
    const { error: rpcError } = await supabase.rpc('admin_update_profile_fields', {
      p_target: user.id,
      p_display_name: displayName.trim() || null,
      p_phone: phone.trim() || null,
      p_user_type: userType,
    });
    if (rpcError) {
      setError(rpcError.message);
    } else {
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    }
    setSaving(false);
  };

  const handleSaveEmail = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError(t('admin.editEmailInvalid'));
      return;
    }
    setSaving(true);
    setError('');
    setSaved(false);
    const { error: rpcError } = await supabase.rpc('admin_update_user_email', {
      p_target: user.id,
      p_new_email: email.trim().toLowerCase(),
    });
    if (rpcError) {
      setError(rpcError.message);
    } else {
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      onSaved();
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="max-w-lg w-full rounded-2xl bg-white dark:bg-slate-900 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('admin.editUserTitle')}</h3>
            <p className="text-xs text-slate-400">{user.email}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Profile fields */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-3">{t('admin.editProfileSection')}</h4>
            <div className="space-y-3">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-1.5">
                  <User className="w-3.5 h-3.5" /> {t('admin.editDisplayName')}
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition"
                />
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-1.5">
                  <Phone className="w-3.5 h-3.5" /> {t('admin.editPhone')}
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+212 7 07 86 25 14"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1.5 block">{t('admin.editUserType')}</label>
                <select
                  value={userType}
                  onChange={(e) => setUserType(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition"
                >
                  <option value="student">{t('type.student')}</option>
                  <option value="freelancer">{t('type.freelancer')}</option>
                  <option value="employee">{t('type.employee')}</option>
                  <option value="other">{t('type.other')}</option>
                </select>
              </div>
            </div>
            <button
              onClick={handleSaveProfile}
              disabled={saving}
              className="mt-3 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-bold hover:bg-blue-600 disabled:opacity-50 transition"
            >
              {saving ? t('common.loading') : <><Save className="w-4 h-4" /> {t('admin.editSaveProfile')}</>}
            </button>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800" />

          {/* Email change */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-3">{t('admin.editEmailSection')}</h4>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-1.5">
                <Mail className="w-3.5 h-3.5" /> Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition"
              />
            </div>
            <button
              onClick={handleSaveEmail}
              disabled={saving}
              className="mt-3 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-bold hover:bg-blue-600 disabled:opacity-50 transition"
            >
              {saving ? t('common.loading') : <><Mail className="w-4 h-4" /> {t('admin.editSaveEmail')}</>}
            </button>
          </div>

          {saved && (
            <p className="flex items-center gap-1.5 text-sm text-emerald-500 font-medium">
              <Check className="w-4 h-4" /> {t('admin.editSaved')}
            </p>
          )}
          {error && (
            <p className="flex items-center gap-1.5 text-sm text-red-500">
              <AlertCircle className="w-4 h-4" /> {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
