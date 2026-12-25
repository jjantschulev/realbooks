import { writtenIn, type Section, type Walk } from "./arrangement.ts";
import type { Block } from "./blocks.ts";
import { meters, type Chart } from "./chart.ts";
import { TICKS } from "./duration.ts";

const SOLOS = 180;
const SONG = 120;
const SHORT = 30;
const LONG = 90;
const MOST_SOLOS = 12;

const secondsOf = (chart: Chart, { bars }: Walk) => {
  const timing = meters(chart);
  return (bars.reduce((sum, bar) => sum + timing[bar].ticks, 0) / TICKS / chart.tempo) * 60;
};
const baseOf = (name: string) => name.replace(/[·\s]*\d+$/, "");
const between = (value: number, least: number, most: number) => Math.min(most, Math.max(least, Math.round(value)));
const names = (sections: Section[]) => sections.map(({ name }) => name);
const over = (sections: Section[], all: Section[]) => (sections.length && sections.length < all.length ? { over: names(sections) } : {});
const times = (count: number) => (count > 1 ? { times: count } : {});

function fromTheBridge(sections: Section[], total: number): Section[] {
  const bridge = sections.findIndex(({ name }) => baseOf(name) !== baseOf(sections[0].name));
  const rest = bridge < 0 ? [] : sections.slice(bridge);
  return rest.reduce((sum, { bars }) => sum + bars, 0) >= total / 4 ? rest : sections;
}

type Shape = { intro: Block[]; seconds: number; refrain: Section[]; form: Walk };

function shapeOf(chart: Chart): Shape {
  const { intro, form } = writtenIn(chart);
  const opens = baseOf(form.sections[0].name) === "Verse" && form.sections.some(({ name }) => /^(Chorus|Refrain|A)\d*$/.test(name));
  const refrain = opens ? form.sections.filter(({ name }) => baseOf(name) !== "Verse") : form.sections;
  const played = refrain.reduce((sum, { bars }) => sum + bars, 0) / form.bars.length;
  return { intro: intro.bars.length ? [{ play: "intro" }] : [], seconds: secondsOf(chart, form) * played, refrain, form };
}

export function asRecorded(chart: Chart): Block[] {
  const { intro, form } = shapeOf(chart);
  return [...intro, { play: "head", ...times(between(SONG / secondsOf(chart, form), 1, 8)) }, { play: "ending" }];
}

export function performance(chart: Chart): Block[] {
  const { intro, seconds, refrain, form } = shapeOf(chart);
  const isLong = seconds > LONG;
  const again = isLong ? fromTheBridge(refrain, form.bars.length) : refrain;
  const twice = seconds < SHORT && refrain.length === form.sections.length ? 2 : 1;
  return [
    ...intro,
    { play: "head", ...times(twice) },
    { play: "solo", ...times(isLong ? 1 : between(SOLOS / seconds, 1, MOST_SOLOS)), ...over(refrain, form.sections) },
    { play: "head", ...times(twice), ...over(again, form.sections) },
    { play: "ending" },
  ];
}

export const loop = (): Block[] => [{ play: "solo", times: 0 }];

export const isAsRecorded = (style: string, { bars }: Chart) =>
  style === "pop-rock" || (style === "funk-soul" && bars.some(({ section }) => section !== undefined && /^(verse|chorus|bridge|pre-chorus|outro)/i.test(section)));

export const recommended = (chart: Chart, style: string): Block[] => chart.arrangement ?? (isAsRecorded(style, chart) ? asRecorded(chart) : performance(chart));
