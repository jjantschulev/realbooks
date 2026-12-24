import type { Bar } from "../../src/music/chart.ts";

type Run = { number: number; bars: number[] };

function passagesOf(bars: Bar[]): Run[][] {
  const passages: Run[][] = [[]];
  bars.forEach(({ ending, repeat }, at) => {
    if (ending === undefined) return void ((repeat === "start" || repeat === "both") && passages.push([]));
    const last = passages.at(-1)!.at(-1);
    if (last?.number === ending && last.bars.at(-1) === at - 1) return void last.bars.push(at);
    if (last && ending <= last.number) passages.push([]);
    passages.at(-1)!.push({ number: ending, bars: [at] });
  });
  return passages;
}

export function withOrderedEndings(bars: Bar[]): Bar[] {
  const numbers = new Map(passagesOf(bars).flatMap((runs) => runs.flatMap((run, at) => run.bars.map((bar): [number, number | undefined] => [bar, runs[0].number === 1 ? at + 1 : undefined]))));
  return bars.map(({ ending, ...bar }, at) => (numbers.get(at) === undefined ? bar : { ...bar, ending: numbers.get(at) }));
}
