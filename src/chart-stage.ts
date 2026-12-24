import { account } from "./account";
import type { Person, SongFile } from "./api";
import { avatar } from "./avatar";
import { bandPanel, type BandPanel } from "./band-panel";
import { GROOVES, grooveFor, kitFor } from "./band/grooves";
import { createPlayer, type Session } from "./band/player";
import { soundFiles, soundPath } from "./band/sampler";
import { tastesOf } from "./band/taste";
import { BOOKS } from "./books";
import type { Song } from "./catalog";
import { removeSong, removeVariation, saveLyrics, saveVariation, styleNamed } from "./charts";
import { h, icon } from "./dom";
import { saveSong } from "./drafts";
import { chordPad } from "./editor/chord-pad";
import { createEditor, type Editor } from "./editor/editor";
import { formPad } from "./editor/form-pad";
import { notePad } from "./editor/note-pad";
import { hasAlternates, hasNotes, lands, writtenPart, type Chart } from "./music/chart";
import { NO_CHORD } from "./music/chord";
import { withHeldChords } from "./music/edit/chords";
import type { Place } from "./music/edit/place";
import { withDetails, type Details } from "./music/edit/song";
import { setLyrics } from "./music/lyrics";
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
import { toast } from "./toast";
import { wordsEditor } from "./words";

const MODES: Record<SheetMode, string> = { fit: "Fit Page", fill: "Fill Width", compare: "With Scan" };
const FULL_VOLUME = 0.8;
const CHORD = /^\d+:\d+$/;

const styleOf = ({ created, style }: Song, feel?: string) => (created ? styleNamed(feel ?? created.style) : style);
const grooveOf = (song: Song, feel?: string) => GROOVES.find(({ id }) => id === practiceOf(song.slug).groove) ?? grooveFor(styleOf(song, feel).id);
const kitOf = (song: Song, feel?: string) => kitFor(grooveOf(song, feel), bandSettings.get().kit);

export const soundsOf = (song: Song) => soundFiles(kitOf(song), bandSettings.get().sound).map(soundPath);

function scansOf(song: Song, { source }: Chart) {
  if (!source) return [];
  const book = BOOKS.find(({ id }) => id === source.book)!;
  const end = song.scans.find((scan) => scan.book === book && scan.page === source.page)?.end ?? source.page;
  return Array.from({ length: Math.min(2, end - source.page + 1) }, (_, at) => scanImage(book, source.page + at));
}

type Host = { element: HTMLElement; footer: HTMLElement; variation?: string; startEditing: boolean };

export const chartStage = (song: Song, file: SongFile, host: Host): MakeStage => ({ refresh, popovers, moved, close: leave }) => {
  let original = file.chart;
  let changedBy: Person | null = file.editor;
  let variations = file.variations;
  let words = file.lyrics;
  let chosen = variations.find(({ id }) => id === host.variation)?.id;
  let editing: { editor: Editor; actions: HTMLElement[] } | undefined;
  let playing: number | undefined;
  let chart: Chart;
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
  const printed = () => ({ tempo: original.tempo, groove: grooveFor(styleOf(song, original.feel).id).id, key: original.key });
  const practise = (change: Partial<ReturnType<typeof printed>>) =>
    setPractice(song.slug, Object.fromEntries(Object.entries(change).map(([field, value]) => [field, value === printed()[field as keyof ReturnType<typeof printed>] ? undefined : value])));
  const mode = () => {
    const now = sheetDisplay.get().mode;
    return now === "compare" && !images.length ? "fit" : now;
  };

  const inReadingKey = () => transposeChart(original, key());
  const varied = () => applyChanges(inReadingKey(), toReadingKey(variation()?.chords ?? {}, intervalTo(original.key, key())));

  function session(): Session {
    const { sound, bassOn, drumsOn, bass, drums, bassTouch, drumsTouch, swing, choruses } = bandSettings.get();
    const tastes = tastesOf({ bass: bassTouch, drums: drumsTouch });
    return {
      chart: writtenPart(chart), groove: groove(), kit: kitOf(song, original.feel), tempo: tempo(), swing, tastes, choruses: choruses || Infinity, bass: sound, melody: editing !== undefined,
      volumes: { bass: bassOn ? bass / FULL_VOLUME : 0, drums: drumsOn ? drums / FULL_VOLUME : 0 },
    };
  }
  const retune = () => void player.change(session()).catch(soundsFailed);

  function compose() {
    chart = editing ? editing.editor.chart() : varied();
    draw();
    retune();
  }

  function draw() {
    host.element.dataset.mode = mode();
    if (mode() === "compare") images.forEach(({ load }) => load());
    if (editing) editing.editor.draw();
    else {
      const { melody, functions, tones, alternates, lyrics } = layers.get();
      const marks = annotate(chart);
      const shown = { ...(tones && { notes: marks.notes }), ...(functions && { chords: marks.chords, links: marks.links }), ...(alternates && { alternates: marks.alternates }), ...(lyrics && { lyrics: setLyrics(chart, words).lyrics }) };
      view.draw((melody && hasNotes(chart) ? read : readChords)(chart, shown), mode() === "fill" ? "width" : "page");
    }
    point();
  }

  const point = () => view.place(playhead, playing === undefined ? undefined : view.bar(playing), { x: 0, y: 1 });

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
      if (bar !== undefined) view.reveal(view.bar(bar), { from: 0.22, to: 0.6 });
    },
  });

  const play = h("button", { className: "play", ariaLabel: "Play" }, icon("play"));
  play.onclick = () => (play.ariaLabel === "Stop" ? player.stop() : void player.start(session(), editing?.editor.bar()).catch(soundsFailed));
  const band = h("button", { className: "band", ariaLabel: "Band" });
  const keys = h("button", { className: "key", ariaLabel: "Key" });
  const show = h("button", { className: "layers", ariaLabel: "Show" }, icon("layers"));
  const pencil = h("button", { className: "pencil", ariaLabel: "Edit" }, icon("edit"));
  const bandMenu = h("div", { className: "menu up left panel band-panel" });
  let bandWindow: BandPanel | undefined;
  popovers.ignore(play);
  const keyMenu = h("div", { className: "menu up panel" });
  const showMenu = h("div", { className: "menu up panel" });
  const pencilMenu = h("div", { className: "menu up" },
    menuItem({ label: song.created ? "Edit Song" : "Edit Clean Chart", leading: icon("chart"), select: () => editSong() }),
    menuItem({ label: "New Variation", leading: icon("plus"), select: () => create() }),
  );
  popovers.attach(band, bandMenu, () => {
    bandWindow = bandPanel({ now: () => ({ tempo: tempo(), groove: groove().id }), original: printed(), change: practise, renew: player.renew });
    bandMenu.replaceChildren(...bandWindow.elements);
  });
  popovers.attach(keys, keyMenu, () => keyMenu.replaceChildren(keyPanel(original.key, key(), (value) => {
    popovers.close();
    practise({ key: value });
  })));
  popovers.attach(show, showMenu, () => showMenu.replaceChildren(...layersPanel(chart, { exist: words.trim() !== "", ...(file.editable && { edit: write }) })));
  popovers.attach(pencil, pencilMenu, () => {
    if (!chosen && file.editable) return true;
    editCurrent();
    return false;
  });
  const tools = [play, band, h("span", { className: "gap" }), keys, show, pencil, bandMenu, keyMenu, showMenu, pencilMenu];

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
      chart = next;
      changed(next);
      retune();
    };
    editing = { actions: [...actions, h("button", { className: "done", textContent: "Done", onclick: finish })], editor: createEditor({ ...options, view, changed: change }) };
    chart = options.chart;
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

  function editSong(at?: Place) {
    const { name, picture } = account()!;
    const put = (next: Chart) => {
      original = next;
      changedBy = { name, picture };
      saveSong(song.created ? next : withHeldChords(next, (_, index) => lands(next.bars, index), NO_CHORD));
    };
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
    const report = () => pen.report(setLyrics(chart, words).leftOut);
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
    editCurrent({ bar, tick: spansOf(chart)[bar][index].at });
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
      if (editing || key() === chart.key) retune();
      else compose();
      bandWindow?.show();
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
      { label: song.created ? "Original" : "Clean Chart", note: changedBy ? `Edited by ${changedBy.name}` : undefined, leading: author ? avatar(author) : icon("chart"), checked: !chosen, select: () => choose(undefined) },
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
