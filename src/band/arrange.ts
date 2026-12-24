import { meters, type Chart } from "../music/chart.ts";
import { TICKS } from "../music/duration.ts";
import { bassPart, closing, OPENING, type Approach, type BassNote } from "./bass.ts";
import { drumPart, FRESH, type DrumCarry, type DrumHit } from "./drums.ts";
import { chorusOf, phrasesOf, type Cell, type Chorus } from "./form.ts";
import type { FeltCell, Groove } from "./grooves.ts";
import type { Kit } from "./kits.ts";
import { melodyPart, type MelodyNote } from "./melody.ts";
import { clamp, dice, mix } from "./random.ts";
import type { Tastes } from "./taste.ts";

export type Style = { groove: Groove; kit: Kit; tempo: number; swing?: number; tastes: Tastes };
export type Passage = { ticks: number; bars: Chorus["bars"]; bass: BassNote[]; drums: DrumHit[]; melody: MelodyNote[] };
export type Carry = { bass: Approach; drums: DrumCarry };
export type Turn = { number: number; last: boolean; carry: Carry };
export type Resume = { from: number; bass: Approach };

export const OPEN: Carry = { bass: OPENING, drums: FRESH };
const RINGING = TICKS * 6;
const ARC = [0, 0.28, 0.23, 0.36, 0.74, 1, 0.28, 0.97, 0.79];
const EVEN = 0.5;
const HARD = 0.72;

const swingOf = ({ groove, swing }: Style, bpm: number) => (groove.swings && swing !== undefined ? mix(EVEN, HARD, swing) : groove.pulse(bpm));
const arcAt = (number: number) => ARC[number === 1 ? 0 : 1 + ((number - 2) % (ARC.length - 1))];

function feltBy(cells: Cell[], { groove: { feel, lift }, tastes }: Style, seed: number, number: number): FeltCell[] {
  return phrasesOf(cells).flatMap((phrase, at) => {
    const staysCalm = !lift || dice(seed, number, at, 0)() < clamp((lift.from + 0.12 - tastes.bass.busy) / 0.3 + (number === 1 ? 0.25 : 0));
    return phrase.map((cell) => ({ ...cell, feel: staysCalm ? feel : lift }));
  });
}

export function countIn(chart: Chart, style: Style): Passage {
  const { cells, bpm } = chorusOf(chart, { last: false, compound: style.groove.compound });
  const { beats, unit } = cells[0];
  const ticks = beats * 2 * unit;
  const pickup = chart.bars[0].pickup ? [{ bar: 0, at: ticks - meters(chart)[0].ticks }] : [];
  const clicks = Array.from({ length: beats * 2 }, (_, beat) => beat).filter((beat) => beat >= beats || beat % 2 === 0);
  return { ticks, bars: [], bass: [], melody: melodyPart(chart, pickup, swingOf(style, bpm(style.tempo))), drums: clicks.map((beat) => ({ at: beat * unit, voice: "cross", gain: 0.7 })) };
}

export function chorus(chart: Chart, style: Style, seed: number, { number, last, carry }: Turn, resume?: Resume): { passage: Passage; carry: Carry } {
  const { groove, kit, tempo, tastes } = style;
  const { cells, bars, ticks, bpm } = chorusOf(chart, { last, compound: groove.compound });
  const felt = feltBy(cells, style, seed, number);
  const following = last ? cells.at(-1)!.harmony.at(-1) : cells[0].harmony[0];
  const speed = bpm(tempo);
  const shared = { swing: swingOf(style, speed), bpm: speed };
  const thrown = (part: number) => (...keys: number[]) => dice(seed, number, part, ...keys);
  const bass = bassPart(felt, following, resume?.bass ?? carry.bass, { ...shared, taste: tastes.bass, dice: thrown(1) }, resume?.from);
  const drums = drumPart(felt, carry.drums, { ...shared, groove, hands: kit.hands, taste: tastes.drums, arc: arcAt(number), closing: last, dice: thrown(2), take: dice(seed, 3) });
  const [before, latest] = bass.notes.slice(-2);
  return {
    passage: { ticks, bars, bass: bass.notes, drums: drums.hits, melody: melodyPart(chart, bars, shared.swing) },
    carry: { bass: latest ? { pitches: [before?.midi ?? latest.midi, latest.midi], goal: bass.goal } : (resume?.bass ?? carry.bass), drums: drums.carry },
  };
}

export function ending(chart: Chart, { groove, tastes }: Style, { bass }: Carry): Passage {
  const harmony = chorusOf(chart, { last: true, compound: groove.compound }).cells.at(-1)!.harmony.at(-1);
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
