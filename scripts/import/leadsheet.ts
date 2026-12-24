import type { Bar } from "../../src/music/chart.ts";
import { NO_CHORD } from "../../src/music/chord.ts";
import { beatsFor, type Slot } from "./beats.ts";
import { bodyOf, withBass } from "./symbols.ts";
import type { Tune } from "./tune.ts";
import { written } from "./written.ts";

const CHORD = /^([A-G][b#]?)([^/\\]*?)_?(?:([/\\])([A-G][b#]?).*)?$/;

type Block = { text: string; at: number };

function blocksIn(source: string): { blocks: Block[]; music: string } {
  const blocks: Block[] = [];
  let music = "";
  let depth = 0;
  let block = "";
  for (const char of source) {
    if (char === "(") depth++;
    if (depth) block += char;
    else music += char;
    if (char === ")" && depth && --depth === 0) {
      blocks.push({ text: block.slice(1, -1), at: music.length });
      block = "";
    }
  }
  return { blocks, music };
}

const field = (blocks: Block[], name: string) => blocks.find(({ text }) => text.startsWith(`${name} `))?.text.slice(name.length).trim() ?? "";
const spaced = (file: string) => file.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2");

function chordIn(token: string): string | undefined {
  if (token === "NC") return NO_CHORD;
  const match = token.match(CHORD);
  if (!match) return undefined;
  const [, root, quality, , bass] = match;
  return withBass(root, bodyOf(quality === "+" ? "+" : quality.replace(/Bass$/, "")), bass);
}

function barOf(text: string, time: string): Bar {
  const slots: (Slot & { chord?: string })[] = [];
  for (const token of text.trim().split(/\s+/)) {
    const chord = chordIn(token);
    if (chord) slots.push({ cells: 1, chord });
    else if (slots.length) slots.at(-1)!.cells++;
    else slots.push({ cells: 1 });
  }
  const beats = beatsFor(slots, time);
  const chords = slots.flatMap(({ chord }, at) => (chord ? [{ beat: beats[at], symbol: chord }] : []));
  return chords.length ? { chords } : {};
}

export function readLeadsheet(source: string, file: string): Tune | undefined {
  const { blocks, music } = blocksIn(source);
  const melody = blocks.find(({ text }) => /\(type melody\)/.test(text));
  const changes = music.slice(0, melody?.at).trim().replace(/\|$/, "");
  if (!changes.includes("|")) return undefined;
  const title = field(blocks, "title");
  const time = field(blocks, "meter").replace(" ", "/") || "4/4";
  const styles = blocks.flatMap(({ text }) => text.match(/^(?:section|phrase)?.*?\(?style ([\w-]+)/)?.[1] ?? []);
  const feel = styles.at(1) ?? styles[0] ?? "";
  return written(
    { source: "imaginary-book", title: /^(untitled.*)?$/i.test(title) ? spaced(file) : title, composer: field(blocks, "composer"), feel, time, tempo: Math.round(Number(field(blocks, "tempo"))) || 0 },
    () => changes.split("|").map((bar) => barOf(bar, time)),
  );
}
