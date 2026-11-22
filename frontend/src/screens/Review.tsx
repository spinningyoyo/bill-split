import { useEffect, useRef, useState } from 'react';
import type { Item, Receipt, ReceiptTotals } from '../types';
import type { Update } from '../App';
import { editReceipt, type ScreenProps } from './props';
import { Banner, BottomBar, Icon, MoneyInput, TopBar, card, fieldCls, primaryBtn, secondaryBtn, sectionLabel } from '../components/ui';
import { newReceipt, receiptFromParsed, scanReceipt } from '../lib/api';
import { emptyAssignment } from '../lib/split';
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

function ReceiptSection({
  receipt,
  multiple,
  scanning,
  update,
  onRescan,
}: {
  receipt: Receipt;
  multiple: boolean;
  scanning: boolean;
  update: Update;
  onRescan: (file: File) => void;
}) {
  const { items, totals, rawLines } = receipt;
  const [newItemId, setNewItemId] = useState<string | null>(null);
  const rescanInput = useRef<HTMLInputElement>(null);
  const needsLook = items.filter((i) => i.flag).length;
  const check = checkTotals(items, totals);
  const edit = (fn: (r: Receipt) => Receipt) => editReceipt(update, receipt.id, fn);

  const setItem = (id: string, patch: Partial<Item>) =>
    edit((r) => ({ ...r, items: r.items.map((i) => (i.id === id ? { ...i, ...patch, flag: null } : i)) }));
  const addItem = () => {
    const id = newId();
    setNewItemId(id);
    edit((r) => ({ ...r, items: [...r.items, { id, name: '', qty: 1, priceCents: null, flag: null, assignment: emptyAssignment() }] }));
  };
  const setTotals = (patch: Partial<ReceiptTotals>) => edit((r) => ({ ...r, totals: { ...r.totals, ...patch } }));
  const remove = () => {
    if (items.length > 0 && !confirm(`Remove “${receipt.name}” and its ${items.length} items?`)) return;
    update((s) => ({ ...s, receipts: s.receipts.filter((r) => r.id !== receipt.id) }));
  };

  return (
    <section id={`receipt-${receipt.id}`} aria-label={receipt.name} className="flex scroll-mt-24 flex-col gap-3.5">
      {multiple && (
        <div className="flex items-center gap-1">
          <input
            aria-label="Receipt name"
            value={receipt.name}
            onChange={(e) => edit((r) => ({ ...r, name: e.target.value }))}
            className="-ml-2 h-11 min-w-0 flex-1 rounded-[10px] border border-transparent bg-transparent px-2 text-lg font-bold hover:border-line focus:border-accent focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            aria-label={`Remove ${receipt.name}`}
            onClick={remove}
            className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-white hover:text-ink"
          >
            <Icon name="trash" size={18} />
          </button>
        </div>
      )}

      {(rawLines.length > 0 || scanning) && (
        <div className={`${card} flex items-center gap-3.5 p-3`}>
          <div className="flex-1">
            {scanning ? (
              <p role="status" className="text-[15px] font-semibold">Reading the receipt…</p>
            ) : (
              <>
                <p className="text-[15px] font-semibold">
                  {items.length} {items.length === 1 ? 'item' : 'items'} found
                </p>
                <p className={`text-[13px] ${needsLook ? 'text-warn' : 'text-muted'}`}>
                  {needsLook ? `${needsLook} ${needsLook === 1 ? 'line needs' : 'lines need'} a look` : 'Check names and prices'}
                </p>
              </>
            )}
          </div>
          <button
            type="button"
            disabled={scanning}
            onClick={() => rescanInput.current?.click()}
            className="h-11 rounded-[10px] border border-field bg-white px-3.5 text-sm font-medium hover:bg-ground disabled:opacity-40"
          >
            Rescan
          </button>
          <input
            ref={rescanInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onRescan(file);
            }}
          />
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
                onClick={() => edit((r) => ({ ...r, items: r.items.filter((i) => i.id !== item.id) }))}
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
            ['Subtotal', totals.subtotalCents, (c: number | null) => setTotals({ subtotalCents: c }), 'none'],
            ['Tax', totals.taxCents, (c: number | null) => setTotals({ taxCents: c ?? 0 }), '0.00'],
            ['Tip / gratuity', totals.tipCents, (c: number | null) => setTotals({ tipCents: c }), 'none'],
            ['Total', totals.totalCents, (c: number | null) => setTotals({ totalCents: c }), 'none'],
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
    </section>
  );
}

export default function Review({ split, go, back, update }: ScreenProps) {
  const { receipts } = split;
  const multiple = receipts.length > 1;
  // 'new' while a photo for an added receipt is being read, or the id of the receipt being rescanned.
  const [scanning, setScanning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scrollTo, setScrollTo] = useState<string | null>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const uploadInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!scrollTo) return;
    document.getElementById(`receipt-${scrollTo}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setScrollTo(null);
  }, [scrollTo]);

  const read = async (file: File, target: string, place: (r: Receipt) => void) => {
    setError(null);
    setScanning(target);
    try {
      place(receiptFromParsed(await scanReceipt(file)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong reading the receipt.');
    } finally {
      setScanning(null);
    }
  };

  const add = (r: Receipt) => {
    update((s) => ({ ...s, receipts: [...s.receipts, r] }));
    setScrollTo(r.id);
  };

  const rescan = (old: Receipt, file: File) =>
    read(file, old.id, (fresh) =>
      update((s) => ({
        ...s,
        // A lone receipt also names the split, so keep the two in step.
        name: s.receipts.length === 1 && s.name === old.name ? fresh.name : s.name,
        receipts: s.receipts.map((r) => (r.id === old.id ? { ...fresh, id: old.id } : r)),
      })),
    );

  const pickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) read(file, 'new', add);
  };

  const items = receipts.flatMap((r) => r.items);
  const missingPrice = items.filter((i) => i.priceCents === null).length;
  const empty = receipts.find((r) => r.items.length === 0);

  return (
    <>
      <TopBar title={multiple ? `Review ${receipts.length} receipts` : 'Review items'} step="review" onBack={back} />
      <main className="flex flex-col gap-3.5 px-4 pt-4 pb-5">
        {receipts.map((r, i) => (
          <div key={r.id} className={i > 0 ? 'mt-4 border-t border-line pt-4' : ''}>
            <ReceiptSection receipt={r} multiple={multiple} scanning={scanning === r.id} update={update} onRescan={(f) => rescan(r, f)} />
          </div>
        ))}

        {error && (
          <div role="alert" className="flex gap-2.5 rounded-xl border border-warn-line bg-warn-bg px-3.5 py-3 text-sm text-warn-ink">
            <Icon name="warn" className="mt-px" />
            <span>{error}</span>
          </div>
        )}

        <section className="mt-2 flex flex-col items-center gap-2.5 rounded-[18px] border-[1.5px] border-dashed border-field bg-white px-4 pt-4 pb-2 text-center">
          <h2 className="text-base font-semibold">Another receipt from this outing?</h2>
          <p className="text-[13px] text-muted">Each receipt keeps its own tax and tip. Everyone gets one total.</p>
          {scanning === 'new' ? (
            <div role="status" className="flex h-[108px] flex-col items-center justify-center gap-3 text-[15px] font-medium">
              <span className="size-7 animate-spin rounded-full border-[3px] border-accent-soft border-t-accent" />
              Reading the receipt…
            </div>
          ) : (
            <div className="grid w-full grid-cols-2 gap-2">
              <button type="button" className={secondaryBtn} disabled={scanning !== null} onClick={() => cameraInput.current?.click()}>
                <Icon name="camera" size={18} />
                Take photo
              </button>
              <button type="button" className={secondaryBtn} disabled={scanning !== null} onClick={() => uploadInput.current?.click()}>
                <Icon name="upload" size={18} />
                Upload
              </button>
            </div>
          )}
          <button
            type="button"
            disabled={scanning !== null}
            onClick={() => add({ ...newReceipt(), name: `Receipt ${receipts.length + 1}` })}
            className="p-3 text-sm font-medium text-accent hover:text-accent-dark"
          >
            Enter one by hand
          </button>
          <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={pickImage} />
          <input ref={uploadInput} type="file" accept="image/*" hidden onChange={pickImage} />
        </section>
      </main>
      <BottomBar>
        {(empty || missingPrice > 0) && (
          <p className="text-center text-[13px] font-medium text-warn">
            {empty
              ? multiple
                ? `Add an item to “${empty.name}” or remove it`
                : 'Add at least one item'
              : `Add a price for ${missingPrice === 1 ? 'the flagged item' : `${missingPrice} items`}`}
          </p>
        )}
        <button type="button" className={primaryBtn} disabled={!!empty || missingPrice > 0 || scanning !== null} onClick={() => go('people')}>
          Continue
        </button>
      </BottomBar>
    </>
  );
}
