import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";
import { quantizeScore, renderScore } from "../dist/modules/notation.js";

const note = (pitch, start, end, channel = 0) => ({
  pitch, start, end, channel, program: 0, velocity: 88,
});
const take = (notes, duration, tempos) => ({ text: "", bpm: 120, duration, notes, tempos });
const positions = score => score.bars.flat().map(cell => ({
  start: cell.start,
  length: cell.length,
  pitches: cell.heads.map(head => head.pitch).sort((a, b) => a - b),
}));

test("places attacks, releases and the silence between them at independent grid positions", () => {
  const notes = [note(60, 0, 130), note(62, 510, 1500)];
  deepEqual(positions(quantizeScore(take(notes, 1500), 4)), [
    { start: 0, length: 1, pitches: [60] },
    { start: 1, length: 1, pitches: [] },
    { start: 2, length: 2, pitches: [] },
    { start: 4, length: 4, pitches: [62] },
    { start: 8, length: 4, pitches: [62] },
  ]);
  equal(notes[0].end, 130);
  equal(notes[1].start, 510);
});

test("groups a triad and ties each note only for its own release", () => {
  const score = quantizeScore(take([
    note(60, 0, 1000), note(64, 4, 500), note(67, 10, 750),
  ], 1000), 2);
  const [triad, thirdBeat, final] = score.bars[0];
  deepEqual(triad.heads.map(head => [head.pitch, head.tiedFrom, head.tiedTo]), [
    [60, false, true], [64, false, false], [67, false, true],
  ]);
  deepEqual(thirdBeat.heads.map(head => head.pitch), [60, 67]);
  deepEqual(final.heads.map(head => head.pitch), [60]);
});

test("preserves re-attack identity and makes notes shorter than the grid visible", () => {
  const cells = quantizeScore(take([
    note(64, 0, 5), note(64, 250, 254),
  ], 260), 2).bars[0];
  deepEqual(cells.map(cell => [cell.start, cell.length]), [[0, 2], [2, 2]]);
  ok(cells.every(cell => !cell.heads[0].tiedFrom && !cell.heads[0].tiedTo));
});

test("follows MIDI tempo changes and ties durations that cross a bar", () => {
  const score = quantizeScore(take([
    note(59, 1100, 2500),
  ], 2500, [{ time: 1000, bpm: 60 }]), 4);
  equal(score.bars[0].at(-1).start, 12);
  equal(score.bars[0].at(-2).heads[0].tiedTo, true);
  equal(score.bars[0].at(-1).heads[0].tiedTo, false);
  // Two beats at 120 BPM, followed by one and a half beats at 60.
  equal(score.bars.length, 1);
  equal(score.bars[0].at(-1).length, 2);

  const crossing = quantizeScore(take([note(59, 1500, 2750)], 2750), 4);
  equal(crossing.bars[0].at(-1).heads[0].tiedTo, true);
  equal(crossing.bars[1][0].heads[0].tiedFrom, true);
  equal(crossing.bars[1].at(-1).heads[0].tiedTo, false);
});

test("distinguishes melodic tones and drum hits at the same MIDI number", () => {
  const score = quantizeScore(take([note(38, 0, 125), note(38, 0, 125, 9)], 125), 4);
  deepEqual(score.bars[0][0].heads.map(head => head.percussion), [false, true]);
});

test("wraps systems at phone width and draws ties, rests and accidentals", () => {
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.attributes = {}; }
    setAttribute(key, value) { this.attributes[key] = value; }
    append(...elements) { this.children.push(...elements); }
    byClass(name) {
      return [
        ...(this.attributes.class === name ? [this] : []),
        ...this.children.flatMap(child => child.byClass(name)),
      ];
    }
  }
  globalThis.document = { createElementNS: (_namespace, tag) => new Element(tag) };
  try {
    const performance = take([
      note(61, 0, 250), note(60, 250, 500), note(64, 1500, 4200), note(67, 6000, 6200),
    ], 6200);
    const narrow = renderScore(performance, 4, 320);
    const wide = renderScore(performance, 4, 1024);
    ok(narrow.byClass("score-system").length > wide.byClass("score-system").length);
    deepEqual(narrow.byClass("score-accidental").map(el => el.attributes["data-accidental"]), ["sharp", "natural"]);
    ok(narrow.byClass("score-rest").length > 0);
    ok(narrow.byClass("score-tie").length > 0);
    equal(narrow.byClass("score-bar").length, 4);

    const layered = renderScore(take([note(60, 0, 500), note(38, 125, 250, 9)], 500), 4, 480);
    deepEqual(layered.byClass("score-note").map(el => [el.attributes["data-midi"], el.attributes["data-length"]]), [
      ["60", "4"], ["38", "1"],
    ]);
    equal(layered.byClass("score-tie").length, 0);
  } finally {
    delete globalThis.document;
  }
});
