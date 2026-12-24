const EVEN = 0.5;

export function inBeat(beat: number, swing: number): number {
  const whole = Math.floor(beat + 0.001);
  const part = Math.round((beat - whole) * 100) / 100;
  if (part === 0.51) return whole + EVEN;
  if (swing === EVEN) return beat;
  if (part === 0.5 || part === 0.67) return whole + swing;
  return part === 0.33 ? whole + swing / 2 : beat;
}

const CURVE: [number, number][] = [[170, 0.685], [185, 0.67], [200, 0.65], [220, 0.63], [240, 0.61], [270, 0.58], [300, 0.56], [340, 0.53]];

export function swingAt(bpm: number): number {
  const at = CURVE.findIndex(([tempo]) => bpm <= tempo);
  if (at < 0) return CURVE.at(-1)![1];
  if (at === 0) return CURVE[0][1];
  const [[slow, wide], [fast, tight]] = [CURVE[at - 1], CURVE[at]];
  return wide + ((tight - wide) * (bpm - slow)) / (fast - slow);
}
