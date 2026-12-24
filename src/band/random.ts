export type Random = () => number;

export function seeded(seed: number): Random {
  let state = seed >>> 0;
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
  return options[at < 0 ? options.length - 1 : at];
}

export const spice = ({ weight, out = 0 }: { weight: number; out?: number }, adventure: number) => weight * Math.exp(-out * 5 * (1 - adventure));
