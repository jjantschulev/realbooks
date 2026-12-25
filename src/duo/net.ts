import type { Table, Weights } from "./weights.ts";

export const LOWEST = 28;
export const PITCHES = 33;
export const REST = 0;
export const HOLD = 1;
export const FIRST = 2;
export const UNPLAYED = PITCHES;
export const SLOTS = 4;
export const NO_CHORD = 12;
const TOKENS = PITCHES + 2;
const PLACES = 7;
const TRIPLE = 3;
const SONG = 52;
const TONES = 14;
const [SILENT_TONE, UNKNOWN_TONE] = [12, 13];
const [REACH, STILL] = [12, 25];
const KNOTS = 5;
const STEP_SPAN = 1000;
const SPAN = 32;

export const MARKS = ["root", "quality", "nroot", "nquality", "dist", "place", "sec", "left", "since", "rest", "chorus", "who", "tail", "land"] as const;
export type Beat = { marks: Record<(typeof MARKS)[number], number>; next: number; melody: number[]; slots: 3 | 4 };
export type Played = { drums: number[]; bass: number[] };
export type Setting = { groove: number; sub: number; compound: number; bs: number; ds: number; pace: number; wishes: (number | undefined)[] };
type Layer = Record<"before" | "qkv" | "out" | "between" | "up" | "down", Table>;

const over = (pitch: number, root: number) => (pitch < UNPLAYED && root < NO_CHORD ? (pitch + LOWEST - root + 12) % 12 : NO_CHORD);
const bend = (last: number, prior: number) => (last < UNPLAYED && prior < UNPLAYED ? Math.min(REACH, Math.max(-REACH, last - prior)) + REACH : STILL);
const placeOf = (slot: number, slots: number) => slot + (slots === TRIPLE ? 0 : TRIPLE);

function addRow({ width, data }: Table, row: number, out: Float32Array, share = 1) {
  for (let i = 0, at = row * width; i < width; i++) out[i] += share * data[at + i];
}

function normalise(x: Float32Array, { data }: Table, out: Float32Array) {
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
  const scale = 1 / Math.sqrt(sum / x.length + 1e-6);
  for (let i = 0; i < x.length; i++) out[i] = x[i] * scale * data[i];
  return out;
}

function squash(x: Float32Array) {
  for (let i = 0; i < x.length; i++) x[i] = x[i] > 0 ? x[i] * x[i] : 0;
  return x;
}

export function createNet({ width, heads, horizon, table, kernel, combos, counts, grooves, players }: Weights) {
  const size = width / heads;
  const named = Object.fromEntries("tune tone pace knobs heard strings degree last lastover lastunder lean hits plucks spot near nearover bend drums drums0 see out out0 mid end dn bn fn fup fdown sn sup sdown".split(" ").map((name) => [name, table(name)]));
  const marks = MARKS.map((name) => [name, table(`chart.${name}`)] as const);
  const rooms = (["groove", "sub", "compound", "bs", "ds"] as const).map((name) => [name, table(`room.${name}`)] as const);
  const stack = (part: string, count: number): Layer[] => Array.from({ length: count }, (_, at) => Object.fromEntries((["before", "qkv", "out", "between", "up", "down"] as const).map((name) => [name, table(`${part}.${at}.${name}`)])) as Layer);
  const [readers, thinkers] = [stack("over", counts.over), stack("blocks", counts.blocks)];
  const speeds = Float32Array.from({ length: size / 2 }, (_, at) => 1 / STEP_SPAN ** ((2 * at) / size));
  const [first, second, attended, mixed, mind, voiced, room] = Array.from({ length: 7 }, () => kernel.floats(width));
  const [wide, tall] = [3 * width, thinkers[0].up.rows].map(kernel.floats);
  const [scores, drumming, answers] = [horizon, named.drums.rows, named.out.rows].map(kernel.floats);
  const chart = kernel.floats(horizon * width);
  const asked = kernel.floats(horizon * width);
  const filled = Array.from({ length: horizon }, (_, count) => scores.subarray(0, count + 1));
  const shelfFor = () => {
    const [keys, values] = [0, 1].map(() => kernel.floats(horizon * width));
    return { keys, values, heads: Array.from({ length: heads }, (_, head) => ({ keys: keys.subarray(head * size), values: values.subarray(head * size), out: attended.subarray(head * size, (head + 1) * size) })) };
  };
  type Shelf = ReturnType<typeof shelfFor>;
  const reading = shelfFor();
  const shelves = thinkers.map(shelfFor);
  const row = (of: Float32Array, at: number) => of.subarray(at * width, (at + 1) * width);

  function apply({ width: stride, data }: Table, x: Float32Array, out: Float32Array) {
    kernel.dots(data, stride, x, out);
    return out;
  }

  const turns = Array.from({ length: horizon }, (_, at) => ({ cos: speeds.map((speed) => Math.cos(at * speed)), sin: speeds.map((speed) => Math.sin(at * speed)) }));
  function turn(x: Float32Array, from: number, at: number) {
    const { cos, sin } = turns[at];
    for (let head = 0; head < heads; head++)
      for (let i = 0, spot = from + head * size; i < size / 2; i++, spot += 2) {
        const [a, b] = [x[spot], x[spot + 1]];
        x[spot] = a * cos[i] - b * sin[i];
        x[spot + 1] = a * sin[i] + b * cos[i];
      }
  }

  function shelve({ before, qkv }: Layer, { keys, values }: Shelf, x: Float32Array, at: number, asks: Float32Array) {
    apply(qkv, normalise(x, before, first), wide);
    turn(wide, 0, at);
    turn(wide, width, at);
    asks.set(wide.subarray(0, width));
    keys.set(wide.subarray(width, 2 * width), at * width);
    values.set(wide.subarray(2 * width), at * width);
  }

  function attend(shelf: Shelf, asks: Float32Array, count: number) {
    const sums = filled[count - 1];
    shelf.heads.forEach(({ keys, values, out }, head) => {
      kernel.dots(keys, width, asks.subarray(head * size, (head + 1) * size), sums);
      let most = -Infinity;
      for (let at = 0; at < count; at++) if (sums[at] > most) most = sums[at];
      let total = 0;
      for (let at = 0; at < count; at++) total += sums[at] = Math.exp((sums[at] - most) / Math.sqrt(size));
      for (let at = 0; at < count; at++) sums[at] /= total;
      kernel.blend(values, width, sums, count, out);
    });
  }

  function digest({ out, between, up, down }: Layer, x: Float32Array) {
    apply(out, attended, mixed);
    for (let i = 0; i < width; i++) x[i] += mixed[i];
    apply(down, squash(apply(up, normalise(x, between, first), tall)), mixed);
    for (let i = 0; i < width; i++) x[i] += mixed[i];
  }

  function lift(x: Float32Array, norm: Table, up: Table, down: Table) {
    apply(down, squash(apply(up, normalise(x, norm, first), tall.subarray(0, up.rows))), mixed);
    for (let i = 0; i < width; i++) x[i] += mixed[i];
    return x;
  }

  function enter({ pace, wishes, ...setting }: Setting) {
    room.fill(0);
    for (const [name, of] of rooms) addRow(of, setting[name], room);
    [1, pace, pace ** 2, pace ** 3, Math.sin(3 * pace), Math.cos(3 * pace)].forEach((share, at) => addRow(named.pace, at, room, share));
    wishes.forEach((wish, at) => {
      const from = at * (KNOTS + 1);
      if (wish === undefined) return addRow(named.knobs, from + KNOTS, room);
      const along = Math.min(1, Math.max(0, wish)) * (KNOTS - 1);
      const low = Math.min(KNOTS - 2, Math.floor(along));
      addRow(named.knobs, from + low, room, 1 - (along - low));
      addRow(named.knobs, from + low + 1, room, along - low);
    });
  }

  let beats: Beat[] = [];
  let now = 0;
  let last = UNPLAYED;
  let prior = UNPLAYED;
  const heard = new Float32Array(width);
  const before = new Float32Array(width);

  function open(setting: Setting, ahead: Beat[]) {
    enter(setting);
    beats = ahead.slice(0, horizon);
    beats.forEach(({ marks: marked, melody, slots }, at) => {
      const x = row(chart, at);
      x.set(room);
      for (const [name, of] of marks) addRow(of, marked[name], x);
      melody.forEach((sung, slot) => {
        const place = placeOf(slot, slots);
        const isNote = sung > HOLD && sung < SONG - 1;
        addRow(named.tune, place * SONG + sung, x);
        addRow(named.tone, place * TONES + (sung === SONG - 1 ? UNKNOWN_TONE : isNote && marked.root < NO_CHORD ? (sung - FIRST + 48 - marked.root) % 12 : SILENT_TONE), x);
      });
    });
    for (const layer of readers) {
      beats.forEach((_, at) => shelve(layer, reading, row(chart, at), at, row(asked, at)));
      beats.forEach((_, at) => {
        attend(reading, row(asked, at), beats.length);
        digest(layer, row(chart, at));
      });
    }
    beats.forEach((_, at) => {
      const x = row(chart, at);
      normalise(x, named.mid, x);
      for (let i = 0; i < width; i++) x[i] += room[i];
    });
    now = 0;
    last = prior = UNPLAYED;
    heard.fill(0);
  }

  function think() {
    const { marks: { root }, next } = beats[now];
    const x = second;
    x.set(row(chart, now));
    for (let i = 0; i < width; i++) x[i] += heard[i];
    addRow(named.last, last, x);
    addRow(named.lastover, over(last, root), x);
    addRow(named.lastunder, over(last, next), x);
    addRow(named.lean, bend(last, prior), x);
    const count = Math.min(now + 1, horizon);
    thinkers.forEach((layer, at) => {
      shelve(layer, shelves[at], x, now, row(asked, 0));
      attend(shelves[at], row(asked, 0), count);
      digest(layer, x);
    });
    normalise(x, named.end, mind);
    before.fill(0);
  }

  function drumsAt(slot: number): Float32Array {
    const { marks: { root }, slots } = beats[now];
    voiced.set(mind);
    for (let i = 0; i < width; i++) voiced[i] += before[i];
    addRow(named.spot, placeOf(slot, slots), voiced);
    addRow(named.near, last, voiced);
    addRow(named.nearover, over(last, root), voiced);
    addRow(named.bend, bend(last, prior), voiced);
    lift(voiced, named.fn, named.fup, named.fdown);
    apply(named.drums, normalise(voiced, named.dn, first), drumming);
    return drumming.map((score, at) => score + named.drums0.data[at]);
  }

  function bassAt(slot: number, combo: number): Float32Array {
    const { marks: { root }, next, slots } = beats[now];
    second.set(voiced);
    addRow(named.see, combo + placeOf(slot, slots) * named.see.rows / PLACES, second);
    lift(second, named.sn, named.sup, named.sdown);
    apply(named.out, normalise(second, named.bn, first), answers);
    const [overRoot, overNext, fromLast] = [FIRST + PITCHES, FIRST + PITCHES + 12, FIRST + PITCHES + 24];
    for (let i = 0; i < answers.length; i++) answers[i] += named.out0.data[i];
    const out = answers.slice(0, TOKENS);
    for (let pitch = 0; pitch < PITCHES; pitch++) {
      if (root < NO_CHORD) out[FIRST + pitch] += answers[overRoot + over(pitch, root)];
      if (next < NO_CHORD) out[FIRST + pitch] += answers[overNext + over(pitch, next)];
      if (last < UNPLAYED) out[FIRST + pitch] += answers[fromLast + pitch - last + SPAN];
    }
    return out;
  }

  function play(slot: number, combo: number, token: number) {
    const place = placeOf(slot, beats[now].slots);
    addRow(named.hits, combo + (place * named.hits.rows) / PLACES, before);
    addRow(named.plucks, token + (place * named.plucks.rows) / PLACES, before);
    if (token >= FIRST) [prior, last] = [last, token - FIRST];
  }

  function close({ drums, bass }: Played) {
    const { marks: { root }, slots } = beats[now];
    heard.fill(0);
    drums.forEach((combo, slot) => {
      const place = placeOf(slot, slots);
      const token = bass[slot];
      addRow(named.heard, combo + (place * named.heard.rows) / PLACES, heard);
      addRow(named.strings, token + (place * named.strings.rows) / PLACES, heard);
      addRow(named.degree, place * TONES + (token >= FIRST ? over(token - FIRST, root) : SILENT_TONE), heard);
    });
    now++;
  }

  return { combos, grooves, players, open, think, drumsAt, bassAt, play, close };
}

export type Net = ReturnType<typeof createNet>;
