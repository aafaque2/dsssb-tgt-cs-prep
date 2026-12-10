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
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9344", `--user-data-dir=${PROFILE}`,
  "--window-size=1366,900", "--allow-file-access-from-files", "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });

let ws, id = 0; const pending = new Map(); const errors = []; const logs = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch("http://127.0.0.1:9344/json"); const t = (await r.json()).find(x => x.type === "page"); if (t) return t.webSocketDebuggerUrl; } catch {}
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
  const go = async (h, wait = 500) => { await ev(`location.hash = ${JSON.stringify(h)}`); await sleep(wait); };
  await send("Page.navigate", { url: url + "#/home" }); await sleep(1500);

  // ---------- data
  const R = "DSSSB_RESOURCES";
  check(await ev(`${R}.topics.length === 22 && SHEETS.every(s => RES_BY_ID[s.id]) && RES_BY_ID.compiler && RES_BY_ID.compiler.title`), "22 topics: one per cheat sheet + compiler design");
  check(await ev(`${R}.topics.every(t => t.exam.some(i => i.star))`), "every topic has a start-here pick");
  check(await ev(`(() => { const all = [...${R}.topics.flatMap(t => [...t.exam, ...t.deeper]), ...${R}.secA, ...${R}.papers, ...${R}.series, ...${R}.courses];
      return all.every(i => i.book || (i.url || "").startsWith("https://") || (i.parts && i.parts.length && i.parts.every(p => p.url.startsWith("https://")))); })()`), "every non-book item links over https");
  check(await ev(`${R}.topics.every(t => { const u = [...t.exam, ...t.deeper].map(i => i.url || (i.parts && i.parts[0].url)).filter(Boolean); return new Set(u).size === u.length; })`), "no link appears twice inside a topic");
  check(await ev(`${R}.papers.length >= 6 && ${R}.series.length >= 8 && ${R}.courses.length >= 8 && ${R}.secA.length === 2`), "solved papers, final-week series, full courses and Section A lists are filled");

  // ---------- home + overview
  check(await ev(`[...document.querySelectorAll(".paperrow b")].some(b => b.textContent === "Study resources")`), "home 'Do next' links the resources");
  await go("#/resources", 800);
  check(await ev(`document.querySelector("h1").textContent === "Study resources" && document.querySelector("#tabs a.on")?.dataset.t === "resources"`), "resources page renders with its nav tab on");
  check(await ev(`[...document.querySelectorAll(".rtabs a")].map(a => a.textContent.replace(/\\s+\\d+$/, "")).join("|") === "By topic|Solved papers|Final-week series|Full courses" && document.querySelector(".rtabs a.on").textContent.startsWith("By topic")`), "four tabs, By topic selected");
  check(await ev(`document.querySelectorAll(".rcard[id^=res-]").length === 22`), "22 compact topic cards");
  check(await ev(`[...document.querySelectorAll(".rcard[id^=res-]")].every(c => c.querySelector(".t-star li"))`), "each card starts with its start-here picks");
  check(await ev(`[...document.querySelectorAll(".rcard[id^=res-]")].every(c => !c.querySelector(".t-pyq, .t-one, details"))`), "cards show only the start-here picks");
  check(await ev(`document.querySelectorAll(".rindex a").length === 22 && document.querySelectorAll(".rindex")[0].querySelectorAll("a").length === 17`), "topic index: 17 Section B (incl. compiler) + 5 Section A");
  check(await ev(`[...document.querySelectorAll(".rsec")[1].querySelectorAll(".rcard")][0].textContent.includes("All of Section A")`), "Section A starts with the whole-section card");
  // the advice only shows before the exam date; put the date 10 days ahead so this holds on any day
  await ev(`S.settings.examDate = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10); route()`); await sleep(500);
  check(await ev(`!!document.querySelector(".note.blue a[href='#/resources/papers']")`), "the days-left advice points to the solved papers");
  check(await ev(`[...document.querySelectorAll("#rbody a[target=_blank]")].every(a => a.rel.includes("noopener"))`), "external links open in a new tab with noopener");
  await shot("r01-overview");

  // ---------- topic page
  await ev(`document.querySelector('#res-dbms .rfoot a').click()`); await sleep(700);
  check(await ev(`location.hash === "#/resources/dbms"`), "'All … for this topic' opens the topic page");
  const nShown = await ev(`document.querySelectorAll("#rbody .rcard > .rtier .ritem").length`);
  const nDbmsExam = await ev(`RES_BY_ID.dbms.exam.length`);
  check(nShown === nDbmsExam, `topic page lists all ${nDbmsExam} exam items before Go deeper (shown ${nShown})`);
  check(await ev(`!!document.querySelector("#rbody .t-star") && !!document.querySelector("#rbody .t-pyq") && !!document.querySelector("#rbody .t-one")`), "start here, PYQ practice and one-shot blocks");
  check(await ev(`(() => { const d = document.querySelector("details.rdeep"); return d && !d.open && d.querySelector("summary").textContent.includes("(" + RES_BY_ID.dbms.deeper.length + ")"); })()`), "Go deeper is folded, with its count");
  await ev(`document.querySelector("details.rdeep summary").click()`); await sleep(200);
  check(await ev(`document.querySelector("details.rdeep").open && document.querySelectorAll("details.rdeep .ritem").length === RES_BY_ID.dbms.deeper.length`), "opening Go deeper shows the general material");
  check(await ev(`(() => { const a = [...document.querySelectorAll(".rnav a")].map(x => x.getAttribute("href")); return a.includes("#/resources") && a.includes("#/resources/os") && a.includes("#/resources/itfund"); })()`), "back, previous (OS) and next (IT fundamentals) links");
  await shot("r02-topic-dbms", true);
  await go("#/resources/os", 500); await go("#/resources/dbms", 600);
  check(await ev(`document.querySelector("details.rdeep").open`), "Go deeper stays open when you come back to the topic");
  await go("#/sheet/dbms", 500);
  check(await ev(`!!document.querySelector('a[href="#/resources/dbms"]')`), "the cheat sheet links to its resources");
  await go("#/resources/compiler", 600);
  check(await ev(`!document.querySelector("#rbody [data-sd]") && document.querySelector(".rhead").textContent.includes("No cheat sheet")`), "compiler page: no drill button, says it has no cheat sheet");
  await go("#/resources/networks", 600);
  await ev(`document.querySelector('#rbody [data-sd="networks"]').click()`); await sleep(800);
  check(await ev(`location.hash.startsWith("#/exam/") && Object.values(S.attempts).some(a => a.title === "Drill: Networks & security")`), "Drill 20 on a topic page starts that topic's drill");
  await ev(`document.getElementById("sub").click()`); await sleep(300);
  await ev(`document.querySelector(".modal button.primary").click()`); await sleep(600);

  // ---------- collections
  await go("#/resources/papers", 600);
  check(await ev(`document.querySelector(".rtabs a.on").textContent.startsWith("Solved papers") && document.querySelectorAll("#rbody .ritem").length === ${R}.papers.length`), "Solved papers tab lists every paper");
  check(await ev(`document.querySelectorAll('#rbody .rmeta a[href="#/mocks"]').length >= 4`), "papers on this site link to Mock tests");
  check(await ev(`!document.querySelector(".note.blue")`), "the advice box shows only on the topics overview");
  await go("#/resources/series", 600);
  check(await ev(`[...document.querySelectorAll("#rbody .rgh")].map(h => h.textContent).join("|") === "Daily revision series|MCQ marathons|Strategy"`), "Final-week series grouped into daily series, MCQ marathons, strategy");
  await go("#/resources/courses", 600);
  check(await ev(`[...document.querySelectorAll("#rbody .rgh")].map(h => h.textContent).join("|") === "Made for DSSSB TGT CS|Go deeper"`), "Full courses grouped: made for DSSSB, then go deeper");
  await go("#/resources/series", 600);
  await shot("r03-series", true);

  // ---------- search
  await go("#/resources", 600);
  await ev(`(() => { const q = document.getElementById("rq"); q.focus(); q.value = "sql"; q.dispatchEvent(new Event("input")); })()`); await sleep(300);
  check(await ev(`document.querySelectorAll("#rbody .ritem").length > 5 && [...document.querySelectorAll("#rbody .rgh")].some(h => h.textContent.startsWith("DBMS & SQL"))`), "search 'sql' finds the DBMS links, grouped by where they sit");
  check(await ev(`document.activeElement && document.activeElement.id === "rq"`), "the search box keeps focus while typing");
  await ev(`(() => { const q = document.getElementById("rq"); q.value = "zzqqxx"; q.dispatchEvent(new Event("input")); })()`); await sleep(200);
  check(await ev(`document.querySelector("#rbody").textContent.includes("0 links match")`), "a search with no hits says so");
  await ev(`(() => { const q = document.getElementById("rq"); q.value = ""; q.dispatchEvent(new Event("input")); })()`); await sleep(200);
  check(await ev(`document.querySelectorAll(".rcard[id^=res-]").length === 22`), "clearing the search brings the topics back");
  await ev(`(() => { const q = document.getElementById("rq"); q.value = "pedagogy"; q.dispatchEvent(new Event("input")); })()`); await sleep(200);
  await shot("r04-search");

  // ---------- dark mode + mobile
  await go("#/resources/teaching", 600);
  await ev(`S.settings.theme = "dark"; applyTheme(); route()`); await sleep(500);
  await shot("r05-dark-teaching");
  await ev(`S.settings.theme = "auto"; applyTheme()`);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(400);
  for (const h of ["#/home", "#/resources", "#/resources/maths", "#/resources/papers", "#/resources/series"]) {
    await go(h, 700);
    if (h === "#/home") continue;
    check(!(await ev(`document.documentElement.scrollWidth > window.innerWidth + 1`)), `no horizontal overflow on mobile ${h}`);
  }
  check(await ev(`(() => { const t = document.querySelector("#tabs a.on").getBoundingClientRect(), n = document.getElementById("tabs").getBoundingClientRect(); return t.left >= n.left - 1 && t.right <= n.right + 1; })()`), "mobile: the Resources nav tab is scrolled into view");
  await go("#/resources", 700);
  await shot("r06-mobile-overview");
  await go("#/resources/maths", 700);
  await shot("r07-mobile-maths", true);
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
