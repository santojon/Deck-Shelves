// The last measures of the client's cards for each window size, in the renderer's storage: a Home
// whose layout shows none of the client's cards (the large-art one) still gets them. The 3.4 line's
// record of the same measures is read when this one has none, and never written.
import type { CardMeasures } from "@deck-shelves/core";
import { held, tried } from "../../client/values";
import { isObject, memberOf } from "../shape";
import { PREFIX } from "../storage";

const KEPT = `${PREFIX}card-measures`;
const EARLIER = "ds-cardsize";
const SIZES = 8;

interface Size {
  readonly vw: number;
  readonly vh: number;
  readonly dpr: number;
}

const numberIn = (value: unknown, name: string): number | undefined => {
  const found = memberOf(value, name);
  return typeof found === "number" && found > 0 ? found : undefined;
};

/** The window's size, or undefined for one too small to be the controller interface's. */
export function sizeOf(view: Window | null | undefined): Size | undefined {
  if (!view || view.innerWidth < 100 || view.innerHeight < 100) return undefined;
  return { vw: Math.round(view.innerWidth), vh: Math.round(view.innerHeight), dpr: view.devicePixelRatio };
}

const keyOf = (size: Size) => `${size.vw}x${size.vh}@${size.dpr.toFixed(2)}`;

const sameSize = (a: unknown, b: Size) =>
  numberIn(a, "vw") === b.vw &&
  numberIn(a, "vh") === b.vh &&
  Math.abs((numberIn(a, "dpr") ?? 0) - b.dpr) <= 0.05;

function parsed(storage: Storage, key: string): unknown {
  try {
    return JSON.parse(storage.getItem(key) ?? "null");
  } catch {
    return undefined;
  }
}

function measuresIn(value: unknown): CardMeasures | undefined {
  const width = numberIn(value, "width");
  const height = numberIn(value, "height");
  if (!width || !height) return undefined;
  return held({ ...(value as CardMeasures), width, height, gap: numberIn(value, "gap") ?? 0 });
}

// The 3.4 line names the art's heights after the image.
function fromEarlier(dims: unknown): CardMeasures | undefined {
  const measures = measuresIn(dims);
  if (!measures) return undefined;
  return held({
    width: measures.width,
    height: measures.height,
    gap: measures.gap,
    artHeight: numberIn(dims, "imgHeight"),
    featuredWidth: numberIn(dims, "featuredWidth"),
    featuredHeight: numberIn(dims, "featuredHeight"),
    featuredArtHeight: numberIn(dims, "featuredImgHeight"),
  });
}

function earlier(storage: Storage, size: Size): CardMeasures | undefined {
  const entries = memberOf(parsed(storage, EARLIER), "entries");
  if (!Array.isArray(entries)) return undefined;
  const match = entries.find((entry) => sameSize(memberOf(entry, "fp"), size));
  return fromEarlier(memberOf(match, "dims"));
}

const ownRecord = (storage: Storage): Record<string, unknown> => {
  const record = parsed(storage, KEPT);
  return isObject(record) ? { ...record } : {};
};

/** The measures last kept for the size, else the 3.4 line's. */
export function keptMeasures(storage: Storage | undefined, size: Size | undefined) {
  if (!storage || !size) return undefined;
  return measuresIn(ownRecord(storage)[keyOf(size)]) ?? earlier(storage, size);
}

/** Removes what this line kept, for every size; the 3.4 line's record stays. */
export function forgetMeasures(storage: Storage | undefined): void {
  tried(() => storage?.removeItem(KEPT));
}

/** Keeps the measures read for the size, with those of the last few other sizes. */
export function keepMeasures(
  storage: Storage | undefined,
  size: Size | undefined,
  measures: CardMeasures,
): void {
  if (!storage || !size) return;
  const record = ownRecord(storage);
  const key = keyOf(size);
  if (JSON.stringify(record[key]) === JSON.stringify(measures)) return;
  delete record[key];
  record[key] = measures;
  const kept = Object.entries(record).slice(-SIZES);
  try {
    storage.setItem(KEPT, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // A full or refused storage only costs the next start its measures.
  }
}
