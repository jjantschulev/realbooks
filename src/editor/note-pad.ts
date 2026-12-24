import { h, icon } from "../dom";
import { sound } from "../band/player";
import { hasNotes, isNote } from "../music/chart";
import { ticksOf } from "../music/duration";
import { canTie, eraseNote, holdOn, noteAt, noteBefore, repitch, resize, soundAt, toggleTie, writeNote } from "../music/edit/notes";
import { isPast, isSamePlace, moved, type Place } from "../music/edit/place";
import { lettered, pitchFor, respelled, stepped, tonesAround } from "../music/edit/spelling";
import { noteStops, stopAfter, stopAt, stopBefore } from "../music/edit/steps";
import { midiOf, parsePitch } from "../music/pitch";
import { readDraft } from "../sheet/engrave";
import { noteSpot } from "../sheet/system";
import { createCaret } from "./caret";
import { group, key, type MakePad } from "./pad";
import { piano } from "./piano";
import { sign } from "./signs";

const NOTE = /^note (\d+):(\d+)$/;
const VALUES = ["w", "h", "q", "8", "16"] as const;
const NAMES: Record<(typeof VALUES)[number], string> = { w: "Whole note", h: "Half note", q: "Quarter note", "8": "Eighth note", "16": "Sixteenth note" };
const DIGITS: Record<string, (typeof VALUES)[number]> = { "3": "16", "4": "8", "5": "q", "6": "h", "7": "w" };
const MIDDLE = "G4";
const STAFF_STEP = 0.5;

const midi = (pitch: string) => midiOf(parsePitch(pitch));

export const notePad: MakePad = (desk, view) => {
  let value = { base: "q" as (typeof VALUES)[number], end: "" as "" | "." | "t" };
  let opened = false;

  const caret = createCaret(view);
  const picked = h("div", { className: "selection grip" });
  const keyboard = piano(press);

  const place = () => desk.focus.cursor;
  const target = () => (desk.focus.target && noteAt(desk.chart, desk.focus.target) ? desk.focus.target : undefined);
  const isPicked = () => desk.isPicked() && target() !== undefined;
  const durationOf = ({ base, end }: typeof value) => base + end;
  const current = (): typeof value => {
    const note = isPicked() ? noteAt(desk.chart, place())! : undefined;
    const base = VALUES.find((each) => note?.duration.startsWith(each) && note.duration.replace(/[.t]+$/, "") === each);
    return note && base ? { base, end: note.duration.endsWith("t") ? "t" : note.duration.endsWith(".") ? "." : "" } : value;
  };
  const near = () => {
    const last = target() ?? noteBefore(desk.chart, place());
    return last ? noteAt(desk.chart, last)!.pitch : MIDDLE;
  };

  function go(to: Place) {
    if (!isPast(desk.chart, to) && noteAt(desk.chart, to)) desk.pick(to);
    else desk.move({ cursor: to });
  }

  function put(pitch: string) {
    if (isPicked()) desk.write(repitch(desk.chart, place(), pitch));
    else {
      const written = writeNote(desk.chart, place(), { pitch }, durationOf(value));
      if (!written) return;
      desk.write(written.chart, { cursor: written.next, target: place() });
    }
    sound([midi(pitch)]);
  }

  function press(at: number) {
    put(pitchFor(desk.chart, place(), at));
  }

  function size(next: typeof value) {
    value = next;
    const resized = isPicked() ? resize(desk.chart, place(), durationOf(next)) : undefined;
    if (resized) desk.write(resized);
    else desk.move(desk.focus);
  }

  function rest() {
    if (isPicked()) return desk.write(eraseNote(desk.chart, place()), { cursor: place() });
    const written = writeNote(desk.chart, place(), undefined, durationOf(value));
    if (written) desk.write(written.chart, { cursor: written.next });
  }

  function hold() {
    if (isPicked()) return desk.write(toggleTie(desk.chart, place()));
    const from = place();
    const written = holdOn(desk.chart, from, durationOf(value));
    if (written) desk.write(written.chart, { cursor: written.next, target: from });
  }

  const canHold = () => {
    if (isPicked()) return canTie(desk.chart, place());
    const from = noteBefore(desk.chart, place());
    const last = from && soundAt(desk.chart, from);
    return from !== undefined && last !== undefined && isSamePlace(moved(desk.chart, from, last.to - last.from), place());
  };

  function respell() {
    const at = target()!;
    desk.write(repitch(desk.chart, at, respelled(noteAt(desk.chart, at)!.pitch)!));
  }

  function erase() {
    if (isPicked()) return rest();
    const before = stopBefore(desk.chart, noteStops, place());
    desk.write(noteAt(desk.chart, before) ? eraseNote(desk.chart, before) : desk.chart, { cursor: before });
  }

  const values = VALUES.map((base) => ({ base, ...key(sign(base), () => size({ base, end: current().end }), { name: NAMES[base] }) }));
  const end = (mark: "." | "t") => () => size({ base: current().base, end: current().end === mark ? "" : mark });
  const dot = key(sign("dot"), end("."), { name: "Dotted" });
  const triplet = key(sign("triplet"), end("t"), { name: "Triplet" });
  const silent = key(sign("rest"), rest, { name: "Rest" });
  const tie = key(sign("tie"), hold, { name: "Tie" });
  const spelling = key(h("span", { className: "signs-pair" }, sign("sharp"), sign("flat")), respell, { name: "Other spelling" });
  const back = key(icon("back"), () => go(stopBefore(desk.chart, noteStops, place())), { name: "Back" });
  const forward = key(icon("next"), () => go(stopAfter(desk.chart, noteStops, place())), { name: "Forward" });
  const remove = key(icon("erase"), erase, { name: "Delete note" });

  picked.addEventListener("pointerdown", (event) => {
    const at = place();
    const start = noteAt(desk.chart, at)!.pitch;
    let steps = 0;
    let written = false;
    picked.setPointerCapture(event.pointerId);
    const drag = (move: PointerEvent) => {
      const next = Math.round((event.clientY - move.clientY) / (view.space() * STAFF_STEP));
      if (next === steps) return;
      steps = next;
      const pitch = steps ? stepped(desk.chart, at, start, steps) : start;
      const chart = repitch(desk.chart, at, pitch);
      if (written) desk.amend(chart);
      else desk.write(chart);
      written = true;
      sound([midi(pitch)]);
    };
    const drop = () => picked.removeEventListener("pointermove", drag);
    picked.addEventListener("pointermove", drag);
    picked.addEventListener("pointerup", drop, { once: true });
    picked.addEventListener("pointercancel", drop, { once: true });
  });

  return {
    tools: [group(values), group([dot, triplet]), group([silent, tie, spelling]), group([back, forward, remove], "moves")],
    keys: [keyboard.element],
    marks: [...caret.marks, picked],
    start: () => go(hasNotes(desk.chart) ? place() : { bar: 0, tick: 0 }),
    read: () => readDraft(desk.chart),
    show() {
      const now = current();
      values.forEach(({ base, show }) => show({ on: now.base === base }));
      dot.show({ on: now.end === "." });
      triplet.show({ on: now.end === "t" });
      const note = target() && noteAt(desk.chart, target()!)!;
      tie.show({ on: isPicked() && note?.tie === true, ready: canHold() });
      spelling.show({ ready: note !== undefined && respelled(note.pitch) !== undefined });
      keyboard.show({ on: isPicked() ? midi(note!.pitch) : undefined, tones: tonesAround(desk.chart, place()) });
    },
    mark() {
      if (!opened && keyboard.element.isConnected) {
        opened = true;
        keyboard.reveal(midi(near()), "instant");
      } else if (target()) keyboard.reveal(midi(near()));
      const at = isPicked() ? place() : undefined;
      const spot = at && view.spot(noteSpot(at.bar, soundAt(desk.chart, at)!.index));
      view.place(picked, spot, { x: 0.7, y: 0.9 });
      const box = caret.put(desk.chart, at ? undefined : place(), ticksOf(durationOf(value)), 0);
      view.reveal(spot ?? box);
    },
    tap(point) {
      const spot = view.nearestSpot(point, (name) => NOTE.test(name), 1.4);
      const bar = spot ? Number(spot.match(NOTE)![1]) : view.nearestBar(point);
      if (bar === undefined) return;
      const x = spot ? view.spot(spot)!.left + 0.1 : point.x;
      const to = stopAt(desk.chart, noteStops, { bar, tick: Math.max(0, Math.round(view.tickOf(bar, x))) });
      const event = soundAt(desk.chart, to)?.event;
      if (event && isNote(event)) sound([midi(event.pitch)]);
      go(to);
    },
    type(pressed) {
      const letter = pressed.toUpperCase();
      if (/^[A-G]$/.test(letter)) return put(lettered(desk.chart, place(), letter, near())), true;
      const shift = (by: number) => () => isPicked() && put(stepped(desk.chart, place(), noteAt(desk.chart, place())!.pitch, by));
      const actions: Record<string, () => unknown> = {
        ArrowLeft: () => back.element.click(), ArrowRight: () => forward.element.click(), ArrowUp: shift(1), ArrowDown: shift(-1),
        Backspace: erase, Delete: erase, ".": end("."), "0": rest, r: rest, "+": hold, "=": hold,
      };
      if (pressed in DIGITS) size({ base: DIGITS[pressed], end: "" });
      actions[pressed]?.();
      return pressed in actions || pressed in DIGITS;
    },
  };
};
