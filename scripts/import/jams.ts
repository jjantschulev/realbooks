import { barTicks } from "../../src/music/chart.ts";
import { TICKS } from "../../src/music/duration.ts";
import { NO_CHORD } from "../../src/music/chord.ts";
import { harte } from "./degrees.ts";
import { majorKeyOf } from "./symbols.ts";
import type { Tune } from "./tune.ts";
import { inBars, written } from "./written.ts";

type Row = { time: number; duration: number; value: unknown };
type Jams = { annotations: { namespace: string; data: Row[] }[] };

const CHORDS = new Set(["chord_harte", "chord"]);
const placeOf = (time: number) => {
  const [bar, beat = "1"] = String(time).split(".");
  return { bar: Number(bar) - 1, beat: Math.floor(Number(`${beat[0]}.${beat.slice(1)}`) * 2) / 2 };
};

const MOST_BARS = 400;

const keyIn = (text: string) => {
  const match = text.replace("-", "b").match(/^([A-G][b#]?)\s*(m\b|minor)?/);
  return match ? majorKeyOf(match[1], Boolean(match[2])) : undefined;
};

export function readJams(text: string, facts: { source: string; title: string; composer: string }): Tune | undefined {
  const { annotations } = JSON.parse(text) as Jams;
  const part = annotations.find(({ namespace }) => CHORDS.has(namespace))!;
  const rows = (space: string) => annotations.filter(({ namespace }) => namespace === space).flatMap(({ data }) => data);
  const times = [...new Set(rows("timesig").map(({ value }) => `${(value as { numerator: number }).numerator}/${(value as { denominator: number }).denominator}`))];
  if (times.length > 1 || Number.parseInt(times[0]) > 9) return undefined;
  const time = times[0] ?? "4/4";
  const unit = Number(time.split("/")[1]);
  const last = part.data.at(-1);
  if (!last) return undefined;
  const placed = part.data.map(({ time: at, duration, value }) => {
    const { bar, beat } = placeOf(at);
    return { bar, beat: 1 + (beat - 1) * (4 / unit), duration: Number(duration) * (4 / unit), value: String(value) };
  });
  const length = Math.min(MOST_BARS, placed.at(-1)!.bar + Math.max(1, Math.ceil((placed.at(-1)!.beat - 1 + placed.at(-1)!.duration) / (barTicks(time) / TICKS))));
  const barsIn = (key: string) =>
    inBars(placed.flatMap(({ bar, beat, value }) => {
      const symbol = value === "N" ? NO_CHORD : harte(value, key);
      return symbol ? [{ bar, event: { beat, symbol } }] : [];
    }), length);
  const [key] = rows("key_mode").map(({ value }) => keyIn(String(value)));
  return written({ ...facts, feel: "", tempo: 0, time, key }, barsIn);
}
