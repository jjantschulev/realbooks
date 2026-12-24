import { inBeat } from "./clock.ts";
import { converse } from "./comping.ts";
import { arriving, departing, fillFor, isLoud, landingAfter, leavesOneEmpty, restBetweenCrashes, type Fill, type Landing } from "./fills.ts";
import { phrasesOf } from "./form.ts";
import type { FeltCell, Groove } from "./grooves.ts";
import type { Hands } from "./kits.ts";
import { beginning, type Hit, type Phrase, type Voice } from "./phrases.ts";
import { clamp, mix, pick, type Random } from "./random.ts";
import { soloBars } from "./solo.ts";
import { isRideOnly, keepTime } from "./time.ts";

export type DrumHit = { at: number; voice: Voice; gain: number };
export type DrumTaste = { out: number; energy: number; fills: number; comping: number; ride: number; kick: number };
export type DrumOptions = { groove: Groove; hands: Hands; taste: DrumTaste; swing: number; bpm: number; closing: boolean; dice: (...keys: number[]) => Random; take: Random };
export type DrumCarry = { landing: Landing; fills: string[]; rest: number };
export const FRESH: DrumCarry = { landing: "none", fills: [], rest: 99 };

const RIGHT: Voice[] = ["crash", "bell", "ride", "open", "hat"];
const LEFT: Voice[] = ["snare", "cross", "high", "floor", "ghost"];
const SWEEPS: Voice[] = ["sweep", "swish"];
const STROKE = 0.08;

const isOneHanded = (hits: Hit[]) => hits.every(({ voice }) => voice !== "high" && voice !== "floor" && voice !== "crash") && hits.filter(({ voice }) => voice !== "kick").length <= 4;

const MOMENT = 0.06;

const momentsOf = (hits: Hit[]) =>
  hits.toSorted((a, b) => a.beat - b.beat).reduce<Hit[][]>((moments, hit) => (hit.beat - (moments.at(-1)?.[0].beat ?? -1) < MOMENT ? moments.at(-1)!.push(hit) : moments.push([hit]), moments), []);

function playable(hits: Hit[]): Hit[] {
  return momentsOf(hits).flatMap((together) => {
    const loudest = (voices: Voice[], count: number) => voices.flatMap((voice) => together.filter((hit) => hit.voice === voice).sort((a, b) => b.gain - a.gain).slice(0, 1)).slice(0, count);
    const right = loudest(RIGHT, 1);
    const isHat = right.some(({ voice }) => voice === "hat" || voice === "open");
    const rest = [...new Set(together.map(({ voice }) => voice))].filter((voice) => !RIGHT.includes(voice) && !LEFT.includes(voice) && !(voice === "chick" && isHat));
    return [...right, ...loudest(LEFT, right.length ? 1 : 2), ...loudest(rest, rest.length)];
  });
}

function feetOf(cell: FeltCell, { taste, bpm }: DrumOptions, isFeathered: boolean, random: Random): Hit[] {
  const { beats } = cell;
  const foot = (voice: Voice, gain: number, ...at: number[]) => at.filter((beat) => beat < beats).map((beat): Hit => ({ voice, beat, gain }));
  const backbeat = foot("chick", 0.76, 1, 3);
  const loose = random() < 0.25 * taste.ride ** 2;
  const chicks = !loose ? backbeat : pick([[...backbeat, ...foot("chick", 0.5, 3.5)], foot("chick", 0.6, 0, 1, 2, 3), foot("chick", 0.66, 1, 2.5, 3)], () => 1, random);
  const feathers = !isFeathered || bpm > 260 ? [] : foot("kick", 0.13, ...(bpm < 200 ? [0, 1, 2, 3] : [0, 2]));
  return [...chicks, ...feathers];
}

type Shape = "backbeat" | "flat" | "strong";
const LEAN: Record<Shape, [number, number]> = { backbeat: [1, 1], flat: [1.12, 0.9], strong: [1.24, 0.8] };
const LATE: Partial<Record<Voice, number>> = { chick: -8, snare: 3, ghost: 3, cross: 2 };

function humanise(take: Random, bpm: number) {
  const [slow, slower] = [take() * 6.28, take() * 6.28];
  const drift = (bar: number) => 2.6 * Math.sin(bar / 1.3 + slow) + 1.8 * Math.sin(bar / 2.9 + slower);
  const beat = 60000 / bpm;
  return (voice: Voice, bar: number, random: Random) => (drift(bar) + (LATE[voice] ?? 0) + (random() + random() - 1) * 4) / beat;
}

const HIT_ONE: Hit = { voice: "kick", beat: 0, gain: 0.4 };

const turnsOf = (cells: FeltCell[]) => cells.reduce<FeltCell[][]>((turns, cell) => (turns.at(-1)?.[0].by === cell.by ? turns.at(-1)!.push(cell) : turns.push([cell]), turns), []);

export function drumPart(cells: FeltCell[], carry: DrumCarry, options: DrumOptions): { hits: DrumHit[]; carry: DrumCarry } {
  const { groove, hands, taste, swing, bpm, closing, dice, take } = options;
  const phrases = phrasesOf(cells);
  const isFeathered = take() < 0.95 - 0.7 * taste.kick;
  const shape = pick<Shape>(["backbeat", "flat", "strong"], (each) => ({ backbeat: 70, flat: 20, strong: 10 })[each], take);
  const lateness = humanise(take, bpm);
  const bars: Hit[][] = cells.map(() => []);
  const fills: (Fill & { from: number })[] = [];
  let { landing, rest } = carry;
  let recent = carry.fills;
  let line: Phrase | undefined;

  phrases.forEach((phrase, number) => {
    const { arc, by } = phrase[0];
    const level = clamp(taste.energy + 0.3 * (arc - 0.4) + 0.08 * (phrases.length > 1 ? number / (phrases.length - 1) - 0.5 : 0));
    const wanted = { out: taste.out, energy: level };
    const activity = clamp(taste.comping * (0.55 + 0.75 * arc)) * (hands === "brushes" ? 0.6 : 1) * (by === "bass" ? 0.25 : 1);
    const said = converse(phrase, dice(number, 12), { hands, wanted, activity, bpm });
    const isBusy = (cell: FeltCell) => said[phrase.indexOf(cell)].length > 2;
    const kept = keepTime(phrase, line, dice(number, 11), { hands, wanted, loose: taste.ride, bpm, isBusy });
    line = kept.at(-1)!.phrase;

    phrase.forEach((cell, at) => {
      const random = dice(cell.index, 13);
      const { beats, closes } = cell;
      const feet = isRideOnly(kept[at].phrase) ? feetOf(cell, options, isFeathered, random) : [];
      const kicks = said[at].filter(({ voice }) => voice === "kick").map(({ beat }) => Math.floor(beat));
      const time = beginning(kept[at].hits, beats).map((hit) => (hit.voice !== "ride" || !groove.swings || hit.beat % 1 ? hit : { ...hit, gain: hit.gain * LEAN[shape][hit.beat % 2] }));
      const steady = [...time, ...feet.filter(({ voice, beat }) => voice !== "kick" || !kicks.includes(beat))].filter(({ voice, beat }) => !(beat === 0 && leavesOneEmpty(landing) && voice === "kick"));
      const foot = (gain: number) => gain * mix(0.65, 1.3, taste.kick);
      const weighed = (hits: Hit[]) => hits.map((hit) => ({ ...hit, gain: hit.voice === "kick" && hit.gain > 0.18 ? foot(hit.gain) : hit.gain }));
      bars[cell.index] = [...arriving(landing), ...weighed([...steady, ...said[at].filter(({ beat }) => beat > 0 || !leavesOneEmpty(landing))])];
      landing = "none";
      rest++;

      const isLast = closing && cell.index === cells.length - 1;
      const fill = fillFor(cell, recent, random, { hands, wanted, amount: taste.fills, bpm });
      if (fill) {
        recent = [...recent, fill.id].slice(-4);
        fills.push({ ...fill, from: cell.index - fill.bars.length + 1 });
        const crashes = fill.bars.flat().some(({ voice }) => voice === "crash");
        if (closes !== "four" && !crashes && !isLast) landing = landingAfter(hands === "brushes" ? "soft" : groove.landings, rest >= restBetweenCrashes(wanted), wanted, random);
        if (isLoud(landing) || crashes) rest = 0;
        fills.at(-1)!.bars.at(-1)!.push(...departing(landing, beats));
      }
    });
  });

  for (const { bars: played, from } of fills) {
    if (from < 0) continue;
    const strokes = played.flat();
    const goesOn = (voice: Voice) => voice === "chick" || (isOneHanded(strokes) && (SWEEPS.includes(voice) || RIGHT.includes(voice)));
    const opening = Math.min(...played[0].map(({ beat }) => beat));
    played.forEach((hits, bar) => {
      const start = bar ? 0 : opening;
      const room = (STROKE * bpm) / 60;
      const before = bars[from + bar].filter(({ voice, beat }) => goesOn(voice) || beat < (LEFT.includes(voice) ? start - room : start));
      bars[from + bar] = [...before, ...hits];
    });
  }

  const style = hands === "brushes" || groove.landings === "soft" ? "soft" : "crash";
  for (const turn of turnsOf(cells)) {
    if (turn[0].by !== "drums") continue;
    soloBars(turn, dice(turn[0].index, 15), { groove, hands, bpm, energy: clamp(taste.energy + 0.35), out: taste.out }).forEach((hits, at) => (bars[turn[at].index] = [...(at ? [] : [HIT_ONE]), ...hits]));
    const next = turn.at(-1)!.index + 1;
    if (next < cells.length) bars[next] = [...arriving(style), ...bars[next].filter(({ beat }) => beat > 0)];
    else landing = closing ? "none" : style;
  }

  const loudnessOf = ({ arc, by }: FeltCell) => mix(0.74, 1.12, clamp(taste.energy + 0.25 * (arc - 0.4))) * (by === "bass" ? 0.7 : 1);
  const hits = cells.flatMap((cell): DrumHit[] => {
    const random = dice(cell.index, 14);
    const loudness = loudnessOf(cell);
    return playable(bars[cell.index].map((hit) => ({ ...hit, beat: inBeat(hit.beat, swing) }))).map(({ voice, beat, gain }) => ({
      at: Math.max(0, cell.at + (beat + lateness(voice, cell.index + beat / cell.beats, random)) * cell.unit),
      voice,
      gain: Math.min(1.1, gain * loudness * (0.96 + random() * 0.08)),
    }));
  });
  return { hits: hits.sort((a, b) => a.at - b.at), carry: { landing, fills: recent, rest } };
}

