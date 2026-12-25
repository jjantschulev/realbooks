import type { Sprite } from "./sprite.ts";
import { amplitude, type Take } from "./takes.ts";

const LEAD = 0.002;
const SETTLED = 4;
const SEAM = 0.06;

export type Shelf = { frequency: number; perDecibel: number; most: number };
export type Sounding = { until: number; rate: AudioParam; pitch: number; end: (time: number, fade: number) => void; hold: (time: number) => boolean };
export type Cue = {
  take: Take;
  time: number;
  loud: number;
  force: number;
  shelf: Shelf;
  pitch?: number;
  skip?: number;
  rise?: number;
};

export function createVoices(context: BaseAudioContext, output: AudioNode, sprite: Sprite) {
  const alive = new Set<Sounding>();

  function play({ take, time, loud, force, shelf, pitch = 1, skip = 0, rise = 0 }: Cue): Sounding {
    const late = Math.max(0, context.currentTime - time);
    const start = time + late;
    const lead = skip || late ? 0 : Math.min(LEAD, start);
    const source = new AudioBufferSourceNode(context, { buffer: sprite.buffer, playbackRate: pitch });
    const tilt = Math.max(-shelf.most, Math.min(shelf.most / 2, (force - take.force) * shelf.perDecibel));
    const tone = new BiquadFilterNode(context, { type: "highshelf", frequency: shelf.frequency, gain: tilt });
    const peak = amplitude(loud - take.level);
    const envelope = new GainNode(context, { gain: rise ? 0 : peak });
    if (rise) {
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(peak, start + rise);
    }
    source.connect(tone).connect(envelope).connect(output);
    const from = skip + late * pitch;
    const left = Math.max(0, take.seconds - from);
    const whole = start + left / pitch;
    source.start(start - lead / pitch, sprite.origin + take.at + from - lead, left + lead);
    let ending = whole;
    const sounding: Sounding = {
      until: whole,
      rate: source.playbackRate,
      pitch,
      end(when, fade) {
        if (when >= sounding.until) return;
        const fades = Math.max(when, start + rise);
        const gone = when < start ? start - lead : fades + fade * 2;
        envelope.gain.setTargetAtTime(0, fades, fade / SETTLED);
        source.stop(gone);
        ending = Math.min(ending, fades);
        sounding.until = gone;
      },
      hold(when) {
        if (ending < Math.max(context.currentTime, when - SEAM)) return false;
        envelope.gain.cancelScheduledValues(ending);
        source.stop(whole);
        ending = sounding.until = whole;
        return true;
      },
    };
    alive.add(sounding);
    source.onended = () => alive.delete(sounding);
    return sounding;
  }

  return { play, silence: (time: number, fade: number) => alive.forEach((sounding) => sounding.end(time, fade)) };
}
