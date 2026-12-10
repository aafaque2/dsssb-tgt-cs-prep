// Two tabs of the app open at once: a save from the older tab must not wipe attempts saved by the other.
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const CHROME = process.env.CHROME || { win32: "C:/Program Files/Google/Chrome/Application/chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }[process.platform] || "google-chrome";
const URL0 = process.argv[2], PROFILE = process.argv[3];
rmSync(PROFILE, { recursive: true, force: true });
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9334", `--user-data-dir=${PROFILE}`, "--window-size=1366,900",
  "--allow-file-access-from-files", "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });
const check = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };

async function page(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl); let id = 0; const pend = new Map(); const errs = [];
  await new Promise(r => ws.addEventListener("open", r));
  ws.addEventListener("message", m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.exception?.description); });
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(expr.slice(0, 60) + ": " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; };
  await send("Runtime.enable");
  return { ws, send, ev, errs };
}
try {
  let targets;
  for (let i = 0; i < 50; i++) { try { targets = await (await fetch("http://127.0.0.1:9334/json")).json(); if (targets.some(t => t.type === "page")) break; } catch {} await sleep(200); }
  const A = await page(targets.find(t => t.type === "page"));
  await A.send("Page.navigate", { url: URL0 + "#/home" }); await sleep(1500);
  const tB = await (await fetch("http://127.0.0.1:9334/json/new?" + encodeURIComponent(URL0 + "#/home"), { method: "PUT" })).json();
  await sleep(1500);
  const B = await page(tB);

  // B finishes a drill while A sits on Home with its old copy of the progress
  await B.ev(`startDrill(ALL_REFS.slice(0, 3), false, "Tab B drill")`); await sleep(500);
  await B.ev(`document.querySelector('.opt[data-k="' + Q[ALL_REFS[0]].key + '"]').click()`); await sleep(200);
  await B.ev(`document.getElementById("sub").click()`); await sleep(200);
  await B.ev(`[...document.querySelectorAll(".modal button")].find(b => b.textContent === "Finish").click()`); await sleep(500);
  const bId = await B.ev(`Object.values(S.attempts).find(a => a.title === "Tab B drill").id`);
  // A is hidden or closed: it saves its in-memory state (what pagehide / visibilitychange do)
  await A.ev(`save()`); await sleep(200);
  check(await A.ev(`!!JSON.parse(localStorage.getItem("tgtcs41.v1")).attempts["${bId}"]`), "older tab saving does not wipe the attempt finished in the other tab");
  check(await A.ev(`!!S.attempts["${bId}"] && S.qs[ALL_REFS[0]]?.c === 1`), "older tab picked up the other tab's attempt and stats");

  // A runs a mock while B changes a setting: neither change is lost
  await A.ev(`startMock("2023-06-24-s3")`); await sleep(800);
  const aId = await A.ev(`LIVE.id`);
  await B.ev(`S.settings.category = "SC"; save()`); await sleep(300);
  await A.ev(`document.querySelector('.opt[data-k="2"]').click()`); await sleep(300);
  const st = JSON.parse(await A.ev(`localStorage.getItem("tgtcs41.v1")`));
  check(st.settings.category === "SC" && st.attempts[aId]?.answers && Object.keys(st.attempts[aId].answers).length === 1 && !!st.attempts[bId], "a running test and a setting changed in another tab both survive");

  // A's History refreshes when the tab gets focus after B saved something new
  await A.ev(`location.hash = "#/history"`); await sleep(400);
  const before = await A.ev(`document.querySelectorAll("tbody input[data-sel]").length`);
  await B.ev(`startDrill(ALL_REFS.slice(5, 7), false, "Tab B drill 2")`); await sleep(400);
  await B.ev(`document.getElementById("sub").click()`); await sleep(200);
  await B.ev(`[...document.querySelectorAll(".modal button")].find(b => b.textContent === "Finish").click()`); await sleep(500);
  await A.ev(`window.dispatchEvent(new Event("focus"))`); await sleep(300);
  check(await A.ev(`document.querySelectorAll("tbody input[data-sel]").length`) === before + 1, "History in the other tab shows the new attempt on focus");
  // B deletes the first drill; A then saves: the deletion sticks
  await B.ev(`delete S.attempts["${bId}"]; save()`); await sleep(300);
  await A.ev(`save()`); await sleep(200);
  check(await A.ev(`!JSON.parse(localStorage.getItem("tgtcs41.v1")).attempts["${bId}"]`), "a deletion in one tab is not undone by the other tab");
  console.log("page exceptions:", [...A.errs, ...B.errs].length ? [...A.errs, ...B.errs] : "none");
  if (A.errs.length + B.errs.length) process.exitCode = 1;
} catch (e) { console.log("FAIL exception: " + e.message); process.exitCode = 1; }
finally { chrome.kill(); }
