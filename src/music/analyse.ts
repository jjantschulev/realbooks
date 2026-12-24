import type { Chart } from "./chart.ts";
import { changesOf, motion, type Change } from "./changes.ts";
import type { Chord } from "./chord.ts";
import { parsePitch, pitchClass } from "./pitch.ts";
import { bluesTonic, tonalitiesOf, type Tonality } from "./tonality.ts";

export const ROLES = {
  tonic: "Home",
  predominant: "Moving away",
  dominant: "Dominant",
  secondary: "Secondary dominant",
  substitute: "Substitute dominant",
  borrowed: "Borrowed",
  passing: "Passing diminished",
} as const;
export type Role = keyof typeof ROLES;
export type ChordReading = { label: string; role: Role; tonality: Tonality };
export type Link = { from: string; to: string; kind: "pair" | "resolve" };
export type Analysis = { chords: Map<string, ChordReading>; links: Link[] };

const NUMERALS = ["I", "♭II", "II", "♭III", "III", "IV", "♯IV", "V", "♭VI", "VI", "♭VII", "VII"];
const DIMINISHED_NUMERALS = ["I", "♯I", "II", "♭III", "III", "IV", "♯IV", "V", "♯V", "VI", "♭VII", "VII"];

function quality({ family, core, sus }: Chord): string {
  const has = (tone: number) => core.includes(tone);
  if (sus) return has(10) ? "7sus" : "sus";
  if (family === "major") return has(11) ? "maj7" : has(9) ? "6" : has(8) ? "+" : "";
  if (family === "minor") return has(11) ? "-maj7" : has(10) ? "-7" : has(9) ? "-6" : "-";
  return { dominant: "7", "half-diminished": "ø7", diminished: "o7" }[family];
}

const FIFTH_DOWN = 5;
const HALF_STEP_DOWN = 11;
const isSubdominant = ({ family }: Chord) => family === "minor" || family === "half-diminished";
const degree = (chord: Chord, { tonic }: Tonality) => (pitchClass(chord.root) - pitchClass(parsePitch(tonic)) + 12) % 12;
const numeral = (chord: Chord, tonality: Tonality) => (chord.family === "diminished" ? DIMINISHED_NUMERALS : NUMERALS)[degree(chord, tonality)];

const MAJOR_ROLES: Record<number, Role> = { 0: "tonic", 2: "predominant", 4: "tonic", 5: "predominant", 6: "predominant", 7: "dominant", 9: "tonic", 11: "dominant" };
const MINOR_ROLES: Record<number, Role> = { 0: "tonic", 2: "predominant", 3: "tonic", 5: "predominant", 6: "predominant", 7: "dominant", 8: "predominant", 9: "tonic", 10: "dominant", 11: "dominant" };
const DIATONIC: Record<string, number[]> = {
  "major:major": [0, 5, 7], "major:minor": [2, 4, 9], "major:half-diminished": [6, 11],
  "minor:minor": [0, 2, 5, 7], "minor:major": [3, 8], "minor:half-diminished": [2, 6, 9],
};

type Context = { change: Change; next?: Change; later?: Change; tonality: Tonality; bluesy: boolean };

const TARGETS = [0, 2, 4, 5, 7, 9];
const UNRESOLVED: Record<number, [string, Role]> = {
  0: ["I7", "borrowed"], 1: ["subV7", "substitute"], 2: ["V7/V", "secondary"], 3: ["subV7/II", "substitute"], 4: ["V7/VI", "secondary"], 5: ["IV7", "borrowed"],
  6: ["subV7/IV", "substitute"], 8: ["subV7/V", "substitute"], 9: ["V7/II", "secondary"], 10: ["♭VII7", "substitute"], 11: ["V7/III", "secondary"],
};

function readDominant({ change: { chord }, next, later, tonality, bluesy }: Context): Omit<ChordReading, "tonality"> {
  const at = degree(chord, tonality);
  const reaches = (target: Change | undefined, distance: number) => target !== undefined && motion(chord, target.chord) === distance && TARGETS.includes(degree(target.chord, tonality));
  const over = (target: Change) => (degree(target.chord, tonality) === 0 ? "" : `/${numeral(target.chord, tonality)}`);
  if (at === 7) return { label: numeral(chord, tonality) + quality(chord), role: "dominant" };
  if (bluesy && (at === 0 || at === 5)) return { label: numeral(chord, tonality) + quality(chord), role: at === 0 ? "tonic" : "predominant" };
  if (reaches(next, HALF_STEP_DOWN) && at !== 2) return { label: `subV7${over(next!)}`, role: "substitute" };
  const goal = [next, later].find((target) => reaches(target, FIFTH_DOWN));
  if (goal) return { label: `V7${over(goal)}`, role: "secondary" };
  const [label, role] = UNRESOLVED[at];
  return { label, role };
}

function readChord(context: Context): Omit<ChordReading, "tonality"> {
  const { change: { chord }, next, later, tonality } = context;
  if (chord.family === "dominant") return readDominant(context);
  const at = degree(chord, tonality);
  const label = numeral(chord, tonality) + quality(chord);
  if (chord.family === "diminished") return { label, role: at === 11 ? "dominant" : "passing" };
  const mode = tonality.minor ? "minor" : "major";
  if (DIATONIC[`${mode}:${chord.family}`]?.includes(at)) return { label, role: (tonality.minor ? MINOR_ROLES : MAJOR_ROLES)[at] };
  if (at !== 2 && next && isPair(chord, next.chord)) {
    const target = (at + 2 * FIFTH_DOWN) % 12;
    const isBackdoor = at === 5 && !(later && degree(later.chord, tonality) === target);
    if (!isBackdoor) return { label: `II${quality(chord)}/${NUMERALS[target]}`, role: "predominant" };
  }
  return { label, role: "borrowed" };
}

const isPair = (from: Chord, to: Chord) => isSubdominant(from) && to.family === "dominant" && [FIFTH_DOWN, HALF_STEP_DOWN].includes(motion(from, to));
const resolves = (from: Chord, to: Chord) => from.family === "dominant" && [FIFTH_DOWN, HALF_STEP_DOWN].includes(motion(from, to));

export function analyse(chart: Chart): Analysis {
  const changes = changesOf(chart);
  const tonalities = tonalitiesOf(changes, chart.key);
  const chords = new Map<string, ChordReading>();
  const links = new Map<string, Link>();
  const bluesy = bluesTonic(changes, chart.key) !== undefined;
  changes.forEach((change, at) => {
    const next = changes[at + 1];
    const tonality = tonalities[at];
    const reading = { ...readChord({ change, next, later: changes[at + 2], tonality, bluesy }), tonality };
    for (const spot of change.spots) if (!chords.has(spot)) chords.set(spot, reading);
    if (!next) return;
    const kind = isPair(change.chord, next.chord) ? "pair" : resolves(change.chord, next.chord) ? "resolve" : undefined;
    const [from, to] = [change.spots[0], next.spots[0]];
    if (kind && !links.has(from)) links.set(from, { from, to, kind });
  });
  return { chords, links: [...links.values()] };
}
