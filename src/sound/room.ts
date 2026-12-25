import { dice } from "../band/random.ts";

export type Spot = readonly [x: number, y: number, z: number];

const SIZE: Spot = [7.2, 5.6, 2.9];
const EARS: Spot = [3.7, 1.5, 1.4];
const EAR_WIDTH = 0.09;
const EAR_TURN = 0.95;
const SPEED = 343;
const ORDER = 3;
const WALLS = 0.62;
const SECONDS = 0.75;
const DECAY = { low: 0.52, high: 0.3 };
const MIXED = 0.028;
const TAIL = 0.075;

const IMAGES = Array.from({ length: ORDER * 2 + 1 }, (_, at) => at - ORDER);

function mirrored(position: number, size: number, image: number) {
  return image % 2 ? (image + 1) * size - position : image * size + position;
}

function smoothed(samples: Float32Array, amountAt: (at: number) => number) {
  let held = 0;
  samples.forEach((value, at) => (samples[at] = held += amountAt(at) * (value - held)));
}

function reflections(samples: Float32Array, rate: number, source: Spot, side: -1 | 1) {
  const ear = [EARS[0] + side * EAR_WIDTH, EARS[1], EARS[2]];
  const direct = Math.hypot(source[0] - ear[0], source[1] - ear[1], source[2] - ear[2]);
  for (const nx of IMAGES) for (const ny of IMAGES) for (const nz of IMAGES) {
    const bounces = Math.abs(nx) + Math.abs(ny) + Math.abs(nz);
    if (!bounces || bounces > ORDER) continue;
    const [dx, dy, dz] = [nx, ny, nz].map((image, axis) => mirrored(source[axis], SIZE[axis], image) - ear[axis]);
    const distance = Math.hypot(dx, dy, dz);
    const facing = 0.6 + 0.4 * Math.cos(Math.atan2(dx, dy) - side * EAR_TURN);
    const at = ((distance - direct) / SPEED) * rate;
    const whole = Math.floor(at);
    const level = (direct / distance) * WALLS ** bounces * facing;
    if (whole + 1 < samples.length) {
      samples[whole] += level * (1 - (at - whole));
      samples[whole + 1] += level * (at - whole);
    }
  }
}

function tail(rate: number, seed: number): Float32Array {
  const random = dice(seed);
  const low = Float32Array.from({ length: Math.round(SECONDS * rate) }, () => random() * 2 - 1);
  const high = low.slice();
  smoothed(low, () => 0.12);
  high.forEach((value, at) => (high[at] = value - low[at]));
  smoothed(high, () => 0.5);
  return low.map((value, at) => {
    const time = at / rate;
    const swell = Math.min(1, time / MIXED) ** 2;
    return TAIL * swell * (2.2 * value * 10 ** ((-3 * time) / DECAY.low) + high[at] * 10 ** ((-3 * time) / DECAY.high));
  });
}

export function impulse(rate: number, source: Spot, seed: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  return [-1, 1].map((side) => {
    const samples = new Float32Array(Math.round(SECONDS * rate));
    reflections(samples, rate, source, side as -1 | 1);
    smoothed(samples, () => 0.55);
    tail(rate, seed + side).forEach((value, at) => (samples[at] += value));
    return samples;
  }) as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
}

export function createRoom(context: BaseAudioContext, source: Spot, seed: number, { from, amount }: { from: number; amount: number }) {
  const input = new GainNode(context, { gain: amount });
  const buffer = new AudioBuffer({ numberOfChannels: 2, length: Math.round(SECONDS * context.sampleRate), sampleRate: context.sampleRate });
  impulse(context.sampleRate, source, seed).forEach((channel, at) => buffer.copyToChannel(channel, at));
  const air = new ConvolverNode(context, { buffer, disableNormalization: true });
  input.connect(new BiquadFilterNode(context, { type: "highpass", frequency: from })).connect(air);
  return { input, output: air };
}
