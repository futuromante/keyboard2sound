const whites = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"];
const blackAfter = [0, 1, 3, 4, 5];
const offsets = [0, 2, 4, 5, 7, 9, 11];

export const OCTAVES = { first: 0, last: 7, initial: 4 } as const;

export const KEYS = [
  { white: "ZXCVBNM", black: "SDGHJ", drumBank: 1 },
  { white: "QWERTYU", black: "23567", drumBank: 0 },
].flatMap(({ white, black, drumBank }, octave) => Array.from(white).flatMap((label, column) => {
  const left = octave * 7 + column;
  const semitone = offsets[column]!;
  const pitch = (OCTAVES.initial + 1 + octave) * 12 + semitone;
  const drumIndex = drumBank * 12 + semitone;
  const name = whites[column]!;
  const keys = [{ code: "Key" + label, label, pitch, drumIndex, black: false, left, name, octave }];
  const blackIndex = blackAfter.indexOf(column);
  if (blackIndex !== -1) {
    const label = black[blackIndex]!;
    const code = (/\d/.test(label) ? "Digit" : "Key") + label;
    keys.push({ code, label, pitch: pitch + 1, drumIndex: drumIndex + 1, black: true, left: left + 1, name: name + "♯", octave });
  }
  return keys;
})).map((key, index) => ({ ...key, index }));

export function pitchAtOctave(key: (typeof KEYS)[number], firstOctave: number) {
  return key.pitch + (firstOctave - OCTAVES.initial) * 12;
}
