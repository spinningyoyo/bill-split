import { describe, expect, it } from 'vitest';
import type { Assignment, Receipt, Split } from '../types';
import { allocate, computeSplit, settle } from './split';
import { parseMoney } from './money';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const who = (...people: string[]): Assignment => ({ mode: 'whole', people });

const PEOPLE = [
  { id: 'me', name: 'Me', color: '#000' },
  { id: 'alex', name: 'Alex', color: '#000' },
  { id: 'sam', name: 'Sam', color: '#000' },
  { id: 'jordan', name: 'Jordan', color: '#000' },
];

function taqueriaReceipt(overrides: Partial<Receipt> = {}): Receipt {
  return {
    id: 'taq',
    name: 'Taqueria',
    items: [
      { id: 'tacos', name: 'Carnitas Tacos', qty: 2, priceCents: 1500, flag: null, assignment: who('me') },
      { id: 'burrito', name: 'Chicken Burrito', qty: 1, priceCents: 1325, flag: null, assignment: who('alex') },
      { id: 'guac', name: 'Guacamole & Chips', qty: 1, priceCents: 900, flag: null, assignment: who('me', 'alex', 'sam', 'jordan') },
      { id: 'horchata', name: 'Horchata', qty: 1, priceCents: 450, flag: null, assignment: who('sam') },
      { id: 'marg', name: 'Margarita', qty: 3, priceCents: 3300, flag: null, assignment: { mode: 'units', units: [['me'], ['alex'], ['jordan']] } },
      { id: 'elote', name: 'Elote', qty: 1, priceCents: 600, flag: null, assignment: who('sam', 'jordan') },
    ],
    totals: { subtotalCents: 8075, taxCents: 717, tipCents: null, totalCents: 8792 },
    tip: { mode: 'pre', percent: 20, fixedCents: 0 },
    rawLines: [],
    paidBy: 'me',
    ...overrides,
  };
}

function split(...receipts: Receipt[]): Split {
  return { version: 2, id: 's1', name: 'Taqueria', date: '2026-10-30', people: PEOPLE, receipts };
}

const taqueria = (overrides: Partial<Receipt> = {}) => split(taqueriaReceipt(overrides));
const setAssignment = (r: Receipt, itemId: string, a: Assignment) => (r.items.find((i) => i.id === itemId)!.assignment = a);

describe('allocate', () => {
  it('always sums to the total', () => {
    for (const [total, weights] of [
      [100, [1, 1, 1]],
      [717, [2825, 2650, 975, 1625]],
      [1, [5, 5]],
      [999, [0.3, 0.3, 0.4]],
      [-200, [1, 1, 1]],
    ] as [number, number[]][]) {
      expect(sum(allocate(total, weights))).toBe(total);
    }
  });

  it('gives leftover cents to the largest remainders', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(717, [2825, 2650, 975, 1625])).toEqual([251, 235, 87, 144]);
  });

  it('splits evenly when every weight is zero', () => {
    expect(allocate(10, [0, 0])).toEqual([5, 5]);
  });

  it('handles negatives and empty input', () => {
    expect(allocate(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(allocate(0, [1, 2])).toEqual([0, 0]);
    expect(allocate(50, [])).toEqual([]);
  });
});

describe('computeSplit', () => {
  it('matches the worked example from the design', () => {
    const r = computeSplit(taqueria());
    expect(r.people.map((p) => [p.subtotal, p.tax, p.tip, p.total])).toEqual([
      [2825, 251, 565, 3641],
      [2650, 235, 530, 3415],
      [975, 87, 195, 1257],
      [1625, 144, 325, 2094],
    ]);
    expect(r.total).toBe(10407);
    expect(sum(r.people.map((p) => p.total))).toBe(r.total);
    expect(r.unassigned.itemIds).toEqual([]);
  });

  it('labels shared items and units', () => {
    const me = computeSplit(taqueria()).receipts[0].people[0];
    expect(me.lines.map((l) => l.label)).toEqual(['2× Carnitas Tacos', 'Guacamole & Chips · ¼', 'Margarita #1']);
  });

  it('supports every tip mode', () => {
    const tip = (t: Receipt['tip'], tipOnReceipt: number | null = null) =>
      computeSplit(taqueria({ tip: t, totals: { ...taqueriaReceipt().totals, tipCents: tipOnReceipt } })).tip;
    expect(tip({ mode: 'pre', percent: 18, fixedCents: 0 })).toBe(1454); // 18% of 80.75 = 14.535
    expect(tip({ mode: 'post', percent: 20, fixedCents: 0 })).toBe(1758); // 20% of 87.92
    expect(tip({ mode: 'fixed', percent: 20, fixedCents: 1500 })).toBe(1500);
    expect(tip({ mode: 'receipt', percent: 20, fixedCents: 0 }, 1200)).toBe(1200);
    expect(tip({ mode: 'receipt', percent: 20, fixedCents: 0 })).toBe(0);
  });

  it('keeps unassigned food (and its tax and tip) separate so nothing is silently dropped', () => {
    const s = taqueria();
    setAssignment(s.receipts[0], 'elote', who());
    const r = computeSplit(s);
    expect(r.unassigned.itemIds).toEqual(['elote']);
    expect(r.unassigned.subtotal).toBe(600);
    expect(sum(r.people.map((p) => p.total)) + r.unassigned.total).toBe(r.total);
  });

  it('ignores people who were removed and fixes unit slots when qty changes', () => {
    const s = taqueria();
    s.people = s.people.filter((p) => p.id !== 'jordan');
    const receipt = s.receipts[0];
    receipt.items = receipt.items.map((i) => (i.id === 'marg' ? { ...i, qty: 2, priceCents: 2200 } : i));
    const r = computeSplit(s);
    expect(r.unassigned.itemIds).toEqual([]); // marg is now 2 units: me, alex
    expect(sum(r.people.map((p) => p.total))).toBe(r.total);
    const samIndex = s.people.findIndex((p) => p.id === 'sam');
    expect(r.receipts[0].people[samIndex].lines.map((l) => l.label)).toContain('Elote');
  });

  it('handles discounts', () => {
    const s = taqueria();
    s.receipts[0].items.push({ id: 'disc', name: 'Happy hour', qty: 1, priceCents: -400, flag: null, assignment: who('me', 'alex', 'sam', 'jordan') });
    const r = computeSplit(s);
    expect(r.itemsTotal).toBe(7675);
    expect(sum(r.people.map((p) => p.total))).toBe(r.total);
  });
});

describe('computeSplit with several receipts', () => {
  const bar: Receipt = {
    id: 'bar',
    name: 'Bar',
    items: [
      { id: 'beer', name: 'IPA', qty: 3, priceCents: 2100, flag: null, assignment: { mode: 'units', units: [['me'], ['alex'], ['alex']] } },
      { id: 'fries', name: 'Fries', qty: 1, priceCents: 899, flag: null, assignment: who('me', 'alex', 'sam') },
    ],
    totals: { subtotalCents: 2999, taxCents: 233, tipCents: null, totalCents: 3232 },
    tip: { mode: 'fixed', percent: 20, fixedCents: 600 },
    rawLines: [],
    paidBy: 'alex',
  };

  it('adds each receipt to the same people and still sums to the cent', () => {
    const r = computeSplit(split(taqueriaReceipt(), bar));
    expect(r.receipts.map((x) => x.total)).toEqual([10407, 3832]);
    expect(r.total).toBe(10407 + 3832);
    expect(sum(r.people.map((p) => p.total))).toBe(r.total);
    for (const rec of r.receipts) expect(sum(rec.people.map((p) => p.total))).toBe(rec.total);
    // Each person's total is their taqueria share plus their bar share.
    r.people.forEach((p, i) => expect(p.total).toBe(r.receipts[0].people[i].total + r.receipts[1].people[i].total));
  });

  it("shares each receipt's tax and tip only among the people on that receipt", () => {
    const r = computeSplit(split(taqueriaReceipt(), bar));
    const jordanAtBar = r.receipts[1].people[3];
    expect(jordanAtBar).toMatchObject({ subtotal: 0, tax: 0, tip: 0, total: 0 });
    expect(r.people[3].total).toBe(2094); // only the taqueria share
  });

  it('settles receipts paid by different people with at most n - 1 payments', () => {
    const r = computeSplit(split(taqueriaReceipt(), bar));
    expect(r.people.map((p) => p.paid)).toEqual([10407, 3832, 0, 0]);
    expect(r.transfers.length).toBeLessThanOrEqual(PEOPLE.length - 1);
    // After the payments everyone is square.
    const balance = new Map(r.people.map((p) => [p.personId, p.net]));
    for (const t of r.transfers) {
      expect(t.cents).toBeGreaterThan(0);
      balance.set(t.from, balance.get(t.from)! + t.cents);
      balance.set(t.to, balance.get(t.to)! - t.cents);
    }
    expect([...balance.values()]).toEqual([0, 0, 0, 0]);
  });

  it('collects unassigned items from every receipt', () => {
    const b = structuredClone(bar);
    setAssignment(b, 'fries', who());
    const r = computeSplit(split(taqueriaReceipt(), b));
    expect(r.unassigned.itemIds).toEqual(['fries']);
    expect(sum(r.people.map((p) => p.total)) + r.unassigned.total).toBe(r.total);
  });
});

describe('settle', () => {
  it('pays the biggest debts first', () => {
    expect(settle(['me', 'alex', 'sam', 'jordan'], [6477, -1648, -1546, -3283])).toEqual([
      { from: 'jordan', to: 'me', cents: 3283 },
      { from: 'alex', to: 'me', cents: 1648 },
      { from: 'sam', to: 'me', cents: 1546 },
    ]);
  });

  it('splits one debt across two people who are owed', () => {
    expect(settle(['a', 'b', 'c'], [500, 300, -800])).toEqual([
      { from: 'c', to: 'a', cents: 500 },
      { from: 'c', to: 'b', cents: 300 },
    ]);
  });

  it('leaves money for unassigned items with whoever paid', () => {
    expect(settle(['a', 'b'], [1000, -600])).toEqual([{ from: 'b', to: 'a', cents: 600 }]);
  });

  it('needs no payments when everyone paid their own share', () => {
    expect(settle(['a', 'b'], [0, 0])).toEqual([]);
  });
});

describe('who pays whom', () => {
  it('has everyone else pay the one person who paid', () => {
    const r = computeSplit(taqueria());
    expect(r.people.map((p) => p.paid)).toEqual([10407, 0, 0, 0]);
    expect(r.transfers).toEqual([
      { from: 'alex', to: 'me', cents: 3415 },
      { from: 'jordan', to: 'me', cents: 2094 },
      { from: 'sam', to: 'me', cents: 1257 },
    ]);
  });

  it('falls back to the first person when the payer was removed', () => {
    expect(computeSplit(taqueria({ paidBy: 'ghost' })).people[0].paid).toBe(10407);
  });
});

describe('parseMoney', () => {
  it.each([
    ['12.50', 1250],
    ['$12.5', 1250],
    ['12', 1200],
    ['.99', 99],
    ['-3.00', -300],
    ['', null],
    ['abc', null],
    ['1.234', null],
  ])('%s -> %s', (text, cents) => expect(parseMoney(text)).toBe(cents));
});
