import { GROOVES, kitFor } from "./band/grooves";
import { KITS } from "./band/kits";
import { BASSES, type BassSound } from "./band/sampler";
import { CHARACTERS, CLASSIC, DETAILS, followed, PARTS, type Detail, type Part, type Touch } from "./band/taste";
import { row, segments, slider, stepper, toggle, choice } from "./controls";
import { h, icon } from "./dom";
import { pad, type PadCorners } from "./pad";
import { bandSettings } from "./settings";

type Tune = { tempo: number; groove: string };
type Options = { now: () => Tune; original: Tune; change: (tune: Partial<Tune>) => void; renew: () => void };
export type BandPanel = { elements: HTMLElement[]; show: () => void };
type Shown = { element: HTMLElement; show: () => void };

const CHORUSES = [1, 2, 3, 5, 0].map((value) => ({ name: value ? String(value) : "∞", value }));
const NAMES: Record<Part, string> = { bass: "Bass", drums: "Drums" };
const TOUCHES = { bass: "bassTouch", drums: "drumsTouch" } as const;
const SWITCHES = { bass: "bassOn", drums: "drumsOn" } as const;

const CORNERS: Record<Part, PadCorners> = { bass: ["Solid", "Adventurous", "Anchor", "Lyrical"], drums: ["Driving", "Explosive", "Gentle", "Colourful"] };
const ACROSS: Record<Part, { label: string; words: string[] }> = {
  bass: { label: "Bass ideas", words: ["Mostly roots", "Balanced", "Melodic"] },
  drums: { label: "Drum ideas", words: ["Steady time", "Some answers", "Interactive"] },
};
const UP: Record<Part, { label: string; words: string[] }> = {
  bass: { label: "Bass energy", words: ["Calm", "Medium", "Driving"] },
  drums: { label: "Drum energy", words: ["Calm", "Medium", "Driving"] },
};
const LABELS: Record<Detail, string> = { pedal: "Pedal Notes", chromatic: "Chromatic", leaps: "Leaps", register: "Register", fills: "Fills", comping: "Comping", kick: "Kick", ride: "Ride", lean: "Timing" };

const isSame = (a: Touch, b: Touch) => a.x === b.x && a.y === b.y;
const heldIn = ({ held }: Touch) => Object.keys(held).length;

const touchOf = (part: Part) => bandSettings.get()[TOUCHES[part]];
const set = (change: Partial<ReturnType<typeof bandSettings.get>>) => bandSettings.update((state) => ({ ...state, ...change }));
const setTouch = (part: Part, change: Partial<Touch>) => set({ [TOUCHES[part]]: { ...touchOf(part), ...change } });

const undo = (label: string, onclick: () => void) => h("button", { className: "nudge restore", ariaLabel: label, onclick }, icon("retry"));

function sliderRow(label: string, name: string, read: () => { value: number; held: boolean }, change: (value: number | undefined) => void): Shown {
  const input = slider({ label: name, min: 0, max: 1, step: 0.05, value: 0, change });
  const back = undo(`Automatic ${name}`, () => change(undefined));
  const element = row(label, input, back);
  return {
    element,
    show() {
      const { value, held } = read();
      input.value = String(value);
      element.classList.toggle("held", held);
      back.disabled = !held;
    },
  };
}

function player(part: Part, sound: Shown): Shown {
  const name = NAMES[part];
  const state = bandSettings.get();
  const reset = undo(`Original ${name}`, () => setTouch(part, CLASSIC[part]));
  const field = pad({ label: `${name} character`, corners: CORNERS[part], across: ACROSS[part], up: UP[part], home: CLASSIC[part], change: (spot) => setTouch(part, spot) });
  const element = h("section", { className: "player", ariaLabel: name },
    h("header", {},
      h("h3", {}, name),
      slider({ label: `${name} volume`, min: 0, max: 1, step: 0.05, value: state[part], change: (value) => set({ [part]: value }) }),
      reset,
      toggle(name, state[SWITCHES[part]], (on) => {
        element.classList.toggle("off", !on);
        set({ [SWITCHES[part]]: on });
      }),
    ),
    field.element,
    sound.element,
  );
  element.classList.toggle("off", !state[SWITCHES[part]]);
  return {
    element,
    show() {
      const touch = touchOf(part);
      field.show(touch);
      reset.disabled = isSame(touch, CLASSIC[part]) && !heldIn(touch);
      sound.show();
    },
  };
}

function options<T extends string>(label: string, all: { name: string; value: T }[], read: () => T, change: (value: T) => void): Shown {
  const element = segments(label, all, read(), change);
  return { element, show: () => [...element.children].forEach((button, at) => button.classList.toggle("on", all[at].value === read())) };
}

function details(part: Part): Shown {
  const rows = DETAILS[part].map((detail) =>
    sliderRow(LABELS[detail], `${NAMES[part]} ${LABELS[detail]}`,
      () => ({ value: (followed(part, touchOf(part)) as Record<Detail, number>)[detail], held: detail in touchOf(part).held }),
      (value) => {
        const { [detail]: _, ...others } = touchOf(part).held;
        setTouch(part, { held: value === undefined ? others : { ...others, [detail]: value } });
      }),
  );
  return { element: h("div", { role: "group", ariaLabel: NAMES[part] }, ...rows.map(({ element }) => element)), show: () => rows.forEach(({ show }) => show()) };
}

function characters(): Shown {
  const isPlaying = ({ touches }: (typeof CHARACTERS)[number]) => PARTS.every((part) => isSame(touchOf(part), touches[part]));
  const buttons = CHARACTERS.map(({ name, touches }) => h("button", { textContent: name, onclick: () => set(Object.fromEntries(PARTS.map((part) => [TOUCHES[part], { ...touches[part], held: touchOf(part).held }]))) }));
  return {
    element: h("div", { className: "segments", role: "group", ariaLabel: "Character" }, ...buttons),
    show: () => buttons.forEach((button, at) => button.classList.toggle("on", isPlaying(CHARACTERS[at]))),
  };
}

export function bandPanel({ now, original, change, renew }: Options): BandPanel {
  const { tempo, groove } = now();
  const grooveNow = () => GROOVES.find(({ id }) => id === now().groove)!;
  const mood = characters();
  const bass = player("bass", options("Bass sound", Object.entries(BASSES).map(([value, name]) => ({ name, value: value as BassSound })), () => bandSettings.get().sound, (sound) => set({ sound })));
  const drums = player("drums", options("Drum kit", KITS.map(({ id, name }) => ({ name, value: id })), () => kitFor(grooveNow(), bandSettings.get().kit).id, (kit) => set({ kit: kit === grooveNow().kit ? "" : kit })));
  const swing = sliderRow("Swing", "Swing", () => ({ value: bandSettings.get().swing ?? 0.8, held: bandSettings.get().swing !== undefined }), (value) => set({ swing: value }));
  const tuned = PARTS.map(details);
  const count = h("small");
  const fine = h("div", { className: "fine", hidden: true }, swing.element, h("div", { className: "players" }, ...tuned.map(({ element }) => element)));
  const more = h("button", { className: "more", ariaExpanded: "false" }, h("span", {}, "Fine-Tune"), count, icon("back"));
  more.onclick = () => {
    fine.hidden = !fine.hidden;
    more.ariaExpanded = String(!fine.hidden);
  };
  const shown = [mood, bass, drums, swing, ...tuned];
  const show = () => {
    shown.forEach((each) => each.show());
    swing.element.hidden = !grooveNow().swings;
    const held = PARTS.reduce((sum, part) => sum + heldIn(touchOf(part)), Number(bandSettings.get().swing !== undefined));
    count.textContent = held ? String(held) : "";
  };
  show();
  return {
    elements: [
      h("div", { className: "mood" }, mood.element, h("button", { className: "nudge", ariaLabel: "New Take", onclick: renew }, icon("shuffle"))),
      h("div", { className: "tune" },
        row("Tempo", ...stepper({ label: "Tempo", min: 40, max: 320, step: 4, value: tempo, original: original.tempo, change: (tempo) => change({ tempo }) })),
        row("Style", ...choice("Style", GROOVES.map(({ id, name }) => ({ name, value: id })), groove, original.groove, (groove) => change({ groove }))),
        row("Choruses", segments("Choruses", CHORUSES, bandSettings.get().choruses, (choruses) => set({ choruses }))),
      ),
      h("div", { className: "players" }, bass.element, drums.element),
      more,
      fine,
    ],
    show,
  };
}
