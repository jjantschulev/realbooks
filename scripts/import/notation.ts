import { isNote, type Event } from "../../src/music/chart.ts";
import { parseDuration } from "../../src/music/duration.ts";
import { formatPitch, midiOf, parsePitch } from "../../src/music/pitch.ts";

const PLAIN = ["w.", "w", "h.", "h", "q.", "q", "8.", "8", "16", "32"].map((token) => ({ token, ticks: parseDuration(token)!.ticks }));
const BEAT = 240;
const THIRD = 80;

export function tokensFor(ticks: number): string[] {
  const tokens: string[] = [];
  let rest = ticks;
  while (rest > 0) {
    const next = PLAIN.find((each) => each.ticks <= rest);
    if (!next) throw new Error(`${ticks} ticks have no notation`);
    tokens.push(next.token);
    rest -= next.ticks;
  }
  return tokens;
}

export const restsFor = (ticks: number): Event[] => tokensFor(ticks).reverse().map((duration) => ({ rest: true, duration }));

type Sung = { start: number; end: number; pitch: string };

function piecesOf(start: number, end: number, triplets: Set<number>): { from: number; duration: string }[] {
  const pieces: { from: number; duration: string }[] = [];
  let from = start;
  while (from < end) {
    const beat = Math.floor(from / BEAT);
    if (triplets.has(beat)) {
      const until = Math.min(end, (beat + 1) * BEAT);
      const thirds = (until - from) / THIRD;
      if (!Number.isInteger(thirds)) throw new Error("a rhythm between the triplets");
      if (thirds === 3) pieces.push({ from, duration: "q" });
      else pieces.push({ from, duration: thirds === 2 ? "qt" : "8t" });
      from = until;
      continue;
    }
    let until = end;
    for (let next = beat + 1; next * BEAT < end; next++) if (triplets.has(next)) { until = next * BEAT; break; }
    if (from % BEAT && until > (beat + 1) * BEAT && from % (BEAT / 2)) until = (beat + 1) * BEAT;
    for (const duration of from % BEAT ? tokensFor(until - from).reverse() : tokensFor(until - from)) {
      pieces.push({ from, duration });
      from += parseDuration(duration)!.ticks;
    }
  }
  return pieces;
}

export function notate(sung: Sung[], length: number, bar: number): Event[][] {
  const triplets = new Set(sung.flatMap(({ start, end }) => [start, end]).filter((tick) => tick % 30).map((tick) => Math.floor(tick / BEAT)));
  const bars: Event[][] = Array.from({ length }, () => []);
  const write = (start: number, end: number, pitch?: string) => {
    for (let from = start; from < end; ) {
      const index = Math.floor(from / bar);
      const until = Math.min(end, (index + 1) * bar);
      for (const piece of piecesOf(from, until, triplets)) {
        const isLast = piece.from + parseDuration(piece.duration)!.ticks >= end;
        bars[index].push(pitch ? { pitch, duration: piece.duration, ...(!isLast && { tie: true as const }) } : { rest: true, duration: piece.duration });
      }
      from = until;
    }
  };
  let now = 0;
  for (const { start, end, pitch } of sung.toSorted((one, other) => one.start - other.start)) {
    if (start < now) throw new Error("two notes at once");
    write(now, start);
    write(start, Math.min(end, length * bar), pitch);
    now = Math.min(end, length * bar);
  }
  write(now, length * bar);
  return bars;
}

const LOW = 63;
const HIGH = 80;

export function inRange(bars: (Event[] | undefined)[]): (Event[] | undefined)[] {
  const heights = bars.flatMap((events) => (events ?? []).filter(isNote).map(({ pitch }) => midiOf(parsePitch(pitch)))).sort((one, other) => one - other);
  const middle = heights[heights.length >> 1];
  const octaves = middle < LOW ? Math.ceil((LOW - middle) / 12) : middle > HIGH ? -Math.ceil((middle - HIGH) / 12) : 0;
  if (!octaves) return bars;
  const moved = (pitch: string) => {
    const place = parsePitch(pitch);
    return formatPitch({ ...place, octave: place.octave + octaves });
  };
  return bars.map((events) => events?.map((event) => (isNote(event) ? { ...event, pitch: moved(event.pitch), ...(event.grace && { grace: event.grace.map(moved) }) } : event)));
}
