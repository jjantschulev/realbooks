import { STRINGS, type Pluck } from "./fingers.ts";
import type { Pack } from "./packs.ts";
import type { Sprite } from "./sprite.ts";
import { createChooser, decibels } from "./takes.ts";
import { createVoices, type Shelf, type Sounding } from "./voice.ts";

const LEVEL = -21.5;
const SHELF: Shelf = { frequency: 700, perDecibel: 0.45, most: 7 };
const THUMP: Shelf = { frequency: 1500, perDecibel: 0, most: 0 };

const RELEASE = 0.09;
const DAMP = 0.02;
const HAMMER = 0.008;
const SLIDE = 0.085;
const DEAD = -5;
const TAP = -21;
const STOP = -17;
const VIBRATO = { rate: 5.1, depth: 0.0055, wait: 0.35, grow: 0.5 };

const ratio = (semitones: number) => 2 ** (semitones / 12);

export function createBassist(context: BaseAudioContext, output: AudioNode, sprite: Sprite, { sounds }: Pack) {
  const { play, silence } = createVoices(context, output, sprite);
  const chooseNote = createChooser();
  const chooseDead = createChooser();
  const strings: ({ sounding: Sounding; midi: number } | undefined)[] = STRINGS.map(() => undefined);

  function thump(string: number, time: number, gain: number, below: number) {
    const take = chooseDead(sounds.dead, { force: 0, midi: STRINGS[string] });
    return play({ take, time, loud: LEVEL + decibels(gain) + below, force: 0, shelf: THUMP });
  }

  function sway(sounding: Sounding, time: number, until: number) {
    const swing = new OscillatorNode(context, { frequency: VIBRATO.rate });
    const depth = new GainNode(context, { gain: 0 });
    depth.gain.setValueAtTime(0, time + VIBRATO.wait);
    depth.gain.linearRampToValueAtTime(sounding.pitch * VIBRATO.depth, time + VIBRATO.wait + VIBRATO.grow);
    swing.connect(depth).connect(sounding.rate);
    swing.start(time);
    swing.stop(until);
  }

  function bend({ rate }: Sounding, from: number, to: number, start: number, seconds: number) {
    rate.setValueAtTime(from, Math.max(context.currentTime, start));
    rate.exponentialRampToValueAtTime(to, start + seconds);
  }

  function picked({ midi, gain, lasts, ring, glide }: Pluck, time: number, perTick: number): Sounding {
    const force = decibels(gain);
    const take = chooseNote(sounds.note, { force, midi, seconds: Math.max(lasts, ring) * perTick });
    const sounding = play({ take, time, loud: LEVEL + force, force, shelf: SHELF, pitch: ratio(midi - take.midi!) });
    if (glide) bend(sounding, sounding.pitch * ratio(glide), sounding.pitch, time, SLIDE);
    return sounding;
  }

  function carried({ sounding, midi: before }: { sounding: Sounding; midi: number }, { midi, string, gain, glide }: Pluck, time: number): Sounding {
    const pitch = sounding.pitch * ratio(midi - before);
    const seconds = glide ? SLIDE : HAMMER;
    bend(sounding, sounding.pitch, pitch, time - seconds, seconds);
    if (!glide) thump(string, time, gain, TAP);
    return Object.assign(sounding, { pitch });
  }

  return {
    pluck(pluck: Pluck, time: number, perTick: number) {
      const { string, midi, ticks, ring, gain, touch, joined, vibrato, stops } = pluck;
      const last = strings[string];
      const until = time + (ticks + ring) * perTick;
      if (touch === "dead") {
        last?.sounding.end(time - DAMP / 2, DAMP);
        strings[string] = undefined;
        return void thump(string, time, gain, DEAD);
      }
      const isCarried = joined && last !== undefined && last.sounding.hold(time);
      if (!isCarried) last?.sounding.end(time - DAMP / 2, DAMP);
      const sounding = isCarried ? carried(last, pluck, time) : picked(pluck, time, perTick);
      sounding.end(until, RELEASE);
      if (vibrato) sway(sounding, time, until + RELEASE);
      if (stops) thump(string, until, gain, STOP);
      strings[string] = { sounding, midi };
    },
    silence,
  };
}

export type Bassist = ReturnType<typeof createBassist>;
