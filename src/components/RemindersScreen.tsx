import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, type Reminder, type ReminderCategory, type ReminderRepeat, type ReminderPayment, type HabitLog } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Bell, AlarmClock, CalendarClock, Check, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign, HeartPulse, History, Pencil, Plus, Repeat2, Receipt, Trash2, Utensils, X, CalendarPlus, Download, Filter, Image as ImageIcon, Paperclip, Eye, FileText, Dumbbell, Brain, Droplets, BarChart3 } from 'lucide-react';
import { formatMoney, getCurrencySymbol } from '@/lib/currency';
import { celebrate } from '@/lib/celebration';

const CATEGORY_META: Record<ReminderCategory, { labelKey: string; icon: typeof Bell; color: string; bg: string }> = {
  bills: { labelKey: 'reminders.cat.bills', icon: CircleDollarSign, color: 'text-amber-600', bg: 'bg-amber-100 dark:bg-amber-950/30' },
  subscriptions: { labelKey: 'reminders.cat.subscriptions', icon: Repeat2, color: 'text-blue-600', bg: 'bg-blue-100 dark:bg-blue-950/30' },
  health: { labelKey: 'reminders.cat.health', icon: HeartPulse, color: 'text-rose-600', bg: 'bg-rose-100 dark:bg-rose-950/30' },
  nutrition: { labelKey: 'reminders.cat.nutrition', icon: Utensils, color: 'text-emerald-600', bg: 'bg-emerald-100 dark:bg-emerald-950/30' },
  fitness: { labelKey: 'reminders.cat.fitness', icon: Dumbbell, color: 'text-orange-600', bg: 'bg-orange-100 dark:bg-orange-950/30' },
  mindfulness: { labelKey: 'reminders.cat.mindfulness', icon: Brain, color: 'text-violet-600', bg: 'bg-violet-100 dark:bg-violet-950/30' },
  other: { labelKey: 'reminders.cat.other', icon: Bell, color: 'text-slate-600', bg: 'bg-slate-100 dark:bg-slate-800' },
};

const HABIT_CATEGORIES: ReminderCategory[] = ['health', 'nutrition', 'fitness', 'mindfulness', 'other'];

const REPEAT_LABEL_KEYS: Record<ReminderRepeat, string> = {
  none: 'reminders.repeat.once', daily: 'reminders.repeat.daily', weekly: 'reminders.repeat.weekly', monthly: 'reminders.repeat.monthly', yearly: 'reminders.repeat.yearly',
};

const REPEAT_UNIT_KEY: Record<ReminderRepeat, string> = {
  none: '', daily: 'reminders.unitDays', weekly: 'reminders.unitWeeks', monthly: 'reminders.unitMonths', yearly: 'reminders.unitYears',
};

interface ReminderFormData {
  title: string;
  description: string;
  due_date: string;
  due_time: string;
  category: ReminderCategory;
  repeat_type: ReminderRepeat;
  amount: string;
  is_habit: boolean;
  daily_target: string;
}

const emptyForm = (): ReminderFormData => ({
  title: '', description: '', due_date: new Date().toISOString().split('T')[0], due_time: '09:00', category: 'other', repeat_type: 'none', amount: '', is_habit: false, daily_target: '1',
});

function formatDate(value: string, locale: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function daysFromToday(value: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const date = new Date(`${value}T00:00:00`);
  return Math.round((date.getTime() - today.getTime()) / 86400000);
}

function advanceDueDate(value: string, repeat: ReminderRepeat, count: number): string {
  const date = new Date(`${value}T00:00:00`);
  if (repeat === 'weekly') date.setDate(date.getDate() + 7 * count);
  if (repeat === 'monthly') date.setMonth(date.getMonth() + count);
  if (repeat === 'yearly') date.setFullYear(date.getFullYear() + count);
  return date.toISOString().split('T')[0];
}

function samePeriod(a: string, b: string): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

export default function RemindersScreen() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [payments, setPayments] = useState<ReminderPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [form, setForm] = useState<ReminderFormData>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [completeReminder, setCompleteReminder] = useState<Reminder | null>(null);
  const [completeCount, setCompleteCount] = useState(1);
  const [showHistory, setShowHistory] = useState(false);
  const [filterCategory, setFilterCategory] = useState<ReminderCategory | 'all'>('all');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [editingPayment, setEditingPayment] = useState<ReminderPayment | null>(null);
  const [paymentForm, setPaymentForm] = useState({ paid_date: '', amount: '', periods: '1', note: '' });
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [viewingReceipt, setViewingReceipt] = useState<string | null>(null);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);
  const [habitDate, setHabitDate] = useState(new Date().toISOString().split('T')[0]);

  const fetchReminders = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error: fetchError } = await supabase.from('reminders').select('*').order('is_completed', { ascending: true }).order('due_date', { ascending: true });
    if (fetchError) setError(t('reminders.errFetch'));
    else setReminders(data ?? []);
    setLoading(false);
  }, [user]);

  const fetchPayments = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('reminder_payments').select('*').order('paid_date', { ascending: false });
    if (data) setPayments(data);
  }, [user]);

  const fetchHabitLogs = useCallback(async () => {
    if (!user) return;
    const start = new Date(habitDate);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    const { data } = await supabase.from('reminder_habit_logs').select('*').gte('log_date', start.toISOString().split('T')[0]).order('log_date', { ascending: true });
    if (data) setHabitLogs(data);
  }, [user, habitDate]);

  useEffect(() => { fetchReminders(); fetchPayments(); fetchHabitLogs(); }, [fetchReminders, fetchPayments, fetchHabitLogs]);

  const openNew = () => { setEditing(null); setForm(emptyForm()); setError(null); setFormOpen(true); };
  const openEdit = (reminder: Reminder) => {
    setEditing(reminder);
    setForm({ title: reminder.title, description: reminder.description ?? '', due_date: reminder.due_date, due_time: reminder.due_time?.slice(0, 5) ?? '', category: reminder.category, repeat_type: reminder.repeat_type, amount: reminder.amount != null ? String(reminder.amount) : '', is_habit: reminder.is_habit, daily_target: String(reminder.daily_target ?? 1) });
    setError(null);
    setFormOpen(true);
  };

  const saveReminder = async () => {
    if (!user || !form.title.trim() || !form.due_date) { setError(t('reminders.errFields')); return; }
    setSaving(true); setError(null);
    const isHabit = form.is_habit;
    const dailyTarget = Math.max(1, parseInt(form.daily_target) || 1);
    const amountNum = isHabit ? null : (form.amount.trim() ? parseFloat(form.amount) : null);
    const repeatType = isHabit ? 'daily' as ReminderRepeat : form.repeat_type;
    const payload = { title: form.title.trim(), description: form.description.trim() || null, due_date: form.due_date, due_time: form.due_time || null, category: form.category, repeat_type: repeatType, amount: amountNum, is_habit: isHabit, daily_target: dailyTarget, updated_at: new Date().toISOString() };
    const result = editing
      ? await supabase.from('reminders').update(payload).eq('id', editing.id)
      : await supabase.from('reminders').insert({ ...payload, user_id: user.id });
    if (result.error) setError(t('reminders.errSave'));
    else { setFormOpen(false); await fetchReminders(); }
    setSaving(false);
  };

  const toggleComplete = (reminder: Reminder) => {
    if (reminder.is_habit) { logHabit(reminder); return; }
    if (reminder.is_completed) {
      setReminders((current) => current.map((item) => item.id === reminder.id ? { ...item, is_completed: false } : item));
      supabase.from('reminders').update({ is_completed: false, updated_at: new Date().toISOString() }).eq('id', reminder.id).then(({ error }) => { if (error) fetchReminders(); });
      return;
    }
    if (reminder.repeat_type === 'none') {
      setReminders((current) => current.map((item) => item.id === reminder.id ? { ...item, is_completed: true } : item));
      supabase.from('reminders').update({ is_completed: true, updated_at: new Date().toISOString() }).eq('id', reminder.id).then(({ error }) => { if (error) fetchReminders(); });
      return;
    }
    setCompleteReminder(reminder);
    setCompleteCount(1);
  };

  const confirmCompleteRepeating = async () => {
    if (!completeReminder || !user) return;
    const count = Math.max(1, completeCount);
    const nextDate = advanceDueDate(completeReminder.due_date, completeReminder.repeat_type, count);
    const todayStr = new Date().toISOString().split('T')[0];

    setReminders((current) => current.map((item) => item.id === completeReminder.id ? { ...item, due_date: nextDate, is_completed: false } : item));

    const { error: updateError } = await supabase.from('reminders').update({ due_date: nextDate, is_completed: false, updated_at: new Date().toISOString() }).eq('id', completeReminder.id);
    if (updateError) { fetchReminders(); setCompleteReminder(null); return; }

    await supabase.from('reminder_payments').insert({
      user_id: user.id,
      reminder_id: completeReminder.id,
      reminder_title: completeReminder.title,
      reminder_category: completeReminder.category,
      amount: completeReminder.amount,
      paid_date: todayStr,
      periods: count,
    });

    setCompleteReminder(null);
    fetchPayments();
  };

  const deleteReminder = async (id: string) => {
    const { error: deleteError } = await supabase.from('reminders').delete().eq('id', id);
    if (deleteError) setError(t('reminders.errDelete'));
    else { setReminders((current) => current.filter((item) => item.id !== id)); fetchPayments(); fetchHabitLogs(); }
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const habitReminders = useMemo(() => reminders.filter((r) => r.is_habit), [reminders]);
  const dayHabitLogs = useMemo(() => habitLogs.filter((l) => l.log_date === habitDate), [habitLogs, habitDate]);

  const logHabit = async (reminder: Reminder) => {
    if (!user) return;
    const dayLogs = dayHabitLogs.filter((l) => l.reminder_id === reminder.id);
    if (dayLogs.length >= reminder.daily_target) return;
    const { data, error: logErr } = await supabase.from('reminder_habit_logs').insert({
      user_id: user.id,
      reminder_id: reminder.id,
      log_date: habitDate,
    }).select().single();
    if (logErr) { setError(t('reminders.errHabitLog')); return; }
    setHabitLogs((current) => [...current, data]);
    if (dayLogs.length + 1 >= reminder.daily_target) celebrate();
  };

  const removeLastHabitLog = async (reminder: Reminder) => {
    if (!user) return;
    const dayLogs = dayHabitLogs.filter((l) => l.reminder_id === reminder.id);
    if (dayLogs.length === 0) return;
    const lastLog = dayLogs[dayLogs.length - 1];
    const { error: delErr } = await supabase.from('reminder_habit_logs').delete().eq('id', lastLog.id);
    if (delErr) { setError(t('reminders.errHabitDelete')); return; }
    setHabitLogs((current) => current.filter((l) => l.id !== lastLog.id));
  };

  const deletePayment = async (id: string) => {
    const payment = payments.find((p) => p.id === id);
    if (payment?.receipt_url) {
      const path = payment.receipt_url.split('receipts/').pop();
      if (path) await supabase.storage.from('receipts').remove([path]);
    }
    const { error: delErr } = await supabase.from('reminder_payments').delete().eq('id', id);
    if (delErr) setError(t('reminders.errPaymentDelete'));
    else { setPayments((current) => current.filter((p) => p.id !== id)); }
  };

  const resolvePaymentTitle = (p: ReminderPayment): string => {
    const reminder = p.reminder_id ? reminderById[p.reminder_id] : undefined;
    return reminder?.title ?? p.reminder_title ?? t('reminders.deletedReminder');
  };

  const resolvePaymentCategory = (p: ReminderPayment): ReminderCategory | null => {
    const reminder = p.reminder_id ? reminderById[p.reminder_id] : undefined;
    return reminder?.category ?? p.reminder_category ?? null;
  };

  const openEditPayment = (payment: ReminderPayment) => {
    setEditingPayment(payment);
    setPaymentForm({
      paid_date: payment.paid_date,
      amount: payment.amount != null ? String(payment.amount) : '',
      periods: String(payment.periods),
      note: payment.note ?? '',
    });
  };

  const uploadReceipt = async (file: File, paymentId: string) => {
    if (!user) return;
    setUploadingReceipt(true);
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'jpg';
    const path = `${user.id}/${paymentId}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('receipts').upload(path, file, { upsert: true });
    if (upErr) { setError(t('reminders.errImage')); setUploadingReceipt(false); return; }
    const { data: urlData } = supabase.storage.from('receipts').getPublicUrl(path);
    const url = `${urlData.publicUrl}`;
    const { error: updErr } = await supabase.from('reminder_payments').update({ receipt_url: url }).eq('id', paymentId);
    if (updErr) { setError(t('reminders.errImage')); setUploadingReceipt(false); return; }
    setPayments((current) => current.map((p) => p.id === paymentId ? { ...p, receipt_url: url } : p));
    if (editingPayment?.id === paymentId) setEditingPayment((prev) => prev ? { ...prev, receipt_url: url } : prev);
    setUploadingReceipt(false);
  };

  const removeReceipt = async (paymentId: string) => {
    const payment = payments.find((p) => p.id === paymentId);
    if (!payment?.receipt_url) return;
    const path = payment.receipt_url.split('receipts/').pop();
    if (path) await supabase.storage.from('receipts').remove([path]);
    await supabase.from('reminder_payments').update({ receipt_url: null }).eq('id', paymentId);
    setPayments((current) => current.map((p) => p.id === paymentId ? { ...p, receipt_url: null } : p));
    if (editingPayment?.id === paymentId) setEditingPayment((prev) => prev ? { ...prev, receipt_url: null } : prev);
  };

  const savePaymentEdit = async () => {
    if (!editingPayment) return;
    setPaymentSaving(true);
    const amountNum = paymentForm.amount.trim() ? parseFloat(paymentForm.amount) : null;
    const { error: updErr } = await supabase.from('reminder_payments').update({
      paid_date: paymentForm.paid_date,
      amount: amountNum,
      periods: Math.max(1, parseInt(paymentForm.periods) || 1),
      note: paymentForm.note.trim() || null,
    }).eq('id', editingPayment.id);
    if (updErr) { setError(t('reminders.errPaymentSave')); setPaymentSaving(false); return; }
    setPayments((current) => current.map((p) => p.id === editingPayment.id ? {
      ...p, paid_date: paymentForm.paid_date, amount: amountNum, periods: Math.max(1, parseInt(paymentForm.periods) || 1), note: paymentForm.note.trim() || null,
    } : p));
    setEditingPayment(null);
    setPaymentSaving(false);
  };

  const activeCount = reminders.filter((item) => !item.is_completed).length;
  const upcoming = useMemo(() => reminders.filter((item) => !item.is_completed).slice(0, 3), [reminders]);
  const reminderById = useMemo(() => Object.fromEntries(reminders.map((r) => [r.id, r])), [reminders]);

  const isPaidThisPeriod = (reminder: Reminder): boolean => {
    if (reminder.repeat_type === 'none') return reminder.is_completed;
    return payments.some((p) => p.reminder_id === reminder.id && samePeriod(p.paid_date, todayStr));
  };

  const totalPaidThisMonth = useMemo(() => {
    const monthKey = todayStr.slice(0, 7);
    return payments.filter((p) => p.paid_date.slice(0, 7) === monthKey).reduce((sum, p) => sum + (p.amount ?? 0), 0);
  }, [payments, todayStr]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const cat = resolvePaymentCategory(p);
      if (filterCategory !== 'all' && cat !== filterCategory) return false;
      if (filterFrom && p.paid_date < filterFrom) return false;
      if (filterTo && p.paid_date > filterTo) return false;
      return true;
    });
  }, [payments, reminderById, filterCategory, filterFrom, filterTo]);

  const monthlyChart = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of filteredPayments) {
      const monthKey = p.paid_date.slice(0, 7);
      map.set(monthKey, (map.get(monthKey) ?? 0) + (p.amount ?? 0));
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b)).slice(-6);
  }, [filteredPayments]);

  const filteredTotal = useMemo(() => filteredPayments.reduce((sum, p) => sum + (p.amount ?? 0), 0), [filteredPayments]);

  const weeklyHabitData = useMemo(() => {
    if (habitReminders.length === 0) return null;
    const baseDate = new Date(habitDate + 'T00:00:00');
    const days: { date: string; label: string; isToday: boolean }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() - i);
      d.setHours(0, 0, 0, 0);
      const ds = d.toISOString().split('T')[0];
      days.push({ date: ds, label: d.toLocaleDateString(locale, { weekday: 'short' }), isToday: ds === habitDate });
    }
    return {
      days,
      habits: habitReminders.map((h) => ({
        reminder: h,
        meta: CATEGORY_META[h.category],
        perDay: days.map((day) => {
          const count = habitLogs.filter((l) => l.reminder_id === h.id && l.log_date === day.date).length;
          return { ...day, count, pct: Math.min(100, (count / h.daily_target) * 100), done: count >= h.daily_target };
        }),
      })),
    };
  }, [habitReminders, habitLogs, locale]);

  const exportCsv = () => {
    const symbol = getCurrencySymbol();
    const headers = ['Date', 'Titre', 'Categorie', 'Montant', 'Periodes', 'Devise'];
    const rows = filteredPayments.map((p) => {
      const cat = resolvePaymentCategory(p) ?? 'other';
      const title = resolvePaymentTitle(p).replace(/"/g, '""');
      return [p.paid_date, `"${title}"`, cat, String(p.amount ?? ''), String(p.periods), symbol].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payments-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = async () => {
    setExportingPdf(true);
    setError(null);
    const symbol = getCurrencySymbol();
    const monthKey = todayStr.slice(0, 7);
    const monthPayments = payments.filter((p) => p.paid_date.slice(0, 7) === monthKey);
    const withReceipts = monthPayments.filter((p) => p.receipt_url);
    const receiptUrls: Record<string, string> = {};
    for (const p of withReceipts) {
      const path = p.receipt_url!.split('receipts/').pop();
      if (path) {
        const { data } = await supabase.storage.from('receipts').createSignedUrl(path, 3600);
        if (data?.signedUrl) receiptUrls[p.id] = data.signedUrl;
      }
    }

    const monthTotal = monthPayments.reduce((sum, p) => sum + (p.amount ?? 0), 0);
    const monthName = new Date(`${monthKey}-01T00:00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    const reportDate = new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    const rows = monthPayments.map((p, i) => {
      const title = resolvePaymentTitle(p);
      const cat = resolvePaymentCategory(p) ?? 'other';
      const catLabel = CATEGORY_META[cat] ? t(CATEGORY_META[cat].labelKey) : cat;
      const date = new Date(`${p.paid_date}T00:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
      const amount = p.amount != null ? formatMoney(p.amount) : '—';
      const receiptImg = receiptUrls[p.id]
        ? `<img src="${receiptUrls[p.id]}" style="max-width:160px;max-height:160px;border-radius:8px;border:1px solid #e2e8f0;" />`
        : '<span style="color:#cbd5e1;">—</span>';
      const note = p.note ? p.note.replace(/</g, '&lt;') : '';
      return `<tr>
        <td style="text-align:center;color:#94a3b8;">${i + 1}</td>
        <td><strong>${title.replace(/</g, '&lt;')}</strong>${p.reminder_id && !reminderById[p.reminder_id] ? ' <span style="color:#f59e0b;font-size:11px;">(' + t('reminders.deletedReminder').replace(/</g, '&lt;') + ')</span>' : ''}${note ? `<br/><span style="color:#94a3b8;font-size:11px;">${note}</span>` : ''}</td>
        <td>${date}</td>
        <td style="text-align:center;">${catLabel}</td>
        <td style="text-align:center;">${p.periods > 1 ? p.periods : '—'}</td>
        <td style="text-align:right;font-weight:700;color:#059669;">${amount}</td>
        <td style="text-align:center;">${receiptImg}</td>
      </tr>`;
    }).join('');

    const html = `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8" /><title>${t('reminders.historyTitle')} — ${monthName}</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; background: #f8fafc; padding: 24px; }
      .header { display: flex; align-items: center; gap: 12px; margin-bottom: 20px; border-bottom: 2px solid #fcd34d; padding-bottom: 16px; }
      .header-icon { width: 40px; height: 40px; border-radius: 12px; background: linear-gradient(135deg, #fbbf24, #f97316); display: flex; align-items: center; justify-content: center; color: white; font-size: 20px; flex-shrink: 0; }
      .header h1 { font-size: 20px; color: #1e293b; }
      .header .sub { font-size: 12px; color: #64748b; margin-top: 2px; }
      .summary { display: flex; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
      .card { flex: 1; min-width: 120px; background: white; border-radius: 12px; padding: 14px 16px; border: 1px solid #e2e8f0; }
      .card .label { font-size: 10px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px; }
      .card .value { font-size: 18px; font-weight: 800; }
      .card.total .value { color: #059669; }
      .card.count .value { color: #2563eb; }
      .card.receipts .value { color: #f97316; }
      table { width: 100%; border-collapse: collapse; background: white; border-radius: 12px; overflow: hidden; font-size: 12px; }
      thead { background: #f1f5f9; }
      th { padding: 10px 8px; text-align: left; font-size: 10px; color: #64748b; text-transform: uppercase; letter-spacing: 0.3px; border-bottom: 1px solid #e2e8f0; }
      th:first-child, td:first-child { width: 28px; }
      th:nth-child(3), td:nth-child(3) { white-space: nowrap; }
      th:nth-child(5), td:nth-child(5), th:nth-child(6), td:nth-child(6) { text-align: center; }
      td { padding: 10px 8px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
      tr:last-child td { border-bottom: none; }
      .footer { margin-top: 20px; text-align: center; font-size: 11px; color: #94a3b8; }
      @media print { body { background: white; padding: 0; } .card { border: 1px solid #cbd5e1; } }
    </style></head><body>
      <div class="header">
        <div class="header-icon">🔔</div>
        <div>
          <h1>${t('reminders.historyTitle')} — ${monthName}</h1>
          <div class="sub">${reportDate}</div>
        </div>
      </div>
      <div class="summary">
        <div class="card total"><div class="label">${t('reminders.totalAmount')}</div><div class="value">${formatMoney(monthTotal)}</div></div>
        <div class="card count"><div class="label">${t('reminders.payments')}</div><div class="value">${monthPayments.length}</div></div>
        <div class="card receipts"><div class="label">${t('reminders.receipt')}</div><div class="value">${withReceipts.length}</div></div>
      </div>
      <table>
        <thead><tr>
          <th>#</th><th>${t('reminders.name')}</th><th>${t('reminders.date')}</th><th>${t('reminders.category')}</th><th>${t('reminders.repeat')}</th><th>${t('reminders.amount')}</th><th>${t('reminders.receipt')}</th>
        </tr></thead>
        <tbody>${rows || `<tr><td colspan="7" style="text-align:center;padding:24px;color:#94a3b8;">${t('reminders.noChartData')}</td></tr>`}</tbody>
      </table>
      <div class="footer">${symbol} · ${monthName}</div>
    </body></html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const w = window.open(url, '_blank');
    if (!w) { setError(t('reminders.popupError')); setExportingPdf(false); return; }
    setTimeout(() => { w.focus(); w.print(); setExportingPdf(false); }, 600);
  };

  const downloadPaymentPdf = async (payment: ReminderPayment) => {
    const title = resolvePaymentTitle(payment);
    const cat = resolvePaymentCategory(payment) ?? 'other';
    const catLabel = CATEGORY_META[cat] ? t(CATEGORY_META[cat].labelKey) : cat;
    const date = new Date(`${payment.paid_date}T00:00:00`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const amount = payment.amount != null ? formatMoney(payment.amount) : '—';
    const note = payment.note ? payment.note.replace(/</g, '&lt;') : '';

    let receiptHtml = '';
    if (payment.receipt_url) {
      const path = payment.receipt_url.split('receipts/').pop();
      if (path) {
        const { data } = await supabase.storage.from('receipts').createSignedUrl(path, 3600);
        if (data?.signedUrl) {
          receiptHtml = `<div style="margin-top:20px;text-align:center;"><img src="${data.signedUrl}" style="max-width:400px;max-height:500px;border-radius:12px;border:1px solid #e2e8f0;" /></div>`;
        }
      }
    }

    const html = `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8" /><title>${title.replace(/</g, '&lt;')} — ${payment.paid_date}</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; background: #f8fafc; padding: 24px; }
      .doc { max-width: 500px; margin: 0 auto; background: white; border-radius: 16px; border: 1px solid #e2e8f0; padding: 32px; }
      .icon { width: 48px; height: 48px; border-radius: 14px; background: linear-gradient(135deg, #34d399, #059669); display: flex; align-items: center; justify-content: center; color: white; font-size: 24px; margin-bottom: 16px; }
      h1 { font-size: 18px; color: #1e293b; margin-bottom: 4px; }
      .sub { font-size: 12px; color: #64748b; margin-bottom: 20px; }
      .row { display: flex; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid #f1f5f9; }
      .row .label { font-size: 12px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; }
      .row .val { font-size: 14px; font-weight: 700; color: #1e293b; text-align: right; }
      .amount-box { margin: 20px 0; padding: 16px 20px; background: #ecfdf5; border-radius: 12px; text-align: center; }
      .amount-box .label { font-size: 11px; color: #059669; text-transform: uppercase; }
      .amount-box .val { font-size: 28px; font-weight: 800; color: #059669; }
      .note { margin-top: 16px; font-size: 13px; color: #64748b; font-style: italic; }
      .footer { margin-top: 24px; text-align: center; font-size: 10px; color: #cbd5e1; }
      @media print { body { background: white; padding: 0; } .doc { border: none; max-width: none; } }
    </style></head><body>
      <div class="doc">
        <div class="icon">✓</div>
        <h1>${title.replace(/</g, '&lt;')}</h1>
        <div class="sub">${t('reminders.paidTitle')}</div>
        <div class="row"><span class="label">${t('reminders.date')}</span><span class="val">${date}</span></div>
        <div class="row"><span class="label">${t('reminders.category')}</span><span class="val">${catLabel}</span></div>
        ${payment.periods > 1 ? `<div class="row"><span class="label">${t('reminders.repeat')}</span><span class="val">${payment.periods}</span></div>` : ''}
        <div class="amount-box"><div class="label">${t('reminders.amount')}</div><div class="val">${amount}</div></div>
        ${note ? `<div class="note">${note}</div>` : ''}
        ${receiptHtml}
        <div class="footer">${getCurrencySymbol()} · ${payment.paid_date}</div>
      </div>
    </body></html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const w = window.open(url, '_blank');
    if (!w) { setError(t('reminders.popupError')); return; }
    setTimeout(() => { w.focus(); w.print(); }, 500);
  };

  return (
    <div className="min-h-screen p-4 md:p-8 pb-12">
      <div className="max-w-4xl mx-auto">
        <header className="mb-7 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-blue-500/25"><AlarmClock className="w-5 h-5 text-white" /></span>
              {t('reminders.title')}
            </h1>
            <p className="text-sm text-slate-500 mt-1.5 ml-12">{t('reminders.sub')}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button onClick={() => setShowHistory(true)} className="flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2.5 text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition" title={t('reminders.history')}>
              <History className="w-4 h-4" />
              <span className="hidden sm:inline">{t('reminders.history')}</span>
            </button>
            <button onClick={openNew} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-500/25 hover:scale-[1.02] active:scale-[.98] transition">
              <Plus className="w-4 h-4" /> <span className="hidden sm:inline">{t('reminders.add')}</span>
            </button>
          </div>
        </header>

        {upcoming.length > 0 && (
          <div className="mb-6 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/20">
            <div className="flex items-center gap-2 mb-3"><CalendarClock className="w-4 h-4 text-blue-500" /><p className="text-sm font-bold text-blue-700 dark:text-blue-300">{t('reminders.next')}</p></div>
            <div className="grid gap-2 sm:grid-cols-3">
              {upcoming.map((item) => <div key={item.id} className="rounded-xl bg-white/80 dark:bg-slate-900/60 px-3 py-2"><p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200">{item.title}</p><p className="text-[11px] text-blue-600 dark:text-blue-400">{formatDate(item.due_date, locale)}</p></div>)}
            </div>
          </div>
        )}

        {totalPaidThisMonth > 0 && (
          <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-950/40"><Receipt className="h-5 w-5 text-emerald-600" /></div>
            <div className="flex-1">
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{t('reminders.paidThisMonth')}</p>
              <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">{formatMoney(totalPaidThisMonth)}</p>
            </div>
          </div>
        )}

        {weeklyHabitData && (
          <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2"><BarChart3 className="w-4 h-4 text-blue-500" /><p className="text-sm font-bold text-slate-700 dark:text-slate-200">{t('reminders.weekHabits')}</p></div>
            <div className="flex items-center gap-2">
              <button onClick={() => { const d = new Date(habitDate + 'T00:00:00'); d.setDate(d.getDate() - 1); setHabitDate(d.toISOString().split('T')[0]); }} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition" aria-label="Previous day"><ChevronLeft className="w-4 h-4" /></button>
              <input type="date" value={habitDate} onChange={(e) => setHabitDate(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300" />
              <button onClick={() => { const d = new Date(habitDate + 'T00:00:00'); d.setDate(d.getDate() + 1); setHabitDate(d.toISOString().split('T')[0]); }} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition" aria-label="Next day"><ChevronRight className="w-4 h-4" /></button>
              {habitDate !== todayStr && <button onClick={() => setHabitDate(todayStr)} className="text-xs font-semibold text-blue-500 hover:underline ml-1">{t('common.today')}</button>}
            </div>
          </div>
            <div className="space-y-4">
              {weeklyHabitData.habits.map(({ reminder, meta, perDay }) => {
                const Icon = meta.icon;
                return (
                  <div key={reminder.id}>
                    <div className="mb-1.5 flex items-center gap-2">
                      <div className={`flex h-6 w-6 items-center justify-center rounded-lg ${meta.bg}`}><Icon className={`h-3.5 w-3.5 ${meta.color}`} /></div>
                      <span className="truncate text-xs font-bold text-slate-700 dark:text-slate-200">{reminder.title}</span>
                      <span className="ml-auto text-[10px] font-bold text-slate-400">{reminder.daily_target}{t('reminders.perDay')}</span>
                    </div>
                    <div className="flex items-end gap-1.5">
                      {perDay.map((day) => (
                        <div key={day.date} className="flex-1 flex flex-col items-center gap-1">
                          <div className="flex h-20 w-full items-end justify-center rounded-lg bg-slate-50 dark:bg-slate-800/50 overflow-hidden">
                            <div className={`w-full rounded-t-md transition-all ${day.done ? 'bg-emerald-500' : day.count > 0 ? 'bg-blue-500' : 'bg-slate-200 dark:bg-slate-700'}`} style={{ height: `${Math.max(day.count > 0 ? 8 : 2, day.pct)}%` }} />
                          </div>
                          <span className={`text-[9px] ${day.isToday ? 'font-bold text-blue-500' : 'text-slate-400'}`}>{day.label}</span>
                          <span className={`text-[9px] font-bold ${day.done ? 'text-emerald-500' : 'text-slate-400'}`}>{day.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="mb-4 flex items-center justify-between"><p className="text-sm font-semibold text-slate-500">{activeCount} {t('reminders.active')}</p><p className="text-xs text-slate-400">{t('reminders.private')}</p></div>
        {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-600 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-400">{error}</div>}

        {loading ? <div className="py-16 text-center text-sm text-slate-400">{t('common.loading')}</div> : reminders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900"><div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-950/30"><Bell className="h-7 w-7 text-amber-500" /></div><h2 className="font-bold text-slate-800 dark:text-white">{t('reminders.empty')}</h2><p className="mt-1 text-sm text-slate-500">{t('reminders.emptySub')}</p><button onClick={openNew} className="mt-5 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-600 transition">{t('reminders.first')}</button></div>
        ) : <div className="space-y-3">{reminders.map((reminder) => {
          const meta = CATEGORY_META[reminder.category]; const Icon = meta.icon; const days = daysFromToday(reminder.due_date); const overdue = days < 0 && !reminder.is_completed && !reminder.is_habit; const paidThisPeriod = isPaidThisPeriod(reminder); const amtStr = reminder.is_habit ? null : formatMoney(reminder.amount);
          const habitCount = dayHabitLogs.filter((l) => l.reminder_id === reminder.id).length;
          const habitDone = reminder.is_habit && habitCount >= reminder.daily_target;
          const habitPct = reminder.is_habit ? Math.min(100, (habitCount / reminder.daily_target) * 100) : 0;
          return <article key={reminder.id} className={`group rounded-2xl border bg-white p-4 shadow-sm transition hover:shadow-md dark:bg-slate-900 ${reminder.is_completed || habitDone ? 'border-slate-200 opacity-60 dark:border-slate-800' : overdue ? 'border-rose-200 dark:border-rose-900/50' : 'border-slate-200 dark:border-slate-800'}`}>
            <div className="flex items-center gap-3">
              {reminder.is_habit ? (
                <button onClick={() => habitDone ? removeLastHabitLog(reminder) : logHabit(reminder)} className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border-2 transition ${habitDone ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 hover:border-blue-500 dark:border-slate-600'}`} aria-label={t('reminders.complete')}>{habitDone && <Check className="h-4 w-4" />}</button>
              ) : (
                <button onClick={() => toggleComplete(reminder)} className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border-2 transition ${reminder.is_completed ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 hover:border-blue-500 dark:border-slate-600'}`} aria-label={t('reminders.complete')}>{reminder.is_completed && <Check className="h-4 w-4" />}</button>
              )}
              <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${meta.bg}`}><Icon className={`h-5 w-5 ${meta.color}`} /></div>
              <div className="min-w-0 flex-1">
                <h2 className={`truncate font-bold text-slate-900 dark:text-white ${(reminder.is_completed || habitDone) ? 'line-through' : ''}`}>{reminder.title}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <span className={overdue ? 'font-bold text-rose-500' : ''}>{reminder.is_habit ? t('reminders.everyDay') : formatDate(reminder.due_date, locale)}{reminder.due_time ? ` · ${reminder.due_time.slice(0, 5)}` : ''}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">{t(meta.labelKey)}</span>
                  {reminder.is_habit && <span className="flex items-center gap-1 text-blue-500 font-bold">{habitCount}/{reminder.daily_target}</span>}
                  {reminder.repeat_type !== 'none' && !reminder.is_habit && <span className="flex items-center gap-1"><Repeat2 className="h-3 w-3" />{t(REPEAT_LABEL_KEYS[reminder.repeat_type])}</span>}
                  {amtStr && <span className="flex items-center gap-0.5 font-bold text-slate-500 dark:text-slate-300"><CircleDollarSign className="h-3 w-3" />{amtStr}</span>}
                </div>
              </div>
              <div className="flex items-center gap-1 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition"><button onClick={() => openEdit(reminder)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-blue-500 dark:hover:bg-slate-800" aria-label={t('common.edit')}><Pencil className="h-4 w-4" /></button><button onClick={() => deleteReminder(reminder.id)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/30" aria-label={t('common.delete')}><Trash2 className="h-4 w-4" /></button></div>
            </div>
            {reminder.is_habit && (
              <div className="mt-3 ml-[4.75rem]">
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${habitDone ? 'bg-emerald-500' : 'bg-blue-500'}`} style={{ width: `${habitPct}%` }} />
                </div>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">{habitDone ? t('reminders.habitDone') : t('reminders.habitRemaining', { count: reminder.daily_target - habitCount })}</span>
                  {habitCount > 0 && <button onClick={() => removeLastHabitLog(reminder)} className="text-[11px] font-bold text-rose-400 hover:underline">{t('reminders.undo')}</button>}
                </div>
              </div>
            )}
            {reminder.description && !reminder.is_habit && <p className="mt-3 ml-[4.75rem] text-sm leading-6 text-slate-500 dark:text-slate-400">{reminder.description}</p>}
            {paidThisPeriod && !reminder.is_completed && !reminder.is_habit && (
              <div className="mt-2 ml-[4.75rem] flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                <Check className="h-3.5 w-3.5" /> {t('reminders.paidThisPeriod')}
              </div>
            )}
          </article>;
        })}</div>}
      </div>

      {formOpen && <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => setFormOpen(false)}><div className="w-full max-w-lg rounded-t-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 sm:rounded-3xl" onClick={(event) => event.stopPropagation()}><div className="mb-5 flex items-center justify-between"><div><h2 className="text-lg font-bold text-slate-900 dark:text-white">{editing ? t('reminders.edit') : t('reminders.new')}</h2><p className="mt-1 text-xs text-slate-400">{t('reminders.formSub')}</p></div><button onClick={() => setFormOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button></div><div className="space-y-4"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.name')}</span><input autoFocus value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t('reminders.namePlaceholder')} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.description')}</span><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={t('reminders.descriptionPlaceholder')} rows={2} className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label><div className="grid grid-cols-2 gap-3"><label><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.date')}</span><input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label><label><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.time')}</span><input type="time" value={form.due_time} onChange={(e) => setForm({ ...form, due_time: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label></div><div className="grid grid-cols-2 gap-3"><label><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.category')}</span><div className="relative"><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ReminderCategory })} className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">{Object.entries(CATEGORY_META).map(([key, value]) => <option key={key} value={key}>{t(value.labelKey)}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-slate-400" /></div></label>{form.is_habit ? <label><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.timesPerDay')}</span><input type="number" min={1} value={form.daily_target} onChange={(e) => setForm({ ...form, daily_target: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label> : <label><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.repeat')}</span><div className="relative"><select value={form.repeat_type} onChange={(e) => setForm({ ...form, repeat_type: e.target.value as ReminderRepeat })} className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">{Object.entries(REPEAT_LABEL_KEYS).map(([key, value]) => <option key={key} value={key}>{t(value)}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-slate-400" /></div></label>}</div><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={form.is_habit} onChange={(e) => setForm({ ...form, is_habit: e.target.checked })} className="h-4 w-4 rounded border-slate-300 text-blue-500 focus:ring-blue-500/20" /><span className="text-xs font-bold text-slate-500">{t('reminders.habitToggle')}{form.is_habit && <span className="ml-1 font-normal text-slate-400">{t('reminders.habitToggleHint')}</span>}</span></label>{!form.is_habit && <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.amount')}</span><div className="relative"><CircleDollarSign className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" /><input type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></div></label>}</div>{error && <p className="mt-4 text-sm font-medium text-rose-500">{error}</p>}<div className="mt-6 flex gap-2"><button onClick={() => setFormOpen(false)} className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">{t('common.cancel')}</button><button onClick={saveReminder} disabled={saving} className="flex-1 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 py-3 text-sm font-bold text-white disabled:opacity-50">{saving ? t('common.loading') : t('common.save')}</button></div></div></div>}

      {completeReminder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-sm" onClick={() => setCompleteReminder(null)}>
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
            <div className="mb-5 flex items-start gap-3">
              <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-950/30"><CalendarPlus className="h-5 w-5 text-emerald-600" /></div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('reminders.paidTitle')}</h2>
                <p className="mt-1 truncate text-sm text-slate-500">{completeReminder.title}</p>
              </div>
            </div>

            <div className="mb-4 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800">
              <p className="text-xs font-semibold text-slate-400">{t('reminders.currentDue')}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-700 dark:text-slate-200">{formatDate(completeReminder.due_date, locale)}</p>
            </div>

            <label className="mb-4 block">
              <span className="mb-2 block text-xs font-bold text-slate-500">{t('reminders.howMany', { unit: t(REPEAT_UNIT_KEY[completeReminder.repeat_type]) })}</span>
              <div className="flex items-center gap-2">
                <button onClick={() => setCompleteCount((c) => Math.max(1, c - 1))} className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border border-slate-200 text-lg font-bold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">−</button>
                <input type="number" min={1} value={completeCount} onChange={(e) => setCompleteCount(Math.max(1, Number(e.target.value) || 1))} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-center text-lg font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                <button onClick={() => setCompleteCount((c) => c + 1)} className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border border-slate-200 text-lg font-bold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">+</button>
              </div>
            </label>

            <div className="mb-5 rounded-xl bg-blue-50 px-4 py-3 dark:bg-blue-950/30">
              <p className="text-xs font-semibold text-blue-400">{t('reminders.nextDue')}</p>
              <p className="mt-0.5 text-sm font-bold text-blue-600 dark:text-blue-300">{formatDate(advanceDueDate(completeReminder.due_date, completeReminder.repeat_type, Math.max(1, completeCount)), locale)}</p>
            </div>

            <div className="flex gap-2">
              <button onClick={() => setCompleteReminder(null)} className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">{t('common.cancel')}</button>
              <button onClick={confirmCompleteRepeating} className="flex-1 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3 text-sm font-bold text-white hover:opacity-90 active:scale-[0.98] transition">{t('reminders.confirmPaid')}</button>
            </div>
          </div>
        </div>
      )}

      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => setShowHistory(false)}>
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-emerald-500" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('reminders.historyTitle')}</h2>
              </div>
              <div className="flex items-center gap-2">
                {payments.length > 0 && (
                  <>
                    <button onClick={exportPdf} disabled={exportingPdf} className="flex items-center gap-1.5 rounded-lg bg-blue-100 dark:bg-blue-950/40 px-3 py-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-200 dark:hover:bg-blue-950/60 transition disabled:opacity-50">
                      <FileText className="h-3.5 w-3.5" /> {exportingPdf ? t('common.loading') : 'PDF'}
                    </button>
                    <button onClick={exportCsv} className="flex items-center gap-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-200 dark:hover:bg-emerald-950/60 transition">
                      <Download className="h-3.5 w-3.5" /> {t('reminders.exportCsv')}
                    </button>
                  </>
                )}
                <button onClick={() => setShowHistory(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button>
              </div>
            </div>

            {payments.length === 0 ? (
              <div className="py-10 text-center">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800"><Receipt className="h-7 w-7 text-slate-300" /></div>
                <p className="text-sm text-slate-400">{t('reminders.historyEmpty')}</p>
              </div>
            ) : (<>
              {/* Chart */}
              {monthlyChart.length > 0 && (
                <div className="mb-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
                  <div className="flex items-center gap-2 mb-3"><CalendarClock className="h-4 w-4 text-emerald-500" /><p className="text-sm font-bold text-slate-700 dark:text-slate-200">{t('reminders.chartTitle')}</p></div>
                  <div className="flex items-end gap-2 h-32">
                    {monthlyChart.map(([month, total]) => {
                      const maxVal = Math.max(...monthlyChart.map((m) => m[1]), 1);
                      const pct = Math.max(4, (total / maxVal) * 100);
                      const date = new Date(`${month}-01T00:00:00`);
                      const label = date.toLocaleDateString(locale, { month: 'short', year: '2-digit' });
                      return (
                        <div key={month} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                          <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 truncate w-full text-center">{formatMoney(total)}</span>
                          <div className="w-full rounded-t-lg bg-gradient-to-t from-emerald-500 to-emerald-400 transition-all" style={{ height: `${pct}%` }} />
                          <span className="text-[10px] text-slate-400 truncate w-full text-center">{label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Filters */}
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 text-xs font-bold text-slate-400"><Filter className="h-3.5 w-3.5" /></div>
                <div className="relative">
                  <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value as ReminderCategory | 'all')} className="appearance-none rounded-lg border border-slate-200 bg-white px-3 py-1.5 pr-7 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <option value="all">{t('reminders.filterAll')}</option>
                    {(form.is_habit ? HABIT_CATEGORIES : Object.keys(CATEGORY_META) as ReminderCategory[]).map((key) => <option key={key} value={key}>{t(CATEGORY_META[key].labelKey)}</option>)}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2 top-2 h-3.5 w-3.5 text-slate-400" />
                </div>
                <input type="date" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300" placeholder={t('reminders.filterFrom')} />
                <span className="text-xs text-slate-400">→</span>
                <input type="date" value={filterTo} onChange={(e) => setFilterTo(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300" placeholder={t('reminders.filterTo')} />
                {(filterCategory !== 'all' || filterFrom || filterTo) && (
                  <button onClick={() => { setFilterCategory('all'); setFilterFrom(''); setFilterTo(''); }} className="text-xs font-semibold text-blue-500 hover:underline">{t('common.cancel')}</button>
                )}
              </div>

              {/* Total */}
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">{filteredPayments.length} {t('reminders.historyTitle').toLowerCase()}</span>
                <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">{t('reminders.totalAmount')}: {formatMoney(filteredTotal)}</span>
              </div>

              {/* List */}
              {filteredPayments.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">{t('reminders.noChartData')}</div>
              ) : (
                <div className="space-y-2">
                  {filteredPayments.map((payment) => {
                    const reminder = payment.reminder_id ? reminderById[payment.reminder_id] : undefined;
                    const cat = resolvePaymentCategory(payment);
                    const meta = cat ? CATEGORY_META[cat] : null;
                    return (
                      <div key={payment.id} className="group flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800">
                        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-950/40"><Check className="h-4 w-4 text-emerald-600" /></div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-200">{resolvePaymentTitle(payment)}</p>
                          <p className="text-[11px] text-slate-400">{formatDate(payment.paid_date, locale)}{payment.periods > 1 ? ` · ${payment.periods} ${t(REPEAT_UNIT_KEY[reminder?.repeat_type ?? 'monthly'])}` : ''}{meta && <span className="ml-1.5 rounded-full bg-slate-200 dark:bg-slate-700 px-1.5 py-0.5">{t(meta.labelKey)}</span>}{!reminder && <span className="ml-1.5 text-amber-500">({t('reminders.deletedReminder')})</span>}</p>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button onClick={() => downloadPaymentPdf(payment)} className="rounded-lg p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-500 dark:hover:bg-emerald-950/30 transition" aria-label="PDF"><Download className="h-4 w-4" /></button>
                          {payment.receipt_url && <button onClick={() => setViewingReceipt(payment.receipt_url)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition" aria-label="Receipt"><Eye className="h-4 w-4" /></button>}
                          <button onClick={() => openEditPayment(payment)} className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-500 dark:hover:bg-blue-950/30 transition" aria-label={t('common.edit')}><Pencil className="h-4 w-4" /></button>
                          {payment.amount != null && <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">{formatMoney(payment.amount)}</span>}
                          <button onClick={() => deletePayment(payment.id)} className="rounded-lg p-1.5 text-slate-300 opacity-0 transition hover:bg-rose-50 hover:text-rose-500 group-hover:opacity-100 dark:hover:bg-rose-950/30" aria-label={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>)}
          </div>
        </div>
      )}

      {/* Edit payment modal */}
      {editingPayment && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => setEditingPayment(null)}>
          <div className="w-full max-w-lg rounded-t-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Pencil className="h-5 w-5 text-blue-500" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('reminders.editPayment')}</h2>
              </div>
              <button onClick={() => setEditingPayment(null)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.date')}</span><input type="date" value={paymentForm.paid_date} onChange={(e) => setPaymentForm({ ...paymentForm, paid_date: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label>
                <label><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.amount')}</span><input type="number" min="0" step="0.01" value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} placeholder="0.00" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.repeat')}</span><input type="number" min="1" value={paymentForm.periods} onChange={(e) => setPaymentForm({ ...paymentForm, periods: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label>
                <label><span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.description')}</span><input type="text" value={paymentForm.note} onChange={(e) => setPaymentForm({ ...paymentForm, note: e.target.value })} placeholder={t('reminders.descriptionPlaceholder')} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label>
              </div>

              {/* Receipt section */}
              <div>
                <span className="mb-1.5 block text-xs font-bold text-slate-500">{t('reminders.receipt')}</span>
                {editingPayment.receipt_url ? (
                  <div className="flex items-center gap-3">
                    <img src={editingPayment.receipt_url} alt="receipt" className="h-20 w-20 rounded-lg object-cover border border-slate-200 dark:border-slate-700" />
                    <div className="flex flex-col gap-2">
                      <button onClick={() => setViewingReceipt(editingPayment.receipt_url)} className="flex items-center gap-1.5 text-xs font-bold text-blue-500 hover:underline"><Eye className="h-3.5 w-3.5" /> {t('reminders.viewReceipt')}</button>
                      <button onClick={() => removeReceipt(editingPayment.id)} className="flex items-center gap-1.5 text-xs font-bold text-rose-500 hover:underline"><Trash2 className="h-3.5 w-3.5" /> {t('reminders.removeReceipt')}</button>
                    </div>
                  </div>
                ) : (
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-400 hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 transition">
                    <Paperclip className="h-4 w-4" />
                    <span>{uploadingReceipt ? t('common.loading') : t('reminders.addReceipt')}</span>
                    <input type="file" accept="image/*" className="hidden" disabled={uploadingReceipt} onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadReceipt(f, editingPayment.id); e.currentTarget.value = ''; }} />
                  </label>
                )}
              </div>
            </div>

            {error && <p className="mt-4 text-sm font-medium text-rose-500">{error}</p>}
            <div className="mt-6 flex gap-2">
              <button onClick={() => setEditingPayment(null)} className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">{t('common.cancel')}</button>
              <button onClick={savePaymentEdit} disabled={paymentSaving} className="flex-1 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 py-3 text-sm font-bold text-white disabled:opacity-50">{paymentSaving ? t('common.loading') : t('common.save')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt viewer */}
      {viewingReceipt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm" onClick={() => setViewingReceipt(null)}>
          <div className="relative max-w-lg max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setViewingReceipt(null)} className="absolute -top-3 -right-3 z-10 rounded-full bg-white p-2 shadow-lg dark:bg-slate-800"><X className="h-5 w-5 text-slate-600 dark:text-slate-300" /></button>
            <img src={viewingReceipt} alt="receipt" className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl" />
          </div>
        </div>
      )}
    </div>
  );
}
