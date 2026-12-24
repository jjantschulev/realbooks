import type { Bar } from "../music/chart.ts";

export type Line = { bars: number[]; slots: number; under?: number };

const startsSegment = (bar: Bar, before?: Bar) =>
  !before?.pickup && (bar.section !== undefined || bar.break || bar.coda || (bar.ending !== undefined && bar.ending > 1 && before?.ending !== bar.ending));

function segmentsOf(bars: Bar[]): number[][] {
  const segments: number[][] = [];
  bars.forEach((bar, index) => {
    if (index === 0 || startsSegment(bar, bars[index - 1])) segments.push([]);
    segments.at(-1)!.push(index);
  });
  return segments;
}

function chunk(bars: Bar[], segment: number[], perLine: number): number[][] {
  const lines: number[][] = [[]];
  let counted = 0;
  for (const index of segment) {
    if (counted === perLine) {
      lines.push([]);
      counted = 0;
    }
    lines.at(-1)!.push(index);
    if (!bars[index].pickup) counted++;
  }
  const last = lines.at(-1)!;
  if (lines.length > 1 && last.every((index) => bars[index].pickup)) {
    lines.pop();
    lines.at(-1)!.push(...last);
  }
  return lines;
}

export function breakLines(bars: Bar[], perLine: number, fits: (indexes: number[]) => boolean): Line[] {
  type Part = { bars: number[]; size: number };
  const split = (part: Part): Part[] => (part.size <= 1 || fits(part.bars) ? [part] : chunk(bars, part.bars, part.size / 2).flatMap((half) => split({ bars: half, size: part.size / 2 })));
  const lines: Line[] = [];
  for (const segment of segmentsOf(bars)) {
    const { ending } = bars[segment[0]];
    const firstEnding = bars.findLastIndex((bar, at) => at < segment[0] && bar.ending === 1 && bars[at - 1]?.ending !== 1);
    for (const { bars: indexes, size } of chunk(bars, segment, perLine).flatMap((line) => split({ bars: line, size: perLine }))) {
      const counted = indexes.filter((index) => !bars[index].pickup).length;
      const under = ending && ending > 1 && indexes[0] === segment[0] && counted < size ? firstEnding : undefined;
      lines.push({ bars: indexes, slots: Math.max(counted, 1) / size, under });
    }
  }
  return lines;
}
