import type { ParsedReceipt, Split } from '../types';
import { toCents } from './money';
import { PERSON_COLORS, newId, todayIso } from './util';

const MAX_SIDE = 2600;

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/**
 * Re-encode the photo as a JPEG of at most MAX_SIDE px. That keeps uploads small, applies the
 * phone's rotation, and turns formats like HEIC into something the server can read.
 */
export async function shrinkImage(file: File): Promise<Blob> {
  let img: ImageBitmap | HTMLImageElement;
  try {
    img = await decode(file);
  } catch {
    throw new Error("Couldn't open that image. Try a JPEG or PNG photo.");
  }
  const w = img.width;
  const h = img.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't prepare the image."))), 'image/jpeg', 0.9),
  );
}

export async function scanReceipt(file: File): Promise<ParsedReceipt> {
  const body = new FormData();
  body.append('image', await shrinkImage(file), 'receipt.jpg');
  let res: Response;
  try {
    res = await fetch('/api/parse', { method: 'POST', body });
  } catch {
    throw new Error("Couldn't reach the server. Is it running, and are you on the same Wi-Fi?");
  }
  if (!res.ok) {
    const detail = await res.json().then((j) => j?.detail, () => null);
    throw new Error(typeof detail === 'string' ? detail : `The server couldn't read the receipt (error ${res.status}).`);
  }
  return res.json();
}

export function newSplit(): Split {
  return {
    version: 1,
    id: newId(),
    name: 'Receipt',
    date: todayIso(),
    items: [],
    people: [{ id: newId(), name: 'Me', color: PERSON_COLORS[0] }],
    assignments: {},
    receipt: { subtotalCents: null, taxCents: 0, tipCents: null, totalCents: null },
    tip: { mode: 'pre', percent: 20, fixedCents: 0 },
    rawLines: [],
  };
}

export function splitFromReceipt(parsed: ParsedReceipt): Split {
  const split = newSplit();
  const tipOnReceipt = parsed.tip === null ? null : toCents(parsed.tip);
  return {
    ...split,
    name: parsed.merchant || 'Receipt',
    items: parsed.items.map((i) => ({
      id: newId(),
      name: i.name,
      qty: i.qty,
      priceCents: i.price === null ? null : toCents(i.price),
      flag: i.flag,
    })),
    receipt: {
      subtotalCents: parsed.subtotal === null ? null : toCents(parsed.subtotal),
      taxCents: parsed.tax === null ? 0 : toCents(parsed.tax),
      tipCents: tipOnReceipt,
      totalCents: parsed.total === null ? null : toCents(parsed.total),
    },
    tip: { mode: tipOnReceipt ? 'receipt' : 'pre', percent: 20, fixedCents: 0 },
    rawLines: parsed.lines,
  };
}
