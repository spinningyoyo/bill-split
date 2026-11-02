import { useEffect, useRef, useState } from 'react';
import type { Split } from '../types';
import type { ScreenProps } from './props';
import { Avatar, BottomBar, Icon, Toast, TopBar, card, primaryBtn, secondaryBtn } from '../components/ui';
import { computeSplit, type SplitResult } from '../lib/split';
import { formatMoney } from '../lib/money';
import { copyText, formatDate, initials } from '../lib/util';
import { downloadSplit, saveRecent } from '../lib/storage';

export function summaryText(split: Split, r: SplitResult): string {
  const lines = [`${split.name} · ${formatDate(split.date)}`];
  split.people.forEach((p, i) => lines.push(`${p.name}: ${formatMoney(r.people[i].total)}`));
  if (r.unassigned.itemIds.length) lines.push(`Unassigned: ${formatMoney(r.unassigned.total)}`);
  lines.push(`Total ${formatMoney(r.total)} (tax ${formatMoney(r.tax)}, tip ${formatMoney(r.tip)})`);
  return lines.join('\n');
}

export default function Summary({ split, go, back, update, finish }: ScreenProps) {
  const r = computeSplit(split);
  const labels = initials(split.people.map((p) => p.name));
  const [open, setOpen] = useState<string | null>(split.people[0]?.id ?? null);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  const flash = (msg: string) => {
    setToast(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 2000);
  };

  return (
    <>
      <TopBar title="Who owes what" step="summary" onBack={back} />
      <main className="flex flex-col gap-3 p-4">
        <section className="flex flex-col gap-2.5 px-1 pt-1 pb-1.5">
          <div className="flex items-center gap-2">
            <label htmlFor="split-name" className="sr-only">
              Split name
            </label>
            <input
              id="split-name"
              value={split.name}
              onChange={(e) => update((s) => ({ ...s, name: e.target.value }))}
              className="-ml-2 h-11 min-w-0 flex-1 rounded-[10px] border border-transparent bg-transparent px-2 text-xl font-bold hover:border-line focus:border-accent focus:bg-white focus:outline-none"
            />
            <label htmlFor="split-date" className="sr-only">
              Date
            </label>
            <input
              id="split-date"
              type="date"
              value={split.date}
              onChange={(e) => e.target.value && update((s) => ({ ...s, date: e.target.value }))}
              className="h-11 rounded-[10px] bg-transparent text-[13px] text-muted"
            />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted">Bill total</span>
            <span className="font-mono text-[30px] font-semibold tracking-tight tabular">{formatMoney(r.total)}</span>
          </div>
          {r.unassigned.itemIds.length === 0 ? (
            <p className="flex items-center gap-1.5 text-[13px] text-ok">
              <Icon name="check" size={16} />
              Everyone's shares add up to the bill exactly
            </p>
          ) : (
            <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-warn-line bg-warn-bg px-3.5 py-2.5 text-sm text-warn-ink">
              <Icon name="warn" />
              <span className="flex-1">
                {formatMoney(r.unassigned.total)} of items isn't assigned to anyone yet.
              </span>
              <button type="button" onClick={() => go('assign')} className="-my-2.5 -mr-2 min-h-11 min-w-11 px-2 font-semibold underline">
                Fix
              </button>
            </div>
          )}
        </section>

        {split.people.map((p, i) => {
          const share = r.people[i];
          const isOpen = open === p.id;
          return (
            <section key={p.id} className={`${card} overflow-hidden`}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : p.id)}
                className="flex w-full items-center gap-3 px-3.5 py-3 text-left hover:bg-ground/60"
              >
                <Avatar label={labels[i]} color={p.color} size={38} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-base font-semibold">{p.name}</span>
                  <span className="text-xs text-muted">
                    {formatMoney(share.subtotal)} items · {formatMoney(share.tax)} tax · {formatMoney(share.tip)} tip
                  </span>
                </span>
                <span className="font-mono text-lg font-semibold tabular">{formatMoney(share.total)}</span>
                <Icon name="chevronDown" size={18} className={`text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (
                <div className="flex flex-col gap-1 border-t border-line py-2 pr-3.5 pl-16">
                  {share.lines.length === 0 && <p className="text-sm text-muted">Nothing assigned.</p>}
                  {share.lines.map((l, k) => (
                    <div key={k} className="flex justify-between gap-2 text-sm">
                      <span>{l.label}</span>
                      <span className="font-mono tabular">{formatMoney(l.cents)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between gap-2 text-sm text-muted">
                    <span>Tax share</span>
                    <span className="font-mono tabular">{formatMoney(share.tax)}</span>
                  </div>
                  <div className="flex justify-between gap-2 text-sm text-muted">
                    <span>Tip share</span>
                    <span className="font-mono tabular">{formatMoney(share.tip)}</span>
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </main>
      <Toast message={toast} />
      <BottomBar>
        <button
          type="button"
          className={primaryBtn}
          onClick={async () => flash((await copyText(summaryText(split, r))) ? 'Copied. Paste it in the group chat.' : "Couldn't copy on this device")}
        >
          <Icon name="copy" />
          Copy as text
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={secondaryBtn}
            onClick={() => {
              saveRecent(split);
              downloadSplit(split);
              flash('Saved');
            }}
          >
            <Icon name="download" size={18} />
            Save split
          </button>
          <button
            type="button"
            className={secondaryBtn}
            onClick={() => {
              saveRecent(split);
              finish();
            }}
          >
            Done
          </button>
        </div>
      </BottomBar>
    </>
  );
}
