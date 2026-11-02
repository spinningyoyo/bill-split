import type { Assignment, Item, Split } from '../types';

/**
 * Divide `total` cents in proportion to `weights` so the parts always sum to `total`.
 * Leftover cents go to the largest fractional remainders (ties: earlier entries first).
 * Negative weights count as zero; all-zero weights split evenly.
 */
export function allocate(total: number, weights: number[]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  if (total < 0) return allocate(-total, weights).map((x) => (x === 0 ? 0 : -x));

  let w = weights.map((x) => Math.max(0, x));
  let sum = w.reduce((a, b) => a + b, 0);
  if (sum === 0) {
    w = w.map(() => 1);
    sum = n;
  }
  const raw = w.map((x) => (total * x) / sum);
  const parts = raw.map(Math.floor);
  const leftover = total - parts.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - parts[i] }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; k < leftover; k++) parts[order[k % n].i] += 1;
  return parts;
}

export function tipCents(split: Split, itemsTotal: number): number {
  const { tip, receipt } = split;
  switch (tip.mode) {
    case 'pre':
      return Math.round((itemsTotal * tip.percent) / 100);
    case 'post':
      return Math.round(((itemsTotal + receipt.taxCents) * tip.percent) / 100);
    case 'fixed':
      return tip.fixedCents;
    case 'receipt':
      return receipt.tipCents ?? 0;
  }
}

export interface Line {
  label: string;
  cents: number;
}

export interface Share {
  lines: Line[];
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
}

export interface SplitResult {
  people: (Share & { personId: string })[];
  unassigned: Share & { itemIds: string[] };
  itemsTotal: number;
  tax: number;
  tip: number;
  total: number;
}

const FRACTIONS: Record<number, string> = { 2: '½', 3: '⅓', 4: '¼', 5: '⅕', 6: '⅙', 8: '⅛' };
const fraction = (n: number) => FRACTIONS[n] ?? `1/${n}`;

export function emptyAssignment(): Assignment {
  return { mode: 'whole', people: [] };
}

/** Units mode only makes sense for qty > 1, and needs exactly qty slots. */
export function normalizeAssignment(item: Item, a: Assignment | undefined, validIds: Set<string>): Assignment {
  const keep = (ids: string[]) => ids.filter((id) => validIds.has(id));
  if (!a) return emptyAssignment();
  if (a.mode === 'units' && item.qty > 1) {
    const units = Array.from({ length: item.qty }, (_, i) => keep(a.units[i] ?? []));
    return { mode: 'units', units };
  }
  if (a.mode === 'units') return { mode: 'whole', people: keep(a.units[0] ?? []) };
  return { mode: 'whole', people: keep(a.people) };
}

export function isAssigned(a: Assignment): boolean {
  return a.mode === 'units' ? a.units.every((u) => u.length > 0) : a.people.length > 0;
}

export function computeSplit(split: Split): SplitResult {
  const validIds = new Set(split.people.map((p) => p.id));
  const shares = new Map(split.people.map((p) => [p.id, { lines: [] as Line[], subtotal: 0 }]));
  const unassigned = { lines: [] as Line[], subtotal: 0, itemIds: [] as string[] };

  const give = (ids: string[], cents: number, label: string, itemId: string) => {
    if (ids.length === 0) {
      unassigned.lines.push({ label, cents });
      unassigned.subtotal += cents;
      if (!unassigned.itemIds.includes(itemId)) unassigned.itemIds.push(itemId);
      return;
    }
    const parts = allocate(cents, ids.map(() => 1));
    const suffix = ids.length > 1 ? ` · ${fraction(ids.length)}` : '';
    ids.forEach((id, i) => {
      const s = shares.get(id)!;
      s.lines.push({ label: label + suffix, cents: parts[i] });
      s.subtotal += parts[i];
    });
  };

  let itemsTotal = 0;
  for (const item of split.items) {
    const price = item.priceCents ?? 0;
    itemsTotal += price;
    const a = normalizeAssignment(item, split.assignments[item.id], validIds);
    const name = item.name.trim() || 'Item';
    if (a.mode === 'units') {
      const unitPrices = allocate(price, a.units.map(() => 1));
      a.units.forEach((ids, u) => give(ids, unitPrices[u], `${name} #${u + 1}`, item.id));
    } else {
      give(a.people, price, item.qty > 1 ? `${item.qty}× ${name}` : name, item.id);
    }
  }

  const tax = split.receipt.taxCents;
  const tip = tipCents(split, itemsTotal);
  const weights = [...split.people.map((p) => shares.get(p.id)!.subtotal), unassigned.subtotal];
  const taxParts = allocate(tax, weights);
  const tipParts = allocate(tip, weights);

  const people = split.people.map((p, i) => {
    const s = shares.get(p.id)!;
    return {
      personId: p.id,
      lines: s.lines,
      subtotal: s.subtotal,
      tax: taxParts[i],
      tip: tipParts[i],
      total: s.subtotal + taxParts[i] + tipParts[i],
    };
  });
  const u = split.people.length;
  return {
    people,
    unassigned: {
      ...unassigned,
      tax: taxParts[u],
      tip: tipParts[u],
      total: unassigned.subtotal + taxParts[u] + tipParts[u],
    },
    itemsTotal,
    tax,
    tip,
    total: itemsTotal + tax + tip,
  };
}
