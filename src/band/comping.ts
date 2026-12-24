import type { FeltCell } from "./grooves.ts";
import type { Hands } from "./kits.ts";
import { beginning, bookFor, choose, type Hit, type Phrase, type Voice } from "./phrases.ts";
import { between, pick, type Character, type Corners, type Random } from "./random.ts";

const SHAPES: { bars: string; weight: Corners }[] = [
  { bars: "eees", weight: [35, 10, 10, 2] },
  { bars: "seae", weight: [25, 20, 20, 8] },
  { bars: "esea", weight: [15, 10, 15, 5] },
  { bars: "sesl", weight: [15, 25, 20, 15] },
  { bars: "sssl", weight: [5, 20, 10, 20] },
  { bars: "ssal", weight: [5, 15, 15, 25] },
  { bars: "3333", weight: [0, 0, 6, 16] },
];
const UNIT = 4;

export type Conversation = { hands: Hands; wanted: Required<Character>; activity: number; bpm: number };

const swapped: Partial<Record<Voice, Voice[]>> = { snare: ["kick", "cross", "high"], cross: ["snare"], kick: ["snare"], slap: ["kick"], high: ["floor"] };

function vary(phrase: Phrase, beats: number, random: Random, fresh: () => Phrase): Hit[][] {
  const { bars } = phrase;
  const dieRoll = random();
  if (dieRoll < 0.35) return bars;
  if (dieRoll < 0.55) {
    const shift = pick([-1, -0.5, 0.5, 1], () => 1, random);
    const moved = bars.map((hits) => hits.map((hit) => ({ ...hit, beat: hit.beat + shift })));
    if (moved.every((hits) => hits.every(({ beat }) => beat >= 0 && beat < beats))) return moved;
  }
  if (dieRoll < 0.75) return bars.map((hits) => hits.map((hit, at) => (at === hits.length - 1 && swapped[hit.voice] ? { ...hit, voice: pick(swapped[hit.voice]!, () => 1, random) } : hit)));
  if (dieRoll < 0.9) return bars.map((hits, bar) => (bar || hits.length < 2 ? [...hits, ...(bar ? [] : [{ voice: "kick" as Voice, beat: beats - 0.5, gain: 0.4 }])] : hits.slice(0, -1)));
  return fresh().bars;
}

function threeOverFour(cells: number, beats: number, random: Random): Hit[][] {
  const bars: Hit[][] = Array.from({ length: cells }, () => []);
  const start = pick([0.5, 1, 1.5], () => 1, random);
  const strokes: [number, Voice, number][] = [[0, "snare", 0.38], ...(random() < 0.6 ? [[1.5, "kick", 0.4] as [number, Voice, number]] : [])];
  for (let from = start; from < cells * beats; from += 3) {
    for (const [offset, voice, gain] of strokes) {
      const beat = from + offset;
      if (beat < cells * beats) bars[Math.floor(beat / beats)].push({ voice, gain, beat: beat % beats });
    }
  }
  return bars;
}

export function converse(phrase: FeltCell[], random: Random, { hands, wanted, activity, bpm }: Conversation): Hit[][] {
  const { beats, feel } = phrase[0];
  const { comping } = bookFor(feel.drums, hands, beats);
  const bars: Hit[][] = phrase.map(() => []);
  if (!comping.length) return bars;
  const speak = (energy: number, isLate = false) => choose(comping, { out: wanted.out, energy: wanted.energy + energy }, bpm, random, ({ bars }) => (isLate && (bars[0].at(-1)?.beat ?? 0) < beats - 1.5 ? 0.15 : 1));
  const motif = speak(0);
  let isStated = false;
  const place = (at: number, said: Hit[][]) => said.forEach((hits, bar) => at + bar < bars.length && (bars[at + bar] = beginning(hits, beats)));
  for (let from = (phrase.length % UNIT) - (phrase.length % UNIT ? UNIT : 0); from < phrase.length; from += UNIT) {
    const shape = pick(SHAPES, ({ bars, weight }) => (bars === "3333" && (beats !== 4 || from < 0) ? 0 : between(weight, { out: activity, energy: wanted.energy })), random).bars;
    if (shape === "3333") {
      place(from, threeOverFour(UNIT, beats, random));
      continue;
    }
    [...shape].forEach((letter, step) => {
      const at = from + step;
      if (at < 0 || letter === "e" || random() > 0.25 + 0.75 * activity) return;
      if (letter === "s") place(at, isStated ? vary(motif, beats, random, () => speak(0)) : motif.bars);
      else place(at, speak(letter === "a" ? 0.1 : 0.2, letter === "l").bars);
      isStated ||= letter === "s";
    });
  }
  return bars;
}
