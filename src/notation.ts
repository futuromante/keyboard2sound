import type { Note, Take } from "./model.js";

const BAR = 16; // Four quarter notes, expressed in sixteenth notes.
const MAX_BARS = 192;
const DURATIONS = [16, 8, 4, 2, 1] as const;
type Length = typeof DURATIONS[number];
type Subdivision = 2 | 4;

interface QuantizedNote {
  pitch: number;
  percussion: boolean;
  start: number;
  end: number;
}

interface Head {
  pitch: number;
  percussion: boolean;
  tiedFrom: boolean;
  tiedTo: boolean;
}

export interface ScoreCell {
  start: number;
  length: Length;
  heads: Head[];
}

export interface QuantizedScore {
  bars: ScoreCell[][];
  truncated: boolean;
}

function beatClock(take: Take) {
  const changes = [{ time: 0, bpm: take.bpm }, ...(take.tempos ?? [])]
    .sort((a, b) => a.time - b.time);
  const markers = changes.map((change, index) => ({ ...change, beats: 0, index }));
  for (const marker of markers.slice(1)) {
    const previous = markers[marker.index - 1];
    marker.beats = previous.beats + (marker.time - previous.time) * previous.bpm / 60000;
  }

  return (ms: number) => {
    let low = 0;
    let high = markers.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (markers[mid].time <= ms) low = mid;
      else high = mid - 1;
    }
    const marker = markers[low];
    return marker.beats + (ms - marker.time) * marker.bpm / 60000;
  };
}

function pitchKey(note: Pick<QuantizedNote, "pitch" | "percussion">) {
  return note.pitch + (note.percussion ? 128 : 0);
}

function quantizedNotes(notes: Note[], snap: (ms: number) => number, minimum: number) {
  const merged: QuantizedNote[] = [];
  const latest = new Map<number, QuantizedNote>();
  for (const note of [...notes].sort((a, b) => a.start - b.start)) {
    const start = snap(note.start);
    const end = Math.max(start + minimum, snap(note.end));
    const entry = { pitch: note.pitch, percussion: note.channel === 9, start, end };
    const key = pitchKey(entry);
    const previous = latest.get(key);
    // A unison from two channels can share a head. At a separate attack it
    // gets a new head, even if the preceding note ends right on that attack.
    if (previous && start < previous.end) {
      previous.end = Math.max(previous.end, end);
    } else {
      merged.push(entry);
      latest.set(key, entry);
    }
  }
  return merged;
}

/** Quantize a view of the performance. Take timings are never mutated. */
export function quantizeScore(take: Take, subdivision: Subdivision): QuantizedScore {
  const beats = beatClock(take);
  const minimum = 4 / subdivision;
  const snap = (ms: number) => Math.max(0, Math.round(beats(ms) * subdivision) * minimum);
  const notes = quantizedNotes(take.notes, snap, minimum);
  const duration = notes.reduce((end, note) => Math.max(end, note.end), snap(take.duration));
  const limit = Math.min(duration, MAX_BARS * BAR);
  const bars: ScoreCell[][] = Array.from({ length: Math.max(1, Math.ceil(limit / BAR)) }, () => []);
  const starts = new Map<number, QuantizedNote[]>();
  const ends = new Map<number, QuantizedNote[]>();

  for (const note of notes) {
    if (note.start >= limit) continue;
    const attack = starts.get(note.start) ?? [];
    attack.push(note);
    starts.set(note.start, attack);
    const release = ends.get(note.end) ?? [];
    release.push(note);
    ends.set(note.end, release);
  }

  const boundaries = new Set([0, limit, ...starts.keys()]);
  for (const end of ends.keys()) {
    if (end <= limit) boundaries.add(end);
  }
  for (let bar = BAR; bar < limit; bar += BAR) boundaries.add(bar);
  const points = [...boundaries].sort((a, b) => a - b);
  const sounding = new Map<number, QuantizedNote>();

  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    for (const note of ends.get(start) ?? []) sounding.delete(pitchKey(note));
    for (const note of starts.get(start) ?? []) sounding.set(pitchKey(note), note);

    let position = start;
    while (position < end) {
      const length = DURATIONS.find(value => position % value === 0 && position + value <= end) ?? 1;
      const heads = [...sounding.values()].map(note => ({
        pitch: note.pitch,
        percussion: note.percussion,
        tiedFrom: note.start < position,
        tiedTo: note.end > position + length,
      }));
      bars[Math.floor(position / BAR)].push({ start: position, length, heads });
      position += length;
    }
  }
  return { bars, truncated: duration > limit };
}

const SVG_NS = "http://www.w3.org/2000/svg";
const PAPER = "var(--score-paper, white)";
const DEGREES = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const SHARPS = new Set([1, 3, 6, 8, 10]);
const PITCH_NAMES = ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];
const STAFF_HEIGHT = 32;
const STEP_HEIGHT = 4;
const CLEF_WIDTH = 43;
const BAR_END = 14;

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number> = {},
  text?: string,
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  if (text !== undefined) element.textContent = text;
  return element;
}

function line(x1: number, y1: number, x2: number, y2: number, width = 1) {
  return svg("line", { x1, y1, x2, y2, "stroke-width": width });
}

function label(x: number, y: number, value: string, size = 10) {
  return svg("text", { x, y, "font-size": size, "stroke": "none" }, value);
}

function diatonicStep(pitch: number) {
  return Math.floor(pitch / 12) * 7 + DEGREES[pitch % 12] - 37; // E4 is the bottom line.
}

function drumStep(pitch: number) {
  if (pitch <= 36) return 0; // Bombo
  if (pitch <= 40) return 4; // Caja y palmas
  if ([42, 44, 46, 49, 51, 52, 53, 55, 57, 59].includes(pitch)) return 8; // Platos y hi-hat
  if (pitch <= 50) return 2; // Toms
  return 6; // Percusión auxiliar
}

function headY(head: Head, top: number) {
  const steps = head.percussion ? drumStep(head.pitch) : diatonicStep(head.pitch);
  return top + STAFF_HEIGHT - steps * STEP_HEIGHT;
}

interface BarLayout {
  melody: ScoreCell[];
  drums: ScoreCell[];
  starts: number[];
  hasNotes: boolean;
  width: number;
}

interface SystemLayout {
  measures: BarLayout[];
  minY: number;
  maxY: number;
}

function planSystems(melodyBars: ScoreCell[][], drumBars: ScoreCell[][], width: number) {
  const systems: SystemLayout[] = [];
  let remaining = 0;
  let current: SystemLayout = { measures: [], minY: 0, maxY: STAFF_HEIGHT };
  const barCount = Math.max(melodyBars.length, drumBars.length);
  for (let bar = 0; bar < barCount; bar++) {
    const melody = melodyBars[bar] ?? [];
    const drums = drumBars[bar] ?? [];
    const cells = [...melody, ...drums];
    const starts = [...new Set(cells.map(cell => cell.start))].sort((a, b) => a - b);
    const hasNotes = cells.some(cell => cell.heads.length > 0);
    const complex = melody.some(cell => cell.heads.filter(head => SHARPS.has(head.pitch % 12)).length > 1);
    const desired = Math.max(106, starts.length * (complex ? 34 : 20) + BAR_END);
    const barWidth = Math.min(width - CLEF_WIDTH - BAR_END, desired);
    if (remaining < barWidth) {
      current = { measures: [], minY: 0, maxY: STAFF_HEIGHT };
      systems.push(current);
      remaining = width - CLEF_WIDTH - BAR_END;
    }
    current.measures.push({ melody, drums, starts, hasNotes, width: barWidth });
    remaining -= barWidth;
    for (const cell of melody) {
      for (const head of cell.heads) {
        const y = headY(head, 0);
        current.minY = Math.min(current.minY, y);
        current.maxY = Math.max(current.maxY, y);
      }
    }
  }
  return systems;
}

function drawStaff(group: SVGGElement, right: number, top: number, percussion: boolean) {
  const rules = svg("g", { opacity: 0.47 });
  for (let i = 0; i < 5; i++) {
    const y = top + i * 8;
    rules.append(line(5, y, right, y));
  }
  group.append(rules);
  const clef = svg("g", { transform: `translate(5 ${top})` });
  if (percussion) {
    clef.append(line(9, 8, 9, 24, 2.5), line(14, 8, 14, 24, 2.5));
  } else {
    clef.append(svg("path", {
      d: "M12 32 C7 31 8 23 14 22 C24 20 26 34 16 36 C2 39 -2 25 6 16 C12 9 21 5 20 -5 C20 -12 16 -9 14 -3 C9 9 14 25 16 39 C19 52 10 52 7 46",
      fill: "none", "stroke-width": 2, "stroke-linecap": "round",
    }), svg("circle", { cx: 7.5, cy: 45, r: 2.8, stroke: "none" }));
  }
  clef.append(label(23, 14, "4", 13), label(23, 30, "4", 13));
  group.append(clef);
}

function drawRest(group: SVGGElement, x: number, top: number, length: Length) {
  const rest = svg("g", { class: "score-rest", "data-length": length });
  if (length >= 8) {
    rest.append(svg("rect", { x: x - 5, y: top + (length === 16 ? 8 : 12), width: 10, height: 4, stroke: "none" }));
  } else if (length === 4) {
    rest.append(svg("path", {
      d: `M${x - 3} ${top + 6} l7 7 -5 6 4 5 c-6 -4 -9 3 -4 6`,
      fill: "none", "stroke-width": 1.8, "stroke-linejoin": "round",
    }));
  } else {
    const branches = length === 1 ? 2 : 1;
    rest.append(line(x + 3, top + 10, x - 1.5, top + (branches === 2 ? 27 : 23), 1.4));
    for (let i = 0; i < branches; i++) {
      const y = top + 11 + i * 7;
      rest.append(svg("circle", { cx: x - 3, cy: y - 1, r: 2, stroke: "none" }));
      rest.append(svg("path", { d: `M${x - 3} ${y + 1} q3 2 6 -3`, fill: "none" }));
    }
  }
  group.append(rest);
}

function ledgerLines(group: SVGGElement, x: number, y: number, top: number) {
  for (let ledger = top - 8; ledger >= y; ledger -= 8) {
    group.append(line(x - 7, ledger, x + 7, ledger));
  }
  for (let ledger = top + STAFF_HEIGHT + 8; ledger <= y; ledger += 8) {
    group.append(line(x - 7, ledger, x + 7, ledger));
  }
}

function drawAccidental(group: SVGGElement, x: number, y: number, sharp: boolean) {
  const shape = sharp
    ? "M4 -8 v14 M8 -9 v14 M1 -3 l10 -2 M1 2 l10 -2"
    : "M3 -9 v15 l5 -2 v-11 M3 1 l5 -2";
  group.append(svg("path", {
    class: "score-accidental", d: shape, fill: "none",
    "stroke-width": 1.25, transform: `translate(${x} ${y})`,
    "data-accidental": sharp ? "sharp" : "natural",
  }));
}

interface Anchor {
  x: number;
  y: number;
  down: boolean;
  group: SVGGElement;
  system: number;
  right: number;
}

interface PositionedHead {
  head: Head;
  x: number;
  y: number;
}

function drawChord(
  group: SVGGElement,
  heads: Head[],
  x: number,
  top: number,
  length: Length,
  accidentals: Map<number, boolean>,
  repeat: (head: Head, x: number, y: number, down: boolean) => void,
) {
  const positioned: PositionedHead[] = heads
    .map(head => ({ head, x, y: headY(head, top) }))
    .sort((a, b) => a.y - b.y || a.head.pitch - b.head.pitch);
  const stemDown = (positioned[0].y + positioned[positioned.length - 1].y) / 2 < top + 16;
  for (let i = 1; i < positioned.length; i++) {
    const current = positioned[i];
    const previous = positioned[i - 1];
    if (current.y - previous.y <= STEP_HEIGHT && previous.x === x) {
      current.x += stemDown ? -8 : 8;
    }
  }

  const alteredAt = new Map<number, boolean>();
  const occupiedColumns: number[] = [];
  for (const item of positioned) {
    const { head, y } = item;
    if (head.percussion || head.tiedFrom) continue;
    const step = diatonicStep(head.pitch);
    const sharp = SHARPS.has(head.pitch % 12);
    const forceNatural = !sharp && heads.some(other => diatonicStep(other.pitch) === step && other.pitch !== head.pitch);
    if (sharp !== (accidentals.get(step) ?? false) || forceNatural) {
      let column = occupiedColumns.findIndex(previous => y - previous >= 17);
      if (column === -1) column = occupiedColumns.length;
      occupiedColumns[column] = y;
      const left = Math.min(...positioned.map(note => note.x));
      drawAccidental(group, left - 16 - column * 11, y, sharp);
    }
    alteredAt.set(step, sharp || (alteredAt.get(step) ?? false));
  }
  for (const [step, sharp] of alteredAt) accidentals.set(step, sharp);

  for (const item of positioned) {
    const { head, x: noteX, y } = item;
    const note = svg("g", { class: "score-note", "data-midi": head.pitch, "data-length": length });
    const pitch = head.percussion
      ? `Percusión GM ${head.pitch}`
      : `${PITCH_NAMES[head.pitch % 12]}${Math.floor(head.pitch / 12) - 1}`;
    note.append(svg("title", {}, pitch));
    if (head.percussion) {
      note.append(line(noteX - 3.7, y - 3.7, noteX + 3.7, y + 3.7, 1.65),
        line(noteX - 3.7, y + 3.7, noteX + 3.7, y - 3.7, 1.65));
    } else {
      ledgerLines(note, noteX, y, top);
      note.append(svg("ellipse", {
        cx: noteX, cy: y, rx: length === 16 ? 5.5 : 4.8,
        ry: 3.3, transform: `rotate(-19 ${noteX} ${y})`,
        fill: length >= 8 ? PAPER : "currentColor", "stroke-width": 1.45,
      }));
    }
    group.append(note);
    repeat(head, noteX, y, stemDown);
  }

  if (length >= 16) return;
  const topNote = positioned[0];
  const bottomNote = positioned[positioned.length - 1];
  const stemX = x + (stemDown ? -4 : 4);
  const stemEnd = stemDown ? bottomNote.y + 24 : topNote.y - 24;
  group.append(line(stemX, stemDown ? topNote.y : bottomNote.y, stemX, stemEnd, 1.3));
  if (length > 2) return;
  const direction = stemDown ? -1 : 1;
  const flags = length === 1 ? 2 : 1;
  for (let i = 0; i < flags; i++) {
    const flagY = stemEnd + i * direction * 6;
    group.append(svg("path", {
      d: `M${stemX} ${flagY} q2 ${direction * 4} 6 ${direction * 6} q5 ${direction * 4} 2 ${direction * 10}`,
      fill: "none", "stroke-width": 1.4,
    }));
  }
}

function drawTie(group: SVGGElement, from: number, to: number, y: number, stemDown: boolean) {
  if (to <= from) return;
  const curve = stemDown ? -9 : 9;
  const mid = (from + to) / 2;
  group.append(svg("path", {
    class: "score-tie", d: `M${from} ${y} Q${mid} ${y + curve} ${to} ${y}`,
    fill: "none", "stroke-width": 1.15,
  }));
}

function staffLayers(take: Take) {
  const drums = take.notes.some(note => note.channel === 9);
  const melody = !drums || take.notes.some(note => note.channel !== 9);
  return { drums, melody };
}

/** Render a responsive 4/4 view. Re-render with the measured mount width on resize. */
export function renderScore(take: Take, subdivision: Subdivision, width: number): SVGSVGElement {
  const layoutWidth = Math.max(270, Math.floor(width || 720));
  const staff = staffLayers(take);
  const lane = (percussion: boolean) => {
    if (staff.melody && staff.drums) {
      return { ...take, notes: take.notes.filter(note => (note.channel === 9) === percussion) };
    }
    return take;
  };
  const melody = staff.melody ? quantizeScore(lane(false), subdivision) : undefined;
  const drums = staff.drums ? quantizeScore(lane(true), subdivision) : undefined;
  const systems = planSystems(melody?.bars ?? [], drums?.bars ?? [], layoutWidth);
  const barCount = Math.max(melody?.bars.length ?? 0, drums?.bars.length ?? 0);
  const score = svg("svg", {
    class: "score-notation", width: "100%", role: "img",
    "aria-label": `Partitura en 4/4, ${take.bpm} pulsos por minuto, ${barCount} compases`,
    fill: "currentColor", stroke: "currentColor", "font-family": "system-ui, sans-serif",
  });
  const tempoLabel = svg("g", { class: "score-tempo" });
  tempoLabel.append(
    svg("ellipse", { cx: 9, cy: 14, rx: 3.25, ry: 2.25, transform: "rotate(-19 9 14)" }),
    line(11.5, 13, 11.5, 4, 1.2),
    label(17, 16, "= " + Number(take.bpm.toFixed(2)).toLocaleString("es-AR"), 10),
  );
  score.append(tempoLabel);
  const anchors = new Map<number, Anchor>();
  let y = 23;
  let barNumber = 1;

  systems.forEach((system, index) => {
    const lowerEdge = staff.melody ? system.maxY : STAFF_HEIGHT;
    const staffTop = y + 11 - (staff.melody ? system.minY : 0);
    const drumTop = staff.melody ? staffTop + lowerEdge + 49 : staffTop;
    const systemGroup = svg("g", { class: "score-system", "data-system": index + 1 });
    const measureWidths = system.measures.reduce((sum, bar) => sum + bar.width, 0);
    const used = CLEF_WIDTH + measureWidths;
    const empty = take.duration === 0 && take.notes.length === 0;
    const stretch = index < systems.length - 1 || empty;
    const right = stretch ? layoutWidth - BAR_END : used;
    const expansion = (right - used) / system.measures.length;
    if (staff.melody) drawStaff(systemGroup, right, staffTop, false);
    if (staff.drums) drawStaff(systemGroup, right, drumTop, true);
    score.append(systemGroup);
    let startX = CLEF_WIDTH;

    for (const measure of system.measures) {
      const barGroup = svg("g", { class: "score-bar", "data-bar": barNumber });
      const barWidth = measure.width + expansion;
      const stop = startX + barWidth;
      const start = startX + (measure.hasNotes ? 11 : 5);
      const positions = new Map<number, number>();
      const space = barWidth - (start - startX) - BAR_END;
      const spacing = Math.min(24, space / Math.max(1, measure.starts.length - 1));
      let previousX = start - spacing;
      measure.starts.forEach((step, index) => {
        const natural = start + (step % BAR) / BAR * space;
        const latest = start + space - (measure.starts.length - index - 1) * spacing;
        const position = Math.max(previousX + spacing, Math.min(natural, latest));
        positions.set(step, position);
        previousX = position;
      });

      if (index || barNumber > 1) barGroup.append(label(startX, staffTop + system.minY - 10, String(barNumber), 9));
      if (staff.melody) barGroup.append(line(stop, staffTop, stop, staffTop + STAFF_HEIGHT));
      if (staff.drums) barGroup.append(line(stop, drumTop, stop, drumTop + STAFF_HEIGHT));
      for (const percussion of [false, true]) {
        if (!(percussion ? staff.drums : staff.melody)) continue;
        const top = percussion ? drumTop : staffTop;
        const accidentals = new Map<number, boolean>();
        for (const cell of percussion ? measure.drums : measure.melody) {
          const { heads } = cell;
          const x = positions.get(cell.start) ?? start;
          if (!heads.length) {
            drawRest(barGroup, cell.length === 16 ? startX + barWidth / 2 : x, top, cell.length);
            continue;
          }
          drawChord(barGroup, heads, x, top, cell.length, accidentals, (head, headX, headY, down) => {
            const key = pitchKey(head);
            const anchor = anchors.get(key);
            if (head.tiedFrom && anchor) {
              if (anchor.system === index) {
                drawTie(barGroup, anchor.x + 4, headX - 4, headY, anchor.down);
              } else {
                drawTie(anchor.group, anchor.x + 4, anchor.right, anchor.y, anchor.down);
                drawTie(barGroup, CLEF_WIDTH - 1, headX - 4, headY, down);
              }
            }
            if (head.tiedTo) anchors.set(key, { x: headX, y: headY, down, group: barGroup, system: index, right });
            else anchors.delete(key);
          });
        }
      }
      systemGroup.append(barGroup);
      startX = stop;
      barNumber++;
    }
    y = (staff.drums ? drumTop + STAFF_HEIGHT : staffTop + lowerEdge) + 42;
  });

  if (staff.drums) {
    score.append(label(6, y - 12, "Desde abajo: bombo, toms, caja/palmas, auxiliar, platos.", 9));
    y += 4;
  }
  if (melody?.truncated || drums?.truncated) {
    score.append(label(6, y - 9, `Vista limitada a ${MAX_BARS} compases`, 10));
    y += 6;
  }
  score.setAttribute("viewBox", `0 0 ${layoutWidth} ${y}`);
  score.setAttribute("height", String(y));
  return score;
}
