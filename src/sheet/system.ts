import type { Bar } from "../music/chart.ts";
import { signature } from "../music/key.ts";
import type { Lyrics, Syllable } from "../music/lyrics.ts";
import { ALTERNATE, chordShapes } from "./chordtext.ts";
import { glyph, measureText, stemAnchor, type GlyphName } from "./metrics.ts";
import type { Item, Measure } from "./notation.ts";
import { arc, bar as block, frame, glyphShape, polygon, shift, textShape, type Box, type Role, type Shape } from "./shapes.ts";
import { Skyline } from "./skyline.ts";
import { accidentalWidth, centreOf, GRACE, graceWidth, LYRIC, lyricWidth, NUMERAL, numeralWidth, parenWidth, symbolOf, tailOf, type Alternate, type Spacing } from "./spacing.ts";

export type Annotations = {
  notes?: Map<string, string>;
  chords?: Map<string, { label: string; tone: string; area?: string }>;
  alternates?: Map<number, Alternate[]>;
  lyrics?: Lyrics;
  links?: { from: string; to: string; kind: "pair" | "resolve" }[];
};
export type View = { bar: Bar; measure: Measure; spacing: Spacing; volta?: { opens: boolean; closes: boolean } };
export type System = { shapes: Shape[]; skyline: Skyline; bars: { index: number; box: Box }[] };

const STAFF = 4;
const LINE = 0.13;
const THIN = 0.18;
const THICK = 0.55;
const STEM = 0.13;
const BEAM = 0.5;
const CLEAR = 0.55;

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

const DIGIT = 1.85;
const TIME_GAP = 0.5;
type TimeRow = { digits: { name: GlyphName; scale: number }[]; width: number };
const timeRows = (time: string): TimeRow[] =>
  time.split("/").map((row) => {
    const names = [...row].map((digit) => `time${digit}` as GlyphName);
    const digits = names.map((name) => ({ name, scale: DIGIT / (glyph(name).bottom - glyph(name).top) }));
    return { digits, width: digits.reduce((sum, { name, scale }) => sum + (glyph(name).right - glyph(name).left) * scale + 0.1, 0) };
  });
const timeWidth = (time: string) => Math.max(...timeRows(time).map(({ width }) => width));

export type Lead = { key?: string; from?: string; time?: string; clef?: boolean };
export function leadWidth({ key, from, time, clef }: Lead): number {
  const marks = key ? signatureMarks(key, from) : [];
  return (clef ? 3.5 : 0) + (marks.length ? marksWidth(marks) + (clef ? 0.3 : 0.7) : 0) + (time ? timeWidth(time) + 0.7 + (marks.length ? TIME_GAP : 0) : 0);
}

function drawLead(lead: Lead, left: number): Shape[] {
  const shapes: Shape[] = [];
  let x = left;
  if (lead.clef) {
    shapes.push(glyphShape("clef", "gClef", x + 0.4, 3));
    x += 3.5;
  }
  const marks = lead.key ? signatureMarks(lead.key, lead.from) : [];
  if (marks.length && !lead.clef) x += 0.4;
  let at = x;
  for (const { name, y } of marks) {
    shapes.push(glyphShape("signature", name, at, y));
    at += STEP_WIDTH[name]!;
  }
  if (marks.length) x += marksWidth(marks) + 0.3;
  if (lead.time) {
    if (marks.length) x += TIME_GAP;
    const width = timeWidth(lead.time);
    timeRows(lead.time).forEach(({ digits, width: rowWidth }, row) => {
      let digitX = x + (width - rowWidth) / 2;
      for (const { name, scale } of digits) {
        const { left: inkLeft, right, bottom } = glyph(name);
        shapes.push(glyphShape("time", name, digitX - inkLeft * scale, row * 2 + 1 + DIGIT / 2 - bottom * scale, { scale }));
        digitX += (right - inkLeft) * scale + 0.1;
      }
    });
  }
  return shapes;
}

export const barLead = ({ bar }: View, first: boolean, from: string): Lead => (first ? {} : { ...(bar.key && { key: bar.key, from }), ...(bar.time && { time: bar.time }) });
const opens = ({ bar }: View) => bar.repeat === "start" || bar.repeat === "both";
const closes = ({ bar }: View) => bar.repeat === "end" || bar.repeat === "both";
const REPEAT_WIDTH = 1.5;

const TAILS: Record<string, number> = { double: 0.5, final: 0.7 };
const tailWidth = (view: View) => (closes(view) ? REPEAT_WIDTH : (TAILS[view.bar.barline ?? ""] ?? 0));

export const barExtra = (view: View, first: boolean, from: string) => leadWidth(barLead(view, first, from)) + (opens(view) ? REPEAT_WIDTH : 0) + tailWidth(view);

const repeatDots = (x: number) => [1.5, 2.5].map((y) => glyphShape("barline", "dot", x, y));

function openBarline(x: number): Shape[] {
  return [block("barline", x, 0, x + THICK, STAFF), block("barline", x + THICK + 0.3, 0, x + THICK + 0.3 + THIN, STAFF), ...repeatDots(x + THICK + 0.75)];
}

function closeBarline(view: View, next: View | undefined, x: number): Shape[] {
  if (closes(view)) return [...repeatDots(x - 1.6), block("barline", x - THICK - 0.3 - THIN, 0, x - THICK - 0.3, STAFF), block("barline", x - THICK, 0, x, STAFF)];
  if (view.bar.barline === "final") return [block("barline", x - THICK - 0.3 - THIN, 0, x - THICK - 0.3, STAFF), block("barline", x - THICK, 0, x, STAFF)];
  if (view.bar.barline === "double") return [block("barline", x - 0.5 - THIN, 0, x - 0.5, STAFF), block("barline", x - THIN, 0, x, STAFF)];
  if (next && opens(next)) return [];
  return [block("barline", x - THIN, 0, x, STAFF)];
}

type Head = { item: Item; x: number; tip?: number; stemX?: number };

const beamCount = ({ length }: Item) => ({ "8": 1, "16": 2, "32": 3 })[length.base] ?? 0;
const headRight = (item: Item) => glyph(symbolOf(item)).right;
const dotLine = (y: number) => (Number.isInteger(y) ? y - 0.5 : y);

function stemOf(head: Head): { x: number; from: number } {
  const { item, x } = head;
  const [dx, dy] = stemAnchor(item.length.base === "h" ? "noteheadHalf" : "noteheadBlack", item.up);
  return { x: x + dx - (item.up ? STEM : 0), from: item.y + dy };
}

function drawBeam(group: Head[], shapes: Shape[]) {
  const { up } = group[0].item;
  const sign = up ? -1 : 1;
  const xs = group.map((head) => stemOf(head).x + STEM / 2);
  const ys = group.map(({ item }) => item.y);
  const [first, last] = [ys[0], ys.at(-1)!];
  const inner = ys.slice(1, -1).some((y) => (up ? y < Math.min(first, last) : y > Math.max(first, last)));
  const width = xs.at(-1)! - xs[0];
  const rise = inner ? 0 : Math.max(-1, Math.min(1, (last - first) / 2));
  const slope = rise / width;
  const deepest = Math.max(...group.map(({ item }) => beamCount(item)));
  const reach = 3 + (deepest - 1) * 0.6;
  const line = (at: number) => slope * (at - xs[0]);
  const starts = xs.map((x, i) => ys[i] + sign * reach - line(x));
  const limits = xs.map((x) => 2 - line(x));
  const stack = BEAM + (deepest - 1) * (BEAM + 0.28) + 0.2;
  const clears = group.slice(1).flatMap(({ item }, i) => {
    if (!item.accidental) return [];
    const { top, bottom } = glyph(item.accidental);
    return [item.y + (up ? top - stack : bottom + stack) - line(xs[i + 1])];
  });
  const start = up ? Math.min(...starts, ...limits, ...clears) : Math.max(...starts, ...limits, ...clears);
  const beamAt = (x: number) => start + line(x);
  const layer = (from: number, to: number, level: number) => {
    const inset = -sign * level * (BEAM + 0.28);
    const [a, b] = [beamAt(from) + inset, beamAt(to) + inset];
    shapes.push(polygon("beam", [[from, a], [to, b], [to, b - sign * BEAM], [from, a - sign * BEAM]]));
  };
  for (let level = 0; level < deepest; level++) {
    let run: number[] = [];
    const flush = () => {
      if (run.length > 1) layer(xs[run[0]] - STEM / 2, xs[run.at(-1)!] + STEM / 2, level);
      if (run.length === 1) {
        const at = run[0];
        const backwards = at > 0;
        layer(backwards ? xs[at] - 1.1 : xs[at] - STEM / 2, backwards ? xs[at] + STEM / 2 : xs[at] + 1.1, level);
      }
      run = [];
    };
    group.forEach(({ item }, at) => (beamCount(item) > level ? run.push(at) : flush()));
    flush();
  }
  group.forEach((head, at) => {
    head.tip = beamAt(xs[at]);
    head.stemX = xs[at];
  });
}

const FLAGS: Record<string, [GlyphName, GlyphName]> = { "8": ["flag8thUp", "flag8thDown"], "16": ["flag16thUp", "flag16thDown"], "32": ["flag32ndUp", "flag32ndDown"] };

function drawNote(head: Head, shapes: Shape[], tone?: string) {
  const { item, x } = head;
  const { y, up, length } = item;
  const symbol = symbolOf(item);
  const right = x + headRight(item);
  let left = x;
  if (item.accidental) {
    left -= accidentalWidth(item.accidental);
    shapes.push(glyphShape("accidental", item.accidental, left, y, { tone }));
  }
  if (item.optional) {
    left -= parenWidth;
    shapes.push(glyphShape("accidental", "parenLeft", left + 0.1, y), glyphShape("accidental", "parenRight", right + 0.15 + tailOf(item), y));
  }
  let graceX = left - graceWidth(item);
  for (const grace of item.graces) {
    if (grace.accidental) {
      shapes.push(glyphShape("accidental", grace.accidental, graceX, grace.y, { scale: GRACE }));
      graceX += accidentalWidth(grace.accidental) * GRACE;
    }
    const headWidth = glyph("noteheadBlack").right * GRACE;
    const top = grace.y - 2.3;
    shapes.push(glyphShape("head", "noteheadBlack", graceX, grace.y, { scale: GRACE }));
    shapes.push(block("stem", graceX + headWidth - STEM, top, graceX + headWidth, grace.y - 0.15));
    shapes.push(glyphShape("flag", "flag8thUp", graceX + headWidth - STEM, top, { scale: GRACE * 0.8 }));
    shapes.push(polygon("stem", [[graceX + 0.1, grace.y - 0.75], [graceX + 0.2, grace.y - 0.65], [graceX + headWidth + 0.7, grace.y - 1.85], [graceX + headWidth + 0.6, grace.y - 1.95]]));
    graceX += headWidth + 0.35 * GRACE;
  }
  for (let ledger = 5; ledger <= y; ledger++) shapes.push(block("ledger", x - 0.4, ledger - LINE / 2, right + 0.4, ledger + LINE / 2));
  for (let ledger = -1; ledger >= y; ledger--) shapes.push(block("ledger", x - 0.4, ledger - LINE / 2, right + 0.4, ledger + LINE / 2));
  shapes.push(glyphShape("head", symbol, x, y, { tone }));
  if (length.base !== "w") {
    const { x: stemX, from } = stemOf(head);
    const extra = length.base === "32" ? 0.6 : 0;
    const tip = head.tip ?? (up ? Math.min(y - 3.4 - extra, 2) : Math.max(y + 3.4 + extra, 2));
    shapes.push(block("stem", stemX, Math.min(tip, from), stemX + STEM, Math.max(tip, from)));
    if (!item.beam && FLAGS[length.base]) shapes.push(glyphShape("flag", FLAGS[length.base][up ? 0 : 1], stemX, tip));
    head.tip = tip;
    head.stemX = stemX;
  }
  for (let dot = 0; dot < length.dots; dot++) shapes.push(glyphShape("dot", "dot", right + 0.3 + dot * 0.55, dotLine(y)));
}

const REST_LINES: Partial<Record<GlyphName, number>> = { restWhole: 1 };

function drawRest(item: Item, x: number, shapes: Shape[]) {
  const symbol = symbolOf(item);
  const y = REST_LINES[symbol] ?? 2;
  shapes.push(glyphShape("rest", symbol, x, y));
  for (let dot = 0; dot < item.length.dots; dot++) shapes.push(glyphShape("dot", "dot", x + glyph(symbol).right + 0.3 + dot * 0.55, 1.5));
}

const TUPLET_SCALE = 0.72;
const HOOK = 0.7;

function drawTriplet(group: Head[], shapes: Shape[]) {
  const { beam, up: beamUp } = group[0].item;
  const beamed = beam !== undefined && group.every(({ item }) => item.beam === beam);
  const up = !beamed || beamUp;
  const sign = up ? -1 : 1;
  const { right: numberWidth, bottom, top } = glyph("tuplet3");
  const [width, height] = [numberWidth * TUPLET_SCALE, (bottom - top) * TUPLET_SCALE];
  const left = group[0].x;
  const right = group.at(-1)!.x + headRight(group.at(-1)!.item);
  const middle = beamed ? (group[0].stemX! + group.at(-1)!.stemX!) / 2 : (left + right) / 2;
  const [from, to] = beamed ? [middle - width / 2, middle + width / 2] : [left, right];
  const under = shapes.filter(({ role, box }) => role !== "barline" && box.left < to && box.right > from).map(({ box }) => (up ? box.top : box.bottom));
  const edge = up ? Math.min(...under, beamed ? Infinity : 0) : Math.max(...under);
  const line = edge + sign * (0.3 + (beamed ? height / 2 : Math.max(HOOK, height / 2)));
  shapes.push(glyphShape("tuplet", "tuplet3", middle - width / 2, line + height / 2, { scale: TUPLET_SCALE }));
  if (beamed) return;
  const stroke = (start: number, end: number) => shapes.push(block("tuplet", start, line - 0.08, end, line + 0.08));
  stroke(left, middle - width / 2 - 0.3);
  stroke(middle + width / 2 + 0.3, right);
  for (const x of [left, right - 0.16]) shapes.push(block("tuplet", x, line, x + 0.16, line + HOOK));
}

function drawMarks({ item, x }: Head, skyline: Skyline, shapes: Shape[]) {
  const centre = x + headRight(item) / 2;
  for (const mark of item.marks) {
    const { right, top } = glyph(mark);
    const [left, end] = [centre - right / 2, centre + right / 2];
    const above = mark === "fermata" || mark === "marcato" || !item.up;
    const inside = mark === "staccato" || mark === "tenuto";
    const free = above ? skyline.above(left, end) - 0.3 : skyline.below(left, end) + 0.3 - top;
    const near = above ? item.y - 0.85 : item.y + 0.85 - top;
    const y = inside ? (above ? Math.min(near, item.y < 0.5 ? free : Math.ceil(near * 2) / 2 - 0.1) : Math.max(near, item.y > 3.5 ? free : near)) : above ? Math.min(free, -0.5) : Math.max(free, 4.5 - top);
    const shape = glyphShape("mark", mark, left, y);
    shapes.push(shape);
    skyline.add(shape.box);
  }
}

export type SystemInput = { views: View[]; widths: number[]; lead: Lead; left: number; width: number; startKey: string; annotations: Annotations };

export function drawSystem({ views, widths, lead, left, width, startKey, annotations }: SystemInput): System {
  const shapes: Shape[] = [];
  const skyline = new Skyline(width + 2, 0, STAFF);
  const bars: System["bars"] = [];
  const heads: (Head & { bar: number })[] = [];
  const anchors: Anchor[] = [];
  const keep = (added: Shape[]) => {
    shapes.push(...added);
    added.forEach(({ box }) => skyline.add(box));
  };

  let x = left + leadWidth(lead);
  let key = startKey;
  keep(drawLead(lead, left));

  const chordRow: Row = [];
  views.forEach((view, slot) => {
    const { measure, spacing, bar } = view;
    const first = slot === 0;
    const start = first ? left : x;
    const end = x + widths[slot];
    const barShapes: Shape[] = [];
    const change = barLead(view, first, key);
    key = bar.key ?? key;
    let body = x;
    if (opens(view)) {
      barShapes.push(...openBarline(body));
      body += REPEAT_WIDTH;
    }
    barShapes.push(...drawLead(change, body));
    body += leadWidth(change);
    const tail = tailWidth(view);
    const columns = spacing.place(end - tail - body);
    const at = new Map([...columns].map(([tick, offset]) => [tick, body + offset]));
    barShapes.push(...closeBarline(view, views[slot + 1], end));

    const placed = measure.items.map((item) => ({ item, x: at.get(item.tick)!, bar: measure.index }));
    const lone = placed.length === 1 && placed[0].item.kind === "rest" ? placed[0] : undefined;
    if (lone) lone.x = (body + end - tail - headRight(lone.item)) / 2;
    const beams = new Set(measure.items.flatMap(({ beam }) => (beam ? [beam] : [])));
    for (const beam of beams) drawBeam(beam.map((item) => placed.find((head) => head.item === item)!), barShapes);
    for (const head of placed) {
      if (head.item.kind === "note") drawNote(head, barShapes, annotations.notes?.get(`${measure.index}:${head.item.event}`));
      else if (head.item.kind === "rest") drawRest(head.item, head.x, barShapes);
      else barShapes.push(glyphShape("rest", "slash", head.x, 2));
    }
    for (const triplet of measure.triplets) drawTriplet(triplet.map((item) => placed.find((head) => head.item === item)!), barShapes);
    keep(barShapes);
    heads.push(...placed);
    chordRow.push({ view, at, right: end });
    bars.push({ index: measure.index, box: { left: start, top: 0, right: end, bottom: STAFF } });
    x = end;
  });

  const ties: Shape[] = [];
  heads.forEach((head, at) => {
    const { item } = head;
    if (item.kind !== "note") return;
    const sign = item.up ? 1 : -1;
    const y = item.y + sign * 0.8;
    const from = head.x + headRight(item) * (item.length.base === "w" ? 0.75 : 0.65) + item.length.dots * 0.3;
    const draw = (x1: number, x2: number) => ties.push(arc("tie", [x1, y], [x2, y], sign * Math.min(1.2, 0.45 + (x2 - x1) * 0.05), 0.22));
    if (item.tie === "next") {
      const next = heads[at + 1];
      draw(from, next ? next.x + headRight(next.item) * 0.35 : x - 0.3);
    }
    if (item.tie === "out") draw(from, Math.min(from + 3, bars.find(({ index }) => index === head.bar)!.box.right - 0.3));
    const previous = heads[at - 1];
    if (item.tiedIn && previous?.item.tie !== "next") draw(Math.max(head.x - 2.6, left + leadWidth(lead) - 0.4), head.x + headRight(item) * 0.35);
  });
  keep(ties);
  for (const head of heads) if (head.item.marks.length) drawMarks(head, skyline, shapes);

  const staffLines = Array.from({ length: 5 }, (_, line) => block("staff", left, line - LINE / 2, x, line + LINE / 2));

  drawChords(chordRow, skyline, keep, annotations, anchors);
  views.forEach(({ bar }, slot) => bar.section && drawSection(bar.section, bars[slot].box.left, skyline, keep));
  drawVoltas(chordRow, bars, skyline, keep);
  if (annotations.lyrics) drawLyrics(heads, annotations.lyrics, skyline, keep, x);
  drawRoadmap(views, bars, skyline, keep);
  drawNumerals(anchors, annotations, skyline, keep, x);
  return { shapes: [...staffLines, ...shapes], skyline, bars };
}

type Anchor = { key: string; x: number };
type Row = { view: View; at: Map<number, number>; right: number }[];
type Group = { key?: string; shapes: Shape[] };

function drawChords(row: Row, skyline: Skyline, keep: (shapes: Shape[]) => void, annotations: Annotations, anchors: Anchor[]) {
  const normal = row.flatMap(({ view: { measure }, at }, slot): Group[] => {
    if (measure.repeatsChord && slot > 0) return [{ shapes: [glyphShape("chord", "repeatBar", at.get(0)!, 0, { scale: 0.8 })] }];
    return measure.chords.map(({ chord, tick, symbol, parens }) => {
      const key = `${measure.index}:${chord}`;
      return { key, shapes: chordShapes(symbol, at.get(tick)!, { parens, tone: annotations.chords?.get(key)?.tone }) };
    });
  });
  const alternate = row.flatMap(({ view: { measure }, at }): Group[] =>
    (annotations.alternates?.get(measure.index) ?? []).map(({ tick, symbol }) => ({ shapes: chordShapes(symbol, at.get(tick)!, { scale: ALTERNATE, tone: "alternate" }) })),
  );
  const extents = drawRow(normal, skyline, keep);
  normal.forEach(({ key }, at) => key && anchors.push({ key, x: extents[at].left }));
  drawRow(alternate, skyline, keep);
}

function drawRow(groups: Group[], skyline: Skyline, keep: (shapes: Shape[]) => void) {
  const extents = groups.map(({ shapes }) => ({
    left: Math.min(...shapes.map(({ box }) => box.left)),
    right: Math.max(...shapes.map(({ box }) => box.right)),
    bottom: Math.max(...shapes.map(({ box }) => box.bottom)),
  }));
  const baseline = Math.min(-1.5, ...extents.map(({ left, right, bottom }) => skyline.above(left - 0.2, right + 0.2) - CLEAR - bottom));
  groups.forEach(({ shapes }) => keep(shapes.map((shape) => shift(shape, 0, baseline))));
  return extents;
}

const HYPHEN = 0.55;
const WORDS_APART = 1.7;

function drawLyrics(heads: (Head & { bar: number })[], lyrics: Lyrics, skyline: Skyline, keep: (shapes: Shape[]) => void, end: number) {
  const notes = heads.filter(({ item }) => item.kind === "note");
  const at = ({ bar, item }: { bar: number; item: Item }) => lyrics.get(`${bar}:${item.event}`) ?? [];
  const verses = Math.max(0, ...notes.map((head) => at(head).length));
  for (let verse = 0; verse < verses; verse++) {
    const words = notes.flatMap((head, place) => {
      const syllable = at(head)[verse];
      if (!syllable) return [];
      const width = lyricWidth(syllable.text);
      const left = Math.max(0, head.x + centreOf(head.item) - width / 2);
      return [{ syllable, place, left, right: left + width }];
    });
    if (!words.length) continue;
    const { top, bottom } = measureText("lg", LYRIC);
    const baseline = Math.max(STAFF + 1, ...words.map(({ left, right }) => skyline.below(left, right))) + 0.5 - top;
    keep(words.map(({ syllable, left }) => textShape("lyric", syllable.text, left, baseline, LYRIC)));
    skyline.add({ left: 0, right: end, top: baseline + top, bottom: baseline + bottom });
    keep(words.flatMap(({ syllable, place, right }, index) => joinTo(syllable, right, words[index + 1]?.left ?? end, holdEnd(notes, place, words[index + 1]?.place), baseline)));
  }
}

const holdEnd = (notes: Head[], from: number, until = notes.length) => (until - from > 1 ? notes[until - 1].x + headRight(notes[until - 1].item) : undefined);

function joinTo({ joins }: Syllable, right: number, next: number, held: number | undefined, baseline: number): Shape[] {
  if (joins === "hyphen") {
    const room = next - right;
    const middle = right + room / 2;
    return room > HYPHEN + 0.2 ? [block("link", middle - HYPHEN / 2, baseline - 0.55, middle + HYPHEN / 2, baseline - 0.42)] : [];
  }
  const stop = Math.min(held ?? 0, next - 0.5);
  return stop - right > WORDS_APART ? [block("link", right + 0.25, baseline, stop, baseline + 0.1)] : [];
}

function drawSection(section: string, left: number, skyline: Skyline, keep: (shapes: Shape[]) => void) {
  const size = 2.3;
  const { right, top, bottom } = measureText(section, size);
  const pad = 0.4;
  const width = right + pad * 2;
  const floor = Math.min(-2.2, skyline.above(left, left + width + 0.8) - 0.5);
  const baseline = floor - bottom - pad;
  keep([textShape("section", section, left + pad, baseline, size), frame("section", { left, top: baseline + top - pad, right: left + width, bottom: floor }, 0.18)]);
}

function drawVoltas(row: { view: View; right: number }[], bars: System["bars"], skyline: Skyline, keep: (shapes: Shape[]) => void) {
  const runs: { number: number; left: number; right: number; opens: boolean; closes: boolean }[] = [];
  row.forEach(({ view }, slot) => {
    const { ending } = view.bar;
    if (!ending) return;
    const { left, right } = bars[slot].box;
    const open = runs.at(-1);
    if (open && open.number === ending && !view.volta!.opens) Object.assign(open, { right, closes: view.volta!.closes });
    else runs.push({ number: ending, left: left + (slot === 0 ? 0.2 : 0), right, opens: view.volta!.opens, closes: view.volta!.closes });
  });
  if (!runs.length) return;
  const size = 1.7;
  const drop = 1.9;
  const line = Math.min(...runs.map(({ left, right }) => skyline.above(left, right) - 0.35 - drop));
  for (const { number, left, right, opens: starts, closes: ends } of runs) {
    const edge = right - 0.4;
    const shapes = [block("volta", left, line, edge, line + 0.16)];
    if (starts) shapes.push(block("volta", left, line, left + 0.16, line + drop), textShape("volta", `${number}.`, left + 0.55, line + 1.65, size));
    if (ends) shapes.push(block("volta", edge - 0.16, line, edge, line + drop));
    keep(shapes);
  }
}

const ASIDE = 2;

function drawRoadmap(views: View[], bars: System["bars"], skyline: Skyline, keep: (shapes: Shape[]) => void) {
  const size = 2;
  const above = (shapes: Shape[]) => {
    const left = Math.min(...shapes.map(({ box }) => box.left));
    const right = Math.max(...shapes.map(({ box }) => box.right));
    const bottom = Math.max(...shapes.map(({ box }) => box.bottom));
    lift(shapes, skyline.above(left - ASIDE, right + ASIDE) - 0.4 - bottom);
  };
  const below = (shapes: Shape[]) => {
    const left = Math.min(...shapes.map(({ box }) => box.left));
    const right = Math.max(...shapes.map(({ box }) => box.right));
    const top = Math.min(...shapes.map(({ box }) => box.top));
    lift(shapes, skyline.below(left, right) + 0.6 - top);
  };
  const lift = (shapes: Shape[], dy: number) => keep(shapes.map((shape) => ({ ...shape, y: shape.y + dy, box: { ...shape.box, top: shape.box.top + dy, bottom: shape.box.bottom + dy } })));
  const ending = (role: Role, text: string, right: number) => textShape(role, text, Math.max(0, right - measureText(text, size).right), 0, size);

  views.forEach(({ bar }, slot) => {
    const { left, right } = bars[slot].box;
    if (bar.segno) above([glyphShape("roadmap", "segno", left + 0.2, 0, { scale: 0.8 })]);
    if (bar.coda) above([glyphShape("roadmap", "coda", left + 0.2, 0, { scale: 0.55 })]);
    if (bar.toCoda) {
      const signWidth = glyph("coda").right * 0.45;
      above([ending("roadmap", "To Coda ", right - signWidth), glyphShape("roadmap", "coda", right - signWidth, 0, { scale: 0.45 })]);
    }
    if (bar.fine) below([ending("roadmap", "Fine", right)]);
    if (bar.jump) below([ending("roadmap", `${bar.afterSolos ? "After solos, " : ""}${bar.jump}`, right)]);
    if (bar.text) below([textShape("text", bar.text, left + (slot === 0 ? 0 : 0.6), 0, 1.8)]);
  });
}

const AREA = 1.6;

function drawNumerals(anchors: Anchor[], { chords, links = [] }: Annotations, skyline: Skyline, keep: (shapes: Shape[]) => void, end: number) {
  if (!chords) return;
  const labels = anchors.flatMap(({ key, x }) => {
    const found = chords.get(key);
    return found ? [{ key, x, ...found, width: numeralWidth(found.label) }] : [];
  });
  if (!labels.length) return;
  const areas = labels.flatMap(({ x, area }) => {
    if (!area) return [];
    const width = measureText(area, AREA).right;
    return [{ x: Math.min(x, end - width), area, width }];
  });
  const lowest = (across: { x: number; width: number }[]) => Math.max(4.6, ...across.map(({ x, width }) => skyline.below(x, x + width))) + 0.6;
  const areaLine = lowest(areas) + AREA * 0.75;
  keep(areas.map(({ x, area }) => textShape("numeral", area, x, areaLine, AREA, "area")));
  const baseline = lowest(labels) + NUMERAL * 0.75;
  keep(labels.map(({ x, label, tone }) => textShape("numeral", label, x, baseline, NUMERAL, tone)));
  const line = baseline + 0.75;
  const place = (key: string) => labels.find((label) => label.key === key);
  for (const { from, to, kind } of links) {
    const [a, b] = [place(from), place(to)];
    if (!a) continue;
    if (kind === "pair" && b) {
      keep([block("link", a.x, line, b.x + b.width, line + 0.14), block("link", a.x, line - 0.5, a.x + 0.14, line), block("link", b.x + b.width - 0.14, line - 0.5, b.x + b.width, line)]);
    }
    if (kind === "resolve") {
      const start = a.x + a.width * 0.6;
      const stop = b ? b.x + 0.5 : end;
      const y = line + 0.25;
      keep([arc("link", [start, y], [stop, y], 1, 0.16)]);
      if (b) keep([polygon("link", [[stop + 0.1, y - 0.3], [stop - 0.75, y + 0.05], [stop + 0.05, y + 0.65]])]);
    }
  }
}
