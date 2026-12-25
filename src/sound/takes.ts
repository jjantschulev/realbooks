export type Take = { at: number; seconds: number; force: number; level: number; midi?: number };
export type Wish = { force: number; midi?: number; seconds?: number };

const PER_SEMITONE = 1.6;
const PER_MISSING_SECOND = 14;
const TIRED = 11;
const MEMORY = 8;

export const decibels = (gain: number) => 20 * Math.log10(gain);
export const amplitude = (db: number) => 10 ** (db / 20);

function distance(take: Take, { force, midi, seconds = 0 }: Wish) {
  const away = midi === undefined || take.midi === undefined ? 0 : Math.abs(midi - take.midi);
  return Math.abs(take.force - force) + away * PER_SEMITONE + Math.max(0, seconds - take.seconds) * PER_MISSING_SECOND;
}

export function createChooser() {
  let recent: Take[] = [];
  const fatigue = (take: Take) => {
    const ago = recent.indexOf(take);
    return ago < 0 ? 0 : ago === 0 ? Infinity : TIRED / (ago + 1);
  };
  return (takes: Take[], wish: Wish): Take => {
    const costs = takes.map((take) => distance(take, wish) + fatigue(take));
    const chosen = takes[costs.indexOf(Math.min(...costs))];
    recent = [chosen, ...recent.filter((take) => take !== chosen)].slice(0, MEMORY);
    return chosen;
  };
}
