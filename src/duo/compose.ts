import { ahead, sceneOf, type Performance, type Scene } from "../band/arrange.ts";
import { phrasesOf } from "../band/form.ts";
import type { FeltCell } from "../band/grooves.ts";
import type { BassNote, DrumHit } from "../band/notes.ts";
import { mix } from "../band/random.ts";
import { wishesOf } from "../band/taste.ts";
import { brushed, stirred } from "./brushes.ts";
import { write } from "./duet.ts";
import { LANDING, seen, spotsOf, type Spot } from "./frames.ts";
import { timingFor, type Timing } from "./grid.ts";
import type { Net, Played, Setting } from "./net.ts";
import { isPlayable } from "./playable.ts";
import { articulated, hitsFrom, latenessOf, levelsOf, loudnessOf, notesFrom, pluckedFrom } from "./render.ts";
import type { Stick, Strikes } from "./touch.ts";

export type Brain = { net: Net; strikes: Strikes };
export type Said = { at: number; index: number; spots: Spot[]; played: Played[] };
export type Order = Performance & { before: Said[]; from: number };
export type Chunk = { from: number; until: number; said: Said[]; tie: number; bass: BassNote[]; drums: DrumHit[] };

const MEMORY = 128;
const USUAL_TEMPO = 120;
const [SLOW, QUICK] = [-1.5, 1.5];
const LOOSE = 0.7;

export function recalled(said: Said[]) {
  let room = MEMORY;
  return said.slice(said.findLastIndex(({ played }) => (room -= played.length) < 0) + 1);
}

function along(steps: number[], x: number) {
  const at = Math.min(steps.length - 2, Math.floor(x * (steps.length - 1)));
  return mix(steps[at], steps[at + 1], x * (steps.length - 1) - at);
}

function landingFor({ style: { groove, tastes }, dice }: Scene, { players }: Net) {
  const [share, random] = [along(players[groove.id].roots, tastes.bass.outside), dice(8)];
  return () => (random() < share ? LANDING.root : LANDING.elsewhere);
}

function settingFor({ style: { groove, tastes }, bpm }: Scene, { grooves, players }: Net): Setting {
  const { bass, drums } = players[groove.id];
  return { groove: grooves.indexOf(groove.id), sub: Number(groove.slots === 4), compound: Number(groove.compound === true), bs: bass, ds: drums, pace: Math.min(QUICK, Math.max(SLOW, Math.log2(bpm / USUAL_TEMPO))), wishes: wishesOf(tastes) };
}

function handsFor(scene: Scene, timing: Timing, { net, strikes }: Brain) {
  const { style: { groove, kit, tastes: { drums: { drive, kick = 0.5 } } }, swing, bpm, dice } = scene;
  const lateness = latenessOf(dice(3), bpm);
  const sticksOf = ({ index, played }: Said): Stick[] => played.flatMap(({ drums }, beat) => drums.map((combo, slot) => ({ bits: net.combos[combo], beat, slot, bar: index, beats: played.length, slots: timing.slots })));

  return (cells: FeltCell[], said: Said[], earlier: Said | undefined): DrumHit[] => {
    const random = dice(4, cells[0].index);
    const recent = earlier ? sticksOf({ ...earlier, index: cells[0].index - 1 }) : [];
    const sticks = said.flatMap(sticksOf);
    const forces = strikes([...recent, ...sticks], { style: groove.hits, bpm, loose: LOOSE, random }).slice(recent.length);
    const hits = hitsFrom(cells, sticks, forces, timing, { levels: levelsOf(groove), loudness: (cell) => loudnessOf(cell, drive), kick, lateness, random });
    if (kit.hands === "sticks") return hits;
    return [...brushed(hits, (tick) => cells.findLast(({ at }) => at <= tick + 1)?.arc ?? 0), ...(groove.sweeps ? stirred(cells, { swing, bpm, energy: drive }, dice(7)) : [])];
  };
}

export function* compose(order: Order, brain: Brain): Generator<Chunk> {
  const { net } = brain;
  const scene = sceneOf(order);
  const { cells, style: { groove, kit, tastes }, swing, dice } = scene;
  const timing = timingFor(groove.slots, swing);
  const setting = settingFor(scene, net);
  const isAllowed = net.combos.map((bits) => isPlayable(bits, kit.hands));
  const outlooks = ahead(order, swing);
  const spots = spotsOf(scene, timing, landingFor(scene, net));
  const later = outlooks.flatMap((outlook) => [...spotsOf(outlook, timing).values()].flat());
  const drumming = handsFor(scene, timing, brain);
  let before = recalled(order.before);

  for (const [number, phrase] of phrasesOf(cells).entries()) {
    const now = phrase.filter(({ at }) => at >= order.from - 1);
    if (!now.length) continue;
    const end = now.at(-1)!;
    const [from, until] = [now[0].at, end.at + end.beats * end.unit];
    const beats = seen([...before.flatMap(({ spots }) => spots), ...cells.slice(now[0].index).flatMap((cell) => spots.get(cell)!), ...later]);
    const count = now.reduce((sum, { beats }) => sum + beats, 0);
    const written = write(net, { setting, beats, past: before.flatMap(({ played }) => played), count }, isAllowed, dice(2, number));
    let beat = 0;
    const said = now.map((cell): Said => ({ at: cell.at, index: cell.index, spots: spots.get(cell)!, played: written.slice(beat, (beat += cell.beats)) }));

    const { plucks, tie } = pluckedFrom(now, said.map(({ played }) => played.flatMap(({ bass }) => bass)), timing);
    const random = dice(6, number);
    yield {
      from, until, said, tie,
      bass: articulated(notesFrom(plucks, timing, { energy: tastes.bass.busy, random }), random),
      drums: drumming(now, said, before.at(-1)).sort((a, b) => a.at - b.at),
    };
    before = recalled([...before, ...said]);
  }
}
