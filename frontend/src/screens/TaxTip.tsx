import { useState } from 'react';
import type { Person, Receipt, TipMode, TipSettings } from '../types';
import type { Update } from '../App';
import { editReceipt, type ScreenProps } from './props';
import { Avatar, BottomBar, MoneyInput, TopBar, card, fieldCls, primaryBtn } from '../components/ui';
import { computeSplit, payerOf, type ReceiptResult } from '../lib/split';
import { initials } from '../lib/util';
import { formatMoney } from '../lib/money';

const MODES: { id: TipMode; label: string }[] = [
  { id: 'pre', label: '% before tax' },
  { id: 'post', label: '% after tax' },
  { id: 'fixed', label: 'Fixed amount' },
  { id: 'receipt', label: 'On receipt' },
];
const PRESETS = [15, 18, 20, 22];

function PaidBy({ receipt, people, onPick }: { receipt: Receipt; people: Person[]; onPick: (id: string) => void }) {
  const payer = payerOf(receipt, people);
  const labels = initials(people.map((p) => p.name));
  return (
    <section className={`${card} flex flex-col gap-2.5 p-3.5`}>
      <h3 className="text-base font-semibold">Paid by</h3>
      <div role="group" aria-label={`Who paid ${receipt.name}`} className="flex flex-wrap gap-2">
        {people.map((p, i) => {
          const on = p.id === payer;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(p.id)}
              className={`flex h-11 items-center gap-2 rounded-full border-[1.5px] pr-3.5 pl-1.5 text-[15px] ${on ? 'border-accent bg-accent-soft font-semibold text-ink' : 'border-field bg-white font-medium text-body hover:bg-ground'}`}
            >
              <Avatar label={labels[i]} color={p.color} size={30} />
              {p.name}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ReceiptTaxTip({
  receipt,
  result,
  title,
  people,
  update,
}: {
  receipt: Receipt;
  result: ReceiptResult;
  title: string | null;
  people: Person[];
  update: Update;
}) {
  const { tip, totals } = receipt;
  const [customText, setCustomText] = useState(PRESETS.includes(tip.percent) ? '' : String(tip.percent));
  const edit = (fn: (r: Receipt) => Receipt) => editReceipt(update, receipt.id, fn);
  const setTip = (patch: Partial<TipSettings>) => edit((r) => ({ ...r, tip: { ...r.tip, ...patch } }));
  const setTotals = (patch: Partial<Receipt['totals']>) => edit((r) => ({ ...r, totals: { ...r.totals, ...patch } }));
  const taxRate = result.itemsTotal > 0 ? ((totals.taxCents / result.itemsTotal) * 100).toFixed(2) : null;
  const isPct = tip.mode === 'pre' || tip.mode === 'post';
  const base = tip.mode === 'pre' ? result.itemsTotal : result.itemsTotal + totals.taxCents;
  const note = isPct ? `${tip.percent}% of ${formatMoney(base)}` : tip.mode === 'fixed' ? 'Fixed tip' : 'Tip from the receipt';
  const id = (name: string) => `${name}-${receipt.id}`;

  return (
    <div className="flex flex-col gap-3">
      {title && <h2 className="px-1 pt-1 text-lg font-bold">{title}</h2>}
      {people.length > 1 && <PaidBy receipt={receipt} people={people} onPick={(id) => edit((r) => ({ ...r, paidBy: id }))} />}
      <section className={`${card} p-3.5`}>
        <label htmlFor={id('tax')} className="flex items-center gap-2.5">
          <span className="flex flex-1 flex-col gap-0.5">
            <span className="text-base font-semibold">Tax</span>
            <span className="text-[13px] text-muted">{taxRate ? `${taxRate}% of the items` : 'From the receipt'}</span>
          </span>
          <MoneyInput id={id('tax')} cents={totals.taxCents} onChange={(c) => setTotals({ taxCents: c ?? 0 })} className="w-24" />
        </label>
      </section>

      <section className={`${card} flex flex-col gap-3.5 p-3.5`}>
        <h3 className="text-base font-semibold">Tip</h3>
        <div role="group" aria-label="How to tip" className="grid grid-cols-2 gap-1.5 rounded-xl bg-well p-1">
          {MODES.map((m) => {
            const on = tip.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                onClick={() => setTip({ mode: m.id })}
                className={`h-11 rounded-[9px] text-sm ${on ? 'bg-white font-semibold text-ink shadow-sm' : 'font-medium text-body hover:bg-white/50'}`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {isPct && (
          <>
            <div className="grid grid-cols-4 gap-2">
              {PRESETS.map((p) => {
                const on = tip.percent === p;
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setTip({ percent: p });
                      setCustomText('');
                    }}
                    className={`h-12 rounded-[10px] border-[1.5px] font-mono text-[15px] font-semibold ${on ? 'border-accent bg-accent text-white' : 'border-field bg-white text-ink hover:bg-ground'}`}
                  >
                    {p}%
                  </button>
                );
              })}
            </div>
            <label htmlFor={id('custom-pct')} className="flex items-center gap-2.5 text-sm text-muted">
              <span className="flex-1">Custom %</span>
              <input
                id={id('custom-pct')}
                inputMode="decimal"
                placeholder="%"
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value);
                  const n = parseFloat(e.target.value);
                  if (Number.isFinite(n) && n >= 0 && n <= 100) setTip({ percent: n });
                }}
                className={`${fieldCls} w-20 text-right font-mono`}
              />
            </label>
          </>
        )}
        {tip.mode === 'fixed' && (
          <label htmlFor={id('fixed-tip')} className="flex items-center gap-2.5 text-sm text-muted">
            <span className="flex-1">Tip amount</span>
            <MoneyInput id={id('fixed-tip')} cents={tip.fixedCents} onChange={(c) => setTip({ fixedCents: c ?? 0 })} className="w-24" />
          </label>
        )}
        {tip.mode === 'receipt' && (
          <label htmlFor={id('receipt-tip')} className="flex items-center gap-2.5 text-sm text-muted">
            <span className="flex-1">{totals.tipCents === null ? 'No tip line was found. Enter it if there is one.' : 'Tip or gratuity on the receipt'}</span>
            <MoneyInput id={id('receipt-tip')} cents={totals.tipCents} placeholder="0.00" onChange={(c) => setTotals({ tipCents: c })} className="w-24" />
          </label>
        )}

        <div className="flex items-baseline gap-2 border-t border-line pt-3">
          <span className="flex-1 text-sm text-muted">{note}</span>
          <span className="font-mono text-xl font-semibold tabular">{formatMoney(result.tip)}</span>
        </div>
      </section>
    </div>
  );
}

export default function TaxTip({ split, go, back, update }: ScreenProps) {
  const result = computeSplit(split);
  const multiple = split.receipts.length > 1;
  const example = split.people.length > 1 && result.itemsTotal > 0 ? split.people[1] : null;
  const examplePct = example && !multiple ? Math.round((result.people[1].subtotal / result.itemsTotal) * 100) : 0;

  return (
    <>
      <TopBar title="Tax & tip" step="tip" onBack={back} />
      <main className="flex flex-col gap-4 px-4 py-[18px]">
        {split.receipts.map((r, i) => (
          <ReceiptTaxTip key={r.id} receipt={r} result={result.receipts[i]} title={multiple ? r.name || 'Receipt' : null} people={split.people} update={update} />
        ))}

        <p className="px-1 text-[13px] leading-normal text-muted">
          {multiple
            ? "Each receipt's tax and tip are shared in proportion to what each person ordered on that receipt."
            : 'Tax and tip are shared in proportion to what each person ordered.'}
          {example && !multiple && ` ${example.name}'s items are ${examplePct}% of the bill, so ${example.name} pays ${examplePct}% of the tax and tip.`}
        </p>

        <section className={`${card} flex flex-col px-3.5 py-2`}>
          {[
            ['Items', result.itemsTotal],
            ['Tax', result.tax],
            ['Tip', result.tip],
          ].map(([label, cents]) => (
            <div key={label} className="flex justify-between py-1.5 text-[15px] text-body">
              <span>{label}</span>
              <span className="font-mono tabular">{formatMoney(cents as number)}</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between border-t border-line pt-2.5 pb-1.5 text-[17px] font-bold">
            <span>{multiple ? `Total, ${split.receipts.length} receipts` : 'Total'}</span>
            <span className="font-mono tabular">{formatMoney(result.total)}</span>
          </div>
        </section>
      </main>
      <BottomBar>
        <button type="button" className={primaryBtn} onClick={() => go('summary')}>
          See who owes what
        </button>
      </BottomBar>
    </>
  );
}
