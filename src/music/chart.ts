import { parseChord } from "./chord.ts";
import { parseDuration, TICKS, tripletGroups } from "./duration.ts";
import { isKey } from "./key.ts";
import { parsePitch } from "./pitch.ts";

export const MARKS = ["staccato", "accent", "marcato", "tenuto", "fermata"] as const;
export const JUMPS = ["D.C.", "D.C. al Fine", "D.C. al Coda", "D.C. al 2nd ending", "D.S.", "D.S. al Fine", "D.S. al Coda", "D.S. al 2nd ending"] as const;

export type Mark = (typeof MARKS)[number];
export type Jump = (typeof JUMPS)[number];

export type Note = { pitch: string; duration: string; tie?: true; optional?: true; grace?: string[]; marks?: Mark[] };
export type Rest = { rest: true; duration: string };
export type Event = Note | Rest;
export type ChordEvent = { beat: number; symbol: string; optional?: true };

export type Bar = {
  pickup?: true;
  section?: string;
  key?: string;
  time?: string;
  repeat?: "start" | "end" | "both";
  ending?: number;
  barline?: "double" | "final";
  segno?: true;
  coda?: true;
  toCoda?: true;
  fine?: true;
  jump?: Jump;
  afterSolos?: true;
  text?: string;
  break?: true;
  chords?: ChordEvent[];
  alternates?: ChordEvent[];
  notes?: Event[];
};

export type Chart = {
  song: string;
  title: string;
  composer: string;
  source: { book: string; page: number };
  key: string;
  time: string;
  feel: string;
  tempo: number;
  alternatesNote?: string;
  bars: Bar[];
};

export const hasAlternates = ({ bars }: Chart) => bars.some(({ alternates }) => alternates);

export const isNote = (event: Event): event is Note => "pitch" in event;

export function barTicks(time: string): number {
  const [count, unit] = time.split("/").map(Number);
  return (count * TICKS * 4) / unit;
}

export const lengthOf = (events: Event[]) => events.reduce((sum, event) => sum + parseDuration(event.duration)!.ticks, 0);

export type Meter = { time: string; key: string; ticks: number };

export function meters(chart: Chart): Meter[] {
  let { time, key } = chart;
  return chart.bars.map((bar) => {
    time = bar.time ?? time;
    key = bar.key ?? key;
    const ticks = bar.pickup && bar.notes ? lengthOf(bar.notes) : barTicks(time);
    return { time, key, ticks };
  });
}

const FIELDS: Record<string, string[]> = {
  chart: ["song", "title", "composer", "source", "key", "time", "feel", "tempo", "alternatesNote", "bars"],
  bar: ["pickup", "section", "key", "time", "repeat", "ending", "barline", "segno", "coda", "toCoda", "fine", "jump", "afterSolos", "text", "break", "chords", "alternates", "notes"],
  note: ["pitch", "rest", "duration", "tie", "optional", "grace", "marks"],
  chord: ["beat", "symbol", "optional"],
};

const rowsOf = ({ chords, alternates }: Bar) => [["chord", chords], ["alternate", alternates]] as const;

const TIME = /^\d{1,2}\/(2|4|8)$/;

export function problemsIn(chart: Chart): string[] {
  const problems: string[] = [];
  const check = (ok: boolean, where: string, problem: string) => void (ok || problems.push(`${where}: ${problem}`));
  const known = (value: object, kind: string, where: string) =>
    Object.keys(value).forEach((field) => check(FIELDS[kind].includes(field), where, `unknown field "${field}"`));
  const attempt = (where: string, read: () => unknown) => {
    try {
      read();
    } catch (error) {
      problems.push(`${where}: ${(error as Error).message}`);
    }
  };

  known(chart, "chart", "chart");
  for (const field of ["song", "title", "composer", "feel"] as const) check(typeof chart[field] === "string", "chart", `"${field}" must be text`);
  check(isKey(chart.key), "chart", `"${chart.key}" is not a major key name`);
  check(TIME.test(chart.time), "chart", `"${chart.time}" is not a time signature`);
  check(chart.tempo >= 30 && chart.tempo <= 400, "chart", `tempo ${chart.tempo} is out of range`);
  check(typeof chart.source?.book === "string" && Number.isInteger(chart.source?.page), "chart", "source needs a book and a page");
  check(Array.isArray(chart.bars) && chart.bars.length > 0, "chart", "no bars");
  if (problems.length) return problems;

  chart.bars.forEach((bar, index) => {
    const where = `bar ${index}`;
    known(bar, "bar", where);
    if (bar.key !== undefined) check(isKey(bar.key), where, `"${bar.key}" is not a major key name`);
    if (bar.time !== undefined) check(TIME.test(bar.time), where, `"${bar.time}" is not a time signature`);
    if (bar.repeat !== undefined) check(["start", "end", "both"].includes(bar.repeat), where, `unknown repeat "${bar.repeat}"`);
    if (bar.barline !== undefined) check(["double", "final"].includes(bar.barline), where, `unknown barline "${bar.barline}"`);
    if (bar.jump !== undefined) check(JUMPS.includes(bar.jump), where, `unknown jump "${bar.jump}"`);
    if (bar.ending !== undefined) check(Number.isInteger(bar.ending) && bar.ending > 0, where, "ending must be a positive number");
    (bar.notes ?? []).forEach((event, at) => {
      const spot = `${where} note ${at + 1}`;
      known(event, "note", spot);
      check(typeof event.duration === "string" && parseDuration(event.duration) !== null, spot, `"${event.duration}" is not a duration`);
      check(isNote(event) !== "rest" in event, spot, "needs a pitch or a rest");
      if (!isNote(event)) return;
      attempt(spot, () => parsePitch(event.pitch));
      check(/\d$/.test(event.pitch), spot, `"${event.pitch}" has no octave`);
      event.grace?.forEach((pitch) => attempt(spot, () => parsePitch(pitch)));
      event.marks?.forEach((mark) => check(MARKS.includes(mark), spot, `unknown mark "${mark}"`));
    });
    for (const [kind, chords = []] of rowsOf(bar)) {
      chords.forEach((chord, at) => {
        const spot = `${where} ${kind} ${at + 1}`;
        known(chord, "chord", spot);
        attempt(spot, () => parseChord(chord.symbol));
        check(chord.beat >= 1 && (at === 0 || chord.beat > chords[at - 1].beat), spot, "beats must start at 1 and rise");
      });
    }
  });
  if (problems.length) return problems;

  const timing = meters(chart);
  const events = chart.bars.flatMap((bar, index) => (bar.notes ?? []).map((event) => ({ event, index })));
  chart.bars.forEach((bar, index) => {
    const where = `bar ${index}`;
    const { ticks, time } = timing[index];
    const full = barTicks(time);
    if (bar.notes) {
      const length = lengthOf(bar.notes);
      if (bar.pickup) check(length < full, where, "a pickup must be shorter than a bar");
      else check(length === full, where, `holds ${length / TICKS} quarter notes, but ${time} needs ${full / TICKS}`);
      for (const group of tripletGroups(bar.notes.map(({ duration }) => duration))) {
        const contiguous = group.every((at, i) => i === 0 || at === group[i - 1] + 1);
        const whole = lengthOf(group.map((at) => bar.notes![at])) % (TICKS / 2) === 0;
        check(contiguous && whole, where, "has an incomplete triplet");
      }
    }
    for (const [kind, chords = []] of rowsOf(bar)) chords.forEach(({ beat, symbol }) => check((beat - 1) * TICKS < ticks, where, `${kind} ${symbol} on beat ${beat} is outside the bar`));
  });
  chart.bars.forEach((bar, index) => {
    const lands = bar.section || bar.repeat === "start" || bar.repeat === "both" || bar.coda || (bar.ending && chart.bars[index - 1]?.ending !== bar.ending);
    if (lands && !bar.pickup) check(bar.chords?.[0]?.beat === 1, `bar ${index}`, "a section, repeat, ending or coda must start with a chord on beat 1");
  });
  events.forEach(({ event, index }, at) => {
    if (!isNote(event) || !event.tie) return;
    const nexts = nextAfterTie(chart, events, at);
    check(nexts.length > 0 && nexts.some((next) => isNote(next) && next.pitch === event.pitch), `bar ${index}`, `the tie from ${event.pitch} does not reach the same pitch`);
  });
  const opens = chart.bars.filter(({ repeat }) => repeat === "start" || repeat === "both").length;
  const closes = chart.bars.filter(({ repeat }) => repeat === "end" || repeat === "both").length;
  check(opens <= closes, "form", "a repeat starts but never ends");
  check(!chart.bars.some(({ toCoda }) => toCoda) || chart.bars.some(({ coda }) => coda), "form", "there is a To Coda but no coda");
  check(!chart.bars.some(({ jump }) => jump?.startsWith("D.S.")) || chart.bars.some(({ segno }) => segno), "form", "there is a D.S. but no segno");
  check(!chart.bars.some(({ jump }) => jump?.endsWith("Fine")) || chart.bars.some(({ fine }) => fine), "form", "there is an al Fine but no Fine");
  return problems;
}

function nextAfterTie(chart: Chart, events: { event: Event; index: number }[], at: number): Event[] {
  const next = events[at + 1];
  const { index } = events[at];
  const ending = chart.bars[index].repeat === "end" || chart.bars[index].repeat === "both";
  if (!ending || next?.index === index) return next ? [next.event] : [];
  let start = index;
  while (start > 0 && chart.bars[start].repeat !== "start" && chart.bars[start].repeat !== "both") start--;
  const back = events.find((candidate) => candidate.index >= start);
  return [next?.event, back?.event].filter((event) => event !== undefined);
}
