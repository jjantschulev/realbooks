import { isNote, lengthOf, meters, type Chart, type Note } from "./chart.ts";
import { TICKS } from "./duration.ts";
import { playOrder } from "./timeline.ts";

export type Syllable = { text: string; joins: "word" | "hyphen"; holds: boolean };
export type Lyrics = Map<string, (Syllable | undefined)[]>;
export type Setting = { lyrics: Lyrics; leftOut: string[] };

export const LYRICS_LIMIT = 8000;
const HOLD = "_";

type Sung = { key: string; verse: number; ticks: number; gap: number; strong: boolean; optional: boolean };

function sungNotes(chart: Chart): Sung[] {
  const timing = meters(chart);
  const visits = new Map<number, number>();
  const notes: (Sung & { note: Note; at: number })[] = [];
  let start = 0;
  for (const bar of playOrder(chart, { first: true })) {
    const verse = visits.get(bar) ?? 0;
    visits.set(bar, verse + 1);
    const events = chart.bars[bar].notes ?? [];
    events.forEach((event, index) => {
      if (!isNote(event)) return;
      const offset = lengthOf(events.slice(0, index));
      const at = start + offset;
      const ticks = lengthOf([event]);
      const last = notes.at(-1);
      if (last?.note.tie && last.note.pitch === event.pitch && last.at + lengthOf([last.note]) === at) {
        Object.assign(last, { ticks: last.ticks + ticks, note: event, at });
        return;
      }
      notes.push({ key: `${bar}:${index}`, verse, ticks, gap: 0, strong: offset % (TICKS * 2) === 0, optional: event.optional === true, note: event, at });
    });
    start += timing[bar].ticks;
  }
  notes.forEach((note, index) => (note.gap = (notes[index + 1]?.at ?? start) - (note.at + lengthOf([note.note]))));
  return notes;
}

const syllablesOf = (line: string): Syllable[] =>
  line.replace(/[–—]/g, " ").trim().split(/\s+/).flatMap((word) =>
    word.split("-").filter(Boolean).flatMap((part, at, parts): Syllable[] => {
      const [text, ...holds] = part.split(HOLD);
      const joins = at < parts.length - 1 ? "hyphen" : "word";
      return [...(text ? [{ text, joins, holds: false } as const] : []), ...holds.map(() => ({ text: "", joins, holds: true }) as const)];
    }),
  );

const SPARE = 0.7;
const SQUEEZED = 2.5;
const LEFT_OUT = 6;
const MOST_SQUEEZED = 2;
const breath = ({ ticks, gap }: Sung) => Math.min(3, ticks / TICKS / 2 + gap / TICKS);

function share(lines: Syllable[][], notes: Sung[]): number[] {
  const misfit = (line: Syllable[], count: number) => (count >= line.length ? (count - line.length) * SPARE : line.length - count > MOST_SQUEEZED ? Infinity : (line.length - count) * SQUEEZED);
  let costs = Array.from({ length: notes.length + 1 }, (_, at) => (at ? Infinity : 0));
  const trail = lines.map((line) => {
    const from: number[] = [];
    costs = costs.map((skipped, end) => {
      let best = skipped + LEFT_OUT;
      from[end] = end;
      for (let start = Math.max(0, end - line.length - 12); start < end; start++) {
        const cost = costs[start] + misfit(line, end - start) - breath(notes[end - 1]);
        if (cost < best) [best, from[end]] = [cost, start];
      }
      return best;
    });
    return from;
  });
  const rest = costs.map((cost, end) => cost + (notes.length - end) * 0.4);
  let end = rest.indexOf(Math.min(...rest));
  return trail.reverse().map((from) => {
    const here = end;
    end = from[here];
    return here;
  }).reverse();
}

function fit(line: Syllable[], notes: Sung[]): (Syllable | undefined)[] {
  const spare = Math.max(0, notes.length - line.length);
  const ease = ({ ticks, strong, optional }: Sung) => (optional ? 0 : ticks / TICKS + (strong ? 1 : 0));
  const silent = new Set(notes.slice(1).sort((a, b) => ease(a) - ease(b)).slice(0, spare));
  let next = 0;
  const sung = notes.map((note): Syllable | undefined => (silent.has(note) ? undefined : line[next++]));
  const left = line.slice(next).filter(({ text }) => text);
  const last = sung.findLast((syllable) => syllable);
  if (last && left.length) sung[sung.lastIndexOf(last)] = { ...left.at(-1)!, text: [last, ...left].map(({ text, joins }, at) => text + (at === left.length ? "" : joins === "hyphen" ? "" : " ")).join("") };
  return sung;
}

export function setLyrics(chart: Chart, text: string): Setting {
  const lyrics: Lyrics = new Map();
  const notes = sungNotes(chart);
  const written = text.split("\n").filter((line) => line.trim());
  if (!written.length || !notes.length) return { lyrics, leftOut: written };
  const lines = written.map(syllablesOf);
  const ends = share(lines, notes);
  lines.forEach((line, at) => {
    const under = notes.slice(ends[at - 1] ?? 0, ends[at]);
    fit(line, under).forEach((syllable, place) => {
      const { key, verse } = under[place];
      const verses = lyrics.get(key) ?? [];
      verses[verse] = syllable?.text ? syllable : undefined;
      lyrics.set(key, verses);
    });
  });
  return { lyrics, leftOut: written.filter((_, at) => ends[at] === (ends[at - 1] ?? 0)) };
}
