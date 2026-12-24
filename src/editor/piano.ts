import { h } from "../dom";

const LOWEST = 48;
const HIGHEST = 96;
const BLACK = new Set([1, 3, 6, 8, 10]);
const NAMES = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

const nameOf = (midi: number) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;

export function piano(press: (midi: number) => void) {
  const keys = new Map<number, HTMLButtonElement>();
  const make = (midi: number, className: string) => {
    const button = h("button", { className, ariaLabel: nameOf(midi), onclick: () => press(midi) }, midi % 12 === 0 ? nameOf(midi) : null);
    keys.set(midi, button);
    return button;
  };
  const whites = Array.from({ length: HIGHEST - LOWEST + 1 }, (_, at) => LOWEST + at).filter((midi) => !BLACK.has(midi % 12));
  const element = h("div", { className: "piano" }, ...whites.map((midi) =>
    h("div", { className: "slot" }, make(midi, "white"), midi < HIGHEST && BLACK.has((midi + 1) % 12) ? make(midi + 1, "black") : null),
  ));

  function reveal(midi: number, behavior: ScrollBehavior = "smooth") {
    const slot = keys.get(Math.min(HIGHEST, Math.max(LOWEST, midi)))!.parentElement!;
    const [left, right] = [slot.offsetLeft - element.scrollLeft, slot.offsetLeft + slot.offsetWidth - element.scrollLeft];
    if (left < slot.offsetWidth || right > element.clientWidth - slot.offsetWidth) element.scrollTo({ left: slot.offsetLeft - element.clientWidth / 2, behavior });
  }

  function show({ on, tones }: { on?: number; tones: Set<number> }) {
    keys.forEach((button, midi) => {
      button.classList.toggle("on", midi === on);
      button.classList.toggle("tone", tones.has(midi % 12));
    });
  }

  return { element, show, reveal };
}
