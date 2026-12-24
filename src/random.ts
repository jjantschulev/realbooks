import type { Song } from "./catalog";
import { savedGroup } from "./saved";
import { oneOf } from "./schema";

export const RANDOM_LIMITS = [20, 50, 100, 250, 500, 1000, 0];

export const randomSettings = savedGroup("random", { top: oneOf(RANDOM_LIMITS, 100) });

export const limitName = (top: number) => (top ? `Top ${top.toLocaleString("en")}` : "All songs");

export function pickRandom(songs: Song[], current?: Song) {
  const { top } = randomSettings.get();
  const ranked = [...songs].sort((a, b) => a.rank - b.rank);
  const pool = (top ? ranked.slice(0, top) : ranked).filter((song) => song.slug !== current?.slug);
  return pool[Math.floor(Math.random() * pool.length)];
}
