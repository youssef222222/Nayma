import { useState } from 'react';
import type { EventType, AppEvent } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';
import { Trash2 } from 'lucide-react';

const EVENT_TYPES: { key: EventType; labelKey: string; emoji: string; color: string }[] = [
  { key: 'birthday', labelKey: 'ev.birthday', emoji: '🎂', color: '#ec4899' },
  { key: 'trip', labelKey: 'ev.trip', emoji: '✈️', color: '#0ea5e9' },
  { key: 'match', labelKey: 'ev.match', emoji: '⚽', color: '#059669' },
  { key: 'holiday', labelKey: 'ev.holiday', emoji: '🎉', color: '#f59e0b' },
  { key: 'other', labelKey: 'ev.other', emoji: '📌', color: '#6b7280' },
];

interface EventModalProps {
  onClose: () => void;
  onSave: (data: EventFormData) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  editingEvent?: AppEvent | null;
  initialDate?: string | null;
}

export interface EventFormData {
  title: string;
  event_date: string;
  event_type: EventType;
  emoji: string | null;
}

export default function EventModal({ onClose, onSave, onDelete, editingEvent, initialDate }: EventModalProps) {
  const { t } = useI18n();
  const isEdit = !!editingEvent;
  const [title, setTitle] = useState(editingEvent?.title ?? '');
  const [date, setDate] = useState(editingEvent?.event_date ?? initialDate ?? new Date().toISOString().split('T')[0]);
  const [eventType, setEventType] = useState<EventType>(editingEvent?.event_type ?? 'other');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const typeMeta = EVENT_TYPES.find((et) => et.key === eventType) ?? EVENT_TYPES[4];

  const valid = title.trim() && date;

  const handleSave = async () => {
    if (!valid) {
      setError(title.trim() ? t('cal.event.errorDate') : t('cal.event.errorName'));
      return;
    }
    setSaving(true);
    setError('');
    await onSave({
      title: title.trim(),
      event_date: date,
      event_type: eventType,
      emoji: typeMeta.emoji,
    });
    setSaving(false);
  };

  const handleDelete = async () => {
    if (editingEvent && onDelete) {
      await onDelete(editingEvent.id);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 m-0 sm:m-4 shadow-xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isEdit ? t('cal.event.edit') : t('cal.event.new')}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
        </div>

        <label className="block text-sm font-semibold mb-1 text-slate-600 dark:text-slate-400">{t('cal.event.name')}</label>
        <input
          type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('cal.event.namePlaceholder')}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 mb-3"
          autoFocus onKeyDown={(e) => e.key === 'Enter' && valid && !saving && handleSave()}
        />

        <label className="block text-sm font-semibold mb-1 text-slate-600 dark:text-slate-400">{t('cal.event.date')}</label>
        <input
          type="date" value={date} onChange={(e) => setDate(e.target.value)}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-blue-500 mb-3"
        />

        <label className="block text-sm font-semibold mb-1 text-slate-600 dark:text-slate-400">{t('cal.event.type')}</label>
        <div className="grid grid-cols-3 gap-2 mb-3">
          {EVENT_TYPES.map((et) => (
            <button key={et.key} type="button"
              className={`px-2 py-2.5 rounded-lg text-xs font-medium border transition-all flex flex-col items-center gap-0.5 ${eventType === et.key ? 'border-transparent ring-2 text-white' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
              style={eventType === et.key ? { backgroundColor: et.color } : undefined}
              onClick={() => setEventType(et.key)}
            >
              <span className="text-base">{et.emoji}</span>
              <span>{t(et.labelKey)}</span>
            </button>
          ))}
        </div>

        {error && <p className="text-red-500 text-sm mb-3">{error}</p>}

        <div className="flex gap-2">
          {isEdit && onDelete && (
            <button onClick={handleDelete} disabled={saving}
              className="px-4 py-3.5 rounded-xl border border-red-200 dark:border-red-900 text-red-500 font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 transition flex items-center gap-1.5">
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button onClick={handleSave} disabled={!valid || saving}
            className="flex-1 py-3.5 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 text-white font-bold disabled:opacity-50 hover:opacity-90 active:scale-[0.98] transition">
            {saving ? t('common.loading') : isEdit ? t('common.save') : t('cal.event.add')}
          </button>
        </div>
      </div>
    </div>
  );
}
