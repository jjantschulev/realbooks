import type { Random } from "./random.ts";

export const REACH = 12;
const WIDE = REACH * 2 + 1;

export type TurnTable = Float64Array;
export const turnTable = (weightOf: (first: number, second: number) => number): TurnTable =>
  Float64Array.from({ length: WIDE * WIDE }, (_, at) => weightOf(Math.floor(at / WIDE) - REACH, (at % WIDE) - REACH));

export type Line = {
  steps: number;
  lowest: number;
  highest: number;
  before: [number, number];
  random: Random;
  note: (step: number, pitch: number) => number;
  move: (step: number, from: number, to: number) => number;
  turn: (step: number, first: number, from: number) => TurnTable;
};

export function sampleLine({ steps, lowest, highest, before, random, note, move, turn }: Line): number[] {
  const count = highest - lowest + 1;
  const reachable = (from: number) => [Math.max(0, from - REACH), Math.min(count - 1, from + REACH)];
  const moves = Array.from({ length: steps }, (_, step) => {
    const table = new Float64Array(count * count);
    for (let to = 0; to < count; to++) {
      const weight = note(step, lowest + to);
      if (!weight) continue;
      const [low, high] = reachable(to);
      for (let from = low; from <= high; from++) table[from * count + to] = weight * move(step, lowest + from, lowest + to);
    }
    return table;
  });

  const turnsFrom = (step: number, first: number, from: number): [TurnTable, number] | undefined =>
    Math.abs(from - first) > REACH ? undefined : [turn(step, lowest + first, lowest + from), (from - first + REACH) * WIDE + REACH - from];

  let ahead = new Float64Array(count * count).fill(1);
  const futures = [ahead];
  for (let step = steps - 1; step > 0; step--) {
    const future = new Float64Array(count * count);
    let largest = 0;
    for (let from = 0; from < count; from++) {
      const [low, high] = reachable(from);
      for (let first = low; first <= high; first++) {
        const [table, base] = turnsFrom(step, first, from)!;
        let sum = 0;
        for (let to = low; to <= high; to++) {
          const weight = moves[step][from * count + to];
          if (weight) sum += weight * table[base + to] * ahead[from * count + to];
        }
        future[first * count + from] = sum;
        if (sum > largest) largest = sum;
      }
    }
    if (!largest) throw new Error(`No bass line reaches step ${step}`);
    for (let at = 0; at < future.length; at++) future[at] /= largest;
    ahead = future;
    futures.unshift(ahead);
  }

  const inside = (pitch: number) => Math.min(count - 1, Math.max(0, pitch - lowest));
  let [first, from] = before.map(inside);
  return Array.from({ length: steps }, (_, step) => {
    const turns = turnsFrom(step, first, from);
    const weights = Float64Array.from({ length: count }, (_, to) => {
      const weight = moves[step][from * count + to];
      return weight && weight * (turns ? turns[0][turns[1] + to] : 1) * futures[step][from * count + to];
    });
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    if (!total) throw new Error(`No bass note follows step ${step}`);
    let left = random() * total;
    const chosen = weights.findIndex((weight) => (left -= weight) < 0);
    const to = chosen < 0 ? weights.indexOf(Math.max(...weights)) : chosen;
    [first, from] = [from, to];
    return lowest + to;
  });
}
