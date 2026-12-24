import type { FeltCell } from "./grooves.ts";
import type { Hands } from "./kits.ts";
import { bookFor, choose, type Hit, type Phrase } from "./phrases.ts";
import { type Character, type Random } from "./random.ts";

const FEET = ["chick", "hat", "open"];
export const isRideOnly = ({ bars }: Phrase) => !bars.some((hits) => hits.some(({ voice }) => FEET.includes(voice)));

const cymbalOf = ({ bars }: Phrase) => {
  const voices = bars.flat().map(({ voice }) => voice).filter((voice) => voice !== "kick" && voice !== "chick");
  return voices.reduce((most, voice) => (voices.filter((other) => other === voice).length > voices.filter((other) => other === most).length ? voice : most), voices[0]);
};

const isPlain = ({ bars }: Phrase) => bars.flat().every(({ voice, beat }) => voice !== "ride" || beat % 1 === 0);

export type Timekeeping = { hands: Hands; wanted: Required<Character>; loose: number; bpm: number; isBusy: (cell: FeltCell) => boolean };
export type Kept = { phrase: Phrase; hits: Hit[] };

export function keepTime(phrase: FeltCell[], before: Phrase | undefined, random: Random, { hands, wanted, loose, bpm, isBusy }: Timekeeping): Kept[] {
  const { time: lines, comping } = bookFor(phrase[0].feel.drums, hands, phrase[0].beats);
  const calmWhenFast = (line: Phrase) => (bpm > 230 && isPlain(line) ? 3 : 1);
  const stays = before && lines.includes(before) && random() > 0.35 + 0.4 * wanted.out;
  const main = stays ? before : choose(lines, { out: isRideOnly(lines[0]) ? loose * 0.3 : wanted.out * 0.7, energy: wanted.energy }, bpm, random, calmWhenFast);
  let change: { phrase: Phrase; from: number } | undefined;
  return phrase.map((cell, at) => {
    const rides = isRideOnly(main);
    if (change && (!rides || at - change.from >= change.phrase.bars.length || isBusy(cell))) change = undefined;
    const chance = rides ? (isBusy(cell) ? 0 : 0.04 + 0.7 * loose) : !comping.length && cell.place % 4 === 3 ? 0.2 + 0.5 * wanted.out : 0;
    if (!change && random() < chance) {
      const others = lines.filter((line) => line !== main && cymbalOf(line) === cymbalOf(main) && isRideOnly(line) === rides);
      if (others.length) change = { phrase: choose(others, { out: rides ? 0.1 + 0.9 * loose : wanted.out + 0.15, energy: wanted.energy }, bpm, random), from: at };
    }
    const line = change?.phrase ?? main;
    const bar = line.bars[(change && rides ? at - change.from : cell.index) % line.bars.length];
    return { phrase: line, hits: bar };
  });
}
