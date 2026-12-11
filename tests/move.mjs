// Moving the site to a new address: a rehearsal on two local addresses.
// Builds a copy of docs/ with SITE.base = NEW and SITE.old = [OLD], serves it the way Cloudflare Pages
// does (pages without ".html", a real 404), and checks that the old address sends visitors on (keeping
// the route), that saved progress moves with one click, and that nothing is lost or silently replaced.
//   node move.mjs <project dir> <work dir>
import { spawn, execFileSync } from "node:child_process";
import { cpSync, rmSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const PROJ = process.argv[2].replace(/\\/g, "/"), WORK = process.argv[3].replace(/\\/g, "/");
const OLD = "http://127.0.0.1:8810/", NEW = "http://localhost:8811/";
const check = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) process.exitCode = 1; };

// ---------------------------------------------------------------- a copy of the site, built for the move
rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK + "/docs", { recursive: true });
cpSync(PROJ + "/docs", WORK + "/docs", { recursive: true, filter: src => !/[\\/]docs[\\/]img([\\/]|$)/.test(src) });
execFileSync("node", [PROJ + "/tools/build_seo.mjs", WORK], { env: { ...process.env, SITE_BASE: NEW, SITE_OLD: OLD }, stdio: "pipe" });
const ROOT = WORK + "/docs";
check(readFileSync(ROOT + "/index.html", "utf8").includes(`window.SITE={"base":"${NEW}","old":["${OLD}"]}`), "the rehearsal build points to the new address and lists the old one");

// ---------------------------------------------------------------- Cloudflare-like static server
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".xml": "application/xml", ".json": "application/json" };
const serve = async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  for (const c of p.endsWith("/") ? [p + "index.html"] : [p, p + ".html", p + "/index.html"]) {
    try { const body = await readFile(ROOT + c); res.writeHead(200, { "content-type": TYPES[extname(c)] || "application/octet-stream" }); res.end(body); return; } catch {}
  }
  res.writeHead(404, { "content-type": TYPES[".html"] }); res.end(await readFile(ROOT + "/404.html"));
};
const servers = [createServer(serve).listen(8810, "0.0.0.0"), createServer(serve).listen(8811, "0.0.0.0")];

// ---------------------------------------------------------------- chrome
const CHROME = process.env.CHROME || { win32: "C:/Program Files/Google/Chrome/Application/chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }[process.platform] || "google-chrome";
const PROFILE = WORK + "/profile";
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9339", `--user-data-dir=${PROFILE}`, "--window-size=1366,900", "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });
const errors = [];
async function connect(match) { // a CDP session on the first page target whose URL matches
  for (let i = 0; i < 60; i++) {
    try { const t = (await (await fetch("http://127.0.0.1:9339/json")).json()).find(x => x.type === "page" && match(x.url)); if (t) {
      const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pending = new Map();
      await new Promise(r => ws.addEventListener("open", r));
      ws.addEventListener("message", m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
        if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); });
      const send = (m, p = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
      const ev = async (e, gesture = false) => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true, userGesture: gesture }); if (r.exceptionDetails) throw new Error("eval failed: " + e.slice(0, 80) + " → " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; };
      await send("Runtime.enable"); await send("Page.enable");
      const go = async (u, wait = 1500) => { await send("Page.navigate", { url: u }); await sleep(wait); };
      // navigate and wait until the page has loaded at the given address (no redirect expected)
      const at = async u => { await send("Page.navigate", { url: u });
        for (let i = 0; i < 60; i++) { await sleep(100); try { if (await ev(`location.href === ${JSON.stringify(u)} && document.readyState === "complete"`)) return; } catch {} }
        throw new Error("page did not load: " + u); };
      return { ws, send, ev, go, at };
    } } catch {}
    await sleep(200);
  }
  throw new Error("no page target");
}
const progress = (n, pid) => JSON.stringify({ v: 1, settings: { examDate: "", category: "UR", theme: "auto", zoom: 1, lang: "en", mockMode: "cbt" },
  attempts: Object.fromEntries(Array.from({ length: n }, (_, i) => ["m" + pid + i, { id: "m" + pid + i, kind: "mock", pid, title: "test " + i, refs: [pid + "#1"], answers: { [pid + "#1"]: 1 }, marked: {}, visited: {}, time: {}, cur: 0, total: 7200, remaining: 7000, started: 1, ended: 2, submitted: true }])),
  qs: { [pid + "#1"]: { c: 1, w: 0, last: "c" } } });

try {
  const t = await connect(u => true);
  const at = async () => t.ev("location.href");

  // nothing saved: the old address sends you to the same view at the new one
  await t.go(OLD + "index.html#/mocks", 2500);
  check(await at() === NEW + "#/mocks" && await t.ev(`!!document.querySelector(".card.official")`), "old app with nothing saved → the same view at the new address (#/mocks)");
  await t.go(OLD + "papers/dsssb-tgt-computer-science-2-dec-2026-shift-3.html#q43", 2500);
  check(await at() === NEW + "papers/dsssb-tgt-computer-science-2-dec-2026-shift-3#q43" && await t.ev(`!!document.getElementById("q43")`), "old static page → the same page at the new address, without .html, anchor kept");
  await t.go(OLD + "cheat-sheets/", 2500);
  check(await at() === NEW + "cheat-sheets/", "old folder address → new folder address");
  await t.go(NEW + "no-such-page", 1200);
  check(await t.ev(`document.title.startsWith("Page not found") && !!document.querySelector('meta[name=robots][content=noindex]')`), "an unknown address shows the 404 page (not the app)");

  // saved progress on the old address: a banner instead of a redirect, then a one-click move
  await t.at(OLD + "sitemap.xml"); // an old-address page that runs no app code, to seed its storage
  await t.ev(`localStorage.setItem("tgtcs41.v1", ${JSON.stringify(progress(3, "2026-12-02-s3"))}); true`);
  await t.go(OLD + "index.html#/home", 2000);
  check(await at() === OLD + "index.html#/home" && await t.ev(`!!document.getElementById("moved") && document.getElementById("moved").textContent.includes("has moved to localhost:8811") && !!document.getElementById("mvgo")`), "old app with saved progress stays, with the 'moved' banner and Move my progress");
  check(await t.ev(`Object.keys(S.attempts).length === 3 && !!document.querySelector("#app h1")`), "the old app still works meanwhile, with its 3 attempts");
  await t.ev(`document.getElementById("mvgo").click(); true`, true); await sleep(3500);
  const n = await connect(u => u.startsWith(NEW));
  check(await n.ev(`location.hash === "#/home" && Object.keys(JSON.parse(localStorage.getItem("tgtcs41.v1")).attempts).length === 3 && JSON.parse(localStorage.getItem("tgtcs41.v1")).qs["2026-12-02-s3#1"].c === 1`), "the new address received all 3 attempts and the question stats");
  check(await n.ev(`location.hash === "#/home" && !!document.querySelector("#app h1") && !document.querySelector("#app").textContent.includes("Moving your progress")`), "the new tab finishes on Home");
  check(await t.ev(`document.getElementById("moved").textContent.includes("Done: your progress is now at") && localStorage.getItem("tgtcs41.v1.moved") === "http://localhost:8811"`), "the old tab confirms, and remembers the move");
  await t.go("about:blank", 300); // a fresh visit, not just a new #route on the open page
  await t.go(OLD + "index.html#/practice", 2500);
  check(await at() === NEW + "#/practice", "after moving, the old address sends you on even though its copy of the progress is still there");

  // moving again into an address that already has progress asks first; "Keep" keeps it
  await t.at(OLD + "sitemap.xml");
  await t.ev(`localStorage.removeItem("tgtcs41.v1.moved"); localStorage.setItem("tgtcs41.v1", ${JSON.stringify(progress(5, "2025-09-12-s1"))}); true`);
  await t.go(OLD + "index.html#/home", 2000);
  for (let i = 0; i < 50 && !(await t.ev(`!!document.getElementById("mvgo")`)); i++) await sleep(100);
  check(await t.ev(`!!document.getElementById("mvgo") && location.href === ${JSON.stringify(OLD + "index.html#/home")}`), "with new progress saved, the old address offers the move again");
  await t.ev(`document.getElementById("mvgo").click(); true`, true); await sleep(3500);
  // find the new-address tab that is asking (the earlier one shows Home)
  let asking = null;
  for (const tg of (await (await fetch("http://127.0.0.1:9339/json")).json()).filter(x => x.type === "page" && x.url.startsWith(NEW))) {
    const c = await connect(u => u === tg.url);
    if (await c.ev(`!!document.querySelector(".modal") && document.querySelector(".modal h2").textContent === "Replace the progress here?"`)) { asking = c; break; }
  }
  check(!!asking, "a second move into an address with progress asks before replacing it");
  if (asking) {
    await asking.ev(`[...document.querySelectorAll(".modal button")].find(b => b.textContent === "Keep what's here").click(); true`); await sleep(800);
    check(await asking.ev(`Object.keys(JSON.parse(localStorage.getItem("tgtcs41.v1")).attempts).length === 3`), "'Keep what's here' leaves the 3 attempts untouched");
  }
  check(await t.ev(`!localStorage.getItem("tgtcs41.v1.moved") && !!document.getElementById("mvgo")`), "after 'Keep', the old address is not marked as moved");
} catch (e) {
  console.log("FAIL exception: " + e.message); process.exitCode = 1;
} finally {
  console.log("page exceptions:", errors.length ? errors.slice(0, 5) : "none");
  if (errors.length) process.exitCode = 1;
  chrome.kill(); for (const s of servers) s.close();
}
