import { readFileSync } from "node:fs";
import { countIn, FORESEEN, outlineOf, type Style } from "../src/band/arrange.ts";
import { grooveNamed, kitFor } from "../src/band/grooves.ts";
import { CLASSIC, tastesOf } from "../src/band/taste.ts";
import { openBrain } from "../src/duo/brain.ts";
import { compose, type Brain, type Said } from "../src/duo/compose.ts";
import { MODEL } from "../src/duo/files.ts";
import { blank, joined, remembered, ringing, type Passage } from "../src/duo/passage.ts";
import { after, opening, passAt, passesFrom, stage, type Pass } from "../src/music/arrangement.ts";
import type { Block } from "../src/music/blocks.ts";
import type { Chart } from "../src/music/chart.ts";

const read = (path: string) => readFileSync(`public${path}`);
let opened: Brain | undefined;
export const brain = () => (opened ??= openBrain(new Uint8Array(read(MODEL)).buffer));

export const styleOf = (id: string, change: Partial<Style> = {}): Style => ({ groove: grooveNamed(id), kit: kitFor(grooveNamed(id), ""), tempo: 140, tastes: tastesOf(CLASSIC), ...change });

export type Played = { pass: Pass; passage: Passage };
export type Setting = { chart: Chart; style: Style; seed: number; blocks: Block[]; most?: number; band?: Brain };

export function played({ chart, style, seed, blocks, most = Infinity, band = brain() }: Setting): Played[] {
  const staged = stage(chart, blocks);
  const all: Played[] = [];
  let before: Said[] = [];
  for (let at = opening(staged); at && all.length < most && passAt(staged, at).bars.length; at = after(staged, at)) {
    const performance = { chart: staged.chart, style, seed, pass: passAt(staged, at), later: passesFrom(staged, after(staged, at), FORESEEN) };
    const passage = [...compose({ ...performance, before, from: 0 }, band)].reduce(joined, blank(outlineOf(performance)));
    before = remembered(before, passage);
    all.push({ pass: performance.pass, passage });
  }
  return all;
}

export const counted = (chart: Chart, style: Style, blocks: Block[]): Passage => {
  const staged = stage(chart, blocks);
  return blank(countIn(staged.chart, style, passAt(staged, opening(staged)!)));
};
export const rung = (chart: Chart, style: Style, { pass, passage }: Played): Passage => ringing(chart, pass, style, passage);
