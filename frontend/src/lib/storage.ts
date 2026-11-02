import type { Assignment, Item, Person, Split } from '../types';
import { PERSON_COLORS, newId, todayIso } from './util';

const RECENT_KEY = 'billsplit.recent.v1';
const DRAFT_KEY = 'billsplit.draft.v1';
const MAX_RECENT = 20;

// Browser storage can be unavailable (private mode, blocked site data), so every access is guarded.
function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: saving to a file still works */
  }
}

export function listRecent(): Split[] {
  const list = read<unknown[]>(RECENT_KEY, []);
  return list.flatMap((s) => {
    try {
      return [validateSplit(s)];
    } catch {
      return [];
    }
  });
}

export function saveRecent(split: Split): void {
  write(RECENT_KEY, [split, ...listRecent().filter((s) => s.id !== split.id)].slice(0, MAX_RECENT));
}

export function removeRecent(id: string): void {
  write(RECENT_KEY, listRecent().filter((s) => s.id !== id));
}

export function recentNames(): string[] {
  const seen = new Set<string>();
  for (const s of listRecent()) for (const p of s.people) if (p.name !== 'Me') seen.add(p.name);
  return [...seen];
}

export interface Draft {
  split: Split;
  step: string;
}

export function loadDraft(): Draft | null {
  const d = read<Draft | null>(DRAFT_KEY, null);
  if (!d) return null;
  try {
    return { split: validateSplit(d.split), step: String(d.step) };
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft | null): void {
  write(DRAFT_KEY, draft);
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'split';
}

export function downloadSplit(split: Split): void {
  const blob = new Blob([JSON.stringify(split, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug(split.name)}-${split.date}.split.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function readSplitFile(file: File): Promise<Split> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error("That file isn't a saved split.");
  }
  return validateSplit(data);
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, fallback: number) => (typeof x === 'number' && Number.isFinite(x) ? x : fallback);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const centsOrNull = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x) : null);
const strArr = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);

/** Accept a saved split (from a file or storage), filling in anything missing. Throws if it isn't one. */
export function validateSplit(data: unknown): Split {
  if (!isObj(data) || data.version !== 1 || !Array.isArray(data.items) || !Array.isArray(data.people)) {
    throw new Error("That file isn't a saved split.");
  }
  const items: Item[] = data.items.filter(isObj).map((i) => ({
    id: typeof i.id === 'string' ? i.id : newId(),
    name: typeof i.name === 'string' ? i.name : '',
    qty: clamp(Math.round(num(i.qty, 1)), 1, 99), // same limit as the quantity field; huge values would hang split-by-unit
    priceCents: centsOrNull(i.priceCents),
    flag: i.flag === 'low_confidence' || i.flag === 'no_price' ? i.flag : null,
  }));
  const people: Person[] = data.people.filter(isObj).map((p, idx) => ({
    id: typeof p.id === 'string' ? p.id : newId(),
    name: typeof p.name === 'string' ? p.name : `Person ${idx + 1}`,
    color: typeof p.color === 'string' ? p.color : PERSON_COLORS[idx % PERSON_COLORS.length],
  }));
  const assignments: Record<string, Assignment> = {};
  if (isObj(data.assignments)) {
    for (const [id, a] of Object.entries(data.assignments)) {
      if (!isObj(a)) continue;
      if (a.mode === 'units' && Array.isArray(a.units)) assignments[id] = { mode: 'units', units: a.units.map(strArr) };
      else assignments[id] = { mode: 'whole', people: strArr(a.people) };
    }
  }
  const r = isObj(data.receipt) ? data.receipt : {};
  const t = isObj(data.tip) ? data.tip : {};
  const mode = t.mode === 'post' || t.mode === 'fixed' || t.mode === 'receipt' ? t.mode : 'pre';
  return {
    version: 1,
    id: typeof data.id === 'string' ? data.id : newId(),
    name: typeof data.name === 'string' ? data.name : 'Split',
    date: typeof data.date === 'string' ? data.date : todayIso(),
    items,
    people,
    assignments,
    receipt: {
      subtotalCents: centsOrNull(r.subtotalCents),
      taxCents: centsOrNull(r.taxCents) ?? 0,
      tipCents: centsOrNull(r.tipCents),
      totalCents: centsOrNull(r.totalCents),
    },
    tip: { mode, percent: clamp(num(t.percent, 20), 0, 100), fixedCents: centsOrNull(t.fixedCents) ?? 0 },
    rawLines: strArr(data.rawLines),
  };
}
