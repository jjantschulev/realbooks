import type { Song } from "./catalog";
import { hasChart } from "./charts";
import { STYLES } from "./styles";

export type Filter = { name: string; group: "style" | "form" | "source"; test: (song: Song) => boolean };

export const FILTERS: Filter[] = [
  ...STYLES.map((style): Filter => ({ name: style.name, group: "style", test: (song) => song.style === style })),
  { name: "Blues", group: "form", test: (song) => song.blues },
  { name: "Clean Charts", group: "source", test: hasChart },
  { name: "Our Songs", group: "source", test: (song) => song.created !== undefined },
];
