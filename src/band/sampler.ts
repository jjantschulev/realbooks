import { midiOf, parsePitch } from "../music/pitch.ts";
import type { Part } from "./taste.ts";
import type { BassNote } from "./bass.ts";
import type { DrumHit } from "./drums.ts";
import { strike } from "./keys.ts";
import type { Kit } from "./kits.ts";
import measured from "./loudness.json" with { type: "json" };
import type { Voice } from "./phrases.ts";

export const BASSES = { acoustic: "Acoustic", electric: "Electric" } as const;
export type BassSound = keyof typeof BASSES;

const LOUDNESS: Record<string, number> = measured;
type Touch = { level: number; swell?: number; mutes?: Voice[] };

const TOUCH: Record<Voice, Touch> = {
  ride: { level: -32 },
  bell: { level: -26.5 },
  crash: { level: -23.5 },
  chick: { level: -31.5, mutes: ["open"] },
  hat: { level: -32.5, mutes: ["open"] },
  open: { level: -28.5 },
  kick: { level: -20 },
  snare: { level: -20.5 },
  ghost: { level: -35 },
  cross: { level: -25 },
  high: { level: -21.5 },
  floor: { level: -23 },
  tap: { level: -23.5 },
  slap: { level: -18 },
  sweep: { level: -30, swell: 0.35 },
  swish: { level: -27.5, swell: 0.16 },
};
const BASS_LEVEL = -21.5;
const DRUMS_LEVEL = 3.5;
const TONE_LEVEL = 0.14;
const MASTER = 1.6;
const HEADROOM = 0.72;
const RELEASE = 0.06;

const matching = (pattern: string) => Object.keys(LOUDNESS).filter((file) => new RegExp(pattern).test(file));
export const drumFiles = ({ sounds }: Kit, voice: Voice) => matching(`^${sounds[voice]}(-(soft|medium|loud))?(-\\d)?$`);
const bassFiles = (sound: BassSound) =>
  matching(`^${sound}-bass/`).map((file) => ({ file, midi: midiOf(parsePitch(file.split("/")[1].replace("-loud", "").replace("s", "#"))) }));

export const voicesIn = ({ sounds }: Kit) => Object.keys(sounds) as Voice[];
export const soundFiles = (kit: Kit, bass: BassSound) => [...new Set([...voicesIn(kit).flatMap((voice) => drumFiles(kit, voice)), ...bassFiles(bass).map(({ file }) => file)])];
export const soundPath = (file: string) => `/sounds/${file}.mp3`;

const decibels = (gain: number) => 20 * Math.log10(gain);
const amplitude = (db: number) => 10 ** (db / 20);

type Sample = { buffer: AudioBuffer; onset: number };

function onsetOf(buffer: AudioBuffer): number {
  const samples = buffer.getChannelData(0);
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  const first = samples.findIndex((value) => Math.abs(value) >= peak * 0.1);
  return Math.max(0, first / buffer.sampleRate - 0.002);
}

export function createSampler(context: BaseAudioContext) {
  const samples = new Map<string, Promise<Sample>>();
  const ready = new Map<string, Sample>();
  const limiter = new DynamicsCompressorNode(context, { threshold: -4, knee: 3, ratio: 20, attack: 0.002, release: 0.12 });
  const master = new GainNode(context, { gain: MASTER });
  master.connect(limiter).connect(new GainNode(context, { gain: HEADROOM })).connect(context.destination);
  const buses: Record<Part, GainNode> = { bass: new GainNode(context), drums: new GainNode(context) };
  buses.bass.connect(master);
  buses.drums.connect(master);

  let turn = 0;
  let tones = new Set<() => void>();
  let sounding: { source: AudioBufferSourceNode; envelope: GainNode; voice: Voice | "bass" }[] = [];

  async function fetchSample(file: string): Promise<Sample> {
    const response = await fetch(soundPath(file));
    if (!response.ok) throw new Error(`${file} did not load`);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    const sample = { buffer, onset: file.includes("sweep") ? 0 : onsetOf(buffer) };
    ready.set(file, sample);
    return sample;
  }

  function load(files: string[]) {
    return Promise.all(files.map((file) => {
      if (!samples.has(file)) samples.set(file, fetchSample(file).catch((error) => (samples.delete(file), Promise.reject(error))));
      return samples.get(file)!;
    }));
  }

  function sound(file: string, target: number, voice: Voice | "bass", time: number, rate = 1) {
    const sample = ready.get(file);
    if (!sample) return undefined;
    const late = Math.max(0, context.currentTime - time);
    const source = new AudioBufferSourceNode(context, { buffer: sample.buffer, playbackRate: rate });
    const envelope = new GainNode(context, { gain: amplitude(target - LOUDNESS[file]) });
    source.connect(envelope).connect(buses[voice === "bass" ? "bass" : "drums"]);
    source.start(time + late, sample.onset + late * rate);
    const entry = { source, envelope, voice };
    sounding.push(entry);
    source.onended = () => (sounding = sounding.filter((other) => other !== entry));
    return entry;
  }

  function release({ source, envelope }: { source: AudioBufferSourceNode; envelope: GainNode }, time: number, fade = RELEASE) {
    envelope.gain.setTargetAtTime(0, time, fade / 3);
    source.stop(time + fade * 2);
  }

  return {
    load,
    drum({ voice, gain }: DrumHit, kit: Kit, time: number) {
      const { level, swell = 0, mutes = [] } = TOUCH[voice];
      const target = level + DRUMS_LEVEL + decibels(gain);
      const files = drumFiles(kit, voice).filter((file) => ready.has(file));
      if (!files.length) return;
      const closest = Math.min(...files.map((file) => Math.abs(LOUDNESS[file] - target)));
      const layer = files.filter((file) => Math.abs(LOUDNESS[file] - target) <= closest + 2);
      sounding.filter((other) => mutes.includes(other.voice as Voice)).forEach((other) => release(other, time));
      sound(layer[turn++ % layer.length], target, voice, time - swell);
    },
    bass({ midi, gain }: BassNote, kind: BassSound, time: number, seconds: number) {
      const target = BASS_LEVEL + decibels(gain);
      const cost = (option: { file: string; midi: number }) => Math.abs(option.midi - midi) * 10 + Math.abs(LOUDNESS[option.file] - target);
      const options = bassFiles(kind).filter(({ file }) => ready.has(file));
      if (!options.length) return;
      const best = options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      const note = sound(best.file, target, "bass", time, 2 ** ((midi - best.midi) / 12));
      if (note) release(note, time + seconds);
    },
    tone({ midi, gain }: { midi: number; gain: number }, time: number, seconds: number) {
      const stop = strike(context, master, { midi, gain: gain * TONE_LEVEL }, Math.max(time, context.currentTime), seconds);
      tones.add(stop);
      setTimeout(() => tones.delete(stop), (time - context.currentTime + seconds + 0.5) * 1000);
    },
    volume: (part: Part, value: number) => buses[part].gain.setTargetAtTime(value ** 2, context.currentTime, 0.02),
    silence() {
      sounding.forEach((entry) => release(entry, context.currentTime, 0.12));
      tones.forEach((stop) => stop());
      tones = new Set();
    },
  };
}

export type Sampler = ReturnType<typeof createSampler>;
