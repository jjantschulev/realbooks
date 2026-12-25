import type { Random } from "../band/random.ts";
import { FIRST, type Beat, type Net, type Played, type Setting } from "./net.ts";
import { overshoots } from "./playable.ts";

export type Window = { setting: Setting; beats: Beat[]; past: Played[]; count: number };

function draw(scores: Float32Array, random: Random): number {
  const most = scores.reduce((best, score) => Math.max(best, score), -Infinity);
  const weights = scores.map((score) => Math.exp(score - most));
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0);
  const choice = weights.findIndex((weight) => (left -= weight) < 0);
  return choice < 0 ? scores.indexOf(most) : choice;
}

export function write(net: Net, { setting, beats, past, count }: Window, isAllowed: boolean[], random: Random): Played[] {
  const drumsFor = (slot: number) => draw(net.drumsAt(slot).map((score, combo) => (isAllowed[combo] ? score : -Infinity)), random);
  const bassFor = (slot: number, combo: number) => draw(net.bassAt(slot, combo).map((score, token) => (token >= FIRST && overshoots(last, token) ? -Infinity : score)), random);
  let last = past.flatMap(({ bass }) => bass).findLast((token) => token >= FIRST) ?? NaN;
  net.open(setting, beats);
  for (const played of past) {
    net.think();
    played.drums.forEach((combo, slot) => net.play(slot, combo, played.bass[slot]));
    net.close(played);
  }
  return Array.from({ length: count }, (_, at) => {
    net.think();
    const played: Played = { drums: [], bass: [] };
    for (let slot = 0; slot < beats[past.length + at].slots; slot++) {
      const combo = drumsFor(slot);
      const token = bassFor(slot, combo);
      if (token >= FIRST) last = token;
      net.play(slot, combo, token);
      played.drums.push(combo);
      played.bass.push(token);
    }
    net.close(played);
    return played;
  });
}
