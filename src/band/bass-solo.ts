import type { BassNote, BassOptions } from "./bass.ts";
import { inBeat } from "./clock.ts";
import { tonesOf, type Tone } from "./ear.ts";
import type { Harmony } from "./form.ts";
import type { FeltCell } from "./grooves.ts";
import { sampleLine, turnTable } from "./line.ts";
import { pick, type Random } from "./random.ts";

export const SOLO_LOWEST = 36;
export const SOLO_HIGHEST = 60;
const CENTRE = 48;
const SPREAD = 8;

type Phrase = { beats: number[]; energy: number };
const PHRASES: Phrase[] = [
  { beats: [0, 1.5, 2.5], energy: 0.2 },
  { beats: [0, 1, 1.5, 2.5], energy: 0.35 },
  { beats: [0.5, 1, 1.5, 2, 3], energy: 0.5 },
  { beats: [0, 0.5, 1, 1.5, 2], energy: 0.55 },
  { beats: [0, 0.5, 1.5, 2.5, 3], energy: 0.55 },
  { beats: [0, 2, 2.5, 3, 3.5], energy: 0.6 },
  { beats: [1, 1.5, 2, 2.5, 3, 3.5], energy: 0.75 },
  { beats: [0, 0.5, 1, 1.5, 2, 2.5, 3], energy: 0.85 },
];
const ENDS: Phrase[] = [{ beats: [0], energy: 0.2 }, { beats: [0, 1.5], energy: 0.4 }, { beats: [0, 0.5, 1.5], energy: 0.6 }, { beats: [0, 3, 3.5], energy: 0.7 }];
const FORMS = ["mmae", "maae", "mmme", "mama"];

const STRONG: Record<Tone, number> = { root: 0.9, third: 1.6, fifth: 1.1, seventh: 1.4, scale: 0.35, outside: 0.01 };
const WEAK: Record<Tone, number> = { root: 0.8, third: 1, fifth: 0.9, seventh: 1, scale: 1.1, outside: 0.16 };
const MOVES = [0.12, 1, 1.35, 1, 0.8, 0.6, 0.12, 0.4, 0.1, 0.1, 0.06, 0, 0.12];
const SHAPE = turnTable((first, second) => {
  const [a, b] = [Math.abs(first), Math.abs(second)];
  const goesOn = first * second > 0;
  if (a > 4) return goesOn ? (b > 2 ? 0.1 : 0.6) : 1.6;
  return goesOn && a <= 2 && b <= 2 ? 1.7 : 1;
});

const suited = (phrases: Phrase[], energy: number, random: Random) => pick(phrases, (phrase) => Math.exp(-(((phrase.energy - energy) / 0.25) ** 2)), random).beats;

export function bassSolo(cells: FeltCell[], following: Harmony | undefined, { taste, swing, bpm, dice }: BassOptions): BassNote[] {
  const random = dice(cells[0].index, 31);
  const energy = (0.35 + 0.5 * taste.busy) * (bpm > 200 ? 0.7 : 1);
  const harmonies = cells.flatMap(({ harmony }) => harmony);
  let motif: number[] = [];
  let form = "";
  const slots = cells.flatMap((cell, at) => {
    if (at % 4 === 0) [motif, form] = [suited(PHRASES, energy, random), pick(FORMS, () => 1, random)];
    const letter = form[at % 4];
    const beats = letter === "m" ? motif : suited(letter === "e" ? ENDS : PHRASES, energy, random);
    return beats.filter((beat) => beat < cell.beats).flatMap((beat) => {
      const tick = cell.at + inBeat(beat, swing) * cell.unit;
      const harmony = harmonies.findLast((each) => each.at <= tick + 0.01);
      return harmony ? [{ at: tick, unit: cell.unit, isStrong: beat % 1 === 0, tones: tonesOf(harmony) }] : [];
    });
  });
  if (!slots.length) return [];
  const landing = following && tonesOf(following);
  const isOutside = (step: number, pitch: number) => slots[step].tones[pitch % 12] === "outside";
  const line = sampleLine({
    steps: slots.length, lowest: SOLO_LOWEST, highest: SOLO_HIGHEST, before: [CENTRE - 2, CENTRE], random: dice(cells[0].index, 32),
    note: (step, pitch) => {
      const { tones, isStrong } = slots[step];
      const isLast = step === slots.length - 1;
      return (isLast && isOutside(step, pitch) ? 0 : (isStrong ? STRONG : WEAK)[tones[pitch % 12]]) * Math.exp(-(((pitch - CENTRE) / SPREAD) ** 2) / 2) * (isLast && landing?.[pitch % 12] === "outside" ? 0.5 : 1);
    },
    move: (step, from, to) => (step && isOutside(step - 1, from) ? Number(Math.abs(to - from) === 1) : MOVES[Math.abs(to - from)]),
    turn: () => SHAPE,
  });
  const end = cells.at(-1)!.at + cells.at(-1)!.beats * cells.at(-1)!.unit;
  return slots.map(({ at, unit, isStrong }, step) => ({ at, ticks: Math.min((slots[step + 1]?.at ?? end) - at, unit * 1.8) * 0.94, midi: line[step], gain: isStrong ? 0.98 : 0.86 }));
}
