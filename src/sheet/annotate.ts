import { analyse } from "../music/analyse.ts";
import type { Chart } from "../music/chart.ts";
import { TICKS } from "../music/duration.ts";
import { tonesOf } from "../music/tones.ts";
import type { Tonality } from "../music/tonality.ts";
import type { Annotations } from "./system.ts";

export const tonalityName = ({ tonic, minor }: Tonality) => `${tonic.replace("b", "♭").replace("#", "♯")} ${minor ? "minor" : "major"}`;

export function annotate(chart: Chart): Annotations {
  const { chords, links } = analyse(chart);
  let current = "";
  const named = [...chords].sort(([a], [b]) => order(a) - order(b)).map(([spot, { label, role, tonality }]) => {
    const name = tonalityName(tonality);
    const area = name === current ? undefined : name;
    current = name;
    return [spot, { label, tone: role, area }] as const;
  });
  return { notes: tonesOf(chart), chords: new Map(named), links, alternates: alternatesOf(chart) };
}

export const alternatesOf = ({ bars }: Chart) =>
  new Map(bars.flatMap(({ alternates }, index) => (alternates ? [[index, alternates.map(({ beat, symbol }) => ({ tick: Math.round((beat - 1) * TICKS), symbol }))] as const] : [])));

function order(spot: string) {
  const [bar, chord] = spot.split(":").map(Number);
  return bar * 100 + chord;
}
