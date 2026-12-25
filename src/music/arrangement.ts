import { namesIn, ownBars, soloistsOf, tailOf, timesOf, type Block, type Soloist } from "./blocks.ts";
import { meters, type Bar, type Chart } from "./chart.ts";
import { introLength, playOrder } from "./timeline.ts";

export type Section = { name: string; from: number; bars: number };
export type Walk = { bars: number[]; sections: Section[] };
export type Turn = { by: Soloist; from: number; bars: number };
export type Position = { block: number; time: number };
export type Pass = Walk & { at: Position; block: Block; times: number; chorus?: number; turns: Turn[]; isLast: boolean; returns: boolean; pickup?: number };
export type Staged = { chart: Chart; blocks: Block[]; offset: number; written: Written; own: (number[] | undefined)[] };
type Written = { intro: Walk; form: Walk; out: Walk; coda: Walk; pickup?: number };

const NOTHING: Walk = { bars: [], sections: [] };
const whole = (bars: number[], name: string): Walk => ({ bars, sections: bars.length ? [{ name, from: 0, bars: bars.length }] : [] });

const numbered = (name: string, number: number) => (/\d$/.test(name) ? `${name}·${number}` : name.length === 1 ? `${name}${number}` : `${name} ${number}`);

function sectionsIn({ bars }: Chart, order: number[]): Section[] {
  const labels = new Set(bars.flatMap(({ section }) => section ?? []));
  const unnamed = !labels.size ? "" : [...labels].some((label) => label.startsWith("A")) ? "Start" : "A";
  const labelAt = (index: number) => (bars[index].coda && !bars[index].section ? "Coda" : (bars.slice(0, index + 1).findLast(({ section }) => section !== undefined)?.section ?? unnamed));
  const opens = (index: number, at: number) => at === 0 || bars[index].section !== undefined || bars[index].coda === true || (labels.size > 0 && index < order[at - 1]);
  const starts = order.flatMap((index, at) => (opens(index, at) ? [at] : []));
  const names = starts.map((at) => labelAt(order[at]));
  return starts.map((from, at) => {
    const same = names.filter((name) => name === names[at]).length;
    const number = names.slice(0, at + 1).filter((name) => name === names[at]).length;
    const own = numbered(names[at], number);
    return { name: same < 2 || !names[at] ? names[at] : labels.has(own) ? `${names[at]}·${number}` : own, from, bars: (starts[at + 1] ?? order.length) - from };
  });
}

const walkOver = (chart: Chart, bars: number[]): Walk => ({ bars, sections: sectionsIn(chart, bars) });

export function writtenIn(chart: Chart): Written {
  const opens = chart.bars.slice(0, introLength(chart)).flatMap(({ section, jump, ...bar }, index) => (bar.pickup ? [] : [{ bar, index }]));
  const introduction = opens.length ? playOrder({ ...chart, bars: opens.map(({ bar }) => bar) }, { wholeTwice: true }).map((at) => opens[at].index) : [];
  const form = playOrder(chart);
  const last = playOrder(chart, { last: true });
  const codaAt = last.findIndex((index) => chart.bars[index].coda && !form.includes(index));
  const top = form[0];
  return {
    intro: whole(introduction, "Intro"),
    form: walkOver(chart, form),
    out: walkOver(chart, codaAt < 0 ? last : last.slice(0, codaAt)),
    coda: codaAt < 0 ? NOTHING : whole(last.slice(codaAt), "Coda"),
    pickup: chart.bars[top - 1]?.pickup ? top - 1 : undefined,
  };
}

const shifted = ({ bars, sections }: Walk, by: number): Walk => ({ bars: bars.map((bar) => bar + by), sections });

export function stage(chart: Chart, blocks: Block[]): Staged {
  const written = writtenIn(chart);
  const pieces = blocks.map((block) => ({ isEnding: block.play === "ending", bars: ownBars(block) }));
  const added = (isEnding: boolean) => pieces.flatMap((piece) => (piece.isEnding === isEnding && piece.bars ? [piece.bars] : []));
  const [before, after] = [added(false), added(true)];
  const offset = before.flat().length;
  const last = meters(chart).at(-1)!;
  const labelled = (bars: Bar[], section: string, change: Partial<Bar> = {}): Bar[] =>
    bars.map((bar, at) => ({ ...bar, ...(at === 0 && { section, ...change }), ...(at === bars.length - 1 && { barline: section === "Intro" ? "double" : "final" }) }));
  const change = { ...(last.key !== chart.key && { key: chart.key }), ...(last.time !== chart.time && { time: chart.time }) };
  const middle = after.length ? chart.bars.map((bar, at): Bar => (at === chart.bars.length - 1 ? { ...bar, barline: "double" } : bar)) : chart.bars;
  let front = 0;
  let back = offset + chart.bars.length;
  return {
    chart: before.length || after.length ? { ...chart, bars: [...before.flatMap((bars) => labelled(bars, "Intro")), ...middle, ...after.flatMap((bars) => labelled(bars, "Ending", change))] } : chart,
    blocks,
    offset,
    written: {
      intro: shifted(written.intro, offset), form: shifted(written.form, offset), out: shifted(written.out, offset), coda: shifted(written.coda, offset),
      pickup: written.pickup === undefined ? undefined : written.pickup + offset,
    },
    own: pieces.map(({ isEnding, bars }) => bars?.map(() => (isEnding ? back++ : front++))),
  };
}

function cut({ bars, sections }: Walk, from: number, until: number): Walk {
  return { bars: bars.slice(from, until), sections: within(sections, from, until) };
}

const within = <T extends { from: number; bars: number }>(parts: T[], from: number, until: number): T[] =>
  parts.flatMap((part) => {
    const [start, end] = [Math.max(part.from, from), Math.min(part.from + part.bars, until)];
    return end > start ? [{ ...part, from: start - from, bars: end - start }] : [];
  });

function chosen(walk: Walk, names: string[]): Walk {
  const parts = walk.sections.filter(({ name }) => names.includes(name));
  return parts.reduce<Walk>(({ bars, sections }, { name, from, bars: length }) => ({ bars: [...bars, ...walk.bars.slice(from, from + length)], sections: [...sections, { name, from: bars.length, bars: length }] }), NOTHING);
}

function walkOf({ blocks, written, own }: Staged, index: number, isLast: boolean): Walk {
  const block = blocks[index];
  const { play } = block;
  if (own[index]) return whole(own[index], play === "ending" ? "Ending" : "Intro");
  const tail = tailOf(block);
  if (tail) return cut(written.form, Math.max(0, written.form.bars.length - tail), written.form.bars.length);
  if (play === "intro") return written.intro;
  if (play === "ending") return written.coda;
  const next = blocks[index + 1];
  const walk = isLast && next?.play === "ending" && next.over === undefined ? written.out : written.form;
  const names = namesIn(block);
  if (!names) return walk;
  const parts = chosen(walk, names);
  return parts.sections.length === names.length ? parts : chosen(written.form, names).bars.length ? chosen(written.form, names) : walk;
}

function turnsIn(block: Block, count: number, time: number): Turn[] {
  const by = soloistsOf(block);
  if (by.length === 1 || !block.every) return [{ by: by[(time - 1) % by.length], from: 0, bars: count }];
  const turns = Math.ceil(count / block.every);
  return Array.from({ length: turns }, (_, turn) => ({ by: by[((time - 1) * turns + turn) % by.length], from: turn * block.every!, bars: Math.min(block.every!, count - turn * block.every!) }));
}

export function evenTimes(block: Block, bars: number): number {
  const players = soloistsOf(block).length;
  const turns = block.every ? Math.ceil(bars / block.every) : 1;
  return Array.from({ length: players }, (_, at) => at + 1).find((times) => (times * turns) % players === 0)!;
}

export function passAt(staged: Staged, at: Position): Pass {
  const block = staged.blocks[at.block];
  const times = timesOf(block);
  const isLast = times > 0 && at.time >= times;
  const walk = walkOf(staged, at.block, isLast);
  const { form, pickup } = staged.written;
  const returns = staged.blocks.slice(0, at.block).some(({ play }) => play === "solo");
  const isForm = ({ play }: Block) => play === "head" || play === "solo";
  const chorus = isForm(block) ? staged.blocks.slice(0, at.block).filter(isForm).reduce((sum, each) => sum + (timesOf(each) || 1), at.time - 1) : undefined;
  return { ...walk, at, block, times, chorus, isLast, returns, turns: turnsIn(block, walk.bars.length, at.time), pickup: block.play === "head" && walk.bars[0] === form.bars[0] ? pickup : undefined };
}

export const cropped = (pass: Pass, bars: number): Pass => ({ ...pass, ...cut(pass, 0, bars), turns: within(pass.turns, 0, bars), isLast: true });

const sounds = (staged: Staged, block: number) => staged.blocks[block].play === "ending" || walkOf(staged, block, true).bars.length > 0;

export function after(staged: Staged, { block, time }: Position): Position | undefined {
  const times = block < 0 ? 1 : timesOf(staged.blocks[block]);
  if (times === 0 || time < times) return { block, time: time + 1 };
  const next = staged.blocks.findIndex((_, index) => index > block && sounds(staged, index));
  return next < 0 ? undefined : { block: next, time: 1 };
}

export function passesFrom(staged: Staged, at: Position | undefined, bars: number): Pass[] {
  const passes: Pass[] = [];
  for (let left = bars; at && left > 0; at = after(staged, at)) {
    const pass = passAt(staged, at);
    passes.push(pass);
    left -= pass.bars.length;
  }
  return passes;
}

export const opening = (staged: Staged) => after(staged, { block: -1, time: 1 });

const isEditedInPlace = (before: string[], now: string[]) => before.length === now.length && [...before].sort().join() !== [...now].sort().join();

export function moved(before: Block[], now: Block[], { block, time }: Position): Position {
  const [old, fresh] = [before, now].map((blocks) => blocks.map((each) => JSON.stringify(each)));
  const same = isEditedInPlace(old, fresh) ? [] : fresh.flatMap((each, index) => (each === old[block] ? [index] : [])).sort((a, b) => Math.abs(a - block) - Math.abs(b - block));
  const index = same[0] ?? Math.min(block, now.length - 1);
  const times = timesOf(now[index]);
  return { block: index, time: times ? Math.min(time, times) : time };
}

const FORM_SIGNS = ["pickup", "section", "repeat", "ending", "barline", "segno", "coda", "toCoda", "fine", "jump", "afterSolos", "break"];
export const barsOf = (staged: Staged, block: number): Bar[] =>
  walkOf(staged, block, true).bars.map((index) => Object.fromEntries(Object.entries(staged.chart.bars[index]).filter(([field]) => !FORM_SIGNS.includes(field))) as Bar);
