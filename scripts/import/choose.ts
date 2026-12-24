import type { Bar, Chart } from "../../src/music/chart.ts";
import { problemsIn } from "../../src/music/chart.ts";
import { parseChord } from "../../src/music/chord.ts";
import { pitchClass } from "../../src/music/pitch.ts";
import { withChordsOf } from "./blend.ts";
import { isJazzList, sameWriters, type Cluster, type Entry } from "./clusters.ts";
import { likeness } from "./likeness.ts";
import type { Tune } from "./tune.ts";

export const chartOf = ({ title, key, time, bars }: Pick<Tune, "title" | "key" | "time" | "bars">): Chart => ({ song: "x", title: title || "x", composer: "", source: { book: "x" }, key, time, feel: "", tempo: 120, bars });

export function most<T>(values: [T, number][]): T | undefined {
  const totals = new Map<T, number>();
  for (const [value, weight] of values) totals.set(value, (totals.get(value) ?? 0) + weight);
  return [...totals].reduce<[T, number] | undefined>((best, each) => (!best || each[1] > best[1] ? each : best), undefined)?.[0];
}

const TIERS: [source: string, copies: number][] = [["ireal-official", 1], ["ireal-community", 2], ["imaginary-book", 1], ["ireal-community", 1], ["wikifonia", 1], ["billboard", 1], ["real-book", 1], ["biab-internet-corpus", 1], ["hooktheory", 1]];
const JURY = 40;
const SAME_SONG = 0.3;
const isSung = ({ bars }: Entry) => bars.some(({ notes }) => notes);

export type Choice = { tune: Tune; sources: string[]; agreement: number; copies: number };

export function bestOf(cluster: Cluster): Choice {
  const distinct = [...new Map(cluster.entries.toSorted((one, other) => Number(isSung(one)) - Number(isSung(other))).map((entry) => [entry.source + entry.text, entry])).values()];
  const jury = distinct.slice(0, JURY);
  const setting = most(distinct.map(({ key, time }): [string, number] => [key + time, 1]));
  const judge = (entries: Entry[]) =>
    entries.slice(0, JURY).map((entry) => {
      const others = jury.filter((each) => each !== entry);
      const share = (test: (each: Entry) => number) => others.reduce((sum, each) => sum + test(each), 0) / (others.length || 1);
      const agreement = share((each) => likeness(entry.print, each.print));
      const score = agreement + 0.15 * share((each) => Number(Math.abs(each.bars.length - entry.bars.length) <= 2)) + 0.1 * Number(entry.key + entry.time === setting) + 0.05 * Number(entry.bars.some(({ section }) => section)) + 0.02 * Number(entry.tempo > 0);
      return { entry, agreement, score };
    }).sort((one, other) => other.score - one.score);
  const from = (source: string) => distinct.filter((entry) => entry.source === source);
  const [source] = TIERS.find(([name, least]) => from(name).length >= least)!;
  const [best] = judge(from(source));
  const plain = { tune: best.entry, sources: [source], agreement: best.agreement, copies: distinct.length };
  if (isSung(best.entry)) return plain;

  const isJazz = cluster.entries.some(isJazzList);
  const sung = judge(distinct.filter(isSung));
  for (const { entry, agreement } of sung) {
    if (likeness(entry.print, best.entry.print) < SAME_SONG) continue;
    const blended = withChordsOf(entry, best.entry);
    if (blended && !problemsIn(chartOf(blended)).length) return { ...plain, tune: blended, sources: [entry.source, source], agreement: Math.max(agreement, best.agreement) };
  }
  const own = sung.find(({ entry }) => likeness(entry.print, best.entry.print) >= SAME_SONG || (!isJazz && sameWriters(entry, cluster)));
  return own ? { ...plain, tune: own.entry, sources: [own.entry.source], agreement: own.agreement } : plain;
}

export function isBlues(bars: Bar[]): boolean {
  const played = bars.filter(({ pickup, section }) => !pickup && section !== "Intro");
  if (played.length !== 12 && played.length !== 24) return false;
  const rootAt = (bar: number) => {
    const symbol = played.slice(0, (bar * played.length) / 12 + 1).flatMap(({ chords = [] }, at, before) => (at === before.length - 1 ? chords.slice(0, 1) : chords)).at(-1)?.symbol;
    const chord = symbol && parseChord(symbol);
    return chord ? pitchClass(chord.root) : undefined;
  };
  const [home, fourth, back, turn] = [0, 4, 6, 8].map(rootAt);
  const above = (root: number | undefined) => (home === undefined || root === undefined ? undefined : (root - home + 12) % 12);
  return above(fourth) === 5 && above(back) === 0 && [2, 7, 8].includes(above(turn) ?? -1);
}
