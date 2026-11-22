import type { Assignment, Item, Person, Receipt, Split } from '../types';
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
const str = (x: unknown, fallback: string) => (typeof x === 'string' ? x : fallback);
const NOT_A_SPLIT = "That file isn't a saved split.";

function readAssignment(a: unknown): Assignment {
  if (isObj(a) && a.mode === 'units' && Array.isArray(a.units)) return { mode: 'units', units: a.units.map(strArr) };
  return { mode: 'whole', people: isObj(a) ? strArr(a.people) : [] };
}

/** `assignmentOf` exists for version 1 files, which kept assignments beside the items. */
function readReceipt(data: Record<string, unknown>, assignmentOf: (itemId: string, item: Record<string, unknown>) => unknown): Receipt {
  const items: Item[] = (Array.isArray(data.items) ? data.items : []).filter(isObj).map((i) => {
    const id = str(i.id, newId());
    return {
      id,
      name: str(i.name, ''),
      qty: clamp(Math.round(num(i.qty, 1)), 1, 99), // same limit as the quantity field; huge values would hang split-by-unit
      priceCents: centsOrNull(i.priceCents),
      flag: i.flag === 'low_confidence' || i.flag === 'no_price' ? i.flag : null,
      assignment: readAssignment(assignmentOf(id, i)),
    };
  });
  const r = isObj(data.totals) ? data.totals : {};
  const t = isObj(data.tip) ? data.tip : {};
  const mode = t.mode === 'post' || t.mode === 'fixed' || t.mode === 'receipt' ? t.mode : 'pre';
  return {
    id: str(data.id, newId()),
    name: str(data.name, 'Receipt'),
    items,
    totals: {
      subtotalCents: centsOrNull(r.subtotalCents),
      taxCents: centsOrNull(r.taxCents) ?? 0,
      tipCents: centsOrNull(r.tipCents),
      totalCents: centsOrNull(r.totalCents),
    },
    tip: { mode, percent: clamp(num(t.percent, 20), 0, 100), fixedCents: centsOrNull(t.fixedCents) ?? 0 },
    rawLines: strArr(data.rawLines),
    paidBy: str(data.paidBy, ''),
  };
}

/** Version 1 held exactly one receipt inline; it becomes a split with a single receipt. */
function receiptsFromV1(data: Record<string, unknown>): Receipt[] {
  if (!Array.isArray(data.items)) throw new Error(NOT_A_SPLIT);
  const assignments = isObj(data.assignments) ? data.assignments : {};
  const receipt = readReceipt(
    { id: newId(), name: data.name, items: data.items, totals: data.receipt, tip: data.tip, rawLines: data.rawLines },
    (id) => assignments[id],
  );
  return [receipt];
}

/** Accept a saved split (from a file or storage), filling in anything missing. Throws if it isn't one. */
export function validateSplit(data: unknown): Split {
  if (!isObj(data) || !Array.isArray(data.people) || (data.version !== 1 && data.version !== 2)) throw new Error(NOT_A_SPLIT);
  let receipts: Receipt[];
  if (data.version === 1) receipts = receiptsFromV1(data);
  else if (Array.isArray(data.receipts)) receipts = data.receipts.filter(isObj).map((r) => readReceipt(r, (_, i) => i.assignment));
  else throw new Error(NOT_A_SPLIT);
  if (receipts.length === 0) throw new Error(NOT_A_SPLIT);

  const people: Person[] = data.people.filter(isObj).map((p, idx) => ({
    id: str(p.id, newId()),
    name: str(p.name, `Person ${idx + 1}`),
    color: str(p.color, PERSON_COLORS[idx % PERSON_COLORS.length]),
  }));
  return {
    version: 2,
    id: str(data.id, newId()),
    name: str(data.name, 'Split'),
    date: str(data.date, todayIso()),
    people,
    receipts,
  };
}
