import { barTicks, type Bar, type Chart } from "../../src/music/chart.ts";
import { parseChord } from "../../src/music/chord.ts";
import { pitchClass } from "../../src/music/pitch.ts";
import { playOrder } from "../../src/music/timeline.ts";
import { sounded, squeeze, type Tune } from "./tune.ts";

const played = (tune: Pick<Tune, "bars" | "time" | "key">) => playOrder(tune as Chart).map((index) => ({ index, bar: tune.bars[index] }));
const rootAt = ({ chords }: Bar) => {
  const chord = chords?.[0] && parseChord(chords[0].symbol);
  return chord ? pitchClass(chord.root) : undefined;
};

function agreement(one: Bar[], other: Bar[], shift: number): number {
  const pairs = one.flatMap((bar, at) => (other[at + shift] ? [[rootAt(bar), rootAt(other[at + shift])]] : []));
  return pairs.filter(([a, b]) => a !== undefined && a === b).length / (pairs.length || 1);
}

const ENOUGH = 0.5;

export function withChordsOf(sung: Tune, harmony: Tune): Tune | undefined {
  if (sung.key !== harmony.key || barTicks(sung.time) !== barTicks(harmony.time) || [...sung.bars, ...harmony.bars].some(({ time }) => time)) return undefined;
  const melody = played({ ...sung, bars: sounded(sung.bars) });
  const changes = played({ ...harmony, bars: sounded(harmony.bars) });
  const turns = melody.length / changes.length;
  if (![0.5, 1, 2].includes(turns)) return undefined;
  const chords = Array.from({ length: melody.length }, (_, at) => changes[at % changes.length].bar);
  const own = melody.map(({ bar }) => bar);
  const fit = agreement(own, chords, 0);
  if (fit < ENOUGH || [-2, -1, 1, 2].some((shift) => agreement(own, chords, shift) >= fit)) return undefined;
  const found = new Map<number, Bar>();
  melody.forEach(({ index }, at) => found.has(index) || found.set(index, chords[at]));
  const bars = sung.bars.map((bar, index) => {
    const source = found.get(index);
    if (!source) return bar;
    const { chords: _, ...signs } = bar;
    return { ...signs, ...(source.chords && { chords: source.chords }), ...(source.alternates && { alternates: source.alternates }) };
  });
  return found.size >= sung.bars.filter(({ pickup }) => !pickup).length ? { ...sung, bars: squeeze(sounded(bars)) } : undefined;
}
