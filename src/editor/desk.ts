import type { Chart } from "../music/chart";
import { isSamePlace, type Place } from "../music/edit/place";

export type Focus = { cursor: Place; target?: Place };
type Step = { chart: Chart; focus: Focus };
export type Desk = ReturnType<typeof createDesk>;

const MOST = 200;

export function createDesk(chart: Chart, { changed, shown }: { changed: (chart: Chart) => void; shown: () => void }) {
  let now: Step = { chart, focus: { cursor: { bar: Math.max(0, chart.bars.findIndex(({ pickup }) => !pickup)), tick: 0 } } };
  let past: Step[] = [];
  let future: Step[] = [];

  function take(from: Step[], to: Step[]) {
    const step = from.pop();
    if (!step) return;
    to.push(now);
    now = step;
    changed(now.chart);
    shown();
  }

  return {
    get chart() {
      return now.chart;
    },
    get focus() {
      return now.focus;
    },
    isPicked: () => now.focus.target !== undefined && isSamePlace(now.focus.cursor, now.focus.target),
    write(next: Chart, focus: Focus = now.focus) {
      if (next !== now.chart) {
        past = [...past, now].slice(-MOST);
        future = [];
        now = { chart: next, focus };
        changed(next);
      }
      now = { ...now, focus };
      shown();
    },
    amend(next: Chart) {
      now = { ...now, chart: next };
      changed(next);
      shown();
    },
    move(focus: Focus) {
      now = { ...now, focus };
      shown();
    },
    pick(place: Place) {
      now = { ...now, focus: { cursor: place, target: place } };
      shown();
    },
    undo: () => take(past, future),
    redo: () => take(future, past),
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };
}
