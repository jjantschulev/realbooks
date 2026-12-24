import type { Bar } from "../../src/music/chart.ts";
import { NO_CHORD } from "../../src/music/chord.ts";
import { beatsFor, type Slot } from "./beats.ts";
import { harte } from "./degrees.ts";
import { sounded, type Tune } from "./tune.ts";
import { written } from "./written.ts";

const NAMES: Record<string, string> = { "pre-chorus": "Pre-Chorus", prechorus: "Pre-Chorus", "pre-verse": "Verse", trans: "Interlude", transition: "Interlude", fadeout: "Outro", coda: "Outro", main: "Theme" };
const named = (name: string) => NAMES[name] ?? name[0].toUpperCase() + name.slice(1);

type Line = { letter?: string; name?: string; bars: string[] };

function linesIn(text: string): Line[] {
  return text.split("\n").flatMap((row) => {
    const content = row.split("\t")[1];
    if (!content?.includes("|")) return [];
    const [head, ...rest] = content.split("|");
    const tail = rest.pop()!;
    const words = head.split(",").map((word) => word.trim()).filter((word) => word && !word.startsWith("("));
    const letter = words.find((word) => /^[A-Z]'*$/.test(word));
    const name = words.find((word) => /^[a-z]/.test(word));
    const times = Number(tail.match(/x(\d)/)?.[1] ?? 1);
    return [{ letter, name, bars: Array.from({ length: times }, () => rest).flat() }];
  });
}

function barOf(text: string, meter: string, key: string, last: string | undefined): Bar {
  const own = text.match(/\((\d+\/\d+)\)/)?.[1];
  const slots: (Slot & { chord?: string })[] = [];
  for (const token of text.replace(/\(\d+\/\d+\)/, "").trim().split(/\s+/)) {
    if (token === ".") slots.length ? slots.at(-1)!.cells++ : slots.push({ cells: 1, chord: last });
    else slots.push({ cells: 1, chord: /^[A-G]/.test(token) ? harte(token, key) : NO_CHORD });
  }
  const beats = beatsFor(slots, own ?? meter);
  const chords = slots.flatMap(({ chord }, at) => (chord ? [{ beat: beats[at], symbol: chord }] : []));
  return { ...(own && { time: own }), chords };
}

type Section = { letter: string; name: string; bars: Bar[] };

function sectionsIn(lines: Line[], meter: string, key: string): Section[] {
  const sections: Section[] = [];
  let last: string | undefined;
  for (const { letter, name, bars } of lines) {
    if (letter || name || !sections.length) sections.push({ letter: letter ?? name ?? "A", name: named(name ?? sections.at(-1)?.name ?? "verse"), bars: [] });
    for (const text of bars) {
      const bar = barOf(text, meter, key, last);
      last = bar.chords!.at(-1)?.symbol ?? last;
      sections.at(-1)!.bars.push(bar);
    }
  }
  return sections;
}

const print = (bars: Bar[]) => JSON.stringify(bars);

function halved(bars: Bar[]): Bar[] {
  const half = bars.length / 2;
  return half >= 4 && Number.isInteger(half) && print(bars.slice(0, half)) === print(bars.slice(half)) ? halved(bars.slice(0, half)) : bars;
}

function distinct(sections: Section[]): Bar[] {
  const kept: Section[] = [];
  for (const section of sections) {
    const bars = halved(section.bars);
    const text = print(bars);
    const isKnown = kept.some((each) => each.letter === section.letter || print(each.bars).includes(text.slice(1, -1)));
    if (!isKnown && section.letter !== "Z" && bars.some(({ chords }) => chords!.some(({ symbol }) => symbol !== NO_CHORD))) kept.push({ ...section, bars });
  }
  return kept.flatMap(({ name, bars }) => bars.map((bar, at) => ({ ...bar, ...(at === 0 && { section: name }), ...(at === bars.length - 1 && { barline: "double" as const }) })));
}

export function readSalami(text: string): Tune | undefined {
  const head = (name: string) => [...text.matchAll(new RegExp(`^# ${name}: (.*)$`, "gm"))].map(([, value]) => value.trim());
  const [title] = head("title");
  const [composer] = head("artist");
  const meters = head("metre");
  if (meters.length !== 1 || head("tonic").length !== 1) return undefined;
  const lines = linesIn(text);
  let bars: Bar[] = [];
  const read = (key: string) => (bars = distinct(sectionsIn(lines, meters[0], key)));
  return written({ source: "billboard", title, composer, feel: "", tempo: 0, time: meters[0] }, read, () => withReturns(sounded(bars), meters[0]));
}

function withReturns(bars: Bar[], meter: string): Bar[] {
  let time = meter;
  return bars.map(({ time: own, ...bar }) => {
    const now = own ?? meter;
    const changes = now !== time;
    time = now;
    return { ...bar, ...(changes && { time: now }) };
  });
}
