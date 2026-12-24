import type { FeltCell, Groove } from "./grooves.ts";
import type { Hands } from "./kits.ts";
import { beginning, bookFor, choose, type Hit, type Voice } from "./phrases.ts";
import { mix, pick, type Random } from "./random.ts";

type Rhythm = { strokes: number[]; energy: number; fastest: number };
const rhythm = (energy: number, fastest: number, ...strokes: number[]): Rhythm => ({ strokes, energy, fastest });
const ALWAYS = 400;

const SHARED = [rhythm(0.05, ALWAYS), rhythm(0.25, ALWAYS, 0), rhythm(0.35, 320, 0.5), rhythm(0.5, 320, 0, 0.5)];
const RHYTHMS = {
  swung: [...SHARED, rhythm(0.75, 235, 0, 0.33, 0.67), rhythm(0.9, 150, 0, 0.25, 0.51, 0.75), rhythm(1, 95, 0, 0.17, 0.33, 0.51, 0.67, 0.83)],
  even: [...SHARED, rhythm(0.6, 210, 0, 0.75), rhythm(0.7, 190, 0, 0.5, 0.75), rhythm(0.95, 185, 0, 0.25, 0.5, 0.75)],
  compound: [rhythm(0.05, ALWAYS), rhythm(0.25, ALWAYS, 0), rhythm(0.45, ALWAYS, 0, 0.67), rhythm(0.55, 200, 0.33, 0.67), rhythm(0.85, 200, 0, 0.33, 0.67)],
};

const PATHS: Voice[][] = [["snare"], ["snare", "high", "floor"], ["snare", "snare", "floor", "floor"], ["high", "high", "floor"], ["floor", "snare"], ["snare", "high"]];
const FORMS = ["mvme", "mmae", "mvae", "msme"];
const LEAST = 3;

type Motif = number[];
export type Soloing = { groove: Groove; hands: Hands; bpm: number; energy: number; out: number };

function motifFor(beats: number, random: Random, { groove, bpm, energy }: Soloing): Motif {
  const family = RHYTHMS[groove.compound ? "compound" : groove.swings ? "swung" : "even"].filter(({ fastest }) => bpm <= fastest);
  const draw = () => Array.from({ length: beats }, (_, beat) => pick(family, (each) => Math.exp(-(((each.energy - energy) / 0.4) ** 2)), random).strokes.map((stroke) => beat + stroke)).flat();
  return Array.from({ length: 8 }, draw).find((strokes) => strokes.length >= Math.min(LEAST, beats)) ?? Array.from({ length: beats }, (_, beat) => beat);
}

function played(motif: Motif, path: Voice[], energy: number, random: Random): Hit[] {
  const accent = Math.floor(random() * motif.length);
  return motif.flatMap((beat, at): Hit[] => {
    const voice = path[Math.min(path.length - 1, Math.floor((at * path.length) / motif.length))];
    const isStrong = at === accent || at === motif.length - 1;
    const gain = (isStrong ? 0.56 : beat % 1 ? 0.36 : 0.42) * mix(0.85, 1.1, energy);
    const crashes = isStrong && energy > 0.6 && random() < 0.18;
    return crashes ? [{ voice: "crash", beat, gain: 0.44 }, { voice: "kick", beat, gain: 0.5 }] : [{ voice, beat, gain }];
  });
}

const feet = (cell: FeltCell, hits: Hit[], random: Random): Hit[] => {
  const beats = Array.from({ length: cell.beats }, (_, beat) => beat);
  const isEmpty = (beat: number) => !hits.some((hit) => hit.beat >= beat && hit.beat < beat + 1);
  return [
    ...beats.filter((beat) => (cell.beats === 3 ? beat > 0 : beat % 2 === 1)).map((beat): Hit => ({ voice: "chick", beat, gain: 0.62 })),
    ...beats.filter((beat) => isEmpty(beat) && random() < 0.55).map((beat): Hit => ({ voice: "kick", beat: beat + (random() < 0.4 ? 0.5 : 0), gain: 0.44 })),
  ];
};

export function soloBars(cells: FeltCell[], random: Random, options: Soloing): Hit[][] {
  const { hands, bpm, energy, out } = options;
  const { beats, feel } = cells[0];
  const pathFor = () => pick(PATHS, (path) => (path.length === 1 ? 2 - out : 1), random);
  const said: Hit[][] = [];
  for (let from = 0; from < cells.length; from += FORMS[0].length) {
    const length = Math.min(FORMS[0].length, cells.length - from);
    const heat = energy + 0.15 * (from / cells.length);
    const motif = motifFor(beats, random, { ...options, energy: heat });
    const answer = motifFor(beats, random, { ...options, energy: heat + 0.1 });
    const home = pathFor();
    const form = pick(FORMS, () => 1, random).slice(-length);
    for (const letter of form) {
      if (letter === "s") said.push(played(motif.slice(0, Math.ceil(motif.length / 2)), home, heat - 0.1, random));
      else if (letter !== "e") said.push(played(letter === "a" ? answer : motif, letter === "m" ? home : pathFor(), heat, random));
      else {
        const book = bookFor(feel.drums, hands, beats);
        const fill = choose(book.fills, { out, energy: heat + 0.1 }, bpm, random, ({ bars }) => 0.1 + bars.flat().length).bars.at(-1)!;
        const start = Math.min(...fill.map(({ beat }) => beat));
        said.push([...played(answer, home, heat, random).filter(({ beat }) => beat < start - 0.2), ...fill]);
      }
    }
  }
  return cells.map((cell, at) => {
    const hits = beginning(said[at], cell.beats);
    return [...hits, ...feet(cell, hits, random).filter(({ voice, beat }) => !hits.some((hit) => hit.voice === voice && Math.abs(hit.beat - beat) < 0.1))];
  });
}
