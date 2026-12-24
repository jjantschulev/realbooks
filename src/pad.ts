import { h } from "./dom";

export type Spot = { x: number; y: number };
export type PadCorners = [topLeft: string, topRight: string, bottomLeft: string, bottomRight: string];
type Axis = { label: string; words: string[] };
type Pad = { label: string; corners: PadCorners; across: Axis; up: Axis; home: Spot; change: (spot: Spot) => void };

const STEP = 0.05;
const SNAP = 0.045;
const PLACES = ["top left", "top right", "bottom left", "bottom right"];

const inside = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;

export function pad({ label, corners, across, up, home, change }: Pad) {
  let now = home;
  const axis = ({ label, words }: Axis, field: keyof Spot) => {
    const input = h("input", { type: "range", ariaLabel: label, min: "0", max: "1", step: String(STEP), oninput: () => change({ ...now, [field]: Number(input.value) }) });
    const show = (value: number) => {
      input.value = String(value);
      input.setAttribute("aria-valuetext", words[Math.min(words.length - 1, Math.floor(value * words.length))]);
    };
    return { input, show };
  };
  const [x, y] = [axis(across, "x"), axis(up, "y")];
  const spot = (className: string) => h("i", { className });
  const [dot, ring] = [spot("dot"), spot("ring")];
  const place = (element: HTMLElement, { x, y }: Spot) => Object.assign(element.style, { left: `${x * 100}%`, top: `${(1 - y) * 100}%` });
  const field = h("div", { className: "field" }, ring, dot);
  const element = h("div", { className: "pad", role: "group", ariaLabel: label }, ...corners.map((name, at) => h("span", { className: PLACES[at], ariaHidden: "true" }, name)), field, x.input, y.input);

  const follow = (event: PointerEvent) => {
    const { left, top, width, height } = field.getBoundingClientRect();
    const next = { x: inside((event.clientX - left) / width), y: inside(1 - (event.clientY - top) / height) };
    change(Math.hypot(next.x - home.x, next.y - home.y) < SNAP ? home : next);
  };
  element.onpointerdown = (event) => {
    element.setPointerCapture(event.pointerId);
    follow(event);
  };
  element.onpointermove = (event) => element.hasPointerCapture(event.pointerId) && follow(event);
  place(ring, home);

  return {
    element,
    show(next: Spot) {
      now = next;
      place(dot, next);
      x.show(next.x);
      y.show(next.y);
    },
  };
}
