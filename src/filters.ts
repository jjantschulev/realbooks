import type { Song } from "./catalog";
import { STYLES } from "./styles";

export type Filter = { name: string; group: "rank" | "style" | "form"; test: (song: Song) => boolean };

export const FILTERS: Filter[] = [
  { name: "Top 20", group: "rank", test: (song) => song.rank <= 20 },
  { name: "Top 100", group: "rank", test: (song) => song.rank <= 100 },
  ...STYLES.map((style): Filter => ({ name: style.name, group: "style", test: (song) => song.style === style })),
  { name: "Blues", group: "form", test: (song) => song.blues },
];
