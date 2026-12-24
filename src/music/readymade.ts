import { analyse } from "./analyse.ts";
import type { Bar, Chart } from "./chart.ts";
import { barTicks } from "./chart.ts";
import { TICKS } from "./duration.ts";
import { relativeMinor } from "./key.ts";
import { transposeChart } from "./transpose.ts";

type Changes = { major: string; minor: string };

const INTROS: Record<string, Changes> = {
  Turnaround: { major: "Cmaj7 A7b9 | Dm7 G7 | Em7 A7b9 | Dm7 G7", minor: "Am7 F#m7b5 | Bm7b5 E7b9 | Am7 F#m7b5 | Bm7b5 E7b9" },
  Pedal: { major: "Dm7/G | G7 | Dm7/G | G7 | Dm7/G | G7 | Dm7/G | G7", minor: "Bm7b5/E | E7b9 | Bm7b5/E | E7b9 | Bm7b5/E | E7b9 | Bm7b5/E | E7b9" },
};
const ENDINGS: Record<string, Changes> = {
  Turnaround: { major: "Em7 A7b9 | Dm7 G7 | Em7 A7b9 | Dm7 G7 | C6 | C6", minor: "Am7 F#m7b5 | Bm7b5 E7b9 | Am7 F#m7b5 | Bm7b5 E7b9 | Am6 | Am6" },
  "Half Step": { major: "Dm7 | G7 | Dbmaj7 | C6", minor: "Bm7b5 | E7b9 | Bbmaj7 | Am6" },
};
export const READY = { intro: INTROS, ending: ENDINGS };

const COMMON = 4;

export function isMinor(chart: Chart): boolean {
  const tonality = [...analyse(chart).chords.values()].at(-1)?.tonality;
  return tonality?.minor === true && tonality.tonic === relativeMinor(chart.key);
}

export function readyMade(chart: Chart, { major, minor }: Changes): Bar[] {
  const beats = barTicks(chart.time) / TICKS;
  const bars = (isMinor(chart) ? minor : major).split(" | ").flatMap((bar): Bar[] => {
    const symbols = bar.split(" ");
    return beats === COMMON ? [{ chords: symbols.map((symbol, at) => ({ beat: at ? 3 : 1, symbol })) }] : symbols.map((symbol) => ({ chords: [{ beat: 1, symbol }] }));
  });
  return transposeChart({ ...chart, key: "C", arrangement: undefined, bars }, chart.key).bars;
}
