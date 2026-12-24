import { normalize } from "../../src/search.ts";
import type { Cluster } from "./clusters.ts";
import { meets, peopleIn, wholeNames } from "./people.ts";
import { keyOfTitle } from "./titles.ts";

export type Hit = { title: string; performer: string; peak: number; weeks: number; year: number };
const LASTING = 8;
const FAMOUS = 3;

export const performerOf = ({ performer }: Hit) => performer.replace(/ (?:Featuring|Feat\.?|With|Duet With|Introducing) .*$/i, "").replace(/^(.*), The$/, "The $1");

export const bandName = (name: string) => normalize(name).replace(/^the | the$/, "");

export function readHits(rows: [title: string, performer: string, peak: number, weeks: number, week: string][]) {
  const all = rows.map(([title, performer, peak, weeks, week]): Hit => ({ title, performer, peak, weeks, year: Number(week.slice(0, 4)) }));
  const byTitle = Map.groupBy(all, ({ title }) => keyOfTitle(title.replace(/\(.*?\)/g, "")));
  const spellings = new Map(all.toReversed().map((hit) => [bandName(performerOf(hit)), performerOf(hit)]));
  const known = (cluster: Cluster) => [...cluster.keys].flatMap((key) => byTitle.get(key) ?? []).sort((one, other) => one.peak - other.peak || other.weeks - one.weeks);
  return {
    voices: new Set(all.filter(({ year }) => year >= 1958).flatMap(({ performer }) => [...peopleIn(performer)])),
    spelled: (name: string) => spellings.get(bandName(name)) ?? name,
    names: new Set(all.map(({ performer }) => normalize(performer))),
    performers: new Set([...Map.groupBy(all, ({ performer }) => bandName(performer))].filter(([, songs]) => songs.length >= FAMOUS).map(([name]) => name)),
    by: (artist: string, title: string) => byTitle.get(keyOfTitle(title))?.find(({ performer }) => meets(peopleIn(performer), peopleIn(artist)) || wholeNames(performer)[0] === wholeNames(artist)[0]),
    own: (cluster: Cluster) => known(cluster).find(({ performer }) => meets(peopleIn(performer), cluster.people) || meets(new Set(wholeNames(performer)), cluster.whole)),
    only: (cluster: Cluster) => {
      const [first, ...rest] = known(cluster);
      return first && rest.every(({ performer }) => performer === first.performer) && first.weeks >= LASTING && first.title.includes(" ") ? first : undefined;
    },
  };
}
export type Hits = ReturnType<typeof readHits>;
