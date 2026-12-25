import type { DrumHit } from "../band/notes.ts";
import type { Voice } from "../band/phrases.ts";
import type { Pack } from "./packs.ts";
import type { Sprite } from "./sprite.ts";
import { createChooser, decibels, type Take } from "./takes.ts";
import { createVoices, type Shelf, type Sounding } from "./voice.ts";

type Stroke = { level: number; sounds: string[]; mutes?: Voice; crowd?: number };
type Stir = { level: number; sound: string; rise: number; fall: number };

const HAT = { mutes: "open", crowd: 2 } as const;
const STROKES: Partial<Record<Voice, Stroke>> = {
  ride: { level: -28.5, sounds: ["ride"], crowd: 9 },
  bell: { level: -23, sounds: ["bell", "ride"], crowd: 5 },
  crash: { level: -20, sounds: ["crash"], crowd: 4 },
  chick: { level: -28, sounds: ["chick"], ...HAT },
  hat: { level: -29, sounds: ["hat"], ...HAT },
  open: { level: -25, sounds: ["open"], ...HAT },
  kick: { level: -16.5, sounds: ["kick"] },
  snare: { level: -17, sounds: ["snare", "slap"] },
  ghost: { level: -31.5, sounds: ["snare", "tap"] },
  cross: { level: -21.5, sounds: ["cross"] },
  high: { level: -18, sounds: ["high"] },
  floor: { level: -19.5, sounds: ["floor"] },
  tap: { level: -20, sounds: ["tap"] },
  slap: { level: -14.5, sounds: ["slap"] },
};
const STIRS: Partial<Record<Voice, Stir>> = {
  sweep: { level: -26.5, sound: "sweep", rise: 0.5, fall: 1 },
  swish: { level: -24, sound: "swish", rise: 0.28, fall: 0.6 },
};

const SHELF: Shelf = { frequency: 2600, perDecibel: 0.4, most: 8 };
const CHOKE = 0.05;
const CROWDED = 0.5;
const FEWEST = 4;
const LONGEST_RISE = 0.4;
const STRIDE = 1.37;

const recorded = ({ sounds }: Pack, names: string[]) => names.find((name) => sounds[name]);
export const plays = (pack: Pack, voice: Voice) => recorded(pack, STROKES[voice]?.sounds ?? [STIRS[voice]!.sound]) !== undefined;

export function createDrummer(context: BaseAudioContext, output: AudioNode, sprite: Sprite, pack: Pack) {
  const { sounds } = pack;
  const { play, silence } = createVoices(context, output, sprite);
  const choosers = new Map<string, ReturnType<typeof createChooser>>();
  const sounding = new Map<Voice, Sounding[]>();
  let stirring: Sounding | undefined;
  let turns = 0;

  function choose(sound: string, force: number): Take {
    if (!choosers.has(sound)) choosers.set(sound, createChooser());
    return choosers.get(sound)!(sounds[sound], { force });
  }

  function strike({ voice, gain }: DrumHit, time: number, { level, sounds: names, mutes, crowd = FEWEST }: Stroke) {
    const sound = recorded(pack, names);
    if (!sound) return;
    const force = level + decibels(gain);
    if (mutes) sounding.get(mutes)?.forEach((other) => other.end(time, CHOKE));
    const ringing = (sounding.get(voice) ?? []).filter(({ until }) => until > time);
    ringing.slice(0, Math.max(0, ringing.length + 1 - crowd)).forEach((oldest) => oldest.end(time, CROWDED));
    sounding.set(voice, [...ringing.slice(-crowd + 1), play({ take: choose(sound, force), time, loud: force, force, shelf: SHELF })]);
  }

  function stir({ gain }: DrumHit, time: number, beat: number, { level, sound, rise, fall }: Stir) {
    const bed = sounds[sound]?.[0];
    if (!bed) return;
    const climb = Math.min(LONGEST_RISE, rise * beat);
    const tail = fall * beat;
    const loud = level + decibels(gain);
    stirring?.end(time - climb, climb);
    stirring = play({ take: bed, time: time - climb, loud, force: bed.force, shelf: SHELF, skip: (++turns * STRIDE) % Math.max(0.1, bed.seconds - climb - tail * 2), rise: climb });
    stirring.end(time, tail);
  }

  return {
    hit(hit: DrumHit, time: number, beat: number) {
      const [stroke, round] = [STROKES[hit.voice], STIRS[hit.voice]];
      if (stroke) strike(hit, time, stroke);
      if (round) stir(hit, time, beat, round);
    },
    silence,
  };
}

export type Drummer = ReturnType<typeof createDrummer>;
