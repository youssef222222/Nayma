import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase, type BudgetCategory, type BudgetExpense } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { formatMoney, getCurrencySymbol } from '@/lib/currency';
import {
  Wallet, Plus, Trash2, Pencil, X, TrendingDown, TrendingUp, PieChart, Target, Calendar,
} from 'lucide-react';

const CATEGORY_COLORS = [
  '#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1',
];

export default function BudgetScreen() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const [categories, setCategories] = useState<BudgetCategory[]>([]);
  const [expenses, setExpenses] = useState<BudgetExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddExp, setShowAddExp] = useState(false);
  const [showAddCat, setShowAddCat] = useState(false);
  const [editingCat, setEditingCat] = useState<BudgetCategory | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Current month filter
  const [currentMonth, setCurrentMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const fetchCategories = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('budget_categories').select('*').order('sort_order', { ascending: true });
    if (data) setCategories(data);
  }, [user]);

  const fetchExpenses = useCallback(async () => {
    if (!user) return;
    const startDate = currentMonth + '-01';
    const [y, m] = currentMonth.split('-').map(Number);
    const endDay = new Date(y, m, 0).getDate();
    const endDate = currentMonth + '-' + String(endDay).padStart(2, '0');
    const { data } = await supabase
      .from('budget_expenses')
      .select('*')
      .gte('expense_date', startDate)
      .lte('expense_date', endDate)
      .order('expense_date', { ascending: false });
    if (data) setExpenses(data);
  }, [user, currentMonth]);

  useEffect(() => {
    fetchCategories();
    fetchExpenses();
    setLoading(false);
  }, [fetchCategories, fetchExpenses]);

  // Category spending map
  const categorySpending = useMemo(() => {
    const map: Record<string, number> = {};
    for (const exp of expenses) {
      map[exp.category_id] = (map[exp.category_id] ?? 0) + Number(exp.amount);
    }
    return map;
  }, [expenses]);

  const totalSpent = useMemo(() => expenses.reduce((sum, e) => sum + Number(e.amount), 0), [expenses]);
  const totalLimit = useMemo(() => categories.reduce((sum, c) => sum + (c.monthly_limit ? Number(c.monthly_limit) : 0), 0), [categories]);

  const categoryById = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);

  // Add expense form
  const [expForm, setExpForm] = useState({ title: '', amount: '', category_id: '', expense_date: new Date().toISOString().split('T')[0], note: '' });

  const saveExpense = async () => {
    if (!user || !expForm.title.trim() || !expForm.amount || !expForm.category_id) {
      setError(t('budget.errFields'));
      setTimeout(() => setError(null), 3000);
      return;
    }
    const { error: insErr } = await supabase.from('budget_expenses').insert({
      user_id: user.id,
      category_id: expForm.category_id,
      title: expForm.title.trim(),
      amount: parseFloat(expForm.amount),
      expense_date: expForm.expense_date,
      note: expForm.note.trim() || null,
    });
    if (insErr) {
      setError(t('budget.errSave'));
      setTimeout(() => setError(null), 3000);
      return;
    }
    setExpForm({ title: '', amount: '', category_id: '', expense_date: new Date().toISOString().split('T')[0], note: '' });
    setShowAddExp(false);
    fetchExpenses();
  };

  const deleteExpense = async (id: string) => {
    await supabase.from('budget_expenses').delete().eq('id', id);
    setExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  // Add/edit category form
  const [catForm, setCatForm] = useState({ name: '', color: CATEGORY_COLORS[0], monthly_limit: '' });

  const openNewCat = () => { setEditingCat(null); setCatForm({ name: '', color: CATEGORY_COLORS[0], monthly_limit: '' }); setShowAddCat(true); };
  const openEditCat = (cat: BudgetCategory) => {
    setEditingCat(cat);
    setCatForm({ name: cat.name, color: cat.color, monthly_limit: cat.monthly_limit ? String(cat.monthly_limit) : '' });
    setShowAddCat(true);
  };

  const saveCategory = async () => {
    if (!user || !catForm.name.trim()) {
      setError(t('budget.errCatName'));
      setTimeout(() => setError(null), 3000);
      return;
    }
    const limitVal = catForm.monthly_limit.trim() ? parseFloat(catForm.monthly_limit) : null;
    if (editingCat) {
      const { error: updErr } = await supabase.from('budget_categories').update({
        name: catForm.name.trim(),
        color: catForm.color,
        monthly_limit: limitVal,
      }).eq('id', editingCat.id);
      if (updErr) { setError(t('budget.errSave')); setTimeout(() => setError(null), 3000); return; }
    } else {
      const { error: insErr } = await supabase.from('budget_categories').insert({
        user_id: user.id,
        name: catForm.name.trim(),
        color: catForm.color,
        monthly_limit: limitVal,
        sort_order: categories.length,
      });
      if (insErr) { setError(t('budget.errSave')); setTimeout(() => setError(null), 3000); return; }
    }
    setShowAddCat(false);
    fetchCategories();
  };

  const deleteCategory = async (id: string) => {
    await supabase.from('budget_categories').delete().eq('id', id);
    setCategories((prev) => prev.filter((c) => c.id !== id));
    fetchExpenses();
  };

  const monthLabel = new Date(currentMonth + '-01').toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const maxSpending = Math.max(...Object.values(categorySpending), 1);

  // Navigation for month
  const prevMonth = () => {
    const [y, m] = currentMonth.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    setCurrentMonth(d.toISOString().slice(0, 7));
  };
  const nextMonth = () => {
    const [y, m] = currentMonth.split('-').map(Number);
    const d = new Date(y, m, 1);
    setCurrentMonth(d.toISOString().slice(0, 7));
  };

  return (
    <div className="min-h-screen transition-colors p-4 md:p-8">
      {/* Header */}
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/25">
              <Wallet className="w-5 h-5 text-white" />
            </span>
            {t('budget.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-1.5 ml-12">{t('budget.sub')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={openNewCat}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            title={t('budget.addCategory')}
          >
            <Target className="w-4 h-4" />
            <span className="hidden sm:inline">{t('budget.addCategory')}</span>
          </button>
        </div>
      </div>

      {/* Month selector + summary */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 mb-6">
        <div className="flex items-center justify-between mb-4">
          <button onClick={prevMonth} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 transition">
            <Calendar className="w-4 h-4 rotate-180" />
          </button>
          <span className="font-bold text-slate-900 dark:text-white capitalize">{monthLabel}</span>
          <button onClick={nextMonth} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 transition">
            <Calendar className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/20 p-4 text-center">
            <TrendingDown className="w-5 h-5 text-rose-500 mx-auto mb-1" />
            <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400">{formatMoney(totalSpent)}</div>
            <div className="text-xs text-slate-400 mt-0.5">{t('budget.spent')}</div>
          </div>
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/20 p-4 text-center">
            <Target className="w-5 h-5 text-emerald-500 mx-auto mb-1" />
            <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {totalLimit > 0 ? formatMoney(totalLimit) : '—'}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">{t('budget.budget')}</div>
          </div>
        </div>
        {totalLimit > 0 && (
          <div className="mt-4">
            <div className="flex justify-between text-xs text-slate-400 mb-1">
              <span>{t('budget.totalProgress')}</span>
              <span>{Math.round((totalSpent / totalLimit) * 100)}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${totalSpent > totalLimit ? 'bg-gradient-to-r from-rose-500 to-red-600' : 'bg-gradient-to-r from-emerald-500 to-teal-600'}`}
                style={{ width: `${Math.min(100, (totalSpent / totalLimit) * 100)}%` }}
              />
            </div>
            {totalSpent > totalLimit && (
              <p className="text-xs text-rose-500 mt-1.5 font-medium">{t('budget.overBudget')}</p>
            )}
          </div>
        )}
      </div>

      {/* Categories with spending bars */}
      {categories.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 mb-6">
          <h2 className="text-sm font-semibold text-slate-500 mb-4 flex items-center gap-1.5">
            <PieChart className="w-4 h-4" /> {t('budget.categories')}
          </h2>
          <div className="space-y-4">
            {categories.map((cat) => {
              const spent = categorySpending[cat.id] ?? 0;
              const limit = cat.monthly_limit ? Number(cat.monthly_limit) : 0;
              const pct = limit > 0 ? Math.min(100, (spent / limit) * 100) : maxSpending > 0 ? (spent / maxSpending) * 100 : 0;
              const overLimit = limit > 0 && spent > limit;
              return (
                <div key={cat.id} className="group">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color }} />
                      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{cat.name}</span>
                      {limit > 0 && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${overLimit ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                          {t('budget.limit')}: {formatMoney(limit)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-bold ${overLimit ? 'text-rose-500' : 'text-slate-700 dark:text-slate-200'}`}>{formatMoney(spent)}</span>
                      <button onClick={() => openEditCat(cat)} className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-blue-500 transition">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => deleteCategory(cat.id)} className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-red-500 transition">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${overLimit ? 'bg-gradient-to-r from-rose-500 to-red-600' : ''}`}
                      style={{ width: `${pct}%`, backgroundColor: overLimit ? undefined : cat.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Expenses list */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-500 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4" /> {t('budget.expenses')}
          </h2>
          <button onClick={() => { if (categories.length === 0) { setError(t('budget.needCategory')); setTimeout(() => setError(null), 3000); return; } setShowAddExp(true); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-xs font-semibold hover:bg-emerald-600 transition"
          >
            <Plus className="w-4 h-4" /> {t('budget.addExpense')}
          </button>
        </div>
        {loading ? (
          <div className="text-center py-8 text-slate-400">{t('common.loading')}</div>
        ) : expenses.length === 0 ? (
          <div className="text-center py-10">
            <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-slate-800 mx-auto mb-3 flex items-center justify-center">
              <Wallet className="w-7 h-7 text-slate-300" />
            </div>
            <p className="text-sm text-slate-400">{t('budget.emptyExpenses')}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {expenses.map((exp) => {
              const cat = categoryById[exp.category_id];
              return (
                <div key={exp.id} className="flex items-center gap-3 rounded-xl bg-slate-50 dark:bg-slate-800 px-4 py-3 group">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: cat?.color ?? '#6b7280' }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{exp.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {cat?.name ?? '—'} · {new Date(exp.expense_date + 'T00:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' })}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-rose-500">{formatMoney(Number(exp.amount))}</span>
                  <button onClick={() => deleteExpense(exp.id)} className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-red-500 transition">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Error toast */}
      {error && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-red-500 text-white text-sm font-semibold px-5 py-3 rounded-2xl shadow-lg shadow-red-500/30 animate-[grow_0.3s_ease]">
          {error}
        </div>
      )}

      {/* Add expense modal */}
      {showAddExp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm px-4" onClick={() => setShowAddExp(false)}>
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-slate-900 dark:text-white">{t('budget.addExpense')}</h2>
              <button onClick={() => setShowAddExp(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-semibold text-slate-600 dark:text-slate-400 mb-1">{t('budget.expenseTitle')}</label>
                <input type="text" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
                  placeholder={t('budget.expenseTitlePlaceholder')}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20" autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 dark:text-slate-400 mb-1">{t('budget.amount')}</label>
                <div className="flex items-center gap-2">
                  <input type="number" min="0" step="0.01" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                    placeholder="0.00"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <span className="text-sm text-slate-400 flex-shrink-0">{getCurrencySymbol()}</span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 dark:text-slate-400 mb-1">{t('budget.category')}</label>
                <select value={expForm.category_id} onChange={(e) => setExpForm({ ...expForm, category_id: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                >
                  <option value="">{t('budget.selectCategory')}</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 dark:text-slate-400 mb-1">{t('budget.date')}</label>
                <input type="date" value={expForm.expense_date} onChange={(e) => setExpForm({ ...expForm, expense_date: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 dark:text-slate-400 mb-1">{t('budget.note')} ({t('common.other').toLowerCase()})</label>
                <input type="text" value={expForm.note} onChange={(e) => setExpForm({ ...expForm, note: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>
            <button onClick={saveExpense}
              className="w-full mt-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold hover:opacity-90 active:scale-[0.98] transition"
            >
              {t('common.save')}
            </button>
          </div>
        </div>
      )}

      {/* Add/edit category modal */}
      {showAddCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm px-4" onClick={() => setShowAddCat(false)}>
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-slate-900 dark:text-white">{editingCat ? t('budget.editCategory') : t('budget.addCategory')}</h2>
              <button onClick={() => setShowAddCat(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-semibold text-slate-600 dark:text-slate-400 mb-1">{t('budget.catName')}</label>
                <input type="text" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  placeholder={t('budget.catNamePlaceholder')}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20" autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 dark:text-slate-400 mb-1.5">{t('budget.color')}</label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_COLORS.map((c) => (
                    <button key={c} type="button" onClick={() => setCatForm({ ...catForm, color: c })}
                      className={`w-8 h-8 rounded-full transition-transform hover:scale-110 ${catForm.color === c ? 'ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-slate-900 scale-110' : ''}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 dark:text-slate-400 mb-1">{t('budget.monthlyLimit')} ({t('common.other').toLowerCase()})</label>
                <div className="flex items-center gap-2">
                  <input type="number" min="0" step="0.01" value={catForm.monthly_limit} onChange={(e) => setCatForm({ ...catForm, monthly_limit: e.target.value })}
                    placeholder="0.00"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <span className="text-sm text-slate-400 flex-shrink-0">{getCurrencySymbol()}</span>
                </div>
              </div>
            </div>
            <div className="flex gap-2 mt-5">
              {editingCat && (
                <button onClick={() => { deleteCategory(editingCat.id); setShowAddCat(false); }}
                  className="px-4 py-3 rounded-xl border border-red-200 dark:border-red-900 text-red-500 font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button onClick={saveCategory}
                className="flex-1 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold hover:opacity-90 active:scale-[0.98] transition"
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FAB */}
      <button onClick={() => { if (categories.length === 0) { setError(t('budget.needCategory')); setTimeout(() => setError(null), 3000); return; } setShowAddExp(true); }}
        className="fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-xl shadow-emerald-500/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform z-30"
      >
        <Plus className="w-6 h-6" />
      </button>
    </div>
  );
}
