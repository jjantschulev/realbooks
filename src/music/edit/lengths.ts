import { barTicks, type Event } from "../chart.ts";
import { ticksOf, type Tuplet } from "../duration.ts";

const sized = (tokens: string[]) => tokens.map((token) => ({ token, ticks: ticksOf(token) }));

const PLAIN = sized(["w.", "w", "h.", "h", "q.", "q", "8.", "8", "16.", "16", "32"]);
const WITHIN: Record<Tuplet, Size[]> = { 3: sized(["wt", "ht", "qt", "8t", "16t", "32t"]), 5: sized(["wq", "hq", "qq", "8q", "16q", "32q"]) };
const SIMPLE_RESTS = sized(["w", "h", "q", "8", "16", "32"]);
const COMPOUND_RESTS = sized(["h.", "q.", "8", "16", "32"]);

type Size = { token: string; ticks: number };

function fill(from: number, to: number, pick: (at: number, room: number) => Size | undefined): string[] | undefined {
  const tokens: string[] = [];
  for (let at = from; at < to; ) {
    const size = pick(at, to - at);
    if (!size) return undefined;
    tokens.push(size.token);
    at += size.ticks;
  }
  return tokens;
}

export const spelled = (ticks: number, within?: Tuplet) => fill(0, ticks, (_, room) => (within ? WITHIN[within] : PLAIN).find((size) => size.ticks <= room));

const rests = (tokens: string[] | undefined): Event[] | undefined => tokens?.map((duration) => ({ rest: true, duration }));

export function restsBetween(from: number, to: number, time: string): Event[] | undefined {
  const whole = from === 0 && to === barTicks(time) ? PLAIN.find(({ ticks }) => ticks === to) : undefined;
  const sizes = time.endsWith("/8") ? COMPOUND_RESTS : SIMPLE_RESTS;
  return rests(whole ? [whole.token] : fill(from, to, (at, room) => sizes.find(({ ticks }) => ticks <= room && at % ticks === 0)));
}

export const tupletRests = (tuplet: Tuplet, ticks: number, unit = ticks) => rests(fill(0, ticks, (_, room) => WITHIN[tuplet].find((size) => size.ticks <= Math.min(room, unit))));

export const tupletToken = (tuplet: Tuplet, ticks: number) => WITHIN[tuplet].find((size) => size.ticks <= ticks);
