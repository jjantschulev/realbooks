import type { Spot } from "../band/player";
import { h, icon } from "../dom";
import type { Position } from "../music/arrangement";
import { soloistsOf, timesOf, type Block } from "../music/blocks";
import { nameOf, PLAYERS } from "./names";

type Options = { pick: (block: number) => void; more: () => void };

const isTraded = ({ turns }: Spot["pass"]) => turns.length > 1;
const turnAt = ({ pass, index }: Spot) => pass.turns.findLast(({ from }) => from <= Math.min(index, pass.bars.length - 1)) ?? pass.turns[0];

function titleOf(spot: Spot): [string, string] {
  const { block, at, times } = spot.pass;
  const turn = turnAt(spot);
  if (soloistsOf(block).length > 1 && turn) {
    const left = Math.max(1, turn.from + turn.bars - spot.index);
    return [PLAYERS[turn.by], `${left} ${left === 1 ? "bar" : "bars"}`];
  }
  const name = block.play === "solo" ? nameOf(block).replace("Solos", "Solo") : nameOf(block);
  return [name, times === 1 ? "" : times ? `${at.time} of ${times}` : String(at.time)];
}

function progressOf({ pass, index }: Spot) {
  const parts = isTraded(pass) ? pass.turns.map(({ by, ...part }) => ({ ...part, name: PLAYERS[by], by })) : pass.sections.map((part) => ({ ...part, by: "you" as const }));
  return h("div", { className: isTraded(pass) ? "progress turns" : "progress" }, ...parts.map(({ name, from, bars, by }) => {
    const done = Math.min(1, Math.max(0, (index + 1 - from) / bars));
    const element = h("i", { className: [by, index >= from && index < from + bars ? "current" : done === 1 ? "done" : ""].join(" ") }, name);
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
