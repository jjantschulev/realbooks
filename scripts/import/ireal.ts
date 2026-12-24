import { barTicks, type Bar, type ChordEvent } from "../../src/music/chart.ts";
import { NO_CHORD } from "../../src/music/chord.ts";
import { TICKS } from "../../src/music/duration.ts";
import { beatsFor } from "./beats.ts";
import { bodyOf, majorKeyOf, powerBody, withBass } from "./symbols.ts";
import { jumpOf, paired, sounded, squeeze, type Tune } from "./tune.ts";

const PREFIX = "1r34LbKcu7";
const BLOCK = 50;
const swapped = (at: number) => at < 5 || (at >= 10 && at < 24);

function unscramble(text: string): string {
  let clear = "";
  let rest = text;
  while (rest.length > BLOCK + 1) {
    const block = rest.slice(0, BLOCK);
    clear += [...block].map((char, at) => (swapped(at) || swapped(BLOCK - 1 - at) ? block[BLOCK - 1 - at] : char)).join("");
    rest = rest.slice(BLOCK);
  }
  return (clear + rest).replaceAll("Kcl", "| x").replaceAll("LZ", " |").replaceAll("XyQ", "   ");
}

const TIMES: Record<string, string> = { "12": "12/8" };
const SECTIONS: Record<string, string> = { i: "Intro", v: "Verse", V: "Verse" };
const TOKEN = /\*[a-zA-Z]|T\d\d|N\d|<.*?>|\(.*?\)|[A-GW][b#]?(?:sus|alt|add|[+\-^\dhob#])*(?:\*.*?\*)?(?:\/[A-G][b#]?)?|[^]/g;
const CHORD = /^([A-GW][b#]?)((?:sus|alt|add|[+\-^\dhob#])*(?:\*.*?\*)?)(?:\/([A-G][b#]?))?$/;

type Cell = { chord?: string; alternate?: string; short?: boolean };
type Measure = { cells: Cell[]; bar: Bar; texts: string[]; ending?: number; signs: string[]; copies?: number };

const isEmpty = ({ cells }: Measure) => cells.every(({ chord, alternate }) => !chord && !alternate);

function measuresIn(music: string): Measure[] {
  const measures: Measure[] = [];
  const blank = (): Measure => ({ cells: [], bar: {}, texts: [], signs: [] });
  let current = blank();
  let isOpen = false;
  let short = false;

  const finish = () => {
    const { bar, texts, ending, signs } = current;
    const carries = { ...blank(), bar, texts, ending, signs };
    if (isOpen && (current.cells.length || current.copies)) measures.push(current), (current = blank());
    else if (!isEmpty(current)) measures.push(current), (current = blank());
    else current = carries;
    isOpen = false;
  };
  const close = (sign: Partial<Bar>) => {
    const before = measures.length;
    finish();
    const last = measures.length > before ? measures.at(-1)! : undefined;
    if (last) Object.assign(last.bar, sign, sign.repeat && last.bar.repeat === "start" && { repeat: "both" });
  };

  for (const token of music.match(TOKEN) ?? []) {
    const [first] = token;
    if (first === "*" && token.length > 1) current.bar.section = SECTIONS[token[1]] ?? token[1].toUpperCase();
    else if (first === "T" && token.length > 1) current.bar.time = TIMES[token.slice(1)] ?? `${token[1]}/${token[2]}`;
    else if (first === "N" && token.length > 1) current.ending = Number(token[1]);
    else if (first === "<") current.texts.push(token.slice(1, -1).replace(/^\*\d\d/, "").trim());
    else if (first === "(") {
      const cell = { alternate: token.slice(1, -1).trim(), short };
      if (current.cells.at(-1)?.chord && !current.cells.at(-1)!.alternate) current.cells.at(-1)!.alternate = cell.alternate;
      else current.cells.push(cell);
    } else if (/[A-GW]/.test(first)) current.cells.push({ chord: token, short });
    else if (token === "n") current.cells.push({ chord: NO_CHORD, short });
    else if (token === "x" || token === "r") current.copies = token === "x" ? 1 : 2;
    else if (token === "p") current.cells.push(isEmpty(current) ? { chord: "W", short } : {});
    else if (token === " ") current.cells.push({});
    else if (token === "s") short = true;
    else if (token === "l") short = false;
    else if ("SQU".includes(token)) current.signs.push(current.cells.length ? `${token}>` : token);
    else if (token === "|") finish(), (isOpen = true);
    else if (token === "[") close({ barline: "double" }), (isOpen = true);
    else if (token === "{") finish(), (current.bar.repeat = "start"), (isOpen = true);
    else if (token === "]") close({ barline: "double" });
    else if (token === "}") close({ repeat: "end" });
    else if (token === "Z") close({ barline: "final" });
  }
  finish();
  return measures;
}

function chordName(token: string, key: string, last: string | undefined): string | undefined {
  if (token === NO_CHORD) return token;
  const match = token.match(CHORD);
  if (!match) return undefined;
  const [, root, quality, bass] = match;
  if (root.startsWith("W")) return last && last !== NO_CHORD ? withBass(...(last.split("/")[0].match(/^([A-G][b#]?)(.*)$/)!.slice(1) as [string, string]), bass) : last;
  const custom = quality.match(/\*(.*?)\*/)?.[1];
  const plain = quality.replace(/\*.*?\*/, "") + (custom === undefined ? "" : (custom.replace("7us", "7sus").trim()));
  return withBass(root, plain === "5" ? powerBody(root, key) : bodyOf(plain), bass);
}

function eventsIn(cells: Cell[], time: string, key: string, last: string | undefined): Pick<Bar, "chords" | "alternates"> {
  const slots: { cells: number; short?: boolean; chord?: string; alternates: { cell: number; symbol: string }[] }[] = [];
  let sounding = last;
  for (const { chord, alternate, short } of cells) {
    if (chord) {
      sounding = chordName(chord, key, sounding) ?? sounding;
      slots.push({ cells: 1, short, chord: sounding, alternates: [] });
    } else if (slots.length) slots.at(-1)!.cells++;
    else if (alternate) slots.push({ cells: 1, short, chord: sounding, alternates: [] });
    const symbol = alternate && chordName(alternate, key, undefined);
    if (symbol) slots.at(-1)!.alternates.push({ cell: slots.at(-1)!.cells - 1, symbol });
  }
  const beats = beatsFor(slots, time);
  const events: ChordEvent[] = slots.flatMap(({ chord }, at) => (chord ? [{ beat: beats[at], symbol: chord }] : []));
  const end = 1 + barTicks(time) / TICKS;
  const others = slots.flatMap(({ alternates, cells: width }, at) => alternates.map(({ cell, symbol }) => ({ beat: beats[at] + Math.floor((cell * 2 * ((beats[at + 1] ?? end) - beats[at])) / width) / 2, symbol })));
  const alternates = others.filter(({ beat }, at) => at === 0 || beat > others[at - 1].beat);
  return { ...(events.length && { chords: events }), ...(alternates.length && { alternates }) };
}

const LONGEST_ENDING = 8;

function spreadEndings(bars: Bar[], starts: (number | undefined)[]) {
  let first = 0;
  starts.forEach((ending, from) => {
    if (!ending) return;
    const next = starts.findIndex((other, at) => at > from && other);
    const stop = bars.findIndex((bar, at) => at >= from && ((bar.barline || bar.repeat === "end" || bar.repeat === "both") || at + 1 === next || bars[at + 1]?.section || bars[at + 1]?.repeat === "start"));
    const open = (stop < 0 ? bars.length : stop + 1) - from;
    if (ending === 1) first = open;
    const length = next > 0 && next === from + open ? open : open > LONGEST_ENDING ? Math.max(1, Math.min(first, open)) : open;
    for (let at = from; at < from + length; at++) bars[at].ending = ending;
  });
}

function barsOf(music: string, time: string, key: string): Bar[] {
  const measures = measuresIn(music);
  const codas = measures.flatMap(({ signs }, at) => signs.filter((sign) => sign.startsWith("Q")).map((sign) => ({ at, leaves: sign.endsWith(">") ? at : at - 1 })));
  const coda = codas.length > 1 ? codas.at(-1)! : undefined;
  const starts: (number | undefined)[] = [];
  let meter = time;
  const written: Bar[] = [];
  measures.forEach((measure, at) => {
    const { bar, cells, texts, ending, signs, copies } = measure;
    meter = bar.time ?? meter;
    const last = written.at(-1)?.chords?.at(-1)?.symbol;
    const back = copies ?? (isEmpty(measure) && measures[at - 1]?.copies === 2 ? 2 : undefined);
    const copied = back ? written[at - back] : undefined;
    const events = copied ? { ...(copied.chords && { chords: copied.chords }) } : isEmpty(measure) ? { ...(last && { chords: [{ beat: 1, symbol: last }] }) } : eventsIn(cells, meter, key, last);
    const jumps = texts.map(jumpOf).find((found) => found);
    const words = texts.filter((text) => text.length > 1 && !(jumpOf(text) && !/solo|cue/i.test(text)) && !/^(fine)$/i.test(text));
    const next: Bar = { ...bar, ...events };
    if (signs.some((sign) => sign.startsWith("S"))) next.segno = true;
    if (coda?.at === at) next.coda = true;
    if (coda && codas.some((each) => each !== coda && each.leaves === at)) next.toCoda = true;
    if (texts.some((text) => /^fine\b/i.test(text)) || (signs.some((sign) => sign.startsWith("U")) && !measures.some((each) => each.texts.some((text) => /\bfine\b/i.test(text))))) next.fine = true;
    if (jumps) Object.assign(next, { jump: jumps.jump }, jumps.afterSolos && { afterSolos: true });
    if (words.length) next.text = words.join(" · ").slice(0, 120);
    written.push(next);
    starts.push(ending === undefined ? undefined : ending || (starts.findLast((each) => each) ?? 0) + 1);
  });
  spreadEndings(written, starts);
  return tidy(written, time);
}

function tidy(bars: Bar[], time: string): Bar[] {
  const has = (test: (bar: Bar) => unknown) => bars.some((bar) => test(bar));
  const [coda, segno, fine] = [has((bar) => bar.coda), has((bar) => bar.segno), has((bar) => bar.fine)];
  let meter = time;
  return bars.map(({ jump, time: own, ...bar }) => {
    const wanted = !jump ? undefined : jump.startsWith("D.S.") && !segno ? jump.replace("D.S.", "D.C.") : jump;
    const possible = (wanted?.endsWith("Coda") && !coda) || (wanted?.endsWith("Fine") && !fine) ? wanted!.slice(0, 4) : wanted;
    const changes = own && own !== meter;
    meter = own ?? meter;
    return { ...bar, ...(changes && { time: own }), ...(possible && { jump: possible as Bar["jump"] }) };
  });
}

const turned = (title: string) => title.replace(/^(.*), (The|A|An)$/, "$2 $1");
const composerName = (name: string) => {
  const words = name.trim().split(/\s+/);
  return words.length === 2 ? `${words[1]} ${words[0]}` : name.trim();
};

const LINK = /irealb:\/\/[^"'\s<>]+/g;
const ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&#39;": "'", "&lt;": "<", "&gt;": ">" };

const decoded = (link: string) => {
  const text = link.replace(/&(?:amp|quot|#39|lt|gt);/g, (name) => ENTITIES[name]);
  try {
    return decodeURIComponent(text);
  } catch {
    return text.replace(/(?:%[0-9A-F]{2})+/gi, (codes) => {
      try {
        return decodeURIComponent(codes);
      } catch {
        return "";
      }
    });
  }
};

export type Listed = Tune & { list: string };

export function readIreal(page: string): Listed[] {
  return (page.match(LINK) ?? []).flatMap((link) => {
    const parts = decoded(link).slice("irealb://".length).split("===");
    const list = parts.length > 1 ? parts.at(-1)! : "";
    return (parts.length > 1 ? parts.slice(0, -1) : parts).flatMap((song) => {
      try {
        const tune = songOf(song);
        return tune ? [{ ...tune, list }] : [];
      } catch {
        return [];
      }
    });
  });
}

function songOf(song: string): Tune | undefined {
  const [title, composer, , style, tonic, , scrambled, groove, bpm] = song.split("=");
  if (!scrambled?.includes(PREFIX) || !/^[A-G][b#]?-?$/.test(tonic)) return undefined;
  const key = majorKeyOf(tonic.replace("-", ""), tonic.endsWith("-"));
  const music = unscramble(scrambled.split(PREFIX)[1]);
  const opening = music.match(/T(\d)(\d)/);
  const time = opening ? (TIMES[opening[1] + opening[2]] ?? `${opening[1]}/${opening[2]}`) : "4/4";
  return { source: "ireal-pro", title: turned(title.trim()), composer: composerName(composer), feel: [style, groove].filter(Boolean).join(" / "), key, time, tempo: Number(bpm) || 0, bars: squeeze(sounded(paired(barsOf(music, time, key)))) };
}
