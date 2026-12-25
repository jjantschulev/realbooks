export type Sprite = { buffer: AudioBuffer; origin: number };

const MARK_WITHIN = 0.2;

function markOf(buffer: AudioBuffer): number {
  const start = buffer.getChannelData(0).subarray(0, Math.round(MARK_WITHIN * buffer.sampleRate));
  let peak = 0;
  start.forEach((value, at) => (peak = Math.abs(value) > Math.abs(start[peak]) ? at : peak));
  return peak / buffer.sampleRate;
}

export async function loadSprite(context: BaseAudioContext, path: string): Promise<Sprite> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} did not load`);
  const buffer = await context.decodeAudioData(await response.arrayBuffer());
  return { buffer, origin: markOf(buffer) };
}
