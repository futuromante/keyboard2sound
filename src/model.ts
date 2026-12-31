export interface Note {
  pitch: number;
  start: number;
  end: number;
  velocity: number;
  program: number;
  channel: number;
}

export interface Take {
  text: string;
  bpm: number;
  duration: number;
  notes: Note[];
  tempos?: { time: number; bpm: number }[];
}
