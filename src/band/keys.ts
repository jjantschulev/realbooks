export type Tone = { midi: number; gain: number };

const SHIMMER = 14;

export function strike(context: BaseAudioContext, output: AudioNode, { midi, gain }: Tone, time: number, seconds: number): () => void {
  const frequency = 440 * 2 ** ((midi - 69) / 12);
  const end = time + seconds;
  const body = new GainNode(context, { gain: 0 });
  const tone = new OscillatorNode(context, { frequency });
  const partials = [{ ratio: 1, depth: 1.1, fade: 0.35 }, { ratio: SHIMMER, depth: 0.35, fade: 0.06 }].map(({ ratio, depth, fade }) => {
    const partial = new OscillatorNode(context, { frequency: Math.min(frequency * ratio, context.sampleRate / 2.2) });
    const amount = new GainNode(context, { gain: 0 });
    amount.gain.setValueAtTime(frequency * depth, time);
    amount.gain.setTargetAtTime(frequency * depth * 0.12, time, fade);
    partial.connect(amount).connect(tone.frequency);
    return partial;
  });
  body.gain.setValueAtTime(0, time);
  body.gain.linearRampToValueAtTime(gain, time + 0.004);
  body.gain.setTargetAtTime(gain * 0.25, time + 0.01, 0.7);
  body.gain.setTargetAtTime(0, end, 0.05);
  tone.connect(body).connect(output);
  const oscillators = [tone, ...partials];
  oscillators.forEach((each) => (each.start(time), each.stop(end + 0.4)));
  return () => {
    body.gain.cancelScheduledValues(context.currentTime);
    body.gain.setTargetAtTime(0, context.currentTime, 0.03);
    oscillators.forEach((each) => each.stop(context.currentTime + 0.2));
  };
}
