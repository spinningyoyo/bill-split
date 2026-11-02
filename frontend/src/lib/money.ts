export function toCents(dollars: number): number {
  return Math.round(dollars * 100);
}

/** "12.5", "$12.50", "12" -> cents. Empty or invalid -> null. */
export function parseMoney(text: string): number | null {
  const t = text.replace(/[$,\s]/g, '');
  if (!/^-?(\d+\.?\d{0,2}|\.\d{1,2})$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100);
}

export function formatMoney(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

/** For input fields: "12.50", no dollar sign. */
export function formatPlain(cents: number | null): string {
  return cents === null ? '' : (cents / 100).toFixed(2);
}
