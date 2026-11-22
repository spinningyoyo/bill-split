import type { Receipt, Split } from '../types';
import type { Step, Update } from '../App';

export interface ScreenProps {
  split: Split;
  go: (step: Step) => void;
  back: () => void;
  update: Update;
  /** Close the split (it's already saved) and return to the start screen. */
  finish: () => void;
}

export function editReceipt(update: Update, id: string, fn: (r: Receipt) => Receipt): void {
  update((s) => ({ ...s, receipts: s.receipts.map((r) => (r.id === id ? fn(r) : r)) }));
}
