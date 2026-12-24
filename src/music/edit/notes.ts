import { eventsIn, isNote, lengthOf, meters, type Chart, type Event, type Note } from "../chart.ts";
import { parseDuration, squeezed, ticksOf, tupletGroups, type Tuplet } from "../duration.ts";
import { emptyBar, grown, isPast, moved, withBar, type Place, type Written } from "./place.ts";
import { restsBetween, spelled, tupletRests, tupletToken } from "./lengths.ts";
import { tidy } from "./tidy.ts";

type Range = { from: number; to: number };
type Group = Range & { count: Tuplet };
export type Sound = Range & { index: number; event: Event; tuplet?: Group };
export type Pitched = Omit<Note, "duration" | "tie">;

export function soundsIn(notes: Event[]): Sound[] {
  let at = 0;
  const sounds: Sound[] = notes.map((event, index) => {
    const from = at;
    at += lengthOf([event]);
    return { index, from, to: at, event };
  });
  for (const { count, members } of tupletGroups(notes.map(({ duration }) => duration))) {
    const tuplet = { count, from: sounds[members[0]].from, to: sounds[members.at(-1)!].to };
    for (const index of members) sounds[index].tuplet = tuplet;
  }
  return sounds;
}

export const soundAt = (chart: Chart, { bar, tick }: Place) => soundsIn(chart.bars[bar]?.notes ?? []).find(({ from, to }) => from <= tick && tick < to);

export function noteAt(chart: Chart, place: Place): Note | undefined {
  const sound = soundAt(chart, place);
  return sound?.from === place.tick && isNote(sound.event) ? sound.event : undefined;
}

export function noteBefore(chart: Chart, { bar, tick }: Place): Place | undefined {
  for (let at = Math.min(bar, chart.bars.length - 1); at >= 0; at--) {
    const found = soundsIn(chart.bars[at].notes ?? []).findLast(({ from, event }) => isNote(event) && (at < bar || from < tick));
    if (found) return { bar: at, tick: found.from };
  }
  return undefined;
}

const joined = (...parts: (Event[] | undefined)[]) => (parts.includes(undefined) ? undefined : (parts.flat() as Event[]));

function voiced(event: Event, tokens: string[] | undefined): Event[] | undefined {
  if (!isNote(event)) return tokens?.map((duration) => ({ rest: true, duration }));
  const { tie, ...first } = event;
  return tokens?.map((duration, at) => ({ ...(at ? { pitch: event.pitch } : first), duration, ...(at < tokens.length - 1 && { tie: true as const }) }));
}

function withPlainRests(notes: Event[], time: string): Event[] | undefined {
  const result: Event[] = [];
  let open: Range | undefined;
  const close = () => {
    const rests = open && restsBetween(open.from, open.to, time);
    if (open && !rests) return false;
    result.push(...(rests ?? []));
    open = undefined;
    return true;
  };
  for (const { event, from, to, tuplet } of soundsIn(notes)) {
    if (!isNote(event) && !tuplet) {
      open = { from: open?.from ?? from, to };
      continue;
    }
    if (!close()) return undefined;
    result.push(event);
  }
  return close() ? result : undefined;
}

function overwrite(notes: Event[], time: string, { from, to }: Range, made: Event[], within?: Group): Event[] | undefined {
  const sounds = soundsIn(notes);
  const ends = sounds.filter((sound) => sound.from < to && sound.to > to).map((sound) => (within ? sound.to : Math.max(sound.to, sound.tuplet?.to ?? 0)));
  const stop = Math.max(to, ...ends);
  const cut = sounds.find((sound) => sound.from < from && sound.to > from);
  const shortened = !cut ? [] : isNote(cut.event) || within ? voiced(cut.event, spelled(from - cut.from, within?.count)) : restsBetween(cut.from, from, time);
  const rest = stop === to ? [] : within ? tupletRests(within.count, stop - to) : restsBetween(to, stop, time);
  const before = sounds.filter((sound) => sound.to <= from).map(({ event }) => event);
  const after = sounds.filter((sound) => sound.from >= stop).map(({ event }) => event);
  const written = joined(before, shortened, made, rest, after);
  return written && withPlainRests(written, time);
}

const notesOf = (chart: Chart, bar: number) => chart.bars[bar].notes ?? emptyBar(meters(chart)[bar].time);

const put = (chart: Chart, bar: number, notes: Event[] | undefined): Chart | undefined => notes && withBar(chart, bar, { ...chart.bars[bar], notes });

function writeInTuplet(chart: Chart, { bar, tick }: Place, tuplet: Group, note: Pitched | undefined, ticks: number): Written | undefined {
  const size = tupletToken(tuplet.count, Math.min(ticks, tuplet.to - tick));
  if (!size) return undefined;
  const event: Event = note ? { ...note, duration: size.token } : { rest: true, duration: size.token };
  const written = put(chart, bar, overwrite(notesOf(chart, bar), meters(chart)[bar].time, { from: tick, to: tick + size.ticks }, [event], tuplet));
  return written && { chart: written, next: moved(written, { bar, tick }, size.ticks) };
}

function openTuplet(chart: Chart, { bar, tick }: Place, note: Pitched | undefined, duration: string, count: Tuplet): Written | undefined {
  const { time, ticks: room } = meters(chart)[bar];
  const ticks = ticksOf(duration);
  if (tick + ticks * count > room) return undefined;
  const event: Event = note ? { ...note, duration } : { rest: true, duration };
  const written = put(chart, bar, overwrite(notesOf(chart, bar), time, { from: tick, to: tick + ticks * count }, [event, ...tupletRests(count, ticks * (count - 1), ticks)!]));
  return written && { chart: written, next: moved(written, { bar, tick }, ticks) };
}

function writePlain(chart: Chart, place: Place, note: Pitched | undefined, duration: string, ticks: number): Written | undefined {
  let written: Chart | undefined = chart;
  let at = place;
  let left = ticks;
  while (left > 0) {
    written = grown(written, at.bar + 1);
    const { time, ticks: room } = meters(written)[at.bar];
    const part = Math.min(left, room - at.tick);
    const tokens = part === ticks ? [duration] : spelled(part);
    const events = note ? voiced({ ...note, duration }, tokens) : restsBetween(at.tick, at.tick + part, time);
    left -= part;
    const last = events?.at(-1);
    if (left > 0 && last && isNote(last)) events![events!.length - 1] = { ...last, tie: true };
    written = events && put(written, at.bar, overwrite(notesOf(written, at.bar), time, { from: at.tick, to: at.tick + part }, events));
    if (!written) return undefined;
    at = moved(written, at, part);
  }
  return { chart: written, next: at };
}

export function writeNote(chart: Chart, place: Place, note: Pitched | undefined, duration: string): Written | undefined {
  const ready = grown(chart, place.bar + 1);
  const { tuplet: asked } = parseDuration(duration)!;
  const tuplet = soundAt(ready, place)?.tuplet;
  const plain = asked ? duration.slice(0, -1) : duration;
  const inside = tuplet && (asked === tuplet.count || place.tick > tuplet.from);
  const written = inside
    ? writeInTuplet(ready, place, tuplet, note, squeezed(ticksOf(plain), tuplet.count))
    : (asked && openTuplet(ready, place, note, duration, asked)) || writePlain(ready, place, note, plain, ticksOf(plain));
  return written && { ...written, chart: tidy(written.chart) };
}

export function holdOn(chart: Chart, place: Place, duration: string): Written | undefined {
  const from = noteBefore(chart, place);
  const sound = from && soundAt(chart, from);
  if (!from || !sound || !isNote(sound.event)) return undefined;
  const end = moved(chart, from, sound.to - sound.from);
  if (end.bar !== place.bar || end.tick !== place.tick) return undefined;
  const written = writeNote(chart, place, { pitch: sound.event.pitch }, duration);
  return written && { ...written, chart: tidy(withTie(written.chart, from, true)) };
}

function withTie(chart: Chart, place: Place, on: boolean): Chart {
  const { index } = soundAt(chart, place)!;
  const notes = chart.bars[place.bar].notes!.map((event, at) => {
    if (at !== index || !isNote(event)) return event;
    const { tie, ...open } = event;
    return on ? { ...open, tie: true as const } : open;
  });
  return withBar(chart, place.bar, { ...chart.bars[place.bar], notes });
}

export function toggleTie(chart: Chart, place: Place): Chart {
  const note = noteAt(chart, place);
  return note ? tidy(withTie(chart, place, !note.tie)) : chart;
}

export const canTie = (chart: Chart, place: Place) => noteAt(chart, place)?.tie === true || noteAt(toggleTie(chart, place), place)?.tie === true;

function tiedWith(chart: Chart, place: Place): Set<string> {
  const events = eventsIn(chart);
  const { index } = soundAt(chart, place)!;
  const here = events.findIndex((each) => each.bar === place.bar && each.index === index);
  const holds = (at: number) => {
    const [one, two] = [events[at]?.event, events[at + 1]?.event];
    return one && two && isNote(one) && isNote(two) && one.tie === true && one.pitch === two.pitch;
  };
  let [first, last] = [here, here];
  while (holds(first - 1)) first--;
  while (holds(last)) last++;
  return new Set(events.slice(first, last + 1).map(({ bar, index: at }) => `${bar}:${at}`));
}

export function repitch(chart: Chart, place: Place, pitch: string): Chart {
  if (!noteAt(chart, place)) return chart;
  const chain = tiedWith(chart, place);
  const bars = chart.bars.map((bar, index) =>
    bar.notes ? { ...bar, notes: bar.notes.map((event, at) => (isNote(event) && chain.has(`${index}:${at}`) ? { ...event, pitch } : event)) } : bar,
  );
  return tidy({ ...chart, bars });
}

export function resize(chart: Chart, place: Place, duration: string): Chart | undefined {
  const sound = soundAt(chart, place);
  if (!sound || sound.from !== place.tick) return undefined;
  if (!isNote(sound.event)) return writeNote(chart, place, undefined, duration)?.chart;
  const { duration: _, tie, ...note } = sound.event;
  return writeNote(chart, place, note, duration)?.chart;
}

export function eraseNote(chart: Chart, place: Place): Chart {
  const sound = soundAt(chart, place);
  if (!sound || sound.from !== place.tick) return chart;
  const { bar } = place;
  const notes = chart.bars[bar].notes!;
  const { time } = meters(chart)[bar];
  const { from, to, tuplet } = sound;
  const isAlone = notes.every((event, index) => index === sound.index || !isNote(event));
  if (isAlone && !chart.bars[bar].pickup) {
    const { notes: _, ...blank } = chart.bars[bar];
    return tidy(withBar(chart, bar, blank));
  }
  const goes = tuplet && soundsIn(notes).every((each) => each.index === sound.index || each.tuplet?.from !== tuplet.from || !isNote(each.event));
  const gap = goes ? tuplet : { from, to };
  const filled = tuplet && !goes ? tupletRests(tuplet.count, to - from) : restsBetween(gap.from, gap.to, time);
  const written = filled && put(chart, bar, overwrite(notes, time, gap, filled, goes ? undefined : tuplet));
  return written ? tidy(written) : chart;
}
