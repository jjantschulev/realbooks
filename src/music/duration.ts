export const TICKS = 240;

const CHORD_GRID = 5;
export const tickOfBeat = (beat: number) => Math.round(((beat - 1) * TICKS) / CHORD_GRID) * CHORD_GRID;

const BASES: Record<string, number> = { w: 960, h: 480, q: 240, "8": 120, "16": 60, "32": 30 };
const PATTERN = /^(w|h|q|8|16|32)(\.{0,2})([tq]?)$/;

export type Tuplet = 3 | 5;
const MARKS: Record<string, Tuplet> = { t: 3, q: 5 };
const IN_THE_TIME_OF: Record<Tuplet, number> = { 3: 2, 5: 4 };

export const squeezed = (ticks: number, tuplet: Tuplet) => (ticks * IN_THE_TIME_OF[tuplet]) / tuplet;

export type Duration = { base: string; dots: number; tuplet?: Tuplet; ticks: number };

export function parseDuration(token: string): Duration | null {
  const match = token.match(PATTERN);
  if (!match) return null;
  const [, base, dots, mark] = match;
  const tuplet = MARKS[mark];
  const dotted = BASES[base] * (2 - 1 / 2 ** dots.length);
  return { base, dots: dots.length, tuplet, ticks: tuplet ? squeezed(dotted, tuplet) : dotted };
}

export const ticksOf = (token: string) => parseDuration(token)!.ticks;

export type TupletGroup = { count: Tuplet; members: number[]; ticks: number };
export const isWhole = ({ ticks }: TupletGroup) => ticks % (TICKS / 2) === 0;

export function tupletGroups(tokens: string[]): TupletGroup[] {
  const groups: TupletGroup[] = [];
  tokens.forEach((token, index) => {
    const { tuplet, ticks } = parseDuration(token)!;
    if (!tuplet) return;
    const last = groups.at(-1);
    if (!last || isWhole(last) || last.count !== tuplet) groups.push({ count: tuplet, members: [index], ticks });
    else {
      last.members.push(index);
      last.ticks += ticks;
    }
  });
  return groups;
}
