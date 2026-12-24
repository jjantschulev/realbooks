import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Bar } from "../../src/music/chart.ts";
import { parseChord } from "../../src/music/chord.ts";
import { nameOf } from "../../src/music/pitch.ts";
import { normalize } from "../../src/search.ts";

type Words = [text: string, confidence: number, place: number[]][];
export type Scan = { source: string; page: number };
type Roots = Map<string, number>;

const add = (roots: Roots, name: string) => void roots.set(name, (roots.get(name) ?? 0) + 1);

function rootsIn(bars: Bar[]): Roots {
  const roots: Roots = new Map();
  for (const { chords = [] } of bars) for (const { symbol } of chords) {
    const chord = parseChord(symbol);
    if (chord) add(roots, nameOf(chord.root));
  }
  return roots;
}

function cosine(one: Roots, other: Roots): number {
  const size = (roots: Roots) => Math.hypot(...roots.values());
  return [...one].reduce((sum, [name, value]) => sum + value * (other.get(name) ?? 0), 0) / (size(one) * size(other) || 1);
}

function isSpelledIn(text: string, name: string): boolean {
  if (text.includes(name)) return true;
  if (name.length < 5) return false;
  const allowed = name.length >= 8 ? 2 : 1;
  let row = new Array<number>(text.length + 1).fill(0);
  for (let i = 1; i <= name.length; i++) {
    const next = [i];
    for (let j = 1; j <= text.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (name[i - 1] === text[j - 1] ? 0 : 1));
    row = next;
  }
  return Math.min(...row) <= allowed;
}

export function readScans(folder: string) {
  const pages: Record<string, Words> = Object.assign({}, ...readdirSync(folder).filter((file) => file.startsWith("shard-")).map((file) => JSON.parse(readFileSync(join(folder, file), "utf8"))));
  return (scans: Scan[]) => {
    const words = scans.flatMap(({ source, page }) => pages[`${source}-${page}`] ?? []).map(([text]) => text);
    const text = words.map((word) => normalize(word).replaceAll(" ", "")).join(" ");
    const roots: Roots = new Map();
    for (const word of words) {
      const root = word.match(/^([A-G][b#]?)(?:-|m|maj|\d|°|ø|\(|sus|$)/)?.[1];
      if (root) add(roots, root);
    }
    return { text, names: (name: string) => isSpelledIn(text, name), says: (name: string) => text.includes(name), chords: (bars: Bar[]) => cosine(rootsIn(bars), roots) };
  };
}
