import type { Chart } from "../music/chart.ts";
import { TICKS } from "../music/duration.ts";
import { bassLine, lastNote, type BassNote } from "./bass.ts";
import { drumPart, type DrumHit } from "./drums.ts";
import { chorusOf, type Chorus } from "./form.ts";
import type { Groove } from "./grooves.ts";
import { seeded } from "./random.ts";

export type Passage = { ticks: number; bars: Chorus["bars"]; bass: BassNote[]; drums: DrumHit[] };
export type Feel = { groove: Groove; tempo: number; adventure: number };

const RINGING = TICKS * 6;

export function countIn(chart: Chart): Passage {
  const { beats, unit } = chorusOf(chart, { last: false }).cells[0];
  const clicks = Array.from({ length: beats * 2 }, (_, beat) => beat).filter((beat) => beat >= beats || beat % 2 === 0);
  return { ticks: beats * 2 * unit, bars: [], bass: [], drums: clicks.map((beat) => ({ at: beat * unit, voice: "cross", gain: 0.7 })) };
}

export function chorus(chart: Chart, { groove, tempo, adventure }: Feel, seed: number, { number, last }: { number: number; last: boolean }): Passage {
  const { cells, bars, ticks } = chorusOf(chart, { last });
  const again = last ? chorusOf(chart, { last: false }).cells[0] : cells[0];
  const options = { adventure, swing: groove.swing(tempo), random: seeded(seed + number * 7919) };
  return {
    ticks, bars,
    bass: bassLine(cells, again, { book: groove.bass, ...options }),
    drums: drumPart(cells, number > 1, { book: groove.drums, ...options }),
  };
}

export function ending(chart: Chart): Passage {
  const chord = chorusOf(chart, { last: true }).cells.at(-1)!.harmony.at(-1)?.chord;
  return {
    ticks: RINGING, bars: [],
    bass: chord ? [lastNote(chord, RINGING)] : [],
    drums: [{ at: 0, voice: "crash", gain: 0.5 }, { at: 0, voice: "kick", gain: 0.5 }],
  };
}

export function splice(playing: Passage, fresh: Passage, from: number): Passage {
  const join = <T extends { at: number }>(before: T[], after: T[]) => [...before.filter(({ at }) => at < from), ...after.filter(({ at }) => at >= from)];
  return { ...fresh, bass: join(playing.bass, fresh.bass), drums: join(playing.drums, fresh.drums) };
}
