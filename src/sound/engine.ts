import type { BassSound } from "../band/basses.ts";
import type { DrumHit } from "../band/notes.ts";
import { strike } from "../band/keys.ts";
import type { Kit } from "../band/kits.ts";
import type { Part } from "../band/taste.ts";
import { TICKS } from "../music/duration.ts";
import { createBassist, type Bassist } from "./bassist.ts";
import { createDrummer, type Drummer } from "./drummer.ts";
import type { Pluck } from "./fingers.ts";
import { PACKS } from "./packs.ts";
import { createRoom, type Spot } from "./room.ts";
import { loadSprite, type Sprite } from "./sprite.ts";

const MASTER = 1.6;
const MAKEUP = 0.85;
const HEADROOM = 0.72;
const TONE_LEVEL = 0.14;
const HUSH = 0.24;
const PLACES: Record<Part, { spot: Spot; seed: number; from: number; amount: number }> = {
  bass: { spot: [2.6, 3.7, 0.9], seed: 11, from: 220, amount: 0.12 },
  drums: { spot: [4.6, 4.3, 1], seed: 23, from: 200, amount: 0.15 },
};

export function createEngine(context: BaseAudioContext) {
  const master = new GainNode(context, { gain: MASTER });
  const glue = new DynamicsCompressorNode(context, { threshold: -20, knee: 14, ratio: 1.35, attack: 0.03, release: 0.2 });
  const limiter = new DynamicsCompressorNode(context, { threshold: -4, knee: 3, ratio: 20, attack: 0.002, release: 0.12 });
  master.connect(glue).connect(new GainNode(context, { gain: MAKEUP })).connect(limiter).connect(new GainNode(context, { gain: HEADROOM })).connect(context.destination);

  const stand = (part: Part) => {
    const { spot, seed, ...send } = PLACES[part];
    const bus = new GainNode(context);
    const room = createRoom(context, spot, seed, send);
    bus.connect(master);
    bus.connect(room.input);
    room.output.connect(master);
    return bus;
  };
  const buses: Record<Part, GainNode> = { bass: stand("bass"), drums: stand("drums") };

  let sprites = new Map<string, Promise<Sprite>>();
  let bassist: Bassist | undefined;
  let drummer: Drummer | undefined;
  let playing: { kit?: Kit["id"]; bass?: BassSound } = {};
  let wanted = playing;
  let tones = new Set<() => void>();

  const spriteOf = (path: string) => sprites.get(path) ?? loadSprite(context, path);

  async function load(kit: Kit, bass: BassSound) {
    const wish = (wanted = { kit: kit.id, bass });
    const [drums, low] = [PACKS[kit.id], PACKS[bass]];
    const next = new Map([drums, low].map(({ path }) => [path, spriteOf(path)]));
    sprites = new Map([...sprites, ...next]);
    try {
      const [drumSprite, bassSprite] = await Promise.all(next.values());
      if (wish !== wanted) return;
      if (playing.kit !== kit.id) drummer = createDrummer(context, buses.drums, drumSprite, drums);
      if (playing.bass !== bass) bassist = createBassist(context, buses.bass, bassSprite, low);
      playing = wish;
      sprites = next;
    } catch (error) {
      next.forEach((_, path) => sprites.delete(path));
      throw error;
    }
  }

  return {
    load,
    drum: (hit: DrumHit, time: number, perTick: number) => drummer?.hit(hit, time, perTick * TICKS),
    bass: (pluck: Pluck, time: number, perTick: number) => bassist?.pluck(pluck, time, perTick),
    tone({ midi, gain }: { midi: number; gain: number }, time: number, seconds: number) {
      const stop = strike(context, master, { midi, gain: gain * TONE_LEVEL }, Math.max(time, context.currentTime), seconds);
      tones.add(stop);
      setTimeout(() => tones.delete(stop), (time - context.currentTime + seconds + 0.5) * 1000);
    },
    volume: (part: Part, value: number) => buses[part].gain.setTargetAtTime(value ** 2, context.currentTime, 0.02),
    silence() {
      drummer?.silence(context.currentTime, HUSH);
      bassist?.silence(context.currentTime, HUSH);
      tones.forEach((stop) => stop());
      tones = new Set();
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;
