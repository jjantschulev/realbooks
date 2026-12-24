import { pitchClass } from "../music/pitch.ts";
import type { Wish } from "./figures.ts";
import type { Harmony } from "./form.ts";
import { turnTable, type TurnTable } from "./line.ts";

export type Tone = "root" | "third" | "fifth" | "seventh" | "scale" | "outside";
export type Place = "change" | "midChange" | "held" | "second" | "third" | "lead";
export type Step = { wish: Wish; place: Place; tones: Tone[]; arrives: boolean; opens: "form" | "phrase" | undefined; downbeat: boolean; pedal?: number };
export type Ear = { melodic: number; chromatic: number; leaps: number; register: number };

const NEVER = -Infinity;
type Row = Record<Tone, number>;
const row = (root: number, third: number, fifth: number, seventh: number, scale: number, outside: number): Row => ({ root, third, fifth, seventh, scale, outside });

const PLACES: Record<Place, Row> = {
  change: row(3.85, 1.27, 1.51, -0.56, 0, -2.56),
  midChange: row(3.65, 1.74, 1.46, 0.43, 0, -1.86),
  held: row(1.87, 0.37, 1.52, -0.5, 0, -2.82),
  second: row(1.39, 1.06, 1.08, -0.28, 0, -1.79),
  third: row(1.38, 0.65, 1.09, -0.13, 0, -2.86),
  lead: row(1.54, 0.44, 0.83, -0.31, 0, -1.71),
};
const WEAK: Place[] = ["second", "lead"];
const FIFTH = row(0, -1, 3.4, -1.5, NEVER, NEVER);
const WISHES: Record<Exclude<Wish, "free">, Row> = {
  root: row(4, 0.3, 0.8, -1, NEVER, NEVER),
  fifth: FIFTH,
  below: FIFTH,
  octave: row(4, NEVER, 0.5, NEVER, NEVER, NEVER),
  chord: row(0.8, 1.4, 1.4, 0.2, -1.2, NEVER),
  seventh: row(0, -0.5, 0.8, 3, -0.8, NEVER),
  next: row(4, NEVER, NEVER, NEVER, NEVER, NEVER),
  same: row(0, 0, 0, 0, 0, 0),
};

const INSIDE = [-1.57, 0.46, -0.06, 0, 0, -0.51, -0.31, -0.31, -1.46, -1.46, -1.46, NEVER, -1.52];
const ARRIVING = [-1.44, 1.8, 0.62, 0, 0, 0.07, -0.3, -0.3, -1.58, -1.58, -1.58, NEVER, -1.48];
const OPEN_STRINGS = [28, 33, 38, 43];
const REGISTER: [number, number][] = [[30, 0.12], [33, 0.08], [36, 0.32], [44, 0], [48, 0.33], [52, 0.11], [56, -0.13], [Infinity, -0.88]];
const PULL = 14;

export function tonesOf({ chord, fits }: Harmony): Tone[] {
  const root = pitchClass(chord.root);
  const lowest = pitchClass(chord.bass ?? chord.root);
  return fits.map((fit, pc) => {
    if (pc === lowest) return "root";
    if (fit !== "chord") return fit;
    const above = (pc - root + 12) % 12;
    return above === 0 || (above >= 6 && above <= 8) ? "fifth" : above >= 9 ? "seventh" : "third";
  });
}

const heatOf = ({ melodic }: Ear) => 0.75 + 0.3 * melodic;
const rootBias = ({ melodic }: Ear) => (melodic < 0.5 ? 0.5 - melodic : 1 - 2 * melodic);

export function createEar(ear: Ear) {
  const heat = heatOf(ear);
  const roots = rootBias(ear);
  const chromatic = (ear.chromatic - 0.5) * (ear.chromatic < 0.5 ? 1.8 : 1.4);
  const steps = (0.45 - ear.leaps) * 0.8;
  const onward = Math.min(0.3, ear.melodic * 0.6);
  const centre = 36 + 9 * ear.register;
  const weigh = (score: number) => Math.exp(score / heat);

  function note({ wish, place, tones, arrives, opens, pedal }: Step, pitch: number): number {
    const pc = pitch % 12;
    if (pedal !== undefined) return pc === pedal ? weigh(registerOf(pitch)) : 0;
    const tone = tones[pc];
    const score = (wish === "free" ? PLACES[place] : WISHES[arrives && wish !== "next" ? "root" : wish])[tone];
    const bias = tone === "root" ? roots + (arrives && opens ? (opens === "form" ? 1.2 : 0.6) : 0) : tone === "fifth" ? roots * 0.4 : tone === "outside" ? (WEAK.includes(place) ? chromatic : Math.min(0, chromatic)) : 0;
    return weigh(score + bias + registerOf(pitch));
  }

  function registerOf(pitch: number) {
    const [, fitted] = REGISTER.find(([top]) => pitch <= top)!;
    return fitted + (OPEN_STRINGS.includes(pitch) ? 0.77 : 0) - (((pitch - centre) / PULL) ** 2) / 2;
  }

  function move(before: Step | undefined, step: Step, from: number, to: number): number {
    const interval = to - from;
    const size = Math.abs(interval);
    if (before?.pedal !== undefined && step.pedal !== undefined) return size === 0 ? 1 : size === 12 ? 0.08 : 0;
    if (step.wish === "same" && !step.arrives) return size === 0 ? 1 : 0;
    const left = before && before.pedal === undefined ? before.tones[from % 12] : "root";
    if (left === "outside") {
      const isDominant = step.arrives && step.tones[to % 12] === "root" && (interval === 5 || interval === -7);
      const surrounds = !step.arrives && (size === 2 || size === 3);
      if (size !== 1 && !isDominant && !surrounds) return 0;
    }
    const jump = size <= 2 && size > 0 ? steps : size >= 5 ? -steps : 0;
    const tension = left === "scale" && size > 2 ? -0.76 : 0;
    const climb = interval >= 5 ? 0.62 : 0;
    const wanted = (step.wish === "octave" && interval === 12) || (step.wish === "below" && interval < 0) ? 1.6 : 0;
    return weigh((step.arrives ? ARRIVING : INSIDE)[size] + jump + tension + climb + wanted);
  }

  function turnScore(first: number, second: number, downbeat: boolean, leading: boolean, surrounding: boolean): number {
    const [a, b] = [Math.abs(first), Math.abs(second)];
    const onwards = first * second > 0;
    if (surrounding && (a === 2 || a === 3)) return onwards || b === 0 || b >= a ? NEVER : 0.6;
    let score = 0;
    if (onwards) score += (a <= 2 && b <= 2 ? 1.3 : 0.39) + onward;
    if (first * second < 0 && downbeat) score += 0.46;
    if (a >= 5) score += onwards ? -0.35 : b > 0 && b <= 2 ? 0.13 : 0;
    if (a >= 8 && onwards) score -= 0.75;
    if (first && first === -second) score -= 0.22;
    if (leading) score += b === 1 ? 1.11 + (onwards && a === 1 ? 0.68 : 0) : -0.24;
    return score;
  }

  const tables = Array.from({ length: 8 }, (_, kind): TurnTable => turnTable((first, second) => weigh(turnScore(first, second, Boolean(kind & 1), Boolean(kind & 2), Boolean(kind & 4)))));
  const isOutside = (step: Step | undefined, pitch: number) => step !== undefined && step.pedal === undefined && step.tones[pitch % 12] === "outside";
  const turn = (steps: Step[], at: number, first: number, from: number) =>
    tables[Number(steps[at].downbeat) + 2 * Number(isOutside(steps[at - 1], from)) + 4 * Number(isOutside(steps[at - 2], first))];

  return { note, move, turn };
}
