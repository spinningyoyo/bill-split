import { useEffect, useState } from 'react';
import type { Item, ReceiptTotals } from '../types';
import type { ScreenProps } from './props';
import { Banner, BottomBar, Icon, MoneyInput, TopBar, card, fieldCls, primaryBtn, sectionLabel } from '../components/ui';
import { formatMoney } from '../lib/money';
import { newId } from '../lib/util';

function QtyInput({ qty, onChange }: { qty: number; onChange: (q: number) => void }) {
  const [text, setText] = useState(String(qty));
  useEffect(() => setText(String(qty)), [qty]);
  return (
    <input
      aria-label="Quantity"
      inputMode="numeric"
      value={text}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const t = e.target.value.replace(/\D/g, '').slice(0, 2);
        setText(t);
        if (Number(t) >= 1) onChange(Number(t));
      }}
      onBlur={() => setText(String(qty))}
      className={`${fieldCls} w-11 px-0 text-center font-mono tabular`}
    />
  );
}

function checkTotals(items: Item[], r: ReceiptTotals): { tone: 'ok' | 'warn'; text: string } | null {
  if (items.length === 0) return null;
  const itemsTotal = items.reduce((a, i) => a + (i.priceCents ?? 0), 0);
  if (r.subtotalCents !== null) {
    const diff = r.subtotalCents - itemsTotal;
    if (diff !== 0)
      return {
        tone: 'warn',
        text: `Items add up to ${formatMoney(itemsTotal)}, but the receipt subtotal says ${formatMoney(r.subtotalCents)}. ${formatMoney(Math.abs(diff))} ${diff > 0 ? 'is missing' : 'too much'}.`,
      };
    // Items can match the subtotal while the tax was misread, so check the total too.
    const withTax = itemsTotal + r.taxCents;
    if (r.totalCents !== null && withTax !== r.totalCents && withTax + (r.tipCents ?? 0) !== r.totalCents)
      return {
        tone: 'warn',
        text: `Items match the subtotal, but subtotal plus tax${r.tipCents ? ' and tip' : ''} comes to ${formatMoney(withTax + (r.tipCents ?? 0))} and the receipt total says ${formatMoney(r.totalCents)}. Check the tax.`,
      };
    return { tone: 'ok', text: `Items match the receipt subtotal of ${formatMoney(itemsTotal)}.` };
  }
  if (r.totalCents !== null) {
    const withTax = itemsTotal + r.taxCents;
    if (withTax === r.totalCents || withTax + (r.tipCents ?? 0) === r.totalCents)
      return { tone: 'ok', text: `Items plus tax match the receipt total of ${formatMoney(r.totalCents)}.` };
    return {
      tone: 'warn',
      text: `Items plus tax come to ${formatMoney(withTax)}, but the receipt total says ${formatMoney(r.totalCents)}.`,
    };
  }
  return null;
}

export default function Review({ split, go, back, update }: ScreenProps) {
  const { items, receipt, rawLines } = split;
  const [newItemId, setNewItemId] = useState<string | null>(null);
  const missingPrice = items.filter((i) => i.priceCents === null).length;
  const needsLook = items.filter((i) => i.flag).length;
  const check = checkTotals(items, receipt);

  const setItem = (id: string, patch: Partial<Item>) =>
    update((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, ...patch, flag: null } : i)) }));
  const removeItem = (id: string) =>
    update((s) => {
      const assignments = { ...s.assignments };
      delete assignments[id];
      return { ...s, items: s.items.filter((i) => i.id !== id), assignments };
    });
  const addItem = () => {
    const id = newId();
    setNewItemId(id);
    update((s) => ({ ...s, items: [...s.items, { id, name: '', qty: 1, priceCents: null, flag: null }] }));
  };
  const setReceipt = (patch: Partial<ReceiptTotals>) => update((s) => ({ ...s, receipt: { ...s.receipt, ...patch } }));

  return (
    <>
      <TopBar title="Review items" step="review" onBack={back} />
      <main className="flex flex-col gap-3.5 px-4 pt-4 pb-5">
        {rawLines.length > 0 && (
          <div className={`${card} flex items-center gap-3.5 p-3`}>
            <div className="flex-1">
              <p className="text-[15px] font-semibold">
                {items.length} {items.length === 1 ? 'item' : 'items'} found
              </p>
              <p className={`text-[13px] ${needsLook ? 'text-warn' : 'text-muted'}`}>
                {needsLook ? `${needsLook} ${needsLook === 1 ? 'line needs' : 'lines need'} a look` : 'Check names and prices'}
              </p>
            </div>
            <button type="button" onClick={back} className="h-11 rounded-[10px] border border-field bg-white px-3.5 text-sm font-medium hover:bg-ground">
              Rescan
            </button>
          </div>
        )}

        {check && <Banner tone={check.tone}>{check.text}</Banner>}

        <section className={`${card} overflow-hidden`}>
          <div className={`flex gap-2 px-3 pt-2.5 pb-1.5 ${sectionLabel}`}>
            <span className="w-11">Qty</span>
            <span className="flex-1">Item</span>
            <span className="w-[88px] pr-9 text-right">Price</span>
          </div>
          {items.length === 0 && <p className="px-3 pt-2 pb-4 text-sm text-muted">No items yet. Add each line from the receipt.</p>}
          {items.map((item) => (
            <div key={item.id} className={`flex flex-col gap-1.5 py-1.5 pr-1 pl-3 ${item.flag ? 'bg-[#FFF7EB]' : ''}`}>
              <div className="flex items-center gap-2">
                <QtyInput qty={item.qty} onChange={(qty) => setItem(item.id, { qty })} />
                <input
                  aria-label="Item name"
                  value={item.name}
                  placeholder="Item name"
                  autoFocus={item.id === newItemId}
                  onChange={(e) => setItem(item.id, { name: e.target.value })}
                  className={`${fieldCls} min-w-0 flex-1`}
                />
                <MoneyInput
                  aria-label="Price"
                  cents={item.priceCents}
                  onChange={(priceCents) => setItem(item.id, { priceCents })}
                  className={`w-[88px] ${item.priceCents === null ? 'border-[#D98A2B]' : ''}`}
                />
                <button
                  type="button"
                  aria-label={`Remove ${item.name || 'item'}`}
                  onClick={() => removeItem(item.id)}
                  className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-ground hover:text-ink"
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
              {item.flag === 'no_price' && <p className="pb-1 pl-[52px] text-[13px] text-warn">Couldn't read the price. Check the receipt.</p>}
              {item.flag === 'low_confidence' && <p className="pb-1 pl-[52px] text-[13px] text-warn">Hard to read. Double-check this line.</p>}
            </div>
          ))}
          <button type="button" onClick={addItem} className="flex h-12 w-full items-center justify-center gap-1.5 border-t border-line text-[15px] font-medium text-accent hover:bg-ground">
            <Icon name="plus" size={18} />
            Add item
          </button>
        </section>

        <section className={`${card} flex flex-col px-3 pt-1.5 pb-2.5`}>
          <span className={`py-1.5 ${sectionLabel}`}>From the receipt</span>
          {(
            [
              ['Subtotal', receipt.subtotalCents, (c: number | null) => setReceipt({ subtotalCents: c }), 'none'],
              ['Tax', receipt.taxCents, (c: number | null) => setReceipt({ taxCents: c ?? 0 }), '0.00'],
              ['Tip / gratuity', receipt.tipCents, (c: number | null) => setReceipt({ tipCents: c }), 'none'],
              ['Total', receipt.totalCents, (c: number | null) => setReceipt({ totalCents: c }), 'none'],
            ] as const
          ).map(([label, cents, onChange, placeholder]) => (
            <label key={label} className="flex items-center gap-2 py-1 text-[15px]">
              <span className="flex-1">{label}</span>
              <MoneyInput cents={cents} onChange={onChange} placeholder={placeholder} className="w-24" />
            </label>
          ))}
        </section>

        {rawLines.length > 0 && (
          <details className="px-1 text-sm text-muted">
            <summary className="cursor-pointer py-2 font-medium">What the scanner read</summary>
            <pre className="mt-1 overflow-x-auto rounded-xl bg-white p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-body">
              {rawLines.join('\n')}
            </pre>
          </details>
        )}
      </main>
      <BottomBar>
        {(items.length === 0 || missingPrice > 0) && (
          <p className="text-center text-[13px] font-medium text-warn">
            {items.length === 0 ? 'Add at least one item' : `Add a price for ${missingPrice === 1 ? 'the flagged item' : `${missingPrice} items`}`}
          </p>
        )}
        <button type="button" className={primaryBtn} disabled={items.length === 0 || missingPrice > 0} onClick={() => go('people')}>
          Continue
        </button>
      </BottomBar>
    </>
  );
}
