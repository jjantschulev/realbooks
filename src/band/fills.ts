import type { Close } from "./form.ts";
import type { FeltCell } from "./grooves.ts";
import type { Hands } from "./kits.ts";
import { bookFor, choose, type Hit, type Phrase } from "./phrases.ts";
import { between, mix, pick, type Character, type Corners, type Random } from "./random.ts";

const CHANCES: Record<Close, Corners> = { four: [0.03, 0.12, 0.3, 0.5], phrase: [0.3, 0.55, 0.55, 0.75], section: [0.5, 0.8, 0.7, 0.9], form: [0.75, 1, 0.85, 1], block: [1, 1, 1, 1] };
const LENGTHS: Record<Close, [number, number]> = { four: [0.5, 1.2], phrase: [0.8, 2.2], section: [1.2, 3.5], form: [1.8, 4.2], block: [2, 4.6] };
const USUAL = 0.425;
const MEMORY = 4;

export type Filling = { hands: Hands; wanted: Required<Character>; amount: number; bpm: number };
export type Fill = { id: string; bars: Hit[][] };

const lengthOf = ({ bars }: Phrase, beats: number) => bars.length * beats - bars[0][0].beat;

export function fillFor(cell: FeltCell, recent: string[], random: Random, { hands, wanted, amount, bpm }: Filling): Fill | undefined {
  const { closes, beats, feel } = cell;
  if (!closes || beats < 2 || random() >= between(CHANCES[closes], wanted) * (amount / USUAL)) return undefined;
  const book = bookFor(feel.drums, hands, beats);
  const [short, long] = LENGTHS[closes];
  const pace = bpm > 230 ? 2 : 1;
  const target = Math.min(bpm < 80 ? 2 : 8, mix(short, long, wanted.energy) * pace);
  const fresh = book.fills.filter(({ id }) => !recent.slice(-MEMORY).includes(id));
  const fill = choose(fresh, wanted, bpm, random, (phrase) => Math.exp(-((lengthOf(phrase, book.beats) - target) ** 2)));
  const offset = book.beats - beats;
  return { id: fill.id, bars: fill.bars.map((hits) => hits.map((hit) => ({ ...hit, beat: hit.beat - offset })).filter(({ beat }) => beat >= 0)) };
}

export type Landing = "none" | "soft" | "crash" | "early" | "push" | "late" | "ponche";
export type LandingStyle = "cymbals" | "soft" | "latin";

const LANDINGS: Record<LandingStyle, Partial<Record<Landing, Corners>>> = {
  cymbals: { none: [45, 15, 35, 10], soft: [35, 20, 20, 10], crash: [10, 50, 10, 30], early: [2, 5, 15, 25], push: [8, 10, 10, 5], late: [0, 0, 10, 20] },
  soft: { none: [60, 45, 60, 45], soft: [40, 55, 40, 55] },
  latin: { none: [45, 20, 45, 20], ponche: [35, 45, 35, 45], crash: [10, 35, 15, 35] },
};
const LOUD: Landing[] = ["crash", "early", "late", "ponche"];
export const isLoud = (landing: Landing) => LOUD.includes(landing);
export const restBetweenCrashes = (wanted: Required<Character>) => between([40, 9, 24, 6], wanted);

export const landingAfter = (style: LandingStyle, mayCrash: boolean, wanted: Required<Character>, random: Random): Landing =>
  pick(Object.entries(LANDINGS[style]) as [Landing, Corners][], ([landing, weight]) => (isLoud(landing) && !mayCrash ? 0 : between(weight, wanted)), random)[0];

const hit = (voice: Hit["voice"], beat: number, gain: number): Hit => ({ voice, beat, gain });

export const departing = (landing: Landing, beats: number): Hit[] =>
  landing === "early" ? [hit("crash", beats - 0.5, 0.46), hit("kick", beats - 0.5, 0.48)] : landing === "ponche" ? [hit("crash", beats - 1, 0.4), hit("kick", beats - 1, 0.5)] : landing === "push" ? [hit("kick", beats - 1, 0.5)] : [];

export const arriving = (landing: Landing): Hit[] =>
  landing === "soft" ? [hit("ride", 0, 0.85), hit("kick", 0, 0.32)] : landing === "crash" ? [hit("crash", 0, 0.5), hit("kick", 0, 0.5)] : landing === "late" ? [hit("crash", 1.5, 0.44), hit("kick", 1.5, 0.46)] : [];

export const leavesOneEmpty = (landing: Landing) => landing === "early" || landing === "ponche";
