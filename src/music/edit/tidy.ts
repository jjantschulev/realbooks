import { isNote, looseTies, type Bar, type Chart, type Jump } from "../chart.ts";

export const without = <K extends keyof Bar>(bar: Bar, ...fields: K[]): Bar => Object.fromEntries(Object.entries(bar).filter(([field]) => !fields.includes(field as K))) as Bar;

function untied(chart: Chart): Chart {
  const loose = new Set(looseTies(chart).map(({ bar, index }) => `${bar}:${index}`));
  if (!loose.size) return chart;
  const bars = chart.bars.map((bar, at): Bar =>
    bar.notes ? { ...bar, notes: bar.notes.map((event, index) => {
      if (!loose.has(`${at}:${index}`) || !isNote(event)) return event;
      const { tie, ...open } = event;
      return open;
    }) } : bar,
  );
  return { ...chart, bars };
}

function closed(bars: Bar[]): Bar[] {
  const isClosed = (at: number) => bars.find(({ repeat }, index) => index > at && repeat !== undefined)?.repeat === "end";
  return bars.map((bar, at) => (bar.repeat === "start" && !isClosed(at) ? without(bar, "repeat") : bar));
}

function counted(bars: Bar[]): Bar[] {
  const kept: Bar[] = [];
  for (const bar of bars) {
    const before = kept.at(-1)?.ending ?? 0;
    kept.push(bar.ending && bar.ending > 1 && bar.ending !== before && bar.ending !== before + 1 ? without(bar, "ending") : bar);
  }
  return kept;
}

const has = (bars: Bar[], field: "coda" | "segno" | "fine") => bars.some((bar) => bar[field]);
export const canJump = (bars: Bar[], jump: Jump) => (!jump.startsWith("D.S.") || has(bars, "segno")) && (!jump.endsWith("Fine") || has(bars, "fine"));

function guided(bars: Bar[]): Bar[] {
  return bars.map((bar) => {
    const kept = bar.toCoda && !has(bars, "coda") ? without(bar, "toCoda") : bar;
    return kept.jump && !canJump(bars, kept.jump) ? without(kept, "jump", "afterSolos") : kept;
  });
}

export const tidy = (chart: Chart): Chart => untied({ ...chart, bars: guided(counted(closed(chart.bars))) });
