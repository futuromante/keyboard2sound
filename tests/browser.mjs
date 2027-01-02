import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import { decodeMidi, decodeScore } from "../dist/modules/formats.js";

async function start(command, args, ready) {
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "inherit"] });
  const startup = new Promise((resolve, reject) => {
    let output = "";
    child.stdout.on("data", chunk => {
      output += chunk;
      const address = output.match(ready);
      if (address) resolve(address[1]);
    });
    child.once("error", reject);
    child.once("exit", code => reject(new Error(command + " terminó con " + code + "\n" + output)));
  });
  const timeout = AbortSignal.timeout(15000);
  try {
    const address = await Promise.race([startup, once(timeout, "abort").then(() => { throw new Error("Servidor sin respuesta"); })]);
    return { child, address };
  } catch (error) {
    child.kill();
    throw error;
  }
}

const serverCode = [
  "from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler",
  "server = ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler)",
  "print(server.server_port, flush=True)",
  "server.serve_forever()",
].join("\n");
const staticServer = await start(process.env.PYTHON || "python3", ["-u", "-c", serverCode], /(\d+)\r?\n/);
let browser;
let dev;
const errors = [];
const external = [];
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--no-sandbox", "--mute-audio"],
  });
  const page = await browser.newPage({ viewport: { width: 1220, height: 850 } });
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    if (!request.url().startsWith("http://127.0.0.1:") && !request.url().startsWith("blob:")) external.push(request.url());
  });
  // Force fallback, then verify native text for a remapped physical key through CDP.
  await page.addInitScript(() => Object.defineProperty(navigator, "keyboard", { configurable: true, value: undefined }));
  const address = "http://127.0.0.1:" + staticServer.address + "/dist/";
  assert.equal((await page.goto(address)).status(), 200);
  assert.equal(await page.locator(".white").count(), 14);
  assert.equal(await page.locator(".black").count(), 10);
  for (const [code, label] of [["KeyZ", "Do4 · Z"], ["KeyS", "Do♯4 · S"], ["KeyQ", "Do5 · Q"], ["Digit2", "Do♯5 · 2"]]) {
    assert.equal(await page.locator(`[data-code="${code}"]`).getAttribute("aria-label"), label);
  }
  assert.equal(await page.locator("#instrument option").count(), 10);
  assert.equal(await page.locator("#rhythm option").count(), 10);
  await page.locator("#audio").click();
  await page.waitForFunction(() => document.querySelector("#audio").dataset.running === "true");

  const line = page.locator("#line");
  const active = page.locator('[data-active="true"]');
  await line.click();
  for (const key of ["q", "e", "t"]) await page.keyboard.down(key);
  assert.equal(await active.count(), 3);
  assert.equal(await line.inputValue(), "qet");
  await wait(360);
  for (const key of ["q", "e", "t"]) await page.keyboard.up(key);
  await wait(340);
  await page.keyboard.down("2");
  await page.keyboard.down("2");
  assert.equal(await active.count(), 1);
  await page.locator('.black[data-code="Digit2"][data-active="true"]').waitFor();
  await page.keyboard.up("2");
  await page.keyboard.down("s");
  await page.locator('.black[data-code="KeyS"][data-active="true"]').waitFor();
  await wait(420);
  await page.keyboard.up("s");
  await page.locator(".score-note").first().waitFor();
  await page.locator(".score-rest").first().waitFor();
  assert.equal(await active.count(), 0);
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#take-count").textContent(), "1");
  assert.equal(await line.inputValue(), "");

  await page.locator("#take-play-0").click();
  await page.locator('[data-replay="true"]').first().waitFor();
  await page.keyboard.down("z");
  assert.equal(await line.inputValue(), "z");
  await page.locator('[data-code="KeyZ"][data-active="true"]').waitFor();
  await page.locator("#take-play-0").click();
  assert.equal(await page.locator('[data-replay="true"]').count(), 0);
  assert.equal(await active.count(), 1);
  await page.keyboard.up("z");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#take-count").textContent(), "2");

  await page.locator("#instrument").selectOption("drums");
  assert.match(await page.locator('[data-code="KeyQ"]').getAttribute("aria-label"), /Bombo/);
  assert.equal(await page.locator("#octave-range").textContent(), "Percusión");
  assert.ok(await page.locator("#octave-up").isDisabled());
  await page.locator('[data-code="KeyQ"]').click();
  await page.locator("#finish").click();
  const rhythm = page.locator("#rhythm");
  await rhythm.selectOption("swing");
  await page.locator("#rhythm-play").click();
  await page.waitForFunction(() => document.querySelector("#rhythm-play").textContent === "Detener");
  await page.locator("#mute").click();
  assert.equal(await page.locator("#mute").getAttribute("aria-pressed"), "true");
  await rhythm.selectOption("bossa");
  await page.locator("#tempo").fill("144");
  await page.locator("#rhythm-play").click();
  assert.equal(await page.locator("#rhythm-play").textContent(), "Arrancar");

  const exported = {};
  for (const kind of ["txt", "mid", "sbp"]) {
    await page.locator("#format").selectOption(kind);
    const download = page.waitForEvent("download");
    await page.locator("#export").click();
    const artifact = await download;
    exported[kind] = await readFile(await artifact.path());
    const oldCount = await page.locator("#takes li").count();
    const opened = page.waitForEvent("filechooser");
    await page.locator("#import").click();
    await (await opened).setFiles({
      name: artifact.suggestedFilename(), mimeType: "application/octet-stream", buffer: exported[kind],
    });
    const expectedCount = oldCount + (kind === "txt" ? 3 : 1);
    await page.waitForFunction(count => document.querySelectorAll("#takes li").length === count, expectedCount);
    // Re-select the original drum take before exporting the following format.
    await page.locator("#take-view-2").click();
  }
  assert.match(exported.txt.toString(), /^qet22s\nz\n/);
  assert.equal(decodeMidi(exported.mid).notes[0].channel, 9);
  assert.equal(decodeScore(exported.sbp.toString()).notes[0].pitch, 36);

  await page.locator("#instrument").selectOption("piano");
  await line.click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyQ", key: "a", text: "a", windowsVirtualKeyCode: 65 });
  assert.equal(await line.inputValue(), "a");
  assert.equal(await page.locator('[data-code="KeyQ"] .key-label').textContent(), "A");
  assert.equal(await active.count(), 1);
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyQ", key: "a", windowsVirtualKeyCode: 65 });
  await page.keyboard.press("Enter");
  const remappedTake = await page.locator("#takes li").count() - 1;
  await page.locator("#take-view-" + remappedTake).click();
  await page.locator('.score-note[data-midi="72"]').waitFor();

  await line.click();
  await page.keyboard.down("u");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.equal(await active.count(), 0);
  await page.keyboard.up("u");

  await page.keyboard.press("Enter");
  const register = page.locator("#octave-range");
  assert.equal(await register.textContent(), "Do4–Si5");
  await page.keyboard.down("q");
  await page.keyboard.press("Control+ArrowRight");
  assert.equal(await register.textContent(), "Do5–Si6");
  assert.equal(await line.inputValue(), "q");
  await wait(175);
  await page.keyboard.up("q");
  await page.keyboard.press("q");
  await page.keyboard.press("Control+ArrowRight");
  assert.equal(await register.textContent(), "Do6–Si7");
  await page.keyboard.press("Control+ArrowRight");
  assert.equal(await register.textContent(), "Do6–Si7");
  assert.ok(await page.locator("#octave-up").isDisabled());
  await page.keyboard.press("u");
  for (let i = 0; i < 7; i++) await page.keyboard.press("Control+ArrowLeft");
  assert.equal(await register.textContent(), "Do0–Si1");
  assert.ok(await page.locator("#octave-down").isDisabled());
  await page.locator('[data-code="KeyZ"]').click();
  assert.equal(await line.inputValue(), "qqu");

  await page.getByRole("tab", { name: "Sobre el proyecto" }).click();
  assert.ok(await page.getByRole("heading", { name: "Cómo está hecho" }).isVisible());
  assert.equal(await line.isVisible(), false);
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.getByRole("tab", { name: "Piano" }).getAttribute("aria-selected"), "true");
  assert.equal(await line.inputValue(), "qqu");
  assert.equal(await register.textContent(), "Do0–Si1");
  await page.locator("#finish").click();
  await page.locator("#format").selectOption("sbp");
  const registerDownload = page.waitForEvent("download");
  await page.locator("#export").click();
  const registerFile = await registerDownload;
  const registerTake = decodeScore((await readFile(await registerFile.path())).toString());
  assert.equal(registerTake.text, "qqu");
  assert.deepEqual(registerTake.notes.map(note => note.pitch), [72, 84, 107, 12]);
  assert.ok(registerTake.notes[0].end - registerTake.notes[0].start >= 150);

  const mobile = await browser.newPage({ viewport: { width: 320, height: 840 }, hasTouch: true, isMobile: true });
  mobile.on("pageerror", error => errors.push(error.message));
  await mobile.addInitScript(() => {
    const layout = new EventTarget();
    let label = "a";
    layout.getLayoutMap = async () => new Map([["KeyQ", label], ["Digit2", label === "a" ? "é" : "2"]]);
    Object.defineProperty(navigator, "keyboard", { value: layout });
    window.addEventListener("change-test-layout", () => {
      label = "q";
      layout.dispatchEvent(new Event("layoutchange"));
    });
  });
  await mobile.goto(address);
  await mobile.getByRole("button", { name: "Do5 · A", exact: true }).waitFor();
  await mobile.locator("#octave-down").tap();
  await mobile.getByRole("button", { name: "Do4 · A", exact: true }).waitFor();
  await mobile.locator("#file").setInputFiles({
    name: "azerty.txt", mimeType: "text/plain", buffer: Buffer.from("aé"),
  });
  await mobile.locator('.score-note[data-midi="60"]').first().waitFor();
  await mobile.locator('.score-note[data-midi="61"]').first().waitFor();
  assert.equal(await mobile.locator("#take-view-0 span").textContent(), "aé");
  await mobile.locator("#octave-up").tap();
  await mobile.evaluate(() => window.dispatchEvent(new Event("change-test-layout")));
  await mobile.getByRole("button", { name: "Do5 · Q", exact: true }).waitFor();
  await mobile.locator("#audio").tap();
  await mobile.locator("#octave-down").tap();
  await mobile.getByRole("button", { name: "Do4 · Q", exact: true }).waitFor();
  await mobile.locator('[data-code="KeyW"]').tap();
  await mobile.locator("#finish").tap();
  assert.equal(await mobile.locator("#take-count").textContent(), "2");
  const example = "SBP 1\ntempo 120\nnota 0 250 1 0 88 C4 E4 G4\nsilencio 250 1150\nnota 1400 3900 1 0 88 F#4\nnota 6300 4000 1 0 88 A5\n";
  await mobile.locator("#file").setInputFiles({ name: "prueba.sbp", mimeType: "text/plain", buffer: Buffer.from(example) });
  await mobile.locator(".score-system").nth(2).waitFor();
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await mobile.locator(".score-tie").first().waitFor();
  await mobile.locator(".score-accidental").first().waitFor();

  const native = await browser.newPage();
  native.on("pageerror", error => errors.push(error.message));
  await native.goto(address);
  await native.locator("#audio").click();
  await native.waitForFunction(() => document.querySelector("#audio").dataset.running === "true");
  await native.locator("#line").press("q");
  await native.locator('.score-note[data-midi="72"]').waitFor();

  const audioSignals = await native.evaluate(async () => {
    const { AudioEngine, INSTRUMENTS } = await import("./modules/audio.js");
    const engine = new AudioEngine();
    await engine.enable();
    const bus = engine.createBus();
    const analyser = bus.context.createAnalyser();
    analyser.fftSize = 512;
    bus.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const measure = () => {
      analyser.getFloatTimeDomainData(samples);
      return Math.max(...samples.map(Math.abs));
    };
    const rest = ms => new Promise(resolve => setTimeout(resolve, ms));
    const peaks = {};
    for (const { id, channel, program } of INSTRUMENTS) {
      const voice = engine.start(channel === 9 ? 36 : 60, program, channel, .85, engine.now, bus);
      await rest(95);
      peaks[id] = measure();
      voice.stop();
      await rest(55);
    }
    const chord = [60, 64, 67].map(pitch => engine.start(pitch, 17, 0, .6, engine.now, bus));
    await rest(100);
    chord[0].stop();
    await rest(70);
    const remaining = measure();
    chord.slice(1).forEach(voice => voice.release());
    await rest(250);
    const released = measure();
    await bus.context.close();
    return { peaks, remaining, released };
  });
  assert.equal(Object.keys(audioSignals.peaks).length, 10);
  assert.ok(Object.values(audioSignals.peaks).every(peak => peak > .001), JSON.stringify(audioSignals));
  assert.ok(audioSignals.remaining > .001 && audioSignals.released < .0001, JSON.stringify(audioSignals));

  dev = await start(process.execPath, ["scripts/dev.mjs"], /(http:\/\/127\.0\.0\.1:\d+)/);
  assert.equal((await page.goto(dev.address)).status(), 200);
  await page.locator("#piano button").nth(23).waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log("OK · Chromium: build HTTP en /dist/, teclado y acordes, ocho octavas, pestañas, replay concurrente, controles, tres formatos, cambio de distribución simulado, toque móvil, partitura multilínea y servidor de desarrollo.");
} finally {
  await browser?.close();
  staticServer.child.kill();
  dev?.child.kill();
}
