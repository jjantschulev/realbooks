import { barTicks, meters, type Chart } from "../music/chart.ts";
import { parseChord, type Chord } from "../music/chord.ts";
import { TICKS } from "../music/duration.ts";
import { playOrder, spansOf } from "../music/timeline.ts";

export type Harmony = { at: number; ticks: number; chord: Chord | null };
export type Cell = { at: number; beats: number; unit: number; harmony: Harmony[]; place: number; phraseEnd: boolean; formEnd: boolean };
export type Chorus = { cells: Cell[]; bars: { bar: number; at: number; ticks: number }[]; ticks: number };

const GROUPS: Record<string, number[]> = { "2/2": [4], "4/4": [4], "3/4": [3], "2/4": [2], "5/4": [3, 2], "6/4": [3, 3], "6/8": [3, 3], "3/8": [3], "9/8": [3, 3, 3], "12/8": [3, 3, 3, 3] };
const PHRASE = 8;

export function chorusOf(chart: Chart, pass: { last: boolean }): Chorus {
  const timing = meters(chart);
  const spans = spansOf(chart);
  const order = playOrder(chart, pass);
  const bars: Chorus["bars"] = [];
  let at = 0;
  for (const bar of order) {
    bars.push({ bar, at, ticks: timing[bar].ticks });
    at += timing[bar].ticks;
  }
  const places: number[] = [];
  order.forEach((_, position) => {
    const since = position && !startsPhrase(chart, order, position) ? places[position - 1] + 1 : 0;
    places.push(since % PHRASE);
  });
  const cells = bars.flatMap(({ bar, at: start }, position) => {
    const { time } = timing[bar];
    const unit = time.endsWith("/8") ? TICKS / 2 : TICKS;
    const groups = GROUPS[time] ?? [Math.round(barTicks(time) / unit)];
    let offset = 0;
    return groups.map((beats, group): Cell => {
      const from = offset;
      const until = from + beats * unit;
      offset = until;
      const onBeat = (tick: number) => Math.min(until, Math.max(from, Math.ceil((tick - 0.01) / unit) * unit));
      const harmony = spans[bar]
        .map((span) => ({ at: onBeat(span.at), end: onBeat(span.at + span.ticks), chord: parseChord(span.symbol) }))
        .filter((span) => span.end > span.at)
        .map((span) => ({ at: start + span.at, ticks: span.end - span.at, chord: span.chord }));
      const last = group === groups.length - 1;
      const formEnd = last && position === order.length - 1;
      return { at: start + from, beats, unit, harmony, place: places[position], formEnd, phraseEnd: last && (formEnd || places[position + 1] === 0) };
    });
  });
  return { cells, bars, ticks: at };
}

function startsPhrase({ bars }: Chart, order: number[], position: number) {
  const { section, repeat, coda } = bars[order[position]];
  return section !== undefined || repeat === "start" || repeat === "both" || coda === true || order[position] < order[position - 1];
}
