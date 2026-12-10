// The static pages for search engines (built by tools/build_seo.mjs) and the app's deep links.
// File checks: every page in the sitemap exists, has its own title, description, canonical URL and one h1,
// and every local link and image resolves. Browser checks: pages load cleanly, "CBT mock" opens the app's
// mode chooser for that paper, "Drill" starts a drill, and a first-time visitor gets the landing page.
//   node seo.mjs <docs dir> <index.html path or http URL of the same docs> <shot dir> <profile dir>
import { spawn } from "node:child_process";
import { readFileSync, existsSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const DOCS = process.argv[2].replace(/\\/g, "/").replace(/\/$/, ""), APP = process.argv[3], OUT = process.argv[4], PROFILE = process.argv[5];
// the site's address is whatever the build wrote: the first entry of the sitemap is the app
const BASE = (readFileSync(DOCS + "/sitemap.xml", "utf8").match(/<loc>([^<]+)<\/loc>/) || [])[1];
const pub = f => BASE + f.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, ""); // a page's public address
const check = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) process.exitCode = 1; };

// ---------------------------------------------------------------- files
const sitemap = readFileSync(DOCS + "/sitemap.xml", "utf8");
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const files = urls.map(u => u.slice(BASE.length)).map(p => p === "" || p.endsWith("/") ? p + "index.html" : p + ".html");
check(urls.length >= 60 && urls.every(u => u.startsWith(BASE)) && new Set(urls).size === urls.length, `sitemap lists ${urls.length} distinct pages under the site URL`);
check(files.every(f => existsSync(DOCS + "/" + f)), "every page in the sitemap exists");
const titles = new Map(), descs = new Map(), problems = [];
let links = 0, imgs = 0;
for (const f of files) {
  const html = readFileSync(DOCS + "/" + f, "utf8");
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1];
  const h1s = (html.match(/<h1[\s>]/g) || []).length;
  if (!title || title.length > 80) problems.push(`${f}: title ${title ? title.length + " chars" : "missing"}`);
  if (!desc || desc.length < 70 || desc.length > 165) problems.push(`${f}: description ${desc ? desc.length + " chars" : "missing"}`);
  if (canon !== pub(f)) problems.push(`${f}: canonical ${canon}`);
  if (f !== "index.html" && h1s !== 1) problems.push(`${f}: ${h1s} h1`);
  if (!html.includes(`property="og:image" content="${BASE}og.png"`)) problems.push(`${f}: no og:image`);
  titles.set(title, (titles.get(title) || 0) + 1); descs.set(desc, (descs.get(desc) || 0) + 1);
  const dir = f.split("/").slice(0, -1).join("/");
  const resolve = u => { const parts = (dir ? dir.split("/") : []); for (const s of u.split("/")) { if (s === "..") parts.pop(); else if (s !== ".") parts.push(s); } return parts.join("/"); };
  for (const m of html.matchAll(/<(?:a|img|link|script|source)[^>]*?\s(?:href|src)="([^"#?]+)(#[^"]*)?"/g)) { // real tags only (code in questions is escaped text)
    const u = m[1];
    if (/^(https?:|mailto:|data:|javascript:)/.test(u) || u.includes("${")) continue; // ${…}: a template inside the app's script
    const target = resolve(u);
    if (/\.png$/.test(u)) imgs++; else links++;
    if (!existsSync(DOCS + "/" + target)) problems.push(`${f}: broken ${u}`);
    else if (m[2] && m[2].length > 1 && !m[2].startsWith("#/") && target === f && !html.includes(`id="${m[2].slice(1)}"`)) problems.push(`${f}: missing anchor ${m[2]}`);
  }
}
check(!problems.length, `every page has a title, a description of 70–165 characters, its canonical URL, one h1 and the preview image; ${links} links and ${imgs} images resolve${problems.length ? ": " + problems.slice(0, 6).join(" | ") : ""}`);
check([...titles.values()].every(n => n === 1) && [...descs.values()].every(n => n === 1), "titles and descriptions are all different");
const app = readFileSync(DOCS + "/index.html", "utf8");
check(/<footer class="site">[\s\S]*href="papers\/index.html"[\s\S]*href="cheat-sheets\/index.html"[\s\S]*href="resources\/index.html"[\s\S]*href="exam-pattern.html"/.test(app) && app.includes("<noscript>"), "the app links to the static pages in plain HTML (footer, and a no-JavaScript fallback)");
check(app.includes(`<link rel="canonical" href="${BASE}">`) && app.includes('"@type":"WebSite"') && !/1,578|8 actual papers/.test(app.slice(0, 3000)), "the app's head has the canonical URL, structured data and current numbers");
const nf = readFileSync(DOCS + "/404.html", "utf8");
check(nf.includes('<meta name="robots" content="noindex">') && !urls.some(u => u.includes("404")) && nf.includes(`href="${BASE}site.css"`) && nf.includes(`href="${BASE}papers/"`), "404 page: not indexed, left out of the sitemap, and its links work at any depth");
check(/window\.SITE=\{"base":"[^"]+","old":\[[^\]]*\]\}/.test(app) && app.includes(`"base":"${BASE}"`), "the app knows the site's address (window.SITE)");
check(!["papers", "cheat-sheets", "resources"].some(d => existsSync(`${DOCS}/${d}/.html`)) && urls.every(u => !/\/\.?$/.test(u.slice(BASE.length)) || u === BASE || /(papers|cheat-sheets|resources)\/$/.test(u)), "every page has a real name (no '.html' files)");
const paper = readFileSync(DOCS + "/papers/dsssb-tgt-computer-science-2-dec-2026-shift-3.html", "utf8");
check((paper.match(/<article class="card pq"/g) || []).length === 200 && (paper.match(/<details class="ans">/g) || []).length === 200 && paper.includes('href="../index.html#/start/2026-12-02-s3"'), "the 2 Dec 2026 page has all 200 questions, each with a folded answer, and links to its CBT mock");
check(/alt="Question 1: Which actor won the 2026 Indian Film Festival/.test(paper), "question images carry the question's text as alt text");
// Personal details printed on the answer-key sheets (name, IDs, centre) are listed, one per line, in a
// local file that is never published; the check runs where that file exists.
const PRIVATE = DOCS.replace(/\/docs$/, "") + "/research/private-patterns.txt";
if (existsSync(PRIVATE)) {
  const terms = readFileSync(PRIVATE, "utf8").split(/\r?\n/).map(t => t.trim()).filter(Boolean);
  const hits = files.concat("data/papers.js").filter(f => terms.some(t => readFileSync(DOCS + "/" + f, "utf8").includes(t)));
  check(terms.length > 0 && !hits.length, `no personal details from the answer-key sheets in any page or data file${hits.length ? ": " + hits.slice(0, 3).join(", ") : ""}`);
} else console.log("SKIP personal-details check: research/private-patterns.txt is not here");

// ---------------------------------------------------------------- browser
rmSync(PROFILE, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const url = /^https?:/.test(APP) ? APP : "file:///" + APP.replace(/\\/g, "/");
const root = url.replace(/index\.html$/, "");
const CHROME = process.env.CHROME || { win32: "C:/Program Files/Google/Chrome/Application/chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }[process.platform] || "google-chrome";
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9338", `--user-data-dir=${PROFILE}`, "--window-size=1366,900",
  "--allow-file-access-from-files", "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });
let ws, id = 0; const pending = new Map(); const errors = [], netFails = [];
const send = (m, p = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
async function ev(expr) { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error("eval failed: " + expr.slice(0, 80) + " → " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; }
async function shot(name) { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.data, "base64")); }
const go = async (u, wait = 1200) => { await send("Page.navigate", { url: u }); await sleep(wait); };
try {
  for (let i = 0; i < 50 && !ws; i++) { try { const t = (await (await fetch("http://127.0.0.1:9338/json")).json()).find(x => x.type === "page"); if (t) ws = new WebSocket(t.webSocketDebuggerUrl); } catch {} if (!ws) await sleep(200); }
  await new Promise(r => ws.addEventListener("open", r));
  ws.addEventListener("message", m => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === "Network.responseReceived" && d.params.response.status >= 400) netFails.push(d.params.response.status + " " + d.params.response.url);
  });
  await send("Runtime.enable"); await send("Page.enable"); await send("Network.enable");

  // first visit: the landing view, not a countdown to a date the visitor never set
  await go(url + "#/home", 1500);
  check(await ev(`document.querySelector("#app h1").textContent === "Prepare for DSSSB TGT Computer Science" && !document.body.textContent.includes("Exam date has passed") && S.settings.examDate === ""`), "a first-time visitor sees the landing view, with no exam date assumed");
  check(await ev(`!!document.querySelector('footer.site a[href="papers/index.html"]') && getComputedStyle(document.querySelector("footer.site")).display !== "none"`), "the app shows the footer with the page links");
  await shot("s01-home");
  await ev(`location.hash = "#/settings"`); await sleep(300);
  check(await ev(`(i => i.value === "" && i.min === isoDay(today()))(document.getElementById("ed"))`), "Settings: the exam date is empty and can't be set in the past");
  const soon = await ev(`isoDay(new Date(Date.now() + 9 * 864e5))`);
  await ev(`(i => { i.value = "${soon}"; i.dispatchEvent(new Event("change")); })(document.getElementById("ed"))`); await ev(`location.hash = "#/home"`); await sleep(300);
  check(await ev(`/^9 days to your exam$/.test(document.querySelector("#app h1").textContent) && document.body.textContent.includes("Full mock:")`), "with a date set, Home shows the countdown and the plan");
  await ev(`location.hash = "#/settings"`); await sleep(300);
  await ev(`(i => { i.value = ""; i.dispatchEvent(new Event("change")); })(document.getElementById("ed"))`); await ev(`location.hash = "#/home"`); await sleep(300);
  check(await ev(`S.settings.examDate === "" && document.querySelector("#app h1").textContent === "Prepare for DSSSB TGT Computer Science"`), "clearing the date brings the landing view back");

  // deep links used by the static pages
  await go(url + "#/start/2026-12-02-s3");
  check(await ev(`location.hash === "#/mocks" && document.querySelector(".modal h2")?.textContent === "2 Dec 2026 · Shift 3" && !!document.querySelector('.modal input[name=mm][value=cbt]')`), "#/start/<paper> opens Mock tests with that paper's mode chooser");
  await shot("s02-start");
  await go(url + "#/drill/os");
  check(await ev(`location.hash.startsWith("#/exam/") && (a => a && a.kind === "drill" && a.refs.length === 20)(S.attempts[location.hash.split("/")[2]])`), "#/drill/<sheet> starts a 20-question drill on that topic");
  await send("Page.navigate", { url: url + "#/home" }); await sleep(600);
  await ev(`history.back()`); await sleep(800);
  check(await ev(`location.hash === "#/exam/" + Object.values(S.attempts).find(a => a.kind === "drill").id || location.hash === "#/sheet/os"`), "Back from a drill does not start another one");
  check(await ev(`Object.values(S.attempts).filter(a => a.kind === "drill").length === 1`), "exactly one drill was created");

  // static pages render cleanly, on a computer and on a phone
  for (const [i, f] of ["papers/index.html", "papers/dsssb-tgt-computer-science-2-dec-2026-shift-3.html", "cheat-sheets/operating-systems-linux.html", "resources/dbms-sql.html", "exam-pattern.html"].entries()) {
    await go(root + f);
    check(await ev(`!!document.querySelector("main h1") && document.querySelectorAll("header nav a").length === 5 && !document.querySelector("#app")`), `${f} renders as a static page`);
    await shot("s1" + i);
  }
  await go(root + "papers/dsssb-tgt-computer-science-2-dec-2026-shift-3.html");
  await ev(`document.querySelector("#q43 details").open = true`); await sleep(200);
  check(await ev(`(a => a.querySelector(".note").textContent.includes("cut off") && a.querySelector("details").textContent.includes("Answer: option 1") && a.querySelector(".exbox").textContent.includes("12 students"))(document.getElementById("q43"))`), "the paper page shows Q43's note, and its answer and explanation when unfolded");
  await ev(`document.querySelector('a[href="../index.html#/start/2026-12-02-s3"]').click()`); await sleep(1500);
  check(await ev(`location.hash === "#/mocks" && document.querySelector(".modal h2")?.textContent === "2 Dec 2026 · Shift 3"`), "the paper page's CBT mock button lands in the mode chooser");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  for (const f of ["papers/dsssb-tgt-computer-science-2-dec-2026-shift-3.html", "cheat-sheets/teaching-methodology-child-development.html", "resources/index.html", "exam-pattern.html"]) {
    await go(root + f);
    check(!(await ev(`document.documentElement.scrollWidth > innerWidth + 1`)), `phone: ${f} has no sideways scrolling`);
  }
  await shot("s20-phone");
} catch (e) {
  console.log("FAIL exception: " + e.message); process.exitCode = 1;
} finally {
  console.log("page exceptions:", errors.length ? errors : "none");
  console.log("failed requests:", netFails.length ? netFails.slice(0, 10) : "none");
  if (errors.length || netFails.length) process.exitCode = 1;
  try { ws?.close(); } catch {}
  chrome.kill();
}
