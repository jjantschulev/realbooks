import type { Song } from "./catalog";
import { when } from "./schema";
import { createStore } from "./storage";

export const RANDOM_LIMITS = [20, 50, 100, 250, 0];

type RandomSettings = { top: number };

const isRandomSettings = (value: unknown): value is RandomSettings =>
  typeof value === "object" && value !== null && RANDOM_LIMITS.includes((value as RandomSettings).top);

export const randomSettings = createStore("random", 1, when(isRandomSettings, { top: 100 }));

export const limitName = (top: number) => (top ? `Top ${top}` : "All songs");

export function pickRandom(songs: Song[], current?: Song) {
  const { top } = randomSettings.get();
  const ranked = [...songs].sort((a, b) => a.rank - b.rank);
  const pool = (top ? ranked.slice(0, top) : ranked).filter((song) => song !== current);
  return pool[Math.floor(Math.random() * pool.length)];
}
