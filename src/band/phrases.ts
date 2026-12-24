import library from "./phrases.json" with { type: "json" };
import type { Hands } from "./kits.ts";
import { pick, suits, type Character, type Random } from "./random.ts";

export const VOICES = ["ride", "bell", "crash", "chick", "hat", "open", "kick", "snare", "ghost", "cross", "high", "floor", "tap", "slap", "sweep", "swish"] as const;
export type Voice = (typeof VOICES)[number];
export type Hit = { voice: Voice; beat: number; gain: number };
export type Phrase = Required<Character> & { id: string; min: number; max: number; bars: Hit[][] };
export type BookId = keyof typeof library;
type Book = { time: Phrase[]; comping: Phrase[]; fills: Phrase[]; beats: number };

const hitsOf = (bar: string): Hit[] =>
  bar.split(" ").filter(Boolean).map((token) => {
    const [voice, beat, gain] = token.split(/[@:]/);
    return { voice: voice as Voice, beat: Number(beat) - 1, gain: Number(gain) };
  });

type Written = Omit<Phrase, "bars" | "min"> & { bars: string[]; min?: number };
const read = (phrases: Written[] = []): Phrase[] => phrases.map((phrase) => ({ min: 0, ...phrase, bars: phrase.bars.map(hitsOf) }));

const ALL = Object.fromEntries(
  Object.entries(library as unknown as Record<string, { beats?: number; time: Written[]; comping?: Written[]; fills: Written[] }>).map(([id, book]) => [id, { time: read(book.time), comping: read(book.comping), fills: read(book.fills), beats: book.beats ?? 4 }]),
) as Record<BookId, Book>;

const isForSticks = ({ bars }: Phrase) => bars.flat().every(({ voice }) => voice !== "sweep" && voice !== "swish");
const withSticks = ({ time, comping, fills, beats }: Book): Book => ({ time: time.filter(isForSticks), comping: comping.filter(isForSticks), fills: fills.filter(isForSticks), beats });
const BOOKS: Record<Hands, Record<BookId, Book>> = { brushes: ALL, sticks: Object.fromEntries(Object.entries(ALL).map(([id, book]) => [id, withSticks(book)])) as Record<BookId, Book> };

const IN_THREE: Partial<Record<BookId, BookId>> = { swing: "waltz", "two-feel": "waltz", ballad: "waltz", shuffle: "waltz", rock: "even-waltz", "pop-ballad": "even-waltz", soul: "even-waltz", country: "even-waltz", disco: "even-waltz" };

export function bookFor(books: Record<Hands, BookId>, hands: Hands, beats: number): Book {
  const id = books[hands];
  return BOOKS[hands][beats === 3 ? (IN_THREE[id] ?? id) : id];
}
export const beginning = (hits: Hit[] = [], beats: number) => hits.filter(({ beat }) => beat < beats);

export function choose(phrases: Phrase[], wanted: Required<Character>, bpm: number, random: Random, weightOf: (phrase: Phrase) => number = () => 1): Phrase {
  const playable = phrases.filter(({ min, max }) => bpm >= min && bpm <= max);
  return pick(playable.length ? playable : phrases, (phrase) => suits(phrase, wanted) * weightOf(phrase) + 1e-9, random);
}
