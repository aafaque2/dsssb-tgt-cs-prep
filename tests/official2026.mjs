// The real 2026 paper from DSSSB's own answer-key sheet (2 Dec 2026, Shift 3): data, images, the highlighted
// listing, a full exam-mode attempt scored against the official key, the cut-off question's note, Exam facts.
//   node official2026.mjs <index.html path or http URL> <shot dir> <profile dir>
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const CHROME = process.env.CHROME || { win32: "C:/Program Files/Google/Chrome/Application/chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }[process.platform] || "google-chrome";
const APP = process.argv[2], OUT = process.argv[3], PROFILE = process.argv[4];
rmSync(PROFILE, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const url = /^https?:/.test(APP) ? APP : "file:///" + APP.replace(/\\/g, "/");
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9337", `--user-data-dir=${PROFILE}`,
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
const PID = "2026-12-02-s3";
const P = `PMAP["${PID}"]`, QS = `DSSSB_DATA.questions["${PID}"]`;
const live = `S.attempts[LIVE.id]`;
const ORDER = "General Awareness,Reasoning,Arithmetic,Hindi,English,Discipline 1,Discipline 2,Discipline 3,Discipline 4,Discipline 5,Teaching Methodology";

try {
  for (let i = 0; i < 50 && !ws; i++) {
    try { const t = (await (await fetch("http://127.0.0.1:9337/json")).json()).find(x => x.type === "page"); if (t) ws = new WebSocket(t.webSocketDebuggerUrl); } catch {}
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

  // ---------- data
  check(await ev(`${P}.kind === "crop" && ${P}.year === 2026 && ${P}.count === 200 && ${P}.badge === "DSSSB answer key ✓" && ${P}.cs === 0.72 && ${P}.time === "5:00–7:00 PM"`), "the paper is an official-key crop paper of 2026, 200 questions, 5–7 PM");
  check(await ev(`${P}.sections.map(s => s.name).join() === "${ORDER}" && ${P}.sections.map(s => s.count).join() === "20,20,20,20,20,20,20,20,20,10,10"`), "its 11 sections are in the 2026 order with 20 × 9, 10, 10 questions");
  check(await ev(`${QS}.every((q, i) => q.n === i + 1 && /^441009\\d{5,7}$/.test(q.qid) && q.key >= 1 && q.key <= 4 && q.stem.length === 2 && q.opts.length === 4 && q.opts.every(o => o[0] > 0 && o[1] > 0)) && new Set(${QS}.map(q => q.qid)).size === 200`), "every question has its DSSSB Question ID (all different), a key and 5 crops");
  check(await ev(`[1, 2, 3, 4].map(k => ${QS}.filter(q => q.key === k).length).join() === "64,42,45,49"`), "keys as read from the sheet: 64 × 1, 42 × 2, 45 × 3, 49 × 4");
  check(await ev(`${QS}.filter(q => q.note).map(q => q.n).join() === "43" && ${QS}.filter(q => q.ex).map(q => q.n).join() === "43"`), "only Q43 (cut off in the print) has a note and an explanation");
  check(await ev(`ALL_REFS.filter(r => Q[r].pid === "${PID}").length === 200 && ALL_REFS.length === 1778 && MOCK_ORDER[0] === "${PID}" && OFFICIAL_2026.join() === "${PID}"`), "its 200 questions join the real-paper pool (1,778) and it heads the paper order");
  check(await ev(`!stemHTML(Q["${PID}#43"]).includes("12 students") && stemHTML(Q["${PID}#43"]).includes("Part of this question is cut off")`), "the Q43 note shown during the test does not give the answer away");

  // ---------- every crop image loads
  // 12 at a time, one retry: a CDN throttles 1,000 parallel requests (the app itself loads crops lazily)
  const bad = await ev(`(async () => {
    const files = ${QS}.flatMap(q => [q.n + "", ...[1, 2, 3, 4].map(k => q.n + "_" + k)]), bad = [];
    const one = (f, n) => new Promise(res => { const im = new Image(); im.onload = () => res(im.naturalWidth > 0); im.onerror = () => res(false); im.src = "img/${PID}/" + f + ".png" + (n ? "?retry" : ""); });
    for (let i = 0; i < files.length; i += 12) await Promise.all(files.slice(i, i + 12).map(async f => { if (!(await one(f, 0)) && !(await one(f, 1))) bad.push(f); }));
    return bad; })()`);
  check(bad.length === 0, `all 1,000 crop images load${bad.length ? ": missing " + bad.slice(0, 5).join(", ") : ""}`);
  const sizes = await ev(`Promise.all(${QS}.slice(0, 20).map(q => new Promise(res => { const im = new Image(); im.onload = () => res(im.naturalWidth === q.stem[0] && im.naturalHeight === q.stem[1]); im.onerror = () => res(false); im.src = "img/${PID}/" + q.n + ".png"; }))).then(r => r.every(Boolean))`);
  check(sizes, "image sizes match the data (first 20 stems)");

  // ---------- home: the paper is highlighted at the top of "Do next"
  check(await ev(`(r => !!r && r.textContent.includes("New: the real 2026 paper · 2 Dec 2026 · Shift 3") && r.textContent.includes("DSSSB answer key ✓") && r.querySelector("button").textContent === "Start")(document.querySelector(".paperrow.official"))`), "home: highlighted row for the real 2026 paper with a Start button");
  check(await ev(`document.querySelector(".card .list .paperrow") === document.querySelector(".paperrow.official")`), "home: it is the first item under Do next");
  check(await ev(`![...document.querySelectorAll(".paperrow b")].some(b => b.textContent === "Full mock: 2 Dec 2026 · Shift 3")`), "home: it is not repeated as the next full mock");
  await shot("o01-home", true);

  // ---------- mocks: first, highlighted, listed once
  await ev(`location.hash = "#/mocks"`); await sleep(500);
  check(await ev(`(c => !!c && c === document.querySelector(".card.paperrow") && c.querySelector(".trust").textContent.includes("The most reliable paper on this site") && c.textContent.includes("DSSSB answer key ✓") && c.querySelector("b").textContent === "2 Dec 2026 · Shift 3")(document.querySelector(".card.official"))`), "mocks: the paper comes first, in a highlighted card with the trust line and badge");
  check(await ev(`[...document.querySelectorAll(".paperrow b")].filter(b => b.textContent === "2 Dec 2026 · Shift 3").length === 1 && document.querySelectorAll(".card.paperrow").length === 12`), "mocks: listed once; 12 cards in all");
  check(await ev(`getComputedStyle(document.querySelector(".card.official")).borderTopWidth === "2px"`), "mocks: the highlight border is drawn");
  await shot("o02-mocks", true);

  // ---------- exam mode from the card's Start button
  await ev(`document.querySelector('.card.official button[onclick*="${PID}"]').click()`); await sleep(300);
  check(await ev(`(t => t.includes("General Awareness (20) → Reasoning (20) → Arithmetic (20) → Hindi (20) → English (20) → Discipline 1 (20)") && t.includes("Discipline 5 (10) → Teaching Methodology (10)"))(document.querySelector(".modal").textContent)`), "the chooser lists the 2026 sections in order");
  await ev(`document.querySelector('.modal input[name=mm][value=cbt]').click()`);
  await clickModal("Start"); await sleep(900);
  check(await ev(`${live}.cbt === true && ${live}.pid === "${PID}" && ${live}.total === 7200 && document.getElementById("palh").textContent === "General Awareness"`), "exam mode starts with General Awareness and a 120-minute clock");
  check(await ev(`(im => im && im.getAttribute("src") === "img/${PID}/1.png" && +im.getAttribute("width") === Math.round(${QS}[0].stem[0] * 0.72))(document.querySelector("#qbox .qpaper img"))`), "Q1 is the sheet's crop, drawn at the paper's own scale");
  check(await ev(`document.querySelectorAll("#qbox .opt img").length === 4 && [...document.querySelectorAll("#qbox .opt img")].every((im, k) => +im.getAttribute("width") === Math.round(${QS}[0].opts[k][0] * 0.72))`), "its 4 options are crops at the same scale");
  check(await ev(`!document.getElementById("qbox").textContent.includes("DSSSB answer key ✓")`), "during the test no source badge is shown, as in the real exam");
  await shot("o03-exam");

  // answer as a candidate would: 7 right, 2 wrong, 1 left out of every 10 → 140 − 40 × 0.25 = 130
  await ev(`(() => { const a = ${live}; a.refs.forEach((r, i) => { const k = Q[r].key; if (i % 10 < 7) a.answers[r] = k; else if (i % 10 < 9) a.answers[r] = k % 4 + 1; a.visited[r] = true; }); save(); route(); })()`); await sleep(600);
  for (let s = 0; s < 10; s++) {
    if (s === 2) { // Arithmetic is open: Q43 shows its note
      await ev(`document.querySelector('#palg [data-i="42"]').click()`); await sleep(200);
      check(await ev(`document.querySelector("#qbox .note")?.textContent.includes("Part of this question is cut off")`), "Q43 shows the cut-off note during the test");
      await shot("o04-q43");
    }
    await ev(`document.getElementById("sub").click()`); await sleep(150); await clickModal("Submit section"); await sleep(220);
  }
  check(await ev(`document.getElementById("palh").textContent === "Teaching Methodology" && document.getElementById("sub").textContent === "Submit test"`), "the last section is Teaching Methodology");
  await ev(`document.getElementById("sub").click()`); await sleep(250); await clickModal("Submit"); await sleep(800);
  check(await ev(`location.hash.startsWith("#/result/") && parseFloat(document.querySelector(".stat .v").textContent) === 130`), "result: net 130 = 140 right − 40 wrong × 0.25 against the official key");
  await shot("o05-result", true);
  const rid = await ev(`location.hash.split("/")[2]`);
  await ev(`location.hash = "#/review/${rid}/all/1"`); await sleep(600);
  check(await ev(`(t => t.includes("DSSSB answer key ✓") && t.includes("QID 4410092477432"))(document.getElementById("qbox").textContent)`), "review shows the DSSSB badge and the Question ID");
  await ev(`location.hash = "#/review/${rid}/all/43"`); await sleep(600);
  check(await ev(`(t => t.includes("Part of this question is cut off") && t.includes("12 students"))(document.body.textContent) && !!document.querySelector(".exbox")`), "review of Q43 shows the note and the explanation");
  await shot("o06-review-q43");

  // ---------- the mocks card now shows the attempt; Exam facts and Practice know the paper
  await ev(`location.hash = "#/mocks"`); await sleep(400);
  check(await ev(`document.querySelector(".card.official").textContent.includes("best 130/200") && !!document.querySelector('.card.official a[href="#/result/${rid}"]')`), "mocks: the highlighted card shows the best score and the attempt");
  await ev(`location.hash = "#/facts"`); await sleep(400);
  check(await ev(`(t => t.includes("Confirmed by DSSSB's answer-key sheet for 2 Dec 2026, Shift 3") && t.includes("DSSSB's answer-key sheet for 2 Dec 2026, Shift 3 (from DSSSB's exam portal)") && t.includes("2 Dec 2026 · Shift 3"))(document.body.textContent)`), "Exam facts: the 2026 section order is confirmed, the sheet is a listed source, the paper is in the bank table");
  await ev(`location.hash = "#/practice"`); await sleep(400);
  check(await ev(`document.querySelector('[data-p="${PID}"]')?.checked === true`), "Practice: the paper is listed and selected by default");

  // ---------- phone
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await ev(`location.hash = "#/mocks"`); await sleep(500);
  check(!(await ev(`document.documentElement.scrollWidth > innerWidth + 1`)), "phone: the mocks page does not overflow");
  await shot("o07-mocks-mobile");
  await ev(`startMock("${PID}")`); await sleep(800);
  for (const i of [50, 95]) { // the chart question and an English passage question: the widest crops
    await ev(`(() => { const a = ${live}; a.cur = ${i}; save(); route(); })()`); await sleep(500);
    check(!(await ev(`document.documentElement.scrollWidth > innerWidth + 1`)) && await ev(`(im => im.getBoundingClientRect().width <= innerWidth)(document.querySelector("#qbox .qpaper img"))`), `phone: Q${i + 1} fits the screen`);
  }
  await shot("o08-exam-mobile");
  await send("Emulation.clearDeviceMetricsOverride");
} catch (e) {
  console.log("FAIL exception: " + e.message); process.exitCode = 1;
} finally {
  console.log("page exceptions:", errors.length ? errors : "none");
  console.log("console errors:", logs.length ? logs.slice(0, 10) : "none");
  console.log("failed requests:", netFails.length ? netFails.slice(0, 10) : "none");
  if (errors.length || netFails.length) process.exitCode = 1;
  try { ws?.close(); } catch {}
  chrome.kill();
}
