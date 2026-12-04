import { supabase, type Task, type Reminder, type ReminderPayment, type PomodoroSession, type BudgetExpense, type BudgetCategory } from '@/lib/supabase';
import { getCurrencySymbol } from '@/lib/currency';

export type ExportFormat = 'csv' | 'pdf';
export type ExportDataType = 'tasks' | 'reminders' | 'payments' | 'pomodoro' | 'budget';

interface ExportResult {
  filename: string;
  blob: Blob;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCSV(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCSV(headers: string[], rows: (string | number | null)[][]): string {
  const headerLine = headers.map(escapeCSV).join(',');
  const dataLines = rows.map((r) => r.map(escapeCSV).join(','));
  return [headerLine, ...dataLines].join('\n');
}

async function fetchTasks(): Promise<Task[]> {
  const { data } = await supabase.from('tasks').select('*').order('scheduled_date', { ascending: false }).order('scheduled_time', { ascending: true });
  return data ?? [];
}

async function fetchReminders(): Promise<Reminder[]> {
  const { data } = await supabase.from('reminders').select('*').order('due_date', { ascending: false });
  return data ?? [];
}

async function fetchPayments(): Promise<ReminderPayment[]> {
  const { data } = await supabase.from('reminder_payments').select('*').order('paid_date', { ascending: false });
  return data ?? [];
}

async function fetchPomodoro(): Promise<PomodoroSession[]> {
  const { data } = await supabase.from('pomodoro_sessions').select('*').order('started_at', { ascending: false });
  return data ?? [];
}

async function fetchBudget(): Promise<{ expenses: BudgetExpense[]; categories: BudgetCategory[] }> {
  const [exp, cat] = await Promise.all([
    supabase.from('budget_expenses').select('*').order('expense_date', { ascending: false }),
    supabase.from('budget_categories').select('*').order('sort_order', { ascending: true }),
  ]);
  return { expenses: exp.data ?? [], categories: cat.data ?? [] };
}

function tasksToCSV(tasks: Task[]): string {
  return buildCSV(
    ['Title', 'Category', 'Date', 'Start Time', 'End Time', 'Status', 'Type', 'Created At'],
    tasks.map((t) => [
      t.title,
      t.category,
      t.scheduled_date ?? '',
      t.scheduled_time ?? '',
      t.end_time ?? '',
      t.status,
      t.is_fixed ? 'Fixed' : 'Flexible',
      new Date(t.created_at).toLocaleDateString(),
    ]),
  );
}

function remindersToCSV(reminders: Reminder[]): string {
  return buildCSV(
    ['Title', 'Description', 'Category', 'Due Date', 'Due Time', 'Repeat', 'Completed', 'Amount', 'Is Habit', 'Daily Target'],
    reminders.map((r) => [
      r.title,
      r.description ?? '',
      r.category,
      r.due_date,
      r.due_time ?? '',
      r.repeat_type,
      r.is_completed ? 'Yes' : 'No',
      r.amount ?? '',
      r.is_habit ? 'Yes' : 'No',
      r.daily_target,
    ]),
  );
}

function paymentsToCSV(payments: ReminderPayment[], currencySymbol: string): string {
  return buildCSV(
    ['Title', 'Category', 'Amount (' + currencySymbol + ')', 'Paid Date', 'Periods', 'Note'],
    payments.map((p) => [
      p.reminder_title ?? '',
      p.reminder_category ?? '',
      p.amount ?? '',
      p.paid_date,
      p.periods,
      p.note ?? '',
    ]),
  );
}

function pomodoroToCSV(sessions: PomodoroSession[]): string {
  return buildCSV(
    ['Type', 'Duration (min)', 'Completed', 'Started At', 'Completed At'],
    sessions.map((s) => [
      s.session_type,
      s.duration_minutes,
      s.completed ? 'Yes' : 'No',
      new Date(s.started_at).toLocaleString(),
      s.completed_at ? new Date(s.completed_at).toLocaleString() : '',
    ]),
  );
}

function budgetToCSV(expenses: BudgetExpense[], categories: BudgetCategory[]): string {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  return buildCSV(
    ['Title', 'Category', 'Amount', 'Date', 'Note'],
    expenses.map((e) => [
      e.title,
      catMap.get(e.category_id) ?? 'Unknown',
      e.amount,
      e.expense_date,
      e.note ?? '',
    ]),
  );
}

// --- PDF generation (pure HTML + print) ---

function generatePDFHTML(title: string, dateStr: string, headers: string[], rows: (string | number | null)[][]): string {
  const tableRows = rows.map((r) =>
    `<tr>${r.map((c) => `<td>${c === null || c === undefined ? '' : String(c).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</td>`).join('')}</tr>`,
  ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${title}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1e293b; padding: 40px; }
  h1 { font-size: 24px; margin-bottom: 4px; color: #1e3a8a; }
  .date { font-size: 12px; color: #64748b; margin-bottom: 24px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { background: #f1f5f9; padding: 10px 12px; text-align: left; font-weight: 700; color: #475569; border-bottom: 2px solid #e2e8f0; white-space: nowrap; }
  td { padding: 8px 12px; border-bottom: 1px solid #f1f5f9; color: #334155; }
  tr:nth-child(even) td { background: #f8fafc; }
  .footer { margin-top: 32px; font-size: 10px; color: #cbd5e1; text-align: center; }
  @media print { body { padding: 20px; } .no-print { display: none; } }
</style>
</head>
<body>
  <h1>${title}</h1>
  <div class="date">Exported on ${dateStr}</div>
  <table>
    <thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${tableRows}</tbody>
  </table>
  <div class="footer">Generated by Nayma Productivity App</div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;
}

function openPDF(html: string, filename: string) {
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  if (!w) {
    // Fallback: download as HTML
    downloadBlob(blob, filename.replace('.pdf', '.html'));
    return;
  }
  // Clean up after print dialog
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function getDateStr(): string {
  return new Date().toISOString().split('T')[0];
}

export async function exportData(dataType: ExportDataType, format: ExportFormat): Promise<void> {
  const dateStr = getDateStr();
  const currency = getCurrencySymbol();

  let title = '';
  let headers: string[] = [];
  let rows: (string | number | null)[][] = [];
  let csvContent = '';
  let baseFilename = '';

  switch (dataType) {
    case 'tasks': {
      const tasks = await fetchTasks();
      title = 'Tasks Export';
      baseFilename = `tasks_${dateStr}`;
      headers = ['Title', 'Category', 'Date', 'Start', 'End', 'Status', 'Type', 'Created'];
      rows = tasks.map((t) => [t.title, t.category, t.scheduled_date ?? '', t.scheduled_time ?? '', t.end_time ?? '', t.status, t.is_fixed ? 'Fixed' : 'Flexible', new Date(t.created_at).toLocaleDateString()]);
      csvContent = tasksToCSV(tasks);
      break;
    }
    case 'reminders': {
      const reminders = await fetchReminders();
      title = 'Reminders Export';
      baseFilename = `reminders_${dateStr}`;
      headers = ['Title', 'Description', 'Category', 'Due Date', 'Time', 'Repeat', 'Done', 'Amount', 'Habit', 'Target'];
      rows = reminders.map((r) => [r.title, r.description ?? '', r.category, r.due_date, r.due_time ?? '', r.repeat_type, r.is_completed ? 'Yes' : 'No', r.amount ?? '', r.is_habit ? 'Yes' : 'No', r.daily_target]);
      csvContent = remindersToCSV(reminders);
      break;
    }
    case 'payments': {
      const payments = await fetchPayments();
      title = 'Payments Export';
      baseFilename = `payments_${dateStr}`;
      headers = ['Title', 'Category', `Amount (${currency})`, 'Paid Date', 'Periods', 'Note'];
      rows = payments.map((p) => [p.reminder_title ?? '', p.reminder_category ?? '', p.amount ?? '', p.paid_date, p.periods, p.note ?? '']);
      csvContent = paymentsToCSV(payments, currency);
      break;
    }
    case 'pomodoro': {
      const sessions = await fetchPomodoro();
      title = 'Pomodoro Sessions Export';
      baseFilename = `pomodoro_${dateStr}`;
      headers = ['Type', 'Duration (min)', 'Completed', 'Started', 'Completed At'];
      rows = sessions.map((s) => [s.session_type, s.duration_minutes, s.completed ? 'Yes' : 'No', new Date(s.started_at).toLocaleString(), s.completed_at ? new Date(s.completed_at).toLocaleString() : '']);
      csvContent = pomodoroToCSV(sessions);
      break;
    }
    case 'budget': {
      const { expenses, categories } = await fetchBudget();
      const catMap = new Map(categories.map((c) => [c.id, c.name]));
      title = 'Budget Expenses Export';
      baseFilename = `budget_${dateStr}`;
      headers = ['Title', 'Category', 'Amount', 'Date', 'Note'];
      rows = expenses.map((e) => [e.title, catMap.get(e.category_id) ?? 'Unknown', e.amount, e.expense_date, e.note ?? '']);
      csvContent = budgetToCSV(expenses, categories);
      break;
    }
  }

  if (format === 'csv') {
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8' });
    downloadBlob(blob, `${baseFilename}.csv`);
  } else {
    const html = generatePDFHTML(title, new Date().toLocaleString(), headers, rows);
    openPDF(html, `${baseFilename}.pdf`);
  }
}
