import { h, icon } from "./dom";
import { barTicks, meters, type Chart, type ChordEvent } from "./music/chart";
import { NO_CHORD, parseChord, writeChord } from "./music/chord";
import { TICKS } from "./music/duration";
import { canAdd, GROUPS, isAltered, readParts, toggle, toggleAltered, type Part } from "./music/parts";
import { nameOf, parsePitch, pitchClass } from "./music/pitch";
import { ideasFor, replaceChord } from "./music/reharm";
import { chordsIn, NAME_LIMIT } from "./music/variation";
import { chordLabel, pretty } from "./sheet/chordtext";

const ROOTS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const TONES = [GROUPS.slice(0, 3), GROUPS.slice(3)];

type Actions = {
  change: (bar: number, chords: ChordEvent[]) => void;
  reset: (bar: number) => void;
  select: (bar: number, index: number) => void;
  done: () => void;
};
type View = { chart: Chart; bar: number; index: number; isChanged: boolean };

export function variationHeading(name: string, { rename, remove }: { rename: (name: string) => void; remove: () => void }) {
  const input = h("input", { className: "name", value: name, maxLength: NAME_LIMIT, ariaLabel: "Variation name", oninput: () => input.value.trim() && rename(input.value) });
  return [input, h("button", { className: "nudge danger", ariaLabel: "Delete variation", onclick: remove }, icon("trash"))];
}

export const plainHeading = (name: string) => [h("strong", { className: "name" }, name)];

export function editor(heading: HTMLElement[], { change, reset, select, done }: Actions) {
  const beats = h("div", { className: "beats" });
  const ideas = h("div", { className: "ideas" });
  const pad = h("div", { className: "pad" });
  const position = h("span", { className: "position" });
  const undo = h("button", { className: "text", textContent: "Reset bar" });
  const erase = h("button", { className: "text", textContent: "Remove chord" });
  const before = h("button", { className: "nudge", ariaLabel: "Previous bar" }, icon("back"));
  const after = h("button", { className: "nudge", ariaLabel: "Next bar" }, icon("next"));
  const element = h(
    "div",
    { className: "editor" },
    h("div", { className: "line" }, ...heading, h("button", { className: "done", textContent: "Done", onclick: done })),
    h("div", { className: "line" }, before, position, after, beats, erase, undo),
    ideas,
    pad,
  );
  let onBass = false;

  function show({ chart, bar, index, isChanged }: View) {
    const chords = chordsIn(chart, bar);
    const { time, ticks } = meters(chart)[bar];
    const unit = time.endsWith("/8") ? TICKS / 2 : TICKS;
    const chosen = chords[index];
    const chord = chosen.symbol === NO_CHORD ? null : parseChord(chosen.symbol);
    const put = (next: ChordEvent[], focus = index) => {
      change(bar, next);
      select(bar, focus);
    };
    const swap = (symbol: string) => symbol !== chosen.symbol && put(replaceChord(chords, index, [{ beat: chosen.beat, symbol }]));

    const open = (at: number) => chart.bars[at] && !chart.bars[at].pickup;
    position.textContent = `Bar ${bar + 1 - chart.bars.filter(({ pickup }, at) => pickup && at < bar).length}`;
    before.disabled = !open(bar - 1);
    after.disabled = !open(bar + 1);
    before.onclick = () => select(bar - 1, 0);
    after.onclick = () => select(bar + 1, 0);
    undo.hidden = !isChanged;
    undo.onclick = () => reset(bar);
    erase.hidden = index === 0;
    erase.onclick = () => put(chords.filter((_, at) => at !== index), index - 1);

    const slots = Array.from({ length: Math.round(Math.min(ticks, barTicks(time)) / unit) }, (_, at) => 1 + (at * unit) / TICKS);
    const times = [...new Set([...slots, ...chords.map(({ beat }) => beat)])].sort((a, b) => a - b);
    beats.replaceChildren(...times.map((beat) => {
      const at = chords.findIndex((each) => each.beat === beat);
      if (at >= 0) return h("button", { className: at === index ? "on" : "", textContent: chordLabel(chords[at].symbol), onclick: () => select(bar, at) });
      const previous = chords.findLastIndex((each) => each.beat < beat);
      return h("button", { className: "add", ariaLabel: `Add a chord on beat ${beat}`, onclick: () => put([...chords.slice(0, previous + 1), { beat, symbol: chords[previous].symbol }, ...chords.slice(previous + 1)], previous + 1) }, icon("plus"));
    }));

    ideas.replaceChildren(...ideasFor(chart, bar, index).map((idea) =>
      h("button", { className: idea.fits ? "" : "clash", onclick: () => put(replaceChord(chords, index, idea.chords)) },
        h("strong", {}, idea.chords.map(({ symbol }) => chordLabel(symbol)).join("  ")), h("small", {}, idea.fits ? idea.name : `${idea.name} · hits the melody`)),
    ));

    const root = chord ? nameOf(chord.root) : "C";
    const parts = chord?.parts ?? readParts("maj7");
    const bass = chord?.bass && nameOf(chord.bass);
    const target = onBass ? bass : chord && root;
    const isTarget = (name: string) => !!target && pitchClass(parsePitch(target)) === pitchClass(parsePitch(name));
    const key = (label: string, on: boolean, press: () => void, disabled = false) => h("button", { className: on ? "on" : "", ariaPressed: String(on), textContent: label, disabled, onclick: press });
    const write = (next: { root?: string; parts?: Part[]; bass?: string }) => {
      const { root: one, parts: two, bass: three } = { root, parts, bass, ...next };
      swap(writeChord(one, two, three));
    };
    const aim = (bassNow: boolean) => {
      onBass = bassNow;
      show({ chart, bar, index, isChanged });
    };
    const tone = (part: Part) => key(pretty(part), !!chord && parts.includes(part), () => write({ parts: toggle(parts, part) }), !canAdd(parts, part));
    const altered = h("div", { className: "group" }, key("alt", isAltered(parts), () => write({ parts: toggleAltered(parts) })));
    pad.replaceChildren(
      h("div", { className: "keys-row" },
        h("div", { className: "group" }, key("Root", !onBass, () => aim(false)), key("Bass", onBass, () => aim(true))),
        h("div", { className: "group roots" }, ...ROOTS.map((name) => key(chordLabel(name), isTarget(name), () => write(onBass ? { bass: isTarget(name) ? undefined : name } : { root: name })))),
      ),
      ...TONES.map((groups, row) => h("div", { className: "tones" }, ...groups.map((group) => h("div", { className: "group" }, ...group.map(tone))), ...(row ? [altered] : []))),
    );
  }

  return { element, show };
}
