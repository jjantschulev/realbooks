import { h, icon } from "./dom";

export const row = (label: string, ...controls: (Node | null)[]) => h("div", { className: "row-control" }, h("span", { className: "label" }, label), ...controls);

export const part = (...controls: Node[]) => h("div", { className: "row-control part" }, ...controls);

export function toggle(label: string, on: boolean, change: (on: boolean) => void) {
  const button = h("button", { className: "toggle", role: "switch", ariaLabel: label, ariaChecked: String(on) });
  button.onclick = () => {
    const next = button.ariaChecked !== "true";
    button.ariaChecked = String(next);
    change(next);
  };
  return button;
}

export function segments<T>(label: string, options: { name: string; value: T }[], value: T, change: (value: T) => void) {
  const buttons = options.map((option) =>
    h("button", {
      textContent: option.name,
      className: option.value === value ? "on" : "",
      onclick: () => {
        buttons.forEach((button, at) => button.classList.toggle("on", options[at] === option));
        change(option.value);
      },
    }),
  );
  return h("div", { className: "segments", role: "group", ariaLabel: label }, ...buttons);
}

type Range = { label: string; min: number; max: number; step: number; value: number; change: (value: number) => void };

function restore<T>(label: string, original: T, value: T, change: (value: T) => void) {
  const button = h("button", { className: "nudge restore", ariaLabel: `Original ${label}`, onclick: () => change(original) }, icon("retry"));
  const compare = (next: T) => void (button.disabled = next === original);
  compare(value);
  return { button, compare };
}

export function slider({ label, min, max, step, value, change }: Range) {
  const input = h("input", { type: "range", ariaLabel: label, min: String(min), max: String(max), step: String(step) });
  input.value = String(value);
  input.oninput = () => change(Number(input.value));
  return input;
}

export function stepper({ label, min, max, step, value, original, change }: Range & { original: number }) {
  const back = restore(label, original, value, (next) => set(next));
  const shown = h("output", {}, String(value));
  const input = slider({ label, min, max, step, value, change: (next) => set(next) });
  const set = (next: number) => {
    const inside = Math.min(max, Math.max(min, next));
    shown.textContent = String(inside);
    input.value = String(inside);
    back.compare(inside);
    change(inside);
  };
  const nudge = (name: "minus" | "plus", by: number) => h("button", { className: "nudge", ariaLabel: by < 0 ? `Less ${label}` : `More ${label}`, onclick: () => set(Number(input.value) + by) }, icon(name));
  return [nudge("minus", -step), input, nudge("plus", step), shown, back.button];
}

export function choice<T extends string>(label: string, options: { name: string; value: T }[], value: T, original: T, change: (value: T) => void) {
  const set = (next: T) => {
    select.value = next;
    back.compare(next);
    change(next);
  };
  const back = restore(label, original, value, set);
  const select = h("select", { ariaLabel: label, onchange: () => set(select.value as T) }, ...options.map((option) => h("option", { value: option.value, textContent: option.name })));
  select.value = value;
  return [select, back.button];
}

export function counter(label: string, { min, max, step }: { min: number; max: number; step: number }, change: (value: number) => void) {
  const input = h("input", { type: "text", inputMode: "numeric", ariaLabel: label, maxLength: 3 });
  const set = (value: number) => change(Math.min(max, Math.max(min, Math.round(value) || min)));
  input.onchange = () => set(Number(input.value));
  const nudge = (name: "minus" | "plus", by: number) => h("button", { type: "button", className: "nudge", ariaLabel: by < 0 ? `Less ${label}` : `More ${label}`, onclick: () => set(Number(input.value) + by) }, icon(name));
  return { element: h("span", { className: "counter" }, nudge("minus", -step), input, nudge("plus", step)), show: (value: number) => void (input.value = String(value)) };
}

export function choiceTiles<T>(label: string, options: { name: string; note: string; value: T }[], value: T, change: (value: T) => void) {
  const tiles = options.map((option) => h("button", {
    type: "button",
    className: option.value === value ? "tile on" : "tile",
    onclick() {
      tiles.forEach((tile, at) => tile.classList.toggle("on", options[at] === option));
      change(option.value);
    },
  }, option.name, h("small", {}, option.note)));
  return h("div", { className: "tiles", role: "group", ariaLabel: label }, ...tiles);
}
