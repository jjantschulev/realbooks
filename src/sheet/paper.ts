import { TICKS } from "../music/duration.ts";
import { signature } from "../music/key.ts";
import { glyph, type GlyphName } from "./metrics.ts";
import { bar, glyphShape, type Box, type Shape } from "./shapes.ts";
import type { Skyline } from "./skyline.ts";

export const STAFF = 4;
export const LINE = 0.13;
export const THIN = 0.18;

export type Signs = { key?: string; from?: string; time?: string };
export type Start = { width: number; draw: (left: number) => Shape[] };
export type Room = { comfortable: number; extra: number };
export type Paper = {
  margin: number;
  start: (signs: Signs) => Start;
  change: (signs: Signs) => Start;
  lines: (left: number, right: number) => Shape[];
  gap: (ticks: number) => number;
  afterChords: number;
  wholeLines: number;
  barWidth: (level: number, room: Room) => number;
  chordLine: (chords: Box[], skyline: Skyline) => number;
  repeatSign: (from: number, to: number, width: number) => number;
};

export const LEAD = 1.2;
const QUARTER = 3.4;

const SHARPS = [0, 1.5, -0.5, 1, 2.5, 0.5, 2];
const FLATS = [2, 0.5, 2.5, 1, 3, 1.5, 3.5];
const count = (key: string) => signature(key).filter(Boolean).length;
const isFlat = (key: string) => signature(key).includes(-1);
const STEP_WIDTH: Partial<Record<GlyphName, number>> = { flat: 0.95, sharp: 1.25, natural: 0.95 };

type SignatureMark = { name: GlyphName; y: number };
function signatureMarks(key: string, from?: string): SignatureMark[] {
  const marks = (isFlat(key) ? FLATS : SHARPS).slice(0, count(key)).map((y) => ({ name: (isFlat(key) ? "flat" : "sharp") as GlyphName, y }));
  const cancelled = from && !count(key) ? (isFlat(from) ? FLATS : SHARPS).slice(0, count(from)).map((y) => ({ name: "natural" as GlyphName, y })) : [];
  return [...cancelled, ...marks];
}
const marksWidth = (marks: SignatureMark[]) => marks.reduce((sum, { name }) => sum + STEP_WIDTH[name]!, marks.length ? glyph(marks.at(-1)!.name).right - STEP_WIDTH[marks.at(-1)!.name]! : 0);

const NOTHING: Start = { width: 0, draw: () => [] };

const DIGIT = 1.85;
const TIME_GAP = 0.5;

function timeStart(time: string): Start {
  const rows = time.split("/").map((row) => {
    const names = [...row].map((digit) => `time${digit}` as GlyphName);
    const digits = names.map((name) => ({ name, scale: DIGIT / (glyph(name).bottom - glyph(name).top) }));
    return { digits, width: digits.reduce((sum, { name, scale }) => sum + (glyph(name).right - glyph(name).left) * scale + 0.1, 0) };
  });
  const width = Math.max(...rows.map((row) => row.width));
  const draw = (x: number) =>
    rows.flatMap(({ digits, width: rowWidth }, row) => {
      let digitX = x + (width - rowWidth) / 2;
      return digits.map(({ name, scale }) => {
        const { left, right, bottom } = glyph(name);
        const shape = glyphShape("time", name, digitX - left * scale, row * 2 + 1 + DIGIT / 2 - bottom * scale, { scale });
        digitX += (right - left) * scale + 0.1;
        return shape;
      });
    });
  return { width: width + 0.7, draw };
}

function keyStart(key: string, from?: string): Start {
  const marks = signatureMarks(key, from);
  const draw = (x: number) => {
    let at = x;
    return marks.map(({ name, y }) => {
      const shape = glyphShape("signature", name, at, y);
      at += STEP_WIDTH[name]!;
      return shape;
    });
  };
  return marks.length ? { width: marksWidth(marks) + 0.3, draw } : NOTHING;
}

const gap = (width: number): Start => ({ width, draw: () => [] });
const CLEF: Start = { width: 3.5, draw: (left) => [glyphShape("clef", "gClef", left + 0.4, 3)] };

function sideBySide(starts: Start[]): Start {
  return {
    width: starts.reduce((sum, { width }) => sum + width, 0),
    draw(left) {
      let x = left;
      return starts.flatMap(({ width, draw }) => {
        const shapes = draw(x);
        x += width;
        return shapes;
      });
    },
  };
}

function signsStart({ key, from, time }: Signs, before: number): Start[] {
  const keys = key ? keyStart(key, from) : NOTHING;
  const marked = keys !== NOTHING;
  return [...(marked ? [gap(before), keys] : []), ...(time ? [...(marked ? [gap(TIME_GAP)] : []), timeStart(time)] : [])];
}

const CLEAR = 0.55;
export const aboveStaff: Paper["chordLine"] = (chords, skyline) =>
  Math.min(-1.5, ...chords.map(({ left, right, bottom }) => skyline.above(left - 0.2, right + 0.2) - CLEAR - bottom));

export const STAVES: Paper = {
  margin: 0,
  start: (signs) => sideBySide([CLEF, ...signsStart(signs, 0)]),
  change: (signs) => sideBySide(signsStart(signs, 0.4)),
  lines: (left, right) => Array.from({ length: 5 }, (_, line) => bar("staff", left, line - LINE / 2, right, line + LINE / 2)),
  gap: (ticks) => QUARTER * Math.sqrt(ticks / TICKS),
  afterChords: 0.45,
  wholeLines: 0.7,
  barWidth: (level, { comfortable, extra }) => Math.max(comfortable, level + extra),
  chordLine: aboveStaff,
  repeatSign: (from) => from,
};

const SIDE = 2.4;
const INSIDE = 3;

export const BOXES: Paper = {
  margin: SIDE,
  start({ time }) {
    const sign = time ? timeStart(time) : NOTHING;
    return { width: SIDE, draw: (left) => [...sign.draw(left + SIDE - sign.width), bar("barline", left + SIDE, 0, left + SIDE + THIN, STAFF)] };
  },
  change: ({ time }) => (time ? sideBySide([gap(TIME_GAP), timeStart(time)]) : NOTHING),
  lines: () => [],
  gap: (ticks) => (QUARTER / 2) * (ticks / TICKS),
  afterChords: 1,
  wholeLines: 1,
  barWidth: (level, { comfortable }) => Math.max(comfortable, level),
  chordLine: () => INSIDE,
  repeatSign: (from, to, width) => (from - LEAD + to - width) / 2,
};
