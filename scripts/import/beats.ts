import { barTicks } from "../../src/music/chart.ts";
import { TICKS } from "../../src/music/duration.ts";

export type Slot = { cells: number; short?: boolean };

function pulsesOf(time: string): number[] {
  const [count, unit] = time.split("/").map(Number);
  const quarters = barTicks(time) / TICKS;
  const step = unit === 8 ? (count % 3 === 0 ? 1.5 : 0.5) : 1;
  return Array.from({ length: Math.round(quarters / step) }, (_, at) => 1 + at * step);
}

export function beatsFor(slots: Slot[], time: string): number[] {
  const pulses = pulsesOf(time);
  if (slots.length > pulses.length) {
    const step = pulses.length > 1 ? pulses[1] - pulses[0] : 1;
    return slots.map((_, at) => 1 + (Math.round((at * pulses.length * 2) / slots.length) * step) / 2);
  }
  const lengths = slots.map(({ cells }) => cells);
  const total = () => lengths.reduce((sum, length) => sum + length, 0);
  while (total() > pulses.length) {
    const longest = Math.max(...lengths);
    lengths[lengths.lastIndexOf(longest)]--;
  }
  const growing = slots.flatMap(({ short }, at) => (short ? [] : [at]));
  const grow = growing.length ? growing : slots.map((_, at) => at);
  for (let turn = 0; total() < pulses.length; turn++) lengths[grow[turn % grow.length]]++;
  let at = 0;
  return lengths.map((length) => {
    const beat = pulses[at];
    at += length;
    return beat;
  });
}
