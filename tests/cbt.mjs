// Exam mode (CBT) of the full mocks: sections open one at a time in the paper's order, a submitted
// section is locked for good, one clock runs for the whole paper and can be paused. Also checks the mode chooser.
//   node cbt.mjs <index.html path or http URL> <shot dir> <profile dir>
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const CHROME = process.env.CHROME || { win32: "C:/Program Files/Google/Chrome/Application/chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }[process.platform] || "google-chrome";
const APP = process.argv[2], OUT = process.argv[3], PROFILE = process.argv[4];
rmSync(PROFILE, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const url = /^https?:/.test(APP) ? APP : "file:///" + APP.replace(/\\/g, "/");
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9335", `--user-data-dir=${PROFILE}`,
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
const toastHas = s => ev(`[...document.querySelectorAll(".toast")].some(t => t.textContent.includes(${JSON.stringify(s)}))`);
const qnum = () => ev(`+document.querySelector("#qbox .qhead b").textContent.replace("Question ", "")`);
const live = `S.attempts[LIVE.id]`;
const stored = `JSON.parse(localStorage.getItem("tgtcs41.v1")).attempts[LIVE.id]`;

try {
  for (let i = 0; i < 50 && !ws; i++) {
    try { const t = (await (await fetch("http://127.0.0.1:9335/json")).json()).find(x => x.type === "page"); if (t) ws = new WebSocket(t.webSocketDebuggerUrl); } catch {}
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
  await send("Page.navigate", { url: url + "#/mocks" }); await sleep(1500);

  // ---------- the Start button opens the instructions screen with the two modes
  check(await ev(`document.body.textContent.includes("exam mode") && document.body.textContent.includes("practice mode")`), "mocks page explains the two modes");
  await ev(`document.querySelector('.paperrow button[onclick*="2025-09-12-s1"]').click()`); await sleep(300);
  check(await ev(`!!document.querySelector('.modal input[name=mm][value=cbt]:checked')`), "chooser opens with exam mode selected by default");
  check(await ev(`(t => t.includes("Reasoning (20) → General Awareness (20) → Arithmetic (20) → English (20) → Hindi (20) → Discipline 1 (20)") && t.includes("Discipline 5 (10) → Teaching Methodology (10)"))(document.querySelector(".modal").textContent)`), "chooser lists the paper's 11 sections in order with their sizes");
  await shot("c01-chooser");
  await clickModal("Cancel"); await sleep(200);
  check(await ev(`!Object.values(S.attempts).length && location.hash === "#/mocks"`), "Cancel starts nothing");
  await ev(`document.querySelector('.paperrow button[onclick*="2025-09-12-s1"]').click()`); await sleep(300);
  await clickModal("Start"); await sleep(900);

  // ---------- section 1 is the only open section
  check(await ev(`location.hash.startsWith("#/exam/") && ${live}.cbt === true && ${live}.sec === 0`), "exam mode starts on section 1");
  check(await ev(`document.querySelectorAll("#palg button").length === 20 && document.querySelector("#palg button").textContent === "1" && document.querySelector("#palg button:last-child").textContent === "20"`), "palette shows only section 1 (Q1–20)");
  check(await ev(`(b => b.length === 11 && b[0].className === "on" && [...b].slice(1).every(x => x.className === "later" && x.getAttribute("aria-disabled") === "true"))(document.querySelectorAll("#tabsec button"))`), "tabs: Reasoning open, the other 10 sections waiting");
  check(await ev(`document.getElementById("pz")?.textContent === "Pause" && document.getElementById("sub").textContent === "Submit section" && document.getElementById("sub2").textContent === "Submit section"`), "Pause is there; both submit buttons say Submit section");
  check(await ev(`document.getElementById("mode").textContent.includes("exam mode · section 1 of 11") && document.getElementById("palh").textContent === "Reasoning"`), "header and palette name the open section");
  check(await ev(`document.getElementById("prev").disabled`), "Previous is disabled on the section's first question");
  await shot("c02-section1");

  // ---------- Pause stops the one clock and hides the question; Resume starts it again
  await ev(`document.getElementById("pz").click()`);
  const t0 = await ev(`${live}.remaining`); await sleep(2300);
  check(await ev(`${live}.remaining === ${t0} && document.getElementById("tm").textContent.startsWith("⏸") && document.getElementById("pz").textContent === "Resume" && document.getElementById("qbox").style.filter.includes("blur")`), "Pause stops the clock and hides the question");
  await shot("c02b-paused");
  await ev(`document.getElementById("pz").click()`); await sleep(2300);
  check(await ev(`${live}.remaining < ${t0} && !document.getElementById("tm").textContent.startsWith("⏸") && document.getElementById("pz").textContent === "Pause" && !document.getElementById("qbox").style.filter`), "Resume starts the clock again");

  // answer Q1 and Q2 correctly, mark Q3 without answering, walk to the end of the section
  const k1 = await ev(`Q[${live}.refs[0]].key`), k2 = await ev(`Q[${live}.refs[1]].key`);
  await ev(`document.querySelector('.opt[data-k="${k1}"]').click()`); await ev(`document.getElementById("next").click()`); await sleep(60);
  await ev(`document.querySelector('.opt[data-k="${k2}"]').click()`); await ev(`document.getElementById("next").click()`); await sleep(60);
  await ev(`document.getElementById("mark").click()`); await sleep(60);
  for (let i = 0; i < 20; i++) { await ev(`document.getElementById("next").click()`); await sleep(30); }
  check(await qnum() === 20, "Save & next stops at Q20, the section's last question");
  check(await ev(`document.getElementById("next").textContent === "Save"`) && await toastHas("last question of Reasoning"), "on Q20 the button reads Save and points to Submit section");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight" }); await sleep(100);
  check(await qnum() === 20, "→ key does not leave the section");
  await ev(`document.querySelectorAll("#tabsec button")[1].click()`); await sleep(150);
  check(await qnum() === 20 && await toastHas("open in order"), "a later section's tab does not open it");
  await ev(`document.querySelector('#palg [data-i="0"]').click()`); await sleep(150);
  check(await qnum() === 1, "the palette jumps anywhere inside the open section");

  // ---------- submitting the section asks first, with its own summary
  await ev(`document.getElementById("sub").click()`); await sleep(250);
  const sum = await ev(`[...document.querySelectorAll(".modal tr")].map(r => [...r.cells].map(c => c.textContent.trim().replace(/\\s+/g, " ")).join(" "))`);
  check(await ev(`document.querySelector(".modal h2").textContent === "Submit Reasoning?"`) && sum.join("|") === "Answered 2|Answered & marked for review (counted) 0|Marked for review, not answered 1|Not answered 17|Not visited 0", "section summary counts section 1 only: " + sum.join(" | "));
  await clickModal("Keep working"); await sleep(200);
  check(await ev(`${live}.sec === 0 && !document.querySelector(".modal-bg")`), "Keep working leaves the section open");
  await ev(`document.getElementById("sub2").click()`); await sleep(250);
  await clickModal("Submit section"); await sleep(400);
  check(await ev(`${live}.sec === 1 && ${stored}.sec === 1`), "Submit section locks section 1 and saves it");
  check(await qnum() === 21 && await ev(`document.querySelectorAll("#palg button").length === 20 && !document.querySelector('#palg [data-i="0"]') && document.querySelector("#palg button").textContent === "21"`), "General Awareness opens at Q21; Q1–20 are gone from the palette");
  check(await ev(`(b => b[0].className === "locked" && !!b[0].querySelector("svg") && b[1].className === "on" && b[2].className === "later")(document.querySelectorAll("#tabsec button"))`), "Reasoning tab shows a lock, GA is open");
  check(await toastHas("Reasoning is submitted and locked"), "toast confirms the lock");
  await shot("c03-section2");
  // pausing doesn't loosen the lock
  await ev(`document.getElementById("pz").click()`); await sleep(100);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowLeft" }); await sleep(100);
  await ev(`document.querySelectorAll("#tabsec button")[0].click()`); await sleep(150);
  check(await qnum() === 21 && await ev(`${live}.sec === 1 && document.getElementById("pz").textContent === "Resume"`), "while paused, the locked section stays locked");
  await ev(`document.getElementById("pz").click()`); await sleep(100);

  // ---------- no way back
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowLeft" }); await sleep(100);
  check(await qnum() === 21 && await ev(`document.getElementById("prev").disabled`), "← key and Previous stop at Q21");
  await sleep(3400); // let the earlier toasts go, so the next check sees only this click's message
  await ev(`document.querySelectorAll("#tabsec button")[0].click()`); await sleep(150);
  check(await qnum() === 21 && await toastHas("Reasoning is submitted and locked"), "the locked tab does not reopen Reasoning");
  await send("Page.reload"); await sleep(1500);
  check(await ev(`location.hash.startsWith("#/exam/") && ${live}.sec === 1 && document.querySelector("#tabsec button").className === "locked" && document.querySelector("#palg button").textContent === "21"`), "after a reload the test resumes in section 2 with section 1 locked");
  check(await ev(`${live}.answers[${live}.refs[0]] === ${k1} && ${live}.answers[${live}.refs[1]] === ${k2} && ${live}.marked[${live}.refs[2]] === true`), "section 1 answers and marks survive the lock and the reload");
  await ev(`(() => { const a = ${live}; a.cur = 5; save(); })()`); await send("Page.reload"); await sleep(1500);
  check(await qnum() === 21, "a saved position inside a locked section is moved to the open section");

  // ---------- through every section to the last
  for (let s = 1; s < 10; s++) { await ev(`document.getElementById("sub").click()`); await sleep(150); await clickModal("Submit section"); await sleep(200); }
  check(await ev(`${live}.sec === 10 && document.getElementById("palh").textContent === "Teaching Methodology" && document.querySelectorAll("#palg button").length === 10 && document.querySelector("#palg button").textContent === "191"`), "the last section is Teaching Methodology, Q191–200");
  check(await ev(`document.getElementById("sub").textContent === "Submit test" && [...document.querySelectorAll("#tabsec button")].filter(b => b.className === "locked").length === 10`), "10 sections locked; the button now says Submit test");
  await ev(`document.getElementById("sub").click()`); await sleep(250);
  check(await ev(`document.querySelector(".modal").textContent.includes("This is the last section") && document.querySelector(".modal h2").textContent === "Submit the test?"`), "final submit asks once more");
  await clickModal("Submit"); await sleep(700);
  check(await ev(`location.hash.startsWith("#/result/") && parseFloat(document.querySelector(".stat .v").textContent) === 2`), "result: net 2 for the two right answers");
  check(await ev(`document.body.textContent.includes("Full mock in exam mode")`), "result says it was taken in exam mode");
  await shot("c04-result", true);
  const mid = await ev(`location.hash.split("/")[2]`);
  await ev(`location.hash = "#/review/${mid}/all"`); await sleep(500);
  check(await ev(`document.querySelectorAll("#palg button").length === 200`), "review after the test shows all 200 questions");
  await ev(`location.hash = "#/history"`); await sleep(400);
  check(await ev(`[...document.querySelectorAll("tbody tr")].some(tr => tr.textContent.includes("Full mock · exam mode"))`), "history labels the attempt exam mode");
  await ev(`location.hash = "#/mocks"`); await sleep(300);
  check(await ev(`document.querySelector('.paperrow a[href="#/result/${mid}"]')?.textContent.includes("exam mode")`), "mock list marks the past attempt as exam mode");

  // ---------- practice mode from the same chooser is the free-navigation mock; the choice is remembered
  await ev(`document.querySelector('.paperrow button[onclick*="2023-06-24-s3"]').click()`); await sleep(300);
  await ev(`document.querySelector('.modal input[value=free]').click()`); await clickModal("Start"); await sleep(1000);
  check(await ev(`!${live}.cbt && document.querySelectorAll("#palg button").length === 200 && !!document.getElementById("pz") && document.getElementById("sub").textContent === "Submit test" && !document.getElementById("sub2")`), "practice mode: all 200 open, Pause, Submit test");
  await ev(`document.querySelector('#palg [data-i="150"]').click()`); await sleep(200);
  check(await qnum() === 151, "practice mode jumps across sections");
  check(await ev(`S.settings.mockMode === "free"`), "the chosen mode is remembered");
  await ev(`location.hash = "#/mocks"`); await sleep(300);
  await ev(`document.querySelector('.paperrow button[onclick*="2023-06-24-s3"]').click()`); await sleep(300);
  check(await ev(`!!document.querySelector('.modal input[value=free]:checked')`), "chooser preselects the last mode");
  await ev(`document.querySelector('.modal input[value=cbt]').click()`); await clickModal("Start"); await sleep(1000);

  // ---------- the clock runs out while the Submit section question is open: one submit, no stray dialog
  const r0 = await ev(`${live}.refs[0]`), k0 = await ev(`Q[${live}.refs[0]].key`);
  const c0 = await ev(`S.qs["${r0}"]?.c || 0`);
  await ev(`document.querySelector('.opt[data-k="${k0}"]').click()`); await sleep(100);
  await ev(`document.getElementById("sub").click()`); await sleep(250);
  await ev(`${live}.remaining = 2`); await sleep(3300);
  check(await ev(`location.hash.startsWith("#/result/") && !document.querySelector(".modal-bg")`), "time up: the test is submitted and the open dialog closes");
  check(await ev(`S.qs["${r0}"].c === ${c0 + 1}`), "the answer is counted once");

  // ---------- phone + dark mode
  await ev(`document.querySelector('a[href="#/mocks"]').click()`); await sleep(300);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
  await ev(`document.querySelector('.paperrow button[onclick*="2023-06-25-s1"]').click()`); await sleep(300);
  check(await ev(`(m => m.getBoundingClientRect().top >= 0 && m.getBoundingClientRect().bottom <= innerHeight)(document.querySelector(".modal"))`), "phone: the chooser fits on screen");
  await shot("c05-chooser-mobile");
  await clickModal("Start"); await sleep(1000);
  for (let s = 0; s < 4; s++) { await ev(`document.getElementById("sub").click()`); await sleep(150); await clickModal("Submit section"); await sleep(250); }
  check(!(await ev(`document.documentElement.scrollWidth > innerWidth + 1`)), "phone: no horizontal overflow in exam mode");
  check(await ev(`(bar => { const on = bar.querySelector("button.on").getBoundingClientRect(), b = bar.getBoundingClientRect(); return on.left >= b.left - 1 && on.right <= b.right + 1; })(document.getElementById("tabsec"))`), "phone: the open section's tab is scrolled into view");
  await shot("c06-exam-mobile");
  await ev(`document.getElementById("pal").click()`); await sleep(200);
  await shot("c07-palette-mobile");
  await ev(`document.getElementById("pal").click()`);
  await send("Emulation.clearDeviceMetricsOverride"); await sleep(200);
  await ev(`S.settings.theme = "dark"; save(); applyTheme(); route()`); await sleep(700);
  await shot("c08-exam-dark");
  await ev(`S.settings.theme = "light"; save(); applyTheme(); route()`); await sleep(700);
  await shot("c09-exam-light");
  await ev(`location.hash = "#/facts"`); await sleep(300);
  check(await ev(`document.body.textContent.includes("Navigation (2026)") && document.body.textContent.includes("page 2 of the e-admit card")`), "Exam facts describe the 2026 section lock and its source");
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
