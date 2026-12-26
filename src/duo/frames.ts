import type { Outlook } from "../band/arrange.ts";
import type { Cell, Harmony as Chord } from "../band/form.ts";
import { tokensOf, type Timing } from "./grid.ts";
import { heardAs, SILENT, type Harmony } from "./harmony.ts";
import { NO_CHORD, type Beat } from "./net.ts";

export type Place = Omit<Beat["marks"], "root" | "kind" | "nroot" | "nkind" | "dist">;
export type Spot = { harmony: Harmony; place: Place; melody: number[]; slots: 3 | 4 };

const [LONGEST_BAR, FURTHEST] = [8, 8];
const UNKNOWN = { place: 18, melody: 51 };
const ONE_PIECE = 16;
export const LANDING = { unknown: 0, root: 1, elsewhere: 2 };
const MELODY = { lowest: 48, highest: 96 };

const placed = (bars: number | undefined) => (bars === undefined ? UNKNOWN.place : bars < 12 ? bars : bars < 16 ? 12 + ((bars - 12) >> 1) : bars < 24 ? 14 : bars < 32 ? 15 : 16);
const inRange = (midi: number) => (midi < MELODY.lowest ? midi + 12 * Math.ceil((MELODY.lowest - midi) / 12) : midi > MELODY.highest ? midi - 12 * Math.ceil((midi - MELODY.highest) / 12) : midi);

function landingsBy(land: () => number) {
  let [under, landing] = [NO_CHORD, LANDING.unknown];
  return (root: number, isBarStart: boolean) => {
    if (isBarStart || root !== under) landing = root === NO_CHORD ? LANDING.unknown : land();
    under = root;
    return landing;
  };
}

type Bar = { cells: Outlook["cells"]; position: number };

function barsIn(cells: Outlook["cells"]): Bar[] {
  const written = [...Map.groupBy(cells, ({ position }) => position)].map(([position, cells]): Bar => ({ position, cells }));
  return written.flatMap(({ cells, position }) => (cells.some(({ beats }) => beats !== cells[0].beats) ? [{ cells, position }] : cells.map((cell): Bar => ({ position, cells: [cell] }))));
}

export function spotsOf({ pass, cells, melody }: Outlook, timing: Timing, land = () => LANDING.unknown): Map<Cell, Spot[]> {
  const bars = barsIn(cells);
  const chords = cells.flatMap(({ harmony }) => harmony);
  const landingAt = landingsBy(land);
  const isForm = pass.block.play === "head" || pass.block.play === "solo";
  const isKnown = isForm && !(pass.sections.length < 2 && bars.length > ONE_PIECE);
  const sung = melody?.map((note) => ({ ...note, midi: inRange(note.midi) }));
  const slots = timing.slots as Spot["slots"];
  return new Map(bars.flatMap(({ cells, position }, index) => {
    const section = pass.sections.find(({ from, bars }) => position >= from && position < from + bars);
    const inSection = section && bars.filter((bar) => bar.position >= section.from && bar.position < section.from + section.bars);
    const at = inSection?.indexOf(bars[index]);
    const count = cells.reduce((sum, { beats }) => sum + beats, 0);
    let before = 0;
    return cells.map((cell): [Cell, Spot[]] => {
      const tokens = sung && tokensOf(sung, cell, timing, MELODY.lowest);
      const from = before;
      before += cell.beats;
      return [cell, Array.from({ length: cell.beats }, (_, beat): Spot => {
        const tick = cell.at + beat * cell.unit;
        const chord: Chord | undefined = cell.harmony.length ? chords.findLast((each) => each.at <= tick + 1) : undefined;
        const harmony = chord ? heardAs(chord) : SILENT;
        return {
          harmony,
          slots,
          melody: tokens?.slice(beat * slots, (beat + 1) * slots) ?? Array.from({ length: slots }, () => UNKNOWN.melody),
          place: {
            place: Math.min(LONGEST_BAR, count) * 8 + Math.min(7, from + beat),
            sec: placed(isKnown ? at : undefined), left: placed(isKnown ? inSection!.length - 1 - at! : undefined),
            land: landingAt(harmony.root, from + beat === 0),
          },
        };
      })];
    });
  }));
}

const isSame = (a: Harmony, b: Harmony) => a.root === b.root && a.kind === b.kind;

export function seen(spots: Spot[]): Beat[] {
  const beats: Beat[] = [];
  let [next, at] = [SILENT, spots.length + FURTHEST];
  for (let index = spots.length - 1; index >= 0; index--) {
    const { harmony, place, melody, slots } = spots[index];
    const following = spots[index + 1]?.harmony;
    if (following && !isSame(following, harmony)) [next, at] = [following, index + 1];
    const nroot = harmony.root === NO_CHORD || next.root === NO_CHORD ? NO_CHORD : (next.root - harmony.root + 12) % 12;
    beats[index] = { marks: { ...place, root: harmony.root, kind: harmony.kind, nroot, nkind: next.kind, dist: Math.min(FURTHEST, at - index) }, next: next.root, melody, slots };
  }
  return beats;
}
