const STORAGE_KEY = 'planner-currency';

export interface CurrencyOption {
  code: string;
  symbol: string;
  label: string;
}

export const CURRENCIES: CurrencyOption[] = [
  { code: 'MAD', symbol: 'DH', label: 'Dirham marocain' },
  { code: 'EUR', symbol: '€', label: 'Euro' },
  { code: 'USD', symbol: '$', label: 'Dollar US' },
  { code: 'GBP', symbol: '£', label: 'Livre sterling' },
  { code: 'CAD', symbol: 'C$', label: 'Dollar canadien' },
  { code: 'TND', symbol: 'DT', label: 'Dinar tunisien' },
  { code: 'DZD', symbol: 'DA', label: 'Dinar algérien' },
  { code: 'EGP', symbol: 'E£', label: 'Livre égyptienne' },
  { code: 'SAR', symbol: 'ر.س', label: 'Riyal saoudien' },
  { code: 'AED', symbol: 'د.إ', label: 'Dirham UAE' },
  { code: 'XOF', symbol: 'CFA', label: 'Franc CFA' },
  { code: 'NGN', symbol: '₦', label: 'Naira' },
];

export function getCurrencySymbol(): string {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    const found = CURRENCIES.find((c) => c.code === stored);
    if (found) return found.symbol;
  }
  return 'DH';
}

export function getCurrencyCode(): string {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) return stored;
  return 'MAD';
}

export function setCurrency(code: string): void {
  localStorage.setItem(STORAGE_KEY, code);
}

export function formatMoney(amount: number | null, symbol?: string): string | null {
  if (amount == null) return null;
  const sym = symbol ?? getCurrencySymbol();
  const formatted = amount.toLocaleString('fr-FR', { minimumFractionDigits: amount % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
  return `${formatted} ${sym}`;
}
