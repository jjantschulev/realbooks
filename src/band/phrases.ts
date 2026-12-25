import sweeps from "./sweeps.json" with { type: "json" };
import { pick, suits, type Character, type Random } from "./random.ts";

export const VOICES = ["ride", "bell", "crash", "chick", "hat", "open", "kick", "snare", "ghost", "cross", "high", "floor", "tap", "slap", "sweep", "swish"] as const;
export type Voice = (typeof VOICES)[number];
export type Hit = { voice: Voice; beat: number; gain: number };
type Sweep = Required<Character> & { id: string; min: number; max: number; bars: Hit[][] };

const hitsOf = (bar: string): Hit[] =>
  bar.split(" ").filter(Boolean).map((token) => {
    const [voice, beat, gain] = token.split(/[@:]/);
    return { voice: voice as Voice, beat: Number(beat) - 1, gain: Number(gain) };
  });

type Written = Omit<Sweep, "bars" | "min"> & { bars: string[]; min?: number };
const SWEEPS = (sweeps as Written[]).map((sweep): Sweep => ({ min: 0, ...sweep, bars: sweep.bars.map(hitsOf) }));

export const beginning = (hits: Hit[] = [], beats: number) => hits.filter(({ beat }) => beat < beats);

export function sweepFor(wanted: Required<Character>, bpm: number, random: Random): Sweep {
  const playable = SWEEPS.filter(({ min, max }) => bpm >= min && bpm <= max);
  return pick(playable.length ? playable : SWEEPS, (sweep) => suits(sweep, wanted) + 1e-9, random);
}
