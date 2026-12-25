import { after, cropped, moved, opening, passAt, type Pass, type Position, type Staged } from "../music/arrangement.ts";
import { TICKS } from "../music/duration.ts";
import { createEngine, type Engine } from "../sound/engine.ts";
import { fingers, type Pluck } from "../sound/fingers.ts";
import { countIn, OPEN, perform, ringing, splice, type Carry, type Passage, type Style } from "./arrange.ts";
import type { BassSound } from "./basses.ts";
import { PARTS, type Part } from "./taste.ts";

export type Session = Style & { staged: Staged; bass: BassSound; volumes: Record<Part, number>; melody?: boolean };
export type PlayerState = "stopped" | "loading" | "playing";
export type Spot = { pass: Pass; index: number };
export type PlayerEvents = { state: (state: PlayerState) => void; spot: (spot: Spot | undefined) => void; cued: (cue: Position | undefined) => void };
export type Start = { block?: number; bar?: number };

type Output = { context: AudioContext; engine: Engine };
let shared: Output | undefined;

function openOutput(): Output {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = "playback";
  const context = new AudioContext({ latencyHint: "playback" });
  return { context, engine: createEngine(context) };
}

const STAGGER = 0.012;
export function sound(midis: number[]) {
  const { context, engine } = (shared ??= openOutput());
  void context.resume();
  midis.forEach((midi, at) => engine.tone({ midi, gain: midis.length > 1 ? 0.55 : 1 }, context.currentTime + at * STAGGER, 0.9));
}

const AHEAD = 0.45;
const PULSE = 60;
const SETTLE = 120;
const LEAN = 0.03;
const MARGIN = TICKS / 16;

const written = ({ staged: { chart, blocks }, groove, kit, swing, tastes }: Session) => JSON.stringify([chart, blocks, groove.id, kit.hands, swing, { ...tastes.bass, lean: 0 }, { ...tastes.drums, lean: 0 }]);
const newSeed = () => Math.floor(Math.random() * 1e9);

type Take = { kind: "count" | "pass" | "ring"; at?: Position; stop?: number; next?: Position; pass?: Pass; passage: Passage; before: Carry; after: Carry; startTick: number; startTime: number; heard: number };
type Hand = Parameters<typeof perform>[4];

export function createPlayer({ state, spot, cued }: PlayerEvents) {
  let output: Output;
  let session: Session;
  let seed = 0;
  let score = "";
  let take: Take | undefined;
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

  function count(next: Position, startTime: number) {
    score = written(session);
    take = { kind: "count", next, passage: countIn(session.staged.chart, session, passOf(next)!), before: OPEN, after: OPEN, startTick: 0, startTime, heard: -Infinity };
    cued(next);
  }

  function arranged(at: Position, stop: number | undefined, carry: Carry, hand?: Hand) {
    const full = passAt(session.staged, at);
    const pass = stop === undefined ? full : cropped(full, stop);
    const next = cue ?? after(session.staged, at);
    return { pass, next, made: perform(session.staged.chart, session, seed, { pass, next: passOf(next), carry }, hand) };
  }

  function play(at: Position, startTime: number, startBar = 0) {
    if (isAt(cue, at)) cue = undefined;
    if (!passOf(at)!.bars.length) return ring(at, startTime);
    score = written(session);
    const before = take?.after ?? OPEN;
    const { pass, next, made } = arranged(at, undefined, before);
    const startTick = made.passage.bars[startBar].at;
    take = { kind: "pass", at, next, pass, passage: made.passage, before, after: made.carry, startTick, startTime, heard: startBar ? startTick : -Infinity };
    sounded = pass;
  }

  function ring(at: Position | undefined, startTime: number) {
    const before = take?.after ?? OPEN;
    take = { kind: "ring", at, next: cue ?? (at && after(session.staged, at)), passage: ringing(session.staged.chart, sounded, session, before), before, after: before, startTick: 0, startTime, heard: -Infinity };
    const pass = passOf(at) ?? sounded;
    if (pass) marks.push({ spot: { pass, index: pass.bars.length }, time: startTime });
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
    output = shared ??= openOutput();
    const { context } = output;
    session = next;
    const attempt = ++run;
    void context.resume();
    applyVolumes();
    state("loading");
    try {
      await load();
    } catch (error) {
      if (attempt === run) stop();
      throw error;
    }
    if (attempt !== run) return;
    seed = newSeed();
    take = undefined;
    const passes = session.staged.blocks.map((_, index) => passAt(session.staged, { block: index, time: 1 }));
    const from = bar === undefined ? undefined : passes.find(({ bars }) => bars.includes(bar));
    if (from) play(from.at, context.currentTime + 0.12, from.bars.indexOf(bar!));
    else count(block === undefined ? opening(session.staged)! : { block, time: 1 }, context.currentTime + 0.4);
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
    settling = window.setTimeout(() => written(session) !== score && rewrite(), SETTLE);
  }

  const boundary = ({ passage, heard }: Take) => passage.bars.findIndex(({ at }) => at >= heard);

  function rewrite() {
    if (!take) return;
    score = written(session);
    if (take.kind === "count") return void (take.next = cue ?? opening(session.staged));
    if (take.kind === "ring" || !take.at) return void (take.next = cue);
    const { passage, before, at, stop } = take;
    const bar = boundary(take);
    if (bar < 0) return void (take.next = cue ?? after(session.staged, at));
    const from = passage.bars[bar].at;
    const played = passage.bass.filter(({ at }) => at < from - MARGIN).slice(-2).map(({ midi }) => midi);
    const goal = passage.bass.find(({ at }) => Math.abs(at - from) < MARGIN)?.midi;
    const [first, second] = played.length === 2 ? played : before.bass.pitches;
    const { pass, next, made } = arranged(at, stop, before, { from, bass: { pitches: [first, second], goal } });
    sounded = pass;
    const spliced = splice(passage, made.passage, from - MARGIN);
    Object.assign(take, { pass, next, passage: { ...spliced, ticks: Math.max(spliced.ticks, from) }, after: made.carry });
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
