import { engrave, narrowest, type Page, type Reading } from "./engrave.ts";
import type { Annotations } from "./system.ts";

export type Size = { width: number; height: number };
export type Print = { page: Page; space: number; margin: { x: number; y: number } };

const MARGIN = { x: 2.6, y: 2.2 };
const LARGEST = 12;
const READABLE = 5.4;
const COMFORTABLE = 7;
const PAGE = 104;

export function printToWidth(reading: Reading, width: number, annotations: Annotations): Print {
  const space = Math.min(LARGEST, Math.max(width / PAGE, COMFORTABLE), width / (narrowest(reading) + MARGIN.x * 2));
  return { page: engrave(reading, { width: width / space - MARGIN.x * 2, annotations }), space, margin: MARGIN };
}

export function printToFit(reading: Reading, size: Size, annotations: Annotations): Print {
  const least = narrowest(reading);
  const best = (size.width > size.height ? [1, 2] : [1]).map((columns) => {
    const layout = (space: number) => ({ width: size.width / space - MARGIN.x * 2, columns, annotations });
    const fits = (space: number) => {
      const { width } = layout(space);
      return width / columns - (columns > 1 ? 4 : 0) >= least && (engrave(reading, layout(space)).height + MARGIN.y * 2) * space <= size.height;
    };
    let low = 0;
    let high = LARGEST;
    for (let round = 0; round < 9; round++) {
      const middle = (low + high) / 2;
      if (fits(middle)) low = middle;
      else high = middle;
    }
    return { space: low, layout };
  }).reduce((a, b) => (b.space > a.space * 1.04 ? b : a));
  if (best.space < READABLE) return printToWidth(reading, size.width, annotations);
  const height = size.height / best.space - MARGIN.y * 2;
  return { page: engrave(reading, { ...best.layout(best.space), height }), space: best.space, margin: MARGIN };
}
