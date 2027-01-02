import { KEYS, OCTAVES, pitchAtOctave } from './keyboard.js';
import type { Note, Take } from './model.js';

const PPQ = 960;
const DRUM_CHANNEL = 9;
const MAX_DELTA = 0x0fffffff;
interface TextKeyboard {
  firstOctave?: number;
  labelsByCode?: ReadonlyMap<string, string>;
}

export function exportText(takes: Take[]): string {
  return takes.map(take => take.text).join('\n');
}

export function importText(text: string, bpm: number, keyboard: TextKeyboard = {}): Take[] {
  const { firstOctave = OCTAVES.initial, labelsByCode } = keyboard;
  const detectedPitches = new Map<string, number>();
  const fallbackPitches = new Map<string, number>();
  for (const key of KEYS) {
    const detected = labelsByCode?.get(key.code);
    const label = detected ?? key.label;
    if ([...label].length !== 1) continue;
    const pitches = detected === undefined ? fallbackPitches : detectedPitches;
    const character = label.toLowerCase();
    if (!pitches.has(character)) pitches.set(character, pitchAtOctave(key, firstOctave));
  }

  const step = 30000 / bpm;
  return text.split(/\r\n|\r|\n/).map(line => {
    const characters = [...line];
    const notes = characters.flatMap((character, index) => {
      const label = character.toLowerCase();
      const pitch = detectedPitches.get(label) ?? fallbackPitches.get(label);
      if (pitch === undefined) return [];
      return [{ pitch, start: index * step, end: (index + 0.75) * step, velocity: 88, program: 0, channel: 0 }];
    });
    return { text: line, notes, bpm, duration: characters.length * step };
  });
}

const pitchNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const naturalPitches: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function pitchName(pitch: number): string {
  return `${pitchNames[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
}

function parsePitch(name: string): number {
  if (/^\d{1,3}$/.test(name)) return Number(name);
  const match = /^([A-G])([#b]?)(-?\d{1,2})$/.exec(name);
  if (!match) return NaN;
  const [, letter, accidental, octave] = match;
  return 12 * (Number(octave) + 1) + naturalPitches[letter] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0);
}

export function encodeScore(take: Take): string {
  const lines = ['SBP 1', `tempo ${take.bpm}`, `duracion ${take.duration}`, `texto ${JSON.stringify(take.text)}`];
  for (const mark of take.tempos ?? []) {
    if (mark.time > 0 || mark.bpm !== take.bpm) lines.push(`cambio ${mark.time} ${mark.bpm}`);
  }
  const chords = new Map<string, { start: number; names: string[] }>();
  const rests: { start: number; line: string }[] = [];
  let soundingUntil = 0;
  const notes = [...take.notes].sort((a, b) => a.start - b.start);
  for (const note of notes) {
    if (note.start > soundingUntil) {
      rests.push({ start: soundingUntil, line: `silencio ${soundingUntil} ${note.start - soundingUntil}` });
    }
    soundingUntil = Math.max(soundingUntil, note.end);
    const key = `nota ${note.start} ${note.end - note.start} ${note.channel + 1} ${note.program} ${note.velocity}`;
    const chord = chords.get(key) ?? { start: note.start, names: [] };
    chord.names.push(note.channel === DRUM_CHANNEL ? `${note.pitch}` : pitchName(note.pitch));
    chords.set(key, chord);
  }
  if (take.duration > soundingUntil) {
    rests.push({ start: soundingUntil, line: `silencio ${soundingUntil} ${take.duration - soundingUntil}` });
  }
  const events = [...rests, ...Array.from(chords, ([key, chord]) => ({ start: chord.start, line: `${key} ${chord.names.join(' ')}` }))];
  lines.push(...events.sort((a, b) => a.start - b.start).map(event => event.line));
  return lines.join('\n') + '\n';
}

function inRange(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

function integerInRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && inRange(value, min, max);
}

function numberField(token: string | undefined): number {
  return token && /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(token) ? Number(token) : NaN;
}

function validTempo(bpm: number): boolean {
  return integerInRange(Math.round(60000000 / bpm), 1, 0xffffff);
}

export function decodeScore(source: string): Take {
  const rows = source.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (rows.shift()?.trim() !== 'SBP 1') throw new Error('La primera línea debe ser SBP 1.');
  const notes: Note[] = [];
  const marks: { time: number; bpm: number }[] = [];
  let bpm: number | undefined;
  let text: string | undefined;
  let duration: number | undefined;
  let end = 0;
  for (const [index, row] of rows.entries()) {
    const line = row.trim();
    if (!line || line.startsWith(';')) continue;
    const [command, ...fields] = line.split(/\s+/);
    const [start, length, channel, program, velocity] = fields.slice(0, 5).map(numberField);
    const fail = () => { throw new Error(`Partitura inválida en línea ${index + 2} (${command}).`); };
    switch (command) {
      case 'tempo':
        if (bpm !== undefined || fields.length !== 1 || !validTempo(start)) fail();
        bpm = start;
        break;
      case 'duracion':
        if (duration !== undefined || fields.length !== 1 || !inRange(start, 0, Number.MAX_SAFE_INTEGER)) fail();
        duration = start;
        break;
      case 'texto': {
        let value: unknown;
        try { value = JSON.parse(line.slice(command.length)); }
        catch { fail(); }
        if (text !== undefined || typeof value !== 'string' || /[\r\n]/.test(value)) fail();
        text = value as string;
        break;
      }
      case 'cambio':
        if (fields.length !== 2 || !inRange(start, 0, Number.MAX_SAFE_INTEGER) || !validTempo(length)) fail();
        marks.push({ time: start, bpm: length });
        break;
      case 'nota':
      case 'silencio':
        if (!inRange(start, 0, Number.MAX_SAFE_INTEGER) || !inRange(start + length, start, Number.MAX_SAFE_INTEGER) || start + length === start) fail();
        end = Math.max(end, start + length);
        if (command === 'silencio') {
          if (fields.length !== 2) fail();
          break;
        }
        if (!integerInRange(channel, 1, 16) || !integerInRange(program, 0, 127) || !integerInRange(velocity, 1, 127) || fields.length < 6) fail();
        for (const name of fields.slice(5)) {
          const pitch = parsePitch(name);
          if (!integerInRange(pitch, 0, 127)) fail();
          notes.push({ pitch, start, end: start + length, velocity, program, channel: channel - 1 });
        }
        break;
      default:
        fail();
    }
  }
  if (bpm === undefined) throw new Error('Falta el tempo inicial.');
  const tempos = normalizeTempos(bpm, marks);
  const lastChange = tempos[tempos.length - 1].time;
  return {
    text: text ?? '', bpm: tempos[0].bpm, tempos,
    duration: Math.max(duration ?? 0, end, lastChange),
    notes: notes.sort((a, b) => a.start - b.start),
  };
}

function normalizeTempos(bpm: number, marks: Take['tempos'] = []): { time: number; bpm: number }[] {
  const unique = new Map([[0, bpm]]);
  for (const mark of marks) unique.set(mark.time, mark.bpm);
  return Array.from(unique, ([time, tempo]) => ({ time, bpm: tempo })).sort((a, b) => a.time - b.time);
}

function variableLength(value: number): number[] {
  if (!integerInRange(value, 0, MAX_DELTA)) throw new Error('El intervalo MIDI supera el máximo del formato.');
  const bytes = [value & 127];
  for (value >>>= 7; value; value >>>= 7) bytes.unshift((value & 127) | 128);
  return bytes;
}

function toBytes(value: number, length: number): number[] {
  return Array.from({ length }, (_, i) => (value >>> (8 * (length - i - 1))) & 255);
}

type MidiEvent = { tick: number; bytes: number[] };
type MidiChannel = { program: number; sounding: Map<number, number> };

export function encodeMidi(take: Take): Uint8Array<ArrayBuffer> {
  const tempoMarks = normalizeTempos(take.bpm, take.tempos).map(({ time, bpm }) => {
    if (!validTempo(bpm)) throw new Error('El tempo está fuera del rango MIDI.');
    return { time, micros: Math.round(60000000 / bpm), tick: 0 };
  });
  for (let i = 1; i < tempoMarks.length; i++) {
    const previous = tempoMarks[i - 1];
    const current = tempoMarks[i];
    current.tick = Math.max(previous.tick + 1, previous.tick + Math.round((current.time - previous.time) * 1000 * PPQ / previous.micros));
  }
  const events: MidiEvent[] = tempoMarks.map(({ tick, micros }) => ({ tick, bytes: [0xff, 0x51, 3, ...toBytes(micros, 3)] }));
  const tickOf = (time: number) => {
    const mark = latestAt(tempoMarks, ({ time: start }) => start <= time);
    return mark.tick + Math.round((time - mark.time) * 1000 * PPQ / mark.micros);
  };
  const channels: MidiChannel[] = Array.from({ length: 16 }, () => ({ program: -1, sounding: new Map() }));
  const notes = [...take.notes].sort((a, b) => a.start - b.start);
  let lastTick = tickOf(take.duration);
  for (const note of notes) {
    const start = tickOf(note.start);
    const end = Math.max(tickOf(note.end), start + 1);
    let channel = DRUM_CHANNEL;
    if (note.channel !== DRUM_CHANNEL) {
      for (const state of channels) {
        for (const [pitch, release] of state.sounding) {
          if (release <= start) state.sounding.delete(pitch);
        }
      }
      const compatible = (state: MidiChannel, index: number) => index !== DRUM_CHANNEL && (
        state.sounding.size === 0 || (state.program === note.program && !state.sounding.has(note.pitch))
      );
      const preferred = channels[note.channel];
      channel = preferred && compatible(preferred, note.channel) ? note.channel
        : channels.findIndex((state, index) => compatible(state, index) && state.program === note.program);
      if (channel < 0) channel = channels.findIndex(compatible);
      if (channel < 0) throw new Error('La toma requiere más de 15 canales melódicos MIDI simultáneos.');
      channels[channel].sounding.set(note.pitch, end);
    }
    if (channels[channel].program !== note.program) {
      events.push({ tick: start, bytes: [0xc0 | channel, note.program] });
      channels[channel].program = note.program;
    }
    events.push({ tick: start, bytes: [0x90 | channel, note.pitch, note.velocity] });
    events.push({ tick: end, bytes: [0x80 | channel, note.pitch, 0] });
    lastTick = Math.max(lastTick, end);
  }
  events.push({ tick: Math.max(lastTick, tempoMarks[tempoMarks.length - 1].tick), bytes: [0xff, 0x2f, 0] });
  events.sort((a, b) => a.tick - b.tick);
  const data: number[] = [];
  let tick = 0;
  for (const event of events) {
    data.push(...variableLength(event.tick - tick), ...event.bytes);
    tick = event.tick;
  }
  const result = new Uint8Array(22 + data.length);
  result.set([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, ...toBytes(PPQ, 2),
    0x4d, 0x54, 0x72, 0x6b, ...toBytes(data.length, 4),
  ]);
  result.set(data, 22);
  return result;
}

type RawEvent = { tick: number; status: number; first: number; second: number };

class MidiReader {
  offset = 0;

  constructor(readonly bytes: Uint8Array) {}

  byte(): number {
    if (this.offset >= this.bytes.length) throw new Error('El archivo MIDI está truncado.');
    return this.bytes[this.offset++];
  }

  unsigned(length: number): number {
    let value = 0;
    for (let i = 0; i < length; i++) value = value * 256 + this.byte();
    return value;
  }

  variable(): number {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const byte = this.byte();
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
    throw new Error('El archivo MIDI tiene un intervalo inválido.');
  }

  chunk(length: number): MidiReader {
    if (this.offset + length > this.bytes.length) throw new Error('El archivo MIDI está truncado.');
    const section = new MidiReader(this.bytes.subarray(this.offset, this.offset + length));
    this.offset += length;
    return section;
  }

  dataByte(): number {
    const value = this.byte();
    if (value >= 128) throw new Error('El archivo MIDI tiene un dato de canal inválido.');
    return value;
  }
}

function readTrack(track: MidiReader, events: RawEvent[]): number {
  let tick = 0;
  let running = 0;
  while (track.offset < track.bytes.length) {
    tick += track.variable();
    let status = track.byte();
    if (status < 128) {
      if (!running) throw new Error('El archivo MIDI tiene un estado de canal inválido.');
      track.offset--;
      status = running;
    }
    if (status < 0xf0) {
      running = status;
      const type = status & 0xf0;
      const first = track.dataByte();
      const second = type === 0xc0 || type === 0xd0 ? 0 : track.dataByte();
      if (type === 0x80 || type === 0x90 || type === 0xc0) events.push({ tick, status, first, second });
    } else {
      running = 0;
      if (status === 0xff) {
        const type = track.byte();
        const payload = track.chunk(track.variable());
        if (type === 0x2f) return tick;
        if (type === 0x51 && payload.bytes.length === 3) {
          const micros = payload.unsigned(3);
          if (micros === 0) throw new Error('El archivo MIDI tiene un tempo inválido.');
          events.push({ tick, status, first: micros, second: 0 });
        }
      } else if (status === 0xf0 || status === 0xf7) {
        track.chunk(track.variable());
      } else {
        throw new Error('El archivo MIDI contiene un evento de sistema incompatible.');
      }
    }
  }
  return tick;
}

function latestAt<T>(values: T[], matches: (value: T) => boolean): T {
  let low = 0;
  let high = values.length;
  while (low + 1 < high) {
    const middle = (low + high) >>> 1;
    if (matches(values[middle])) low = middle;
    else high = middle;
  }
  return values[low];
}

export function decodeMidi(data: ArrayBuffer | Uint8Array): Take {
  const input = new MidiReader(data instanceof Uint8Array ? data : new Uint8Array(data));
  if (input.unsigned(4) !== 0x4d546864) throw new Error('El archivo no tiene una cabecera MIDI estándar.');
  const header = input.chunk(input.unsigned(4));
  const format = header.unsigned(2);
  const count = header.unsigned(2);
  const division = header.unsigned(2);
  if (format > 1) throw new Error('Se admiten archivos MIDI de formato 0 y 1.');
  if (division === 0 || (division & 0x8000)) throw new Error('Se admiten archivos MIDI con división PPQ.');
  if (count === 0 || (format === 0 && count !== 1)) throw new Error('El número de pistas MIDI es inválido.');
  const events: RawEvent[] = [];
  let lastTick = 0;
  for (let seen = 0; seen < count;) {
    const tag = input.unsigned(4);
    const track = input.chunk(input.unsigned(4));
    if (tag === 0x4d54726b) {
      lastTick = Math.max(lastTick, readTrack(track, events));
      seen++;
    }
  }
  events.sort((a, b) => a.tick - b.tick);
  const tempoByTick = new Map([[0, 500000]]);
  for (const event of events) if (event.status === 0xff) tempoByTick.set(event.tick, event.first);
  let time = 0;
  let previousTick = 0;
  let previousMicros = 500000;
  const tempoMap = Array.from(tempoByTick, ([tick, micros]) => {
    time += (tick - previousTick) * previousMicros / (1000 * division);
    previousTick = tick;
    previousMicros = micros;
    return { tick, time, micros };
  });
  const timeOf = (tick: number) => {
    const mark = latestAt(tempoMap, ({ tick: start }) => start <= tick);
    return mark.time + (tick - mark.tick) * mark.micros / (1000 * division);
  };
  const programs = Array<number>(16).fill(0);
  const active = new Map<number, Note[]>();
  const notes: Note[] = [];
  for (const { tick, status, first, second } of events) {
    const channel = status & 15;
    const type = status & 0xf0;
    if (type === 0xc0) {
      programs[channel] = first;
      continue;
    }
    if (status === 0xff) continue;
    const key = channel * 128 + first;
    if (type === 0x90 && second > 0) {
      const note: Note = { pitch: first, channel, program: programs[channel], velocity: second, start: timeOf(tick), end: timeOf(tick + 1) };
      const queue = active.get(key) ?? [];
      queue.push(note);
      active.set(key, queue);
      notes.push(note);
    } else {
      const queue = active.get(key);
      const note = queue?.shift();
      if (note) note.end = Math.max(note.end, timeOf(tick));
      if (queue?.length === 0) active.delete(key);
    }
  }
  let duration = timeOf(lastTick);
  for (const queue of active.values()) {
    for (const note of queue) note.end = Math.max(note.end, duration);
  }
  for (const note of notes) duration = Math.max(duration, note.end);
  const tempos = tempoMap.map(({ time, micros }) => ({ time, bpm: 60000000 / micros }));
  return { text: '', bpm: tempos[0].bpm, duration, notes, tempos };
}
