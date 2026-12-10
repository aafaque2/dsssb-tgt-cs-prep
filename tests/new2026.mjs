// The 2026 mocks: the paper of questions recalled from the 2026 shifts and the two sample papers.
//   node new2026.mjs <index.html path or http URL> <shot dir> <profile dir>
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const CHROME = process.env.CHROME || { win32: "C:/Program Files/Google/Chrome/Application/chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }[process.platform] || "google-chrome";
const APP = process.argv[2], OUT = process.argv[3], PROFILE = process.argv[4];
rmSync(PROFILE, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const url = /^https?:/.test(APP) ? APP : "file:///" + APP.replace(/\\/g, "/");
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9336", `--user-data-dir=${PROFILE}`,
  "--window-size=1366,900", "--allow-file-access-from-files", "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });

let ws, id = 0; const pending = new Map(); const errors = [], logs = [], netFails = [];
function send(method, params = {}) { return new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); }); }
async function ev(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error("eval failed: " + expr.slice(0, 80) + " → " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function shot(name, full = false) { const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.data, "base64")); }
const check = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) process.exitCode = 1; };
const clickModal = label => ev(`[...document.querySelectorAll(".modal button")].find(b => b.textContent === ${JSON.stringify(label)}).click()`);
const live = `Object.values(S.attempts).find(a => a.kind === "mock" && !a.submitted)`;

try {
  for (let i = 0; i < 50 && !ws; i++) {
    try { const t = (await (await fetch("http://127.0.0.1:9336/json")).json()).find(x => x.type === "page"); if (t) ws = new WebSocket(t.webSocketDebuggerUrl); } catch {}
    if (!ws) await sleep(200);
  }
  await new Promise(r => ws.addEventListener("open", r));
  ws.addEventListener("message", m => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(d.params.type)) logs.push(d.params.args.map(a => a.value ?? a.description).join(" "));
    if (d.method === "Network.responseReceived" && d.params.response.status >= 400) netFails.push(d.params.response.status + " " + d.params.response.url);
  });
  await send("Runtime.enable"); await send("Page.enable"); await send("Network.enable");
  await send("Page.navigate", { url: url + "#/home" }); await sleep(1500);

  check(await ev(`document.getElementById("app").textContent.includes("New: 2026 recalled questions and two sample papers")`), "home points to the 2026 papers");
  await ev(`location.hash = "#/mocks"`); await sleep(500);
  const cards = await ev(`[...document.querySelectorAll(".paperrow b")].map(b => b.textContent)`);
  check(cards[0].startsWith("2 Dec 2026") && cards[1].startsWith("2026 shifts") && cards[2].startsWith("Sample paper 1") && cards[3].startsWith("Sample paper 2") && cards.length === 12, "Mocks lists the 2026 answer-key paper, the recalled paper, the 2 sample papers, then the 8 earlier real ones");
  check(await ev(`(t => t.includes("2026 · memory-based") && t.includes("Sample paper · written for this site") && t.includes("Real previous-year papers"))(document.getElementById("app").textContent)`), "the 2026 mocks are labelled as not real papers");
  await shot("n01-mocks", true);

  // ---------- recalled paper in exam mode
  const nRec = await ev(`PMAP["2026-recalled"].count`);
  const mins = Math.round(nRec * 36 / 60);
  await ev(`document.querySelector('.paperrow button[onclick*="2026-recalled"]').click()`); await sleep(300);
  check(await ev(`(t => t.includes("${nRec} questions · ${mins} minutes") && t.includes("General Awareness (37) → Reasoning") && t.includes("One ${mins}-minute clock"))(document.querySelector(".modal").textContent)`), `recalled paper: chooser shows ${nRec} questions, ${mins} minutes, 2026 section order`);
  await clickModal("Start"); await sleep(900);
  check(await ev(`${live}.pid === "2026-recalled" && ${live}.cbt && ${live}.total === ${mins * 60}`), "recalled mock starts in exam mode with its own clock");
  check(await ev(`document.getElementById("mode").textContent.includes("section 1 of 11")`), "exam-mode header shows section 1 of 11");
  check(await ev(`document.querySelectorAll("#palg button").length === 37`), "exam mode opens only the 37 GA questions first");
  check(await ev(`/Reported from 27 Nov · Shift 1; 30 Nov · Shift 2 · recalled question/.test(document.getElementById("qbox").textContent)`), "question shows the shift it was reported from");
  await shot("n02-recalled-q1");
  // a reconstructed question says so
  const tIdx = await ev(`${live}.refs.findIndex(r => Q[r].how === "t")`);
  await ev(`(a => { a.cur = ${tIdx}; save(); })(${live}); route()`); await sleep(400);
  check(await ev(`document.getElementById("qbox").textContent.includes("only the topic was recalled; question rebuilt for this site")`), "a rebuilt question is labelled as rebuilt");
  // submit section by section until the result
  for (let s = 0; s < 12; s++) {
    if (await ev(`location.hash.startsWith("#/result/")`)) break;
    await ev(`document.getElementById("sub").click()`); await sleep(250);
    await ev(`(b => b && b.click())([...document.querySelectorAll(".modal button")].find(b => /Submit/.test(b.textContent)))`); await sleep(400);
  }
  check(await ev(`location.hash.startsWith("#/result/")`), "recalled mock submits section by section to its result");
  check(await ev(`(rows => rows[0] === "General Awareness" && rows[1] === "Reasoning" && rows[3] === "Hindi" && rows[4] === "English")([...document.querySelectorAll("table.t tbody tr td:first-child")].map(td => td.textContent))`), "result lists sections in the paper's own order");
  check(await ev(`!document.getElementById("app").textContent.includes("Qualifying check")`), "no 200-mark qualifying check on the shorter recalled paper");
  await shot("n03-recalled-result", true);

  // ---------- sample paper 1 in practice mode, answer the first 20 correctly, submit
  await ev(`startMock("sample-1")`); await sleep(900);
  check(await ev(`${live}.refs.length === 200 && ${live}.total === 7200 && ${live}.refs[0] === "sample-1#1"`), "sample paper: 200 questions, 120 minutes");
  check(await ev(`Q[${live}.refs[0]].sec === "General Awareness" && Q[${live}.refs[60]].sec === "Hindi" && Q[${live}.refs[80]].sec === "English"`), "sample paper follows the 2026 order (GA first, Hindi before English)");
  await ev(`(a => { a.refs.slice(0, 20).forEach(r => a.answers[r] = Q[r].key); a.answers[a.refs[20]] = Q[a.refs[20]].key % 4 + 1; save(); })(${live}); route()`); await sleep(400);
  await ev(`document.getElementById("sub").click()`); await sleep(300);
  await clickModal("Submit"); await sleep(800);
  check(await ev(`location.hash.startsWith("#/result/") && document.querySelector(".stat .v").textContent.startsWith("19.75")`), "sample paper scores +1 / −0.25 (20 right, 1 wrong = 19.75)");
  check(await ev(`document.getElementById("app").textContent.includes("Qualifying check")`), "a 200-question sample paper gets the qualifying check");
  const rid = await ev(`location.hash.split("/")[2]`);
  await ev(`location.hash = "#/review/${rid}/all"`); await sleep(500);
  check(await ev(`(t => t.includes("Sample paper") && t.includes("Explanation"))(document.getElementById("app").textContent)`), "review shows the sample-paper label and the explanation");
  await shot("n04-sample-review");
  await ev(`location.hash = "#/history"`); await sleep(400);
  check(await ev(`document.getElementById("app").textContent.includes("/ 200") && document.getElementById("app").textContent.includes("/ ${nRec}")`), "history shows each net score out of the paper's own size");
  check(await ev(`(() => { startMock("sample-2"); return new Promise(r => setTimeout(() => r(document.getElementById("mode").textContent.includes("200 questions")), 600)); })()`), "practice-mode header shows the paper's question count");

  // ---------- drills ignore the 2026 papers
  check(await ev(`!pickRefs(ALL_REFS, 2000, "all").some(r => !isReal(Q[r].pid))`), "drill pool has no sample or recalled questions");
  check(await ev(`mistakes().some(r => r.startsWith("sample-1#"))`), "a wrong sample-paper answer still goes to the mistakes notebook");
} catch (e) { console.log("ERROR " + e.message); process.exitCode = 1; }
finally {
  console.log("page exceptions: " + (errors.length ? errors.join(" | ") : "none"));
  console.log("console errors: " + (logs.length ? logs.join(" | ") : "none"));
  console.log("failed requests: " + (netFails.length ? netFails.join(" | ") : "none"));
  try { ws.close(); } catch {}
  chrome.kill();
}
