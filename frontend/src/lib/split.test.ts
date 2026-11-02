import { describe, expect, it } from 'vitest';
import type { Split } from '../types';
import { allocate, computeSplit } from './split';
import { parseMoney } from './money';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function taqueria(overrides: Partial<Split> = {}): Split {
  return {
    version: 1,
    id: 's1',
    name: 'Taqueria',
    date: '2026-10-30',
    people: [
      { id: 'me', name: 'Me', color: '#000' },
      { id: 'alex', name: 'Alex', color: '#000' },
      { id: 'sam', name: 'Sam', color: '#000' },
      { id: 'jordan', name: 'Jordan', color: '#000' },
    ],
    items: [
      { id: 'tacos', name: 'Carnitas Tacos', qty: 2, priceCents: 1500, flag: null },
      { id: 'burrito', name: 'Chicken Burrito', qty: 1, priceCents: 1325, flag: null },
      { id: 'guac', name: 'Guacamole & Chips', qty: 1, priceCents: 900, flag: null },
      { id: 'horchata', name: 'Horchata', qty: 1, priceCents: 450, flag: null },
      { id: 'marg', name: 'Margarita', qty: 3, priceCents: 3300, flag: null },
      { id: 'elote', name: 'Elote', qty: 1, priceCents: 600, flag: null },
    ],
    assignments: {
      tacos: { mode: 'whole', people: ['me'] },
      burrito: { mode: 'whole', people: ['alex'] },
      guac: { mode: 'whole', people: ['me', 'alex', 'sam', 'jordan'] },
      horchata: { mode: 'whole', people: ['sam'] },
      marg: { mode: 'units', units: [['me'], ['alex'], ['jordan']] },
      elote: { mode: 'whole', people: ['sam', 'jordan'] },
    },
    receipt: { subtotalCents: 8075, taxCents: 717, tipCents: null, totalCents: 8792 },
    tip: { mode: 'pre', percent: 20, fixedCents: 0 },
    rawLines: [],
    ...overrides,
  };
}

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
    const me = computeSplit(taqueria()).people[0];
    expect(me.lines.map((l) => l.label)).toEqual(['2× Carnitas Tacos', 'Guacamole & Chips · ¼', 'Margarita #1']);
  });

  it('supports every tip mode', () => {
    const tip = (t: Split['tip'], tipOnReceipt: number | null = null) =>
      computeSplit(taqueria({ tip: t, receipt: { ...taqueria().receipt, tipCents: tipOnReceipt } })).tip;
    expect(tip({ mode: 'pre', percent: 18, fixedCents: 0 })).toBe(1454); // 18% of 80.75 = 14.535
    expect(tip({ mode: 'post', percent: 20, fixedCents: 0 })).toBe(1758); // 20% of 87.92
    expect(tip({ mode: 'fixed', percent: 20, fixedCents: 1500 })).toBe(1500);
    expect(tip({ mode: 'receipt', percent: 20, fixedCents: 0 }, 1200)).toBe(1200);
    expect(tip({ mode: 'receipt', percent: 20, fixedCents: 0 })).toBe(0);
  });

  it('keeps unassigned food (and its tax and tip) separate so nothing is silently dropped', () => {
    const s = taqueria();
    s.assignments.elote = { mode: 'whole', people: [] };
    const r = computeSplit(s);
    expect(r.unassigned.itemIds).toEqual(['elote']);
    expect(r.unassigned.subtotal).toBe(600);
    expect(sum(r.people.map((p) => p.total)) + r.unassigned.total).toBe(r.total);
  });

  it('ignores people who were removed and fixes unit slots when qty changes', () => {
    const s = taqueria();
    s.people = s.people.filter((p) => p.id !== 'jordan');
    s.items = s.items.map((i) => (i.id === 'marg' ? { ...i, qty: 2, priceCents: 2200 } : i));
    const r = computeSplit(s);
    expect(r.unassigned.itemIds).toEqual([]); // marg is now 2 units: me, alex
    expect(sum(r.people.map((p) => p.total))).toBe(r.total);
    expect(r.people.find((p) => p.personId === 'sam')!.lines.map((l) => l.label)).toContain('Elote');
  });

  it('handles discounts', () => {
    const s = taqueria();
    s.items.push({ id: 'disc', name: 'Happy hour', qty: 1, priceCents: -400, flag: null });
    s.assignments.disc = { mode: 'whole', people: ['me', 'alex', 'sam', 'jordan'] };
    const r = computeSplit(s);
    expect(r.itemsTotal).toBe(7675);
    expect(sum(r.people.map((p) => p.total))).toBe(r.total);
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
