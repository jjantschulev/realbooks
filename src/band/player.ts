import type { Chart } from "../music/chart.ts";
import { TICKS } from "../music/duration.ts";
import { chorus, countIn, ending, OPEN, splice, type Carry, type Passage, type Style } from "./arrange.ts";
import { createSampler, soundFiles, type BassSound, type Sampler } from "./sampler.ts";
import { PARTS, type Part } from "./taste.ts";

export type Session = Style & { chart: Chart; choruses: number; bass: BassSound; volumes: Record<Part, number>; melody?: boolean };
export type PlayerState = "stopped" | "loading" | "playing";
export type PlayerEvents = { state: (state: PlayerState) => void; bar: (bar: number | undefined, chorus: number) => void };

type Output = { context: AudioContext; sampler: Sampler };
let shared: Output | undefined;

function openOutput(): Output {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = "playback";
  const context = new AudioContext({ latencyHint: "playback" });
  return { context, sampler: createSampler(context) };
}

const STAGGER = 0.012;
export function sound(midis: number[]) {
  const { context, sampler } = (shared ??= openOutput());
  void context.resume();
  midis.forEach((midi, at) => sampler.tone({ midi, gain: midis.length > 1 ? 0.55 : 1 }, context.currentTime + at * STAGGER, 0.9));
}

const AHEAD = 0.45;
const PULSE = 60;
const SETTLE = 120;
const LEAN = 0.03;
const MARGIN = TICKS / 16;

const written = ({ chart, groove, kit, swing, tastes }: Session) => JSON.stringify([chart, groove.id, kit.hands, swing, { ...tastes.bass, lean: 0 }, { ...tastes.drums, lean: 0 }]);
const newSeed = () => Math.floor(Math.random() * 1e9);

type Take = { passage: Passage; before: Carry; after: Carry; number: number; last: boolean; ends: boolean; startTick: number; startTime: number; heard: number };

export function createPlayer({ state, bar }: PlayerEvents) {
  let output: Output;
  let session: Session;
  let seed = 0;
  let score = "";
  let take: Take | undefined;
  let timer = 0;
  let settling = 0;
  let frame = 0;
  let run = 0;
  let marks: { bar: number | undefined; chorus: number; time: number }[] = [];

  const perTick = () => 60 / session.tempo / TICKS;
  const timeOf = ({ startTick, startTime }: Take, tick: number) => startTime + (tick - startTick) * perTick();
  const tickAt = ({ startTick, startTime }: Take, time: number) => startTick + (time - startTime) / perTick();
  const load = () => output.sampler.load(soundFiles(session.kit, session.bass));

  function begin(number: number, startTime: number) {
    const before = take?.after ?? OPEN;
    const ends = take?.last === true;
    const last = !ends && number > 0 && number >= session.choruses;
    score = written(session);
    const { passage, carry: after } = ends
      ? { passage: ending(session.chart, session, before), carry: before }
      : number === 0
        ? { passage: countIn(session.chart, session), carry: before }
        : chorus(session.chart, session, seed, { number, last, carry: before });
    take = { number, last, ends, passage, before, after, startTick: 0, startTime, heard: -Infinity };
    if (ends) marks.push({ bar: undefined, chorus: number, time: startTime });
  }

  function beginAt(from: number, startTime: number) {
    begin(1, startTime);
    const startTick = take!.passage.bars.find(({ bar }) => bar === from)?.at ?? 0;
    Object.assign(take!, { startTick, heard: startTick });
  }

  function schedule() {
    const horizon = output.context.currentTime + AHEAD;
    while (take) {
      const { passage, heard, number } = take;
      const until = tickAt(take, horizon);
      const due = <T extends { at: number }>(notes: T[]) => notes.filter(({ at }) => at >= heard && at < until);
      const placed = (part: Part, at: number) => timeOf(take!, at) - (session.tastes[part].lean - 0.5) * LEAN;
      for (const note of due(passage.bass)) output.sampler.bass(note, session.bass, placed("bass", note.at), note.ticks * perTick());
      for (const hit of due(passage.drums)) output.sampler.drum(hit, session.kit, placed("drums", hit.at));
      if (session.melody) for (const note of due(passage.melody)) output.sampler.tone({ midi: note.midi, gain: 1 }, timeOf(take, note.at), note.ticks * perTick());
      for (const { bar, at } of due(passage.bars)) marks.push({ bar, chorus: number, time: timeOf(take, at) });
      take.heard = Math.max(heard, until);
      if (until <= passage.ticks) return;
      if (take.ends) return stop();
      begin(number + 1, timeOf(take, passage.ticks));
    }
  }

  function follow() {
    const now = output.context.currentTime - (output.context.outputLatency || 0);
    const passed = marks.filter(({ time }) => time <= now);
    if (passed.length) {
      marks = marks.filter(({ time }) => time > now);
      const { bar: at, chorus } = passed.at(-1)!;
      bar(at, chorus);
    }
    frame = requestAnimationFrame(follow);
  }

  function stop() {
    run++;
    clearInterval(timer);
    clearTimeout(settling);
    cancelAnimationFrame(frame);
    take = undefined;
    marks = [];
    output?.sampler.silence();
    state("stopped");
    bar(undefined, 0);
  }

  async function start(next: Session, from?: number) {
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
    if (from === undefined || session.chart.bars[from]?.pickup) begin(0, context.currentTime + 0.4);
    else beginAt(from, context.currentTime + 0.12);
    state("playing");
    schedule();
    timer = window.setInterval(schedule, PULSE);
    follow();
  }

  const applyVolumes = () => PARTS.forEach((part) => output.sampler.volume(part, session.volumes[part]));

  async function change(next: Session) {
    if (!take) return void (session = next);
    const { heard, startTime } = take;
    if (next.tempo !== session.tempo) {
      const time = Math.max(startTime, timeOf(take, heard));
      Object.assign(take, { startTick: tickAt(take, time), startTime: time });
    }
    session = next;
    applyVolumes();
    const attempt = run;
    await load();
    if (attempt !== run) return;
    clearTimeout(settling);
    settling = window.setTimeout(() => written(session) !== score && rewrite(), SETTLE);
  }

  function rewrite() {
    if (!take || take.ends || take.number === 0) return;
    const { passage, heard, before, number, last } = take;
    const from = passage.bars.find(({ at }) => at >= heard)?.at;
    if (from === undefined) return;
    const sounded = passage.bass.filter(({ at }) => at < from - MARGIN).slice(-2).map(({ midi }) => midi);
    const goal = passage.bass.find(({ at }) => Math.abs(at - from) < MARGIN)?.midi;
    const [first, second] = sounded.length === 2 ? sounded : before.bass.pitches;
    score = written(session);
    const fresh = chorus(session.chart, session, seed, { number, last, carry: before }, { from, bass: { pitches: [first, second], goal } });
    take.passage = splice(passage, fresh.passage, from - MARGIN);
    take.after = fresh.carry;
  }

  function renew() {
    seed = newSeed();
    rewrite();
  }

  return { start, change, stop, renew, isPlaying: () => take !== undefined };
}

export type Player = ReturnType<typeof createPlayer>;
