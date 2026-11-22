import { describe, expect, it } from 'vitest';
import { validateSplit } from './storage';

const v1 = {
  version: 1,
  id: 'old',
  name: 'Taqueria',
  date: '2026-10-30',
  people: [
    { id: 'me', name: 'Me', color: '#2557D6' },
    { id: 'alex', name: 'Alex', color: '#C2560C' },
  ],
  items: [
    { id: 'tacos', name: 'Tacos', qty: 2, priceCents: 1500, flag: null },
    { id: 'marg', name: 'Margarita', qty: 2, priceCents: 2200, flag: null },
  ],
  assignments: {
    tacos: { mode: 'whole', people: ['me', 'alex'] },
    marg: { mode: 'units', units: [['me'], ['alex']] },
  },
  receipt: { subtotalCents: 3700, taxCents: 330, tipCents: 500, totalCents: 4530 },
  tip: { mode: 'receipt', percent: 18, fixedCents: 0 },
  rawLines: ['TACOS 15.00'],
};

describe('validateSplit', () => {
  it('limits quantity and tip percent from a saved file to what the UI allows', () => {
    const s = validateSplit({
      version: 2,
      people: [],
      receipts: [
        {
          items: [
            { id: 'a', name: 'Huge', qty: 1e9, priceCents: 100 },
            { id: 'b', name: 'Zero', qty: 0, priceCents: 100 },
          ],
          tip: { mode: 'pre', percent: 5000 },
        },
        { items: [], tip: { percent: -5 } },
      ],
    });
    expect(s.receipts[0].items.map((i) => i.qty)).toEqual([99, 1]);
    expect(s.receipts[0].tip.percent).toBe(100);
    expect(s.receipts[1].tip.percent).toBe(0);
  });

  it('opens a version 1 file as a split with one receipt', () => {
    const s = validateSplit(v1);
    expect(s).toMatchObject({ version: 2, id: 'old', name: 'Taqueria', date: '2026-10-30' });
    expect(s.people.map((p) => p.name)).toEqual(['Me', 'Alex']);
    expect(s.receipts).toHaveLength(1);
    const [r] = s.receipts;
    expect(r.name).toBe('Taqueria');
    expect(r.totals).toEqual(v1.receipt);
    expect(r.tip).toEqual(v1.tip);
    expect(r.rawLines).toEqual(['TACOS 15.00']);
    expect(r.items.map((i) => i.assignment)).toEqual([v1.assignments.tacos, v1.assignments.marg]);
  });

  it('keeps who paid each receipt, and treats a missing payer as the first person', () => {
    const s = validateSplit({ version: 2, people: v1.people, receipts: [{ items: [], paidBy: 'alex' }, { items: [] }] });
    expect(s.receipts.map((r) => r.paidBy)).toEqual(['alex', '']);
    expect(validateSplit(v1).receipts[0].paidBy).toBe('');
  });

  it('keeps a version 2 split unchanged through a save and reopen', () => {
    const s = validateSplit(v1);
    expect(validateSplit(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it('rejects files that are not splits', () => {
    expect(() => validateSplit({ version: 2, people: [] })).toThrow();
    expect(() => validateSplit({ version: 2, people: [], receipts: [] })).toThrow();
    expect(() => validateSplit({ version: 3, people: [], receipts: [{}] })).toThrow();
    expect(() => validateSplit('hello')).toThrow();
  });
});
