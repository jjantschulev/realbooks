import type { Harmony } from "../band/form.ts";
import type { FeltCell, Groove } from "../band/grooves.ts";
import type { BassNote, DrumHit } from "../band/notes.ts";
import type { Voice } from "../band/phrases.ts";
import { clamp, mix, type Random } from "../band/random.ts";
import { tonesOf } from "../band/tones.ts";
import { TICKS } from "../music/duration.ts";
import { beatAt, stepsIn, tickAt, type Timing } from "./grid.ts";
import { FIRST, HOLD, LOWEST, REST } from "./net.ts";
import { SOUNDS, type Stick } from "./touch.ts";

const JAZZ: Record<(typeof SOUNDS)[number], number> = { kick: 0.72, snare: 0.6, ghost: 1.5, cross: 0.8, hat: 0.95, open: 0.52, chick: 1.2, ride: 1.22, bell: 0.75, crash: 0.66, high: 0.6, floor: 0.7 };
const BACKBEAT: typeof JAZZ = { ...JAZZ, kick: 1.08, snare: 0.67, hat: 1.04, open: 0.62, ride: 0.98, bell: 0.8, crash: 0.72, cross: 0.92 };
export const levelsOf = ({ kit }: Groove) => (kit === "seventies" ? BACKBEAT : JAZZ);
const LOUDEST = 1.1;
const SKILLED = 0.55;

const LATE: Partial<Record<Voice, number>> = { chick: -8, snare: 3, ghost: 3, cross: 2 };
export type Lateness = (voice: Voice, bar: number, random: Random) => number;

export function latenessOf(take: Random, bpm: number): Lateness {
  const [slow, slower] = [take() * 6.28, take() * 6.28];
  const drift = (bar: number) => 2.6 * Math.sin(bar / 1.3 + slow) + 1.8 * Math.sin(bar / 2.9 + slower);
  const beat = 60000 / bpm;
  return (voice, bar, random) => (drift(bar) + (LATE[voice] ?? 0) + (random() + random() - 1) * 4) / beat;
}

export const loudnessOf = ({ arc, by }: FeltCell, energy: number) => mix(0.74, 1.12, clamp(energy + 0.25 * (arc - 0.4))) * (by === "bass" ? 0.7 : 1);

export type Sticking = { levels: typeof JAZZ; loudness: (cell: FeltCell) => number; kick: number; lateness: (voice: Voice, bar: number, random: Random) => number; random: Random };

export function hitsFrom(cells: FeltCell[], sticks: Stick[], forces: Float32Array[], timing: Timing, { levels, loudness, kick, lateness, random }: Sticking): DrumHit[] {
  let at = 0;
  return cells.flatMap((cell) =>
    Array.from({ length: stepsIn(cell, timing) }, (_, step) => {
      const [{ bits }, force] = [sticks[at], forces[at++]];
      return SOUNDS.flatMap((voice, index): DrumHit[] => {
        if (!((bits >> index) & 1)) return [];
        const weight = voice === "kick" && force[index] > 0.3 ? mix(0.7, 1.25, kick) : 1;
        const late = lateness(voice, cell.index + step / stepsIn(cell, timing), random) * cell.unit;
        return [{ at: Math.max(0, tickAt(cell, step, timing) + late), voice, gain: Math.min(LOUDEST, levels[voice] * force[index] * loudness(cell) * weight) }];
      });
    }).flat(),
  );
}

const PLUCK = { base: 0.84, louder: 1.05, softest: 0.4 };
const PER_NOTE = [-0.14, 0.06, -0.33, 0.21, -0.4, -1.16, 0.86, 1.92, 0.29, 0.26, -0.1, -0.13, -0.26, -0.59, 0.12, 0.71, 0.42];
const WOBBLE = 1.7;

export type Struck = { at: number; until: number; midi: number; beat: number; before?: { midi: number; at: number }; unit: number; loud: number };

export function forceOf(note: Struck, next: Struck | undefined, wobble: number): number {
  const { at, until, midi, beat, before, unit, loud } = note;
  const [whole, off, length, high] = [Math.floor(beat), beat % 1, ((next?.at ?? until) - at) / unit, (midi - 40) / 8];
  const isOn = (each: number) => Number(off < 0.1 && whole === each);
  const move = before ? midi - before.midi : 0;
  const facts = [isOn(0), isOn(1), isOn(2), isOn(3), Number(off > 0.2), Number(length < 0.7), Number(length > 1.5), Number(length > 2.5), Number(before !== undefined && (at - before.at) / unit < 0.7), Number(Math.abs(move) > 4), Number(move > 0), Number(move === 0), high, high ** 2, Number(next !== undefined && next.midi < midi), loud / 4, 1];
  return facts.reduce((sum, fact, index) => sum + fact * PER_NOTE[index], 0) + wobble * WOBBLE;
}
export const gainOf = (decibels: number, energy: number) => Math.min(PLUCK.louder, Math.max(PLUCK.softest, PLUCK.base * 10 ** ((decibels + mix(-1.2, 1.2, clamp(energy))) / 20)));

export type Plucked = { step: number; cell: FeltCell; midi: number; from: number; until: number };

export function pluckedFrom(cells: FeltCell[], lines: number[][], timing: Timing): { plucks: Plucked[]; tie: number } {
  const plucks: Plucked[] = [];
  let tie = 0;
  let sounds = false;
  cells.forEach((cell, bar) =>
    lines[bar].forEach((token, step) => {
      const [at, end] = [tickAt(cell, step, timing), tickAt(cell, step + 1, timing)];
      if (token >= FIRST) plucks.push({ step, cell, midi: token - FIRST + LOWEST, from: at, until: end });
      else if (token === HOLD && plucks.length && sounds) plucks.at(-1)!.until = end;
      else if (token === HOLD && !plucks.length) tie += end - at;
      sounds = token !== REST && (token >= FIRST || sounds);
    }),
  );
  return { plucks, tie };
}

export type Fingering = { energy: number; random: Random; before?: { midi: number; at: number } };
const GAP = 0.1;

export function notesFrom(plucks: Plucked[], timing: Timing, { energy, random, before }: Fingering): BassNote[] {
  let loud = 0;
  const struck = plucks.map(({ step, cell, midi, from, until }, at): Struck => ({ at: from, until, midi, beat: beatAt(step, timing), unit: cell.unit, before: at ? { midi: plucks[at - 1].midi, at: plucks[at - 1].from } : before, loud: 0 }));
  return struck.map((note, at) => {
    const next = struck[at + 1];
    loud = forceOf({ ...note, loud }, next, random() + random() - 1);
    const gap = next?.midi === note.midi && next.at - note.until < 1 ? note.unit * GAP : 0;
    return { at: note.at, ticks: Math.max(1, note.until - note.at - gap), midi: note.midi, gain: gainOf(loud * SKILLED, energy) };
  });
}

const QUICK = 0.4;
const MUTED = 0.35;

export const articulated = (notes: BassNote[], random: Random): BassNote[] =>
  notes.map((note, at) => {
    const isSkip = note.ticks < TICKS * QUICK && [notes[at - 1], notes[at + 1]].some((other) => other?.midi === note.midi);
    return isSkip && random() < MUTED ? { ...note, touch: "dead" } : note;
  });

export const closing = (harmony: Harmony, last: number | undefined, ticks: number): BassNote => {
  const tones = tonesOf(harmony);
  const near = last ?? 40;
  const roots = Array.from({ length: 17 }, (_, step) => LOWEST + step).filter((midi) => tones[midi % 12] === "root");
  return { at: 0, ticks, midi: roots.reduce((best, midi) => (Math.abs(midi - near) < Math.abs(best - near) ? midi : best)), gain: 0.9 };
};
