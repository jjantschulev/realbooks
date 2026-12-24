import type { Chart } from "./chart.ts";
import { parseChord, type Chord } from "./chord.ts";
import { pitchClass } from "./pitch.ts";
import { playOrder, spansOf } from "./timeline.ts";

export type Change = { chord: Chord; symbol: string; spots: string[] };

export const spot = (bar: number, chord: number) => `${bar}:${chord}`;

export function changesOf(chart: Chart): Change[] {
  const spans = spansOf(chart);
  const changes: Change[] = [];
  const played = playOrder(chart, { first: true });
  const pickups = chart.bars.flatMap(({ pickup }, bar) => (pickup && bar < played[0] ? [bar] : []));
  const unplayed = chart.bars.flatMap((_, bar) => (played.includes(bar) || pickups.includes(bar) ? [] : [bar]));
  for (const bar of [...pickups, ...played, ...unplayed]) {
    spans[bar].forEach(({ symbol }, index) => {
      const chord = parseChord(symbol);
      if (!chord) return;
      const open = changes.at(-1);
      if (open?.symbol === symbol) open.spots.push(spot(bar, index));
      else changes.push({ chord, symbol, spots: [spot(bar, index)] });
    });
  }
  return changes;
}

export const motion = (from: Chord, to: Chord) => (pitchClass(to.root) - pitchClass(from.root) + 12) % 12;
