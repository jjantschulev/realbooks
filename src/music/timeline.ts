import { meters, type Bar, type Chart } from "./chart.ts";
import { TICKS } from "./duration.ts";

export type Span = { bar: number; at: number; ticks: number; symbol: string; optional: boolean; continued: boolean };

export function spansOf(chart: Chart): Span[][] {
  const timing = meters(chart);
  let sounding: string | null = null;
  return chart.bars.map((bar, index) => {
    const { ticks } = timing[index];
    const marks = (bar.chords ?? []).map(({ beat, symbol, optional = false }) => ({ at: Math.round((beat - 1) * TICKS), symbol, optional, continued: false }));
    if (sounding && !bar.pickup && marks[0]?.at !== 0) marks.unshift({ at: 0, symbol: sounding, optional: false, continued: true });
    if (marks.length) sounding = marks.at(-1)!.symbol;
    return marks.map((mark, at) => ({ ...mark, bar: index, ticks: (marks[at + 1]?.at ?? ticks) - mark.at }));
  });
}

const opens = ({ repeat }: Bar) => repeat === "start" || repeat === "both";
const closes = ({ repeat }: Bar) => repeat === "end" || repeat === "both";

export const introLength = ({ bars }: Chart) => {
  if (!bars.some(({ section }) => section === "Intro")) return 0;
  const end = bars.findIndex(({ section }, index) => section !== undefined && section !== "Intro" && index > 0);
  return end < 0 ? 0 : end;
};

type Pass = { first?: boolean; last?: boolean };

export function playOrder(chart: Chart, { first = false, last = false }: Pass = {}): number[] {
  const { bars } = chart;
  const intro = introLength(chart);
  const jumpAt = bars.findIndex(({ jump, afterSolos }) => jump && (!afterSolos || last));
  const top = bars.findIndex((bar, index) => index >= intro && !bar.pickup);
  const coda = bars.findIndex((bar, index) => bar.coda && bars.slice(top, index).some(({ toCoda }) => toCoda));
  const end = coda < 0 ? bars.length : coda;
  const order: number[] = [];

  const repeatStart = (from: number) => {
    let at = from;
    while (at > top && !opens(bars[at])) at--;
    return at;
  };
  const endingsFrom = (from: number) => {
    let at = from;
    let highest = 0;
    while (at < end && (bars[at].ending || at === from)) highest = Math.max(highest, bars[at++].ending ?? 0);
    return highest;
  };
  const isWholeForm = (start: number, stop: number) => start === top && bars.slice(stop + 1, end).every(({ pickup }) => pickup) && !bars.some(({ ending }) => ending);

  let at = first ? bars.findIndex(({ pickup }) => !pickup) : top;
  let jumped = false;
  const passes = new Map<number, number>();
  while (at < end) {
    const bar = bars[at];
    const start = repeatStart(at);
    const pass = jumped ? Infinity : (passes.get(start) ?? 1);
    if (bar.ending && pass === Infinity ? endingsFrom(at) > bar.ending! : bar.ending && bar.ending < pass) {
      at++;
      continue;
    }
    if (!bar.pickup || first) order.push(at);
    const landing = jumped || (last && jumpAt < 0);
    if (bar.fine && landing && (jumped ? bars[jumpAt].jump!.endsWith("Fine") : true)) return order;
    if (bar.toCoda && landing && coda > at) return [...order, ...bars.slice(coda).map((_, offset) => coda + offset)];
    if (closes(bar) && !jumped && !isWholeForm(start, at)) {
      const wanted = bar.ending ? endingsFrom(at) : 2;
      if (pass < Math.max(wanted, 2) && !(bar.ending && bar.ending === wanted)) {
        passes.set(start, pass + 1);
        at = start;
        continue;
      }
    }
    if (at === jumpAt && !jumped) {
      jumped = true;
      at = bar.jump!.startsWith("D.S.") ? bars.findIndex(({ segno }) => segno) : top;
      continue;
    }
    at++;
  }
  return order;
}
