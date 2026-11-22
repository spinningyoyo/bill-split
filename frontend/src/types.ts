/** All money is in integer cents. */

export type Flag = 'low_confidence' | 'no_price' | null;

/** Who had an item: shared evenly as a whole, or each unit of a multi-quantity line separately. */
export type Assignment = { mode: 'whole'; people: string[] } | { mode: 'units'; units: string[][] };

export interface Item {
  id: string;
  name: string;
  qty: number;
  priceCents: number | null; // null = the scanner couldn't read it
  flag: Flag;
  assignment: Assignment;
}

export interface Person {
  id: string;
  name: string;
  color: string;
}

export type TipMode = 'pre' | 'post' | 'fixed' | 'receipt';

export interface TipSettings {
  mode: TipMode;
  percent: number;
  fixedCents: number;
}

/** Amounts printed on the receipt. */
export interface ReceiptTotals {
  subtotalCents: number | null;
  taxCents: number;
  tipCents: number | null;
  totalCents: number | null;
}

/** One paper receipt. Tax and tip belong to it, because each place charges its own. */
export interface Receipt {
  id: string;
  name: string;
  items: Item[];
  totals: ReceiptTotals;
  tip: TipSettings;
  rawLines: string[];
  /** Person id of whoever paid this receipt. Empty, or someone since removed, means the first person. */
  paidBy: string;
}

/** One outing: the same people sharing one or more receipts. */
export interface Split {
  version: 2;
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  people: Person[];
  receipts: Receipt[];
}

/** What POST /api/parse returns. */
export interface ParsedReceipt {
  merchant: string | null;
  items: { name: string; qty: number; price: number | null; unit_price: number | null; confidence: number; flag: Flag; raw: string }[];
  subtotal: number | null;
  tax: number | null;
  tip: number | null;
  total: number | null;
  lines: string[];
}
