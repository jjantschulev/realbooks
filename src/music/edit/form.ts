import { barTicks, isNote, lengthOf, meters, type Bar, type Chart, type Event, type Jump, type Meter } from "../chart.ts";
import { TICKS } from "../duration.ts";
import { tickOf } from "./chords.ts";
import { soundsIn } from "./notes.ts";
import { grown } from "./place.ts";
import { restsBetween, spelled } from "./lengths.ts";
import { tidy, without } from "./tidy.ts";

export type Range = { from: number; to: number };

const mapBars = (chart: Chart, change: (bar: Bar, index: number) => Bar): Chart => tidy({ ...chart, bars: chart.bars.map(change) });
const set = <K extends keyof Bar>(bar: Bar, field: K, value: Bar[K] | undefined): Bar => (value === undefined ? without(bar, field) : { ...bar, [field]: value });
const isIn = ({ from, to }: Range, index: number) => index >= from && index <= to;

function cropped(notes: Event[], ticks: number, time: string): Event[] {
  const length = lengthOf(notes);
  if (length === ticks) return notes;
  if (length < ticks) return [...notes, ...(restsBetween(length, ticks, time) ?? [])];
  const kept = soundsIn(notes).filter((sound) => sound.to <= ticks && (!sound.triplet || sound.triplet.to <= ticks));
  const end = kept.at(-1)?.to ?? 0;
  const cut = soundsIn(notes).find((sound) => sound.from === end);
  const tail = cut && !cut.triplet && isNote(cut.event) && cut.from < ticks ? spelled(ticks - end) : undefined;
  const last = tail && isNote(cut!.event) ? tail.map((duration, at): Event => ({ pitch: (cut!.event as { pitch: string }).pitch, duration, ...(at < tail.length - 1 && { tie: true as const }) })) : (restsBetween(end, ticks, time) ?? []);
  return [...kept.map(({ event }) => event), ...last];
}

function refit(bar: Bar, { ticks, time }: Meter): Bar {
  if (bar.pickup) return bar.notes && lengthOf(bar.notes) >= barTicks(time) ? { ...bar, notes: fromEnd(bar.notes, barTicks(time) / 2, time) } : bar;
  const inside = (chords?: Bar["chords"]) => chords?.filter((chord) => tickOf(chord) < ticks);
  const [chords, alternates] = [inside(bar.chords), inside(bar.alternates)];
  const notes = bar.notes && cropped(bar.notes, ticks, time);
  return { ...without(bar, "chords", "alternates", "notes"), ...(chords?.length && { chords }), ...(alternates?.length && { alternates }), ...(notes && { notes }) };
}

function refitted(chart: Chart): Chart {
  const timing = meters(chart);
  return tidy({ ...chart, bars: chart.bars.map((bar, index) => refit(bar, timing[index])) });
}

export function setSection(chart: Chart, at: number, section: string | undefined): Chart {
  return mapBars(chart, (bar, index) => {
    if (index === at) return set(bar, "section", section);
    if (index !== at - 1 || bar.repeat === "end" || bar.repeat === "both" || bar.barline === "final") return bar;
    return set(bar, "barline", section === undefined ? undefined : "double");
  });
}

export const isRepeated = ({ bars }: Chart, { from, to }: Range) =>
  from === to ? bars[from].repeat === "both" : bars[from].repeat === "start" && bars[to].repeat === "end" && bars.slice(from + 1, to).every(({ repeat }) => repeat === undefined);

export function setRepeat(chart: Chart, range: Range, on: boolean): Chart {
  const { bars } = chart;
  const cuts = (at: number) => bars[at]?.repeat === "end" && at > range.to && !bars.slice(range.to + 1, at).some(({ repeat }) => repeat);
  return mapBars(chart, (bar, index) => {
    if (cuts(index)) return without(bar, "repeat");
    if (!isIn(range, index)) return bar;
    const sign = range.from === range.to ? "both" : index === range.from ? "start" : index === range.to ? "end" : undefined;
    return set(bar, "repeat", on ? sign : undefined);
  });
}

const repeatStart = (bars: Bar[], from: number) => {
  let at = from - 1;
  while (at > 0 && !bars[at].repeat && !bars[at].section) at--;
  return at;
};

export const canEnd = ({ bars }: Chart, { from }: Range, ending: number) => (ending === 1 ? from > 0 && !bars[from - 1].pickup && !bars[from - 1].ending : bars[from - 1]?.ending === ending - 1);

export function setEnding(chart: Chart, range: Range, ending: number | undefined): Chart {
  const { bars } = chart;
  const isFirst = ending === 1;
  const start = isFirst ? repeatStart(bars, range.from) : -1;
  return mapBars(chart, (bar, index) => {
    if (isFirst && index === start && bar.repeat !== "end") return set(bar, "repeat", "start");
    if (!isIn(range, index)) return bar;
    const signed = isFirst ? set(bar, "repeat", index === range.to ? "end" : undefined) : ending === undefined && bar.ending === 1 && bar.repeat === "end" ? without(bar, "repeat") : bar;
    return set(signed, "ending", ending);
  });
}

type Sign = "segno" | "coda" | "toCoda" | "fine";
export const setSign = (chart: Chart, at: number, sign: Sign, on: boolean): Chart =>
  mapBars(chart, (bar, index) => (sign === "coda" || sign === "segno" || index === at ? set(bar, sign, on && index === at ? true : undefined) : bar));

export const setBarline = (chart: Chart, at: number, barline: Bar["barline"]): Chart => mapBars(chart, (bar, index) => (index === at ? set(bar, "barline", barline) : bar));

export const setJump = (chart: Chart, at: number, jump: Jump | undefined): Chart =>
  mapBars(chart, (bar, index) => (index === at ? set(without(bar, "afterSolos"), "jump", jump) : without(bar, "jump", "afterSolos")));

export function setSigns(chart: Chart, { from, to }: Range, signs: { key?: string; time?: string }): Chart {
  const before = meters(chart);
  const old = before[from];
  const isWhole = from === 0 || chart.bars.slice(0, from).every(({ pickup }) => pickup);
  const fields = Object.keys(signs) as ("key" | "time")[];
  const bars = chart.bars.map((bar, index): Bar =>
    fields.reduce((each, field) => {
      if (index === from) return isWhole || before[from - 1]?.[field] === signs[field] ? without(each, field) : { ...each, [field]: signs[field] };
      if (isIn({ from, to }, index)) return without(each, field);
      if (index === to + 1 && each[field] === undefined && old[field] !== signs[field]) return { ...each, [field]: before[index][field] };
      return each;
    }, bar),
  );
  return refitted({ ...chart, ...(isWhole && signs), bars });
}

export function untilNext(chart: Chart, { from, to }: Range, field: "key" | "time"): Range {
  if (from !== to) return { from, to };
  const next = chart.bars.findIndex((bar, at) => at > from && bar[field] !== undefined);
  return { from, to: next < 0 ? chart.bars.length - 1 : next - 1 };
}

export const pickupOf = ({ bars }: Chart) => (bars[0].pickup && bars[0].notes ? lengthOf(bars[0].notes) : 0);

export function setPickup(chart: Chart, ticks: number): Chart {
  const [first, ...others] = chart.bars;
  const rest = first.pickup ? others : chart.bars;
  const length = Math.min(ticks, barTicks(chart.time) - TICKS / 2);
  if (length <= 0 || !rest.length) return tidy({ ...chart, bars: rest });
  const notes = first.pickup && first.notes ? fromEnd(first.notes, length, chart.time) : restsBetween(0, length, chart.time)!;
  return tidy({ ...chart, bars: [{ pickup: true, notes }, ...rest] });
}

function fromEnd(notes: Event[], ticks: number, time: string): Event[] {
  const sounds = soundsIn(notes);
  const cut = lengthOf(notes) - ticks;
  const kept = sounds.filter(({ from, triplet }) => (triplet?.from ?? from) >= cut);
  const start = (kept[0]?.from ?? lengthOf(notes)) - cut;
  return [...(start > 0 ? (restsBetween(0, start, time) ?? []) : []), ...kept.map(({ event }) => event)];
}

export type Music = Pick<Bar, "chords" | "alternates" | "notes">;
export const copyMusic = ({ bars }: Chart, { from, to }: Range): Music[] =>
  bars.slice(from, to + 1).filter(({ pickup }) => !pickup).map(({ chords, alternates, notes }) => ({ ...(chords && { chords }), ...(alternates && { alternates }), ...(notes && { notes }) }));

export function pasteMusic(chart: Chart, at: number, music: Music[]): Chart {
  const ready = grown(chart, at + music.length);
  const bars = ready.bars.map((bar, index) => (isIn({ from: at, to: at + music.length - 1 }, index) && !bar.pickup ? { ...without(bar, "chords", "alternates", "notes"), ...music[index - at] } : bar));
  return refitted({ ...ready, bars });
}

export function addBars(chart: Chart, after: number, count: number): Chart {
  const { bars } = chart;
  const { barline, repeat, ending } = bars[after];
  const opened: Bar = { ...without(bars[after], "barline", "repeat"), ...((repeat === "start" || repeat === "both") && { repeat: "start" }) };
  const closing: Bar = { ...(barline && { barline }), ...((repeat === "end" || repeat === "both") && { repeat: "end" }) };
  const added = Array.from({ length: count }, (_, at): Bar => ({ ...(ending && { ending }), ...(at === count - 1 && closing) }));
  return tidy({ ...chart, bars: [...bars.slice(0, after), opened, ...added, ...bars.slice(after + 1)] });
}

export function removeBars(chart: Chart, { from, to }: Range): Chart {
  const { bars } = chart;
  const gone = bars.slice(from, to + 1);
  const kept = [...bars.slice(0, from), ...bars.slice(to + 1)];
  if (!kept.some(({ pickup }) => !pickup)) return tidy({ ...chart, bars: [{ barline: "final" }] });
  const timing = meters(chart);
  const [next, last] = [bars[to + 1], bars[from - 1]];
  const opens = gone.findLast(({ repeat }) => repeat)?.repeat === "start";
  const closes = gone.find(({ repeat }) => repeat)?.repeat === "end";
  const isEnd = gone.some(({ barline }) => barline === "final");
  const section = gone.findLast(({ section }) => section !== undefined)?.section;
  const joined = kept.map((bar): Bar => {
    if (bar === next) {
      const signs = (["key", "time"] as const).filter((field) => bar[field] === undefined && (timing[from - 1] ?? chart)[field] !== timing[to + 1][field]);
      return {
        ...bar,
        ...Object.fromEntries(signs.map((field) => [field, timing[to + 1][field]])),
        ...(opens && !bar.repeat && { repeat: "start" as const }),
        ...(opens && bar.repeat === "end" && { repeat: "both" as const }),
        ...(section !== undefined && bar.section === undefined && { section }),
      };
    }
    if (bar === last) return { ...bar, ...(closes && { repeat: bar.repeat === "start" ? ("both" as const) : (bar.repeat ?? ("end" as const)) }), ...(!next && isEnd ? { barline: "final" as const } : {}) };
    return bar;
  });
  return refitted({ ...chart, bars: joined });
}

export function sectionAround({ bars }: Chart, at: number): Range {
  const starts = (index: number) => index === 0 || bars[index].section !== undefined || (bars[index].ending !== undefined && bars[index - 1].ending !== bars[index].ending);
  let [from, to] = [at, at];
  while (from > 0 && !starts(from)) from--;
  while (to < bars.length - 1 && !starts(to + 1)) to++;
  return { from, to };
}

