const whites = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"];
const blackAfter = [0, 1, 3, 4, 5];
const offsets = [0, 2, 4, 5, 7, 9, 11];

export const OCTAVES = { first: 0, last: 7, initial: 4 } as const;

export const KEYS = [
  { white: "QWERTYU", black: "23567" },
  { white: "ZXCVBNM", black: "SDGHJ" },
].flatMap(({ white, black }, octave) => Array.from(white).flatMap((label, column) => {
  const left = octave * 7 + column;
  const pitch = (OCTAVES.initial + 1) * 12 + octave * 12 + offsets[column]!;
  const name = whites[column]!;
  const keys = [{ code: "Key" + label, label, pitch, black: false, left, name, octave }];
  const blackIndex = blackAfter.indexOf(column);
  if (blackIndex !== -1) {
    const label = black[blackIndex]!;
    const code = (/\d/.test(label) ? "Digit" : "Key") + label;
    keys.push({ code, label, pitch: pitch + 1, black: true, left: left + 1, name: name + "♯", octave });
  }
  return keys;
})).map((key, index) => ({ ...key, index }));
