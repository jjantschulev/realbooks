import type { Pass, Turn } from "../music/arrangement.ts";
import { meters, type Chart } from "../music/chart.ts";
import { TICKS } from "../music/duration.ts";
import { bassSolo } from "./bass-solo.ts";
import { bassPart, closing, OPENING, type Approach, type BassNote } from "./bass.ts";
import { drumPart, FRESH, type DrumCarry, type DrumHit } from "./drums.ts";
import { chorusOf, phrasesOf, type Cell, type Chorus, type Harmony } from "./form.ts";
import type { FeltCell, Groove } from "./grooves.ts";
import type { Kit } from "./kits.ts";
import { melodyPart, type MelodyNote } from "./melody.ts";
import { clamp, dice, mix } from "./random.ts";
import type { Tastes } from "./taste.ts";

export type Style = { groove: Groove; kit: Kit; tempo: number; swing?: number; tastes: Tastes };
export type Passage = { ticks: number; bars: Chorus["bars"]; bass: BassNote[]; drums: DrumHit[]; melody: MelodyNote[] };
export type Carry = { bass: Approach; drums: DrumCarry };
export type Cue = { pass: Pass; next?: Pass; carry: Carry };
export type Resume = { from: number; bass: Approach };

export const OPEN: Carry = { bass: OPENING, drums: FRESH };
const RINGING = TICKS * 6;
const ARC = [0, 0.28, 0.23, 0.36, 0.74, 1, 0.28, 0.97, 0.79];
const EVEN = 0.5;
const HARD = 0.72;
const BRISK = 200;

const swingOf = ({ groove, swing }: Style, bpm: number) => (groove.swings && swing !== undefined ? mix(EVEN, HARD, swing) : groove.pulse(bpm));

function arcOf({ block, at: { time }, times, returns }: Pass): number {
  if (block.play !== "solo") return block.play === "head" && returns ? 0.3 : 0.05;
  if (!times) return ARC[time === 1 ? 0 : 1 + ((time - 2) % (ARC.length - 1))];
  return times === 1 ? 0.55 : mix(0.25, 1, (time - 1) / (times - 1));
}

const calmOf = ({ block, at: { time }, times }: Pass, bpm: number) => (block.play !== "solo" ? (bpm < BRISK ? 1 : 0.4) : !times && time === 1 ? 0.25 : 0);
const TURN_ARC: Record<Turn["by"], (arc: number) => number> = { you: (arc) => arc, bass: () => 0, drums: () => 0.8 };

const seedOf = ({ at: { block, time } }: Pass) => block * 128 + time;

function feltBy(cells: Cell[], pass: Pass, { groove: { feel, lift }, tastes }: Style, bpm: number, seed: number): FeltCell[] {
  const arc = arcOf(pass);
  return phrasesOf(cells).flatMap((phrase, at) => {
    const staysCalm = !lift || dice(seed, seedOf(pass), at, 0)() < clamp((lift.from + 0.12 - tastes.bass.busy) / 0.3 + calmOf(pass, bpm));
    return phrase.map((cell) => {
      const { by } = pass.turns.findLast(({ from }) => from <= cell.position)!;
      return { ...cell, feel: staysCalm ? feel : lift, by, arc: TURN_ARC[by](arc) };
    });
  });
}

const leadIn = (chart: Chart, ticks: number, next: Pass | undefined) => (next?.pickup === undefined ? [] : [{ bar: next.pickup, at: ticks - meters(chart)[next.pickup].ticks }]);

export function countIn(chart: Chart, style: Style, next: Pass): Passage {
  const { cells, bpm } = chorusOf(chart, next.bars.slice(0, 1), style.groove);
  const { beats, unit } = cells[0];
  const ticks = beats * 2 * unit;
  const clicks = Array.from({ length: beats * 2 }, (_, beat) => beat).filter((beat) => beat >= beats || beat % 2 === 0);
  return { ticks, bars: [], bass: [], melody: melodyPart(chart, leadIn(chart, ticks, next), swingOf(style, bpm(style.tempo))), drums: clicks.map((beat) => ({ at: beat * unit, voice: "cross", gain: 0.7 })) };
}

const restsFor = (notes: BassNote[], cells: FeltCell[]) => {
  const opens = (at: number) => cells.some((cell, index) => cell.by === "drums" && cells[index - 1]?.by !== "drums" && Math.abs(cell.at - at) < 1);
  return notes.flatMap((note) => (cells.findLast(({ at }) => at <= note.at + 0.01)?.by !== "drums" ? [note] : opens(note.at) ? [{ ...note, ticks: Math.min(note.ticks, TICKS / 2) }] : []));
};

export function perform(chart: Chart, style: Style, seed: number, { pass, next, carry }: Cue, resume?: Resume): { passage: Passage; carry: Carry } {
  const { groove, kit, tempo, tastes } = style;
  const { cells, bars, ticks, bpm } = chorusOf(chart, pass.bars, groove);
  if (next && next.at.block !== pass.at.block) cells.at(-1)!.closes = "block";
  const speed = bpm(tempo);
  const felt = feltBy(cells, pass, style, speed, seed);
  const ends = !next?.bars.length;
  const following = ends ? cells.at(-1)!.harmony.at(-1) : chorusOf(chart, next.bars.slice(0, 1), groove).cells[0].harmony[0];
  const shared = { swing: swingOf(style, speed), bpm: speed };
  const thrown = (part: number) => (...keys: number[]) => dice(seed, seedOf(pass), part, ...keys);
  const bassOptions = { ...shared, taste: tastes.bass, dice: thrown(1) };
  const walked = bassPart(felt, following, resume?.bass ?? carry.bass, bassOptions, resume?.from);
  const solos = pass.turns.filter(({ by }) => by === "bass").map(({ from, bars: count }) => felt.filter(({ position }) => position >= from && position < from + count));
  const isSolo = ({ at }: BassNote) => solos.some((turn) => at >= turn[0].at - 1 && at < turn.at(-1)!.at + turn.at(-1)!.beats * turn.at(-1)!.unit - 1);
  const afterTurn = (turn: FeltCell[]): Harmony | undefined => felt[turn.at(-1)!.index + 1]?.harmony[0] ?? following;
  const bass = [...restsFor(walked.notes, felt).filter((note) => !isSolo(note)), ...solos.flatMap((turn) => bassSolo(turn, afterTurn(turn), bassOptions))].sort((a, b) => a.at - b.at);
  const drums = drumPart(felt, carry.drums, { ...shared, groove, hands: kit.hands, taste: tastes.drums, closing: ends, dice: thrown(2), take: dice(seed, 3) });
  const [before, latest] = walked.notes.slice(-2);
  const sung = [...(pass.block.play === "solo" ? [] : bars), ...leadIn(chart, ticks, next)];
  return {
    passage: { ticks, bars, bass, drums: drums.hits, melody: melodyPart(chart, sung, shared.swing) },
    carry: { bass: latest ? { pitches: [before?.midi ?? latest.midi, latest.midi], goal: walked.goal } : (resume?.bass ?? carry.bass), drums: drums.carry },
  };
}

export function ringing(chart: Chart, last: Pass | undefined, { groove, tastes }: Style, { bass }: Carry): Passage {
  const harmony = last && chorusOf(chart, last.bars.slice(-1), groove).cells.at(-1)!.harmony.at(-1);
  const gain = mix(0.3, 0.55, tastes.drums.energy);
  return {
    ticks: RINGING, bars: [], melody: [],
    bass: harmony ? [closing(harmony, bass.goal, RINGING)] : [],
    drums: [{ at: 0, voice: groove.landings === "soft" ? "ride" : "crash", gain }, { at: 0, voice: "kick", gain }],
  };
}

export function splice(playing: Passage, fresh: Passage, from: number): Passage {
  const join = <T extends { at: number }>(before: T[], after: T[]) => [...before.filter(({ at }) => at < from), ...after.filter(({ at }) => at >= from)];
  return { ...fresh, bass: join(playing.bass, fresh.bass), drums: join(playing.drums, fresh.drums), melody: join(playing.melody, fresh.melody) };
}
