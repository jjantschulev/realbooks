import type { Spot } from "../band/player";
import { h, icon } from "../dom";
import type { Position } from "../music/arrangement";
import { timesOf, type Block } from "../music/blocks";
import { nameOf } from "./names";

type Options = { pick: (block: number) => void; more: () => void };

function titleOf({ pass: { block, at, times } }: Spot): [string, string] {
  const name = block.play === "solo" ? "Solo" : nameOf(block);
  return [name, times === 1 ? "" : times ? `${at.time} of ${times}` : String(at.time)];
}

function progressOf({ pass, index }: Spot) {
  return h("div", { className: "progress" }, ...pass.sections.map(({ name, from, bars }) => {
    const done = Math.min(1, Math.max(0, (index + 1 - from) / bars));
    const element = h("i", { className: index >= from && index < from + bars ? "current" : done === 1 ? "done" : "" }, name);
    element.style.setProperty("flex", String(bars));
    element.style.setProperty("--done", `${done * 100}%`);
    return element;
  }));
}

export function timeline({ pick, more }: Options) {
  const element = h("div", { className: "timeline", role: "group", ariaLabel: "Structure" });
  let blocks: Block[] = [];
  let spot: Spot | undefined;
  let cue: Position | undefined;

  function draw() {
    const now = spot?.pass.at.block;
    element.classList.toggle("playing", now !== undefined);
    element.replaceChildren(...blocks.map((block, index) => {
      const isNow = index === now;
      const [name, note] = isNow ? titleOf(spot!) : [nameOf(block), timesOf(block) === 1 ? "" : timesOf(block) ? `×${timesOf(block)}` : "∞"];
      const canAdd = isNow && block.play === "solo" && timesOf(block) > 0;
      const state = isNow ? "now" : cue?.block === index ? "next" : now !== undefined && index < now ? "past" : "";
      return h("div", { className: ["block", state, block.play].join(" ") },
        h("button", { className: "pick", ariaLabel: [name, note].filter(Boolean).join(" "), ...(isNow && { ariaCurrent: "true" }), onclick: () => pick(index) }, h("span", {}, name, note && h("small", {}, note)), isNow && progressOf(spot!)),
        canAdd && h("button", { className: "more", ariaLabel: "One more chorus", onclick: more }, icon("plus")),
      );
    }));
  }

  function reveal() {
    const block = element.querySelector<HTMLElement>(".now");
    if (block) element.scrollTo({ left: block.offsetLeft - (element.clientWidth - block.clientWidth) / 2, behavior: "smooth" });
  }

  return {
    element,
    show(next: Block[]) {
      blocks = next;
      draw();
    },
    follow(next: Spot | undefined) {
      const hasMoved = next?.pass.at.block !== spot?.pass.at.block;
      spot = next;
      draw();
      if (hasMoved) reveal();
    },
    cued(next: Position | undefined) {
      if (next?.block === cue?.block) return;
      cue = next;
      draw();
    },
  };
}
