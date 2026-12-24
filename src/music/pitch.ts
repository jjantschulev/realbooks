export type Pitch = { step: number; alter: number; octave: number };
export type Interval = { steps: number; semitones: number };

const LETTERS = "CDEFGAB";
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const mod = (n: number, m: number) => ((n % m) + m) % m;

export function parsePitch(name: string): Pitch {
  const match = name.match(/^([A-G])(bb|##|b|#)?(-?\d)?$/);
  if (!match) throw new Error(`"${name}" is not a pitch`);
  const [, letter, accidental = "", octave = "4"] = match;
  return { step: LETTERS.indexOf(letter), alter: accidental.startsWith("b") ? -accidental.length : accidental.length, octave: Number(octave) };
}

export const accidentalOf = (alter: number) => (alter < 0 ? "b".repeat(-alter) : "#".repeat(alter));
export const nameOf = (pitch: Pitch) => LETTERS[pitch.step] + accidentalOf(pitch.alter);
export const formatPitch = (pitch: Pitch) => nameOf(pitch) + pitch.octave;
export const midiOf = (pitch: Pitch) => NATURAL[pitch.step] + pitch.alter + 12 * (pitch.octave + 1);
export const pitchClass = (pitch: Pitch) => mod(NATURAL[pitch.step] + pitch.alter, 12);
export const staffPosition = (pitch: Pitch) => pitch.octave * 7 + pitch.step;

export function transposePitch(pitch: Pitch, { steps, semitones }: Interval): Pitch {
  const position = staffPosition(pitch) + steps;
  const step = mod(position, 7);
  const octave = Math.floor(position / 7);
  const alter = midiOf(pitch) + semitones - midiOf({ step, alter: 0, octave });
  return { step, alter, octave };
}

export function simplify(pitch: Pitch, isAwkward = (candidate: Pitch) => Math.abs(candidate.alter) > 1): Pitch {
  if (!isAwkward(pitch)) return pitch;
  const direction = Math.sign(pitch.alter);
  return transposePitch(pitch, { steps: direction, semitones: 0 });
}

export function intervalBetween(from: Pitch, to: Pitch): Interval {
  return { steps: staffPosition(to) - staffPosition(from), semitones: midiOf(to) - midiOf(from) };
}
