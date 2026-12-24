import { isNote, type Chart } from "../music/chart.ts";
import { TICKS } from "../music/duration.ts";
import { soundsIn } from "../music/edit/notes.ts";
import { midiOf, parsePitch } from "../music/pitch.ts";

export type MelodyNote = { at: number; ticks: number; midi: number };

const HALF = TICKS / 2;

function swung(tick: number, swing: number): number {
  const beat = Math.floor(tick / TICKS) * TICKS;
  const inside = tick - beat;
  const late = swing * TICKS;
  return beat + (inside < HALF ? (inside / HALF) * late : late + ((inside - HALF) / HALF) * (TICKS - late));
}

export function melodyPart(chart: Chart, bars: { bar: number; at: number }[], swing: number): MelodyNote[] {
  const played: MelodyNote[] = [];
  let holds = false;
  for (const { bar, at } of bars) {
    for (const { event, from, to, triplet } of soundsIn(chart.bars[bar].notes ?? [])) {
      const [start, end] = [at + from, at + to].map((tick) => (triplet ? tick : swung(tick, swing)));
      const last = played.at(-1);
      const midi = isNote(event) ? midiOf(parsePitch(event.pitch)) : undefined;
      if (holds && last && last.midi === midi) last.ticks = end - last.at;
      else if (midi !== undefined) played.push({ at: start, ticks: end - start, midi });
      holds = isNote(event) && event.tie === true;
    }
  }
  return played;
}
