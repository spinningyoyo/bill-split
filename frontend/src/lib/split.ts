import type { Assignment, Item, Person, Receipt, Split } from '../types';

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

export function tipCents(receipt: Receipt, itemsTotal: number): number {
  const { tip, totals } = receipt;
  switch (tip.mode) {
    case 'pre':
      return Math.round((itemsTotal * tip.percent) / 100);
    case 'post':
      return Math.round(((itemsTotal + totals.taxCents) * tip.percent) / 100);
    case 'fixed':
      return tip.fixedCents;
    case 'receipt':
      return totals.tipCents ?? 0;
  }
}

export interface Line {
  label: string;
  cents: number;
}

export interface Totals {
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
}

export interface Share extends Totals {
  lines: Line[];
}

export interface ReceiptResult {
  receiptId: string;
  /** Same order as split.people. */
  people: Share[];
  unassigned: Share & { itemIds: string[] };
  itemsTotal: number;
  tax: number;
  tip: number;
  total: number;
}

/** One payment that settles up: `from` pays `to`. */
export interface Transfer {
  from: string;
  to: string;
  cents: number;
}

export interface SplitResult {
  receipts: ReceiptResult[];
  /**
   * Each person's share across every receipt, same order as split.people.
   * `paid` is what they paid at the till; `net` = paid - total (positive: they get money back).
   */
  people: (Totals & { personId: string; paid: number; net: number })[];
  /** The fewest payments that settle everyone, largest debts first. */
  transfers: Transfer[];
  unassigned: Totals & { itemIds: string[] };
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

/** Units mode only makes sense for qty > 1, and needs exactly qty slots. Drops people who were removed. */
export function normalizeAssignment(item: Item, validIds: Set<string>): Assignment {
  const a = item.assignment;
  const keep = (ids: string[]) => ids.filter((id) => validIds.has(id));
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

export const allItems = (split: Split): Item[] => split.receipts.flatMap((r) => r.items);

/**
 * Split one receipt. Tax and tip are divided in proportion to each person's items on this receipt,
 * so every receipt's shares add up to that receipt exactly.
 */
export function computeReceipt(receipt: Receipt, people: Person[]): ReceiptResult {
  const validIds = new Set(people.map((p) => p.id));
  const shares = new Map(people.map((p) => [p.id, { lines: [] as Line[], subtotal: 0 }]));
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
  for (const item of receipt.items) {
    const price = item.priceCents ?? 0;
    itemsTotal += price;
    const a = normalizeAssignment(item, validIds);
    const name = item.name.trim() || 'Item';
    if (a.mode === 'units') {
      const unitPrices = allocate(price, a.units.map(() => 1));
      a.units.forEach((ids, u) => give(ids, unitPrices[u], `${name} #${u + 1}`, item.id));
    } else {
      give(a.people, price, item.qty > 1 ? `${item.qty}× ${name}` : name, item.id);
    }
  }

  const tax = receipt.totals.taxCents;
  const tip = tipCents(receipt, itemsTotal);
  const weights = [...people.map((p) => shares.get(p.id)!.subtotal), unassigned.subtotal];
  const taxParts = allocate(tax, weights);
  const tipParts = allocate(tip, weights);
  const share = (lines: Line[], subtotal: number, i: number): Share => ({
    lines,
    subtotal,
    tax: taxParts[i],
    tip: tipParts[i],
    total: subtotal + taxParts[i] + tipParts[i],
  });

  return {
    receiptId: receipt.id,
    people: people.map((p, i) => share(shares.get(p.id)!.lines, shares.get(p.id)!.subtotal, i)),
    unassigned: { ...share(unassigned.lines, unassigned.subtotal, people.length), itemIds: unassigned.itemIds },
    itemsTotal,
    tax,
    tip,
    total: itemsTotal + tax + tip,
  };
}

const addTotals = (a: Totals, b: Totals): Totals => ({
  subtotal: a.subtotal + b.subtotal,
  tax: a.tax + b.tax,
  tip: a.tip + b.tip,
  total: a.total + b.total,
});
const ZERO: Totals = { subtotal: 0, tax: 0, tip: 0, total: 0 };

export function payerOf(receipt: Receipt, people: Person[]): string | null {
  return people.some((p) => p.id === receipt.paidBy) ? receipt.paidBy : (people[0]?.id ?? null);
}

/**
 * Match people who owe with people who are owed, biggest amounts first. Each payment clears at
 * least one person, so n people never need more than n - 1 payments.
 * Money for unassigned items stays with whoever paid for them until those items are assigned.
 */
export function settle(ids: string[], net: number[]): Transfer[] {
  const side = (sign: number) =>
    net
      .map((n, i) => ({ id: ids[i], left: sign * n, i }))
      .filter((x) => x.left > 0)
      .sort((a, b) => b.left - a.left || a.i - b.i);
  const debtors = side(-1);
  const creditors = side(1);
  const transfers: Transfer[] = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const cents = Math.min(debtors[d].left, creditors[c].left);
    transfers.push({ from: debtors[d].id, to: creditors[c].id, cents });
    debtors[d].left -= cents;
    creditors[c].left -= cents;
    if (debtors[d].left === 0) d++;
    if (creditors[c].left === 0) c++;
  }
  return transfers;
}

/** Split every receipt on its own, add up what each person owes, then work out who pays whom. */
export function computeSplit(split: Split): SplitResult {
  const receipts = split.receipts.map((r) => computeReceipt(r, split.people));
  const sumOf = (pick: (r: ReceiptResult) => number) => receipts.reduce((a, r) => a + pick(r), 0);
  const paid = split.people.map((p) =>
    split.receipts.reduce((a, r, k) => a + (payerOf(r, split.people) === p.id ? receipts[k].total : 0), 0),
  );
  const people = split.people.map((p, i) => {
    const totals = receipts.reduce((a, r) => addTotals(a, r.people[i]), ZERO);
    return { personId: p.id, ...totals, paid: paid[i], net: paid[i] - totals.total };
  });
  return {
    receipts,
    people,
    transfers: settle(
      people.map((p) => p.personId),
      people.map((p) => p.net),
    ),
    unassigned: {
      ...receipts.reduce((a, r) => addTotals(a, r.unassigned), ZERO),
      itemIds: receipts.flatMap((r) => r.unassigned.itemIds),
    },
    itemsTotal: sumOf((r) => r.itemsTotal),
    tax: sumOf((r) => r.tax),
    tip: sumOf((r) => r.tip),
    total: sumOf((r) => r.total),
  };
}
