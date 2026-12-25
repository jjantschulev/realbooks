import { inBeat } from "../band/clock.ts";
import type { FeltCell } from "../band/grooves.ts";
import type { DrumHit } from "../band/notes.ts";
import { beginning, sweepFor, type Voice } from "../band/phrases.ts";
import type { Random } from "../band/random.ts";
import { loudnessOf } from "./render.ts";

const ON_SKIN: Partial<Record<Voice, Voice>> = { snare: "slap", ghost: "tap", crash: "ride" };
const TAPPED: Partial<Record<Voice, Voice>> = { ...ON_SKIN, ride: "tap" };
const TAP_LEVEL = 0.62;
const OPENS_UP = 0.6;
const PLAIN = 0.1;

export const brushed = (hits: DrumHit[], arcAt: (tick: number) => number): DrumHit[] =>
  hits.map(({ voice, gain, at }) => {
    const isTapped = arcAt(at) < OPENS_UP;
    return { at, voice: (isTapped ? TAPPED : ON_SKIN)[voice] ?? voice, gain: isTapped && voice === "ride" ? gain * TAP_LEVEL : gain };
  });

export function stirred(cells: FeltCell[], { swing, bpm, energy }: { swing: number; bpm: number; energy: number }, random: Random): DrumHit[] {
  const { bars } = sweepFor({ out: PLAIN, energy }, bpm, random);
  return cells.flatMap((cell) =>
    beginning(bars[cell.index % bars.length], cell.beats).map(({ voice, beat, gain }) => ({ at: cell.at + inBeat(beat, swing) * cell.unit, voice, gain: gain * loudnessOf(cell, energy) })),
  );
}
