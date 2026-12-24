import { isNote, type Chart, type ChordEvent } from "./chart.ts";
import { changesOf, motion, spot } from "./changes.ts";
import { parseChord, transposeSymbol, type Chord } from "./chord.ts";
import { ticksOf, TICKS } from "./duration.ts";
import { nameOf, parsePitch, type Interval } from "./pitch.ts";
import { spansOf } from "./timeline.ts";
import { toneOf } from "./tones.ts";

export type Idea = { name: string; chords: ChordEvent[]; fits: boolean };

type Place = { chord: Chord; symbol: string; next?: Chord };
type Rule = { name: string; when: (place: Place) => boolean; symbols: (place: Place) => string[] };

const at = (root: Chord["root"], body: string, steps: number, semitones: number) => transposeSymbol(nameOf(root) + body, { steps, semitones } satisfies Interval);

const isDominant = ({ chord }: Place) => chord.family === "dominant";
const goesHome = ({ chord, next }: Place) => next !== undefined && motion(chord, next) === 5;
const goesTo = (...families: Chord["family"][]) => ({ next }: Place) => next !== undefined && families.includes(next.family);
const both = (...tests: ((place: Place) => boolean)[]) => (place: Place) => tests.every((test) => test(place));

const RULES: Rule[] = [
  { name: "Tritone substitute", when: isDominant, symbols: ({ chord }) => [at(chord.root, "7", 4, 6)] },
  { name: "Add the II", when: isDominant, symbols: ({ chord, symbol }) => [at(chord.root, chord.altered ? "m7b5" : "m7", 4, 7), symbol] },
  { name: "Tritone II–V", when: both(isDominant, goesHome), symbols: ({ chord }) => [at(chord.root, "m7", 1, 1), at(chord.root, "7", 4, 6)] },
  { name: "Backdoor", when: both(isDominant, goesHome, goesTo("major")), symbols: ({ chord }) => [at(chord.root, "m7", -1, -2), at(chord.root, "7", 2, 3)] },
  { name: "Suspend, then resolve", when: isDominant, symbols: ({ chord, symbol }) => [`${nameOf(chord.root)}9sus4`, symbol] },
  { name: "Altered", when: both(isDominant, goesHome), symbols: ({ chord }) => [`${nameOf(chord.root)}7alt`] },
  { name: "Lydian dominant", when: isDominant, symbols: ({ chord }) => [`${nameOf(chord.root)}7#11`] },
  { name: "Dominant into the next chord", when: ({ next }) => next !== undefined, symbols: ({ symbol, next }) => [symbol, at(next!.root, next!.family === "minor" ? "7b9" : "7", 4, 7)] },
  { name: "Slide in from above", when: ({ next }) => next !== undefined, symbols: ({ symbol, next }) => [symbol, at(next!.root, "7", 1, 1)] },
  { name: "II–V into the next chord", when: ({ next }) => next !== undefined, symbols: ({ next }) => (next!.family === "minor" ? [at(next!.root, "m7b5", 1, 2), at(next!.root, "7b9", 4, 7)] : [at(next!.root, "m7", 1, 2), at(next!.root, "7", 4, 7)]) },
  { name: "Passing diminished", when: ({ chord, next }) => next !== undefined && motion(chord, next) === 2, symbols: ({ symbol, next }) => [symbol, at(next!.root, "dim7", -1, -1)] },
  { name: "Passing diminished down", when: ({ chord, next }) => next !== undefined && motion(chord, next) === 10, symbols: ({ symbol, next }) => [symbol, at(next!.root, "dim7", 1, 1)] },
  { name: "III for I", when: ({ chord }) => chord.family === "major", symbols: ({ chord }) => [at(chord.root, "m7", 2, 4)] },
  { name: "Relative minor", when: ({ chord }) => chord.family === "major", symbols: ({ chord }) => [at(chord.root, "m7", 5, 9)] },
  { name: "Lydian", when: ({ chord }) => chord.family === "major", symbols: ({ chord }) => [`${nameOf(chord.root)}maj7#11`] },
  { name: "Borrow from minor", when: ({ chord }) => chord.family === "major", symbols: ({ chord }) => [`${nameOf(chord.root)}m6`] },
  { name: "Diminished delay", when: ({ chord }) => chord.family === "major", symbols: ({ chord, symbol }) => [`${nameOf(chord.root)}dim7`, symbol] },
  { name: "Relative major", when: ({ chord }) => chord.family === "minor", symbols: ({ chord }) => [at(chord.root, "maj7", 2, 3)] },
  { name: "Minor line", when: ({ chord }) => chord.family === "minor", symbols: ({ chord }) => [`${nameOf(chord.root)}mMaj7`, `${nameOf(chord.root)}m7`] },
  { name: "Half-diminished", when: both(({ chord }) => chord.family === "minor", goesTo("dominant")), symbols: ({ chord }) => [`${nameOf(chord.root)}m7b5`] },
  { name: "Make it dominant", when: ({ chord, next }) => chord.family === "minor" && next !== undefined && motion(chord, next) === 5, symbols: ({ chord }) => [`${nameOf(chord.root)}7`] },
  { name: "Dominant for diminished", when: ({ chord }) => chord.family === "diminished", symbols: ({ chord }) => [at(chord.root, "7b9", -2, -4)] },
];

type Sounding = { from: number; to: number; pitch: string };

function melodyIn(chart: Chart, bar: number): Sounding[] {
  let tick = 0;
  return (chart.bars[bar].notes ?? []).flatMap((event) => {
    const from = tick;
    tick += ticksOf(event.duration);
    return isNote(event) ? [{ from, to: tick, pitch: event.pitch }] : [];
  });
}

const LONG = TICKS;

export function ideasFor(chart: Chart, bar: number, index: number): Idea[] {
  const span = spansOf(chart)[bar][index];
  const chord = span && parseChord(span.symbol);
  if (!chord) return [];
  const changes = changesOf(chart);
  const here = changes.findIndex(({ spots }) => spots.includes(spot(bar, index)));
  const place: Place = { chord, symbol: span.symbol, next: changes[here + 1]?.chord };
  const melody = melodyIn(chart, bar);
  const half = Math.ceil(span.ticks / TICKS / 2) * TICKS;

  const ideas = RULES.filter(({ when }) => when(place)).flatMap(({ name, symbols }): Idea[] => {
    const made = symbols(place);
    if (made.length > 1 && half >= span.ticks) return [];
    const starts = made.map((_, part) => span.at + part * half);
    const clashes = made.some((symbol, part) => {
      const [from, to] = [starts[part], starts[part + 1] ?? span.at + span.ticks];
      return melody.some((note) => Math.min(note.to, to) - Math.max(note.from, from) >= LONG && toneOf(parsePitch(note.pitch), parseChord(symbol)!) === "outside");
    });
    return [{ name, chords: made.map((symbol, part) => ({ beat: starts[part] / TICKS + 1, symbol })), fits: !clashes }];
  });
  const isNew = ({ chords }: Idea) => !(chords.length === 1 && chords[0].symbol === span.symbol);
  const seen = new Set<string>();
  return ideas
    .filter(isNew)
    .filter(({ chords }) => {
      const key = chords.map(({ symbol }) => symbol).join(" ");
      return !seen.has(key) && seen.add(key);
    })
    .sort((a, b) => Number(b.fits) - Number(a.fits));
}

export function replaceChord(chords: ChordEvent[], index: number, by: ChordEvent[]): ChordEvent[] {
  return [...chords.slice(0, index), ...by, ...chords.slice(index + 1)];
}
