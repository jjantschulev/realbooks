import type { Bar } from "../../src/music/chart.ts";
import { normalize } from "../../src/search.ts";
import { likeness, printOf, type Print } from "./likeness.ts";
import { meets, peopleIn, wholeNames } from "./people.ts";
import { keyOfTitle } from "./titles.ts";
import type { Tune } from "./tune.ts";

export type Listed = Tune & { list?: string };
export type Entry = Listed & { name: string; others: string[]; artist?: string; keyName: string; print: Print; people: Set<string>; whole: Set<string>; text: string };
export type Cluster = { entries: Entry[]; people: Set<string>; whole: Set<string>; keys: Set<string> };

const textOf = (bars: Bar[]) => JSON.stringify(bars.map(({ chords, time }) => [chords, time]));

export function entryFrom(tune: Listed, named: { title: string; others: string[]; artist?: string }): Entry {
  const credits = [tune.composer, ...(named.artist ? [named.artist] : [])];
  return { ...tune, name: named.title, others: named.others, artist: named.artist, keyName: keyOfTitle(named.title), print: printOf(tune.bars), people: peopleIn(...credits), whole: new Set(wholeNames(...credits)), text: tune.key + textOf(tune.bars) };
}

export const isJazzList = ({ source, list = "" }: Entry) => source === "imaginary-book" || (source === "ireal-official" && !/pop|country|blues/i.test(list));

const WITNESSES = 12;
export const closest = ({ entries }: Pick<Cluster, "entries">, print: Print) => Math.max(...entries.slice(0, WITNESSES).map((entry) => likeness(entry.print, print)));
export const sameWriters = (one: Pick<Cluster, "people" | "whole">, other: Pick<Cluster, "people" | "whole">) => meets(one.people, other.people) || meets(one.whole, other.whole);

const alone = (entry: Entry): Cluster => ({ entries: [entry], people: new Set(entry.people), whole: new Set(entry.whole), keys: new Set([entry.keyName]) });

export function absorb(into: Cluster, from: Cluster) {
  into.entries.push(...from.entries);
  for (const field of ["people", "whole", "keys"] as const) for (const value of from[field]) into[field].add(value);
}

function clustersIn(entries: Entry[]): Cluster[] {
  let clusters: Cluster[] = [];
  for (const entry of entries) {
    const single = alone(entry);
    const [first, ...rest] = clusters.filter((cluster) => sameWriters(cluster, single) || closest(cluster, entry.print) >= 0.55);
    if (!first) clusters.push(single);
    else {
      [...rest, single].forEach((other) => absorb(first, other));
      clusters = clusters.filter((cluster) => !rest.includes(cluster));
    }
  }
  return clusters;
}

const isAlike = (one: Cluster, other: Cluster, alone: number, together: number) => {
  const near = Math.max(...one.entries.slice(0, 5).map((entry) => closest(other, entry.print)));
  return near >= alone || (near >= together && sameWriters(one, other));
};

export const spellings = (key: string) => Array.from({ length: key.length + 1 }, (_, at) => key.slice(0, at) + key.slice(at + 1));
const LONG_KEY = 7;
const DISTINCT_KEY = 13;
const keyLengths = ({ keys }: Cluster) => [...keys].map((key) => key.length);

const COMMON = 120;
const FILLERS = new Set("the a an on in of to and for oh my is it i you me s t this that with at blues song theme".split(" "));
const NUMBERS = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
export const wordsOf = (name: string) => new Set(normalize(name).split(" ").map((word) => NUMBERS[Number(word)] ?? word).filter((word) => word && !FILLERS.has(word)));
const contentOf = ({ entries }: Cluster) => [...new Set(entries.slice(0, 30).map(({ name }) => name))].map(wordsOf);

const isUnsigned = (...clusters: Cluster[]) => clusters.some(({ people, whole }) => !people.size && !whole.size);

export function isSameName(one: Set<string>, other: Set<string>): boolean {
  const shared = [...one].filter((word) => other.has(word));
  const least = Math.min(one.size, other.size);
  return shared.length >= 2 ? shared.length / least >= 0.6 : least === 1 && shared.length === 1 && shared[0].length >= 6;
}

export function songsIn(entries: Entry[], count: (name: string) => void) {
  const byTitle = new Map([...Map.groupBy(entries, ({ keyName }) => keyName)].map(([key, group]) => [key, clustersIn(group)]));
  const at = (key: string) => byTitle.get(key) ?? [];
  const isHere = (cluster: Cluster) => [...cluster.keys].some((key) => at(key).includes(cluster));
  const fold = (from: Cluster, into: Cluster, reason: string) => {
    absorb(into, from);
    for (const key of into.keys) byTitle.set(key, [...at(key).filter((each) => each !== from && each !== into), into]);
    count(reason);
  };

  for (const cluster of [...byTitle.values()].flat()) {
    if (!isHere(cluster)) continue;
    for (const other of new Set(cluster.entries.flatMap(({ others }) => others.map(keyOfTitle))))
      for (const target of at(other)) if (target !== cluster && isHere(cluster) && isAlike(cluster, target, 0.6, 0.35)) fold(target, cluster, "joined by a second name");
  }

  const near = new Map<string, Set<string>>();
  for (const key of byTitle.keys()) if (key.length >= LONG_KEY) for (const spelling of spellings(key)) (near.get(spelling) ?? near.set(spelling, new Set()).get(spelling)!).add(key);
  for (const keys of near.values()) {
    if (keys.size < 2 || keys.size > 12) continue;
    const found = [...new Set([...keys].flatMap(at))];
    found.forEach((one, index) => found.slice(index + 1).forEach((other) => isHere(one) && isHere(other) && isAlike(one, other, isUnsigned(one, other) ? 0.3 : 0.6, Math.min(...keyLengths(one), ...keyLengths(other)) >= DISTINCT_KEY ? 0 : 0.35) && fold(other, one, "joined by a near title")));
  }

  const sorted = [...byTitle.keys()].sort();
  sorted.forEach((key, index) => {
    if (key.length < LONG_KEY - 1) return;
    for (let next = index + 1; next < sorted.length && sorted[next].startsWith(key); next++)
      for (const longer of at(sorted[next])) {
        const shorter = at(key).find((each) => each !== longer && (key.length >= DISTINCT_KEY ? isAlike(longer, each, 0.8, 0) : each.entries.length >= longer.entries.length && isAlike(longer, each, 0.8, 0.45)));
        if (shorter) fold(longer, shorter, "joined by a longer title");
      }
  });

  const words = new Map(sorted.flatMap((key) => at(key)).map((cluster) => [cluster, contentOf(cluster)]));
  const sharing = (labels: (set: Set<string>) => string[]) => {
    const groups = new Map<string, Cluster[]>();
    for (const [cluster, sets] of words) for (const label of new Set(sets.flatMap(labels))) (groups.get(label) ?? groups.set(label, []).get(label)!).push(cluster);
    return [...groups.values()].filter(({ length }) => length > 1 && length <= COMMON);
  };
  const foldAlike = (group: Cluster[], reason: string, isSame: (one: Cluster, other: Cluster) => boolean) =>
    group.forEach((one, index) => group.slice(index + 1).forEach((other) => {
      if (!isHere(one) || !isHere(other) || !isSame(one, other)) return;
      const [small, large] = one.entries.length < other.entries.length ? [one, other] : [other, one];
      fold(small, large, reason);
    }));
  for (const group of sharing((set) => (set.size > 1 ? [[...set].sort().join(" ")] : []))) foldAlike(group, "joined by the same words", (one, other) => isAlike(one, other, isUnsigned(one, other) ? 0.15 : 0.4, 0));
  for (const group of sharing((set) => [...set])) foldAlike(group, "joined by similar words", (one, other) => words.get(one)!.some((set) => words.get(other)!.some((next) => isSameName(set, next))) && isAlike(one, other, isUnsigned(one, other) ? 0.5 : 0.7, 0.4));

  return { at, near: (key: string) => [...new Set([key, ...spellings(key)].flatMap((spelling) => [...(near.get(spelling) ?? [])]).flatMap(at))], all: () => [...new Set([...byTitle.values()].flat())] };
}
