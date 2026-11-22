import type { Assignment, Item, Person } from '../types';
import { editReceipt, type ScreenProps } from './props';
import { Avatar, BottomBar, TopBar, primaryBtn, sectionLabel } from '../components/ui';
import { allItems, allocate, computeSplit, isAssigned, normalizeAssignment } from '../lib/split';
import { formatMoney } from '../lib/money';
import { initials } from '../lib/util';

function toggle(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

function Chips({
  people,
  labels,
  selected,
  onToggle,
}: {
  people: Person[];
  labels: string[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <>
      {people.map((p, i) => {
        const on = selected.includes(p.id);
        return (
          <button
            key={p.id}
            type="button"
            aria-label={p.name}
            aria-pressed={on}
            title={p.name}
            onClick={() => onToggle(p.id)}
            className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Avatar label={labels[i]} color={p.color} size={44} on={on} />
          </button>
        );
      })}
    </>
  );
}

function caption(ids: string[], people: Person[], cents: number): string {
  if (ids.length === 0) return 'Tap who had it';
  if (ids.length === 1) return people.find((p) => p.id === ids[0])?.name ?? '';
  const parts = allocate(cents, ids.map(() => 1));
  const each = parts[0] === parts[parts.length - 1] ? `${formatMoney(parts[0])} each` : `~${formatMoney(parts[0])} each`;
  return ids.length === people.length ? `Everyone · ${each}` : each;
}

export default function Assign({ split, go, back, update }: ScreenProps) {
  const { people, receipts } = split;
  const labels = initials(people.map((p) => p.name));
  const validIds = new Set(people.map((p) => p.id));
  const result = computeSplit(split);
  const assignmentOf = (item: Item) => normalizeAssignment(item, validIds);
  const unassigned = allItems(split).filter((i) => !isAssigned(assignmentOf(i))).length;

  return (
    <>
      <TopBar title="Who had what?" step="assign" onBack={back}>
        <div className={people.length <= 4 ? 'grid grid-cols-4 gap-1 border-t border-line px-3 py-2.5' : 'flex gap-1 overflow-x-auto border-t border-line px-3 py-2.5'}>
          {people.map((p, i) => (
            <div key={p.id} className="flex min-w-[72px] flex-col items-center gap-0.5">
              <Avatar label={labels[i]} color={p.color} size={26} />
              <span className="max-w-full truncate text-xs text-muted">{p.name}</span>
              <span className="font-mono text-sm font-semibold tabular">{formatMoney(result.people[i].subtotal)}</span>
            </div>
          ))}
        </div>
      </TopBar>

      <main className="flex flex-col gap-2.5 px-4 pt-3.5 pb-4">
        {receipts.map((receipt) => {
          const setAssignment = (itemId: string, a: Assignment) =>
            editReceipt(update, receipt.id, (r) => ({ ...r, items: r.items.map((i) => (i.id === itemId ? { ...i, assignment: a } : i)) }));
          return (
            <div key={receipt.id} className="flex flex-col gap-2.5">
              {receipts.length > 1 && <h2 className={`px-1 pt-2 ${sectionLabel}`}>{receipt.name || 'Receipt'}</h2>}
              {receipt.items.map((item) => {
                const a = assignmentOf(item);
                const price = item.priceCents ?? 0;
                const done = isAssigned(a);
                return (
                  <section key={item.id} className={`flex flex-col gap-2 rounded-[14px] border bg-white p-3 ${done ? 'border-line' : 'border-[#E3A65C]'}`}>
                    <div className="flex items-baseline gap-2">
                      {item.qty > 1 && <span className="font-mono text-sm text-muted">{item.qty}×</span>}
                      <span className="flex-1 text-base font-semibold">{item.name || 'Item'}</span>
                      <span className="font-mono text-[15px] font-medium tabular">{formatMoney(price)}</span>
                    </div>

                    {a.mode === 'units' ? (
                      a.units.map((ids, u) => {
                        const unitCents = allocate(price, a.units.map(() => 1))[u];
                        return (
                          <div key={u} className="flex flex-wrap items-center gap-1.5">
                            <span className="w-[84px] text-[13px] whitespace-nowrap text-muted">
                              #{u + 1} <span className="font-mono tabular">{formatMoney(unitCents)}</span>
                            </span>
                            <Chips
                              people={people}
                              labels={labels}
                              selected={ids}
                              onToggle={(id) => setAssignment(item.id, { mode: 'units', units: a.units.map((x, k) => (k === u ? toggle(x, id) : x)) })}
                            />
                            {ids.length > 1 && <span className="ml-auto text-[13px] text-muted">{caption(ids, people, unitCents)}</span>}
                          </div>
                        );
                      })
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Chips people={people} labels={labels} selected={a.people} onToggle={(id) => setAssignment(item.id, { mode: 'whole', people: toggle(a.people, id) })} />
                        {people.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setAssignment(item.id, { mode: 'whole', people: a.people.length === people.length ? [] : people.map((p) => p.id) })}
                            className="h-11 px-2.5 text-[13px] font-medium text-accent hover:text-accent-dark"
                          >
                            {a.people.length === people.length ? 'None' : 'All'}
                          </button>
                        )}
                        <span className={`ml-auto text-right text-[13px] ${a.people.length === 0 ? 'text-warn' : 'text-muted'}`}>{caption(a.people, people, price)}</span>
                      </div>
                    )}

                    {item.qty > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setAssignment(
                            item.id,
                            a.mode === 'units'
                              ? { mode: 'whole', people: [...new Set(a.units.flat())] }
                              : { mode: 'units', units: Array.from({ length: item.qty }, () => [...a.people]) },
                          )
                        }
                        className="self-start py-1.5 text-[13px] font-medium text-accent hover:text-accent-dark"
                      >
                        {a.mode === 'units'
                          ? 'Assign as one item'
                          : `Split by unit (${item.qty} × ${formatMoney(allocate(price, Array(item.qty).fill(1))[0])})`}
                      </button>
                    )}
                  </section>
                );
              })}
            </div>
          );
        })}
      </main>

      <BottomBar>
        <p role="status" className={`text-center text-[13px] font-medium ${unassigned ? 'text-warn' : 'text-ok'}`}>
          {unassigned === 0 ? 'All items assigned' : `${unassigned} ${unassigned === 1 ? 'item still needs' : 'items still need'} someone`}
        </p>
        <button type="button" className={primaryBtn} onClick={() => go('tip')}>
          Continue
        </button>
      </BottomBar>
    </>
  );
}
