/** All money is in integer cents. */

export type Flag = 'low_confidence' | 'no_price' | null;

export interface Item {
  id: string;
  name: string;
  qty: number;
  priceCents: number | null; // null = the scanner couldn't read it
  flag: Flag;
}

export interface Person {
  id: string;
  name: string;
  color: string;
}

/** Who had an item: shared evenly as a whole, or each unit of a multi-quantity line separately. */
export type Assignment = { mode: 'whole'; people: string[] } | { mode: 'units'; units: string[][] };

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

export interface Split {
  version: 1;
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  items: Item[];
  people: Person[];
  assignments: Record<string, Assignment>;
  receipt: ReceiptTotals;
  tip: TipSettings;
  rawLines: string[];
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
