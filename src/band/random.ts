export type Random = () => number;

export function dice(...keys: number[]): Random {
  let state = keys.reduce((hash, key) => Math.imul(hash ^ Math.round(key), 0x9e3779b1) ^ (hash >>> 13), 0x5bd1e995) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(options: T[], weightOf: (option: T) => number, random: Random): T {
  const weights = options.map(weightOf);
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0);
  const at = weights.findIndex((weight) => (left -= weight) < 0);
  return options[at < 0 ? weights.indexOf(Math.max(...weights)) : at];
}

export const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
export const clamp = (value: number) => Math.min(1, Math.max(0, value));

const near = (distance: number, width: number) => Math.exp(-((distance / width) ** 2));

export type Character = { out?: number; energy?: number };
export const suits = ({ out = 0, energy = 0.45 }: Character, wanted: Required<Character>) =>
  near(out - wanted.out, out < wanted.out ? 0.6 : 0.15) * near(energy - wanted.energy, 0.35);

export type Corners = readonly [calmPlain: number, drivingPlain: number, calmWild: number, drivingWild: number];
export const between = ([calmPlain, drivingPlain, calmWild, drivingWild]: Corners, { out, energy }: Required<Character>) => mix(mix(calmPlain, drivingPlain, energy), mix(calmWild, drivingWild, energy), out);
