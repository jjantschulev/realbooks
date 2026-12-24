import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { nameIn } from "./titles.ts";
import { keyOfTitle } from "./titles.ts";

type List = { source_kind: string; titles: string[]; weight?: number };
export type Fame = { names: string[]; isPrinted: boolean; copies: number; jazz: boolean; hasMelody: boolean; peak?: number; weeks?: number };

const TAUGHT: Record<string, number> = { pianist: 1.5, "piano-teaching": 1.5, "pianist-repertoire": 1.5 };
const share = (count: number, most: number) => Math.min(1, Math.log(count) / Math.log(most));

export function readFame(folder: string) {
  const json = (file: string) => JSON.parse(readFileSync(join(folder, file), "utf8"));
  const totals = (from: [title: string, value: number][]) => {
    const values = new Map<string, number>();
    for (const [title, value] of from) for (const key of new Set([title, nameIn(title).title].map(keyOfTitle))) values.set(key, Math.max(values.get(key) ?? 0, value));
    return values;
  };
  const taught = new Map<string, number>();
  const lists: List[] = [
    ...readdirSync(join(folder, "lists")).map((file): List => ({ ...json(join("lists", file)), weight: file.includes("oktav") ? 0.5 : 1 })),
    { source_kind: "pianist", titles: Object.keys(json("iverson.json")) },
  ];
  for (const { source_kind, titles, weight = 1 } of lists)
    for (const key of new Set(titles.flatMap((title) => [title, nameIn(title).title, ...title.split("/")]).map(keyOfTitle))) taught.set(key, (taught.get(key) ?? 0) + (TAUGHT[source_kind] ?? 1) * weight);
  const recorded = [
    totals(Object.entries(json("jazzstandards.json") as Record<string, string>).map(([rank, title]) => [title, 1 - share(Number(rank), 1000)])),
    totals(Object.entries(json("lord.json") as Record<string, number>).map(([title, count]) => [title, share(count, 3000)])),
    totals(Object.entries(json("iverson.json") as Record<string, number>).map(([title, count]) => [title, share(count, 3000)])),
  ];
  const best = (names: string[], values: Map<string, number>) => Math.max(0, ...names.map((name) => values.get(keyOfTitle(name)) ?? 0));

  return {
    standard: (names: string[]) => best(names, taught) + 0.9 * Math.max(...recorded.map((values) => best(names, values))),
    popular: ({ copies, jazz, isPrinted, hasMelody, peak, weeks = 0 }: Fame) =>
      1.2 * Math.log2(1 + copies) + (peak ? 4 * (1 - peak / 125) + Math.min(2, weeks / 12) : 0) + (isPrinted ? 2 : 0) + (jazz ? 1.5 : 0) + (hasMelody ? 0.3 : 0),
  };
}
