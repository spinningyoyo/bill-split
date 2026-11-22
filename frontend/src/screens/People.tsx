import { useState } from 'react';
import type { Split } from '../types';
import type { ScreenProps } from './props';
import { Avatar, BottomBar, Icon, TopBar, card, fieldCls, primaryBtn, sectionLabel } from '../components/ui';
import { recentNames } from '../lib/storage';
import { PERSON_COLORS, initials, newId } from '../lib/util';

function withoutPerson(s: Split, id: string): Split {
  const drop = (ids: string[]) => ids.filter((p) => p !== id);
  const receipts = s.receipts.map((r) => ({
    ...r,
    items: r.items.map((i) => ({
      ...i,
      assignment: i.assignment.mode === 'units' ? { mode: 'units' as const, units: i.assignment.units.map(drop) } : { mode: 'whole' as const, people: drop(i.assignment.people) },
    })),
  }));
  return { ...s, people: s.people.filter((p) => p.id !== id), receipts };
}

export default function People({ split, go, back, update }: ScreenProps) {
  const [name, setName] = useState('');
  const { people } = split;
  const labels = initials(people.map((p) => p.name));
  const taken = new Set(people.map((p) => p.name.toLowerCase()));
  const suggestions = recentNames().filter((n) => !taken.has(n.toLowerCase())).slice(0, 8);

  const add = (raw: string) => {
    const n = raw.trim();
    if (!n || taken.has(n.toLowerCase())) return;
    update((s) => {
      const used = new Set(s.people.map((p) => p.color));
      const color = PERSON_COLORS.find((c) => !used.has(c)) ?? PERSON_COLORS[s.people.length % PERSON_COLORS.length];
      return { ...s, people: [...s.people, { id: newId(), name: n, color }] };
    });
  };

  return (
    <>
      <TopBar title="Who's splitting?" step="people" onBack={back} />
      <main className="flex flex-col gap-5 px-4 py-5">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add(name);
            setName('');
          }}
        >
          <label htmlFor="new-name" className="sr-only">
            Name
          </label>
          <input
            id="new-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Add a name"
            autoComplete="off"
            enterKeyHint="done"
            className={`${fieldCls} h-12 min-w-0 flex-1 rounded-xl px-3.5`}
          />
          <button type="submit" className="h-12 rounded-xl bg-ink px-5 text-[15px] font-semibold text-white disabled:opacity-40" disabled={!name.trim()}>
            Add
          </button>
        </form>
        {name.trim() && taken.has(name.trim().toLowerCase()) && <p className="-mt-3 text-[13px] text-warn">That name is already on the list.</p>}

        <section className="flex flex-col gap-2.5">
          <h2 className={sectionLabel}>
            {people.length} {people.length === 1 ? 'person' : 'people'}
          </h2>
          <ul className={`${card} divide-y divide-line overflow-hidden`}>
            {people.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3 py-2 pr-1.5 pl-3.5">
                <Avatar label={labels[i]} color={p.color} />
                <input
                  aria-label={`Name for person ${i + 1}`}
                  value={p.name}
                  onChange={(e) => update((s) => ({ ...s, people: s.people.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)) }))}
                  className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-2 text-base font-medium focus:bg-ground focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={`Remove ${p.name}`}
                  onClick={() => update((s) => withoutPerson(s, p.id))}
                  className="flex size-11 items-center justify-center text-muted hover:text-ink"
                >
                  <Icon name="close" size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>

        {suggestions.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h2 className={sectionLabel}>From past splits</h2>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => add(n)}
                  className="flex h-11 items-center gap-1.5 rounded-full border border-field bg-white pr-4 pl-3 text-[15px] hover:bg-ground"
                >
                  <Icon name="plus" size={16} />
                  {n}
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
      <BottomBar>
        <button type="button" className={primaryBtn} disabled={people.length === 0} onClick={() => go('assign')}>
          Continue
        </button>
      </BottomBar>
    </>
  );
}
