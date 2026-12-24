import { row, toggle } from "./controls";
import { h } from "./dom";
import { ROLES } from "./music/analyse";
import { hasAlternates, type Chart } from "./music/chart";
import { MAJOR_KEYS, relativeMinor } from "./music/key";
import { TONES } from "./music/tones";
import { layers, type Layers } from "./settings";

export const prettyKey = (key: string) => key.replace("b", "♭").replace("#", "♯");
export const minorOf = (key: string) => `${prettyKey(relativeMinor(key))}-`;

export function keyPanel(original: string, current: string, choose: (key: string) => void) {
  return h("div", { className: "keys" }, ...MAJOR_KEYS.map((key) =>
    h("button", { className: [key === current && "on", key === original && "original"].filter(Boolean).join(" "), onclick: () => choose(key), ariaLabel: `${prettyKey(key)} major` }, prettyKey(key), h("small", {}, minorOf(key))),
  ));
}

const legend = (names: Record<string, string>) => h("div", { className: "legend" }, ...Object.entries(names).map(([tone, name]) => h("span", { className: `tone-${tone}` }, name)));

export function layersPanel(chart: Chart, words: { exist: boolean; edit?: () => void }) {
  const onOff = (name: string, layer: keyof Layers) => toggle(name, layers.get()[layer], (on) => layers.update((state) => ({ ...state, [layer]: on })));
  const show = (name: string, layer: keyof Layers) => row(name, onOff(name, layer));
  const onNotes = h("div", { className: "nested" },
    ...(words.exist || words.edit ? [row("Lyrics",
      words.edit ? h("button", { className: "text", textContent: words.exist ? "Edit" : "Add", ariaLabel: "Edit lyrics", onclick: words.edit }) : null,
      words.exist ? onOff("Lyrics", "lyrics") : null,
    )] : []),
    show("Note colours", "tones"),
    legend(TONES),
  );
  return [
    show("Melody", "melody"),
    onNotes,
    ...(hasAlternates(chart) ? [show("Alternate chords", "alternates")] : []),
    ...(chart.alternatesNote ? [h("p", { className: "hint" }, chart.alternatesNote)] : []),
    show("Chord functions", "functions"),
    legend(ROLES),
  ];
}
