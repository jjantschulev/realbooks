export const TICKS = 48;

const BASES: Record<string, number> = { w: 192, h: 96, q: 48, "8": 24, "16": 12, "32": 6 };
const PATTERN = /^(w|h|q|8|16|32)(\.{0,2})(t?)$/;

export type Duration = { base: string; dots: number; triplet: boolean; ticks: number };

export function parseDuration(token: string): Duration | null {
  const match = token.match(PATTERN);
  if (!match) return null;
  const [, base, dots, triplet] = match;
  const dotted = BASES[base] * (2 - 1 / 2 ** dots.length);
  return { base, dots: dots.length, triplet: triplet === "t", ticks: triplet ? (dotted * 2) / 3 : dotted };
}

export const ticksOf = (token: string) => parseDuration(token)!.ticks;

export function tripletGroups(tokens: string[]): number[][] {
  const groups: number[][] = [];
  let open: number[] = [];
  let length = 0;
  tokens.forEach((token, index) => {
    const { triplet, ticks } = parseDuration(token)!;
    if (!triplet) return;
    open.push(index);
    length += ticks;
    if (length % (TICKS / 2) === 0) {
      groups.push(open);
      open = [];
      length = 0;
    }
  });
  return open.length ? [...groups, open] : groups;
}
