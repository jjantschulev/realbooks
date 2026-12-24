import { hasNotes, type Bar, type Chart } from "../music/chart.ts";
import { breakLines, type Line } from "./lines.ts";
import { chordsOnly, drafted, notate, type Measure } from "./notation.ts";
import { BOXES, STAVES, type Paper, type Start } from "./paper.ts";
import { shift, type Box, type Shape } from "./shapes.ts";
import { spaceOut, type Spacing } from "./spacing.ts";
import { barExtra, drawSystem, type Annotations, type Columns, type Placed, type System, type View } from "./system.ts";

export type Page = { width: number; height: number; shapes: Shape[]; bars: Map<number, Box>; columns: Map<number, Columns> };
export type Layout = { width: number; height?: number; columns?: number; lines?: Line[] };

const GUTTER = 7;
const BREATH = 2;
const ASIDE = 2.5;
const MAX_STRETCH = 4;

export type Reading = { paper: Paper; chart: Chart; annotations: Annotations; measures: Measure[]; spacings: Spacing[]; views: View[] };

export const read = (chart: Chart, annotations: Annotations = {}) => readingOf(STAVES, chart, notate(chart), annotations);
export const readChords = (chart: Chart, annotations: Annotations = {}) => readingOf(BOXES, chart, notate(chart).map(chordsOnly), annotations);
export const readDraft = (chart: Chart, annotations: Annotations = {}) => readingOf(STAVES, chart, drafted(chart, notate(chart)), annotations);
const readChordDraft = (chart: Chart, annotations: Annotations = {}) => readingOf(BOXES, chart, drafted(chart, notate(chart)).map(chordsOnly), annotations);

export const readSketch = (chart: Chart) => (hasNotes(chart) ? readDraft : readChordDraft)(chart);

function readingOf(paper: Paper, chart: Chart, measures: Measure[], annotations: Annotations): Reading {
  const spacings = measures.map((measure) => spaceOut(measure, paper, annotations));
  const views = chart.bars.map((bar, index) => ({ bar, measure: measures[index], spacing: spacings[index], volta: voltaOf(chart.bars, index) }));
  return { paper, chart, annotations, measures, spacings, views };
}

const voltaOf = (bars: Bar[], index: number) =>
  bars[index].ending ? { opens: bars[index - 1]?.ending !== bars[index].ending, closes: bars[index + 1]?.ending !== bars[index].ending } : undefined;

const keyAt = ({ measures, chart }: Reading, index: number) => measures[index - 1]?.meter.key ?? chart.key;

const isBlank = ({ views }: Reading, index: number) => views[index].bar.pickup === true && !views[index].measure.items.length && !views[index].measure.chords.length;

function startOf(reading: Reading, first: number): Start {
  const { bar, measure } = reading.views[first];
  const opens = reading.views.findIndex((_, index) => !isBlank(reading, index)) === first;
  return reading.paper.start({ key: measure.meter.key, from: bar.key ? keyAt(reading, first) : undefined, ...((opens || bar.time) && { time: measure.meter.time }) });
}

const brokenInto = (reading: Reading, perLine: number, fits: (indexes: number[]) => boolean): Line[] =>
  breakLines(reading.chart.bars, perLine, fits).map((line) => ({ ...line, bars: line.bars.filter((index) => !isBlank(reading, index)) }));

type Need = { minimum: number; comfortable: number; extra: number };
function needsOf(reading: Reading, bars: number[]): Need[] {
  return bars.map((index, slot) => {
    const extra = barExtra(reading.paper, reading.views[index], slot === 0, keyAt(reading, index));
    const { minimum, comfortable } = reading.spacings[index];
    return { minimum: minimum + extra, comfortable: comfortable + extra, extra };
  });
}

function shareOut({ barWidth }: Paper, needs: Need[], pickups: boolean[], width: number): number[] {
  const total = (pick: (need: Need) => number) => needs.reduce((sum, need) => sum + pick(need), 0);
  const comfortable = total((need) => need.comfortable);
  if (comfortable > width) {
    const minimum = total((need) => need.minimum);
    const blend = Math.max(0, (width - minimum) / (comfortable - minimum));
    return needs.map((need) => need.minimum + (need.comfortable - need.minimum) * blend);
  }
  let low = 0;
  let high = width;
  const at = (level: number) => needs.map((need, i) => (pickups[i] ? need.comfortable : barWidth(level, need)));
  for (let round = 0; round < 40; round++) {
    const level = (low + high) / 2;
    if (at(level).reduce((sum, value) => sum + value, 0) < width) low = level;
    else high = level;
  }
  return at(low);
}

const minimumOf = (reading: Reading, bars: number[]) => startOf(reading, bars[0]).width + needsOf(reading, bars).reduce((sum, { minimum }) => sum + minimum, 0);

export const narrowest = (reading: Reading) => Math.max(...brokenInto(reading, 1, () => true).map(({ bars }) => minimumOf(reading, bars)));

export function linesFor(reading: Reading, width: number): Line[] {
  const fits = (indexes: number[]) => minimumOf(reading, indexes) <= width;
  const attempts = [4, 2, 1].map((perLine) => ({ perLine, lines: brokenInto(reading, perLine, () => true) }));
  const { perLine } = attempts.find(({ lines }) => lines.filter((line) => fits(line.bars)).length >= lines.length * reading.paper.wholeLines) ?? attempts.at(-1)!;
  return brokenInto(reading, perLine, fits);
}

function drawLines(reading: Reading, lines: Line[], width: number): System[] {
  const systems: System[] = [];
  const boxOf = (index: number) => systems.flatMap(({ bars }) => bars).find((bar) => bar.index === index)?.box;
  for (const { bars, slots, under } of lines) {
    const start = startOf(reading, bars[0]);
    const needs = needsOf(reading, bars);
    const prefix = start.width;
    const anchor = under === undefined ? undefined : boxOf(under);
    const wish = needs.reduce((sum, { comfortable }) => sum + comfortable, prefix);
    const room = Math.max(wish, Math.min(width, slots >= 1 ? width : prefix + (width - prefix) * slots));
    const indented = anchor && anchor.left - prefix > 2 && anchor.left - prefix + Math.min(room, wish) <= width ? anchor.left - prefix : 0;
    const total = indented ? width - indented : Math.min(room, width);
    const pickups = bars.map((index) => reading.chart.bars[index].pickup === true);
    systems.push(
      drawSystem({ paper: reading.paper, views: bars.map((index) => reading.views[index]), widths: shareOut(reading.paper, needs, pickups, total - prefix), start, left: indented, width, startKey: reading.measures[bars[0]].meter.key, annotations: reading.annotations }),
    );
  }
  return systems;
}

const across = ({ left, right, ...box }: Box, dx: number, dy: number): Box => ({ left: left + dx, right: right + dx, top: box.top + dy, bottom: box.bottom + dy });
const movedBy = ({ index, box, columns }: Placed, dx: number, dy: number): Placed => ({ index, box: across(box, dx, dy), columns: columns.map(([tick, x]) => [tick, x + dx]) });

function stack(blocks: System[], stretch: number): { shapes: Shape[]; bars: Placed[]; height: number } {
  const shapes: Shape[] = [];
  const bars: Placed[] = [];
  let y = 0;
  let height = 0;
  blocks.forEach(({ skyline, ...block }, at) => {
    const top = Math.min(...block.shapes.map(({ box }) => box.top));
    y = at === 0 ? -top : y + blocks[at - 1].skyline.drop(skyline, ASIDE) + BREATH + stretch;
    shapes.push(...block.shapes.map((shape) => shift(shape, 0, y)));
    bars.push(...block.bars.map((placed) => movedBy(placed, 0, y)));
    height = Math.max(height, ...block.shapes.map(({ box }) => box.bottom + y));
  });
  return { shapes, bars, height };
}

function splitColumns(blocks: System[], columns: number): System[][] {
  if (columns === 1) return [blocks];
  const heights = blocks.map((_, at) => stack(blocks.slice(0, at + 1), 0).height);
  const cut = blocks.findIndex((_, at) => at > 0 && Math.max(heights[at], stack(blocks.slice(at + 1), 0).height) <= Math.max(heights[at + 1] ?? Infinity, stack(blocks.slice(at + 2), 0).height || 0));
  return cut < 0 || cut >= blocks.length - 1 ? [blocks] : [blocks.slice(0, cut + 1), blocks.slice(cut + 1)];
}

export function engrave(reading: Reading, { width, height, columns = 1, lines }: Layout): Page {
  const column = (width - GUTTER * (columns - 1)) / columns;
  const systems = drawLines(reading, lines ?? linesFor(reading, column), column);
  const groups = splitColumns(systems, columns);
  const natural = Math.max(...groups.map((group) => stack(group, 0).height));
  const spare = height ? Math.max(0, height - natural) : 0;
  const stacks = groups.map((group) => stack(group, Math.min(MAX_STRETCH, spare / Math.max(1, group.length - 1))));
  const bars = stacks.flatMap(({ bars }, at) => bars.map((placed) => movedBy(placed, at * (column + GUTTER), 0)));
  return {
    width,
    height: Math.max(...stacks.map((each) => each.height)),
    shapes: stacks.flatMap(({ shapes }, at) => shapes.map((shape) => shift(shape, at * (column + GUTTER), 0))),
    bars: new Map(bars.map(({ index, box }) => [index, box])),
    columns: new Map(bars.map(({ index, columns }) => [index, columns])),
  };
}
