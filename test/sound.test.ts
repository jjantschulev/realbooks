import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { test } from "node:test";
import type { BassNote } from "../src/band/notes.ts";
import { dice } from "../src/band/random.ts";
import { TICKS } from "../src/music/duration.ts";
import { fingers, STRINGS, type Pluck } from "../src/sound/fingers.ts";
import { PACKS } from "../src/sound/packs.ts";
import { impulse } from "../src/sound/room.ts";
import { createChooser, type Take } from "../src/sound/takes.ts";

const MEGABYTE = 1e6;
const packs = Object.entries(PACKS);

const lineOf = (seed: number, length = 200): BassNote[] => {
  const random = dice(seed);
  let at = 0;
  let midi = 40;
  return Array.from({ length }, () => {
    const ticks = [TICKS / 2, TICKS, TICKS, TICKS * 2, TICKS * 4][Math.floor(random() * 5)];
    midi = Math.min(60, Math.max(28, midi + Math.round(random() * 14 - 7)));
    const note = { at, ticks, midi, gain: 0.7 + random() * 0.3 };
    at += ticks + (random() < 0.1 ? TICKS : 0);
    return note;
  });
};
const lines = Array.from({ length: 30 }, (_, seed) => ({ notes: lineOf(seed), tempo: 60 + seed * 8 }));
const walk = (midis: number[], touch?: BassNote["touch"]): BassNote[] => midis.map((midi, at) => ({ at: at * TICKS, ticks: TICKS, midi, gain: 0.85, ...(at === 1 && touch && { touch }) }));
const endOf = ({ at, ticks, ring }: Pluck) => at + ticks + ring;

test("each pack is one file of a few megabytes, and its takes never overlap", () => {
  for (const [name, { path, sounds }] of packs) {
    assert.ok(statSync(`public${path}`).size < 6 * MEGABYTE, name);
    const takes = Object.values(sounds).flat().toSorted((a, b) => a.at - b.at);
    takes.slice(1).forEach((take, at) => assert.ok(take.at >= takes[at].at + takes[at].seconds, `${name}: ${take.at}`));
  }
});

test("every sound that can come twice has more than one take", () => {
  for (const [name, { sounds }] of packs) for (const [sound, takes] of Object.entries(sounds)) assert.ok(takes.length > 3 || sound.startsWith("sw"), `${name}: ${sound}`);
});

test("no take plays twice in a row, and a louder hit gets a louder take", () => {
  const { snare } = PACKS.jazz.sounds;
  const choose = createChooser();
  const same = Array.from({ length: 50 }, () => choose(snare, { force: -20 }));
  same.slice(1).forEach((take, at) => assert.notEqual(take, same[at]));
  const average = (force: number) => {
    const picks = createChooser();
    return Array.from({ length: 12 }, () => picks(snare, { force }).force).reduce((sum, each) => sum + each, 0) / 12;
  };
  assert.ok(average(-34) < average(-26) && average(-26) < average(-18));
});

test("a long note gets a take that lasts, at a near pitch", () => {
  for (const bass of [PACKS.acoustic, PACKS.electric]) {
    for (let midi = 28; midi <= 60; midi++) {
      const take: Take = createChooser()(bass.sounds.note, { force: 0, midi, seconds: 3 });
      assert.ok(take.seconds > 3 && Math.abs(take.midi! - midi) <= 5, `${midi} from ${take.midi}`);
    }
  }
});

test("every note is on a string and a fret that sound it", () => {
  for (const { notes, tempo } of lines) {
    const plucks = fingers(notes, tempo);
    assert.equal(plucks.length, notes.length);
    plucks.forEach(({ midi, string, fret }, at) => {
      assert.equal(STRINGS[string] + fret, midi);
      assert.equal(midi, notes[at].midi);
      assert.ok(fret >= 0 && fret <= 20, `fret ${fret}`);
    });
  }
});

test("a string that rings stops before it is used again", () => {
  for (const { notes, tempo } of lines) {
    const plucks = fingers(notes, tempo);
    plucks.forEach((pluck, at) => {
      const again = plucks.slice(at + 1).find(({ string }) => string === pluck.string);
      assert.ok(!pluck.ring || pluck.fret === 0);
      assert.ok(!again || endOf(pluck) <= Math.max(again.at, pluck.at + pluck.ticks), `${pluck.at}`);
    });
  }
});

test("a joined note follows on the same string, a short way from the note before", () => {
  const joined = lines.flatMap(({ notes, tempo }) => {
    const plucks = fingers(notes, tempo);
    return plucks.flatMap((pluck, at) => (pluck.joined ? [[plucks[at - 1], pluck]] : []));
  });
  assert.ok(joined.length > 10);
  for (const [before, pluck] of joined) {
    assert.equal(before.string, pluck.string);
    assert.ok(Math.abs(before.midi - pluck.midi) <= 2);
    assert.ok(before.lasts >= before.ticks + pluck.ticks);
  }
});

test("a touch that the note asks for is the touch it gets", () => {
  const [, hammered] = fingers(walk([40, 42, 45], "hammer"), 140);
  assert.ok(hammered.joined && hammered.glide === 0);
  const [, slid] = fingers(walk([41, 44, 45], "slide"), 140);
  assert.ok(slid.joined && slid.glide === -3);
  const [, dead, after] = fingers(walk([40, 40, 41], "dead"), 140);
  assert.ok(!dead.joined && !dead.vibrato && dead.ring === 0 && !after.joined);
});

test("only long notes in slow songs get vibrato, and never an open string", () => {
  const held = [35, 33].map((midi, at) => ({ at: at * TICKS * 4, ticks: TICKS * 4, midi, gain: 0.8 }));
  assert.deepEqual(fingers(held, 60).map(({ vibrato, fret }) => vibrato === fret > 0), [true, true]);
  assert.ok(fingers(held, 220).every(({ vibrato }) => !vibrato));
});

test("the room is the same each time, quiet before the first wall and gone after a second", () => {
  const [left, right] = impulse(48000, [2.6, 3.7, 0.9], 11);
  assert.deepEqual(left, impulse(48000, [2.6, 3.7, 0.9], 11)[0]);
  const energy = (samples: Float32Array) => samples.reduce((sum, value) => sum + value * value, 0);
  assert.ok(energy(left.subarray(0, 40)) < energy(left) / 100);
  assert.ok(energy(left.subarray(-4800)) < energy(left) / 1000);
  assert.ok(Math.abs(10 * Math.log10(energy(left) / energy(right))) < 3);
});
