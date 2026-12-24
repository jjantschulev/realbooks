import { row, segments, toggle } from "../controls";
import { h, icon } from "../dom";
import { evenTimes, writtenIn } from "../music/arrangement";
import { MOST_TIMES, namesIn, ownBars, soloistsOf, tailOf, timesOf, type Block, type Soloist } from "../music/blocks";
import type { Chart } from "../music/chart";
import { READY, readyMade } from "../music/readymade";
import { loop, trades, trading } from "../music/recommend";
import { reorderable } from "../reorder";
import { detailOf, nameOf } from "./names";

type Options = {
  chart: Chart;
  recommended: Block[];
  now: () => Block[];
  change: (blocks: Block[]) => void;
  pick: (block: number) => void;
  write: (block: number) => void;
  share?: { ready: () => boolean; save: () => void; canReset: boolean; reset: () => void };
};
type Choice = { name: string; over: Block["over"]; times?: number };

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const TURNS = [2, 4, 8, 0];
const TAG = { over: { last: 4 }, times: 2 };
const WITH: Record<string, Soloist[] | undefined> = { You: undefined, Bass: ["bass"], Drums: ["drums"], Trade: ["you", "drums"] };
const PARTNERS: { name: string; value: Soloist[] }[] = [{ name: "Drums", value: ["you", "drums"] }, { name: "Bass", value: ["you", "bass"] }, { name: "Both", value: ["you", "bass", "drums"] }];

const cleaned = (block: Block): Block => Object.fromEntries(Object.entries(block).filter(([field, value]) => value !== undefined && !(field === "times" && value === 1))) as Block;
const chip = (name: string, isOn: boolean, onclick: () => void) => h("button", { className: isOn ? "chip on" : "chip", ariaPressed: String(isOn), onclick }, name);

export type StructurePanel = { elements: HTMLElement[]; show: () => void; follow: (block: number | undefined) => void };

export function structurePanel({ chart, recommended, now, change, pick, write, share }: Options): StructurePanel {
  const written = writtenIn(chart);
  const { sections } = written.form;
  const all = sections.map(({ name }) => name);
  const presets = [{ name: "Performance", value: recommended }, { name: "Loop", value: loop() }, { name: "Trading", value: trading(chart) }];
  const mode = h("div", { className: "mode" });
  const list = h("div", { className: "blocks" });
  const adding = h("div", { className: "chips adding" });
  const sharing = h("div", { className: "sharing" });
  let open: number | undefined;
  let playing: number | undefined;

  const put = (index: number, next: Block) => change(now().map((block, at) => (at === index ? cleaned(next) : block)));
  const remove = (index: number) => {
    open = undefined;
    change(now().filter((_, at) => at !== index));
  };

  const introductions = (): Choice[] => [
    ...(written.intro.bars.length ? [{ name: "Written", over: undefined }] : []),
    { name: "Last 8", over: { last: 8 } }, { name: "Last 4", over: { last: 4 } },
    ...Object.entries(READY.intro).map(([name, changes]) => ({ name, over: readyMade(chart, changes) })),
  ];
  const endings = (): Choice[] => [
    { name: written.coda.bars.length ? "Coda" : "Last Chord", over: undefined }, { name: "Tag", ...TAG },
    ...Object.entries(READY.ending).map(([name, changes]) => ({ name, over: readyMade(chart, changes) })),
  ];

  const removal = (index: number, block: Block) => h("button", { className: "nudge danger", ariaLabel: `Remove ${nameOf(block)}`, disabled: now().length === 1, onclick: () => remove(index) }, icon("trash"));

  const chosenBars = (index: number, block: Block, choices: Choice[]) => [
    h("div", { className: "chips" },
      ...choices.map(({ name, over, times }) => chip(name, isSame(over, block.over) && timesOf(block) === (times ?? 1), () => put(index, { ...block, over, times }))),
      h("button", { className: `chip write${ownBars(block) && !choices.some(({ over }) => isSame(over, block.over)) ? " on" : ""}`, ariaLabel: `Write ${nameOf(block)}`, onclick: () => write(index) }, icon("edit")),
      removal(index, block),
    ),
  ];

  function sectionChips(index: number, block: Block) {
    if (all.length < 2) return [];
    const chosen = namesIn(block) ?? all;
    return [h("div", { className: "chips", role: "group", ariaLabel: "Sections" }, ...all.map((name) => chip(name, chosen.includes(name), () => {
      const next = all.filter((each) => (each === name ? !chosen.includes(each) : chosen.includes(each)));
      if (next.length) put(index, { ...block, over: next.length === all.length ? undefined : next });
    })))];
  }

  const lengthOf = (block: Block) => {
    const names = namesIn(block);
    return sections.filter(({ name }) => !names || names.includes(name)).reduce((sum, { bars }) => sum + bars, 0);
  };
  const traded = (block: Block): Block => ({ ...block, times: timesOf(block) && evenTimes(block, lengthOf(block)) });

  function soloOptions(index: number, block: Block) {
    const by = soloistsOf(block);
    const who = by.length > 1 ? "Trade" : by[0] === "bass" ? "Bass" : by[0] === "drums" ? "Drums" : "You";
    const pickWho = (name: string) => {
      const next = { ...block, by: WITH[name], every: name === "Trade" ? 4 : undefined };
      put(index, name === "Trade" ? traded(next) : next);
    };
    return [
      row("Solo", segments("Solo", Object.keys(WITH).map((name) => ({ name, value: name })), who, pickWho)),
      ...(by.length > 1 ? [
        row("With", segments("With", PARTNERS, PARTNERS.find(({ value }) => isSame(value, by))?.value ?? by, (value) => put(index, traded({ ...block, by: value })))),
        row("Bars", segments("Bars each", TURNS.map((value) => ({ name: value ? String(value) : "Chorus", value })), block.every ?? 0, (every) => put(index, traded({ ...block, every: every || undefined })))),
      ] : []),
    ];
  }

  const options = (index: number, block: Block) => {
    const isForm = block.play === "head" || block.play === "solo";
    const choices = block.play === "intro" ? introductions() : endings();
    return h("div", { className: "options" },
      ...(!isForm ? chosenBars(index, block, choices) : [
        ...(block.play === "solo" ? soloOptions(index, block) : []),
        ...sectionChips(index, block),
        h("div", { className: "last" }, h("span", {}, "Until I Move On"), toggle("Until I Move On", timesOf(block) === 0, (on) => put(index, { ...block, times: on ? 0 : 1 })), removal(index, block)),
      ]),
    );
  };

  function count(index: number, block: Block) {
    const times = timesOf(block);
    const nudge = (name: "minus" | "plus", next: number, isOff: boolean) => h("button", { className: "nudge", ariaLabel: `${name === "plus" ? "More" : "Less"} ${nameOf(block)}`, disabled: isOff, onclick: () => put(index, { ...block, times: next }) }, icon(name));
    return h("span", { className: "count" }, nudge("minus", times - 1, times <= 1), h("output", {}, times ? String(times) : "∞"), nudge("plus", times + 1, times === 0 || times >= MOST_TIMES));
  }

  const isCounted = (block: Block) => block.play === "head" || block.play === "solo" || tailOf(block) !== undefined;

  function blockRow(block: Block, index: number) {
    const isOpen = index === open;
    return h("section", { className: ["block-row", isOpen && "open", index === playing && "now"].filter(Boolean).join(" ") },
      h("div", { className: "line" },
        h("span", { className: "drag", ariaHidden: "true" }, icon("grip")),
        h("button", { className: "name", ariaLabel: `Play ${nameOf(block)}`, onclick: () => pick(index) }, nameOf(block)),
        h("button", { className: "detail", ariaExpanded: String(isOpen), onclick: () => {
          open = isOpen ? undefined : index;
          show();
        } }, h("span", {}, detailOf(block, written.coda.bars.length > 0)), icon("back")),
        isCounted(block) && count(index, block),
      ),
      isOpen && options(index, block),
    );
  }

  function add(block: Block) {
    const blocks = now();
    const ending = blocks.findIndex(({ play }) => play === "ending");
    const lastSolo = blocks.findLastIndex(({ play }) => play === "solo");
    const firstHead = blocks.findIndex(({ play }) => play === "head");
    const at = block.play === "intro" ? 0 : block.play === "ending" ? blocks.length : block.play === "solo" && (lastSolo >= 0 || firstHead >= 0) ? (lastSolo >= 0 ? lastSolo : firstHead) + 1 : ending < 0 ? blocks.length : ending;
    open = undefined;
    change([...blocks.slice(0, at), block, ...blocks.slice(at)]);
  }

  function additions(): Block[] {
    const has = (play: Block["play"]) => now().some((block) => block.play === play);
    return [
      ...(has("intro") ? [] : [{ play: "intro", ...(!written.intro.bars.length && { over: { last: 8 } }) } as Block]),
      { play: "head" }, { play: "solo" }, trades(chart), { play: "solo", by: ["drums"] }, { play: "solo", by: ["bass"] },
      ...(has("ending") ? [] : [{ play: "ending" } as Block]),
    ];
  }

  function show() {
    const blocks = now();
    mode.replaceChildren(segments("Structure", presets, presets.find(({ value }) => isSame(value, blocks))?.value ?? [], (value) => {
      open = undefined;
      change(value);
    }));
    list.replaceChildren(...blocks.map(blockRow));
    adding.replaceChildren(...additions().map((block) => h("button", { className: "chip add", ariaLabel: `Add ${nameOf(block)}`, onclick: () => add(block) }, icon("plus"), nameOf(block))));
    sharing.replaceChildren(...(share?.ready() ? [h("button", { className: "text", textContent: "Use for Everyone", onclick: share.save })] : share?.canReset ? [h("button", { className: "text", textContent: "Automatic for Everyone", onclick: share.reset })] : []));
  }

  reorderable({ list, handle: ".drag", moved: (from, to) => {
    const blocks = now();
    const others = blocks.filter((_, at) => at !== from);
    open = undefined;
    change([...others.slice(0, to), blocks[from], ...others.slice(to)]);
  } });
  show();
  return {
    elements: [mode, list, adding, sharing],
    show,
    follow(block) {
      if (block === playing) return;
      playing = block;
      [...list.children].forEach((each, at) => each.classList.toggle("now", at === playing));
    },
  };
}
