import { account, isAdmin } from "./account";
import { avatar } from "./avatar";
import { bandPanel, type BandPanel } from "./band-panel";
import { GROOVES, grooveFor, kitFor } from "./band/grooves";
import { createPlayer, type Session } from "./band/player";
import { soundFiles, soundPath } from "./band/sampler";
import { tastesOf } from "./band/taste";
import { BOOKS } from "./books";
import type { Song } from "./catalog";
import { removeVariation, saveChords, saveLyrics, saveVariation, type SongChart } from "./charts";
import { h, icon } from "./dom";
import { editor, plainHeading, variationHeading } from "./editor";
import { spot } from "./music/changes";
import { hasAlternates, type Chart, type ChordEvent } from "./music/chart";
import { setLyrics } from "./music/lyrics";
import { intervalTo, transposeChart } from "./music/transpose";
import { applyChanges, chordsIn, rewriteChords, toOriginalKey, toReadingKey, type Changes, type SharedVariation, type Variation } from "./music/variation";
import { scanImage } from "./pager";
import { keyPanel, layersPanel, minorOf, prettyKey } from "./panels";
import { menuItem } from "./popover";
import { createSaver } from "./saver";
import { bandSettings, layers, practice, practiceOf, setPractice, SHEET_MODES, sheetDisplay, type SheetMode } from "./settings";
import { annotate } from "./sheet/annotate";
import { read, readChords } from "./sheet/engrave";
import { printToFit, printToWidth, type Print } from "./sheet/fit";
import { toSvg } from "./sheet/paint";
import { spotsOf, type Box } from "./sheet/shapes";
import type { MakeStage } from "./stage";
import { toast } from "./toast";
import { wordsEditor } from "./words";

const MODES: Record<SheetMode, string> = { fit: "Fit Page", fill: "Fill Width", compare: "With Scan" };
const FULL_VOLUME = 0.8;

const grooveOf = (song: Song) => GROOVES.find(({ id }) => id === practiceOf(song.slug).groove) ?? grooveFor(song.style.id);

const kitOf = (song: Song) => kitFor(grooveOf(song), bandSettings.get().kit);

export const soundsOf = (song: Song) => soundFiles(kitOf(song), bandSettings.get().sound).map(soundPath);

export const chartStage = (song: Song, file: SongChart, startVariation: string | undefined, host: { element: HTMLElement; footer: HTMLElement }): MakeStage => ({ refresh, popovers, moved }) => {
  let original = file.chart;
  let variations = file.variations;
  let words = file.lyrics;
  let chosen = variations.find(({ id }) => id === startVariation)?.id;
  let editing: { element: HTMLElement; show: (bar: number, index: number) => void } | undefined;
  let selected = { bar: file.chart.bars.findIndex(({ pickup }) => !pickup), index: 0 };
  let playing: number | undefined;
  let chart: Chart;
  let print: Print;
  let symbols: Map<string, Box>;
  let untouched: { id: string; from: string | undefined } | undefined;

  const ink = h("div", { className: "ink" });
  const playhead = h("div", { className: "playhead", hidden: true });
  const selection = h("div", { className: "selection", hidden: true });
  const paper = h("div", { className: "paper" }, playhead, selection, ink);
  const pane = h("div", { className: "pane" }, paper);
  const scans = h("div", { className: "scans" });
  host.element.replaceChildren(pane, scans);

  const { source } = file.chart;
  const sourceBook = BOOKS.find(({ id }) => id === source.book)!;
  const sourceEnd = song.scans.find(({ book, page }) => book === sourceBook && page === source.page)?.end ?? source.page;
  const images = Array.from({ length: Math.min(2, sourceEnd - source.page + 1) }, (_, at) => scanImage(sourceBook, source.page + at));
  scans.append(...images.map(({ element }) => element));

  const variation = () => variations.find(({ id }) => id === chosen);
  const key = () => practiceOf(song.slug).key ?? original.key;
  const tempo = () => practiceOf(song.slug).tempo ?? original.tempo;
  const groove = () => grooveOf(song);
  const printed = { tempo: original.tempo, groove: grooveFor(song.style.id).id, key: original.key };
  const practise = (change: Partial<typeof printed>) =>
    setPractice(song.slug, Object.fromEntries(Object.entries(change).map(([field, value]) => [field, value === printed[field as keyof typeof printed] ? undefined : value])));

  function session(): Session {
    const { sound, bassOn, drumsOn, bass, drums, bassTouch, drumsTouch, swing, choruses } = bandSettings.get();
    const tastes = tastesOf({ bass: bassTouch, drums: drumsTouch });
    return { chart, groove: groove(), kit: kitOf(song), tempo: tempo(), swing, tastes, choruses: choruses || Infinity, bass: sound, volumes: { bass: bassOn ? bass / FULL_VOLUME : 0, drums: drumsOn ? drums / FULL_VOLUME : 0 } };
  }

  function compose() {
    chart = applyChanges(transposeChart(original, key()), toReadingKey(variation()?.chords ?? {}, intervalTo(original.key, key())));
    draw();
    void player.change(session()).catch(soundsFailed);
  }

  function draw() {
    const { mode } = sheetDisplay.get();
    const { melody, functions, tones, alternates, lyrics } = layers.get();
    host.element.dataset.mode = mode;
    if (mode === "compare") images.forEach(({ load }) => load());
    const size = { width: pane.clientWidth, height: pane.clientHeight };
    if (!size.width || !size.height) return;
    const marks = annotate(chart);
    const reading = (melody ? read : readChords)(chart, { ...(tones && { notes: marks.notes }), ...(functions && { chords: marks.chords, links: marks.links }), ...(alternates && { alternates: marks.alternates }), ...(lyrics && { lyrics: setLyrics(chart, words).lyrics }) });
    print = mode === "fill" ? printToWidth(reading, size.width) : printToFit(reading, size);
    const { page, space, margin } = print;
    symbols = spotsOf(page.shapes);
    ink.innerHTML = toSvg(page, margin);
    paper.style.width = `${(page.width + margin.x * 2) * space}px`;
    paper.style.height = `${(page.height + margin.y * 2) * space}px`;
    point();
  }

  const placeOver = (element: HTMLElement, box: Box | undefined, around: { x: number; y: number }) => {
    element.hidden = !box;
    if (!box) return;
    const { space, margin } = print;
    const [left, top] = [(box.left + margin.x - around.x) * space, (box.top + margin.y - around.y) * space];
    Object.assign(element.style, { transform: `translate(${left}px, ${top}px)`, width: `${(box.right - box.left + around.x * 2) * space}px`, height: `${(box.bottom - box.top + around.y * 2) * space}px` });
  };

  function point() {
    if (!print) return;
    placeOver(playhead, playing === undefined ? undefined : print.page.bars.get(playing), { x: 0, y: 1 });
    placeOver(selection, editing && (symbols.get(spot(selected.bar, selected.index)) ?? print.page.bars.get(selected.bar)), { x: 0.6, y: 0.5 });
  }

  function follow(bar: number | undefined) {
    const box = bar === undefined ? undefined : print.page.bars.get(bar);
    if (!box || pane.scrollHeight <= pane.clientHeight + 4) return;
    const top = (box.top + print.margin.y) * print.space;
    if (top - pane.scrollTop < 60 || top - pane.scrollTop > pane.clientHeight * 0.6) pane.scrollTo({ top: top - pane.clientHeight * 0.22, behavior: "smooth" });
  }

  let awake: WakeLockSentinel | undefined;
  const stayAwake = async (on: boolean) => {
    await awake?.release().catch(() => undefined);
    awake = on ? await navigator.wakeLock?.request("screen").catch(() => undefined) : undefined;
  };
  const soundsFailed = (error: unknown) => {
    console.error(error);
    toast("The sounds did not load. Check your connection.");
  };
  const player = createPlayer({
    state(state) {
      play.classList.toggle("busy", state === "loading");
      play.replaceChildren(icon(state === "stopped" ? "play" : "stop"));
      play.ariaLabel = state === "stopped" ? "Play" : "Stop";
      void stayAwake(state === "playing");
    },
    bar(bar) {
      playing = bar;
      point();
      follow(bar);
    },
  });

  const play = h("button", { className: "play", ariaLabel: "Play" }, icon("play"));
  play.onclick = () => (play.ariaLabel === "Stop" ? player.stop() : void player.start(session()).catch(soundsFailed));
  const band = h("button", { className: "band", ariaLabel: "Band" });
  const keys = h("button", { className: "key", ariaLabel: "Key" });
  const show = h("button", { className: "layers", ariaLabel: "Show" }, icon("layers"));
  const pencil = h("button", { className: "pencil", ariaLabel: "Edit chords" }, icon("edit"));
  const bandMenu = h("div", { className: "menu up left panel band-panel" });
  let bandWindow: BandPanel | undefined;
  popovers.ignore(play);
  const keyMenu = h("div", { className: "menu up panel" });
  const showMenu = h("div", { className: "menu up panel" });
  const pencilMenu = h("div", { className: "menu up" },
    menuItem({ label: "Edit Clean Chart", leading: icon("chart"), select: () => edit(originalDraft()) }),
    menuItem({ label: "New Variation", leading: icon("plus"), select: create }),
  );
  popovers.attach(band, bandMenu, () => {
    bandWindow = bandPanel({ now: () => ({ tempo: tempo(), groove: groove().id }), original: printed, change: practise, renew: player.renew });
    bandMenu.replaceChildren(...bandWindow.elements);
  });
  popovers.attach(keys, keyMenu, () => keyMenu.replaceChildren(keyPanel(original.key, key(), (value) => {
    popovers.close();
    practise({ key: value });
  })));
  popovers.attach(show, showMenu, () => showMenu.replaceChildren(...layersPanel(chart, { exist: words.trim() !== "", ...(isAdmin() && { edit: write }) })));
  const editable = () => (chosen ? variation()!.mine : isAdmin());
  const editCurrent = () => (!editable() ? create() : edit(chosen ? variationDraft() : originalDraft()));
  popovers.attach(pencil, pencilMenu, () => {
    if (!chosen && isAdmin()) return true;
    editCurrent();
    return false;
  });
  const tools = [play, band, h("span", { className: "gap" }), keys, show, pencil, bandMenu, keyMenu, showMenu, pencilMenu];

  function label() {
    const { melody, functions, tones, alternates, lyrics } = layers.get();
    band.replaceChildren(h("span", {}, groove().name), h("small", {}, `♩ = ${tempo()}`));
    keys.replaceChildren(h("span", {}, prettyKey(key())), h("small", {}, minorOf(key())));
    keys.classList.toggle("on", key() !== printed.key);
    band.classList.toggle("on", tempo() !== printed.tempo || groove().id !== printed.groove);
    show.classList.toggle("on", !melody || functions || tones || (alternates && hasAlternates(original)) || (lyrics && words.trim() !== ""));
    refresh();
  }

  const variationSaver = createSaver((sent: Variation) => saveVariation(song.slug, sent));
  const originalSaver = createSaver((sent: Changes) => saveChords(song.slug, sent));
  const lyricsSaver = createSaver((sent: string) => saveLyrics(song.slug, sent));
  const save = () => void (variationSaver.flush(), originalSaver.flush(), lyricsSaver.flush());

  function update(change: Partial<Variation>) {
    const next = { ...variation()!, ...change };
    untouched = undefined;
    variations = variations.map((each) => (each.id === next.id ? next : each));
    variationSaver.put(next);
  }

  function choose(id: string | undefined) {
    save();
    chosen = id;
    close();
    moved({ chart: true, variation: id });
    compose();
    label();
  }

  function create() {
    const names = new Set(variations.map(({ name }) => name));
    let number = 1;
    while (names.has(`Variation ${number}`)) number++;
    const { name, picture } = account()!;
    const made: SharedVariation = { id: crypto.randomUUID(), name: `Variation ${number}`, chords: { ...variation()?.chords }, author: { name, picture }, mine: true };
    const from = untouched ? untouched.from : chosen;
    variations = [...variations, made];
    choose(made.id);
    untouched = { id: made.id, from };
    edit(variationDraft());
  }

  type Draft = { heading: HTMLElement[]; put: (bar: number, chords: ChordEvent[]) => void; reset: (bar: number) => void; isChanged: (bar: number) => boolean };

  const variationDraft = (): Draft => ({
    heading: variationHeading(variation()!.name, {
      rename(name) {
        update({ name });
        refresh();
      },
      remove() {
        const gone = variation()!;
        if (!confirm(`Delete “${gone.name}”?`)) return;
        variationSaver.drop();
        variations = variations.filter(({ id }) => id !== gone.id);
        choose(undefined);
        removeVariation(song.slug, gone.id).catch(() => toast("The variation is not deleted. Check your connection."));
      },
    }),
    put: (bar, chords) => update({ chords: { ...variation()!.chords, [bar]: chords } }),
    reset(bar) {
      const { [bar]: _, ...others } = variation()!.chords;
      update({ chords: others });
    },
    isChanged: (bar) => variation()!.chords[bar] !== undefined,
  });

  function originalDraft(): Draft {
    const before = original;
    let fixes: Changes = {};
    const put = (bar: number, chords: ChordEvent[]) => {
      fixes = { ...fixes, [bar]: chords };
      original = rewriteChords(before, fixes);
      originalSaver.put(fixes);
    };
    return {
      heading: plainHeading("Clean Chart"),
      put,
      reset: (bar) => put(bar, before.bars[bar].chords ?? []),
      isChanged: (bar) => JSON.stringify(original.bars[bar].chords) !== JSON.stringify(before.bars[bar].chords),
    };
  }

  function edit(draft: Draft) {
    popovers.close();
    const pad = editor(draft.heading, {
      change(bar: number, chords: ChordEvent[]) {
        draft.put(bar, toOriginalKey({ [bar]: chords }, intervalTo(key(), original.key))[bar]);
        compose();
      },
      reset(bar) {
        draft.reset(bar);
        compose();
        select(bar, 0);
      },
      select,
      done: finish,
    });
    editing = { element: pad.element, show: (bar, index) => pad.show({ chart, bar, index, isChanged: draft.isChanged(bar) }) };
    host.footer.replaceChildren(editing.element);
    host.element.classList.add("editing");
    select(selected.bar, 0);
  }

  function write() {
    popovers.close();
    layers.update((state) => ({ ...state, melody: true, lyrics: true }));
    const report = () => pen.report(setLyrics(chart, words).leftOut);
    const pen = wordsEditor({
      text: words,
      change(text) {
        words = text;
        lyricsSaver.put(text);
        draw();
        report();
      },
      done: finish,
    });
    report();
    host.footer.replaceChildren(pen.element);
    pen.focus();
  }

  function finish() {
    const unused = untouched;
    close();
    if (unused) choose(unused.from);
  }

  function close() {
    variations = variations.filter(({ id }) => id !== untouched?.id);
    untouched = undefined;
    editing = undefined;
    host.element.classList.remove("editing");
    host.footer.replaceChildren(...tools);
    point();
    label();
    save();
  }

  function select(bar: number, index: number) {
    selected = { bar, index };
    editing?.show(bar, index);
    point();
  }

  const within = ({ left, right, top, bottom }: Box, [x, y]: number[], room: number) => x > left - room && x < right + room && y > top - room && y < bottom + room;

  pane.addEventListener("click", (event) => {
    const { left, top } = paper.getBoundingClientRect();
    const { space, margin, page } = print;
    const point = [(event.clientX - left) / space - margin.x, (event.clientY - top) / space - margin.y];
    const symbol = [...symbols].find(([, box]) => within(box, point, 0.8))?.[0];
    if (symbol) {
      const [bar, index] = symbol.split(":").map(Number);
      if (!editing) editCurrent();
      return select(bar, index);
    }
    if (!editing) return;
    const bar = [...page.bars].find(([at, box]) => !chart.bars[at].pickup && within({ ...box, top: box.top - 4 }, point, 1))?.[0];
    if (bar === undefined) return;
    const passed = chordsIn(chart, bar).findLastIndex((_, index) => (symbols.get(spot(bar, index))?.left ?? Infinity) <= point[0]);
    select(bar, Math.max(0, passed));
  });

  const resized = new ResizeObserver(() => draw());
  const unsubscribe = [
    sheetDisplay.subscribe(draw),
    layers.subscribe(() => (draw(), label())),
    bandSettings.subscribe(() => {
      bandWindow?.show();
      void player.change(session()).catch(soundsFailed);
    }),
    practice.subscribe(() => {
      if (key() === chart.key) void player.change(session()).catch(soundsFailed);
      else compose();
      bandWindow?.show();
      label();
    }),
  ];

  host.footer.replaceChildren(...tools);
  compose();
  label();
  resized.observe(pane);
  window.addEventListener("pagehide", save);

  return {
    element: host.element,
    footer: host.footer,
    heading: () => ({ title: song.title, subtitle: [original.composer, variation()?.name, variation()?.mine === false && variation()!.author.name].filter(Boolean).join(" · ") }),
    display() {
      const { mode } = sheetDisplay.get();
      return { icon: mode, items: SHEET_MODES.map((option) => ({ label: MODES[option], leading: icon(option), checked: option === mode, select: () => (sheetDisplay.set({ mode: option }), label()) })) };
    },
    versions: () => [
      { label: "Clean Chart", leading: icon("chart"), checked: !chosen, select: () => choose(undefined) },
      ...variations.map(({ id, name, author, mine }) => ({ label: name, note: mine ? undefined : author.name, leading: avatar(author), checked: id === chosen, select: () => choose(id) })),
      { label: "New Variation", leading: icon("plus"), select: create },
    ],
    advance(direction) {
      const room = direction > 0 ? pane.scrollHeight - pane.clientHeight - pane.scrollTop : pane.scrollTop;
      if (room <= 4) return false;
      pane.scrollBy({ top: direction * pane.clientHeight * 0.85, behavior: "smooth" });
      return true;
    },
    isEditing: () => editing !== undefined,
    destroy() {
      player.stop();
      resized.disconnect();
      unsubscribe.forEach((off) => off());
      window.removeEventListener("pagehide", save);
      save();
    },
  };
};
