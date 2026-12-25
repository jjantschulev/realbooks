import { createComposer, type Composer } from "../duo/composer.ts";
import { createEngine, type Engine } from "../sound/engine.ts";

export type Output = { context: AudioContext; engine: Engine };
let shared: Output | undefined;
let composer: Composer | undefined;

function createOutput(): Output {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = "playback";
  const context = new AudioContext({ latencyHint: "playback" });
  return { context, engine: createEngine(context) };
}

export const openOutput = () => (shared ??= createOutput());

const STAGGER = 0.012;
export function sound(midis: number[]) {
  const { context, engine } = openOutput();
  void context.resume();
  midis.forEach((midi, at) => engine.tone({ midi, gain: midis.length > 1 ? 0.55 : 1 }, context.currentTime + at * STAGGER, 0.9));
}

export async function openComposer(): Promise<Composer> {
  composer ??= createComposer();
  const opened = composer;
  try {
    await opened.ready;
  } catch (error) {
    opened.close();
    if (composer === opened) composer = undefined;
    throw error;
  }
  return opened;
}
