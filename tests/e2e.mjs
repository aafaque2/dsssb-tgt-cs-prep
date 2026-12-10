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
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9333", `--user-data-dir=${PROFILE}`,
  "--window-size=1366,900", "--allow-file-access-from-files", "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });

let ws, id = 0; const pending = new Map(); const errors = []; const logs = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch("http://127.0.0.1:9333/json"); const t = (await r.json()).find(x => x.type === "page"); if (t) return t.webSocketDebuggerUrl; } catch {}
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
  await send("Page.navigate", { url: url + "#/home" }); await sleep(1500);

  // ---------- home
  check(await ev(`/days? to your exam|Exam day|Prepare for DSSSB TGT Computer Science/.test(document.querySelector("h1").textContent)`), "home renders (landing view, or the countdown when a date is set)");
  check(await ev(`window.DSSSB_DATA.papers.length === 12 && DSSSB_DATA.papers.filter(p => p.kind === "crop" || p.kind === "text").length === 9`), "12 papers loaded (9 real, including the 2026 answer-key paper, + 3 more for 2026)");
  check(await ev(`["sample-1", "sample-2"].every(id => DSSSB_DATA.questions[id].length === 200 && PMAP[id].sections.map(s => s.name).join() === "General Awareness,Reasoning,Arithmetic,Hindi,English,Discipline 1,Discipline 2,Discipline 3,Discipline 4,Discipline 5,Teaching Methodology")`), "two 200-question sample papers in the 2026 section order");
  check(await ev(`DSSSB_DATA.questions["2026-recalled"].every(q => q.rep && (q.how === "r" || q.how === "t") && q.ex) && DSSSB_DATA.questions["2026-recalled"].length > 150`), "every recalled 2026 question names its shift and has an explanation");
  check(await ev(`ALL_REFS.every(r => isReal(Q[r].pid))`), "drills and PYQ counts use the real papers only");
  check(await ev(`mockSecs(PMAP["2026-recalled"]) === Math.round(PMAP["2026-recalled"].count * 36 / 60) * 60 && mockSecs(PMAP["sample-1"]) === 7200`), "mock time is 36 s a question (120 min for 200)");
  await shot("01-home", true);

  // ---------- mocks list
  await ev(`location.hash = "#/mocks"`); await sleep(400);
  check(await ev(`document.querySelectorAll(".paperrow").length === 12 && /2026/.test(document.querySelector(".paperrow b").textContent)`), "mocks list shows the 4 papers for 2026 first, then the 8 earlier real papers");

  // ---------- full mock on an official-crop paper
  await ev(`startMock("2023-06-25-s2")`); await sleep(1200);
  check(await ev(`!!document.querySelector("#qbox .qpaper img")`), "exam shows question image");
  const imgOk = await ev(`new Promise(r => setTimeout(() => r([...document.querySelectorAll("#qbox img")].every(i => i.complete && i.naturalWidth > 0)), 800))`);
  check(imgOk, "stem + option images load");
  check(await ev(`document.querySelectorAll("#palg button").length === 200`), "palette has 200 buttons");
  check(await ev(`document.querySelectorAll("#tabsec button").length === 11`), "11 section tabs");
  await shot("02-exam");
  // answer Q1 with option 1 (official key for Q5 is 1; answer some right and some wrong)
  const keys = await ev(`Object.values(S.attempts).find(a=>a.kind==="mock" && !a.submitted).refs.slice(0,10).map(r => Q[r].key)`);
  for (let i = 0; i < 10; i++) {
    const pick = i < 6 ? keys[i] : (keys[i] % 4) + 1;               // 6 right, 4 wrong
    await ev(`document.querySelector('.opt[data-k="${pick}"]').click()`);
    if (i === 2) await ev(`document.getElementById("mark").click()`); // mark Q3 (moves to next)
    else await ev(`document.getElementById("next").click()`);
    await sleep(80);
  }
  check(await ev(`document.querySelectorAll("#palg button.ans").length + document.querySelectorAll("#palg button.amk").length === 10`), "10 answered in palette");
  check(await ev(`document.querySelectorAll("#palg button.amk").length === 1`), "1 answered+marked");
  // keyboard: press 2 on Q11 then ArrowRight
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "2", text: "2" }); await sleep(80);
  check(await ev(`document.querySelector('.opt.sel')?.dataset.k === "2"`), "keyboard 2 selects option 2");
  await ev(`document.querySelector('[data-i="100"]').click()`); await sleep(200);
  check(await ev(`document.querySelector("#tabsec button.on").textContent === "Discipline 1"`), "palette jump to Q101 activates Discipline 1 tab");
  // timer persisted
  await sleep(2200);
  check(await ev(`(()=>{const a=Object.values(JSON.parse(localStorage.getItem("tgtcs41.v1")).attempts).find(a=>!a.submitted); return a.remaining < 7200})()`), "timer counts down and is saved");
  // reload resumes
  await send("Page.reload"); await sleep(1500);
  check(await ev(`location.hash.startsWith("#/exam/") && document.querySelectorAll("#palg button.ans, #palg button.amk").length >= 10`), "reload resumes the mock with answers");
  // submit
  const k11 = await ev(`Q[Object.values(S.attempts).find(a=>a.kind==="mock" && !a.submitted).refs[10]].key`);
  const expected = k11 === 2 ? 7 - 4 * 0.25 : 6 - 5 * 0.25;
  await ev(`document.getElementById("sub").click()`); await sleep(300);
  await ev(`[...document.querySelectorAll(".modal button")].find(b=>b.textContent==="Submit").click()`); await sleep(800);
  check(await ev(`location.hash.startsWith("#/result/")`), "submit goes to result");
  const net = await ev(`document.querySelector(".stat .v").textContent`);
  check(parseFloat(net) === expected, `net score ${net} equals expected ${expected} (keyboard answer survived reload)`);
  check(await ev(`document.body.textContent.includes("Qualifying check")`), "qualifying check shown");
  await shot("03-result", true);
  // review wrong
  await ev(`document.querySelector('a[href$="/wrong"]').click()`); await sleep(500);
  check(await ev(`document.querySelectorAll(".opt.right").length === 1 && document.querySelectorAll(".opt.wrong").length === 1`), "review shows chosen wrong + correct");
  await shot("04-review");
  // review keeps the exam's question palette + section tabs
  const nWrong = k11 === 2 ? 4 : 5;
  check(await ev(`document.querySelectorAll("#palg button").length === 200 && document.querySelectorAll("#tabsec button").length === 11`), "review shows the 200-number palette and 11 section tabs");
  check(await ev(`document.querySelectorAll("#palg button.w").length === ${nWrong} && document.querySelectorAll("#palg button.r").length === ${11 - nWrong} && document.querySelectorAll("#palg button.mkd").length === 1`), "review palette colours right / wrong and dots the marked question");
  check(await ev(`document.querySelectorAll("#palg button:not(.dim)").length === ${nWrong}`), "Wrong filter fades every other number");
  await ev(`document.querySelector('#palg [data-i="149"]').click()`); await sleep(300);
  check(await ev(`document.querySelector("#qbox .qhead b").textContent === "Question 150" && location.hash.endsWith("/wrong/150") && document.querySelector("#qbox .actions").textContent.includes("Not in")`), "palette jumps to Q150 outside the filter");
  await ev(`[...document.querySelectorAll("#tabsec button")].find(b => b.textContent === "Teaching Methodology").click()`); await sleep(300);
  check(await ev(`document.querySelector("#qbox .qhead b").textContent === "Question 191" && document.querySelector("#tabsec button.on").textContent === "Teaching Methodology"`), "section tab jumps to Q191");
  await send("Page.reload"); await sleep(1500);
  check(await ev(`location.hash.includes("/review/") && document.querySelector("#qbox .qhead b").textContent === "Question 191"`), "reload stays on the same review question");
  await ev(`document.querySelector('#rf [data-f="all"]').click()`); await sleep(200);
  await ev(`document.getElementById("nx").click()`); await sleep(200);
  check(await ev(`document.querySelector("#qbox .qhead b").textContent === "Question 192"`), "All filter keeps the position; Next goes to Q192");
  await shot("04b-review-palette");

  // ---------- drill on text paper (2025) with instant feedback + Hindi toggle
  await ev(`startDrill(ALL_REFS.filter(r=>Q[r].pid==="2025-09-12-s1" && Q[r].sec==="Discipline 2").slice(0,5), false, "Test drill")`); await sleep(700);
  check(await ev(`!!document.querySelector("#qbox .qhtml")`), "text question renders as HTML");
  const k = await ev(`Q[Object.values(S.attempts).find(a=>a.kind==="drill"&&!a.submitted).refs[0]].key`);
  await ev(`document.querySelector('.opt[data-k="${k}"]').click()`); await sleep(200);
  check(await ev(`document.querySelector(".expl")?.textContent.includes("Correct")`), "instant feedback shows Correct");
  check(await ev(`document.querySelectorAll(".opt[disabled]").length === 4`), "options locked after answering");
  await shot("05-drill-feedback");
  const hasHi = await ev(`!!document.getElementById("lang")`);
  if (hasHi) { await ev(`document.getElementById("lang").click()`); await sleep(200); check(await ev(`/[\\u0900-\\u097F]/.test(document.querySelector("#qbox .qpaper").textContent)`), "Hindi toggle shows Devanagari"); }
  // finish drill
  await ev(`document.getElementById("sub").click()`); await sleep(300);
  await ev(`[...document.querySelectorAll(".modal button")].find(b=>b.textContent==="Finish").click()`); await sleep(500);
  check(await ev(`location.hash.startsWith("#/result/")`), "drill finishes to result");

  // ---------- mistakes, practice, facts, settings, home again
  await ev(`location.hash = "#/mistakes"`); await sleep(300);
  check(await ev(`document.body.textContent.includes("Re-attempt all")`), "mistakes list populated");
  await ev(`location.hash = "#/practice"`); await sleep(300);
  check(await ev(`/\\d+ questions match/.test(document.body.textContent)`), "practice builder renders");
  await ev(`document.querySelector('input[name=mode][value=topics]').click()`); await sleep(300);
  check(await ev(`document.querySelectorAll('[data-t]').length >= 15`), "topic checkboxes shown");
  await ev(`[...document.querySelectorAll('[data-t]')].find(c => c.dataset.t === "Operating systems & Linux").click()`); await sleep(300);
  const osCount = await ev(`parseInt(document.getElementById("pn").textContent)`);
  check(osCount > 20, "OS topic pool has questions: " + osCount);
  await ev(`(() => { const i = document.getElementById("pq"); i.value = "scheduling"; i.dispatchEvent(new Event("input")); })()`); await sleep(200);
  const sem = await ev(`parseInt(document.getElementById("pn").textContent)`);
  check(sem >= 1 && sem < osCount, "search narrows to scheduling questions: " + sem);
  await shot("06-practice", true);
  await ev(`document.getElementById("go").click()`); await sleep(600);
  check(await ev(`document.querySelector("#qbox .pill.purple")?.textContent === "Operating systems & Linux"`), "drill question shows topic pill");
  await ev(`document.getElementById("sub").click()`); await sleep(300);
  await ev(`[...document.querySelectorAll(".modal button")].find(b=>b.textContent==="Finish").click()`); await sleep(400);
  await ev(`location.hash = "#/practice"`); await sleep(300);
  await ev(`(() => { const i = document.getElementById("pq"); i.value = ""; i.dispatchEvent(new Event("input")); })()`);
  await ev(`location.hash = "#/facts"`); await sleep(300);
  check(await ev(`document.body.textContent.includes("03/2026") && document.body.textContent.includes("128.04")`), "facts page renders");
  check(await ev(`document.body.textContent.includes("topic mix")`), "facts shows Section B topic mix");
  await shot("10-facts", true);
  await ev(`location.hash = "#/settings"`); await sleep(300);
  check(await ev(`!!document.getElementById("ex")`), "settings renders");
  await ev(`location.hash = "#/home"`); await sleep(400);
  check(await ev(`document.body.textContent.includes("Mock history")`), "home shows mock history");
  await shot("07-home-after", true);

  // ---------- history: every finished attempt is kept, can be reopened and deleted
  await ev(`location.hash = "#/mocks"`); await sleep(300);
  check(await ev(`!!document.querySelector('.paperrow a[href^="#/result/"]')`), "mock list links to the paper's past results");
  await ev(`location.hash = "#/history"`); await sleep(400);
  const nDone = await ev(`Object.values(S.attempts).filter(a => a.submitted).length`);
  check(nDone >= 3 && await ev(`document.querySelectorAll("tbody input[data-sel]").length === ${nDone} && document.querySelector("#tabs a.on")?.dataset.t === "history"`), `history lists all ${nDone} finished attempts`);
  await shot("16-history", true);
  await ev(`[...document.querySelectorAll("tbody tr")].find(tr => tr.textContent.includes("Full mock")).querySelector('a[href^="#/result/"]').click()`); await sleep(500);
  check(parseFloat(await ev(`document.querySelector(".stat .v").textContent`)) === expected && await ev(`document.body.textContent.includes("Qualifying check")`), "result reopened from history is the same as at submit");
  const tdId = await ev(`Object.values(S.attempts).find(a => a.title === "Test drill").id`);
  const tdRef = await ev(`S.attempts["${tdId}"].refs[0]`);
  check(await ev(`S.qs["${tdRef}"]?.c === 1`), "the drill's answer is counted in accuracy");
  await ev(`location.hash = "#/history"`); await sleep(300);
  await ev(`document.querySelector('[data-del="${tdId}"]').click()`); await sleep(300);
  check(await ev(`!!document.getElementById("forget")`), "delete dialog offers to take the answers out of the stats");
  await ev(`document.getElementById("forget").click()`);
  await ev(`[...document.querySelectorAll(".modal button")].find(b => b.textContent === "Delete").click()`); await sleep(400);
  check(await ev(`!S.attempts["${tdId}"] && !S.qs["${tdRef}"] && !JSON.parse(localStorage.getItem("tgtcs41.v1")).attempts["${tdId}"]`), "deleted attempt and its counted answer are gone, also from storage");
  await ev(`document.querySelector('[data-k="drill"]').click()`); await sleep(200);
  const nDrills = await ev(`document.querySelectorAll("tbody input[data-sel]").length`);
  await ev(`document.getElementById("selall").click()`); await sleep(200);
  check(nDrills >= 1 && await ev(`document.getElementById("delsel").textContent.includes("(${nDrills})")`), `select all ticks the ${nDrills} drills`);
  await ev(`document.getElementById("delsel").click()`); await sleep(300);
  await ev(`[...document.querySelectorAll(".modal button")].find(b => b.textContent.startsWith("Delete")).click()`); await sleep(400);
  check(await ev(`!Object.values(S.attempts).some(a => a.kind === "drill" && a.submitted) && Object.values(S.attempts).some(a => a.kind === "mock" && a.submitted)`), "bulk delete removed the drills and kept the mock");

  // ---------- explanations for every official-key question
  check(await ev(`ALL_REFS.filter(r => PMAP[Q[r].pid].kind === "crop" && PMAP[Q[r].pid].year < 2026 && Q[r].ex).length === 800`), "all 800 official-key questions of 2023–24 carry an explanation");
  check(await ev(`ALL_REFS.filter(r => Q[r].kw && PMAP[Q[r].pid].kind === "crop").length === 18`), "18 explanations flag a disputed key");
  await ev(`startDrill(["2023-06-25-s2#41"], false, "Explanation test")`); await sleep(700);
  await ev(`document.querySelector('.opt[data-k="' + Q["2023-06-25-s2#41"].key + '"]').click()`); await sleep(300);
  check(await ev(`(document.querySelector(".exbox")?.textContent || "").includes("13½") && !document.querySelector(".exbox.kw")`), "drill feedback shows the explanation");
  await ev(`startDrill(["2023-06-25-s2#100"], false, "Disputed key test")`); await sleep(700);
  await ev(`document.querySelector('.opt[data-k="1"]').click()`); await sleep(300);
  check(await ev(`!!document.querySelector(".exbox.kw") && document.querySelector(".exhead").textContent.includes("key disputed")`), "disputed-key explanation is flagged");
  await ev(`document.querySelector(".exbox").scrollIntoView({ block: "center" })`); await sleep(200);
  await shot("11-expl-disputed");

  // ---------- cheat sheets
  await ev(`location.hash = "#/sheets"`); await sleep(500);
  check(await ev(`document.querySelectorAll("table.t tbody tr").length === 21`), "cheat-sheet index lists 21 sheets");
  check(await ev(`document.querySelector("#tabs a.on")?.dataset.t === "sheets"`), "cheat-sheets tab highlighted");
  const incomplete = await ev(`SHEETS.filter(s => !(s.must && s.probable && s.later && s.freq) || sheetPool(s).length < 10).map(s => s.id + ":" + sheetPool(s).length)`);
  check(incomplete.length === 0, "every sheet has 3 blocks and >= 10 drill questions " + JSON.stringify(incomplete));
  await shot("12-sheets-index", true);
  await ev(`location.hash = "#/sheet/networks"`); await sleep(500);
  check(await ev(`document.querySelectorAll(".sheet .sblk").length === 3 && document.querySelector("#tabs a.on")?.dataset.t === "sheets"`), "sheet page shows its 3 blocks");
  await shot("13-sheet-networks", true);
  await ev(`document.getElementById("sd").click()`); await sleep(700);
  check(await ev(`location.hash.startsWith("#/exam/") && document.querySelector("#qbox .pill.purple")?.textContent === "Networks & security"`), "sheet drill starts that topic's questions");
  await ev(`location.hash = "#/sheet/hindi"`); await sleep(400);
  check(await ev(`/[\\u0900-\\u097F]/.test(document.querySelector(".sheet").textContent)`), "Hindi sheet renders Devanagari");
  await ev(`location.hash = "#/sheet/must"`); await sleep(600);
  check(await ev(`document.querySelectorAll("article.sheet").length === 13`), "print view holds the 13 must-do sheets");
  await send("Emulation.setEmulatedMedia", { media: "print" }); await sleep(300);
  check(await ev(`getComputedStyle(document.querySelector("header.top")).display === "none" && getComputedStyle(document.querySelector(".noprint")).display === "none"`), "print media hides header and buttons");
  await shot("14-sheets-print");
  await send("Emulation.setEmulatedMedia", { media: "" });

  // ---------- comprehension passages + restored underlines on the transcribed papers
  check(await ev(`ALL_REFS.filter(r => Q[r].pg != null).length === 35 && ["2025-09-12-s1","2021-08-01-s2","2021-08-07-s1","2021-08-07-s2"].every(p => PMAP[p].passages.length === 2)`), "40 passage questions (35 unique) point at their paper's 2 passages");
  await ev(`startDrill(["2025-09-12-s1#76", "2025-09-12-s1#66"], false, "Passage test")`); await sleep(700);
  check(await ev(`(document.querySelector("#qbox details.psg")?.textContent || "").includes("predictive governance")`), "2025 Q76 shows its passage");
  await shot("19-passage");
  await ev(`document.getElementById("next").click()`); await sleep(300);
  check(await ev(`document.querySelector("#qbox .qpaper u")?.textContent === "impeccable" && !document.querySelector("#qbox details.psg")`), "2025 Q66 underlines the word it asks about");
  check(await ev(`!JSON.stringify([window.DSSSB_DATA.papers, Object.values(Q).map(q => [q.html, q.oh, q.hi, q.ohi, q.exsrc ? "" : q.ex])]).includes("\ufffd")`), "no broken characters in the question data");
  // ---------- every question has an explanation; incomplete source questions carry a note
  check(await ev(`Object.values(Q).every(q => q.ex || q.pid === "2026-12-02-s3") && Object.values(Q).filter(q => q.note).length === 7`), "every question before 2026 has an explanation; 7 carry a source note");
  await ev(`startDrill(["2025-09-12-s1#175", "2021-08-07-s1#11"], false, "Note test")`); await sleep(700);
  check(await ev(`(document.querySelector("#qbox .note")?.textContent || "").includes("Incomplete in the source")`), "incomplete source question shows its note");
  await ev(`document.getElementById("next").click()`); await sleep(300);
  await ev(`document.querySelector('.opt[data-k="' + Q["2021-08-07-s1#11"].key + '"]').click()`); await sleep(300);
  check(await ev(`(document.querySelector(".exbox")?.textContent || "").includes("XTV") && !document.querySelector("#qbox .note")`), "transcribed question shows its own explanation");
  // ---------- copied section in 7 Aug 2021 S2: deduplicated, mock shows the originals, labelled
  check(await ev(`ALL_REFS.length === 1778 && !ALL_REFS.some(r => Q[r].dup)`), "drill pool has 1,778 unique questions (copies excluded)");
  await ev(`startMock("2021-08-07-s2")`); await sleep(900);
  check(await ev(`(() => { const a = Object.values(S.attempts).find(a => a.kind === "mock" && a.pid === "2021-08-07-s2" && !a.submitted); return a.refs.length === 200 && a.refs.slice(60, 80).every((r, i) => r === "2021-08-01-s2#" + (61 + i)) && a.refs[116] === "2021-08-07-s2#117"; })()`), "7 Aug S2 mock: 200 questions, English slots use the 1 Aug originals");
  check(await ev(`!document.querySelector("#qbox .note")`), "own questions carry no copied-section note");
  await ev(`document.querySelector('#palg [data-i="60"]').click()`); await sleep(400);
  check(await ev(`(document.querySelector("#qbox .note")?.textContent || "").includes("1 Aug 2021 · Shift 2 · Q61")`), "copied English question is labelled with its real paper");
  await shot("15-copied-section");
  // dark mode screenshot of exam UI
  await ev(`S.settings.theme="dark"; save(); applyTheme(); startMock("2025-09-12-s1")`); await sleep(900);
  await shot("08-exam-dark-text");
  // mobile viewport
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(400);
  await ev(`S.settings.theme="light"; save(); applyTheme(); route()`); await sleep(600);
  await shot("09-exam-mobile");
  const overflow = await ev(`document.documentElement.scrollWidth > window.innerWidth + 1`);
  check(!overflow, "no horizontal overflow on mobile exam screen");
  const mockId = await ev(`Object.values(S.attempts).find(a => a.kind === "mock" && a.submitted).id`);
  for (const h of ["#/history", `#/review/${mockId}/all`, `#/result/${mockId}`]) {
    await ev(`location.hash = "${h}"`); await sleep(600);
    check(!(await ev(`document.documentElement.scrollWidth > window.innerWidth + 1`)), `no horizontal overflow on mobile ${h.split("/")[1]}`);
    if (h.includes("review")) {
      await ev(`document.getElementById("pal").click()`); await sleep(200);
      check(await ev(`getComputedStyle(document.getElementById("side")).position === "fixed"`), "mobile review: Palette button opens the number grid");
      await shot("17-review-mobile-palette");
      await ev(`document.querySelector('#palg [data-i="20"]').click()`); await sleep(300);
      check(await ev(`document.querySelector("#qbox .qhead b").textContent === "Question 21" && getComputedStyle(document.getElementById("side")).display === "none"`), "mobile review: picking a number jumps and closes the grid");
    }
    if (h === "#/history") await shot("18-history-mobile", true);
  }
} catch (e) {
  console.log("FAIL exception: " + e.message); process.exitCode = 1;
} finally {
  console.log("page exceptions:", errors.length ? errors : "none");
  console.log("console errors:", logs.length ? logs.slice(0, 10) : "none");
  console.log("failed requests:", netFails.length ? netFails.slice(0, 10) : "none");
  if (netFails.length) process.exitCode = 1;
  try { ws?.close(); } catch {}
  chrome.kill();
}
