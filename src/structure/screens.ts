import { action, cluster, counter, link, option, popup, row, segments, toggle } from "../controls";
import { h, icon } from "../dom";
import { evenTimes, writtenIn } from "../music/arrangement";
import { MOST_TIMES, namesIn, ownBars, soloistsOf, tailOf, timesOf, type Block, type Soloist } from "../music/blocks";
import type { Chart } from "../music/chart";
import { READY, readyMade } from "../music/readymade";
import { loop, trades, trading } from "../music/recommend";
import { reorderable } from "../reorder";
import type { MakeScreen } from "../stack";
import { detailOf, nameOf } from "./names";

export type StructureOptions = {
  chart: Chart;
  recommended: Block[];
  now: () => Block[];
  playing: () => number | undefined;
  change: (blocks: Block[]) => void;
  play: (block: number) => void;
  write: (block: number) => void;
  share?: { ready: () => boolean; save: () => void; canReset: boolean; reset: () => void };
};
type Choice = { name: string; over: Block["over"]; times?: number };

const TURNS = [2, 4, 8, 0];
const SOLOISTS: { name: string; by: Soloist[] }[] = [
  { name: "You", by: ["you"] },
  { name: "Bass", by: ["bass"] },
  { name: "Drums", by: ["drums"] },
  { name: "Trade with Drums", by: ["you", "drums"] },
  { name: "Trade with Bass", by: ["you", "bass"] },
  { name: "Trade with Both", by: ["you", "bass", "drums"] },
];

const isForm = ({ play }: Block) => play === "head" || play === "solo";
const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const cleaned = (block: Block): Block => Object.fromEntries(Object.entries(block).filter(([field, value]) => value !== undefined && !(field === "times" && value === 1))) as Block;

const presetsOf = ({ chart, recommended }: StructureOptions) => [{ name: "Performance", value: recommended }, { name: "Loop", value: loop() }, { name: "Trading", value: trading(chart) }];
const presetOf = (options: StructureOptions) => presetsOf(options).find(({ value }) => isSame(value, options.now()))?.name;
export const structureName = (options: StructureOptions) => presetOf(options) ?? "Custom";

function placeFor({ play }: Block, blocks: Block[]) {
  const solo = blocks.findLastIndex((block) => block.play === "solo");
  const head = blocks.findIndex((block) => block.play === "head");
  const ending = blocks.findIndex((block) => block.play === "ending");
  const end = ending < 0 ? blocks.length : ending;
  const afterSolos = solo >= 0 ? solo + 1 : head >= 0 ? head + 1 : end;
  return { intro: 0, head: end, solo: afterSolos, ending: blocks.length }[play];
}

const addScreen = ({ chart, now, change }: StructureOptions): MakeScreen => (stack) => {
  const has = (play: Block["play"]) => now().some((block) => block.play === play);
  const blocks: Block[] = [
    ...(has("intro") ? [] : [{ play: "intro", ...(!writtenIn(chart).intro.bars.length && { over: { last: 8 } }) } as Block]),
    { play: "head" }, { play: "solo" }, trades(chart), { play: "solo", by: ["bass"] }, { play: "solo", by: ["drums"] },
    ...(has("ending") ? [] : [{ play: "ending" } as Block]),
  ];
  const add = (block: Block) => {
    const at = placeFor(block, now());
    stack.back();
    change([...now().slice(0, at), block, ...now().slice(at)]);
  };
  return { title: () => "Add", elements: [cluster(undefined, ...blocks.map((block) => action(nameOf(block), () => add(block))))] };
};

const blockScreen = (options: StructureOptions, index: number): MakeScreen => (stack) => {
  const { chart, now, change, play, write } = options;
  const written = writtenIn(chart);
  const { sections } = written.form;
  const all = sections.map(({ name }) => name);
  const block = () => now()[index];
  const put = (next: Partial<Block>) => change(now().map((each, at) => (at === index ? cleaned({ ...each, ...next }) : each)));

  const times = counter("Times", { min: 1, max: MOST_TIMES, step: 1 }, (value) => put({ times: value }));
  const count = row("Times", times.element);
  const endless = toggle("Until I Move On", timesOf(block()) === 0, (on) => put({ times: on ? 0 : 1 }));
  const repeats = cluster(undefined, count, isForm(block()) && row("Until I Move On", endless));

  const lengthOf = (each: Block) => {
    const names = namesIn(each);
    return sections.filter(({ name }) => !names || names.includes(name)).reduce((sum, { bars }) => sum + bars, 0);
  };
  const trade = (next: Partial<Block>) => {
    const traded = { ...block(), ...next };
    put({ ...next, times: timesOf(traded) && (soloistsOf(traded).length > 1 ? evenTimes(traded, lengthOf(traded)) : timesOf(traded)) });
  };
  const soloist = popup("Soloist", SOLOISTS.map(({ name }) => ({ name, value: name })), (name) => {
    const { by } = SOLOISTS.find((each) => each.name === name)!;
    trade({ by: by[0] === "you" && by.length === 1 ? undefined : by, every: by.length > 1 ? soloistsOf(block()).length > 1 ? block().every : 4 : undefined });
  });
  const each = segments("Bars each", TURNS.map((value) => ({ name: value ? String(value) : "Chorus", value })), (every) => trade({ every: every || undefined }));
  const turns = row("Bars Each", each.element);
  const solo = cluster(undefined, row("Soloist", soloist.element), turns);

  const chips = h("div", { className: "chips", role: "group", ariaLabel: "Sections" });
  const parts = h("section", { className: "cluster", hidden: !isForm(block()) || all.length < 2 }, h("h3", {}, "Sections"), chips);
  const showParts = () => {
    const chosen = namesIn(block()) ?? all;
    chips.replaceChildren(...all.map((name) => {
      const isOn = chosen.includes(name);
      const next = all.filter((other) => (other === name ? !isOn : chosen.includes(other)));
      return h("button", { className: isOn ? "chip on" : "chip", ariaPressed: String(isOn), onclick: () => next.length && put({ over: next.length === all.length ? undefined : next }) }, name);
    }));
  };

  const ready = (kind: keyof typeof READY): Choice[] => Object.entries(READY[kind]).map(([name, changes]) => ({ name, over: readyMade(chart, changes) }));
  const choices: Choice[] = isForm(block()) ? [] : block().play === "intro"
    ? [...(written.intro.bars.length ? [{ name: "Written", over: undefined }] : []), { name: "Last 8 Bars", over: { last: 8 } }, { name: "Last 4 Bars", over: { last: 4 } }, ...ready("intro")]
    : [{ name: written.coda.bars.length ? "Coda" : "Last Chord", over: undefined }, { name: "Tag", over: { last: 4 }, times: 2 }, ...ready("ending")];
  const list = h("div", { className: "rows" });
  const picks = h("section", { className: "cluster", hidden: !choices.length }, list);
  const showPicks = () => {
    const chosen = choices.find(({ over }) => isSame(over, block().over));
    list.replaceChildren(
      ...choices.map((choice) => option(choice.name, choice === chosen, () => put({ over: choice.over, times: choice.times }))),
      option("Write Your Own", !chosen && ownBars(block()) !== undefined, () => write(index)),
    );
  };

  const remove = action("Remove", () => {
    stack.back();
    change(now().filter((_, at) => at !== index));
  }, "danger");

  return {
    title: () => nameOf(block()),
    elements: [solo, picks, repeats, parts, cluster(undefined, action("Play from Here", () => play(index)), now().length > 1 && remove)],
    show() {
      const by = soloistsOf(block());
      const isEndless = timesOf(block()) === 0;
      times.show(timesOf(block()));
      count.hidden = isEndless;
      endless.ariaChecked = String(isEndless);
      repeats.hidden = !isForm(block()) && tailOf(block()) === undefined;
      solo.hidden = block().play !== "solo";
      soloist.show(SOLOISTS.find((each) => isSame(each.by, by))?.name);
      turns.hidden = by.length < 2;
      each.show(block().every ?? 0);
      showParts();
      showPicks();
    },
  };
};

export const structureScreen = (options: StructureOptions): MakeScreen => (stack) => {
  const { chart, now, playing, change, share } = options;
  const hasCoda = writtenIn(chart).coda.bars.length > 0;
  const presets = presetsOf(options);
  const preset = segments("Structure", presets.map(({ name }) => ({ name, value: name })), (name) => change(presets.find((each) => each.name === name)!.value));
  const list = h("div", { className: "blocks" });
  const adding = link("Add", () => stack.push(addScreen(options)));
  adding.element.classList.add("add");
  const sharing = h("div", { className: "rows" });
  const sharingCluster = h("section", { className: "cluster" }, sharing);
  let isEditing = false;
  const edit = h("button", { className: "text", onclick() {
    isEditing = !isEditing;
    show();
  } });

  const blockRow = (block: Block, index: number) => {
    const times = timesOf(block);
    return h("div", { className: ["block-row", index === playing() && "now"].filter(Boolean).join(" ") },
      isEditing && h("button", { className: "remove", ariaLabel: `Remove ${nameOf(block)}`, disabled: now().length === 1, onclick: () => change(now().filter((_, at) => at !== index)) }, icon("minus")),
      h("button", { className: "row-control link", disabled: isEditing, onclick: () => stack.push(blockScreen(options, index)) },
        h("span", { className: "label" }, nameOf(block)),
        h("span", { className: "value" }, detailOf(block, hasCoda)),
        times !== 1 && h("b", {}, times ? `×${times}` : "∞"),
        !isEditing && icon("next"),
      ),
      isEditing && h("span", { className: "drag", ariaHidden: "true" }, icon("grip")),
    );
  };

  function show() {
    edit.textContent = isEditing ? "Done" : "Edit";
    preset.show(presetOf(options));
    list.replaceChildren(...now().map(blockRow));
    adding.element.hidden = isEditing;
    sharing.replaceChildren(...(share?.ready() ? [action("Use for Everyone", share.save)] : share?.canReset ? [action("Automatic for Everyone", share.reset)] : []));
    sharingCluster.hidden = !isEditing || !sharing.children.length;
  }

  reorderable({ list, handle: ".drag", moved(from, to) {
    const others = now().filter((_, at) => at !== from);
    change([...others.slice(0, to), now()[from], ...others.slice(to)]);
  } });

  return { title: () => "Structure", action: edit, elements: [preset.element, cluster(undefined, list, adding.element), sharingCluster], show };
};
