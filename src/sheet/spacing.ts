import { spot } from "../music/changes.ts";
import type { Lyrics, Syllable } from "../music/lyrics.ts";
import { ALTERNATE, chordWidth } from "./chordtext.ts";
import { glyph, measureText, type GlyphName } from "./metrics.ts";
import type { Item, Measure } from "./notation.ts";
import { LEAD, type Paper } from "./paper.ts";

const NOTE_GAP = 0.45;
const CHORD_GAP = 0.9;
const TIGHTEST = 0.55;
export const NUMERAL = 2;
export const LYRIC = 1.9;
const LYRIC_GAP = 0.85;
export const GRACE = 0.62;
export const GRACE_GAP = 0.35;
export const graceSignGap = (at: number) => (at ? 1 : 0);
export const BEAT = 0.6;

const HEADS: Record<string, GlyphName> = { w: "noteheadWhole", h: "noteheadHalf" };
const RESTS: Record<string, GlyphName> = { w: "restWhole", h: "restHalf", q: "restQuarter", "8": "rest8th", "16": "rest16th", "32": "rest32nd" };
export const symbolOf = ({ kind, length }: Item): GlyphName => (kind === "slash" ? "slash" : kind === "rest" ? RESTS[length.base] : (HEADS[length.base] ?? "noteheadBlack"));
export const accidentalWidth = (name?: GlyphName) => (name ? glyph(name).right + 0.25 : 0);
export const graceWidth = (item: Item) =>
  item.graces.reduce((sum, { accidental }, at) => sum + (glyph("noteheadBlack").right + GRACE_GAP + (accidental ? graceSignGap(at) + accidentalWidth(accidental) : 0)) * GRACE, item.graces.length ? 0.6 : 0);
export const parenWidth = 0.75;

export const leftOf = (item: Item) => accidentalWidth(item.accidental) + graceWidth(item) + (item.optional ? parenWidth : 0);
export function tailOf(item: Item): number {
  const flagged = item.kind === "note" && !item.beam && item.up && ["8", "16", "32"].includes(item.length.base);
  const dots = item.length.dots ? 0.3 + item.length.dots * 0.55 : 0;
  return Math.max(dots, flagged ? 1 : 0);
}
export const rightOf = (item: Item) => glyph(symbolOf(item)).right + tailOf(item) + (item.optional ? parenWidth : 0);

export const numeralWidth = (label = "") => measureText(label, NUMERAL).right;

export const centreOf = (item: Item) => glyph(symbolOf(item)).right / 2;
export const lyricWidth = (text: string) => measureText(text, LYRIC).advance;

export function sungIn(items: Item[], versesAt: (event: number) => (Syllable | undefined)[] | undefined) {
  const sung = items.flatMap((item) => (versesAt(item.event) ?? []).flatMap((syllable, verse) => (syllable ? [{ item, verse, syllable, width: lyricWidth(syllable.text) }] : [])));
  return Array.from({ length: Math.max(0, ...sung.map(({ verse }) => verse + 1)) }, (_, verse) => sung.filter((each) => each.verse === verse));
}

export type Alternate = { tick: number; symbol: string };
export type Around = { chords?: Map<string, { label: string }>; alternates?: Map<number, Alternate[]>; lyrics?: Lyrics };
export type Spacing = { minimum: number; comfortable: number; place: (width: number) => Map<number, number> };

export function spaceOut({ index, items, chords, beats, meter }: Measure, paper: Paper, around: Around = {}): Spacing {
  const alternates = around.alternates?.get(index) ?? [];
  const ticks = [...new Set([...items.map(({ tick }) => tick), ...chords.map(({ tick }) => tick), ...beats, ...alternates.map(({ tick }) => tick), 0])].sort((a, b) => a - b);
  const stops = [...ticks, meter.ticks];
  const columnOf = new Map(stops.map((tick, column) => [tick, column]));
  const verses = sungIn(items, (event) => around.lyrics?.get(`${index}:${event}`));
  const overhang = Math.max(0, ...verses.map(([first]) => (first?.item === items[0] ? first.width / 2 - centreOf(first.item) : 0)));
  const lead = Math.max(LEAD + (items[0]?.tick === 0 ? leftOf(items[0]) : 0), overhang + LYRIC_GAP / 2);

  const needs: { from: number; to: number; distance: number }[] = [];
  items.forEach((item, at) => {
    const next = items[at + 1];
    needs.push({ from: columnOf.get(item.tick)!, to: next ? columnOf.get(next.tick)! : stops.length - 1, distance: rightOf(item) + NOTE_GAP + (next ? leftOf(next) : 0) });
  });
  const reserve = (row: { tick: number; width: number }[]) =>
    row.forEach(({ tick, width }, at) => {
      const next = row[at + 1];
      needs.push({ from: columnOf.get(tick)!, to: next ? columnOf.get(next.tick)! : stops.length - 1, distance: width + (next ? CHORD_GAP : paper.afterChords) });
    });
  reserve([
    ...chords.map(({ chord, tick, symbol, parens }) => ({ tick, width: Math.max(chordWidth(symbol, { parens }), numeralWidth(around.chords?.get(spot(index, chord))?.label)) })),
    ...beats.map((tick) => ({ tick, width: glyph("slash").right * BEAT })),
  ].sort((a, b) => a.tick - b.tick));
  reserve(alternates.map(({ tick, symbol }) => ({ tick, width: chordWidth(symbol, { scale: ALTERNATE }) })));
  for (const verse of verses) {
    verse.forEach(({ item, width }, at) => {
      const next = verse[at + 1];
      const right = centreOf(item) + width / 2;
      needs.push({ from: columnOf.get(item.tick)!, to: next ? columnOf.get(next.item.tick)! : stops.length - 1, distance: next ? right + LYRIC_GAP + next.width / 2 - centreOf(next.item) : right + LYRIC_GAP / 2 });
    });
  }
  needs.sort((a, b) => a.to - a.from - (b.to - b.from));

  const natural = stops.slice(1).map((stop, at) => paper.gap(stop - stops[at]));
  const gapsAt = (force: number) => {
    const gaps = natural.map((gap) => gap * force);
    for (const { from, to, distance } of needs) {
      const span = gaps.slice(from, to).reduce((sum, gap) => sum + gap, 0);
      const weight = natural.slice(from, to).reduce((sum, gap) => sum + gap, 0);
      if (span < distance) for (let at = from; at < to; at++) gaps[at] += ((distance - span) * natural[at]) / weight;
    }
    return gaps;
  };
  const widthAt = (force: number) => gapsAt(force).reduce((sum, gap) => sum + gap, lead);

  const place = (width: number) => {
    let low = 0;
    let high = 40;
    for (let round = 0; round < 40; round++) {
      const force = (low + high) / 2;
      if (widthAt(force) < width) low = force;
      else high = force;
    }
    let x = lead;
    const gaps = gapsAt(low);
    return new Map(stops.map((tick, at) => {
      const here = x;
      x += gaps[at] ?? 0;
      return [tick, here];
    }));
  };
  return { minimum: widthAt(TIGHTEST), comfortable: widthAt(1), place };
}
