import type { Chart } from "../chart.ts";
import { parseChord } from "../chord.ts";
import { SEMITONES, type Part } from "../parts.ts";
import { formatPitch, midiOf, parsePitch, pitchClass, simplify, staffPosition, transposePitch, type Pitch } from "../pitch.ts";
import { signature } from "../key.ts";
import { spansOf } from "../timeline.ts";
import { keyAt } from "./chords.ts";
import type { Place } from "./place.ts";

const LETTERS = "CDEFGAB";
const STEPS: Partial<Record<Part, number>> = { sus2: 1, b3: 2, "3": 2, sus4: 3, b5: 4, "5": 4, "#5": 4, "6": 5, b7: 6, maj7: 6, b9: 1, "9": 1, "11": 3, "#11": 3, b13: 5, "13": 5 };
const DEGREES: [steps: number, semitones: number][] = [[0, 0], [1, 1], [1, 2], [2, 3], [2, 4], [3, 5], [3, 6], [4, 7], [5, 8], [5, 9], [6, 10], [6, 11]];

export function chordAround(chart: Chart, { bar, tick }: Place) {
  const span = spansOf(chart)[bar]?.findLast(({ at }) => at <= tick);
  return span ? parseChord(span.symbol) : null;
}

export function tonesAround(chart: Chart, place: Place): Set<number> {
  const chord = chordAround(chart, place);
  return new Set(chord ? [...chord.core, ...chord.written].map((semitones) => (pitchClass(chord.root) + semitones) % 12) : []);
}

function inOctave(pitch: Pitch, midi: number): Pitch {
  return { ...pitch, octave: pitch.octave + Math.round((midi - midiOf(pitch)) / 12) };
}

export function pitchFor(chart: Chart, place: Place, midi: number): string {
  const chord = chordAround(chart, place);
  const tonic = parsePitch(keyAt(chart, place.bar));
  const from = (root: Pitch, [steps, semitones]: [number, number]) => simplify(transposePitch(root, { steps, semitones }));
  const inChord = chord ? [chord.root, ...chord.parts.flatMap((part) => (part in STEPS ? [from(chord.root, [STEPS[part]!, SEMITONES[part]])] : []))] : [];
  const inKey = DEGREES.map((degree) => from(tonic, degree));
  const diatonic = signature(keyAt(chart, place.bar)).map((alter, step): Pitch => ({ step, alter, octave: 4 }));
  const spelled = [...diatonic, ...inChord, ...inKey].find((pitch) => pitchClass(pitch) === midi % 12)!;
  return formatPitch(inOctave(spelled, midi));
}

export function respelled(name: string): string | undefined {
  const pitch = parsePitch(name);
  const ways = [1, -1].map((steps) => transposePitch(pitch, { steps, semitones: 0 })).filter(({ alter }) => Math.abs(alter) <= 1);
  return ways.length ? formatPitch(ways[0]) : undefined;
}

export function stepped(chart: Chart, place: Place, name: string, steps: number): string {
  const position = staffPosition(parsePitch(name)) + steps;
  const step = ((position % 7) + 7) % 7;
  return formatPitch({ step, alter: signature(keyAt(chart, place.bar))[step], octave: Math.floor(position / 7) });
}

export function lettered(chart: Chart, place: Place, letter: string, near: string): string {
  const step = LETTERS.indexOf(letter);
  const from = staffPosition(parsePitch(near));
  const up = (((step - from) % 7) + 7) % 7;
  return stepped(chart, place, near, up > 3 ? up - 7 : up);
}
