import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeMidi, decodeScore, encodeMidi, encodeScore, exportText, importText } from '../dist/modules/formats.js';

function note(pitch, start, end, program = 0, channel = 0, velocity = 88) {
  return { pitch, start, end, program, channel, velocity };
}

function closeTo(actual, expected, tolerance = 0.6) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≈ ${expected}`);
}

const take = {
  text: 'Qé 😊 2', bpm: 120, duration: 1500,
  notes: [note(60, 0, 180), note(64, 0, 180), note(67, 0, 180), note(74, 560.2, 895.7, 65, 1), note(38, 1010, 1100, 8, 9)],
};

test('texto conserva caracteres y líneas e interpreta corcheas por etiqueta QWERTY', () => {
  const text = 'Qé 😊 2\n\nZd';
  const lines = importText(text, 120);
  assert.equal(exportText(lines), text);
  assert.deepEqual(lines.map(line => line.duration), [1500, 0, 500]);
  assert.deepEqual(lines[0].notes, [note(72, 0, 187.5), note(73, 1250, 1437.5)]);
  assert.deepEqual(lines[2].notes.map(({ pitch }) => pitch), [60, 63]);
  assert.equal(exportText(importText('Q\r\nZ\r', 120)), 'Q\nZ\n');
});

test('texto plano importa ambas filas en el registro elegido', () => {
  const [take] = importText('z2', 120, { firstOctave: 5 });
  assert.equal(take.text, 'z2');
  assert.deepEqual(take.notes, [note(72, 0, 187.5), note(85, 250, 437.5)]);
});

test('texto plano interpreta etiquetas AZERTY y prioriza las detectadas sobre el respaldo', () => {
  const labelsByCode = new Map([['KeyQ', 'a'], ['KeyZ', 'w'], ['Digit2', 'é']]);
  const [take] = importText('AéWq2zB', 120, { firstOctave: 3, labelsByCode });
  assert.equal(take.text, 'AéWq2zB');
  assert.equal(take.duration, 1750);
  assert.deepEqual(take.notes, [
    note(60, 0, 187.5), note(61, 250, 437.5), note(48, 500, 687.5), note(55, 1500, 1687.5),
  ]);
});

test('partitura textual conserva acordes, silencios, texto, percusión y cambios de tempo', () => {
  const source = { ...take, tempos: [{ time: 0, bpm: 120 }, { time: 500, bpm: 90 }] };
  const text = encodeScore(source);
  assert.match(text, /nota 0 180 1 0 88 C4 E4 G4/);
  assert.match(text, /nota 1010 90 10 8 88 38/);
  assert.match(text, /silencio 1100 400/);
  assert.deepEqual(decodeScore(text), source);
  assert.throws(() => decodeScore('SBP 1\ntempo 120\nnota 0 100 17 0 88 C4'), /línea 3/);
  assert.throws(() => decodeScore('SBP 1\ntempo 120\nsilencio 0 0'), /línea 3/);
});

test('partitura escrita a mano acepta silencios, acordes y nombres con alteraciones', () => {
  const text = 'SBP 1\ntempo 120\nsilencio 0 500\nnota 500 250 1 4 96 C#4 Eb4 G4\n';
  const score = decodeScore(text);
  assert.equal(score.duration, 750);
  assert.deepEqual(score.notes.map(n => n.pitch), [61, 63, 67]);
});

test('MIDI de ida y vuelta conserva ataques, finales, acordes, programas y canal 10', () => {
  const decoded = decodeMidi(encodeMidi(take));
  closeTo(decoded.duration, take.duration);
  assert.equal(decoded.bpm, take.bpm);
  assert.equal(decoded.notes.length, take.notes.length);
  for (const [index, actual] of decoded.notes.entries()) {
    const expected = take.notes[index];
    for (const field of ['pitch', 'program', 'channel', 'velocity']) assert.equal(actual[field], expected[field]);
    closeTo(actual.start, expected.start);
    closeTo(actual.end, expected.end);
  }
});

test('MIDI conserva cambios de tempo y reasigna canales para programas superpuestos', () => {
  const source = {
    text: '', bpm: 120, duration: 1500,
    tempos: [{ time: 0, bpm: 120 }, { time: 500, bpm: 60 }],
    notes: [note(60, 100, 1100, 40), note(60, 400, 750, 66), note(60, 650, 875, 40)],
  };
  const midi = decodeMidi(encodeMidi(source));
  assert.deepEqual(midi.tempos, source.tempos);
  assert.equal(new Set(midi.notes.map(n => n.channel)).size, 3);
  for (const [index, event] of midi.notes.entries()) {
    assert.equal(event.program, source.notes[index].program);
    closeTo(event.start, source.notes[index].start);
    closeTo(event.end, source.notes[index].end);
  }
});

function fixtureTrack(events) {
  return [0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, events.length, ...events];
}

test('lector importa un SMF formato 1, running status y tempo en otra pista', () => {
  const fixture = Uint8Array.from([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 2, 0x01, 0xe0,
    ...fixtureTrack([
      0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20,
      0x83, 0x60, 0xff, 0x51, 0x03, 0x0f, 0x42, 0x40,
      0x00, 0xff, 0x2f, 0x00,
    ]),
    ...fixtureTrack([
      0x00, 0xc0, 0x28,
      0x00, 0x90, 0x3c, 0x50,
      0x00, 0x40, 0x50,
      0x87, 0x40, 0x3c, 0x00,
      0x00, 0x40, 0x00,
      0x00, 0xff, 0x2f, 0x00,
    ]),
  ]);
  const decoded = decodeMidi(fixture);
  assert.equal(decoded.duration, 1500);
  assert.deepEqual(decoded.notes, [note(60, 0, 1500, 40, 0, 80), note(64, 0, 1500, 40, 0, 80)]);
  assert.throws(() => decodeMidi(fixture.subarray(0, fixture.length - 2)), /truncado/);
});
