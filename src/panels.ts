import { GROOVES } from "./band/grooves";
import { BASSES } from "./band/sampler";
import { choice, row, segments, slider, stepper, toggle } from "./controls";
import { h } from "./dom";
import { ROLES } from "./music/analyse";
import { hasAlternates, type Chart } from "./music/chart";
import { MAJOR_KEYS, relativeMinor } from "./music/key";
import { TONES } from "./music/tones";
import { bandSettings, layers, type Layers } from "./settings";

export const prettyKey = (key: string) => key.replace("b", "♭").replace("#", "♯");
export const minorOf = (key: string) => `${prettyKey(relativeMinor(key))}-`;

export function keyPanel(original: string, current: string, choose: (key: string) => void) {
  return h("div", { className: "keys" }, ...MAJOR_KEYS.map((key) =>
    h("button", { className: [key === current && "on", key === original && "original"].filter(Boolean).join(" "), onclick: () => choose(key), ariaLabel: `${prettyKey(key)} major` }, prettyKey(key), h("small", {}, minorOf(key))),
  ));
}

const legend = (names: Record<string, string>) => h("div", { className: "legend" }, ...Object.entries(names).map(([tone, name]) => h("span", { className: `tone-${tone}` }, name)));

export function layersPanel(chart: Chart, words: { exist: boolean; edit?: () => void }) {
  const { functions, tones, alternates, lyrics } = layers.get();
  const set = (change: Partial<Layers>) => layers.update((state) => ({ ...state, ...change }));
  return [
    row("Chord functions", toggle("Chord functions", functions, (on) => set({ functions: on }))),
    legend(ROLES),
    row("Melody notes", toggle("Melody notes", tones, (on) => set({ tones: on }))),
    legend(TONES),
    ...(hasAlternates(chart) ? [row("Alternate chords", toggle("Alternate chords", alternates, (on) => set({ alternates: on })))] : []),
    ...(chart.alternatesNote ? [h("p", { className: "hint" }, chart.alternatesNote)] : []),
    ...(words.exist || words.edit ? [row("Lyrics",
      words.edit ? h("button", { className: "text", textContent: words.exist ? "Edit" : "Add", ariaLabel: "Edit lyrics", onclick: words.edit }) : null,
      toggle("Lyrics", lyrics, (on) => {
        set({ lyrics: on });
        if (on && !words.exist) words.edit?.();
      }),
    )] : []),
  ];
}

const CHORUSES = [1, 2, 3, 5, 0].map((value) => ({ name: value ? String(value) : "∞", value }));

type Feel = { tempo: number; groove: string };
type Tune = { now: Feel; original: Feel; change: (feel: Partial<Feel>) => void };

export function bandPanel({ now, original, change }: Tune) {
  const state = bandSettings.get();
  const set = (change: Partial<typeof state>) => bandSettings.update((before) => ({ ...before, ...change }));
  const volume = (part: "bass" | "drums", label: string) => slider({ label: `${label} volume`, min: 0, max: 1, step: 0.05, value: state[part], change: (value) => set({ [part]: value }) });
  return [
    row("Tempo", ...stepper({ label: "Tempo", min: 40, max: 320, step: 4, value: now.tempo, original: original.tempo, change: (tempo) => change({ tempo }) })),
    row("Style", ...choice("Style", GROOVES.map(({ id, name }) => ({ name, value: id })), now.groove, original.groove, (groove) => change({ groove }))),
    row("Bass", volume("bass", "Bass"), toggle("Bass", state.bassOn, (bassOn) => set({ bassOn }))),
    row("Bass sound", segments("Bass sound", Object.entries(BASSES).map(([value, name]) => ({ name, value: value as keyof typeof BASSES })), state.sound, (sound) => set({ sound }))),
    row("Drums", volume("drums", "Drums"), toggle("Drums", state.drumsOn, (drumsOn) => set({ drumsOn }))),
    row("Playing", h("small", {}, "Simple"), slider({ label: "Playing", min: 0, max: 1, step: 0.1, value: state.adventure, change: (adventure) => set({ adventure }) }), h("small", {}, "Adventurous")),
    row("Choruses", segments("Choruses", CHORUSES, state.choruses, (choruses) => set({ choruses }))),
  ];
}
