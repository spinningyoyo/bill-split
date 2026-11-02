import { useState } from 'react';
import type { TipMode, TipSettings } from '../types';
import type { ScreenProps } from './props';
import { BottomBar, MoneyInput, TopBar, card, fieldCls, primaryBtn } from '../components/ui';
import { computeSplit } from '../lib/split';
import { formatMoney } from '../lib/money';

const MODES: { id: TipMode; label: string }[] = [
  { id: 'pre', label: '% before tax' },
  { id: 'post', label: '% after tax' },
  { id: 'fixed', label: 'Fixed amount' },
  { id: 'receipt', label: 'On receipt' },
];
const PRESETS = [15, 18, 20, 22];

export default function TaxTip({ split, go, back, update }: ScreenProps) {
  const { tip, receipt } = split;
  const result = computeSplit(split);
  const [customText, setCustomText] = useState(PRESETS.includes(tip.percent) ? '' : String(tip.percent));

  const setTip = (patch: Partial<TipSettings>) => update((s) => ({ ...s, tip: { ...s.tip, ...patch } }));
  const taxRate = result.itemsTotal > 0 ? ((receipt.taxCents / result.itemsTotal) * 100).toFixed(2) : null;
  const isPct = tip.mode === 'pre' || tip.mode === 'post';
  const base = tip.mode === 'pre' ? result.itemsTotal : result.itemsTotal + receipt.taxCents;
  const note = isPct ? `${tip.percent}% of ${formatMoney(base)}` : tip.mode === 'fixed' ? 'Fixed tip' : 'Tip from the receipt';

  const example = split.people.length > 1 && result.itemsTotal > 0 ? split.people[1] : null;
  const examplePct = example ? Math.round((result.people[1].subtotal / result.itemsTotal) * 100) : 0;

  return (
    <>
      <TopBar title="Tax & tip" step="tip" onBack={back} />
      <main className="flex flex-col gap-4 px-4 py-[18px]">
        <section className={`${card} p-3.5`}>
          <label htmlFor="tax" className="flex items-center gap-2.5">
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="text-base font-semibold">Tax</span>
              <span className="text-[13px] text-muted">{taxRate ? `${taxRate}% of the items` : 'From the receipt'}</span>
            </span>
            <MoneyInput id="tax" cents={receipt.taxCents} onChange={(c) => update((s) => ({ ...s, receipt: { ...s.receipt, taxCents: c ?? 0 } }))} className="w-24" />
          </label>
        </section>

        <section className={`${card} flex flex-col gap-3.5 p-3.5`}>
          <h2 className="text-base font-semibold">Tip</h2>
          <div role="group" aria-label="How to tip" className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#EEF0F4] p-1">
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
              <label htmlFor="custom-pct" className="flex items-center gap-2.5 text-sm text-muted">
                <span className="flex-1">Custom %</span>
                <input
                  id="custom-pct"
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
            <label htmlFor="fixed-tip" className="flex items-center gap-2.5 text-sm text-muted">
              <span className="flex-1">Tip amount</span>
              <MoneyInput id="fixed-tip" cents={tip.fixedCents} onChange={(c) => setTip({ fixedCents: c ?? 0 })} className="w-24" />
            </label>
          )}
          {tip.mode === 'receipt' && (
            <label htmlFor="receipt-tip" className="flex items-center gap-2.5 text-sm text-muted">
              <span className="flex-1">{receipt.tipCents === null ? 'No tip line was found. Enter it if there is one.' : 'Tip or gratuity on the receipt'}</span>
              <MoneyInput
                id="receipt-tip"
                cents={receipt.tipCents}
                placeholder="0.00"
                onChange={(c) => update((s) => ({ ...s, receipt: { ...s.receipt, tipCents: c } }))}
                className="w-24"
              />
            </label>
          )}

          <div className="flex items-baseline gap-2 border-t border-line pt-3">
            <span className="flex-1 text-sm text-muted">{note}</span>
            <span className="font-mono text-xl font-semibold tabular">{formatMoney(result.tip)}</span>
          </div>
        </section>

        <p className="px-1 text-[13px] leading-normal text-muted">
          Tax and tip are shared in proportion to what each person ordered.
          {example && ` ${example.name}'s items are ${examplePct}% of the bill, so ${example.name} pays ${examplePct}% of the tax and tip.`}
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
            <span>Total</span>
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
