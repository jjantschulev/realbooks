import { meters, type Bar, type Chart } from "./chart.ts";
import { tickOfBeat } from "./duration.ts";

export type Span = { bar: number; at: number; ticks: number; symbol: string; optional: boolean; continued: boolean };

export function spansOf(chart: Chart): Span[][] {
  const timing = meters(chart);
  let sounding: string | null = null;
  return chart.bars.map((bar, index) => {
    const { ticks } = timing[index];
    const marks = (bar.chords ?? []).map(({ beat, symbol, optional = false }) => ({ at: tickOfBeat(beat), symbol, optional, continued: false }));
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

type Reading = { first?: boolean; last?: boolean; wholeTwice?: boolean };

export function playOrder(chart: Chart, { first = false, last = false, wholeTwice = false }: Reading = {}): number[] {
  const { bars } = chart;
  const intro = introLength(chart);
  const jumpAt = bars.findIndex(({ jump, afterSolos }) => jump && (!afterSolos || last));
  const top = bars.findIndex((bar, index) => index >= intro && !bar.pickup);
  const coda = bars.findIndex((bar, index) => bar.coda && bars.slice(top, index).some(({ toCoda }) => toCoda));
  const aim = Number(bars[jumpAt]?.jump?.match(/al (\d)/)?.[1] ?? 0);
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
  const isWholeForm = (start: number, stop: number) => !wholeTwice && start === top && bars.slice(stop + 1, end).every(({ pickup }) => pickup) && !bars.some(({ ending }) => ending);

  const landing = () => (bars[jumpAt].jump!.startsWith("D.S.") ? bars.findIndex(({ segno }) => segno) : top);
  let jumped = bars[jumpAt]?.afterSolos === true;
  let at = jumped ? landing() : first ? bars.findIndex(({ pickup }) => !pickup) : top;
  const passes = new Map<number, number>();
  while (at < end) {
    const bar = bars[at];
    const start = repeatStart(at);
    const pass = jumped ? Infinity : (passes.get(start) ?? 1);
    const passesBy = aim && jumped ? bar.ending !== aim : pass === Infinity ? endingsFrom(at) > bar.ending! : bar.ending! < pass;
    if (bar.ending && passesBy) {
      at++;
      continue;
    }
    if (!bar.pickup || first) order.push(at);
    const leaves = jumped || (last && jumpAt < 0);
    if (bar.fine && leaves && (jumped ? bars[jumpAt].jump!.endsWith("Fine") : true)) return order;
    if (aim && jumped && bar.ending === aim && bars[at + 1]?.ending !== aim) return order;
    if (bar.toCoda && leaves && coda > at) return [...order, ...bars.slice(coda).map((_, offset) => coda + offset)];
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
      at = landing();
      continue;
    }
    at++;
  }
  return order;
}
