import type { Bar, Chart } from "../music/chart.ts";
import { breakLines, type Line } from "./lines.ts";
import { measureText } from "./metrics.ts";
import { notate, type Measure } from "./notation.ts";
import { shift, textShape, type Box, type Shape } from "./shapes.ts";
import { Skyline } from "./skyline.ts";
import { spaceOut, type Spacing } from "./spacing.ts";
import { barExtra, drawSystem, leadWidth, type Annotations, type Lead, type System, type View } from "./system.ts";

export type Page = { width: number; height: number; shapes: Shape[]; bars: Map<number, Box> };
export type Layout = { width: number; height?: number; columns?: number; lines?: Line[] };

const GUTTER = 7;
const BREATH = 2;
const ASIDE = 2.5;
const HEADER_BREATH = 1.6;
const MAX_STRETCH = 4;

export type Reading = { chart: Chart; annotations: Annotations; measures: Measure[]; spacings: Spacing[]; views: View[] };

export function read(chart: Chart, annotations: Annotations = {}): Reading {
  const measures = notate(chart);
  const spacings = measures.map((measure) => spaceOut(measure, annotations.chords));
  const views = chart.bars.map((bar, index) => ({ bar, measure: measures[index], spacing: spacings[index], volta: voltaOf(chart.bars, index) }));
  return { chart, annotations, measures, spacings, views };
}

const voltaOf = (bars: Bar[], index: number) =>
  bars[index].ending ? { opens: bars[index - 1]?.ending !== bars[index].ending, closes: bars[index + 1]?.ending !== bars[index].ending } : undefined;

const keyAt = ({ measures, chart }: Reading, index: number) => measures[index - 1]?.meter.key ?? chart.key;

function leadFor(reading: Reading, first: number): Lead {
  const { bar, measure } = reading.views[first];
  return { clef: true, key: measure.meter.key, from: bar.key ? keyAt(reading, first) : undefined, ...((first === 0 || bar.time) && { time: measure.meter.time }) };
}

type Need = { minimum: number; comfortable: number; extra: number };
function needsOf(reading: Reading, bars: number[]): Need[] {
  return bars.map((index, slot) => {
    const extra = barExtra(reading.views[index], slot === 0, keyAt(reading, index));
    const { minimum, comfortable } = reading.spacings[index];
    return { minimum: minimum + extra, comfortable: comfortable + extra, extra };
  });
}

function shareOut(needs: Need[], pickups: boolean[], width: number): number[] {
  const total = (pick: (need: Need) => number) => needs.reduce((sum, need) => sum + pick(need), 0);
  const comfortable = total((need) => need.comfortable);
  if (comfortable > width) {
    const minimum = total((need) => need.minimum);
    const blend = Math.max(0, (width - minimum) / (comfortable - minimum));
    return needs.map((need) => need.minimum + (need.comfortable - need.minimum) * blend);
  }
  let low = 0;
  let high = width;
  const at = (level: number) => needs.map((need, i) => (pickups[i] ? need.comfortable : Math.max(need.comfortable, level + need.extra)));
  for (let round = 0; round < 40; round++) {
    const level = (low + high) / 2;
    if (at(level).reduce((sum, value) => sum + value, 0) < width) low = level;
    else high = level;
  }
  return at(low);
}

const minimumOf = (reading: Reading, bars: number[]) => leadWidth(leadFor(reading, bars[0])) + needsOf(reading, bars).reduce((sum, { minimum }) => sum + minimum, 0);

export const narrowest = (reading: Reading) => Math.max(...breakLines(reading.chart.bars, 1, () => true).map(({ bars }) => minimumOf(reading, bars)));

export function linesFor(reading: Reading, width: number): Line[] {
  const { bars } = reading.chart;
  const fits = (indexes: number[]) => minimumOf(reading, indexes) <= width;
  const attempts = [4, 2, 1].map((perLine) => ({ perLine, lines: breakLines(bars, perLine, () => true) }));
  const { perLine } = attempts.find(({ lines }) => lines.filter((line) => fits(line.bars)).length >= lines.length * 0.7) ?? attempts.at(-1)!;
  return breakLines(bars, perLine, fits);
}

function drawLines(reading: Reading, lines: Line[], width: number): System[] {
  const systems: System[] = [];
  const boxOf = (index: number) => systems.flatMap(({ bars }) => bars).find((bar) => bar.index === index)?.box;
  for (const { bars, slots, under } of lines) {
    const lead = leadFor(reading, bars[0]);
    const needs = needsOf(reading, bars);
    const prefix = leadWidth(lead);
    const anchor = under === undefined ? undefined : boxOf(under);
    const wish = needs.reduce((sum, { comfortable }) => sum + comfortable, prefix);
    const room = Math.max(wish, Math.min(width, slots >= 1 ? width : prefix + (width - prefix) * slots));
    const indented = anchor && anchor.left - prefix > 2 && anchor.left - prefix + Math.min(room, wish) <= width ? anchor.left - prefix : 0;
    const total = indented ? width - indented : Math.min(room, width);
    const pickups = bars.map((index) => reading.chart.bars[index].pickup === true);
    systems.push(
      drawSystem({ views: bars.map((index) => reading.views[index]), widths: shareOut(needs, pickups, total - prefix), lead, left: indented, width, startKey: lead.key!, annotations: reading.annotations }),
    );
  }
  return systems;
}

type Block = { shapes: Shape[]; skyline: Skyline; bars: { index: number; box: Box }[] };

function header({ title, composer, feel }: Chart, width: number): Block {
  const fit = (text: string, size: number, room: number) => Math.min(size, (room * size) / Math.max(measureText(text, size).right, 0.01));
  const titleSize = fit(title, 4.6, width);
  const centre = (width - measureText(title, titleSize).right) / 2;
  const small = Math.min(fit(composer, 2, width * 0.55), fit(feel, 2, width * 0.4));
  const shapes = [
    textShape("title", title, centre, 0, titleSize),
    textShape("title", feel, 0, 3.4, small),
    textShape("title", composer, width - measureText(composer, small).right, 3.4, small),
  ];
  const skyline = new Skyline(width + 2, 0, 0);
  shapes.forEach(({ box }) => skyline.add(box));
  return { shapes, skyline, bars: [] };
}

function stack(blocks: Block[], stretch: number): { shapes: Shape[]; bars: [number, Box][]; height: number } {
  const shapes: Shape[] = [];
  const bars: [number, Box][] = [];
  let y = 0;
  let height = 0;
  blocks.forEach(({ skyline, ...block }, at) => {
    const top = Math.min(...block.shapes.map(({ box }) => box.top));
    y = at === 0 ? -top : y + blocks[at - 1].skyline.drop(skyline, ASIDE) + BREATH + (at === 1 ? HEADER_BREATH : 0) + stretch;
    shapes.push(...block.shapes.map((shape) => shift(shape, 0, y)));
    bars.push(...block.bars.map(({ index, box }): [number, Box] => [index, { ...box, top: box.top + y, bottom: box.bottom + y }]));
    height = Math.max(height, ...block.shapes.map(({ box }) => box.bottom + y));
  });
  return { shapes, bars, height };
}

function splitColumns(blocks: Block[], columns: number): Block[][] {
  if (columns === 1) return [blocks];
  const heights = blocks.map((_, at) => stack(blocks.slice(0, at + 1), 0).height);
  const cut = blocks.findIndex((_, at) => at > 0 && Math.max(heights[at], stack(blocks.slice(at + 1), 0).height) <= Math.max(heights[at + 1] ?? Infinity, stack(blocks.slice(at + 2), 0).height || 0));
  return cut < 0 || cut >= blocks.length - 1 ? [blocks] : [blocks.slice(0, cut + 1), blocks.slice(cut + 1)];
}

export function engrave(reading: Reading, { width, height, columns = 1, lines }: Layout): Page {
  const column = (width - GUTTER * (columns - 1)) / columns;
  const systems = drawLines(reading, lines ?? linesFor(reading, column), column);
  const groups = splitColumns([header(reading.chart, column), ...systems], columns);
  const natural = Math.max(...groups.map((group) => stack(group, 0).height));
  const spare = height ? Math.max(0, height - natural) : 0;
  const stacks = groups.map((group) => stack(group, Math.min(MAX_STRETCH, spare / Math.max(1, group.length - 1))));
  return {
    width,
    height: Math.max(...stacks.map((each) => each.height)),
    shapes: stacks.flatMap(({ shapes }, at) => shapes.map((shape) => shift(shape, at * (column + GUTTER), 0))),
    bars: new Map(stacks.flatMap(({ bars }, at) => bars.map(([index, box]): [number, Box] => [index, { ...box, left: box.left + at * (column + GUTTER), right: box.right + at * (column + GUTTER) }]))),
  };
}
