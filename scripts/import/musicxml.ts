import { barTicks, isNote, lands, lengthOf, looseTies, type Bar, type Chart, type ChordEvent, type Event, type Note } from "../../src/music/chart.ts";
import { NO_CHORD } from "../../src/music/chord.ts";
import { parseDuration, tickOfBeat, TICKS } from "../../src/music/duration.ts";
import { accidentalOf } from "../../src/music/pitch.ts";
import { chordFrom } from "./degrees.ts";
import { keyOf } from "./key-finder.ts";
import { inRange, restsFor, tokensFor } from "./notation.ts";
import { bodyOf, withBass } from "./symbols.ts";
import { jumpOf, paired, sounded, squeeze, type Tune } from "./tune.ts";
import { lettered } from "./written.ts";
import { all, at, filesIn, numberAt, parseXml, textAt, within, type Node } from "./xml.ts";

const KINDS: Record<string, string> = {
  major: "3 5", minor: "b3 5", augmented: "3 #5", diminished: "b3 b5", dominant: "3 5 b7", "dominant-seventh": "3 5 b7",
  "major-seventh": "3 5 7", "minor-seventh": "b3 5 b7", "diminished-seventh": "b3 b5 bb7", "augmented-seventh": "3 #5 b7", "half-diminished": "b3 b5 b7",
  "major-minor": "b3 5 7", "minor-major": "b3 5 7", "major-sixth": "3 5 6", "minor-sixth": "b3 5 6", "dominant-ninth": "3 5 b7 9", "major-ninth": "3 5 7 9", "minor-ninth": "b3 5 b7 9", "augmented-ninth": "3 #5 b7 9",
  "dominant-11th": "4 5 b7 9", "major-11th": "3 5 7 9 11", "minor-11th": "b3 5 b7 9 11", "dominant-13th": "3 5 b7 9 13", "major-13th": "3 5 7 9 13", "minor-13th": "b3 5 b7 9 13", "suspended-second": "2 5", "suspended-fourth": "4 5", power: "5",
};

const nameAt = (node: Node | undefined, part: string) => {
  const step = textAt(node, `${part}-step`);
  return step && step + accidentalOf(numberAt(node, `${part}-alter`) ?? 0);
};

function symbolOf(harmony: Node, key: string): string | undefined {
  const root = nameAt(at(harmony, "root"), "root");
  const kind = at(harmony, "kind");
  if (!root || kind?.text.trim() === "none") return NO_CHORD;
  const bass = nameAt(at(harmony, "bass"), "bass");
  const base = KINDS[kind?.text.trim() ?? ""];
  if (base === undefined) {
    const written = kind?.text.trim() || kind?.attributes.text || "";
    return withBass(root, bodyOf(written.replace(/^sus47$/, "7sus4").replace(/^min/, "m")), bass);
  }
  const changes = all(harmony, "degree").map((degree) => ({ name: accidentalOf(numberAt(degree, "degree-alter") ?? 0) + textAt(degree, "degree-value"), number: textAt(degree, "degree-value")!, type: textAt(degree, "degree-type") }));
  const kept = base.split(" ").filter((degree) => !changes.some(({ number, type }) => type !== "add" && degree.replace(/[#b]/g, "") === number));
  return chordFrom(root, [...kept, ...changes.filter(({ type }) => type !== "subtract").map(({ name }) => name)], key, bass);
}

const TYPES: Record<string, string> = { whole: "w", half: "h", quarter: "q", eighth: "8", "16th": "16", "32nd": "32" };

function durationsOf(note: Node, ticks: number): string[] {
  const base = TYPES[textAt(note, "type") ?? ""];
  const [actual, normal] = [numberAt(note, "time-modification", "actual-notes") ?? 1, numberAt(note, "time-modification", "normal-notes") ?? 1];
  const mark = actual * 2 === normal * 3 ? "t" : actual === 5 && normal === 4 ? "q" : actual === normal ? "" : undefined;
  const token = mark === undefined ? "" : `${base}${".".repeat(all(note, "dot").length)}${mark}`;
  if (base && Math.abs((parseDuration(token)?.ticks ?? -99) - ticks) < 1) return [token];
  if (mark) throw new Error("an unclear tuplet");
  return tokensFor(Math.round(ticks));
}

const pitchOf = (note: Node) => {
  const alter = Math.round(numberAt(note, "pitch", "alter") ?? 0);
  return textAt(note, "pitch", "step")! + accidentalOf(alter) + textAt(note, "pitch", "octave");
};

type Measure = { bar: Bar; events: Event[]; chords: ChordEvent[]; time: string; key?: string };

function musicIn(measure: Node, divisions: number, voice: string | undefined, symbol: (harmony: Node) => string | undefined): { events: Event[]; chords: ChordEvent[] } {
  const events: Event[] = [];
  const chords: ChordEvent[] = [];
  let cursor = 0;
  let written = 0;
  let grace: string[] = [];
  const ticks = (node: Node, name = "duration") => ((numberAt(node, name) ?? 0) * TICKS) / divisions;
  for (const node of measure.children) {
    if (node.name === "backup") cursor -= ticks(node);
    else if (node.name === "forward") cursor += ticks(node);
    else if (node.name === "harmony") {
      const name = symbol(node);
      const beat = Math.max(1, 1 + Math.round(((cursor + ticks(node, "offset")) / TICKS) * 2) / 2);
      if (name && !(chords.at(-1)?.beat! >= beat)) chords.push({ beat, symbol: name });
    } else if (node.name === "note") {
      const isMine = textAt(node, "voice") === voice;
      if (at(node, "chord")) {
        const last = events.at(-1);
        if (isMine && last && isNote(last) && at(node, "pitch")) last.pitch = higher(last.pitch, pitchOf(node));
        continue;
      }
      if (at(node, "grace")) {
        if (isMine && at(node, "pitch")) grace.push(pitchOf(node));
        continue;
      }
      const length = ticks(node);
      if (isMine && length > 0) {
        if (cursor > written) events.push(...restsFor(Math.round(cursor - written)));
        const tokens = durationsOf(node, length);
        const isTied = all(node, "tie").some(({ attributes }) => attributes.type === "start");
        if (at(node, "pitch")) tokens.forEach((duration, index) => events.push({ pitch: pitchOf(node), duration, ...((isTied || index < tokens.length - 1) && { tie: true as const }), ...(index === 0 && grace.length && { grace }) }));
        else tokens.forEach((duration) => events.push({ rest: true, duration }));
        grace = [];
        written = cursor + length;
      }
      cursor += length;
    }
  }
  return { events, chords };
}

const STEPS = "CDEFGAB";
const height = (pitch: string) => Number(pitch.at(-1)) * 7 + STEPS.indexOf(pitch[0]);
const higher = (one: string, other: string) => (height(other) > height(one) ? other : one);

const SECTION = /^(intro|verse|chorus|refrain|bridge|interlude|trio|[A-E]\d?)[:.]?$/i;
const named = (text: string) => text.replace(/[:.]$/, "").toLowerCase().replace(/^./, (first) => first.toUpperCase());

function signsIn(measure: Node): Partial<Bar> & { opens?: number; closes?: boolean } {
  const signs: Partial<Bar> & { opens?: number; closes?: boolean } = {};
  const words = [...within(measure, "words"), ...within(measure, "rehearsal")].map(({ text }) => text.trim());
  const section = words.find((text) => SECTION.test(text));
  if (section) signs.section = named(section);
  if (words.some((text) => /^fine$/i.test(text))) signs.fine = true;
  if (words.some((text) => /^to ?coda/i.test(text))) signs.toCoda = true;
  if (within(measure, "segno").length) signs.segno = true;
  if (within(measure, "coda").length && !signs.toCoda) signs.coda = true;
  const jump = words.map(jumpOf).find((found) => found);
  if (jump) signs.jump = jump.jump;
  for (const barline of all(measure, "barline")) {
    const direction = at(barline, "repeat")?.attributes.direction;
    if (direction === "forward") signs.repeat = signs.repeat === "end" ? "both" : "start";
    if (direction === "backward") signs.repeat = signs.repeat === "start" ? "both" : "end";
    const ending = at(barline, "ending");
    if (ending?.attributes.type === "start") signs.opens = Math.max(1, ...(ending.attributes.number?.match(/\d/g) ?? ["1"]).map(Number));
    else if (ending) signs.closes = true;
    if (textAt(barline, "bar-style") === "light-light" && barline.attributes.location !== "left") signs.barline = "double";
  }
  return signs;
}

const KEYS = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"];

function measuresIn(part: Node): Measure[] {
  let divisions = 1;
  let time = "4/4";
  let ending: number | undefined;
  const voice = textAt(within(part, "note").find((note) => at(note, "pitch")), "voice");
  const measures: Measure[] = [];
  let key: string | undefined;
  for (const measure of all(part, "measure")) {
    let own: string | undefined;
    for (const attributes of all(measure, "attributes")) {
      divisions = numberAt(attributes, "divisions") ?? divisions;
      const [beats, unit] = [textAt(attributes, "time", "beats"), textAt(attributes, "time", "beat-type")];
      if (beats && unit) time = `${beats}/${unit}`;
      const fifths = numberAt(attributes, "key", "fifths");
      if (fifths !== undefined) own = KEYS[fifths + 7];
    }
    const { opens, closes, ...signs } = signsIn(measure);
    ending = opens ?? ending;
    key = own ?? key;
    measures.push({ bar: { ...signs, ...(ending && { ending }) }, ...musicIn(measure, divisions, voice, (harmony) => symbolOf(harmony, key ?? "C")), time, key });
    if (closes) ending = undefined;
  }
  return measures;
}

const isSilent = (events: Event[]) => !events.some(isNote);

function filled(measures: Measure[]): (Event[] | undefined)[] {
  const last = measures.length - 1;
  return measures.map(({ events, time, bar }, index) => {
    const full = barTicks(time);
    const length = events.length ? lengthOf(events) : 0;
    if (length === full) return events;
    if (length > full) throw new Error("a bar with too many notes");
    if (length === 0) return restsFor(full);
    const closes = index === last || bar.repeat === "end" || bar.repeat === "both" || bar.ending !== undefined || bar.barline || bar.fine || bar.jump || bar.toCoda;
    if (index === 0) return events;
    if (!closes) throw new Error("a short bar in the middle");
    return [...events, ...restsFor(Math.round(full - length))];
  });
}

function opening(events: Event[], chords: ChordEvent[], full: number): Event[] | undefined {
  const isShort = lengthOf(events) < full;
  const first = events.findIndex(isNote);
  if (first < 0) return undefined;
  if (isShort) return events;
  return !chords.length && first > 0 ? events.slice(first) : undefined;
}

function melodyOf(measures: Measure[]): (Event[] | undefined)[] | undefined {
  if (measures.every(({ events }) => isSilent(events))) return undefined;
  try {
    return inRange(filled(measures));
  } catch {
    return undefined;
  }
}

export function readMusicXml(file: Buffer): Tune | undefined {
  const zipped = file.subarray(0, 2).toString() === "PK";
  const source = zipped ? filesIn(file).find(({ name }) => /\.(xml|musicxml)$/.test(name) && !name.startsWith("META"))!.read() : file.toString("utf8");
  const score = at(parseXml(source), "score-partwise");
  const part = all(score, "part").find((each) => within(each, "harmony").length) ?? at(score, "part");
  if (!score || !part) return undefined;
  const measures = measuresIn(part);
  const title = textAt(score, "movement-title") || textAt(score, "work", "work-title") || "";
  const composer = textAt(score, "identification", "creator") ?? "";
  const melody = melodyOf(measures);
  const pickup = melody?.[0] && opening(melody[0], measures[0].chords, barTicks(measures[0].time));
  const time = measures[pickup ? 1 : 0]?.time ?? measures[0].time;
  let meter = time;
  const bars = measures.map((measure, index): Bar => {
    const { bar } = measure;
    const chords = measure.chords.filter(({ beat }) => tickOfBeat(beat) < barTicks(measure.time));
    const changes = !(index === 0 && pickup) && measure.time !== meter;
    if (changes) meter = measure.time;
    const isPickup = index === 0 && pickup;
    const { repeat, section, ...signs } = bar;
    return { ...(isPickup ? { pickup: true, ...signs } : bar), ...(changes && { time: meter }), ...(chords.length && !isPickup && { chords }), ...(melody && { notes: isPickup ? pickup : melody[index] }) };
  });
  if (pickup && bars[1]) Object.assign(bars[1], measures[0].bar.repeat === "start" && !bars[1].repeat && { repeat: "start" }, measures[0].bar.section && !bars[1].section && { section: measures[0].bar.section });
  if (!bars.some(({ chords }) => chords)) return undefined;
  const last = bars.findLastIndex(({ chords, notes }) => chords || (notes && !isSilent(notes)));
  const played = paired(sounded(bars.slice(0, last + 1)));
  const signed = played.some(({ section, repeat }) => section || repeat) ? played : [...played.filter((bar) => bar.pickup), ...lettered(played.filter((bar) => !bar.pickup))];
  const landed = signed.map((bar, index) => (!bar.pickup && lands(signed, index) && bar.chords?.[0]?.beat !== 1 ? { ...bar, chords: [{ beat: 1, symbol: NO_CHORD }, ...(bar.chords ?? [])] } : bar));
  if (!landed.at(-1)!.repeat) landed.at(-1)!.barline = "final";
  const has = (test: (bar: Bar) => unknown) => landed.some((bar) => test(bar));
  const safe = landed.map(({ jump, toCoda, coda, ...bar }) => {
    const wanted = jump?.startsWith("D.S.") && !has(({ segno }) => segno) ? jump.replace("D.S.", "D.C.") : jump;
    const possible = (wanted?.endsWith("Coda") && !has((each) => each.coda)) || (wanted?.endsWith("Fine") && !has(({ fine }) => fine)) ? wanted!.slice(0, 4) : wanted;
    return { ...bar, ...(coda && { coda }), ...(toCoda && has((each) => each.coda) && { toCoda }), ...(possible && { jump: possible as Bar["jump"] }) };
  });
  const key = measures.find((measure) => measure.key)?.key ?? keyOf(safe.filter((bar) => !bar.pickup), time);
  for (const { bar, index } of looseTies({ bars: safe } as Chart)) delete (safe[bar].notes![index] as Note).tie;
  return { source: "wikifonia", title, composer, feel: "", tempo: Math.round(Number(within(score, "sound").find(({ attributes }) => attributes.tempo)?.attributes.tempo ?? 0)), key, time, bars: squeeze(safe) };
}
