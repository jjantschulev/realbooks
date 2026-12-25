import type { Pass, Turn } from "../music/arrangement.ts";
import { meters, type Chart } from "../music/chart.ts";
import { TICKS } from "../music/duration.ts";
import { chorusOf, type Chorus, type Harmony } from "./form.ts";
import type { FeltCell, Groove } from "./grooves.ts";
import type { Kit } from "./kits.ts";
import { melodyPart, type MelodyNote } from "./melody.ts";
import type { DrumHit } from "./notes.ts";
import { dice, mix, type Random } from "./random.ts";
import type { Tastes } from "./taste.ts";

export type Style = { groove: Groove; kit: Kit; tempo: number; swing?: number; tastes: Tastes };
export type Performance = { chart: Chart; style: Style; seed: number; pass: Pass; later: Pass[] };
export type Scene = Performance & { cells: FeltCell[]; melody?: MelodyNote[]; bpm: number; swing: number; dice: (...keys: number[]) => Random };
export type Outlook = { pass: Pass; cells: FeltCell[]; melody?: MelodyNote[] };

const ARC = [0, 0.28, 0.23, 0.36, 0.74, 1, 0.28, 0.97, 0.79];
const EVEN = 0.5;
export const FORESEEN = 16;
const HARD = 0.72;

const swingOf = ({ groove, swing }: Style, bpm: number) => (groove.swings && swing !== undefined ? mix(EVEN, HARD, swing) : groove.pulse(bpm));

function arcOf({ block, at: { time }, times, returns }: Pass): number {
  if (block.play !== "solo") return block.play === "head" && returns ? 0.3 : 0.05;
  if (!times) return ARC[time === 1 ? 0 : 1 + ((time - 2) % (ARC.length - 1))];
  return times === 1 ? 0.55 : mix(0.25, 1, (time - 1) / (times - 1));
}

const TURN_ARC: Record<Turn["by"], (arc: number) => number> = { you: (arc) => arc, bass: () => 0, drums: () => 0.8 };

function outlookOf(chart: Chart, pass: Pass, { groove }: Style, swing: number): Outlook {
  const { cells, bars } = chorusOf(chart, pass.bars, groove);
  const arc = arcOf(pass);
  const melody = pass.block.play === "solo" ? [] : melodyPart(chart, bars, swing);
  return {
    pass,
    cells: cells.map((cell) => {
      const { by } = pass.turns.findLast(({ from }) => from <= cell.position)!;
      return { ...cell, by, arc: TURN_ARC[by](arc) };
    }),
    melody: melody.length ? melody : undefined,
  };
}

export function sceneOf(performance: Performance): Scene {
  const { chart, style, seed, pass } = performance;
  const { bpm } = chorusOf(chart, pass.bars.slice(0, 1), style.groove);
  const speed = bpm(style.tempo);
  const swing = swingOf(style, speed);
  return { ...performance, ...outlookOf(chart, pass, style, swing), bpm: speed, swing, dice: (...keys) => dice(seed, pass.at.block, pass.at.time, ...keys) };
}

export function ahead({ chart, style, later }: Performance, swing: number): { barsAfter: number; outlooks: (Outlook & { barsAfter: number })[] } {
  const counts = later.map(({ bars }) => bars.length);
  const from = (at: number) => counts.slice(at).reduce((sum, count) => sum + count, 0);
  return { barsAfter: from(0), outlooks: later.flatMap((pass, at) => (pass.bars.length ? [{ ...outlookOf(chart, pass, style, swing), barsAfter: from(at + 1) }] : [])) };
}

const leadIn = (chart: Chart, ticks: number, next: Pass | undefined) => (next?.pickup === undefined ? [] : [{ bar: next.pickup, at: ticks - meters(chart)[next.pickup].ticks }]);

export type Outline = { ticks: number; bars: Chorus["bars"]; melody: MelodyNote[] };

export function outlineOf({ chart, style, pass, later: [next] }: Performance): Outline {
  const { bars, ticks, bpm } = chorusOf(chart, pass.bars, style.groove);
  const sung = [...(pass.block.play === "solo" ? [] : bars), ...leadIn(chart, ticks, next)];
  return { ticks, bars, melody: melodyPart(chart, sung, swingOf(style, bpm(style.tempo))) };
}

export function countIn(chart: Chart, style: Style, next: Pass): Outline & { drums: DrumHit[] } {
  const { cells, bpm } = chorusOf(chart, next.bars.slice(0, 1), style.groove);
  const { beats, unit } = cells[0];
  const ticks = beats * 2 * unit;
  const clicks = Array.from({ length: beats * 2 }, (_, beat) => beat).filter((beat) => beat >= beats || beat % 2 === 0);
  return { ticks, bars: [], melody: melodyPart(chart, leadIn(chart, ticks, next), swingOf(style, bpm(style.tempo))), drums: clicks.map((beat) => ({ at: beat * unit, voice: "cross", gain: 0.7 })) };
}

export const RINGING = TICKS * 6;
export const lastHarmony = (chart: Chart, last: Pass, { groove }: Style) => chorusOf(chart, last.bars.slice(-1), groove).cells.at(-1)!.harmony.at(-1);
