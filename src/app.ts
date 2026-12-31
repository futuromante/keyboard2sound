import { Accompaniment, AudioEngine, DRUMS, INSTRUMENTS, RHYTHMS, drumNote } from "./audio.js";
import { decodeMidi, decodeScore, encodeMidi, encodeScore, exportText, importText } from "./formats.js";
import { KEYS } from "./keyboard.js";
import type { Note, Take } from "./model.js";
import { renderScore } from "./notation.js";

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const line = byId<HTMLInputElement>("line");
const piano = byId("piano");
const score = byId("score");
const instrument = byId<HTMLSelectElement>("instrument");
const rhythm = byId<HTMLSelectElement>("rhythm");
const tempo = byId<HTMLInputElement>("tempo");
const grid = byId<HTMLSelectElement>("subdivision");
const volume = byId<HTMLInputElement>("volume");
const audio = byId<HTMLButtonElement>("audio");
const rhythmPlay = byId<HTMLButtonElement>("rhythm-play");
const mute = byId<HTMLButtonElement>("mute");
const takesList = byId<HTMLOListElement>("takes");
const format = byId<HTMLSelectElement>("format");
const file = byId<HTMLInputElement>("file");
const status = byId("status");

const engine = new AudioEngine();
const accompaniment = new Accompaniment(engine);
const keysByCode = new Map(KEYS.map(key => [key.code, key]));
const keyButtons = new Map<number, HTMLButtonElement>();
const takes: Take[] = [];
const takeGrids = new WeakMap<Take, 2 | 4>();
let selected: Take | undefined;
let showingLive = true;
let captureStart: number | undefined;
let captured: Note[] = [];
let playingRhythm = false;
let rhythmRequest = 0;
let muted = false;
let scoreWidth = -1;
let lastFrame = 0;
let notationPending = true;

type Voice = ReturnType<AudioEngine["start"]>;
type PlayingKey = { index: number; note: Note; voice?: Voice };
type Replay = {
  take: Take;
  origin: number;
  next: number;
  scheduled: { note: Note; voice: Voice }[];
  notes: Note[];
};
const active = new Map<string, PlayingKey>();
let replay: Replay | undefined;
let playbackRequest = 0;
let pendingTake: Take | undefined;
let replayKeys = new Set<number>();

const currentInstrument = () => INSTRUMENTS.find(item => item.id === instrument.value) ?? INSTRUMENTS[0];
const bpm = () => Math.min(240, Math.max(40, Number(tempo.value) || 108));
const subdivision = (): 2 | 4 => grid.value === "2" ? 2 : 4;

function announce(message: string, error = false) {
  status.textContent = message;
  status.dataset.error = String(error);
}

function addOptions(select: HTMLSelectElement, options: readonly { id: string; name: string }[]) {
  for (const item of options) select.add(new Option(item.name, item.id));
}
addOptions(instrument, INSTRUMENTS);
addOptions(rhythm, RHYTHMS);

function updateKeys() {
  const percussion = currentInstrument().channel === 9;
  const activeIndexes = new Set(Array.from(active.values(), item => item.index));
  for (const key of KEYS) {
    const button = keyButtons.get(key.index)!;
    const label = button.querySelector(".key-label")?.textContent;
    const note = percussion ? DRUMS[key.index].name : key.name;
    button.dataset.active = String(activeIndexes.has(key.index));
    button.dataset.replay = String(replayKeys.has(key.index));
    button.querySelector(".note-label")!.textContent = percussion ? String(drumNote(key.index)) : note;
    button.setAttribute("aria-label", note + " · " + label);
    button.title = note + " · " + label;
  }
}

async function enableAudio() {
  try {
    await engine.enable();
    const running = engine.state === "running";
    audio.dataset.running = String(running);
    byId("audio-label").textContent = running ? "Audio activo" : "Activar audio";
    if (!running) announce("Tocá Activar audio para habilitar el sonido.");
    return running;
  } catch {
    announce("El navegador no pudo activar el audio.", true);
    return false;
  }
}

function fromStart(time: number) {
  captureStart ??= time;
  return Math.max(0, time - captureStart);
}

function requestScore() {
  notationPending = true;
}

function playKey(id: string, index: number, time: number) {
  if (active.has(id)) return;
  const key = KEYS[index];
  const { program, channel } = currentInstrument();
  const start = fromStart(time);
  const note: Note = { pitch: channel === 9 ? drumNote(index) : key.pitch, start, end: start + 1, velocity: 97, program, channel };
  const playing: PlayingKey = { index, note };
  active.set(id, playing);
  captured.push(note);
  if (engine.state === "running") {
    playing.voice = engine.start(note.pitch, program, channel, note.velocity / 127);
  } else {
    void enableAudio().then(running => {
      if (running && active.get(id) === playing) {
        playing.voice = engine.start(note.pitch, program, channel, note.velocity / 127);
      }
    });
  }
  showingLive = true;
  updateKeys();
  requestScore();
}

function releaseKey(id: string, time: number) {
  const playing = active.get(id);
  if (!playing) return;
  playing.note.end = Math.max(playing.note.start + 1, fromStart(time));
  playing.voice?.release();
  active.delete(id);
  updateKeys();
  requestScore();
}

function releaseAll(time = performance.now()) {
  for (const id of active.keys()) releaseKey(id, time);
}

function eventTime(event: Event) {
  const time = event.timeStamp;
  return time > 0 && time <= performance.now() ? time : performance.now();
}

for (const key of KEYS) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "piano-key " + (key.black ? "black" : "white");
  button.dataset.code = key.code;
  button.style.setProperty("--left", String(key.left));
  const keyboardLabel = document.createElement("span");
  keyboardLabel.className = "key-label";
  keyboardLabel.textContent = key.label;
  const noteLabel = document.createElement("span");
  noteLabel.className = "note-label";
  button.append(keyboardLabel, noteLabel);
  keyButtons.set(key.index, button);
  piano.append(button);

  button.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    playKey("pointer:" + event.pointerId, key.index, eventTime(event));
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    button.addEventListener(type, event => releaseKey("pointer:" + event.pointerId, eventTime(event)));
  }
  button.addEventListener("click", event => {
    if (event.detail !== 0) return;
    const id = "button:" + key.code;
    playKey(id, key.index, eventTime(event));
    window.setTimeout(() => releaseKey(id, performance.now()), 150);
  });
}

function setLabel(index: number, label: string) {
  keyButtons.get(index)!.querySelector(".key-label")!.textContent = label.length === 1 ? label.toLocaleUpperCase() : label;
}

type LayoutKeyboard = {
  getLayoutMap?: () => Promise<ReadonlyMap<string, string>>;
  addEventListener?: EventTarget["addEventListener"];
};
const layoutKeyboard = (navigator as Navigator & { keyboard?: LayoutKeyboard }).keyboard;
let layoutRevision = 0;
let hasLayoutMap = false;
const observations = new Map<number, string>();
async function refreshLayout() {
  const revision = ++layoutRevision;
  try {
    const labels = await layoutKeyboard?.getLayoutMap?.();
    if (!labels || revision !== layoutRevision) return;
    hasLayoutMap = true;
    for (const key of KEYS) setLabel(key.index, labels.get(key.code) || observations.get(key.index) || key.label);
    updateKeys();
  } catch {
    if (revision === layoutRevision) hasLayoutMap = false;
  }
}
layoutKeyboard?.addEventListener?.("layoutchange", () => void refreshLayout());
void refreshLayout();

line.addEventListener("keydown", event => {
  if (event.isComposing) return;
  if (event.key === "Escape" && (replay || pendingTake)) {
    stopReplay();
    return;
  }
  if (event.key === "Enter" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    if (!event.repeat) finishTake(eventTime(event));
    return;
  }
  const altGraph = event.getModifierState("AltGraph");
  if (!altGraph && (event.ctrlKey || event.metaKey || event.altKey)) return;
  const printable = Array.from(event.key).length === 1;
  if (printable || event.key === "Dead") fromStart(eventTime(event));
  const key = keysByCode.get(event.code);
  if (!key) return;
  if (printable && !event.shiftKey && !altGraph) {
    const previous = observations.get(key.index);
    observations.set(key.index, event.key);
    setLabel(key.index, event.key);
    if (hasLayoutMap && previous && previous !== event.key) void refreshLayout();
  }
  if (!event.repeat) playKey("keyboard:" + event.code, key.index, eventTime(event));
});
line.addEventListener("input", event => {
  fromStart(eventTime(event));
  showingLive = true;
  requestScore();
});
window.addEventListener("keyup", event => releaseKey("keyboard:" + event.code, eventTime(event)));
window.addEventListener("blur", () => releaseAll());
window.addEventListener("focus", () => void refreshLayout());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) releaseAll();
  else void refreshLayout();
});

function currentTake(time: number): Take {
  const open = new Set(Array.from(active.values(), playing => playing.note));
  const notes = captured.map(note => open.has(note)
    ? { ...note, end: Math.max(note.end, time - (captureStart ?? time)) }
    : note);
  return { text: line.value, bpm: bpm(), notes, duration: notes.reduce((end, note) => Math.max(end, note.end), 0) };
}

function finishTake(time: number) {
  if (!captured.length && !line.value) {
    line.focus();
    return;
  }
  releaseAll(time);
  const take = currentTake(time);
  take.duration = Math.max(take.duration, fromStart(time));
  takes.push(take);
  takeGrids.set(take, subdivision());
  selected = take;
  captured = [];
  captureStart = undefined;
  line.value = "";
  showingLive = true;
  renderTakes();
  requestScore();
  announce("Toma " + takes.length + " guardada.");
  line.focus();
}

function renderTakes() {
  const focusWithin = document.activeElement?.closest<HTMLButtonElement>("#takes button");
  takesList.replaceChildren();
  byId("take-count").textContent = String(takes.length);
  byId("empty-takes").hidden = takes.length > 0;
  byId<HTMLButtonElement>("export").disabled = !selected;
  for (const [index, take] of takes.entries()) {
    const item = document.createElement("li");
    item.className = "take";
    item.dataset.selected = String(selected === take);
    const description = document.createElement("button");
    description.className = "take-description";
    description.type = "button";
    description.id = "take-view-" + index;
    description.setAttribute("aria-pressed", String(selected === take && !showingLive));
    const text = document.createElement("span");
    text.textContent = take.text || "Toma " + (index + 1);
    const metadata = document.createElement("small");
    metadata.textContent = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(take.duration / 1000)
      + " s · " + take.notes.length + (take.notes.length === 1 ? " nota" : " notas");
    description.append(text, metadata);
    description.addEventListener("click", () => {
      selected = take;
      showingLive = false;
      renderTakes();
      requestScore();
    });
    const play = document.createElement("button");
    play.className = "outline";
    play.type = "button";
    play.id = "take-play-" + index;
    play.disabled = !take.notes.length;
    play.textContent = replay?.take === take || pendingTake === take ? "Detener" : "Reproducir";
    play.addEventListener("click", () => {
      if (replay?.take === take || pendingTake === take) stopReplay();
      else void playTake(take);
      line.focus();
    });
    item.append(description, play);
    takesList.append(item);
  }
  if (focusWithin?.id) document.getElementById(focusWithin.id)?.focus({ preventScroll: true });
}

function stopReplay(rebuild = true) {
  playbackRequest++;
  pendingTake = undefined;
  for (const item of replay?.scheduled ?? []) item.voice.stop();
  replay = undefined;
  replayKeys.clear();
  updateKeys();
  if (rebuild) renderTakes();
}

async function playTake(take: Take) {
  stopReplay(false);
  pendingTake = take;
  const request = playbackRequest;
  renderTakes();
  if (!await enableAudio()) {
    if (request === playbackRequest) stopReplay();
    return;
  }
  if (request !== playbackRequest) return;
  pendingTake = undefined;
  replay = {
    take, origin: engine.now + .055, next: 0, scheduled: [],
    notes: take.notes.slice().sort((a, b) => a.start - b.start),
  };
}

function replayStep() {
  if (!replay) return;
  const now = (engine.now - replay.origin) * 1000;
  while (replay.next < replay.notes.length && replay.notes[replay.next].start <= now + 120) {
    const note = replay.notes[replay.next++];
    if (note.end <= now) continue;
    const start = Math.max(engine.now, replay.origin + note.start / 1000);
    const voice = engine.start(note.pitch, note.program, note.channel, note.velocity / 127, start);
    voice.release(replay.origin + note.end / 1000);
    replay.scheduled.push({ note, voice });
  }
  replay.scheduled = replay.scheduled.filter(item => item.note.end + 1200 > now);
  const illuminated = new Set<number>();
  for (const { note } of replay.scheduled) {
    if (now < note.start || now >= note.end) continue;
    const index = note.channel === 9 ? DRUMS.findIndex(drum => drum.note === note.pitch) : note.pitch - 60;
    if (index >= 0 && index < KEYS.length) illuminated.add(index);
  }
  if (illuminated.size !== replayKeys.size || Array.from(illuminated).some(index => !replayKeys.has(index))) {
    replayKeys = illuminated;
    updateKeys();
  }
  if (now >= replay.take.duration) {
    // Let the last envelopes decay naturally.
    replay = undefined;
    replayKeys.clear();
    updateKeys();
    renderTakes();
  }
}

function scoreFrame(time: number) {
  if ((notationPending || (showingLive && active.size > 0)) && time - lastFrame >= 45) {
    const saved = !showingLive && selected;
    byId("score-title").textContent = saved ? "Toma " + (takes.indexOf(saved) + 1) : "En vivo";
    byId("live").hidden = !saved;
    score.replaceChildren(renderScore(saved || currentTake(performance.now()),
      saved ? takeGrids.get(saved) ?? subdivision() : subdivision(), score.clientWidth));
    notationPending = false;
    lastFrame = time;
  }
  requestAnimationFrame(scoreFrame);
}
new ResizeObserver(() => {
  if (score.clientWidth === scoreWidth) return;
  scoreWidth = score.clientWidth;
  requestScore();
}).observe(score);
requestAnimationFrame(scoreFrame);
window.setInterval(replayStep, 25);

function updateRhythm() {
  rhythmPlay.textContent = playingRhythm ? "Detener" : "Arrancar";
  rhythmPlay.setAttribute("aria-pressed", String(playingRhythm));
}

audio.addEventListener("click", () => {
  void enableAudio();
  if (!matchMedia("(pointer: coarse)").matches) line.focus();
});
byId("finish").addEventListener("click", event => finishTake(eventTime(event)));
byId("live").addEventListener("click", () => {
  showingLive = true;
  renderTakes();
  requestScore();
  line.focus();
});
tempo.addEventListener("input", () => {
  accompaniment.setTempo(bpm());
  requestScore();
});
tempo.addEventListener("change", () => { tempo.value = String(bpm()); });
grid.addEventListener("change", requestScore);
instrument.addEventListener("change", updateKeys);
rhythm.addEventListener("change", () => { if (playingRhythm) accompaniment.start(rhythm.value, bpm()); });
rhythmPlay.addEventListener("click", async () => {
  const request = ++rhythmRequest;
  if (playingRhythm) {
    playingRhythm = false;
    accompaniment.stop();
  } else if (await enableAudio() && request === rhythmRequest) {
    accompaniment.start(rhythm.value, bpm());
    playingRhythm = true;
  }
  updateRhythm();
});
mute.addEventListener("click", () => {
  muted = !muted;
  accompaniment.setMuted(muted);
  mute.setAttribute("aria-pressed", String(muted));
  mute.textContent = muted ? "Restaurar audio" : "Silenciar";
});
function updateVolume() {
  accompaniment.setVolume(Number(volume.value) / 100);
  byId("volume-value").textContent = volume.value + "%";
}
volume.addEventListener("input", updateVolume);

const extensions: Record<string, string> = { txt: ".txt", mid: ".mid,.midi", sbp: ".sbp" };
byId("import").addEventListener("click", () => {
  file.accept = extensions[format.value];
  file.click();
});
file.addEventListener("change", async () => {
  const importedFile = file.files?.[0];
  file.value = "";
  if (!importedFile) return;
  try {
    if (importedFile.size > 8 * 1024 * 1024) throw new Error("El archivo supera 8 MB.");
    const extension = importedFile.name.split(".").pop()?.toLowerCase();
    const imported = extension === "mid" || extension === "midi"
      ? [decodeMidi(await importedFile.arrayBuffer())]
      : extension === "sbp"
        ? [decodeScore(await importedFile.text())]
        : importText(await importedFile.text(), bpm());
    if (!imported.length) throw new Error("El archivo no contiene tomas.");
    for (const take of imported) {
      takes.push(take);
      takeGrids.set(take, subdivision());
    }
    selected = imported.at(-1);
    showingLive = false;
    renderTakes();
    requestScore();
    announce(imported.length + (imported.length === 1 ? " toma importada." : " tomas importadas."));
  } catch (error) {
    announce(error instanceof Error ? error.message : "No se pudo importar el archivo.", true);
  }
});
byId("export").addEventListener("click", () => {
  if (!selected) return;
  try {
    const kind = format.value;
    const body = kind === "mid" ? encodeMidi(selected) : kind === "sbp" ? encodeScore(selected) : exportText(takes);
    const blob = new Blob([body], { type: kind === "mid" ? "audio/midi" : "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = (kind === "txt" ? "soundboard-tomas" : "soundboard-toma-" + (takes.indexOf(selected) + 1)) + "." + kind;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce("Archivo exportado.");
  } catch (error) {
    announce(error instanceof Error ? error.message : "No se pudo exportar el archivo.", true);
  }
});

updateVolume();
updateKeys();
renderTakes();
