import { inBeat } from "../band/clock.ts";
import type { Cell } from "../band/form.ts";
import type { BassNote } from "../band/notes.ts";
import type { Hit, Voice } from "../band/phrases.ts";
import { FIRST, HOLD, LOWEST, REST } from "./net.ts";
import { SOUNDS } from "./touch.ts";

export type Timing = { slots: number; swing: number; places: number[] };

export const timingFor = (slots: number, swing: number): Timing => ({ slots, swing, places: slots === 3 ? [0, swing / 2, swing] : [0, swing / 2, swing, (1 + swing) / 2] });
export const stepsIn = ({ beats }: Cell, { slots }: Timing) => beats * slots;
export const beatAt = (step: number, { slots, places }: Timing) => Math.floor(step / slots) + places[step % slots];
export const tickAt = (cell: Cell, step: number, timing: Timing) => cell.at + (step < stepsIn(cell, timing) ? beatAt(step, timing) : cell.beats) * cell.unit;

function nearestStep(cell: Cell, tick: number, timing: Timing): number {
  const ticks = Array.from({ length: stepsIn(cell, timing) }, (_, step) => Math.abs(tickAt(cell, step, timing) - tick));
  return ticks.indexOf(Math.min(...ticks));
}

const AS_HEARD: Partial<Record<Voice, (typeof SOUNDS)[number]>> = { tap: "ghost", slap: "snare" };

export function bitsOf(hits: Hit[], cell: Cell, timing: Timing): number[] {
  const bits = Array.from({ length: stepsIn(cell, timing) }, () => 0);
  for (const { voice, beat } of hits) {
    const index = SOUNDS.indexOf((AS_HEARD[voice] ?? voice) as (typeof SOUNDS)[number]);
    if (index >= 0) bits[nearestStep(cell, cell.at + inBeat(beat, timing.swing) * cell.unit, timing)] |= 1 << index;
  }
  return bits;
}

export function tokensOf(notes: Pick<BassNote, "at" | "ticks" | "midi">[], cell: Cell, timing: Timing, lowest = LOWEST): number[] {
  const tokens = Array.from({ length: stepsIn(cell, timing) }, () => REST);
  const end = tickAt(cell, tokens.length, timing);
  for (const { at, ticks, midi } of notes) {
    if (at < cell.at - 1 || at >= end - 1) continue;
    const from = nearestStep(cell, at, timing);
    tokens[from] = midi - lowest + FIRST;
    for (let step = from + 1; step < tokens.length && tickAt(cell, step, timing) < at + ticks - 1; step++) tokens[step] = HOLD;
  }
  return tokens;
}

const weightOf = (bits: number) => bits.toString(2).split("1").length - 1;
export function comboFinder(combos: number[]) {
  const known = new Map(combos.map((bits, index) => [bits, index]));
  return (bits: number): number => {
    if (!known.has(bits)) known.set(bits, combos.reduce((best, each, index) => (weightOf(each ^ bits) < weightOf(combos[best] ^ bits) ? index : best), 0));
    return known.get(bits)!;
  };
}
