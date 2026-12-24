import { h } from "../dom";
import type { Reading } from "../sheet/engrave";
import type { Point, SheetView } from "../sheet-view";
import type { Desk } from "./desk";

export type Pad = {
  tools: HTMLElement[];
  keys: HTMLElement[];
  marks: HTMLElement[];
  read: () => Reading;
  show: () => void;
  mark: () => void;
  start: () => void;
  tap: (point: Point) => void;
  type: (key: string) => boolean;
};
export type MakePad = (desk: Desk, view: SheetView) => Pad;

type Looks = { on?: boolean; ready?: boolean; label?: string };
export type Key = { element: HTMLButtonElement; show: (looks: Looks) => void };

export function key(label: string | Node, press: () => void, { name, className = "" }: { name?: string; className?: string } = {}): Key {
  const element = h("button", { className, onclick: press, ...(name && { ariaLabel: name }) }, label);
  return {
    element,
    show({ on, ready, label: next }) {
      if (on !== undefined) {
        element.classList.toggle("on", on);
        element.ariaPressed = String(on);
      }
      if (ready !== undefined) element.disabled = !ready;
      if (next !== undefined && element.textContent !== next) element.textContent = next;
    },
  };
}

export const group = (keys: Key[], className = "") => h("div", { className: `group ${className}`.trim() }, ...keys.map(({ element }) => element));
export const line = (name: string, ...children: Node[]) => h("div", { className: `key-line ${name}` }, ...children);
