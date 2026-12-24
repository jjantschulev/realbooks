import { barTicks, type Event } from "../chart.ts";
import { ticksOf } from "../duration.ts";

const sized = (tokens: string[]) => tokens.map((token) => ({ token, ticks: ticksOf(token) }));

const PLAIN = sized(["w.", "w", "h.", "h", "q.", "q", "8.", "8", "16.", "16", "32"]);
const TRIPLET = sized(["wt", "ht", "qt", "8t", "16t", "32t"]);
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

export const spelled = (ticks: number, inTriplet = false) => fill(0, ticks, (_, room) => (inTriplet ? TRIPLET : PLAIN).find((size) => size.ticks <= room));

const rests = (tokens: string[] | undefined): Event[] | undefined => tokens?.map((duration) => ({ rest: true, duration }));

export function restsBetween(from: number, to: number, time: string): Event[] | undefined {
  const whole = from === 0 && to === barTicks(time) ? PLAIN.find(({ ticks }) => ticks === to) : undefined;
  const sizes = time.endsWith("/8") ? COMPOUND_RESTS : SIMPLE_RESTS;
  return rests(whole ? [whole.token] : fill(from, to, (at, room) => sizes.find(({ ticks }) => ticks <= room && at % ticks === 0)));
}

export const tripletRests = (ticks: number, unit: number) => rests(fill(0, ticks, (_, room) => TRIPLET.find((size) => size.ticks <= Math.min(room, unit))));

export const tripletToken = (ticks: number) => TRIPLET.find((size) => size.ticks <= ticks);
