// crypto.randomUUID only exists on HTTPS pages, and at home the app is served over plain http.
export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** navigator.clipboard also needs HTTPS, so fall back to the old textarea trick. */
export async function copyText(text: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* fall through */
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

export const PERSON_COLORS = ['#2557D6', '#C2560C', '#0F766E', '#7C3AED', '#BE185D', '#4D7C0F', '#0E7490', '#A16207'];

/** Short labels for avatar chips: one letter when unique, otherwise two. */
export function initials(names: string[]): string[] {
  const first = names.map((n) => (n.trim()[0] ?? '?').toUpperCase());
  return names.map((n, i) => {
    const clash = first.filter((f) => f === first[i]).length > 1;
    if (!clash) return first[i];
    const t = n.trim();
    return (t[0] ?? '?').toUpperCase() + (t[1] ?? String(i + 1)).toLowerCase();
  });
}
