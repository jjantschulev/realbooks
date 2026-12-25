import { pitchClass } from "../music/pitch.ts";
import { inBeat } from "./clock.ts";
import { createEar, tonesOf, type Ear, type Place, type Step } from "./ear.ts";
import { PEDAL, strokesOf, type FigureBook, type Wish } from "./figures.ts";
import { phrasesOf, type Cell, type Harmony } from "./form.ts";
import type { FeltCell } from "./grooves.ts";
import { REACH, sampleLine } from "./line.ts";
import { mix, pick, suits, type Random } from "./random.ts";

export type BassTouch = "hammer" | "slide" | "dead";
export type BassNote = { at: number; ticks: number; midi: number; gain: number; touch?: BassTouch };
export type BassTaste = Ear & { busy: number; pedal: number };
export type BassOptions = { taste: BassTaste; swing: number; bpm: number; dice: (...keys: number[]) => Random };
export type Approach = { pitches: [number, number]; goal?: number };

export const LOWEST = 28;
export const HIGHEST = 55;
export const OPENING: Approach = { pitches: [36, 38] };

type Slot = Step & { at: number; unit: number; ticks: number; gain: number; beat: number; cell: number; walks: boolean; symbol: string };
type Plan = { figures: FigureBook; held?: FigureBook; pedal?: number };

function pedalFor(span: Cell[], next: Harmony | undefined): number | undefined {
  if (!next) return undefined;
  const pitch = (next.tonic + 7) % 12;
  const last = span.at(-1)!.harmony.at(-1);
  const resolves = pitchClass(next.chord.root) === next.tonic || (last && pitchClass(last.chord.root) === pitch);
  if (!resolves) return undefined;
  return span.every(({ harmony }) => harmony.every(({ fits }) => fits[pitch] !== "outside")) ? pitch : undefined;
}

function plansOf(cells: FeltCell[], following: Harmony | undefined, { taste, dice }: BassOptions): Plan[] {
  const phrases = phrasesOf(cells);
  const wanted = { out: taste.melodic, energy: taste.busy };
  return phrases.flatMap((phrase, number) => {
    const random = dice(number, 1);
    const { figures, held } = phrase[0].feel;
    const next = phrases[number + 1]?.[0].harmony[0] ?? following;
    const length = [2, 1].find((size) => phrase.length > size * 2 && pedalFor(phrase.slice(-size), next) !== undefined) ?? 0;
    const pedal = random() < taste.pedal * 0.6 && length ? pedalFor(phrase.slice(-length), next) : undefined;
    const sizes = held ? [...new Set(figures.map(({ beats }) => beats))] : [];
    const plan: Plan = { figures, held: sizes.map((beats) => pick(figures.filter((figure) => figure.beats === beats), ({ weight, ...character }) => weight * suits(character, wanted), random)) };
    return phrase.map((_, at) => (pedal !== undefined && at >= phrase.length - length ? { figures: PEDAL, pedal } : plan));
  });
}

function slotsOf(cells: FeltCell[], following: Harmony | undefined, options: BassOptions): Slot[] {
  const { taste, swing, dice } = options;
  const wanted = { out: taste.melodic, energy: taste.busy };
  const plans = plansOf(cells, following, options);
  const harmonies = cells.flatMap(({ harmony }) => harmony);
  const slots: Slot[] = [];
  const add = (cell: FeltCell, plan: Plan, beat: number, length: number, wish: Wish, accent: boolean, random: Random) => {
    const at = cell.at + inBeat(beat, swing) * cell.unit;
    const now = harmonies.findLastIndex((each) => each.at <= at + 0.01);
    const harmony = wish === "next" ? (harmonies[now + 1] ?? following ?? harmonies[now]) : harmonies[now];
    if (!harmony) return;
    const last = slots.at(-1);
    if (last) last.ticks = Math.min(last.ticks, at - last.at);
    const arrives = plan.pedal === undefined && last?.symbol !== harmony.symbol;
    const onBeat = beat % 1 === 0;
    const place: Place = arrives ? (beat === 0 ? "change" : "midChange") : beat === 0 ? "held" : beat === 2 && cell.beats > 3 ? "third" : beat === 1 ? "second" : "lead";
    const level = accent ? 0.98 : !onBeat ? 0.72 : beat % 2 === 1 ? 0.92 : 0.88;
    slots.push({
      at, unit: cell.unit, ticks: length * cell.unit, gain: level * (0.97 + random() * 0.06), beat, cell: cell.index, walks: plan.pedal === undefined && cell.feel.walks === true, symbol: harmony.symbol,
      wish, place, arrives, tones: tonesOf(harmony), downbeat: beat === 0, opens: beat !== 0 || cell.place ? undefined : cell.index ? "phrase" : "form", pedal: plan.pedal,
    });
  };
  cells.forEach((cell, index) => {
    const { at, beats, unit, harmony, place } = cell;
    if (!harmony.length) return;
    const plan = plans[index];
    const random = dice(cell.index, 2);
    const halves = beats === 4 && harmony.length > 1 && harmony.some((each) => each.at === at + 2 * unit) && plan.pedal === undefined ? [2, 2] : [beats];
    halves.reduce((offset, size) => {
      const varies = place % 4 === 3;
      const options = plan.figures.filter((figure) => figure.beats === size);
      const held = plan.held?.find((figure) => figure.beats === size);
      const figure = held && !varies ? held : pick(options, ({ weight, ...character }) => weight * suits(character, varies && held ? { ...wanted, out: wanted.out + 0.2 } : wanted), random);
      const strokes = strokesOf(figure.hits).map((stroke) => ({ ...stroke, beat: stroke.beat + offset }));
      const changes = plan.pedal === undefined ? harmony.map((each) => (each.at - at) / unit).filter((beat) => beat >= offset && beat < offset + size) : [];
      const missing = changes.filter((beat) => !strokes.some((stroke) => stroke.beat === beat) && (beat > offset || !strokes.some(({ wish }) => wish === "next")));
      const inserted = missing.map((beat) => ({ beat, length: 0.92, wish: "free" as Wish, accent: false }));
      [...strokes, ...inserted].sort((a, b) => a.beat - b.beat).forEach((stroke) => add(cell, plan, stroke.beat, stroke.length, stroke.wish, stroke.accent, random));
      return offset + size;
    }, 0);
  });
  slots.forEach((slot, at) => {
    const next = slots[at + 1];
    if (!slot.arrives && !slot.downbeat && next?.arrives) slot.place = "lead";
  });
  return slots;
}

const landingOn = ({ symbol, ...harmony }: Harmony, last: Slot): Step => {
  const arrives = last.symbol !== symbol;
  return { wish: "free", place: arrives ? "change" : "held", arrives, tones: tonesOf({ symbol, ...harmony }), opens: "form", downbeat: true };
};

const OFF_BEATS = [0.25, 0.23, 0.21, 0.31];
const shareOfOffBeats = (bpm: number) => (bpm < 120 ? 0.25 : bpm < 150 ? 0.195 : bpm < 180 ? 0.13 : bpm < 205 ? 0.09 : 0.06);
const eagerness = (busy: number) => (busy < 0.45 ? mix(0.1, 1, busy / 0.45) : mix(1, 2, (busy - 0.45) / 0.55));

const isLeading = (from: number, to: number) => [1, 11].includes(Math.abs(to - from) % 12) && Math.abs(to - from) !== 1;

function offBeats(slots: Slot[], line: number[], { taste, swing, bpm, dice }: BassOptions): BassNote[] {
  const recent = OFF_BEATS.map(() => [-9, -9]);
  return slots.flatMap((slot, at): BassNote[] => {
    const next = slots[at + 1];
    const { beat, cell, unit, tones } = slot;
    if (!next || !slot.walks || !next.walks || slot.pedal !== undefined || next.at - slot.at !== unit) return [];
    const [pitch, target] = [line[at], line[at + 1]];
    const random = dice(cell, 3 + beat);
    const isChord = (midi: number) => !["scale", "outside"].includes(tones[midi % 12]);
    const below = Array.from({ length: Math.max(0, pitch - target - 1) }, (_, step) => pitch - 1 - step).filter(isChord);
    if (pitch >= 45 && pitch - target >= 5 && below.length >= 2 && bpm < 200 && random() < 0.4 * taste.busy ** 2) {
      const [first, second] = [below[0], below.at(-1)!];
      if (!isLeading(second, target)) return [[first, 1 / 3], [second, 2 / 3]].map(([midi, part]) => ({ at: slot.at + part * unit, ticks: unit * 0.3, midi, gain: 0.56 }));
    }
    const repeats = recent[beat][0] === cell - 1 && recent[beat][1] === cell - 2;
    if (repeats || random() >= shareOfOffBeats(bpm) * 4 * OFF_BEATS[beat] * eagerness(taste.busy)) return [];
    const isPassing = tones[pitch % 12] === "outside";
    const options = Array.from({ length: 17 }, (_, step) => pitch - 9 + step).filter((midi) => midi >= LOWEST && midi <= HIGHEST && (midi === pitch || (!isPassing && isChord(midi))) && Math.abs(target - midi) <= REACH && !isLeading(midi, target));
    if (!options.length) return [];
    const midi = pick(options, (option) => {
      const size = Math.abs(option - pitch);
      return (size === 0 ? 0.6 : size >= 3 && size <= 7 ? 1 : 0.35) * (option < pitch ? 1.6 : 1) * (option === target ? 0.3 : 1);
    }, random);
    recent[beat] = [cell, recent[beat][0]];
    return [{ at: slot.at + inBeat(0.5, swing) * unit, ticks: unit * 0.3, midi, gain: 0.55 }];
  });
}

export type BassPart = { notes: BassNote[]; goal?: number };

export function bassPart(cells: FeltCell[], following: Harmony | undefined, { pitches, goal }: Approach, options: BassOptions, from = 0): BassPart {
  const slots = slotsOf(cells, following, options).filter(({ at }) => at >= from - 1);
  if (!slots.length) return { notes: [], goal };
  const steps: Step[] = [...slots, ...(following ? [landingOn(following, slots.at(-1)!)] : [])];
  const ear = createEar(options.taste);
  const isFixed = goal !== undefined && slots[0].downbeat && ear.note(steps[0], goal) > 0;
  const line = sampleLine({
    steps: steps.length, lowest: LOWEST, highest: HIGHEST, before: pitches, random: options.dice(Math.round(from), 9),
    note: (step, pitch) => (step === 0 && isFixed ? Number(pitch === goal) : ear.note(steps[step], pitch)),
    move: (step, low, high) => (step === 0 && isFixed ? 1 : ear.move(steps[step - 1], steps[step], low, high)),
    turn: (step, first, second) => ear.turn(steps, step, first, second),
  });
  const extras = offBeats(slots, line, options);
  const notes = [...slots.map(({ at, ticks, gain }, step) => ({ at, ticks, gain, midi: line[step] })), ...extras].sort((a, b) => a.at - b.at);
  notes.forEach((note, at) => {
    const next = notes[at + 1];
    if (!next) return;
    const gap = next.midi === note.midi ? slots[0].unit * 0.1 : 0;
    note.ticks = Math.min(note.ticks, next.at - note.at - gap);
  });
  return { notes, goal: following && line.at(-1) };
}

export const closing = ({ chord, fits, ...rest }: Harmony, goal: number | undefined, ticks: number): BassNote => {
  const tones = tonesOf({ chord, fits, ...rest });
  const roots = Array.from({ length: 13 }, (_, step) => LOWEST + step).filter((midi) => tones[midi % 12] === "root");
  return { at: 0, ticks, midi: goal !== undefined && tones[goal % 12] === "root" ? goal : roots[0], gain: 0.9 };
};

