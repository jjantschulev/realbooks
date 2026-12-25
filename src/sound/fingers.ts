import type { BassNote } from "../band/notes.ts";
import { dice } from "../band/random.ts";
import { TICKS } from "../music/duration.ts";

export type Pluck = BassNote & { string: number; fret: number; joined: boolean; glide: number; ring: number; lasts: number; vibrato: boolean; stops: boolean };

export const STRINGS = [28, 33, 38, 43];
const SPAN = 2;
const REACH = 4;
const HIGH = 7;
const IMPOSSIBLE = 50;

const QUICK = 0.32;
const LONG = 1.1;
const HELD = 0.5;
const SLOW = 100;

type Grip = { string: number; fret: number; hand: number; cost: number; from?: Grip };

const OPEN: Grip = { string: 1, fret: 1, hand: 1, cost: 0 };

function grab(from: Grip, note: BassNote, string: number, gap: number, seconds: number): Grip {
  const fret = note.midi - STRINGS[string];
  const hand = fret === 0 ? from.hand : Math.max(1, Math.min(fret, Math.max(from.hand, fret - SPAN)));
  const hurry = 0.35 + 0.12 / Math.max(gap, 0.06);
  const cost =
    Math.abs(hand - from.hand) * hurry +
    Math.abs(string - from.string) * 0.3 +
    Math.max(0, fret - HIGH) * 0.35 +
    (fret === 0 ? (seconds > LONG ? 1.5 : -0.2) : 0) +
    (note.touch === "hammer" || note.touch === "slide" ? Number(string !== from.string || fret === 0) * IMPOSSIBLE : 0);
  return { string, fret, hand, cost: from.cost + cost, from };
}

function grips(notes: BassNote[], perTick: number): Grip[] {
  let ends: Grip[] = [OPEN];
  notes.forEach((note, at) => {
    const gap = at ? (note.at - notes[at - 1].at) * perTick : 1;
    const reachable = STRINGS.flatMap((open, string) => (note.midi >= open ? ends.map((end) => grab(end, note, string, gap, note.ticks * perTick)) : []));
    const best = new Map<string, Grip>();
    for (const grip of reachable) {
      const key = `${grip.string}:${grip.hand}`;
      if (grip.cost < (best.get(key)?.cost ?? Infinity)) best.set(key, grip);
    }
    ends = [...best.values()];
  });
  const path: Grip[] = [];
  for (let grip: Grip | undefined = ends.reduce((a, b) => (b.cost < a.cost ? b : a)); grip?.from; grip = grip.from) path.push(grip);
  return path.reverse();
}

const CONSONANT = new Set([0, 3, 4, 5, 7, 8, 9]);

function ringing(notes: BassNote[], path: Grip[], at: number): number {
  const { midi, at: start, ticks } = notes[at];
  let end = start + ticks;
  for (let next = at + 1; next < notes.length && notes[next].at < start + ticks + TICKS; next++) {
    if (path[next].string === path[at].string || !CONSONANT.has(Math.abs(notes[next].midi - midi) % 12)) return Math.max(0, Math.min(end, notes[next].at) - start - ticks);
    end = notes[next].at + notes[next].ticks;
  }
  return Math.max(0, Math.min(end, start + ticks + TICKS) - start - ticks);
}

const isOnBeat = (at: number) => Math.min(at % TICKS, TICKS - (at % TICKS)) < TICKS / 10;

export function fingers(notes: BassNote[], tempo: number): Pluck[] {
  if (!notes.length) return [];
  const perTick = 60 / tempo / TICKS;
  const path = grips(notes, perTick);
  const plucks: Pluck[] = [];
  notes.forEach((note, at) => {
    const { string, fret } = path[at];
    const seconds = note.ticks * perTick;
    const [before, after] = [notes[at - 1], notes[at + 1]];
    const move = before ? note.midi - before.midi : 0;
    const flows = before !== undefined && path[at - 1].string === string && before.touch !== "dead" && before.at + before.ticks > note.at - TICKS / 8 && move !== 0 && Math.abs(move) <= REACH;
    const isQuick = seconds <= QUICK && !isOnBeat(note.at) && Math.abs(move) <= 2 && !plucks[at - 1]?.joined;
    const joined = flows && (note.touch === "hammer" || note.touch === "slide" || (note.touch === undefined && isQuick));
    const slides = note.touch === "slide" || (note.touch === undefined && !joined && fret > 2 && seconds >= HELD && isOnBeat(note.at) && dice(note.at, note.midi, before?.midi ?? 0, 29)() < (seconds >= LONG ? 0.2 : 0.07));
    const approach = move < 0 ? 1 : -1;
    plucks.push({
      ...note,
      string,
      fret,
      joined,
      glide: !slides ? 0 : joined ? -move : approach * (Math.abs(move) > 2 ? 2 : 1),
      ring: fret === 0 && note.touch !== "dead" ? ringing(notes, path, at) : 0,
      lasts: note.ticks,
      vibrato: fret > 0 && seconds >= LONG && tempo <= SLOW && note.touch !== "dead",
      stops: after === undefined ? false : after.at - note.at - note.ticks >= TICKS / 2,
    });
  });
  for (let at = plucks.length - 2; at >= 0; at--) if (plucks[at + 1].joined) plucks[at].lasts += plucks[at + 1].lasts;
  return plucks;
}
