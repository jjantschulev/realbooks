import type { Groove } from "../band/grooves";
import { kitFor } from "../band/grooves";
import { KITS } from "../band/kits";
import { BASSES, type BassSound } from "../band/sampler";
import { CLASSIC, DETAILS, followed, type Detail, type Part, type Touch } from "../band/taste";
import { cluster, link, restore, row, segments, slider } from "../controls";
import { h } from "../dom";
import { pad, type PadCorners } from "../pad";
import { bandSettings } from "../settings";
import type { MakeScreen } from "../stack";

type Now = () => Groove;
type Sound = { label: string; options: { name: string; value: string }[]; read: () => string; choose: (value: string) => void };

export const NAMES: Record<Part, string> = { bass: "Bass", drums: "Drums" };
export const TOUCHES = { bass: "bassTouch", drums: "drumsTouch" } as const;
export const SWITCHES = { bass: "bassOn", drums: "drumsOn" } as const;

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
const SWING = 0.8;

export const touchOf = (part: Part) => bandSettings.get()[TOUCHES[part]];
export const setBand = (change: Partial<ReturnType<typeof bandSettings.get>>) => bandSettings.update((state) => ({ ...state, ...change }));
export const isSameSpot = (a: Touch, b: Touch) => a.x === b.x && a.y === b.y;
const setTouch = (part: Part, change: Partial<Touch>) => setBand({ [TOUCHES[part]]: { ...touchOf(part), ...change } });

function soundOf(part: Part, groove: Now): Sound {
  const sounds: Record<Part, Sound> = {
    bass: {
      label: "Bass sound",
      options: Object.entries(BASSES).map(([value, name]) => ({ name, value })),
      read: () => bandSettings.get().sound,
      choose: (value) => setBand({ sound: value as BassSound }),
    },
    drums: {
      label: "Drum kit",
      options: KITS.map(({ id, name }) => ({ name, value: id })),
      read: () => kitFor(groove(), bandSettings.get().kit).id,
      choose: (kit) => setBand({ kit: kit === groove().kit ? "" : kit }),
    },
  };
  return sounds[part];
}

export function soundName(part: Part, groove: Now) {
  const { options, read } = soundOf(part, groove);
  return options.find(({ value }) => value === read())!.name;
}

function sliderRow(label: string, name: string, read: () => { value: number; held: boolean }, change: (value: number | undefined) => void) {
  const input = slider({ label: name, change });
  const back = restore(`Automatic ${name}`, () => change(undefined));
  const element = row(label, input.element, back.element);
  return {
    element,
    show() {
      const { value, held } = read();
      input.show(value);
      element.classList.toggle("held", held);
      back.show(held);
    },
  };
}

const fineTuneScreen = (part: Part, groove: Now): MakeScreen => () => {
  const rows = DETAILS[part].map((detail) =>
    sliderRow(LABELS[detail], `${NAMES[part]} ${LABELS[detail]}`,
      () => ({ value: (followed(part, touchOf(part)) as Record<Detail, number>)[detail], held: detail in touchOf(part).held }),
      (value) => {
        const { [detail]: _, ...others } = touchOf(part).held;
        setTouch(part, { held: value === undefined ? others : { ...others, [detail]: value } });
      }),
  );
  const swing = sliderRow("Swing", "Swing", () => ({ value: bandSettings.get().swing ?? SWING, held: bandSettings.get().swing !== undefined }), (value) => setBand({ swing: value }));
  const shown = part === "drums" ? [swing, ...rows] : rows;
  return {
    title: () => "Fine-Tune",
    elements: [h("div", { className: "fine" }, cluster(undefined, ...shown.map(({ element }) => element)))],
    show() {
      shown.forEach((each) => each.show());
      swing.element.hidden = !groove().swings;
    },
  };
};

const heldIn = (part: Part) => Object.keys(touchOf(part).held).length + Number(part === "drums" && bandSettings.get().swing !== undefined);

export const playerScreen = (part: Part, groove: Now): MakeScreen => (stack) => {
  const name = NAMES[part];
  const { label, options, read, choose } = soundOf(part, groove);
  const sound = segments(label, options, choose);
  const volume = slider({ label: `${name} volume`, change: (value) => setBand({ [part]: value }) });
  const field = pad({ label: `${name} character`, corners: CORNERS[part], across: ACROSS[part], up: UP[part], home: CLASSIC[part], change: (spot) => setTouch(part, spot) });
  const fine = link("Fine-Tune", () => stack.push(fineTuneScreen(part, groove)));
  const reset = h("button", { className: "text restore", ariaLabel: `Original ${name}`, textContent: "Reset", onclick: () => setBand({ [TOUCHES[part]]: CLASSIC[part], ...(part === "drums" && { swing: undefined }) }) });
  return {
    title: () => name,
    action: reset,
    elements: [sound.element, field.element, cluster(undefined, row("Volume", volume.element), fine.element)],
    show() {
      const held = heldIn(part);
      sound.show(read());
      field.show(touchOf(part));
      volume.show(bandSettings.get()[part]);
      fine.show(held ? String(held) : "");
      reset.disabled = isSameSpot(touchOf(part), CLASSIC[part]) && !held;
    },
  };
};
