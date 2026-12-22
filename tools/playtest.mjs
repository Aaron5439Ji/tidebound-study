// Headless-Chrome playtest for The Tidebound Study.
//
// Solves the room end to end through the real UI (start -> log -> shelf
// verse -> drawer -> fuse -> radio -> tide table -> clock -> safe ->
// keypad -> door -> escape), asserts the win state, verifies the game
// makes no network requests, and retakes the four entry screenshots.
//
// Usage: node tools/playtest.mjs [path-to-chrome]
// Needs Node 22+ (global fetch/WebSocket) and a desktop Chrome/Chromium.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const gameUrl = pathToFileURL(join(root, "game", "index.html")).href;
const shotsDir = join(root, "screenshots");
mkdirSync(shotsDir, { recursive: true });

const chromePath =
  process.argv[2] ||
  process.env.CHROME ||
  ["/opt/hatch/bin/hatch-chromium-sandbox", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]
    .find((p) => p.includes("/") ? existsSync(p) : true);
// Some sandboxed Chromium builds only speak CDP over a pipe (fds 3/4);
// a plain Chrome is driven over a localhost debugging port instead.
const usePipe = chromePath.includes("hatch-chromium-sandbox") || process.env.CHROME_PIPE === "1";

const PORT = 9333;
const chrome = spawn(chromePath, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
  "--mute-audio", "--window-size=1280,860",
  ...(usePipe
    ? ["--remote-debugging-pipe"]
    : [`--remote-debugging-port=${PORT}`, "--remote-debugging-address=127.0.0.1"]),
  "about:blank",
], {
  stdio: usePipe ? ["ignore", "ignore", "ignore", "pipe", "pipe"] : "ignore",
  // The sandboxed build reads nothing by default; grant it the repo dir.
  env: usePipe
    ? { ...process.env, HATCH_CHROMIUM_SANDBOX_DEFAULT_READS: root }
    : process.env,
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!ok) failures++;
};

try {
  // --- connect over CDP (pipe or websocket) ---
  let nextId = 1;
  let sessionId = null;
  const pending = new Map();
  const requests = [];
  const pageErrors = [];
  const onMessage = (msg) => {
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === "Network.requestWillBeSent") requests.push(msg.params.request.url);
    if (msg.method === "Runtime.exceptionThrown")
      pageErrors.push(msg.params.exceptionDetails?.text || "exception");
  };
  let transportSend;
  let ws = null;
  if (usePipe) {
    let buf = "";
    chrome.stdio[4].setEncoding("utf8");
    chrome.stdio[4].on("data", (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf("\0")) >= 0) {
        const raw = buf.slice(0, i); buf = buf.slice(i + 1);
        if (raw.trim()) onMessage(JSON.parse(raw));
      }
    });
    transportSend = (obj) => chrome.stdio[3].write(JSON.stringify(obj) + "\0");
  } else {
    let target;
    for (let i = 0; i < 50 && !target; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
        target = list.find((t) => t.type === "page");
      } catch { await sleep(200); }
    }
    if (!target) throw new Error("Chrome DevTools endpoint never came up");
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    ws.onmessage = (ev) => onMessage(JSON.parse(ev.data));
    transportSend = (obj) => ws.send(JSON.stringify(obj));
  }
  const send = (method, params = {}) =>
    new Promise((res) => {
      const id = nextId++; pending.set(id, res);
      transportSend(sessionId ? { id, method, params, sessionId } : { id, method, params });
    });
  if (usePipe) {
    const targets = await send("Target.getTargets");
    const page = targets.result.targetInfos.find((t) => t.type === "page");
    const attached = await send("Target.attachToTarget",
      { targetId: page.targetId, flatten: true });
    sessionId = attached.result.sessionId;
  }
  const evaluate = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error("evaluate failed: " + expr);
    return r.result?.result?.value;
  };
  const click = (sel) =>
    evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});
      if(!el) return false;
      el.dispatchEvent(new MouseEvent('click',{bubbles:true})); return true;})()`);
  const waitFor = async (expr, what, ms = 8000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await evaluate(expr)) return true; await sleep(150); }
    throw new Error("timed out waiting for " + what);
  };
  const shot = async (name) => {
    await sleep(450);
    const r = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(shotsDir, name), Buffer.from(r.result.data, "base64"));
    console.log("shot  screenshots/" + name);
  };
  const spot = (id) => click(`[data-spot="${id}"]`);
  const panelHas = (txt) =>
    `document.querySelector('#overlay').classList.contains('show') &&
     document.querySelector('#panel').textContent.includes(${JSON.stringify(txt)})`;

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride",
    { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: gameUrl });
  await waitFor(`document.readyState==='complete' && !!document.querySelector('#startBtn')`, "game load");

  // --- play the whole room ---
  check("intro shows the title",
    await evaluate(`document.querySelector('#intro').textContent.includes('The Tidebound Study')`));
  await click("#startBtn");
  await sleep(600);
  await shot("01-the-room.png");

  await spot("logbook");
  await waitFor(panelHas("shell that listens"), "logbook verse");
  check("logbook gives the shelf verse", true);
  await click("#panel .btn.ghost"); // step back

  await spot("shelf");
  await waitFor(panelHas("bookshelf"), "bookshelf panel");
  await shot("02-the-bookshelf.png");
  // wrong order first: the shelf must reset, not progress
  await click('[data-book="star"]');
  check("wrong book order resets the shelf",
    await evaluate(`document.querySelector('#shelfMsg').textContent.includes('Wrong order')`));
  for (const b of ["shell", "wave", "moon", "star"]) { await click(`[data-book="${b}"]`); await sleep(220); }
  await waitFor(panelHas("brass key"), "hidden compartment");
  check("verse order opens the compartment (brass key)", true);
  await click("#panel .btn");

  await spot("drawer");
  await waitFor(panelHas("fuse"), "drawer contents");
  check("brass key opens the drawer (fuse + note)", true);
  await click("#readNoteBtn");
  await waitFor(panelHas("low tide"), "Maren's note");
  await click("#panel .btn.ghost");

  await spot("radio");
  check("radio is dead before the fuse",
    await evaluate(`document.querySelector('#message').textContent.includes('dead')`));
  await spot("fusebox");
  await sleep(300);
  await spot("radio");
  await waitFor(panelHas("HIGH TIDE"), "radio broadcast", 9000);
  await shot("03-the-radio.png");
  check("radio broadcast names the code rule (high tide)", true);
  await click("#panel .btn.ghost");

  await spot("tides");
  await waitFor(panelHas("21:40"), "tide table");
  check("tide table shows high 21:40 / low 03:15",
    await evaluate(`document.querySelector('#panel').textContent.includes('03:15')`));
  await click("#panel .btn.ghost");

  await spot("clock");
  await waitFor(panelHas("wall clock"), "clock panel");
  // Drive the dials until the readout matches 03:15, as a player would.
  for (let i = 0; i < 40; i++) {
    const read = await evaluate(`document.querySelector('#clockRead').textContent`);
    if (read === "03:15") break;
    const [h, m] = read.split(":").map(Number);
    if (h !== 3) await click('[data-dial="h"]');
    else if (m !== 15) await click(`[data-dial="${(15 - m + 60) % 60 <= 30 ? "m5" : "m-5"}"]`);
    await sleep(60);
  }
  check("clock dials reach 03:15",
    (await evaluate(`document.querySelector('#clockRead').textContent`)) === "03:15");
  await click("#windBtn");
  await waitFor(panelHas("iron key"), "safe behind painting");
  check("low-tide clock opens the safe (iron key)", true);
  await click("#panel .btn");

  await spot("door");
  check("door still holds on the keypad alone",
    await evaluate(`document.querySelector('#message').textContent.includes('keypad')`));

  await spot("keypad");
  await waitFor(panelHas("Door keypad"), "keypad panel");
  for (const d of "9999") { await click(`[data-key="${d}"]`); await sleep(160); }
  await sleep(700);
  check("wrong code is refused",
    await evaluate(`document.querySelector('#padMsg').textContent.includes('Wrong code')`));
  for (const d of "21") { await click(`[data-key="${d}"]`); await sleep(200); }
  await shot("04-the-keypad.png");
  for (const d of "40") { await click(`[data-key="${d}"]`); await sleep(200); }
  await waitFor(`!document.querySelector('#overlay').classList.contains('show')`, "keypad accept");
  check("high-tide code 2140 draws the electronic bolt", true);

  await spot("door");
  await waitFor(`!document.querySelector('#winVeil').classList.contains('hidden')`, "win veil", 6000);
  check("escape: win screen with stats",
    await evaluate(`document.querySelector('#winVeil').textContent.includes('Out, before the tide') &&
                    document.querySelector('#objective').textContent.includes('out')`));

  const external = requests.filter((u) => !/^(file:|data:|about:|blob:)/.test(u));
  check("zero external network requests", external.length === 0, external.join(","));
  check("no page exceptions", pageErrors.length === 0, pageErrors.join("; "));

  if (ws) ws.close();
} finally {
  chrome.kill("SIGKILL");
}
console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll playtest checks passed.");
process.exit(failures ? 1 : 0);
