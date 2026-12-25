import { GROOVES } from "../band/grooves";
import { CHARACTERS, PARTS, type Part } from "../band/taste";
import { cluster, counter, link, popup, restore, row, toggle } from "../controls";
import { h } from "../dom";
import { bandSettings } from "../settings";
import type { MakeScreen } from "../stack";
import { structureName, structureScreen, type StructureOptions } from "../structure/screens";
import { isSameSpot, NAMES, playerScreen, setBand, soundName, SWITCHES, TOUCHES, touchOf } from "./player-screen";

type Tune = { tempo: number; groove: string };
type Options = { now: () => Tune; original: Tune; change: (tune: Partial<Tune>) => void; structure: StructureOptions };

const TEMPOS = { min: 40, max: 320, step: 4 };

const characterNow = () => CHARACTERS.find(({ touches }) => PARTS.every((part) => isSameSpot(touchOf(part), touches[part])))?.name;

function chooseCharacter(chosen: string) {
  const { touches } = CHARACTERS.find(({ name }) => name === chosen)!;
  setBand(Object.fromEntries(PARTS.map((part) => [TOUCHES[part], { ...touches[part], held: touchOf(part).held }])));
}

export const playbackScreen = ({ now, original, change, structure }: Options): MakeScreen => (stack) => {
  const groove = () => GROOVES.find(({ id }) => id === now().groove)!;
  const tempo = counter("Tempo", TEMPOS, (value) => change({ tempo: value }));
  const style = popup("Style", GROOVES.map(({ id, name }) => ({ name, value: id })), (value) => change({ groove: value }));
  const [oldTempo, oldStyle] = [restore("Original Tempo", () => change({ tempo: original.tempo })), restore("Original Style", () => change({ groove: original.groove }))];
  const form = link("Structure", () => stack.push(structureScreen(structure)));
  const character = popup("Character", CHARACTERS.map(({ name }) => ({ name, value: name })), chooseCharacter);

  const player = (part: Part) => {
    const open = link(NAMES[part], () => stack.push(playerScreen(part, groove)));
    const element = h("div", { className: "split" }, open.element, toggle(NAMES[part], bandSettings.get()[SWITCHES[part]], (on) => setBand({ [SWITCHES[part]]: on })));
    return { element, show: () => open.show(soundName(part, groove)) };
  };
  const players = PARTS.map(player);

  return {
    title: () => "Playback",
    elements: [
      cluster(undefined, row("Tempo", oldTempo.element, tempo.element), row("Style", oldStyle.element, style.element), form.element),
      cluster("Band", row("Character", character.element), ...players.map(({ element }) => element)),
    ],
    show() {
      const tune = now();
      tempo.show(tune.tempo);
      style.show(tune.groove);
      oldTempo.show(tune.tempo !== original.tempo);
      oldStyle.show(tune.groove !== original.groove);
      form.show(structureName(structure));
      character.show(characterNow());
      players.forEach((each) => each.show());
    },
  };
};
