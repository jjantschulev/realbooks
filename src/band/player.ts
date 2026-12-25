import { after, cropped, moved, opening, passAt, passesFrom, type Pass, type Position, type Staged } from "../music/arrangement.ts";
import { TICKS } from "../music/duration.ts";
import type { Said } from "../duo/compose.ts";
import type { Composer } from "../duo/composer.ts";
import { blank, joined, remembered, rewritten, ringing, type Passage } from "../duo/passage.ts";
import { fingers, type Pluck } from "../sound/fingers.ts";
import { countIn, FORESEEN, outlineOf, type Performance, type Style } from "./arrange.ts";
import type { BassSound } from "./basses.ts";
import { openComposer, openOutput, type Output } from "./output.ts";
import { PARTS, type Part } from "./taste.ts";

export type Session = Style & { staged: Staged; bass: BassSound; volumes: Record<Part, number>; melody?: boolean };
export type PlayerState = "stopped" | "loading" | "playing";
export type Spot = { pass: Pass; index: number };
export type PlayerEvents = { state: (state: PlayerState) => void; spot: (spot: Spot | undefined) => void; cued: (cue: Position | undefined) => void };
export type Start = { block?: number; bar?: number };

const AHEAD = 0.45;
const PULSE = 60;
const SETTLE = 120;
const LEAN = 0.03;

const scoreOf = ({ staged: { chart, blocks }, groove, kit, swing, tastes }: Session) => JSON.stringify([chart, blocks, groove.id, kit.hands, swing, { ...tastes.bass, lean: 0 }, { ...tastes.drums, lean: 0 }]);
const newSeed = () => Math.floor(Math.random() * 1e9);

type Take = { kind: "count" | "pass" | "ring"; at?: Position; stop?: number; next?: Position; pass?: Pass; passage: Passage; before: Said[]; startTick: number; startTime: number; heard: number; isWritten: boolean; opens?: () => void; drop?: () => void };

export function createPlayer({ state, spot, cued }: PlayerEvents) {
  let output: Output;
  let composer: Composer;
  let session: Session;
  let seed = 0;
  let score = "";
  let take: Take | undefined;
  let coming: Take | undefined;
  let cue: Position | undefined;
  let sounded: Pass | undefined;
  let latest: Spot | undefined;
  let timer = 0;
  let settling = 0;
  let frame = 0;
  let run = 0;
  let marks: { spot: Spot; time: number }[] = [];
  const fingered = new WeakMap<Passage, Pluck[]>();

  const perTick = () => 60 / session.tempo / TICKS;
  const timeOf = ({ startTick, startTime }: Take, tick: number) => startTime + (tick - startTick) * perTick();
  const tickAt = ({ startTick, startTime }: Take, time: number) => startTick + (time - startTime) / perTick();
  const load = () => output.engine.load(session.kit, session.bass);
  const plucksOf = (passage: Passage) => {
    if (!fingered.has(passage)) fingered.set(passage, fingers(passage.bass, session.tempo));
    return fingered.get(passage)!;
  };
  const passOf = (at: Position | undefined) => at && passAt(session.staged, at);

  const isAt = (a: Position | undefined, b: Position | undefined) => a !== undefined && a.block === b?.block && a.time === b.time;

  function setCue(next: Position | undefined) {
    cue = next;
    cued(next);
  }

  function relabel(at = latest?.pass.at) {
    if (!latest || !at) return;
    const pass = passAt(session.staged, at);
    latest = { ...latest, pass: take?.stop !== undefined && isAt(take.at, at) ? cropped(pass, take.stop) : pass };
    spot(latest);
  }

  const performanceOf = (at: Position, stop: number | undefined, next: Position | undefined): Performance & { pass: Pass } => {
    const full = passAt(session.staged, at);
    return { chart: session.staged.chart, style: { groove: session.groove, kit: session.kit, tempo: session.tempo, swing: session.swing, tastes: session.tastes }, seed, pass: stop === undefined ? full : cropped(full, stop), later: passesFrom(session.staged, next, FORESEEN) };
  };

  function compose(target: Take, performance: Performance, from: number) {
    target.drop?.();
    target.isWritten = false;
    target.drop = composer.compose({ ...performance, before: remembered(target.before, target.passage, from), from }, {
      chunk: (chunk) => {
        target.passage = joined(target.passage, chunk);
        target.opens?.();
      },
      done: () => {
        target.isWritten = true;
        target.opens?.();
        prepare();
      },
    });
  }

  function written(at: Position, before: Said[], startBar = 0): Take {
    const next = isAt(cue, at) ? after(session.staged, at) : (cue ?? after(session.staged, at));
    const performance = performanceOf(at, undefined, next);
    const passage = blank(outlineOf(performance));
    const startTick = passage.bars[startBar].at;
    const made: Take = { kind: "pass", at, next, pass: performance.pass, passage, before, startTick, startTime: 0, heard: startBar ? startTick : -Infinity, isWritten: false };
    compose(made, performance, startTick);
    return made;
  }

  const saidIn = ({ before, passage }: Take) => remembered(before, passage);
  const forget = () => {
    coming?.drop?.();
    coming = undefined;
  };

  function prepare() {
    if (coming || !take?.isWritten || !take.next || !passOf(take.next)!.bars.length) return;
    coming = written(take.next, saidIn(take));
  }

  function count(next: Position, startTime: number) {
    take = { kind: "count", next, passage: blank(countIn(session.staged.chart, session, passOf(next)!)), before: [], startTick: 0, startTime, heard: -Infinity, isWritten: true };
    cued(next);
  }

  function play(at: Position, startTime: number) {
    if (!passOf(at)!.bars.length) return ring(at, startTime);
    const before = take ? saidIn(take) : [];
    take = Object.assign(coming && isAt(coming.at, at) ? coming : written(at, before), { startTime });
    coming = undefined;
    if (isAt(cue, at)) cue = undefined;
    sounded = take.pass;
    prepare();
  }

  function ring(at: Position | undefined, startTime: number) {
    forget();
    take = { kind: "ring", at, next: cue ?? (at && after(session.staged, at)), passage: ringing(session.staged.chart, sounded, session, take?.passage), before: take ? saidIn(take) : [], startTick: 0, startTime, heard: -Infinity, isWritten: true };
    const pass = passOf(at) ?? sounded;
    if (pass) marks.push({ spot: { pass, index: pass.bars.length }, time: startTime });
    prepare();
  }

  function schedule() {
    const horizon = output.context.currentTime + AHEAD;
    while (take) {
      const { passage, heard, pass } = take;
      const until = tickAt(take, horizon);
      const due = <T extends { at: number }>(notes: T[]) => notes.filter(({ at }) => at >= heard && at < until);
      const placed = (part: Part, at: number) => timeOf(take!, at) - (session.tastes[part].lean - 0.5) * LEAN;
      for (const pluck of due(plucksOf(passage))) output.engine.bass(pluck, placed("bass", pluck.at), perTick());
      for (const hit of due(passage.drums)) output.engine.drum(hit, placed("drums", hit.at), perTick());
      if (session.melody) for (const note of due(passage.melody)) output.engine.tone({ midi: note.midi, gain: 1 }, timeOf(take, note.at), note.ticks * perTick());
      if (pass) for (const each of due(passage.bars)) marks.push({ spot: { pass, index: passage.bars.indexOf(each) }, time: timeOf(take, each.at) });
      take.heard = Math.max(heard, until);
      if (until <= passage.ticks) return;
      const { kind, next } = take;
      const startTime = timeOf(take, passage.ticks);
      if (next) play(next, startTime);
      else if (kind === "ring") return stop();
      else ring(undefined, startTime);
    }
  }

  function follow() {
    const now = output.context.currentTime - (output.context.outputLatency || 0);
    const passed = marks.filter(({ time }) => time <= now);
    if (passed.length) {
      marks = marks.filter(({ time }) => time > now);
      latest = passed.at(-1)!.spot;
      spot(latest);
      cued(cue);
    }
    frame = requestAnimationFrame(follow);
  }

  function stop() {
    run++;
    clearInterval(timer);
    clearTimeout(settling);
    cancelAnimationFrame(frame);
    take?.drop?.();
    forget();
    take = undefined;
    sounded = undefined;
    latest = undefined;
    marks = [];
    setCue(undefined);
    output?.engine.silence();
    state("stopped");
    spot(undefined);
  }

  async function start(next: Session, { block, bar }: Start = {}) {
    output = openOutput();
    const { context } = output;
    session = next;
    const attempt = ++run;
    void context.resume();
    applyVolumes();
    state("loading");
    try {
      [composer] = await Promise.all([openComposer(), load()]);
    } catch (error) {
      if (attempt === run) stop();
      throw error;
    }
    if (attempt !== run) return;
    seed = newSeed();
    score = scoreOf(session);
    const passes = session.staged.blocks.map((_, index) => passAt(session.staged, { block: index, time: 1 }));
    const from = bar === undefined ? undefined : passes.find(({ bars }) => bars.includes(bar));
    const first = from?.at ?? (block === undefined ? opening(session.staged)! : { block, time: 1 });
    if (passOf(first)!.bars.length) {
      coming = written(first, [], from?.bars.indexOf(bar!));
      await new Promise<void>((resolve) => (coming!.opens = resolve));
      if (attempt !== run) return;
    }
    if (from) play(first, context.currentTime + 0.12);
    else count(first, context.currentTime + 0.2);
    state("playing");
    schedule();
    timer = window.setInterval(schedule, PULSE);
    follow();
  }

  const applyVolumes = () => PARTS.forEach((part) => output.engine.volume(part, session.volumes[part]));

  async function change(next: Session) {
    if (!take) return void (session = next);
    const { heard, startTime } = take;
    if (next.tempo !== session.tempo) {
      const time = Math.max(startTime, timeOf(take, heard));
      Object.assign(take, { startTick: tickAt(take, time), startTime: time });
    }
    const before = session.staged.blocks;
    const relocated = (at: Position | undefined) => at && moved(before, next.staged.blocks, at);
    session = next;
    Object.assign(take, { at: relocated(take.at), next: relocated(take.next) });
    if (cue) setCue(relocated(cue));
    relabel(relocated(latest?.pass.at));
    applyVolumes();
    const attempt = run;
    await load();
    if (attempt !== run) return;
    clearTimeout(settling);
    settling = window.setTimeout(() => scoreOf(session) !== score && rewrite(), SETTLE);
  }

  const boundary = ({ passage, heard }: Take) => passage.bars.findIndex(({ at }) => at >= heard);

  function rewrite() {
    if (!take) return;
    score = scoreOf(session);
    forget();
    const bar = take.kind === "pass" ? boundary(take) : -1;
    take.next = cue ?? (take.kind === "count" ? opening(session.staged) : take.at && after(session.staged, take.at));
    if (bar < 0) return prepare();
    const performance = performanceOf(take.at!, take.stop, take.next);
    const from = take.passage.bars[bar].at;
    const outline = outlineOf(performance);
    take.pass = sounded = performance.pass;
    take.passage = rewritten(take.passage, { ...outline, ticks: Math.max(outline.ticks, from) }, from);
    compose(take, performance, from);
  }

  function jump(to: Position) {
    if (!take) return;
    const isAgain = isAt(cue, to);
    setCue(to);
    if (take.kind === "pass") {
      const next = boundary(take);
      const { sections, bars } = take.pass!;
      const sectionEnd = sections.map(({ from, bars }) => from + bars).find((end) => end >= next) ?? bars.length;
      take.stop = next < 0 ? take.stop : Math.max(1, isAgain ? next : sectionEnd);
    }
    rewrite();
    relabel();
  }

  function stay() {
    if (!take || !cue) return;
    setCue(undefined);
    take.stop = undefined;
    rewrite();
    relabel();
  }

  return { start, change, stop, jump, stay, isPlaying: () => take !== undefined };
}

export type Player = ReturnType<typeof createPlayer>;
