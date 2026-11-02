import { describe, expect, it } from 'vitest';
import { validateSplit } from './storage';

describe('validateSplit', () => {
  it('limits quantity and tip percent from a saved file to what the UI allows', () => {
    const s = validateSplit({
      version: 1,
      items: [
        { id: 'a', name: 'Huge', qty: 1e9, priceCents: 100 },
        { id: 'b', name: 'Zero', qty: 0, priceCents: 100 },
      ],
      people: [],
      tip: { mode: 'pre', percent: 5000 },
    });
    expect(s.items.map((i) => i.qty)).toEqual([99, 1]);
    expect(s.tip.percent).toBe(100);
    expect(validateSplit({ version: 1, items: [], people: [], tip: { percent: -5 } }).tip.percent).toBe(0);
  });
});
