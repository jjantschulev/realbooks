import type { Chart } from "../music/chart.ts";
import { TICKS } from "../music/duration.ts";
import { chorus, countIn, ending, splice, type Passage } from "./arrange.ts";
import type { Groove } from "./grooves.ts";
import { createSampler, soundFiles, type BassSound, type Part, type Sampler } from "./sampler.ts";

export type Session = { chart: Chart; groove: Groove; tempo: number; adventure: number; choruses: number; bass: BassSound; volumes: Record<Part, number> };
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

const AHEAD = 0.45;
const PULSE = 60;

type Take = { passage: Passage; number: number; last: boolean; ends: boolean; startTick: number; startTime: number; bass: number; drums: number; bars: number };

export function createPlayer({ state, bar }: PlayerEvents) {
  let output: Output;
  let session: Session;
  let seed = 0;
  let take: Take | undefined;
  let timer = 0;
  let frame = 0;
  let run = 0;
  let marks: { bar: number | undefined; chorus: number; time: number }[] = [];

  const perTick = () => 60 / session.tempo / TICKS;
  const timeOf = ({ startTick, startTime }: Take, tick: number) => startTime + (tick - startTick) * perTick();
  const load = () => output.sampler.load(soundFiles(session.groove, session.bass));

  function passageFor(number: number, last: boolean): Passage {
    if (number === 0) return countIn(session.chart);
    return chorus(session.chart, session, seed, { number, last });
  }

  function begin(number: number, startTime: number) {
    const ends = take?.last === true;
    const last = !ends && number > 0 && number >= session.choruses;
    take = { number, last, ends, passage: ends ? ending(session.chart) : passageFor(number, last), startTick: 0, startTime, bass: 0, drums: 0, bars: 0 };
    if (ends) marks.push({ bar: undefined, chorus: number, time: startTime });
  }

  function schedule() {
    const horizon = output.context.currentTime + AHEAD;
    while (take) {
      const { passage } = take;
      for (; take.bass < passage.bass.length && timeOf(take, passage.bass[take.bass].at) < horizon; take.bass++) {
        const note = passage.bass[take.bass];
        output.sampler.bass(note, session.bass, timeOf(take, note.at), note.ticks * perTick());
      }
      for (; take.drums < passage.drums.length && timeOf(take, passage.drums[take.drums].at) < horizon; take.drums++) output.sampler.drum(passage.drums[take.drums], timeOf(take, passage.drums[take.drums].at));
      for (; take.bars < passage.bars.length && timeOf(take, passage.bars[take.bars].at) < horizon; take.bars++) {
        const { bar, at } = passage.bars[take.bars];
        marks.push({ bar, chorus: take.number, time: timeOf(take, at) });
      }
      const end = timeOf(take, passage.ticks);
      if (end >= horizon) return;
      if (take.ends) return stop();
      begin(take.number + 1, end);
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
    cancelAnimationFrame(frame);
    take = undefined;
    marks = [];
    output?.sampler.silence();
    state("stopped");
    bar(undefined, 0);
  }

  async function start(next: Session) {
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
    seed = Math.floor(Math.random() * 1e9);
    take = undefined;
    begin(0, context.currentTime + 0.4);
    state("playing");
    schedule();
    timer = window.setInterval(schedule, PULSE);
    follow();
  }

  const applyVolumes = () => (["bass", "drums"] as Part[]).forEach((part) => output.sampler.volume(part, session.volumes[part]));

  async function change(next: Session) {
    const before = session;
    if (!take) return void (session = next);
    const horizon = output.context.currentTime + AHEAD;
    if (next.tempo !== before.tempo && horizon > take.startTime) Object.assign(take, { startTick: take.startTick + (horizon - take.startTime) / perTick(), startTime: horizon });
    session = next;
    applyVolumes();
    await load();
    if (next.chart !== before.chart || next.groove !== before.groove || next.adventure !== before.adventure) rewrite();
  }

  function rewrite() {
    if (!take || take.ends || take.number === 0) return;
    const { passage } = take;
    const from = (passage.bars[take.bars]?.at ?? passage.ticks) - 1;
    take.passage = splice(passage, passageFor(take.number, take.last), from);
  }

  return { start, change, stop, isPlaying: () => take !== undefined };
}

export type Player = ReturnType<typeof createPlayer>;
