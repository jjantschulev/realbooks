import { h } from "../dom";
import { MAJOR_KEYS } from "../music/key";
import { minorOf, prettyKey } from "../panels";

export type Option = { value: string; name: string };

const TIMES = ["4/4", "3/4", "2/4", "2/2", "5/4", "6/4", "7/4", "6/8", "9/8", "12/8"];

export const keyOptions = (now: string): Option[] => [...new Set([...MAJOR_KEYS, now])].map((value) => ({ value, name: `${prettyKey(value)} / ${minorOf(value)}` }));
export const timeOptions = (now: string): Option[] => [...new Set([...TIMES, now])].map((value) => ({ value, name: value }));

export function selector(name: string, change: (value: string) => void) {
  let shown = "";
  const element = h("select", { ariaLabel: name, onchange: () => change(element.value) });
  return {
    element,
    show(options: Option[], value: string) {
      const next = JSON.stringify(options);
      if (next !== shown) element.replaceChildren(...options.map((option) => h("option", { value: option.value, textContent: option.name })));
      shown = next;
      element.value = value;
    },
  };
}

export function picker(name: string, change: (value: string) => void) {
  const { element: select, show } = selector(name, change);
  return { element: h("label", { className: "picker" }, h("small", {}, name), select), show };
}
