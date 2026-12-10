// End-to-end smoke test of app/index.html via Chrome DevTools Protocol (Node 22+ global WebSocket).
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const CHROME = process.env.CHROME || { win32: "C:/Program Files/Google/Chrome/Application/chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }[process.platform] || "google-chrome";
const APP = process.argv[2];           // absolute path to app/index.html
const OUT = process.argv[3];           // screenshot dir
const PROFILE = process.argv[4];       // temp profile dir
rmSync(PROFILE, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const url = /^https?:/.test(APP) ? APP : "file:///" + APP.replace(/\\/g, "/");
const netFails = [];
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9334", `--user-data-dir=${PROFILE}`,
  "--window-size=1366,900", "--allow-file-access-from-files", "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });

let ws, id = 0; const pending = new Map(); const errors = []; const logs = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch("http://127.0.0.1:9334/json"); const t = (await r.json()).find(x => x.type === "page"); if (t) return t.webSocketDebuggerUrl; } catch {}
    await sleep(200);
  }
  throw new Error("chrome not reachable");
}
function send(method, params = {}) { return new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); }); }
async function ev(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error("eval failed: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function shot(name, full = false) {
  const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.data, "base64"));
}
const check = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) process.exitCode = 1; };

try {
  ws = new WebSocket(await connect());
  await new Promise(r => ws.addEventListener("open", r));
  ws.addEventListener("message", m => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(d.params.type)) logs.push(d.params.args.map(a => a.value ?? a.description).join(" "));
    if (d.method === "Log.entryAdded" && d.params.entry.level === "error") logs.push(d.params.entry.text + " " + (d.params.entry.url || ""));
    if (d.method === "Network.responseReceived" && d.params.response.status >= 400) netFails.push(d.params.response.status + " " + d.params.response.url);
    if (d.method === "Network.loadingFailed" && !d.params.canceled) netFails.push("FAILED " + d.params.errorText);
  });
  await send("Runtime.enable"); await send("Log.enable"); await send("Page.enable"); await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url: url + "#/sheets" }); await sleep(1500);
  const ids = await ev(`SHEETS.map(s => s.id).concat(["index"])`);
  const bad = [];
  for (const id of ids) {
    await ev(`location.hash = "${id === "index" ? "#/sheets" : "#/sheet/" + id}"`); await sleep(250);
    const o = await ev(`(() => { const w = document.documentElement.scrollWidth, v = window.innerWidth; const wide = [...document.querySelectorAll(".sheet table, .sheet li, .sheet p, table.t")].filter(e => e.getBoundingClientRect().right > v + 1).length; return w > v + 1 ? w + "px/" + wide : ""; })()`);
    if (o) bad.push(id + " " + o);
  }
  check(bad.length === 0, "no horizontal overflow on any sheet at 390px: " + JSON.stringify(bad));
  await ev(`location.hash = "#/sheet/dsa"`); await sleep(300); await shot("m-dsa", true);
} catch (e) { console.log("FAIL exception: " + e.message); process.exitCode = 1; }
finally { console.log("page exceptions:", errors.length ? errors : "none"); try { ws?.close(); } catch {} chrome.kill(); }
