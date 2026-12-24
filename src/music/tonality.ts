import { motion, type Change } from "./changes.ts";
import type { Chord, Family } from "./chord.ts";
import { MAJOR_KEYS, relativeMinor } from "./key.ts";
import { nameOf, parsePitch, pitchClass } from "./pitch.ts";

export type Tonality = { tonic: string; minor: boolean };

type Fit = Partial<Record<Family, number>>;
const STRANGE = 2;

const MAJOR: Fit[] = [
  { major: 0, dominant: 0.9, minor: 1.6, diminished: 0.9 },
  { diminished: 0.7, dominant: 0.7, major: 1.2 },
  { minor: 0, dominant: 0.6, "half-diminished": 0.7, diminished: 0.9 },
  { diminished: 0.5, dominant: 0.9, major: 0.9, minor: 0.9 },
  { minor: 0.2, "half-diminished": 0.6, dominant: 0.6 },
  { major: 0.1, minor: 0.6, dominant: 0.5 },
  { "half-diminished": 0.5, diminished: 0.6, dominant: 1 },
  { dominant: 0, minor: 0.8, major: 0.5 },
  { major: 0.8, dominant: 0.8, diminished: 0.9 },
  { minor: 0.15, dominant: 0.5, "half-diminished": 0.8 },
  { dominant: 0.6, major: 0.9, minor: 1.2 },
  { "half-diminished": 0.3, diminished: 0.5, dominant: 0.8, minor: 1 },
];
const MINOR: Fit[] = [
  { minor: 0, dominant: 0.8, major: 0.9, diminished: 0.9 },
  { dominant: 0.6, major: 0.6 },
  { "half-diminished": 0, minor: 0.5, dominant: 0.6 },
  { major: 0.6, dominant: 0.8 },
  { diminished: 0.9 },
  { minor: 0.1, dominant: 0.4 },
  { "half-diminished": 0.6, diminished: 0.8 },
  { dominant: 0, minor: 0.4 },
  { major: 0.2, dominant: 0.4 },
  { "half-diminished": 0.4 },
  { dominant: 0.3, minor: 0.9 },
  { diminished: 0.3 },
];

const TONALITIES: (Tonality & { pc: number; home: number })[] = MAJOR_KEYS.flatMap((key, home) => {
  const tonic = relativeMinor(key);
  return [
    { tonic: key as string, minor: false, pc: pitchClass(parsePitch(key)), home },
    { tonic, minor: true, pc: pitchClass(parsePitch(tonic)), home },
  ];
});

const degreeIn = (tonality: { pc: number }, chord: Chord) => (pitchClass(chord.root) - tonality.pc + 12) % 12;
const strangeness = (tonality: (typeof TONALITIES)[number], chord: Chord) => (tonality.minor ? MINOR : MAJOR)[degreeIn(tonality, chord)][chord.family] ?? STRANGE;

function cadence(tonality: (typeof TONALITIES)[number], from: Chord, to: Chord): number {
  const [a, b] = [degreeIn(tonality, from), degreeIn(tonality, to)];
  const lands = b === 0 && to.family === (tonality.minor ? "minor" : "major");
  if (from.family === "dominant" && lands && a === 7) return -0.9;
  if (from.family === "dominant" && lands && a === 1) return -0.6;
  if (a === 2 && b === 7 && to.family === "dominant" && from.family === (tonality.minor ? "half-diminished" : "minor")) return -0.3;
  if (from.family === "dominant" && motion(from, to) === 5 && strangeness(tonality, to) <= 0.3) return -0.4;
  return 0;
}

const travel = (from: (typeof TONALITIES)[number], to: (typeof TONALITIES)[number], home: number) => (from === to ? 0 : from.home === to.home ? 0.5 : to.home === home ? 1.1 : 1.8);

export function bluesTonic(changes: Change[], key: string): string | undefined {
  const [first, second, last] = [changes[0]?.chord, changes[1]?.chord, changes.at(-1)?.chord];
  const isLeadIn = second !== undefined && second.family !== "dominant" && motion(first, second) === 5;
  if (first?.family !== "dominant" || isLeadIn) return undefined;
  const root = pitchClass(first.root);
  const isHome = root === pitchClass(parsePitch(key)) || root === pitchClass(last!.root);
  const hasFour = changes.some(({ chord }) => chord.family === "dominant" && motion(first, chord) === 5);
  return isHome && hasFour ? nameOf(first.root) : undefined;
}

export function tonalitiesOf(changes: Change[], key: string): Tonality[] {
  const blues = bluesTonic(changes, key);
  if (blues) return changes.map(() => ({ tonic: blues, minor: false }));
  const home = MAJOR_KEYS.findIndex((candidate) => pitchClass(parsePitch(candidate)) === pitchClass(parsePitch(key)));
  let costs: number[] = TONALITIES.map((tonality) => (tonality.home === home ? 0 : 1));
  const trail: number[][] = [];
  changes.forEach(({ chord }, at) => {
    const previous = changes[at - 1]?.chord;
    const from: number[] = [];
    costs = TONALITIES.map((tonality, to) => {
      const options = costs.map((cost, index) => cost + travel(TONALITIES[index], tonality, home) + (index === to && previous ? cadence(tonality, previous, chord) : 0));
      from[to] = options.indexOf(Math.min(...options));
      return options[from[to]] + strangeness(tonality, chord);
    });
    trail.push(from);
  });
  costs = costs.map((cost, index) => cost + (TONALITIES[index].home === home ? 0 : 1));
  let state = costs.indexOf(Math.min(...costs));
  const found: Tonality[] = [];
  for (let at = changes.length - 1; at >= 0; at--) {
    const { tonic, minor } = TONALITIES[state];
    found.unshift({ tonic, minor });
    state = trail[at][state];
  }
  return found;
}

