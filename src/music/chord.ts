import { nameOf, parsePitch, simplify, transposePitch, type Interval, type Pitch } from "./pitch.ts";

export type Family = "major" | "minor" | "dominant" | "half-diminished" | "diminished";

export type Chord = {
  root: Pitch;
  bass?: Pitch;
  body: string;
  family: Family;
  core: number[];
  written: number[];
  altered: boolean;
  sus: boolean;
};

const BASES: [RegExp, Family, number[], number[]][] = [
  [/^mMaj7/, "minor", [0, 3, 7, 11], []],
  [/^mMaj9/, "minor", [0, 3, 7, 11], [2]],
  [/^maj7/, "major", [0, 4, 7, 11], []],
  [/^maj9/, "major", [0, 4, 7, 11], [2]],
  [/^maj13/, "major", [0, 4, 7, 11], [2, 9]],
  [/^m69/, "minor", [0, 3, 7, 9], [2]],
  [/^m6/, "minor", [0, 3, 7, 9], []],
  [/^m7b5/, "half-diminished", [0, 3, 6, 10], []],
  [/^m9b5/, "half-diminished", [0, 3, 6, 10], [2]],
  [/^m11b5/, "half-diminished", [0, 3, 6, 10], [2, 5]],
  [/^m7/, "minor", [0, 3, 7, 10], []],
  [/^m9/, "minor", [0, 3, 7, 10], [2]],
  [/^m11/, "minor", [0, 3, 7, 10], [2, 5]],
  [/^m13/, "minor", [0, 3, 7, 10], [2, 9]],
  [/^m/, "minor", [0, 3, 7], []],
  [/^dimMaj7/, "diminished", [0, 3, 6, 11], []],
  [/^dim7/, "diminished", [0, 3, 6, 9], []],
  [/^dim/, "diminished", [0, 3, 6], []],
  [/^aug/, "major", [0, 4, 8], []],
  [/^69/, "major", [0, 4, 7, 9], [2]],
  [/^6/, "major", [0, 4, 7, 9], []],
  [/^7/, "dominant", [0, 4, 7, 10], []],
  [/^9/, "dominant", [0, 4, 7, 10], [2]],
  [/^11/, "dominant", [0, 4, 7, 10], [2, 5]],
  [/^13/, "dominant", [0, 4, 7, 10], [2, 9]],
  [/^/, "major", [0, 4, 7], []],
];

const without = (tones: number[], ...gone: number[]) => tones.filter((tone) => !gone.includes(tone));

const CHANGES: [RegExp, (chord: Chord) => void][] = [
  [/^sus2/, (c) => ((c.core = [...without(c.core, 3, 4), 2]), (c.sus = true))],
  [/^sus4?/, (c) => ((c.core = [...without(c.core, 3, 4), 5]), (c.sus = true))],
  [/^alt/, (c) => ((c.core = without(c.core, 7)), c.written.push(1, 3, 6, 8), (c.altered = true))],
  [/^b5/, (c) => (c.core = [...without(c.core, 7), 6])],
  [/^#5/, (c) => (c.core = [...without(c.core, 7), 8])],
  [/^b9/, (c) => ((c.written = [...without(c.written, 2), 1]), (c.altered = true))],
  [/^#9/, (c) => ((c.written = [...without(c.written, 2), 3]), (c.altered = true))],
  [/^#11/, (c) => c.written.push(6)],
  [/^b13/, (c) => ((c.written = [...without(c.written, 9), 8]), (c.altered = true))],
  [/^add11/, (c) => c.written.push(5)],
  [/^add9/, (c) => c.written.push(2)],
  [/^add13/, (c) => c.written.push(9)],
];

const CACHE = new Map<string, Chord | null>();

export const NO_CHORD = "N.C.";

export function parseChord(symbol: string): Chord | null {
  if (symbol === NO_CHORD) return null;
  const known = CACHE.get(symbol);
  if (known !== undefined) return known;
  const match = symbol.match(/^([A-G](?:bb|##|[#b])?)([^/]*)(?:\/([A-G](?:bb|##|[#b])?))?$/);
  if (!match) throw new Error(`"${symbol}" is not a chord symbol`);
  const [, root, body, bass] = match;
  const [pattern, family, core, written] = BASES.find(([test]) => test.test(body))!;
  const chord: Chord = { root: parsePitch(root), bass: bass ? parsePitch(bass) : undefined, body, family, core: [...core], written: [...written], altered: false, sus: false };
  let rest = body.replace(pattern, "");
  while (rest) {
    const change = CHANGES.find(([test]) => test.test(rest));
    if (!change) throw new Error(`"${symbol}" has an unknown part "${rest}"`);
    change[1](chord);
    rest = rest.replace(change[0], "");
  }
  CACHE.set(symbol, chord);
  return chord;
}

const AWKWARD: Record<Family, string[]> = {
  major: ["E#", "B#", "Fb"],
  minor: ["E#", "B#", "Fb", "Cb"],
  dominant: ["E#", "B#", "Fb", "Cb"],
  "half-diminished": ["E#", "B#", "Fb", "Cb"],
  diminished: ["E#", "B#", "Fb", "Cb"],
};

function respell(symbol: string, move: (pitch: Pitch, family: Family) => Pitch): string {
  const chord = parseChord(symbol);
  if (!chord) return symbol;
  const name = (pitch: Pitch) => nameOf(move(pitch, chord.family));
  return name(chord.root) + chord.body + (chord.bass ? `/${name(chord.bass)}` : "");
}

export const shiftSymbol = (symbol: string, interval: Interval) => respell(symbol, (pitch) => transposePitch(pitch, interval));

export const transposeSymbol = (symbol: string, interval: Interval) =>
  respell(symbol, (pitch, family) => simplify(transposePitch(pitch, interval), (moved) => Math.abs(moved.alter) > 1 || AWKWARD[family].includes(nameOf(moved))));
