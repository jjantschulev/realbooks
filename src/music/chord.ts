import { isCore, readParts, SEMITONES, writeParts, type Part } from "./parts.ts";
import { nameOf, parsePitch, pitchClass, simplify, transposePitch, type Interval, type Pitch } from "./pitch.ts";

export type Family = "major" | "minor" | "dominant" | "half-diminished" | "diminished";

export type Chord = {
  root: Pitch;
  bass?: Pitch;
  parts: Part[];
  body: string;
  family: Family;
  core: number[];
  written: number[];
  altered: boolean;
  sus: boolean;
};

export const NO_CHORD = "N.C.";

function familyOf(parts: Part[]): Family {
  if (parts.includes("b3") && parts.includes("b5")) return parts.includes("b7") ? "half-diminished" : "diminished";
  if (parts.includes("b3")) return "minor";
  return parts.includes("b7") ? "dominant" : "major";
}

function chordOf(root: Pitch, parts: Part[], bass?: Pitch): Chord {
  const has = (...some: Part[]) => some.some((part) => parts.includes(part));
  return {
    root,
    bass,
    parts,
    body: writeParts(parts),
    family: familyOf(parts),
    core: [0, ...parts.filter(isCore).map((part) => SEMITONES[part])],
    written: parts.filter((part) => !isCore(part)).map((part) => SEMITONES[part]),
    altered: has("b9", "#9", "b13"),
    sus: has("sus2", "sus4"),
  };
}

export const writeChord = (root: string, parts: Part[], bass?: string) =>
  root + writeParts(parts) + (bass && pitchClass(parsePitch(bass)) !== pitchClass(parsePitch(root)) ? `/${bass}` : "");

const CACHE = new Map<string, Chord>();

export function parseChord(symbol: string): Chord | null {
  if (symbol === NO_CHORD) return null;
  const known = CACHE.get(symbol);
  if (known) return known;
  const match = symbol.match(/^([A-G](?:bb|##|[#b])?)([^/]*)(?:\/([A-G](?:bb|##|[#b])?))?$/);
  if (!match) throw new Error(`"${symbol}" is not a chord symbol`);
  const [, root, body, bass] = match;
  try {
    const chord = chordOf(parsePitch(root), readParts(body), bass ? parsePitch(bass) : undefined);
    CACHE.set(symbol, chord);
    return chord;
  } catch (error) {
    throw new Error(`"${symbol}" has an ${(error as Error).message}`);
  }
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
