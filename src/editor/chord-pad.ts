import { h, icon } from "../dom";
import { sound } from "../band/output";
import { barTicks, hasNotes, type Chart } from "../music/chart";
import { NO_CHORD, parseChord, writeChord as nameChord } from "../music/chord";
import { ticksOf } from "../music/duration";
import { changeChord, chordAt, chordPlaces, eraseChord, keyAt, naturalChord, replaceSpan, rootsIn, tickOf, timeAt, writeChord } from "../music/edit/chords";
import { isPast, type Place } from "../music/edit/place";
import { spelled } from "../music/edit/lengths";
import { chordStops, stopAfter, stopAt, stopBefore } from "../music/edit/steps";
import { canAdd, GROUPS, isAltered, toggle, toggleAltered, type Part } from "../music/parts";
import { nameOf, parsePitch, pitchClass } from "../music/pitch";
import { ideasFor } from "../music/reharm";
import { spansOf } from "../music/timeline";
import { chordsIn } from "../music/variation";
import { chordLabel, pretty } from "../sheet/chordtext";
import { readSketch } from "../sheet/engrave";
import { createCaret } from "./caret";
import { group, key, line, type MakePad } from "./pad";
import { isSign, sign } from "./signs";

const CHORD = /^\d+:\d+$/;
const ABOVE_STAFF = 4.2;
const LOW = 48;

const classOf = (name: string) => pitchClass(parsePitch(name));

function voicing(symbol: string): number[] {
  const chord = parseChord(symbol);
  if (!chord) return [];
  const root = LOW + pitchClass(chord.root);
  const bass = chord.bass ? LOW - 12 + pitchClass(chord.bass) : root - 12;
  return [bass, ...chord.core.map((step) => root + step), ...chord.written.map((step) => root + 12 + step)].sort((a, b) => a - b);
}

function lengthsIn(time: string) {
  const whole = barTicks(time);
  const parts = (time.endsWith("/8") ? ["q.", "8"] : ["h", "q", "8"]).map((token) => ({ id: token, ticks: ticksOf(token) }));
  const [token, ...rest] = spelled(whole) ?? [];
  return [{ id: "bar", ticks: whole, token: rest.length ? undefined : token }, ...parts.filter(({ ticks }) => ticks < whole).map((part) => ({ ...part, token: part.id }))];
}

export const chordPad = ({ original }: { original?: Chart } = {}): MakePad => (desk, view) => {
  let length = "bar";
  let onBass = false;
  let time = "";

  const caret = createCaret(view);
  const picked = h("div", { className: "selection" });
  const latest = h("div", { className: "selection faint" });

  const place = () => desk.focus.cursor;
  const target = () => (desk.focus.target && chordAt(desk.chart, desk.focus.target) ? desk.focus.target : undefined);
  const symbol = () => target() && chordAt(desk.chart, target()!)!.symbol;
  const chord = () => (symbol() ? parseChord(symbol()!) : null);
  const ticks = () => {
    const lengths = lengthsIn(timeAt(desk.chart, place().bar));
    return (lengths.find(({ id }) => id === length) ?? lengths[0]).ticks;
  };
  const stops = () => chordStops(ticks());

  function go(to: Place) {
    if (!isPast(desk.chart, to) && chordAt(desk.chart, to)) desk.pick(to);
    else desk.move({ cursor: to });
  }

  function change(next: string) {
    if (next !== symbol()) desk.write(changeChord(desk.chart, target()!, next));
    sound(voicing(next));
  }

  function write(next: string) {
    if (desk.isPicked() && target()) return change(next);
    if (original && isPast(desk.chart, place())) return;
    const written = writeChord(desk.chart, place(), next, ticks());
    desk.write(written.chart, { cursor: written.next, target: place() });
    sound(voicing(next));
  }

  function pressRoot(root: string) {
    const current = chord();
    if (onBass && current) {
      onBass = false;
      const isSame = current.bass && pitchClass(current.bass) === classOf(root);
      return change(nameChord(nameOf(current.root), current.parts, isSame ? undefined : root));
    }
    if (desk.isPicked() && current) return change(nameChord(root, current.parts, current.bass && nameOf(current.bass)));
    write(naturalChord(keyAt(desk.chart, place().bar), root));
  }

  function rewrite(edit: (parts: Part[]) => Part[]) {
    const { root, parts, bass } = chord()!;
    change(nameChord(nameOf(root), edit(parts), bass && nameOf(bass)));
  }

  function erase() {
    if (desk.isPicked()) return desk.write(eraseChord(desk.chart, place()), { cursor: place() });
    const { bar, tick } = place();
    const last = chordPlaces(desk.chart).findLast((each) => each.bar < bar || (each.bar === bar && each.tick < tick));
    if (last) desk.write(eraseChord(desk.chart, last), { cursor: last });
  }

  const lengths = h("div", { className: "group" });
  function showLengths() {
    const now = timeAt(desk.chart, place().bar);
    const options = lengthsIn(now);
    if (now !== time) {
      time = now;
      lengths.replaceChildren(...options.map(({ id, token }) => key(token && isSign(token) ? sign(token) : "Bar", () => {
        length = id;
        desk.move(desk.focus);
      }, { name: id === "bar" ? "One bar" : `Length ${id}` }).element));
    }
    const chosen = options.some(({ id }) => id === length) ? length : "bar";
    options.forEach(({ id }, at) => lengths.children[at].classList.toggle("on", id === chosen));
  }

  const back = key(icon("back"), () => go(stopBefore(desk.chart, stops(), place())), { name: "Back" });
  const forward = key(icon("next"), () => go(stopAfter(desk.chart, stops(), place())), { name: "Forward" });
  const remove = key(icon("erase"), erase, { name: "Delete chord" });

  const roots = Array.from({ length: 12 }, (_, at) => key("", () => pressRoot(rootsIn(keyAt(desk.chart, place().bar))[at])));
  const parts = GROUPS.map((each) => each.map((part) => ({ part, ...key(pretty(part), () => rewrite((now) => toggle(now, part))) })));
  const altered = key("alt", () => rewrite(toggleAltered));
  const bass = key("Bass", () => {
    onBass = !onBass;
    show();
  });
  const none = key(NO_CHORD, () => write(NO_CHORD));
  const ideas = h("div", { className: "ideas" });

  function showIdeas() {
    if (!original) return;
    const at = target();
    ideas.replaceChildren();
    if (!at) return;
    const bar = desk.chart.bars[at.bar].chords ?? [];
    const before = chordsIn(original, at.bar);
    const index = spansOf(desk.chart)[at.bar].findIndex((span) => span.at === at.tick);
    const chip = (names: string[], note: string, fits: boolean, press: () => void) =>
      h("button", { className: fits ? "" : "clash", onclick: press }, h("strong", {}, names.map(chordLabel).join("  ")), h("small", {}, note));
    const isChanged = JSON.stringify(before) !== JSON.stringify(bar);
    const apply = (next: Chart, chords: { symbol: string }[]) => {
      desk.write(next, { cursor: at, target: at });
      sound(voicing(chords[0].symbol));
    };
    ideas.append(
      ...(isChanged ? [chip(before.map((each) => each.symbol), "Original", true, () => apply({ ...desk.chart, bars: desk.chart.bars.map((each, bars) => (bars === at.bar ? { ...each, chords: before } : each)) }, before))] : []),
      ...ideasFor(desk.chart, at.bar, index).map((idea) => chip(idea.chords.map((each) => each.symbol), idea.fits ? idea.name : `${idea.name} · hits the melody`, idea.fits, () => apply(replaceSpan(desk.chart, at, idea.chords), idea.chords))),
    );
  }

  function show() {
    const current = chord();
    onBass &&= current !== null;
    showLengths();
    const names = rootsIn(keyAt(desk.chart, place().bar));
    const lit = onBass ? current?.bass && pitchClass(current.bass) : desk.isPicked() && current ? pitchClass(current.root) : undefined;
    roots.forEach((each, at) => each.show({ label: pretty(names[at]), on: classOf(names[at]) === lit }));
    parts.flat().forEach(({ part, show: display }) => display({ on: current?.parts.includes(part) ?? false, ready: current !== null && canAdd(current.parts, part) }));
    altered.show({ on: current !== null && isAltered(current.parts), ready: current !== null });
    bass.show({ on: onBass || current?.bass !== undefined, ready: current !== null });
    bass.element.classList.toggle("armed", onBass);
    none.show({ on: symbol() === NO_CHORD });
    remove.show({ ready: desk.isPicked() ? target() !== undefined : chordPlaces(desk.chart).length > 0 });
    showIdeas();
  }

  return {
    tools: [lengths, group([back, forward, remove], "moves")],
    keys: [
      ...(original ? [ideas] : []),
      line("roots", group(roots)),
      line("parts", ...parts.map((each) => group(each)), group([altered, bass, none])),
    ],
    marks: [...caret.marks, latest, picked],
    start: () => go(place()),
    read: () => readSketch(desk.chart),
    show,
    mark() {
      const at = target();
      const spot = at && view.spot(`${at.bar}:${desk.chart.bars[at.bar].chords!.findIndex((each) => tickOf(each) === at.tick)}`);
      const isPicked = desk.isPicked() && spot !== undefined;
      view.place(picked, isPicked ? spot : undefined, { x: 0.6, y: 0.5 });
      view.place(latest, isPicked ? undefined : spot, { x: 0.6, y: 0.5 });
      const box = caret.put(desk.chart, isPicked ? undefined : place(), ticks(), hasNotes(desk.chart) ? ABOVE_STAFF : 0);
      view.reveal(isPicked ? spot : box);
    },
    tap(point) {
      const spot = view.nearestSpot(point, (name) => CHORD.test(name));
      if (spot) {
        const [bar, index] = spot.split(":").map(Number);
        return go({ bar, tick: tickOf(desk.chart.bars[bar].chords![index]) });
      }
      const bar = view.nearestBar(point);
      if (bar !== undefined && !desk.chart.bars[bar].pickup) go(stopAt(desk.chart, stops(), { bar, tick: Math.max(0, view.tickOf(bar, point.x)) }));
    },
    type(pressed) {
      const letter = pressed.toUpperCase();
      if (/^[A-G]$/.test(letter)) return pressRoot(rootsIn(keyAt(desk.chart, place().bar)).find((name) => name[0] === letter) ?? letter), true;
      const moves: Record<string, () => void> = { ArrowLeft: () => back.element.click(), ArrowRight: () => forward.element.click(), Backspace: erase, Delete: erase };
      const shift = ({ "#": 1, "-": -1 } as Record<string, number>)[pressed];
      if (shift && chord()) {
        const { root, parts: kept, bass: low } = chord()!;
        const names = rootsIn(keyAt(desk.chart, target()!.bar));
        change(nameChord(names.find((name) => classOf(name) === (pitchClass(root) + shift + 12) % 12)!, kept, low && nameOf(low)));
        return true;
      }
      moves[pressed]?.();
      return pressed in moves;
    },
  };
};
