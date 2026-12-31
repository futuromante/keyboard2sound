// Síntesis y patrones originales. Ninguna voz requiere muestras ni archivos externos.

export const INSTRUMENTS = [
  { id: 'piano', name: 'Piano', program: 0, channel: 0 },
  { id: 'organ', name: 'Órgano de jazz', program: 17, channel: 0 },
  { id: 'guitar', name: 'Guitarra acústica', program: 24, channel: 0 },
  { id: 'drums', name: 'Batería', program: 0, channel: 9 },
  { id: 'sax', name: 'Saxo', program: 65, channel: 0 },
  { id: 'trumpet', name: 'Trompeta', program: 56, channel: 0 },
  { id: 'oboe', name: 'Oboe', program: 68, channel: 0 },
  { id: 'trombone', name: 'Trombón', program: 57, channel: 0 },
  { id: 'violin', name: 'Violín', program: 40, channel: 0 },
  { id: 'cello', name: 'Cello', program: 42, channel: 0 },
] as const;

export const DRUMS = [
  { note: 36, name: 'Bombo' },
  { note: 37, name: 'Golpe de aro' },
  { note: 38, name: 'Redoblante' },
  { note: 39, name: 'Palmas' },
  { note: 40, name: 'Redoblante eléctrico' },
  { note: 41, name: 'Tom de piso' },
  { note: 42, name: 'Hi-hat cerrado' },
  { note: 43, name: 'Tom grave' },
  { note: 44, name: 'Hi-hat de pie' },
  { note: 45, name: 'Tom medio grave' },
  { note: 46, name: 'Hi-hat abierto' },
  { note: 47, name: 'Tom medio' },
  { note: 48, name: 'Tom medio agudo' },
  { note: 49, name: 'Crash' },
  { note: 50, name: 'Tom agudo' },
  { note: 51, name: 'Ride' },
  { note: 52, name: 'Plato chino' },
  { note: 53, name: 'Campana de ride' },
  { note: 54, name: 'Pandereta' },
  { note: 55, name: 'Splash' },
  { note: 56, name: 'Cencerro' },
  { note: 57, name: 'Segundo crash' },
  { note: 58, name: 'Vibraslap' },
  { note: 59, name: 'Segundo ride' },
] as const;

export function drumNote(index: number): number {
  return DRUMS[index]?.note ?? 36;
}

export interface Voice {
  release(when?: number): void;
  stop(): void;
}

interface ToneLayer {
  harmonics: number[];
  gain: number;
  attack: number;
  decay: number;
  sustain: number;
  detune?: number;
}

interface InstrumentTone {
  layers: ToneLayer[];
  release: number;
  vibrato?: { rate: number; cents: number };
}

const tones: Readonly<Record<string, InstrumentTone>> = {
  piano: {
    layers: [
      { harmonics: [1, .51, .28, .18, .09, .04], gain: .72, attack: .003, decay: 1.8, sustain: .04 },
      { harmonics: [.25, .7, .46, .32, .21, .13, .10], gain: .3, attack: .002, decay: .18, sustain: .002, detune: 4 },
    ],
    release: .16,
  },
  organ: {
    layers: [
      { harmonics: [1, .58, .23, .37, 0, .19, 0, .10], gain: .76, attack: .009, decay: .14, sustain: .83 },
      { harmonics: [0, 0, 1], gain: .24, attack: .003, decay: .085, sustain: .002, detune: -4 },
    ],
    release: .095,
    vibrato: { rate: 5.7, cents: 6 },
  },
  guitar: {
    layers: [
      { harmonics: [1, .4, .17, .27, .12, .08, .05], gain: .75, attack: .004, decay: .85, sustain: .015 },
      { harmonics: [.1, .3, .6, .3, .26, .17, .09, .09], gain: .34, attack: .002, decay: .075, sustain: .002 },
    ],
    release: .09,
  },
  sax: {
    layers: [
      { harmonics: [1, .55, .63, .23, .27, .13, .16, .06], gain: .83, attack: .046, decay: .18, sustain: .81 },
    ],
    release: .17,
    vibrato: { rate: 5.1, cents: 13 },
  },
  trumpet: {
    layers: [
      { harmonics: [.55, .8, 1, .67, .48, .35, .22, .17, .12], gain: .72, attack: .025, decay: .15, sustain: .85 },
      { harmonics: [0, 0, 0, 1, .9, .64, .48, .24, .11], gain: .18, attack: .013, decay: .18, sustain: .04 },
    ],
    release: .10,
    vibrato: { rate: 5.4, cents: 9 },
  },
  oboe: {
    layers: [
      { harmonics: [.49, .78, .96, .48, .29, .09, .04], gain: .63, attack: .065, decay: .15, sustain: .91 },
    ],
    release: .13,
    vibrato: { rate: 5.8, cents: 11 },
  },
  trombone: {
    layers: [
      { harmonics: [1, .91, .57, .38, .14, .10, .06], gain: .79, attack: .062, decay: .21, sustain: .89 },
      { harmonics: [1], gain: .18, attack: .039, decay: .12, sustain: .83, detune: -3 },
    ],
    release: .14,
    vibrato: { rate: 4.4, cents: 8 },
  },
  violin: {
    layers: [
      { harmonics: [.69, .54, .44, 1, .56, .33, .21, .29, .21, .12], gain: .68, attack: .093, decay: .28, sustain: .91 },
      { harmonics: [1, .4, .14, .6, .2, .16], gain: .20, attack: .070, decay: .3, sustain: .78, detune: 6 },
    ],
    release: .19,
    vibrato: { rate: 5.8, cents: 17 },
  },
  cello: {
    layers: [
      { harmonics: [1, .63, .38, .17, .32, .24, .15, .10, .07], gain: .84, attack: .11, decay: .3, sustain: .90 },
      { harmonics: [1, .3, .15], gain: .16, attack: .085, decay: .23, sustain: .81, detune: -6 },
    ],
    release: .23,
    vibrato: { rate: 4.9, cents: 14 },
  },
};

const programByFamily = [
  'piano', 'piano', 'organ', 'guitar', 'guitar', 'violin', 'cello', 'trumpet',
  'sax', 'oboe', 'organ', 'violin', 'organ', 'guitar', 'piano', 'piano',
] as const;

const programIds = new Map<number, string>(INSTRUMENTS
  .filter(instrument => instrument.channel !== 9)
  .map(instrument => [instrument.program, instrument.id]));

const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const silentVoice: Voice = { release() {}, stop() {} };

interface DrumTone {
  duration: number;
  pitch?: number;
  fall?: number;
  body?: number;
  type?: OscillatorType;
  noise?: number;
  filter?: BiquadFilterType;
  cutoff?: number;
  pulses?: number[];
}

const drumTones: Readonly<Record<number, DrumTone>> = {
  35: { duration: .31, pitch: 133, fall: 38, body: 1, noise: .08, cutoff: 1400 },
  36: { duration: .28, pitch: 150, fall: 43, body: 1, noise: .13, cutoff: 1800 },
  37: { duration: .10, pitch: 1070, fall: 681, body: .36, type: 'triangle', noise: .33, cutoff: 3020 },
  38: { duration: .24, pitch: 214, fall: 118, body: .42, noise: .92, cutoff: 1920 },
  39: { duration: .21, noise: 1, cutoff: 1360, pulses: [0, .012, .027] },
  40: { duration: .30, pitch: 255, fall: 146, body: .35, type: 'triangle', noise: 1, cutoff: 2310 },
  41: { duration: .32, pitch: 118, fall: 70, body: .82, noise: .15, cutoff: 1400 },
  42: { duration: .075, noise: .8, filter: 'highpass', cutoff: 6700 },
  43: { duration: .30, pitch: 142, fall: 85, body: .82, noise: .16, cutoff: 1500 },
  44: { duration: .115, noise: .6, filter: 'highpass', cutoff: 5800 },
  45: { duration: .27, pitch: 171, fall: 105, body: .81, noise: .17, cutoff: 1600 },
  46: { duration: .39, noise: .73, filter: 'highpass', cutoff: 6200 },
  47: { duration: .25, pitch: 197, fall: 125, body: .80, noise: .17, cutoff: 1700 },
  48: { duration: .22, pitch: 223, fall: 145, body: .80, noise: .17, cutoff: 1800 },
  49: { duration: .83, noise: .92, filter: 'highpass', cutoff: 4150 },
  50: { duration: .21, pitch: 266, fall: 171, body: .79, noise: .17, cutoff: 1900 },
  51: { duration: .64, pitch: 865, body: .12, type: 'triangle', noise: .54, filter: 'highpass', cutoff: 7200 },
  52: { duration: .54, noise: 1, filter: 'bandpass', cutoff: 4900 },
  53: { duration: .39, pitch: 1529, body: .30, type: 'triangle', noise: .38, cutoff: 4600 },
  54: { duration: .23, noise: .75, filter: 'highpass', cutoff: 5300, pulses: [0, .018, .039] },
  55: { duration: .32, noise: .79, filter: 'highpass', cutoff: 5100 },
  56: { duration: .195, pitch: 595, fall: 590, body: .47, type: 'square', noise: .15, cutoff: 2730 },
  57: { duration: .91, noise: .83, filter: 'highpass', cutoff: 3500 },
  58: { duration: .26, pitch: 330, body: .13, type: 'triangle', noise: .69, cutoff: 3800, pulses: [0, .025, .052, .078] },
  59: { duration: .73, pitch: 969, body: .16, type: 'triangle', noise: .57, filter: 'highpass', cutoff: 6500 },
  60: { duration: .16, pitch: 487, fall: 367, body: .69, noise: .20, cutoff: 2300 },
  61: { duration: .18, pitch: 350, fall: 260, body: .75, noise: .24, cutoff: 1900 },
  62: { duration: .12, pitch: 392, fall: 300, body: .56, noise: .32, cutoff: 2200 },
  63: { duration: .20, pitch: 325, fall: 215, body: .79, noise: .18, cutoff: 1890 },
  64: { duration: .24, pitch: 244, fall: 158, body: .80, noise: .18, cutoff: 1620 },
  65: { duration: .19, pitch: 546, fall: 403, body: .66, type: 'triangle', noise: .13, cutoff: 2600 },
  66: { duration: .21, pitch: 454, fall: 336, body: .66, type: 'triangle', noise: .13, cutoff: 2300 },
  67: { duration: .14, pitch: 1020, fall: 914, body: .49, type: 'square', noise: .09, cutoff: 3330 },
  68: { duration: .18, pitch: 746, fall: 700, body: .49, type: 'square', noise: .09, cutoff: 3000 },
  69: { duration: .13, noise: .65, filter: 'highpass', cutoff: 4200 },
  70: { duration: .095, noise: .71, filter: 'highpass', cutoff: 3700 },
  75: { duration: .095, pitch: 1991, fall: 1700, body: .53, type: 'triangle', noise: .1, cutoff: 3600 },
  76: { duration: .10, pitch: 1361, fall: 1298, body: .45, type: 'triangle', noise: .15, cutoff: 3600 },
  77: { duration: .12, pitch: 1081, fall: 992, body: .45, type: 'triangle', noise: .15, cutoff: 3200 },
  80: { duration: .12, pitch: 2517, body: .37, type: 'triangle', noise: .04, cutoff: 3900 },
  81: { duration: .50, pitch: 2495, body: .45, type: 'triangle', noise: .10, cutoff: 3900 },
};

export class AudioEngine {
  private context?: AudioContext;
  private master?: DynamicsCompressorNode;
  private noise?: AudioBuffer;
  private waves = new Map<number[], PeriodicWave>();
  private active = new Set<Voice>();

  get state(): AudioContextState | 'inactive' {
    return this.context?.state ?? 'inactive';
  }

  get now(): number {
    return this.context?.currentTime ?? 0;
  }

  async enable(): Promise<void> {
    if (!this.context) {
      const context = new AudioContext({ latencyHint: 'interactive' });
      this.context = context;
      this.master = context.createDynamicsCompressor();
      this.master.threshold.value = -14;
      this.master.knee.value = 19;
      this.master.ratio.value = 5;
      this.master.attack.value = .004;
      this.master.release.value = .18;
      this.master.connect(context.destination);

      const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = noise.getChannelData(0);
      let random = 831729;
      for (let i = 0; i < samples.length; i += 1) {
        random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
        samples[i] = random / 2147483648 - 1;
      }
      this.noise = noise;
    }
    await this.context.resume();
  }

  createBus(): GainNode | undefined {
    if (!this.context || !this.master) return;
    const bus = this.context.createGain();
    bus.connect(this.master);
    return bus;
  }

  start(note: number, program: number, channel: number, velocity = .8, when = this.now, bus?: GainNode): Voice {
    const context = this.context;
    if (!context || !this.master || context.state !== 'running' || velocity <= 0) return silentVoice;

    // Impide que un MIDI con cientos de ataques simultáneos sature el motor.
    if (this.active.size >= 96) {
      const oldest = this.active.values().next().value;
      if (oldest) {
        this.active.delete(oldest);
        oldest.stop();
      }
    }

    const time = Math.max(context.currentTime, when);
    const output = context.createGain();
    output.gain.value = .34 * clamp(velocity, 0, 1);
    output.connect(bus ?? this.master);
    const parts: AudioScheduledSourceNode[] = [];
    let releaseTime = 0;
    let drumEnd: number | undefined;

    if (channel === 9) {
      const drum = drumTones[note] ?? drumTones[54];
      this.playDrum(context, drum, output, parts, time);
      drumEnd = time + drum.duration + .1;
    } else {
      const key = programIds.get(program) ?? programByFamily[Math.floor(clamp(program, 0, 127) / 8)];
      const tone = tones[key];
      this.playTone(context, tone, note, output, parts, time);
      releaseTime = tone.release;
    }

    let endsAt = drumEnd ?? Infinity;
    const finish = (at: number, tail: number) => {
      if (at + tail >= endsAt && at >= time) return;
      endsAt = at + tail;
      if (at < time) {
        output.gain.cancelScheduledValues(at);
        output.gain.setValueAtTime(0, at);
      } else {
        if (typeof output.gain.cancelAndHoldAtTime === 'function') {
          output.gain.cancelAndHoldAtTime(at);
        } else {
          const level = output.gain.value;
          output.gain.cancelScheduledValues(at);
          output.gain.setValueAtTime(level, at);
        }
        output.gain.linearRampToValueAtTime(0, endsAt);
      }
      for (const part of parts) part.stop(endsAt);
    };
    const voice: Voice = {
      release: (at = context.currentTime) => {
        if (drumEnd === undefined) finish(Math.max(context.currentTime, at), releaseTime);
      },
      stop: () => finish(context.currentTime, .014),
    };

    let remaining = parts.length;
    for (const part of parts) {
      part.onended = () => {
        remaining -= 1;
        part.disconnect();
        if (remaining !== 0) return;
        output.disconnect();
        this.active.delete(voice);
      };
    }
    this.active.add(voice);
    return voice;
  }

  private playTone(
    context: AudioContext, tone: InstrumentTone, note: number, output: GainNode,
    parts: AudioScheduledSourceNode[], time: number,
  ): void {
    let vibrato: GainNode | undefined;
    if (tone.vibrato) {
      const lfo = context.createOscillator();
      lfo.frequency.value = tone.vibrato.rate;
      vibrato = context.createGain();
      vibrato.gain.setValueAtTime(0, time);
      vibrato.gain.linearRampToValueAtTime(tone.vibrato.cents, time + .28);
      lfo.connect(vibrato);
      lfo.start(time);
      parts.push(lfo);
    }

    for (const layer of tone.layers) {
      let wave = this.waves.get(layer.harmonics);
      if (!wave) {
        const amplitudes = Float32Array.of(0, ...layer.harmonics);
        wave = context.createPeriodicWave(new Float32Array(amplitudes.length), amplitudes);
        this.waves.set(layer.harmonics, wave);
      }

      const oscillator = context.createOscillator();
      oscillator.setPeriodicWave(wave);
      oscillator.frequency.value = hz(note);
      oscillator.detune.value = layer.detune ?? 0;
      vibrato?.connect(oscillator.detune);
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(.0001, time);
      envelope.gain.exponentialRampToValueAtTime(layer.gain, time + layer.attack);
      envelope.gain.exponentialRampToValueAtTime(layer.gain * layer.sustain, time + layer.attack + layer.decay);
      oscillator.connect(envelope).connect(output);
      oscillator.start(time);
      parts.push(oscillator);
    }
  }

  private playDrum(
    context: AudioContext, drum: DrumTone, output: GainNode,
    parts: AudioScheduledSourceNode[], time: number,
  ): void {
    if (drum.pitch && drum.body) {
      const oscillator = context.createOscillator();
      oscillator.type = drum.type ?? 'sine';
      oscillator.frequency.setValueAtTime(drum.pitch, time);
      oscillator.frequency.exponentialRampToValueAtTime(drum.fall ?? drum.pitch, time + .065);
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(.0001, time);
      envelope.gain.exponentialRampToValueAtTime(drum.body, time + .003);
      envelope.gain.exponentialRampToValueAtTime(.0001, time + drum.duration);
      oscillator.connect(envelope).connect(output);
      oscillator.start(time);
      oscillator.stop(time + drum.duration);
      parts.push(oscillator);
    }

    if (drum.noise) {
      const pulses = drum.pulses ?? [0];
      for (const pulse of pulses) {
        const noise = context.createBufferSource();
        noise.buffer = this.noise!;
        const filter = context.createBiquadFilter();
        filter.type = drum.filter ?? 'bandpass';
        filter.frequency.value = drum.cutoff ?? 2200;
        filter.Q.value = .7;
        const envelope = context.createGain();
        const onset = time + pulse;
        const duration = drum.duration - pulse;
        envelope.gain.setValueAtTime(.0001, onset);
        envelope.gain.exponentialRampToValueAtTime(drum.noise / Math.sqrt(pulses.length), onset + .003);
        envelope.gain.exponentialRampToValueAtTime(.0001, onset + duration);
        noise.connect(filter).connect(envelope).connect(output);
        noise.start(onset, pulse * 3);
        noise.stop(onset + duration);
        parts.push(noise);
      }
    }
  }
}

interface DrumLane {
  note: number;
  gain: number;
  hits: number[];
}

interface Rhythm {
  id: string;
  name: string;
  beats: number;
  swing?: number;
  lanes: DrumLane[];
}

// Cada índice es una semicorchea desde el comienzo del ciclo.
export const RHYTHMS: readonly Rhythm[] = [
  {
    id: 'rock', name: 'Rock', beats: 4,
    lanes: [
      { note: 36, gain: .94, hits: [0, 6, 8, 14] },
      { note: 38, gain: .80, hits: [4, 12] },
      { note: 42, gain: .46, hits: [0, 2, 4, 6, 8, 10, 12] },
      { note: 46, gain: .56, hits: [14] },
    ],
  },
  {
    id: 'pop', name: 'Pop de 8 tiempos', beats: 8,
    lanes: [
      { note: 36, gain: .83, hits: [0, 7, 8, 16, 22, 24, 26] },
      { note: 39, gain: .82, hits: [4, 12, 20, 28] },
      { note: 42, gain: .40, hits: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 29, 30, 31] },
      { note: 54, gain: .45, hits: [6, 14, 22, 30] },
      { note: 47, gain: .62, hits: [30, 31] },
    ],
  },
  {
    id: 'swing', name: 'Swing', beats: 4, swing: 2 / 3,
    lanes: [
      { note: 35, gain: .48, hits: [0, 4, 8, 12] },
      { note: 51, gain: .69, hits: [0, 4, 6, 8, 12, 14] },
      { note: 44, gain: .55, hits: [4, 12] },
      { note: 38, gain: .36, hits: [6, 10, 15] },
    ],
  },
  {
    id: 'bossa', name: 'Bossa nova', beats: 8,
    lanes: [
      { note: 35, gain: .68, hits: [0, 6, 8, 14, 16, 22, 24, 30] },
      { note: 37, gain: .59, hits: [0, 6, 12, 18, 24, 29] },
      { note: 42, gain: .37, hits: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30] },
      { note: 63, gain: .41, hits: [7, 15, 21, 31] },
    ],
  },
  {
    id: 'samba', name: 'Samba', beats: 4,
    lanes: [
      { note: 41, gain: .82, hits: [4, 12] },
      { note: 36, gain: .58, hits: [0, 8] },
      { note: 38, gain: .44, hits: [1, 3, 4, 6, 9, 11, 12, 15] },
      { note: 70, gain: .61, hits: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
      { note: 67, gain: .42, hits: [2, 7, 10, 13] },
    ],
  },
  {
    id: 'chacha', name: 'Cha-cha-chá', beats: 4,
    lanes: [
      { note: 56, gain: .66, hits: [0, 4, 8, 12, 14] },
      { note: 62, gain: .69, hits: [4, 10] },
      { note: 64, gain: .76, hits: [12, 14] },
      { note: 70, gain: .48, hits: [0, 2, 4, 6, 8, 10, 12, 14] },
      { note: 35, gain: .53, hits: [0, 8] },
    ],
  },
  {
    id: 'rumba', name: 'Rumba', beats: 8,
    lanes: [
      { note: 75, gain: .66, hits: [0, 6, 14, 20, 24] },
      { note: 64, gain: .67, hits: [0, 3, 10, 16, 25, 30] },
      { note: 62, gain: .62, hits: [5, 12, 18, 23, 27] },
      { note: 63, gain: .57, hits: [7, 15, 21, 31] },
      { note: 70, gain: .42, hits: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30] },
    ],
  },
  {
    id: 'tango', name: 'Tango', beats: 4,
    lanes: [
      { note: 36, gain: .88, hits: [0, 6, 12] },
      { note: 37, gain: .72, hits: [0, 6, 10, 12] },
      { note: 44, gain: .43, hits: [4, 8, 14] },
      { note: 45, gain: .56, hits: [11, 15] },
    ],
  },
  {
    id: 'waltz', name: 'Vals', beats: 3,
    lanes: [
      { note: 35, gain: .81, hits: [0] },
      { note: 44, gain: .54, hits: [4, 8] },
      { note: 37, gain: .44, hits: [4, 8] },
      { note: 51, gain: .42, hits: [0, 10] },
    ],
  },
  {
    id: 'march', name: 'Marcha', beats: 4,
    lanes: [
      { note: 36, gain: .91, hits: [0, 8] },
      { note: 38, gain: .76, hits: [0, 4, 6, 8, 11, 12, 14, 15] },
      { note: 49, gain: .57, hits: [0] },
      { note: 44, gain: .48, hits: [4, 12] },
    ],
  },
];

export class Accompaniment {
  private bus?: GainNode;
  private clock?: number;
  private scheduled: { voice: Voice; expires: number }[] = [];
  private bpm = 100;
  private volume = .55;
  private muted = false;

  constructor(private readonly engine: AudioEngine) {}

  get playing(): boolean {
    return this.clock !== undefined;
  }

  start(id: string, bpm: number): void {
    this.stop();
    const rhythm = RHYTHMS.find(candidate => candidate.id === id);
    if (!rhythm || this.engine.state !== 'running') return;
    this.bus ??= this.engine.createBus();
    const bus = this.bus;
    if (!bus) return;
    this.setTempo(bpm);
    this.updateGain();

    let step = 0;
    let next = this.engine.now + .03;
    const schedule = () => {
      if (this.engine.state !== 'running') return;
      const now = this.engine.now;
      this.scheduled = this.scheduled.filter(hit => hit.expires > now);
      if (next < now - .12) next = now + .02;

      // El reloj de Web Audio alinea ataques incluso con fluctuaciones del temporizador.
      while (next < now + .10) {
        for (const lane of rhythm.lanes) {
          if (!lane.hits.includes(step)) continue;
          const accent = step % 4 === 0 ? 1 : .85;
          const voice = this.engine.start(lane.note, 0, 9, lane.gain * accent, next, bus);
          this.scheduled.push({ voice, expires: next + 1.1 });
        }

        const swing = rhythm.swing ?? .5;
        const fraction = step % 4 < 2 ? swing / 2 : (1 - swing) / 2;
        next += 60 / this.bpm * fraction;
        step = (step + 1) % (4 * rhythm.beats);
      }
    };
    this.clock = window.setInterval(schedule, 25);
    schedule();
  }

  stop(): void {
    window.clearInterval(this.clock);
    this.clock = undefined;
    for (const hit of this.scheduled) hit.voice.stop();
    this.scheduled = [];
  }

  setTempo(bpm: number): void {
    if (Number.isFinite(bpm) && bpm > 0) this.bpm = clamp(bpm, 20, 360);
  }

  setVolume(volume: number): void {
    this.volume = clamp(volume, 0, 1);
    this.updateGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.updateGain();
  }

  private updateGain(): void {
    this.bus?.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.engine.now, .008);
  }
}
