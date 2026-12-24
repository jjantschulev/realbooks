import { h, icon } from "./dom";

export const row = (label: string, ...controls: (Node | null)[]) => h("div", { className: "row-control" }, h("span", { className: "label" }, label), ...controls);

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

export function slider({ label, min, max, step, value, change }: Range) {
  const input = h("input", { type: "range", ariaLabel: label, min: String(min), max: String(max), step: String(step) });
  input.value = String(value);
  input.oninput = () => change(Number(input.value));
  return input;
}

export function stepper({ label, min, max, step, value, change }: Range) {
  const shown = h("output", {}, String(value));
  const input = slider({ label, min, max, step, value, change: (next) => set(next) });
  const set = (next: number) => {
    const inside = Math.min(max, Math.max(min, next));
    shown.textContent = String(inside);
    input.value = String(inside);
    change(inside);
  };
  const nudge = (name: "minus" | "plus", by: number) => h("button", { className: "nudge", ariaLabel: by < 0 ? `Less ${label}` : `More ${label}`, onclick: () => set(Number(input.value) + by) }, icon(name));
  return [nudge("minus", -step), input, nudge("plus", step), shown];
}

export function choice<T extends string>(label: string, options: { name: string; value: T }[], value: T, change: (value: T) => void) {
  const select = h("select", { ariaLabel: label, onchange: () => change(select.value as T) }, ...options.map((option) => h("option", { value: option.value, textContent: option.name })));
  select.value = value;
  return select;
}
