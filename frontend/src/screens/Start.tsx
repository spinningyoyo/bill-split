import { useRef, useState } from 'react';
import type { Split } from '../types';
import { Icon, card, primaryBtn, secondaryBtn, sectionLabel } from '../components/ui';
import { listRecent, readSplitFile, removeRecent } from '../lib/storage';
import { allItems, computeSplit } from '../lib/split';
import { formatMoney } from '../lib/money';
import { formatDate } from '../lib/util';

const STEP_NAMES: Record<string, string> = {
  review: 'reviewing items',
  people: 'adding people',
  assign: 'assigning items',
  tip: 'choosing the tip',
  summary: 'on the summary',
};

export default function Start({
  draft,
  draftStep,
  scanning,
  error,
  onScan,
  onManual,
  onResume,
  onOpen,
  onError,
}: {
  draft: Split | null;
  draftStep: string;
  scanning: boolean;
  error: string | null;
  onScan: (file: File) => void;
  onManual: () => void;
  onResume: () => void;
  onOpen: (s: Split) => void;
  onError: (msg: string) => void;
}) {
  const cameraInput = useRef<HTMLInputElement>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [recent, setRecent] = useState(listRecent);

  const pickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onScan(file);
  };

  const pickSplitFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      onOpen(await readSplitFile(file));
    } catch (err) {
      onError(err instanceof Error ? err.message : "Couldn't open that file.");
    }
  };

  return (
    <main className="flex flex-col gap-6 px-5 pt-[max(32px,env(safe-area-inset-top))] pb-8">
      <div className="flex items-center gap-3.5">
        <img src="/logo.svg" alt="" width={64} height={64} className="size-16 shrink-0 [image-rendering:pixelated]" />
        <div className="flex flex-col gap-0.5">
          <h1 className="text-[28px] leading-tight font-bold tracking-tight text-accent">Bill Split</h1>
          <p className="text-[15px] text-muted">Snap a receipt, assign items, done.</p>
        </div>
      </div>

      {draft && (
        <button type="button" onClick={onResume} className={`${card} flex items-center gap-3 p-4 text-left hover:bg-white/60`}>
          <span className="flex-1">
            <span className="block text-[15px] font-semibold">Continue “{draft.name}”</span>
            <span className="block text-[13px] text-muted">
              {draft.receipts.length > 1 && `${draft.receipts.length} receipts · `}
              {allItems(draft).length} items · you were {STEP_NAMES[draftStep] ?? 'in progress'}
            </span>
          </span>
          <Icon name="back" className="rotate-180 text-muted" />
        </button>
      )}

      <section className="flex flex-col items-center gap-3 rounded-[18px] border-[1.5px] border-dashed border-field bg-white px-5 pt-7 pb-4 text-center">
        <div className="flex size-[60px] items-center justify-center rounded-full bg-accent-soft text-accent">
          <Icon name="camera" size={28} />
        </div>
        <h2 className="mt-1 text-[19px] font-semibold">Scan a receipt</h2>
        <p className="mb-2 max-w-[280px] text-sm leading-relaxed text-muted">
          Lay it flat in good light and fit the whole receipt in the frame.
        </p>

        {scanning ? (
          <div role="status" className="flex h-[108px] flex-col items-center justify-center gap-3 text-[15px] font-medium">
            <span className="size-7 animate-spin rounded-full border-[3px] border-accent-soft border-t-accent" />
            Reading the receipt…
          </div>
        ) : (
          <>
            <button type="button" className={primaryBtn} onClick={() => cameraInput.current?.click()}>
              <Icon name="camera" />
              Take photo
            </button>
            <button type="button" className={secondaryBtn} onClick={() => uploadInput.current?.click()}>
              <Icon name="upload" />
              Upload an image
            </button>
          </>
        )}
        <button type="button" onClick={onManual} disabled={scanning} className="p-3 text-sm font-medium text-accent hover:text-accent-dark">
          Enter items by hand
        </button>
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={pickImage} />
        <input ref={uploadInput} type="file" accept="image/*" hidden onChange={pickImage} />
      </section>

      {error && (
        <div role="alert" className="flex gap-2.5 rounded-xl border border-warn-line bg-warn-bg px-3.5 py-3 text-sm text-warn-ink">
          <Icon name="warn" className="mt-px" />
          <span>{error}</span>
        </div>
      )}

      <section className="flex flex-col gap-2.5">
        {recent.length > 0 && (
          <>
            <h2 className={sectionLabel}>Saved in this browser</h2>
            <ul className={`${card} divide-y divide-line overflow-hidden`}>
              {recent.map((s) => (
                <li key={s.id} className="flex items-center">
                  <button type="button" onClick={() => onOpen(s)} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left hover:bg-ground">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{s.name}</span>
                      <span className="block text-[13px] text-muted">
                        {formatDate(s.date)} · {s.people.length} {s.people.length === 1 ? 'person' : 'people'}
                        {s.receipts.length > 1 && ` · ${s.receipts.length} receipts`}
                      </span>
                    </span>
                    <span className="font-mono text-[15px] font-medium tabular">{formatMoney(computeSplit(s).total)}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${s.name}`}
                    onClick={() => {
                      if (!confirm(`Delete “${s.name}” from this browser?`)) return;
                      removeRecent(s.id);
                      setRecent(listRecent());
                    }}
                    className="flex size-11 items-center justify-center text-muted hover:text-ink"
                  >
                    <Icon name="trash" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <button type="button" className={`${secondaryBtn} bg-transparent`} onClick={() => fileInput.current?.click()}>
          <Icon name="folder" />
          Open a saved file (.json)
        </button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={pickSplitFile} />
      </section>
    </main>
  );
}

