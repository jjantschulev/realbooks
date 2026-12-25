import { h, icon } from "./dom";

type Child = Node | null | false;
type Option<T> = { name: string; value: T };

export const row = (label: string, ...controls: Child[]) => h("div", { className: "row-control" }, h("span", { className: "label" }, label), ...controls);

export const cluster = (name: string | undefined, ...rows: Child[]) =>
  h("section", { className: "cluster", ...(name && { ariaLabel: name }) }, name && h("h3", {}, name), h("div", { className: "rows" }, ...rows));

export function link(label: string, onclick: () => void) {
  const value = h("span", { className: "value" });
  return {
    element: h("button", { className: "row-control link", onclick }, h("span", { className: "label" }, label), value, icon("next")),
    show: (text: string) => void (value.textContent = text),
  };
}

export const option = (label: string, isOn: boolean, onclick: () => void) =>
  h("button", { className: "row-control option", ariaPressed: String(isOn), onclick }, h("span", { className: "label" }, label), isOn && icon("check"));

export const action = (label: string, onclick: () => void, kind = "") => h("button", { className: `row-control act ${kind}`, onclick }, label);

export function toggle(label: string, on: boolean, change: (on: boolean) => void) {
  const button = h("button", { className: "toggle", role: "switch", ariaLabel: label, ariaChecked: String(on) });
  button.onclick = () => {
    const next = button.ariaChecked !== "true";
    button.ariaChecked = String(next);
    change(next);
  };
  return button;
}

export function segments<T>(label: string, options: Option<T>[], change: (value: T) => void) {
  const buttons = options.map((option) =>
    h("button", {
      textContent: option.name,
      onclick() {
        show(option.value);
        change(option.value);
      },
    }),
  );
  const show = (value: T | undefined) => buttons.forEach((button, at) => button.classList.toggle("on", options[at].value === value));
  return { element: h("div", { className: "segments", role: "group", ariaLabel: label }, ...buttons), show };
}

export function popup<T extends string>(label: string, options: Option<T>[], change: (value: T) => void) {
  const select = h("select", { ariaLabel: label, onchange: () => change(select.value as T) },
    h("option", { value: "", textContent: "Custom", hidden: true }),
    ...options.map(({ name, value }) => h("option", { value, textContent: name })));
  return { element: h("span", { className: "popup" }, select, icon("updown")), show: (value: T | undefined) => void (select.value = value ?? "") };
}

export function restore(label: string, onclick: () => void) {
  const button = h("button", { className: "nudge restore", ariaLabel: label, onclick }, icon("retry"));
  return { element: button, show: (isChanged: boolean) => void (button.disabled = !isChanged) };
}

export function slider({ label, change }: { label: string; change: (value: number) => void }) {
  const input = h("input", { type: "range", ariaLabel: label, min: "0", max: "1", step: "0.05" });
  input.oninput = () => change(Number(input.value));
  return { element: input, show: (value: number) => void (input.value = String(value)) };
}

const HOLD = 420;
const PACE = 90;

function repeating(button: HTMLButtonElement, act: () => void) {
  let timer = 0;
  let isHeld = false;
  const again = () => {
    isHeld = true;
    act();
    timer = window.setTimeout(again, PACE);
  };
  const release = () => clearTimeout(timer);
  button.onpointerdown = () => {
    isHeld = false;
    timer = window.setTimeout(again, HOLD);
  };
  button.onpointerup = button.onpointerleave = button.onpointercancel = release;
  button.onclick = (event) => {
    if (!isHeld || !event.detail) act();
  };
  return button;
}

export function counter(label: string, { min, max, step }: { min: number; max: number; step: number }, change: (value: number) => void) {
  const input = h("input", { type: "text", inputMode: "numeric", ariaLabel: label, maxLength: 3 });
  const set = (value: number) => change(Math.min(max, Math.max(min, Math.round(value) || min)));
  input.onchange = () => set(Number(input.value));
  const nudge = (name: "minus" | "plus", by: number) =>
    repeating(h("button", { type: "button", className: "nudge", ariaLabel: by < 0 ? `Less ${label}` : `More ${label}` }, icon(name)), () => set(Number(input.value) + by));
  const [less, more] = [nudge("minus", -step), nudge("plus", step)];
  return {
    element: h("span", { className: "counter" }, less, input, more),
    show(value: number) {
      input.value = String(value);
      less.disabled = value <= min;
      more.disabled = value >= max;
    },
  };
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
