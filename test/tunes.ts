import { existsSync, readdirSync, readFileSync } from "node:fs";
import type { Bar, Chart } from "../src/music/chart.ts";

export const changes = (time: string, text: string): Chart => ({
  song: time, title: "X", composer: "Y", source: { book: "real-book-1", page: 1 }, key: "C", time, feel: "Swing", tempo: 120,
  bars: text.split("|").map((bar): Bar => ({ chords: bar.trim().split(" ").map((symbol, at, all) => ({ beat: 1 + Math.floor((at * Number(time.split("/")[0])) / all.length), symbol })) })),
});

export const BLUES = changes("4/4", "C7 | F7 | C7 | Gm7 C7 | F7 | F#dim7 | C7 | A7b9 | Dm7 | G7 | C7 A7 | Dm7 G7");
export const RHYTHM = changes("4/4", "Cmaj7 A7 | Dm7 G7 | Em7 A7 | Dm7 G7 | Gm7 C7 | Fmaj7 F#dim7 | Em7 A7 | Dm7 G7 | E7 | E7 | A7 | A7 | D7 | D7 | G7 | G7");
export const MINOR = changes("4/4", "Am7 | Am7 | Dm7 | Dm7 | Bm7b5 | E7b9 | Am7 | Am7 | Gm7 | C7 | Fmaj7 | Fmaj7 | Bm7b5 | E7b9 | Am7 | E7b9");
export const CYCLE = changes("4/4", "Cmaj7 | Am7 | Dm7 | G7 | Em7 | A7 | Dm7 | G7 | Cmaj7 | C7 | Fmaj7 | Fm7 | Em7 | A7 | Dm7 | G7");
export const WALTZ = changes("3/4", "Fmaj7 | D7 | Gm7 | C7 | Am7 | Abdim7 | Gm7 | C7");

const FOLDER = "data/charts";
export const TUNES: Chart[] = existsSync(FOLDER) ? readdirSync(FOLDER).filter((file) => file.endsWith(".json")).map((file) => JSON.parse(readFileSync(`${FOLDER}/${file}`, "utf8")) as Chart) : [];
