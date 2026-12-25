import { lastHarmony, RINGING, type Outline, type Style } from "../band/arrange.ts";
import type { BassNote, DrumHit } from "../band/notes.ts";
import { mix } from "../band/random.ts";
import type { Pass } from "../music/arrangement.ts";
import type { Chart } from "../music/chart.ts";
import { REMEMBERED, type Chunk, type Said } from "./compose.ts";
import { closing } from "./render.ts";

export type Passage = Outline & { bass: BassNote[]; drums: DrumHit[]; said: Said[] };

const MARGIN = 60;

export const blank = (outline: Outline): Passage => ({ bass: [], drums: [], said: [], ...outline });

export function rewritten(playing: Passage, outline: Outline, from: number): Passage {
  const stays = <T extends { at: number }>(notes: T[]) => notes.filter(({ at }) => at < outline.ticks - MARGIN);
  const melody = [...playing.melody.filter(({ at }) => at < from), ...outline.melody.filter(({ at }) => at >= from)];
  return { ...outline, melody, bass: stays(playing.bass), drums: stays(playing.drums), said: stays(playing.said) };
}

export function joined(passage: Passage, { from, until, said, tie, bass, drums }: Chunk): Passage {
  const start = from - MARGIN;
  const around = <T extends { at: number }>(notes: T[], fresh: T[]) => [...notes.filter(({ at }) => at < start), ...fresh, ...notes.filter(({ at }) => at >= until - MARGIN)];
  const before = passage.bass.filter(({ at }) => at < start);
  const last = before.at(-1);
  const held = last && { ...last, ticks: tie ? from + tie - last.at : Math.min(last.ticks, from - last.at) };
  return { ...passage, bass: [...before.slice(0, -1), ...(held ? [held] : []), ...bass, ...passage.bass.filter(({ at }) => at >= until - MARGIN)], drums: around(passage.drums, drums), said: around(passage.said, said) };
}

export const remembered = (before: Said[], { said }: Passage, until = Infinity) => [...before, ...said.filter(({ at }) => at < until - MARGIN)].slice(-REMEMBERED);

export function ringing(chart: Chart, last: Pass | undefined, style: Style, before: Passage | undefined): Passage {
  const harmony = last && lastHarmony(chart, last, style);
  const gain = mix(0.3, 0.55, style.tastes.drums.drive);
  return {
    ...blank({ ticks: RINGING, bars: [], melody: [] }),
    bass: harmony ? [closing(harmony, before?.bass.at(-1)?.midi, RINGING)] : [],
    drums: [{ at: 0, voice: style.groove.landing, gain }, { at: 0, voice: "kick", gain }],
  };
}
