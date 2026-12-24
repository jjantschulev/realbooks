import assert from "node:assert/strict";
import { test } from "node:test";
import { parseChord, writeChord } from "../src/music/chord.ts";
import { canAdd, GROUPS, isCore, readParts, SEMITONES, toggle, toggleAltered, writeParts, type Part } from "../src/music/parts.ts";

const every = new Map<string, Part[]>();
const grow = (parts: Part[]) => {
  const key = parts.join();
  if (every.has(key)) return;
  every.set(key, parts);
  for (const part of GROUPS.flat()) grow(toggle(parts, part));
  grow(toggleAltered(parts));
};
grow(readParts(""));

test("every chord the pad can make has its own symbol, and the symbol reads back as the same chord", () => {
  const names = new Set<string>();
  for (const parts of every.values()) {
    const symbol = writeChord("Bb", parts);
    assert.deepEqual(parseChord(symbol)!.parts, parts, symbol);
    assert.equal(parseChord(symbol)!.body, writeParts(parts));
    assert.deepEqual(parseChord(writeChord("C", parts))!.parts, parts);
    names.add(symbol);
  }
  assert.ok(every.size > 500);
  assert.equal(names.size, every.size);
});

test("no chord holds the same tone twice, and each has one third", () => {
  for (const parts of every.values()) {
    const tones = parts.map((part) => SEMITONES[part]);
    assert.equal(new Set(tones).size, tones.length, parts.join(" "));
    assert.equal(parts.filter((part) => GROUPS[0].includes(part)).length, 1);
  }
});

test("the pad only offers parts that it can add", () => {
  for (const parts of every.values()) {
    for (const part of GROUPS.flat()) assert.equal(canAdd(parts, part) || parts.includes(part), toggle(parts, part).includes(part) || parts.includes(part));
  }
});

const press = (...pressed: Part[]) => writeParts(pressed.reduce(toggle, readParts("")));

test("symbols follow jazz spelling", () => {
  assert.equal(press(), "");
  assert.equal(press("b3", "b7"), "m7");
  assert.equal(press("maj7", "9"), "maj9");
  assert.equal(press("b7", "13"), "13");
  assert.equal(press("b7", "13", "9"), "7add13");
  assert.equal(press("b7", "13", "b9"), "13b9");
  assert.equal(press("b3", "b7", "11"), "m11");
  assert.equal(press("b3", "b5", "b7"), "m7b5");
  assert.equal(press("b3", "b5", "6"), "dim7");
  assert.equal(press("b3", "maj7"), "mMaj7");
  assert.equal(press("6", "9"), "69");
  assert.equal(press("sus4", "b7", "9"), "9sus4");
  assert.equal(press("#5"), "aug");
  assert.equal(press("#5", "b7", "b9"), "7#5b9");
  assert.equal(press("b9", "b7", "#11"), "7b9#11");
  assert.equal(press("b7", "b9", "#9", "#11", "b13"), "7alt");
  assert.equal(press("9"), "add9");
  assert.equal(press("b5"), "(b5)");
});

test("loose spellings get the one right spelling", () => {
  const right = { "7b9#5": "7#5b9", "7#11#9": "7#9#11", aug7: "7#5", "7sus": "7sus4", m7b5add11: "m7b5add11", add13: "6", "7b9sus4": "7sus4b9" };
  for (const [loose, body] of Object.entries(right)) assert.equal(parseChord(`C${loose}`)!.body, body, loose);
});

test("a second press takes a part away", () => {
  const pressed = (body: string, part: Part) => writeParts(toggle(readParts(body), part));
  assert.equal(pressed("m7", "b3"), "7");
  assert.equal(pressed("7#5", "#5"), "7");
  assert.equal(pressed("maj7", "maj7"), "");
  assert.equal(pressed("7alt", "b9"), "7#9#11b13");
  assert.equal(writeParts(toggleAltered(readParts("9"))), "7alt");
  assert.equal(writeParts(toggleAltered(readParts("7alt"))), "7");
  assert.ok(readParts("7alt").every((part) => part !== "5") && readParts("7").some((part) => part === "5" && isCore(part)));
});
