import { isArrangement, ownBars, type Block } from "./blocks.ts";
import { parseChord } from "./chord.ts";
import { isWhole, parseDuration, TICKS, tickOfBeat, tupletGroups } from "./duration.ts";
import { isKey } from "./key.ts";
import { parsePitch } from "./pitch.ts";

export const MARKS = ["staccato", "accent", "marcato", "tenuto", "fermata"] as const;
export const JUMPS = ["D.C.", "D.C. al Fine", "D.C. al Coda", "D.C. al 1st ending", "D.C. al 2nd ending", "D.C. al 3rd ending", "D.S.", "D.S. al Fine", "D.S. al Coda", "D.S. al 1st ending", "D.S. al 2nd ending", "D.S. al 3rd ending"] as const;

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
  source?: { book: string; page?: number };
  key: string;
  time: string;
  feel: string;
  tempo: number;
  alternatesNote?: string;
  arrangement?: Block[];
  bars: Bar[];
};

export const hasNotes = ({ bars }: Chart) => bars.some(({ notes }) => notes);
export const writtenBars = ({ bars }: Chart) => bars.findLastIndex(({ notes, chords }) => notes || chords) + 1;
const LINE = 4;
export function writtenPart(chart: Chart): Chart {
  const first = Math.max(0, chart.bars.findIndex(({ pickup }) => !pickup));
  const written = writtenBars(chart);
  return written ? { ...chart, bars: chart.bars.slice(0, first + Math.ceil(Math.max(0, written - first) / LINE) * LINE || written) } : chart;
}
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
  chart: ["song", "title", "composer", "source", "key", "time", "feel", "tempo", "alternatesNote", "arrangement", "bars"],
  bar: ["pickup", "section", "key", "time", "repeat", "ending", "barline", "segno", "coda", "toCoda", "fine", "jump", "afterSolos", "text", "break", "chords", "alternates", "notes"],
  note: ["pitch", "rest", "duration", "tie", "optional", "grace", "marks"],
  chord: ["beat", "symbol", "optional"],
};

const rowsOf = ({ chords, alternates }: Bar) => [["chord", chords], ["alternate", alternates]] as const;

const TIME = /^[1-9]\d?\/(2|4|8)$/;
const LONGEST: Record<string, number> = { song: 120, title: 120, composer: 160, feel: 60, alternatesNote: 300, section: 24, text: 120 };
const MOST_BARS = 400;

function checklist() {
  const problems: string[] = [];
  const check = (ok: boolean, where: string, problem: string) => void (ok || problems.push(`${where}: ${problem}`));
  return { problems, check };
}

export function faultsIn(chart: Chart): string[] {
  try {
    return readFaults(chart);
  } catch {
    return ["chart: it is not readable"];
  }
}

function readFaults(chart: Chart): string[] {
  const { problems, check } = checklist();
  const text = (value: unknown, field: string, where: string) => check(typeof value === "string" && value.length <= LONGEST[field], where, `"${field}" must be text with at most ${LONGEST[field]} characters`);
  const known = (value: object, kind: string, where: string) => {
    check(typeof value === "object" && !Array.isArray(value), where, `a ${kind} must be an object`);
    Object.entries(value).forEach(([field, content]) => check(FIELDS[kind].includes(field) && content !== null, where, `unknown field "${field}"`));
  };
  const attempt = (where: string, read: () => unknown) => {
    try {
      read();
    } catch (error) {
      problems.push(`${where}: ${(error as Error).message}`);
    }
  };

  known(chart, "chart", "chart");
  for (const field of ["song", "title", "composer", "feel"] as const) text(chart[field], field, "chart");
  check(chart.title.trim() !== "", "chart", "a song needs a title");
  if (chart.alternatesNote !== undefined) text(chart.alternatesNote, "alternatesNote", "chart");
  check(isKey(chart.key), "chart", `"${chart.key}" is not a major key name`);
  check(TIME.test(chart.time), "chart", `"${chart.time}" is not a time signature`);
  check(chart.tempo >= 30 && chart.tempo <= 400, "chart", `tempo ${chart.tempo} is out of range`);
  if (chart.source !== undefined) check(typeof chart.source.book === "string" && (chart.source.page === undefined || Number.isInteger(chart.source.page)), "chart", "source needs a book");
  check(Array.isArray(chart.bars) && chart.bars.length > 0, "chart", "no bars");
  check(chart.bars?.length <= MOST_BARS, "chart", `more than ${MOST_BARS} bars`);
  if (problems.length) return problems;

  chart.bars.forEach((bar, index) => {
    const where = `bar ${index}`;
    known(bar, "bar", where);
    for (const field of ["section", "text"] as const) if (bar[field] !== undefined) text(bar[field], field, where);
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
  chart.bars.forEach((bar, index) => {
    const where = `bar ${index}`;
    const { ticks, time } = timing[index];
    const full = barTicks(time);
    if (bar.notes) {
      const length = lengthOf(bar.notes);
      if (bar.pickup) check(length > 0 && length < full, where, "a pickup must be shorter than a bar");
      else check(length === full, where, `holds ${length / TICKS} quarter notes, but ${time} needs ${full / TICKS}`);
    }
    for (const [kind, chords = []] of rowsOf(bar)) chords.forEach(({ beat, symbol }) => check(tickOfBeat(beat) < ticks, where, `${kind} ${symbol} on beat ${beat} is outside the bar`));
  });
  const has = (test: (bar: Bar) => unknown) => chart.bars.some((bar) => test(bar));
  if (chart.arrangement !== undefined) {
    check(isArrangement(chart.arrangement), "arrangement", "it is not readable");
    if (isArrangement(chart.arrangement)) chart.arrangement.forEach((block, at) => ownBars(block) && faultsInOwn(chart, ownBars(block)!).forEach((fault) => check(false, `block ${at}`, fault)));
  }
  check(!has(({ toCoda }) => toCoda) || has(({ coda }) => coda), "form", "there is a To Coda but no coda");
  check(!has(({ jump }) => jump?.startsWith("D.S.")) || has(({ segno }) => segno), "form", "there is a D.S. but no segno");
  check(!has(({ jump }) => jump?.endsWith("Fine")) || has(({ fine }) => fine), "form", "there is an al Fine but no Fine");
  return problems;
}

export const faultsInOwn = ({ arrangement, ...chart }: Chart, bars: Bar[]) => faultsIn({ ...chart, bars });

export function slipsIn(chart: Chart): string[] {
  const { problems, check } = checklist();
  chart.bars.forEach(({ notes = [] }, index) => {
    for (const group of tupletGroups(notes.map(({ duration }) => duration))) {
      const { count, members } = group;
      const contiguous = members.every((at, i) => i === 0 || at === members[i - 1] + 1);
      check(contiguous && isWhole(group), `bar ${index}`, `has an incomplete ${count === 3 ? "triplet" : "quintuplet"}`);
    }
  });
  looseTies(chart).forEach(({ bar, pitch }) => check(false, `bar ${bar}`, `the tie from ${pitch} does not reach the same pitch`));
  const count = (...signs: Bar["repeat"][]) => chart.bars.filter(({ repeat }) => repeat && signs.includes(repeat)).length;
  check(count("start", "both") <= count("end", "both"), "form", "a repeat starts but never ends");
  return problems;
}

export const lands = (bars: Bar[], index: number) => {
  const { section, repeat, coda, ending } = bars[index];
  return section !== undefined || repeat === "start" || repeat === "both" || coda === true || (ending !== undefined && bars[index - 1]?.ending !== ending);
};

export function problemsIn(chart: Chart): string[] {
  const faults = faultsIn(chart);
  if (faults.length) return faults;
  const { problems, check } = checklist();
  check(chart.source !== undefined, "chart", "source needs a book");
  chart.bars.forEach((bar, index) => {
    if (lands(chart.bars, index) && !bar.pickup) check(bar.chords?.[0]?.beat === 1, `bar ${index}`, "a section, repeat, ending or coda must start with a chord on beat 1");
  });
  return [...problems, ...slipsIn(chart)];
}

type Placed = { event: Event; bar: number; index: number };
export const eventsIn = ({ bars }: Chart): Placed[] => bars.flatMap(({ notes = [] }, bar) => notes.map((event, index) => ({ event, bar, index })));

export function looseTies(chart: Chart): { bar: number; index: number; pitch: string }[] {
  const events = eventsIn(chart);
  return events.flatMap(({ event, bar, index }, at) => {
    if (!isNote(event) || !event.tie) return [];
    const reaches = nextAfterTie(chart, events, at).some((next) => isNote(next) && next.pitch === event.pitch);
    return reaches ? [] : [{ bar, index, pitch: event.pitch }];
  });
}

function nextAfterTie(chart: Chart, events: Placed[], at: number): Event[] {
  const next = events[at + 1];
  const { bar } = events[at];
  const ending = chart.bars[bar].repeat === "end" || chart.bars[bar].repeat === "both";
  if (!ending || next?.bar === bar) return next ? [next.event] : [];
  let start = bar;
  while (start > 0 && chart.bars[start].repeat !== "start" && chart.bars[start].repeat !== "both") start--;
  const back = events.find((candidate) => candidate.bar >= start);
  return [next?.event, back?.event].filter((event) => event !== undefined);
}
