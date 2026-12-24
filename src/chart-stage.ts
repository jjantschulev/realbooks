import { account } from "./account";
import type { Person, SongFile } from "./api";
import { avatar } from "./avatar";
import { bandPanel, type BandPanel } from "./band-panel";
import { GROOVES, grooveFor, kitFor } from "./band/grooves";
import { createPlayer, type Session, type Spot } from "./band/player";
import { soundFiles, soundPath } from "./band/sampler";
import { tastesOf } from "./band/taste";
import type { Song } from "./catalog";
import { chartName, removeSong, removeVariation, saveLyrics, saveVariation, styleNamed } from "./charts";
import { h, icon } from "./dom";
import { saveSong } from "./drafts";
import { chordPad } from "./editor/chord-pad";
import { createEditor, type Editor } from "./editor/editor";
import { formPad } from "./editor/form-pad";
import { notePad } from "./editor/note-pad";
import { barsOf, evenTimes, stage, type Staged } from "./music/arrangement";
import { isArrangement, MOST_OWN_BARS, ownBars, timesOf, type Block } from "./music/blocks";
import { faultsInOwn, hasAlternates, hasNotes, lands, writtenPart, type Chart } from "./music/chart";
import { NO_CHORD } from "./music/chord";
import { withHeldChords } from "./music/edit/chords";
import type { Place } from "./music/edit/place";
import { withDetails, type Details } from "./music/edit/song";
import { setLyrics, type Lyrics } from "./music/lyrics";
import { recommended } from "./music/recommend";
import { spansOf } from "./music/timeline";
import { intervalTo, transposeChart } from "./music/transpose";
import { applyChanges, chordsIn, NAME_LIMIT, toOriginalKey, toReadingKey, type SharedVariation, type Variation } from "./music/variation";
import { scanImage } from "./pager";
import { keyPanel, layersPanel, minorOf, prettyKey } from "./panels";
import { menuItem } from "./popover";
import { sendEverything } from "./sender";
import { bandSettings, layers, practice, practiceOf, setPractice, SHEET_MODES, sheetDisplay, type SheetMode } from "./settings";
import { sheetView } from "./sheet-view";
import { annotate } from "./sheet/annotate";
import { read, readChords } from "./sheet/engrave";
import { songForm } from "./song-form";
import type { MakeStage } from "./stage";
import { structurePanel, type StructurePanel } from "./structure/panel";
import { timeline } from "./structure/timeline";
import { toast } from "./toast";
import { wordsEditor } from "./words";

const MODES: Record<SheetMode, string> = { fit: "Fit Page", fill: "Fill Width", compare: "With Scan" };
const FULL_VOLUME = 0.8;
const CHORD = /^\d+:\d+$/;
const REHEARSAL: Block[] = [{ play: "intro" }, { play: "head", times: 0 }, { play: "ending" }];

const later = (lyrics: Lyrics, bars: number): Lyrics => new Map([...lyrics].map(([spot, syllables]) => {
  const [bar, note] = spot.split(":").map(Number);
  return [`${bar + bars}:${note}`, syllables];
}));

const styleOf = ({ created, style }: Song, feel?: string) => (created ? styleNamed(feel ?? created.style) : style);
const grooveOf = (song: Song, feel?: string) => GROOVES.find(({ id }) => id === practiceOf(song.slug).groove) ?? grooveFor(styleOf(song, feel).id, feel);
const kitOf = (song: Song, feel?: string) => kitFor(grooveOf(song, feel), bandSettings.get().kit);

export const soundsOf = (song: Song) => soundFiles(kitOf(song), bandSettings.get().sound).map(soundPath);

function scansOf(song: Song, { source }: Chart) {
  const scan = song.scans.find(({ book, page }) => book.id === source?.book && page === source.page) ?? song.scans[0];
  return scan ? Array.from({ length: Math.min(2, scan.end - scan.page + 1) }, (_, at) => scanImage(scan.book, scan.page + at)) : [];
}

type Host = { element: HTMLElement; footer: HTMLElement; variation?: string; startEditing: boolean };

export const chartStage = (song: Song, file: SongFile, host: Host): MakeStage => ({ refresh, popovers, moved, close: leave }) => {
  let original = file.chart;
  let changedBy: Person | null = file.editor;
  let variations = file.variations;
  let words = file.lyrics;
  let chosen = variations.find(({ id }) => id === host.variation)?.id;
  let editing: { editor: Editor; actions: HTMLElement[] } | undefined;
  let spot: Spot | undefined;
  let added: number[] = [];
  let staged: Staged;
  let heard: Staged;
  let untouched: { id: string; from: string | undefined } | undefined;

  const view = sheetView();
  const playhead = h("div", { className: "playhead" });
  view.marks.append(playhead);
  const images = scansOf(song, original);
  host.element.replaceChildren(view.element, h("div", { className: "scans" }, ...images.map(({ element }) => element)));

  const variation = () => variations.find(({ id }) => id === chosen);
  const key = () => practiceOf(song.slug).key ?? original.key;
  const tempo = () => practiceOf(song.slug).tempo ?? original.tempo;
  const groove = () => grooveOf(song, original.feel);
  const printed = () => ({ tempo: original.tempo, groove: grooveFor(styleOf(song, original.feel).id, original.feel).id, key: original.key });
  const practise = (change: Partial<ReturnType<typeof printed>>) =>
    setPractice(song.slug, Object.fromEntries(Object.entries(change).map(([field, value]) => [field, value === printed()[field as keyof ReturnType<typeof printed>] ? undefined : value])));
  const usual = () => recommended(original, styleOf(song, original.feel).id);
  const arrangement = (): Block[] => {
    const own = practiceOf(song.slug).arrangement;
    const isPlayable = isArrangement(own) && own.every((block) => !ownBars(block) || !faultsInOwn(original, ownBars(block)!).length);
    return isPlayable ? own : usual();
  };
  const arrange = (blocks: Block[]) => {
    added = [];
    setPractice(song.slug, { arrangement: JSON.stringify(blocks) === JSON.stringify(usual()) ? undefined : blocks });
  };
  const mode = () => {
    const now = sheetDisplay.get().mode;
    return now === "compare" && !images.length ? "fit" : now;
  };

  const inReadingKey = () => transposeChart({ ...original, arrangement: arrangement() }, key());
  const varied = () => applyChanges(inReadingKey(), toReadingKey(variation()?.chords ?? {}, intervalTo(original.key, key())));

  function restage() {
    const base = editing ? editing.editor.chart() : varied();
    const blocks = editing ? REHEARSAL : base.arrangement!.map((block, at) => (added[at] ? { ...block, times: timesOf(block) + added[at] } : block));
    const part = song.created ? writtenPart(base) : base;
    const isWhole = part.bars.length === base.bars.length || blocks.some((block) => block.play === "ending" && ownBars(block));
    staged = stage(base, blocks);
    heard = isWhole ? staged : stage(part, blocks);
    line.show(blocks);
  }

  function session(): Session {
    const { sound, bassOn, drumsOn, bass, drums, bassTouch, drumsTouch, swing } = bandSettings.get();
    const tastes = tastesOf({ bass: bassTouch, drums: drumsTouch });
    return {
      staged: heard, groove: groove(), kit: kitOf(song, original.feel), tempo: tempo(), swing, tastes, bass: sound, melody: editing !== undefined,
      volumes: { bass: bassOn ? bass / FULL_VOLUME : 0, drums: drumsOn ? drums / FULL_VOLUME : 0 },
    };
  }
  const retune = () => void player.change(session()).catch(soundsFailed);

  function compose() {
    restage();
    draw();
    retune();
  }

  function draw() {
    host.element.dataset.mode = mode();
    if (mode() === "compare") images.forEach(({ load }) => load());
    if (editing) editing.editor.draw();
    else {
      const { melody, functions, tones, alternates, lyrics } = layers.get();
      const { chart, offset } = staged;
      const marks = annotate(chart);
      const shown = { ...(tones && { notes: marks.notes }), ...(functions && { chords: marks.chords, links: marks.links }), ...(alternates && { alternates: marks.alternates }), ...(lyrics && { lyrics: later(setLyrics(original, words).lyrics, offset) }) };
      view.draw((melody && hasNotes(chart) ? read : readChords)(chart, shown), mode() === "fill" ? "width" : "page");
    }
    point();
  }

  const playingBar = () => (spot ? view.bar(spot.pass.bars[Math.min(spot.index, spot.pass.bars.length - 1)]) : undefined);
  const point = () => view.place(playhead, playingBar(), { x: 0, y: 1 });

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
      if (state === "stopped" && added.length) {
        added = [];
        restage();
      }
      void stayAwake(state === "playing");
    },
    spot(next) {
      const hasMoved = next && next.index !== spot?.index;
      spot = next;
      point();
      if (hasMoved) view.reveal(playingBar(), { from: 0.22, to: 0.6 });
      line.follow(next);
      structureWindow?.follow(next?.pass.at.block);
    },
    cued: (cue) => {
      cued = cue !== undefined;
      line.cued(cue);
    },
  });
  let cued = false;

  function pick(block: number) {
    if (!player.isPlaying()) return void player.start(session(), { block }).catch(soundsFailed);
    if (block !== spot?.pass.at.block) player.jump({ block, time: 1 });
    else if (cued) player.stay();
    else structure.click();
  }
  function addChorus() {
    if (!spot) return;
    const { at, block, bars } = spot.pass;
    added[at.block] = (added[at.block] ?? 0) + evenTimes(block, bars.length);
    restage();
    retune();
  }
  const line = timeline({ pick, more: addChorus });

  const play = h("button", { className: "play", ariaLabel: "Play" }, icon("play"));
  play.onclick = () => (play.ariaLabel === "Stop" ? player.stop() : void player.start(session(), { bar: editing?.editor.bar() }).catch(soundsFailed));
  const band = h("button", { className: "band", ariaLabel: "Band" });
  const structure = h("button", { className: "structure", ariaLabel: "Structure" }, icon("structure"));
  const keys = h("button", { className: "key", ariaLabel: "Key" });
  const show = h("button", { className: "layers", ariaLabel: "Show" }, icon("layers"));
  const pencil = h("button", { className: "pencil", ariaLabel: "Edit" }, icon("edit"));
  const bandMenu = h("div", { className: "menu up left panel band-panel" });
  let bandWindow: BandPanel | undefined;
  popovers.ignore(play);
  popovers.ignore(line.element);
  const structureMenu = h("div", { className: "menu up panel structure-panel" });
  let structureWindow: StructurePanel | undefined;
  const keyMenu = h("div", { className: "menu up panel" });
  const showMenu = h("div", { className: "menu up panel" });
  const pencilMenu = h("div", { className: "menu up" },
    menuItem({ label: `Edit ${chartName(song)}`, leading: icon("chart"), select: () => editSong() }),
    menuItem({ label: "New Variation", leading: icon("plus"), select: () => create() }),
  );
  popovers.attach(band, bandMenu, () => {
    bandWindow = bandPanel({ now: () => ({ tempo: tempo(), groove: groove().id }), original: printed(), change: practise, renew: player.renew });
    bandMenu.replaceChildren(...bandWindow.elements);
  });
  popovers.attach(structure, structureMenu, () => {
    structureWindow = structurePanel({
      chart: original, recommended: usual(), now: arrangement, change: arrange, pick, write: editOwn,
      ...(file.editable && !chosen && { share: { ready: () => practiceOf(song.slug).arrangement !== undefined, save: () => shareArrangement(arrangement()), canReset: original.arrangement !== undefined, reset: () => shareArrangement(undefined) } }),
    });
    structureWindow.follow(spot?.pass.at.block);
    structureMenu.replaceChildren(...structureWindow.elements);
  });
  popovers.attach(keys, keyMenu, () => keyMenu.replaceChildren(keyPanel(original.key, key(), (value) => {
    popovers.close();
    practise({ key: value });
  })));
  popovers.attach(show, showMenu, () => showMenu.replaceChildren(...layersPanel(staged.chart, { exist: words.trim() !== "", ...(file.editable && { edit: write }) })));
  popovers.attach(pencil, pencilMenu, () => {
    if (!chosen && file.editable) return true;
    editCurrent();
    return false;
  });
  const tools = [play, band, line.element, structure, keys, show, pencil, bandMenu, structureMenu, keyMenu, showMenu, pencilMenu];

  function label() {
    const { melody, functions, tones, alternates, lyrics } = layers.get();
    band.replaceChildren(h("span", {}, groove().name), h("small", {}, `♩ = ${tempo()}`));
    keys.replaceChildren(h("span", {}, prettyKey(key())), h("small", {}, minorOf(key())));
    keys.classList.toggle("on", key() !== original.key);
    band.classList.toggle("on", tempo() !== original.tempo || groove().id !== printed().groove);
    show.classList.toggle("on", !melody || functions || tones || (alternates && hasAlternates(original)) || (lyrics && words.trim() !== ""));
    refresh();
  }


  function update(change: Partial<Variation>) {
    const next = { ...variation()!, ...change };
    untouched = undefined;
    variations = variations.map((each) => (each.id === next.id ? next : each));
    saveVariation(song.slug, next);
  }

  function choose(id: string | undefined) {
    chosen = id;
    close();
    moved({ chart: true, variation: id });
  }

  function create(at?: Place) {
    const names = new Set(variations.map(({ name }) => name));
    let number = 1;
    while (names.has(`Variation ${number}`)) number++;
    const { name, picture } = account()!;
    const made: SharedVariation = { id: crypto.randomUUID(), name: `Variation ${number}`, chords: { ...variation()?.chords }, author: { name, picture }, mine: true };
    const from = untouched ? untouched.from : chosen;
    variations = [...variations, made];
    choose(made.id);
    untouched = { id: made.id, from };
    editVariation(at);
  }

  function editCurrent(at?: Place) {
    if (chosen ? !variation()!.mine : !file.editable) create(at);
    else if (chosen) editVariation(at);
    else editSong(at);
  }

  function edit(options: Omit<Parameters<typeof createEditor>[0], "view" | "changed">, changed: (chart: Chart) => void, actions: HTMLElement[]) {
    popovers.close();
    player.stop();
    editing?.editor.destroy();
    const change = (next: Chart) => {
      changed(next);
      restage();
      retune();
    };
    editing = { actions: [...actions, h("button", { className: "done", textContent: "Done", onclick: finish })], editor: createEditor({ ...options, view, changed: change }) };
    restage();
    host.element.classList.add("editing");
    host.footer.replaceChildren(editing.editor.element);
    draw();
    label();
  }

  function editVariation(at?: Place) {
    const base = withHeldChords(inReadingKey(), () => true);
    const [toward, home] = [intervalTo(original.key, key()), intervalTo(key(), original.key)];
    const name = h("input", { className: "name", value: variation()!.name, maxLength: NAME_LIMIT, ariaLabel: "Variation name", oninput() {
      if (!name.value.trim()) return;
      update({ name: name.value });
      refresh();
    } });
    const trash = h("button", { className: "danger", ariaLabel: "Delete variation", onclick() {
      const gone = variation()!;
      if (!confirm(`Delete “${gone.name}”?`)) return;
      variations = variations.filter(({ id }) => id !== gone.id);
      choose(undefined);
      removeVariation(song.slug, gone.id);
    } }, icon("trash"));
    const start = applyChanges(base, toReadingKey(variation()!.chords, toward));
    edit({ chart: start, at, lead: [play, name], tabs: [{ name: "Chords", pad: chordPad({ original: base }) }] }, (next) => {
      const chords = next.bars.flatMap((_, bar) => {
        const [now, before] = [chordsIn(next, bar), chordsIn(base, bar)];
        return JSON.stringify(now) === JSON.stringify(before) ? [] : [[bar, now.length ? now : [{ beat: 1, symbol: NO_CHORD }]] as const];
      });
      update({ chords: toOriginalKey(Object.fromEntries(chords), home) });
    }, [trash]);
  }

  function put(next: Chart) {
    const { name, picture } = account()!;
    original = next;
    changedBy = { name, picture };
    saveSong(song.created ? next : withHeldChords(next, (_, index) => lands(next.bars, index), NO_CHORD));
  }

  function shareArrangement(blocks: Block[] | undefined) {
    const { arrangement: _, ...chart } = original;
    popovers.close();
    put(blocks ? { ...chart, arrangement: blocks } : chart);
    setPractice(song.slug, { arrangement: undefined });
    compose();
    refresh();
  }

  function editOwn(index: number, at?: Place) {
    const blocks = arrangement();
    const { arrangement: _, ...chart } = original;
    const bars = ownBars(blocks[index]) ?? barsOf(stage(original, blocks), index).slice(0, MOST_OWN_BARS);
    const start = { ...chart, bars: bars.length ? bars : [{}, {}, {}, {}] };
    const write = (next: Chart) => arrange(blocks.map((block, each) => (each === index ? { play: block.play, over: next.bars.slice(0, MOST_OWN_BARS) } : block)));
    write(start);
    const name = h("strong", { className: "name" }, blocks[index].play === "ending" ? "Ending" : "Intro");
    edit({ chart: start, at, lead: [play, name], tabs: [{ name: "Chords", pad: chordPad() }, { name: "Melody", pad: notePad }] }, write, []);
  }

  function editSong(at?: Place) {
    const info = h("button", { ariaLabel: "Song details", onclick: () => details() }, icon("info"));
    const tabs = [{ name: "Chords", pad: chordPad() }, { name: "Melody", pad: notePad }, { name: "Form", pad: formPad }];
    edit({ chart: original, at, lead: [play], tabs }, (next) => {
      put(next);
      refresh();
    }, [info]);
  }

  function details() {
    const { title, composer, key: signature, time, feel, tempo: speed } = original;
    songForm({
      name: "Song Details", action: "Save", isOwn: song.created !== undefined,
      details: { title, composer, key: signature, time, feel, tempo: speed },
      submit(next: Details) {
        editing!.editor.replace(withDetails(original, next));
        label();
      },
      ...(song.created && { remove: () => void removeSong(song.slug).then(leave, () => toast("The song is not deleted. Check your connection.")) }),
    });
  }

  function write() {
    popovers.close();
    layers.update((state) => ({ ...state, melody: true, lyrics: true }));
    const report = () => pen.report(setLyrics(original, words).leftOut);
    const pen = wordsEditor({
      text: words,
      change(text) {
        words = text;
        saveLyrics(song.slug, text);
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
    if (unused) choose(unused.from);
    else close();
  }

  function close() {
    variations = variations.filter(({ id }) => id !== untouched?.id);
    untouched = undefined;
    if (editing) {
      player.stop();
      editing.editor.destroy();
    }
    editing = undefined;
    host.element.classList.remove("editing");
    host.footer.replaceChildren(...tools);
    compose();
    label();
    void sendEverything();
  }

  view.element.addEventListener("click", (event) => {
    if (editing) return editing.editor.tap(event);
    const symbol = view.nearestSpot(view.pointAt(event), (name) => CHORD.test(name));
    if (!symbol) return;
    event.stopPropagation();
    const [bar, index] = symbol.split(":").map(Number);
    const tick = spansOf(staged.chart)[bar][index].at;
    const own = staged.own.findIndex((bars) => bars?.includes(bar));
    if (own < 0) editCurrent({ bar: bar - staged.offset, tick });
    else editOwn(own, { bar: staged.own[own]!.indexOf(bar), tick });
  });

  const resized = new ResizeObserver(() => draw());
  const unsubscribe = [
    sheetDisplay.subscribe(draw),
    layers.subscribe(() => (draw(), label())),
    bandSettings.subscribe(() => {
      bandWindow?.show();
      retune();
    }),
    practice.subscribe(() => {
      const before = JSON.stringify(staged.chart.bars);
      restage();
      if (!editing && JSON.stringify(staged.chart.bars) !== before) draw();
      retune();
      bandWindow?.show();
      structureWindow?.show();
      label();
    }),
  ];

  host.footer.replaceChildren(...tools);
  compose();
  label();
  resized.observe(view.element);
  if (host.startEditing) editSong();

  const { author } = file;
  return {
    element: host.element,
    footer: host.footer,
    heading: () => ({
      title: song.created ? original.title : song.title,
      subtitle: [original.composer, author && `by ${author.name}`, variation()?.name, variation()?.mine === false && variation()!.author.name].filter(Boolean).join(" · "),
    }),
    display: () => ({
      icon: mode(),
      items: SHEET_MODES.filter((option) => option !== "compare" || images.length > 0).map((option) => ({ label: MODES[option], leading: icon(option), checked: option === mode(), select: () => (sheetDisplay.set({ mode: option }), label()) })),
    }),
    versions: () => [
      { label: song.created ? "Original" : chartName(song), note: changedBy ? `Edited by ${changedBy.name}` : undefined, leading: author ? avatar(author) : icon("chart"), checked: !chosen, select: () => choose(undefined) },
      ...variations.map(({ id, name, author, mine }) => ({ label: name, note: mine ? undefined : author.name, leading: avatar(author), checked: id === chosen, select: () => choose(id) })),
      { label: "New Variation", leading: icon("plus"), select: () => create() },
    ],
    advance(direction) {
      const { element: pane } = view;
      const room = direction > 0 ? pane.scrollHeight - pane.clientHeight - pane.scrollTop : pane.scrollTop;
      if (room <= 4) return false;
      pane.scrollBy({ top: direction * pane.clientHeight * 0.85, behavior: "smooth" });
      return true;
    },
    editing: () => editing && { leading: editing.editor.history, trailing: editing.actions },
    type(event) {
      if (event.key === "Escape") return finish();
      if (event.key === " ") return event.preventDefault(), play.click();
      if (editing!.editor.type(event)) event.preventDefault();
    },
    destroy() {
      player.stop();
      editing?.editor.destroy();
      resized.disconnect();
      unsubscribe.forEach((off) => off());
      void sendEverything();
    },
  };
};
