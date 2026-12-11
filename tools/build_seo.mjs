// Build the static, indexable pages of the site from the app's own rendering.
//
// The app (docs/index.html) is one page whose views live behind #/ links, which search engines don't
// index as pages. This script opens the app in headless Chrome, renders the views worth finding
// (cheat sheets, study resources, exam facts) and every paper (questions, answers, explanations)
// with the app's own code, and writes them as plain HTML pages that link back into the app for the
// interactive parts (CBT mocks via #/start/<paper>, drills via #/drill/<sheet>).
//
//   node tools/build_seo.mjs <project dir>
// Writes, under docs/: site.css, papers/, cheat-sheets/, resources/, exam-pattern.html, sitemap.xml
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { tmpdir } from "node:os";

const PROJ = (process.argv[2] || ".").replace(/\\/g, "/");
const DOCS = PROJ + "/docs";
// The site's address (Cloudflare Pages since 11 Dec 2026). SITE.old lists the earlier addresses: their pages
// send visitors to the same page here, and the app there offers to carry saved progress over (index.html,
// "moved address"). GitHub Pages still serves the old address from the same files, so old links keep working.
// SITE_BASE / SITE_OLD (comma-separated) override both, for testing a move on local servers.
const SITE = {
  base: process.env.SITE_BASE || "https://dsssb-tgt-cs-prep.pages.dev/",
  old: (process.env.SITE_OLD ?? "https://aafaque2.github.io/dsssb-tgt-cs-prep/").split(",").filter(Boolean),
};
const BASE = SITE.base;
// a page's public address: no ".html", and a folder's index is the folder (both hosts serve these)
const url = path => BASE + path.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "");
// on an old address, a page replaces itself with the same page at the new one
const REDIRECT = SITE.old.length ? `<script>(function(o,b){for(var i=0;i<o.length;i++){var u=new URL(o[i]);if(location.origin===u.origin&&location.pathname.indexOf(u.pathname)===0){location.replace(b+location.pathname.slice(u.pathname.length).replace(/(^|\\/)index\\.html$/,"$1").replace(/\\.html$/,"")+location.hash);return}}})(${JSON.stringify(SITE.old)},${JSON.stringify(BASE)})</script>\n` : "";
const REPO = "https://github.com/aafaque2/dsssb-tgt-cs-prep";
// Google Chrome renders the pages; set CHROME if it isn't in the usual place
const CHROME = process.env.CHROME || { win32: "C:/Program Files/Google/Chrome/Application/chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }[process.platform] || "google-chrome";
const PROFILE = tmpdir().replace(/\\/g, "/") + "/tgtcs-seo-build-profile";
const TODAY = new Date().toISOString().slice(0, 10);

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slug = s => String(s).replace(/\+\+/g, "pp").replace(/#/g, "sharp").replace(/\.net\b/gi, " dotnet").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const clip = (s, n) => (s = s.replace(/\s+/g, " ").trim()).length <= n ? s : s.slice(0, s.lastIndexOf(" ", n - 1)).replace(/[,;:.]$/, "") + "…";

// ------------------------------------------------------------------ chrome
rmSync(PROFILE, { recursive: true, force: true });
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9341", `--user-data-dir=${PROFILE}`, "--window-size=1366,900",
  "--allow-file-access-from-files", "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });
let ws, id = 0; const pending = new Map(); const errors = [];
const send = (m, p = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
async function ev(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error("eval failed: " + expr.slice(0, 100) + " → " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function show(hash) { await ev(`location.hash = ${JSON.stringify(hash)}`); await sleep(250); }

// ------------------------------------------------------------------ page shell
const PAGES = []; // [path, priority]
function page({ path, title, desc, h1, crumbs, body, cta = true, abs = false, noindex = false }) {
  const depth = path.split("/").length - 1, rel = abs ? BASE : "../".repeat(depth); // abs: served at any depth (404)
  const canon = url(path);
  const trail = [["Home", ""], ...crumbs];
  const ld = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: trail.map(([n, u], i) => ({ "@type": "ListItem", position: i + 1, name: n, item: url(u || "index.html") })) };
  const nav = [["index.html#/mocks", "Mock tests"], ["papers/index.html", "Papers"], ["cheat-sheets/index.html", "Cheat sheets"], ["resources/index.html", "Resources"], ["exam-pattern.html", "Exam pattern"]];
  const here = path.split("/")[0];
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${REDIRECT}<title>${esc(title)}</title>${noindex ? '\n<meta name="robots" content="noindex">' : ""}
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canon}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TGT CS Prep">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canon}">
<meta property="og:image" content="${BASE}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%232f5fd0'/%3E%3Ctext x='32' y='43' font-size='28' text-anchor='middle' fill='white' font-family='Segoe UI,Arial,sans-serif' font-weight='700'%3ECS%3C/text%3E%3C/svg%3E">
<link rel="stylesheet" href="${rel}site.css">
<script>try{var t=JSON.parse(localStorage.getItem("tgtcs41.v1")).settings.theme;if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t)}catch(e){}</script>
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body class="static">
<header class="top"><div class="wrap">
  <a class="brand" href="${rel}index.html">TGT CS Prep<small>DSSSB</small></a>
  <nav class="tabs">${nav.map(([u, l]) => `<a href="${rel}${u}"${u.split("/")[0] === here || (u === "exam-pattern.html" && path === u) ? ' class="on"' : ""}>${l}</a>`).join("")}</nav>
</div></header>
<main><div class="wrap">
<nav class="crumbs" aria-label="Breadcrumb">${trail.map(([n, u], i) => i < trail.length - 1 ? `<a href="${rel}${u || "index.html"}">${esc(n)}</a> › ` : `<span>${esc(n)}</span>`).join("")}</nav>
${h1 ? `<h1>${esc(h1)}</h1>` : ""}
${body}
${cta ? `<div class="card cta-end"><b>Practise in the real exam interface.</b> Full DSSSB papers in a CBT test window: sections that lock in order, the question palette, one 120-minute clock, +1 / −0.25 marking. Free, no sign-up. <a class="btn primary" href="${rel}index.html#/mocks">Open the mock tests</a></div>` : ""}
</div></main>
<footer class="site"><div class="wrap">
  <nav aria-label="Pages to read"><a href="${rel}index.html">Mock tests &amp; practice</a><a href="${rel}papers/index.html">Previous year papers</a><a href="${rel}cheat-sheets/index.html">Cheat sheets</a><a href="${rel}resources/index.html">Study resources</a><a href="${rel}exam-pattern.html">Exam pattern &amp; syllabus</a><a href="${REPO}/issues" rel="noopener">Report an error</a></nav>
  <p>Free and independent, not affiliated with DSSSB. Questions belong to DSSSB and are reproduced for exam practice.</p>
</div></footer>
</body>
</html>
`;
  mkdirSync(DOCS + "/" + path.split("/").slice(0, -1).join("/"), { recursive: true });
  writeFileSync(DOCS + "/" + path, html);
  if (!noindex) PAGES.push(path);
}

// ------------------------------------------------------------------ build
for (const d of ["papers", "cheat-sheets", "resources"]) rmSync(DOCS + "/" + d, { recursive: true, force: true }); // no stale pages
try {
  for (let i = 0; i < 60 && !ws; i++) { try { const t = (await (await fetch("http://127.0.0.1:9341/json")).json()).find(x => x.type === "page"); if (t) ws = new WebSocket(t.webSocketDebuggerUrl); } catch {} if (!ws) await sleep(200); }
  await new Promise(r => ws.addEventListener("open", r));
  ws.addEventListener("message", m => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  });
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.navigate", { url: "file:///" + DOCS + "/index.html#/home" }); await sleep(1500);

  // what there is to build, and the file each #/ link becomes
  const meta = await ev(`({
    sheets: SHEETS.map(s => ({ id: s.id, title: s.title, part: s.part, rank: s.rank, tier: s.tier, freq: s.freq })),
    topics: resOrder().all.map(id => ({ id, title: resTitle(id) })),
    colls: Object.keys(RES_COLL).map(k => ({ id: k, title: RES_COLL[k].title, desc: RES_COLL[k].desc })),
    papers: [...MOCK_ORDER, ...NEW_ORDER].map(id => { const p = PMAP[id]; return { id, title: p.title, kind: p.kind, post: p.post, dept: p.dept, date: p.date, time: p.time, year: p.year,
      count: p.count, source: p.source, keyNote: p.keyNote, sectionNote: p.sectionNote, badge: p.badge || "", sections: p.sections.map(s => [s.name, s.count]),
      expl: D.questions[id].filter(q => q.ex).length, official: OFFICIAL_2026.includes(id) }; }),
  })`);
  // file names from the English title; a title in Hindi gets a fixed English name (or falls back to its id)
  const NAME = { sheet: { hindi: "hindi-grammar" }, topic: { hindi: "hindi" } };
  const nameOf = (kind, id, title) => NAME[kind][id] || slug(title) || id;
  const SHEET_FILE = Object.fromEntries(meta.sheets.map(s => [s.id, "cheat-sheets/" + nameOf("sheet", s.id, s.title) + ".html"]));
  const TOPIC_FILE = Object.fromEntries(meta.topics.map(t => [t.id, "resources/" + nameOf("topic", t.id, t.title) + ".html"]));
  for (const f of [...Object.values(SHEET_FILE), ...Object.values(TOPIC_FILE)]) if (/\/\.html$/.test(f)) throw new Error("empty page name: " + f);
  for (const c of meta.colls) TOPIC_FILE[c.id] = "resources/" + slug(c.title) + ".html";
  const PAPER_SLUG = { "2026-recalled": "dsssb-tgt-computer-science-2026-memory-based-questions", "sample-1": "dsssb-tgt-computer-science-sample-paper-1-2026-pattern", "sample-2": "dsssb-tgt-computer-science-sample-paper-2-2026-pattern" };
  const PAPER_FILE = Object.fromEntries(meta.papers.map(p => [p.id, "papers/" + (PAPER_SLUG[p.id] || "dsssb-tgt-computer-science-" + slug(p.title)) + ".html"]));

  // In the page: copy #app, turn #/ links into links to the static pages (or into the app), drill and
  // print buttons into working links, drop the search box, and fix image paths for the page's folder.
  await ev(`window.__staticCopy = (rel, files, h1) => {
    const box = document.getElementById("app").cloneNode(true);
    if (h1 && box.querySelector("h1")) box.querySelector("h1").textContent = h1;
    const map = h => {
      const [, v, a] = h.split("/");
      if (v === "sheet" && files.sheet[a]) return rel + files.sheet[a];
      if (v === "sheets") return rel + "cheat-sheets/index.html";
      if (v === "resources" && !a) return rel + "resources/index.html";
      if (v === "resources" && files.topic[a]) return rel + files.topic[a];
      if (v === "facts") return rel + "exam-pattern.html";
      return rel + "index.html" + h;
    };
    box.querySelectorAll('a[href^="#/"]').forEach(x => x.setAttribute("href", map(x.getAttribute("href"))));
    box.querySelectorAll("button[data-sd]").forEach(b => { const l = document.createElement("a"); l.className = b.className; l.href = rel + "index.html#/drill/" + b.dataset.sd; l.textContent = b.textContent; b.replaceWith(l); });
    box.querySelectorAll("button#sd").forEach(b => { const l = document.createElement("a"); l.className = b.className; l.href = rel + "index.html#/drill/" + files.current; l.textContent = b.textContent; b.replaceWith(l); });
    box.querySelectorAll("button#sp").forEach(b => { b.removeAttribute("id"); b.setAttribute("onclick", "window.print()"); });
    box.querySelectorAll("#rq").forEach(x => x.remove());
    box.querySelectorAll("img[src]").forEach(i => { const s = i.getAttribute("src"); if (!/^(https?:|data:|\\.\\.\\/)/.test(s)) i.setAttribute("src", rel + s); });
    box.querySelectorAll("[id]").forEach(x => { if (["rbody"].includes(x.id)) x.removeAttribute("id"); });
    return box.innerHTML;
  }`);
  const files = { sheet: SHEET_FILE, topic: TOPIC_FILE };
  const copy = async (rel, current = "", h1 = "") => ev(`__staticCopy(${JSON.stringify(rel)}, ${JSON.stringify({ ...files, current })}, ${JSON.stringify(h1)})`);

  // ---- cheat sheets
  await show("#/sheets");
  let idx = await ev(`(() => { // the index without the personal accuracy column
    document.querySelectorAll("#app table.t").forEach(t => t.querySelectorAll("tr").forEach(r => r.children[3] && r.children[3].remove()));
    return true; })()`);
  page({ path: "cheat-sheets/index.html", title: "DSSSB TGT Computer Science Cheat Sheets: 21 Topics, Ranked",
    desc: "Revision sheets for all 21 DSSSB TGT Computer Science topics, ranked by how often real papers ask them: must-do facts and the most probable questions.",
    crumbs: [["Cheat sheets", "cheat-sheets/index.html"]], body: await copy("../", "", "DSSSB TGT Computer Science cheat sheets") });
  for (const s of meta.sheets) {
    await show("#/sheet/" + s.id);
    const desc = clip(`${s.title} for DSSSB TGT Computer Science: must-do facts, the most probable questions and what to read if time permits (${s.freq.replace(/^≈ /, "about ")}).`, 158);
    page({ path: SHEET_FILE[s.id], title: clip(`${s.title} | DSSSB TGT CS Cheat Sheet`, 70), desc,
      crumbs: [["Cheat sheets", "cheat-sheets/index.html"], [s.title, SHEET_FILE[s.id]]], body: await copy("../", s.id, s.title + ": cheat sheet") });
  }

  // ---- study resources
  await show("#/resources");
  page({ path: "resources/index.html", title: "Best Free Study Resources for DSSSB TGT Computer Science",
    desc: "Hand-picked free videos, notes and books for every DSSSB TGT Computer Science topic, with material made for this exam first: PYQ practice, one-shots and classes.",
    crumbs: [["Study resources", "resources/index.html"]], body: await copy("../", "", "Study resources for DSSSB TGT Computer Science") });
  for (const t of meta.topics) {
    await show("#/resources/" + t.id);
    page({ path: TOPIC_FILE[t.id], title: clip(`${t.title}: Free Videos & Notes for DSSSB TGT CS`, 70),
      desc: clip(`The best free videos, notes and books for ${t.title} for DSSSB TGT Computer Science: PYQ practice, one-shots and classes made for the exam first, then deeper study.`, 158),
      crumbs: [["Study resources", "resources/index.html"], [t.title, TOPIC_FILE[t.id]]], body: await copy("../", "", t.title + ": videos, notes and books") });
  }
  for (const c of meta.colls) {
    await show("#/resources/" + c.id);
    page({ path: TOPIC_FILE[c.id], title: clip(`${c.title} for DSSSB TGT Computer Science`, 70), desc: clip(c.desc, 158),
      crumbs: [["Study resources", "resources/index.html"], [c.title, TOPIC_FILE[c.id]]], body: await copy("../", "", c.title + " for DSSSB TGT Computer Science") });
  }

  // ---- exam facts
  await show("#/facts");
  page({ path: "exam-pattern.html", title: "DSSSB TGT Computer Science Exam Pattern, Syllabus & Qualifying Marks",
    desc: "DSSSB TGT Computer Science (Post 41/26): exam pattern, the 2026 section order, marking, qualifying marks, tie-breaks, what the real papers ask, and sources.",
    crumbs: [["Exam pattern", "exam-pattern.html"]], body: await copy("", "", "DSSSB TGT Computer Science: exam pattern and facts") });

  // ---- papers: every question with its answer (folded) and explanation
  await ev(`window.__paperHTML = (pid, rel) => {
    const p = PMAP[pid]; let out = "", sec = null, pg = null;
    const fix = html => { const t = document.createElement("template"); t.innerHTML = html;
      t.content.querySelectorAll("img[src]").forEach(i => { const s = i.getAttribute("src"); if (!/^(https?:|data:)/.test(s)) i.setAttribute("src", rel + s); });
      return t.innerHTML; };
    for (const q0 of D.questions[pid]) {
      const q = Q[pid + "#" + q0.n];
      if (q.sec !== sec) { sec = q.sec; out += '<h2 class="psec" id="' + sec.toLowerCase().replace(/[^a-z0-9]+/g, "-") + '">' + esc(sec) + (q.borrowed ? ' <span class="muted small">(the source copied these from 1 Aug 2021 · Shift 2)</span>' : "") + "</h2>"; pg = null; }
      if (q.pg != null && q.pg !== pg && p.passages) { pg = q.pg; out += '<div class="card psgbox"><b>Passage</b><div class="qpaper qhtml">' + p.passages[q.pg] + "</div></div>"; }
      let stem = stemHTML(Object.assign({}, q, { pg: null }), "en");
      if (q.stem) stem = stem.replace('alt="Question ' + q.n + '"', 'alt="' + esc(("Question " + q.n + ": " + (q.txt || "")).trim().replace(/:$/, "")) + '"');
      const opts = [1, 2, 3, 4].map(k => '<li value="' + k + '">' + optHTML(q, k, "en") + "</li>").join("");
      out += '<article class="card pq" id="q' + q.n + '"><div class="qhead"><b>Q' + q.n + "</b>" + (q.qid ? ' <span class="pill" title="DSSSB Question ID">QID ' + esc(q.qid) + "</span>" : "") + "</div>" + stem +
        '<ol class="popts">' + opts + "</ol>" +
        '<details class="ans"><summary>Show answer' + (q.ex ? " and explanation" : "") + "</summary><p><b>Answer: option " + q.key + "</b></p>" + explHTML(q) + "</details></article>";
    }
    return fix(out);
  }`);
  const real = meta.papers.filter(p => p.kind === "crop" || p.kind === "text");
  const cards = [];
  for (const p of meta.papers) {
    const isReal = p.kind === "crop" || p.kind === "text";
    const dateTitle = p.title.replace(" · ", ", ");
    const h1 = p.kind === "recalled" ? "DSSSB TGT Computer Science 2026: questions candidates recalled"
      : p.kind === "sample" ? `DSSSB TGT Computer Science ${p.title.replace(" · ", " (")})`
      : `DSSSB TGT Computer Science ${dateTitle}: question paper with answer key`;
    const title = p.kind === "recalled" ? "DSSSB TGT Computer Science 2026 Questions Asked (Memory-Based)"
      : p.kind === "sample" ? `DSSSB TGT Computer Science ${p.title.split(" · ")[0]} (2026 Pattern) with Answers`
      : `DSSSB TGT Computer Science ${dateTitle} Paper with Answer Key`;
    const desc = p.official ? `All 200 questions of DSSSB TGT Computer Science (Post ${p.post}), ${dateTitle}, as printed on DSSSB's answer-key sheet, with the official key. Free as a CBT mock test.`
      : p.kind === "recalled" ? `Questions candidates recalled from the DSSSB TGT Computer Science 2026 shifts (27–30 Nov), with answers and explanations. Free as a timed mock test.`
      : p.kind === "sample" ? `${p.title.split(" · ")[0]}: a full 200-question DSSSB TGT Computer Science paper in the 2026 pattern, with answers and explanations. Free as a CBT mock.`
      : `All ${p.count} questions of the DSSSB TGT Computer Science paper of ${dateTitle} (Post ${p.post}), with ${p.kind === "crop" ? "the official answer key" : "answers"}${p.expl ? " and explanations" : ""}. Free as a CBT mock test.`;
    const secTable = `<p class="secrow">${p.sections.map(([n, c]) => `<a href="#${slug(n)}">${esc(n)} <span class="muted">${c}</span></a>`).join("")}</p>`;
    const start = `<a class="btn primary" href="../index.html#/start/${p.id}">Take it as a CBT mock test</a>`;
    const intro = `${p.official ? `<div class="trust">✓ The most reliable paper on this site: DSSSB's own answer key</div>` : ""}
      <p class="muted">${esc(p.dept)} · ${p.count} questions · ${p.count >= 200 ? "120 min" : Math.round(p.count * 36 / 60) + " min"}${p.kind === "sample" ? "" : " · " + esc(p.time)}${p.badge ? ` · <span class="pill green">${esc(p.badge)}</span>` : ""}</p>
      <p>${esc(p.source)}. ${esc(p.keyNote)} ${p.sectionNote ? esc(p.sectionNote) : ""}</p>
      <div class="cta">${start}<span class="muted small">Exam mode works like the real CBT: sections in order, each locked when you submit it.</span></div>
      <h2 style="margin:14px 0 4px;font-size:1rem">Sections</h2>${secTable}<p class="muted small" style="margin-bottom:0">Below, every question with its options. Answers${p.expl ? " and explanations" : ""} are folded under each question, so you can test yourself as you read.</p>`;
    const body = `<div class="card${p.official ? " official" : ""}">${intro}</div>` + await ev(`__paperHTML(${JSON.stringify(p.id)}, "../")`) + `<div class="cta">${start}</div>`;
    page({ path: PAPER_FILE[p.id], title: clip(title, 75), desc: clip(desc, 158), h1, crumbs: [["Papers", "papers/index.html"], [p.title, PAPER_FILE[p.id]]], body });
    cards.push({ p, isReal, title: h1 });
  }
  const paperCard = ({ p }) => `<div class="card paperrow${p.official ? " official" : ""}"><div class="meta">
      ${p.official ? `<div class="trust">✓ The most reliable paper on this site: DSSSB's own answer key</div>` : ""}
      <div class="row" style="gap:8px"><b style="font-size:1.05rem"><a href="${PAPER_FILE[p.id].slice(7)}">${esc(p.kind === "crop" || p.kind === "text" ? "DSSSB TGT CS " + p.title : p.title)}</a></b><span class="pill blue">Post ${esc(p.post)}</span>${p.badge ? `<span class="pill green">${esc(p.badge)}</span>` : p.kind === "crop" ? '<span class="pill green">Official key ✓</span>' : p.kind === "text" ? '<span class="pill amber">Transcribed · source key</span>' : p.kind === "sample" ? '<span class="pill blue">Sample paper</span>' : '<span class="pill amber">Memory-based</span>'}</div>
      <div class="muted small" style="margin-top:4px">${esc(p.dept)} · ${p.count} questions${p.kind === "sample" ? "" : " · " + esc(p.time)}</div>
    </div><div class="row"><a class="btn" href="${PAPER_FILE[p.id].slice(7)}">Read with answers</a><a class="btn primary" href="../index.html#/start/${p.id}">CBT mock</a></div></div>`;
  page({ path: "papers/index.html", title: "DSSSB TGT Computer Science Previous Year Papers with Answer Keys",
    desc: `${real.length} real DSSSB TGT Computer Science papers (2021–2026) with answer keys, incl. 2 Dec 2026 Shift 3 with DSSSB's key. Read them or take free CBT mocks.`,
    h1: "DSSSB TGT Computer Science previous year papers", crumbs: [["Papers", "papers/index.html"]],
    body: `<p class="muted">Every paper here is a complete real DSSSB TGT Computer Science shift: 200 questions, 120 minutes, +1 / −0.25. Read a paper with its answers, or take it as a timed mock in the CBT interface: the sections open in the paper's order, and each is locked once you submit it.</p>
      <h2>Real papers</h2><div class="list">${cards.filter(c => c.isReal).map(paperCard).join("")}</div>
      <h2 style="margin-top:18px">Also for 2026</h2><p class="muted small">Questions candidates recalled from the 2026 shifts, and two full sample papers written for this site in the 2026 pattern. They are not DSSSB papers.</p>
      <div class="list">${cards.filter(c => !c.isReal).map(paperCard).join("")}</div>` });

  // ---- stylesheet: the app's own CSS, plus a few rules for the static pages
  const appHtml = readFileSync(DOCS + "/index.html", "utf8");
  const css = appHtml.slice(appHtml.indexOf("<style>") + 7, appHtml.indexOf("</style>"));
  writeFileSync(DOCS + "/site.css", `/* Generated by tools/build_seo.mjs from the styles in index.html. Do not edit by hand. */\n${css.trim()}
/* ---- static pages */
a.brand{color:inherit;text-decoration:none}
.crumbs{font-size:.85rem;color:var(--muted);margin:2px 0 10px}.crumbs a{color:var(--muted)}
.cta{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:14px 0}
.cta-end{margin-top:22px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.pq{margin:12px 0}.pq .qhead{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
.popts{margin:10px 0 0;padding-left:26px}.popts li{margin:6px 0}.popts li .qhtml>p:first-child{margin-top:0}.popts li .qhtml>p:last-child{margin-bottom:0}
.popts img{vertical-align:middle;background:var(--paper);max-width:100%;height:auto}
details.ans{margin-top:10px}details.ans summary{cursor:pointer;color:var(--primary);font-weight:600}
h2.psec{margin:26px 0 6px}.psgbox{margin:10px 0}
.pq,h2.psec{scroll-margin-top:72px}
.secrow{display:flex;flex-wrap:wrap;gap:6px 8px;margin:6px 0}.secrow a{padding:3px 10px;border:1px solid var(--border);border-radius:999px;text-decoration:none;font-size:.88rem;background:var(--surface)}
body.static main{padding-bottom:20px}
`);

  // ---- sitemap
  // ---- 404: GitHub Pages and Cloudflare serve it for any missing address (without one, Cloudflare
  // would answer every unknown address with the app and status 200)
  page({ path: "404.html", title: "Page not found | TGT CS Prep", desc: "This page doesn't exist. Find DSSSB TGT Computer Science papers, cheat sheets, study resources and free CBT mock tests here.",
    h1: "Page not found", crumbs: [["Page not found", "404.html"]], abs: true, noindex: true,
    body: `<p>There is no page at this address. It may have moved.</p><div class="cta"><a class="btn primary" href="${BASE}">Open the mock tests</a><a class="btn" href="${BASE}papers/">Previous year papers</a><a class="btn" href="${BASE}cheat-sheets/">Cheat sheets</a><a class="btn" href="${BASE}resources/">Study resources</a></div>` });

  // ---- the app's head: the same site-dependent tags, between its markers
  const appDesc = "Real DSSSB TGT Computer Science papers in an exam-style CBT interface, incl. the 2026 paper with DSSSB's answer key. Free mocks, cheat sheets and notes.";
  const appTitle = "DSSSB TGT Computer Science: Free CBT Mock Tests & Real PYQs";
  const head = `<!-- site:start: written by tools/build_seo.mjs from its SITE setting; edits here are overwritten -->
<meta name="description" content="${esc(appDesc)}">
<title>${esc(appTitle)}</title>
<link rel="canonical" href="${BASE}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TGT CS Prep">
<meta property="og:title" content="${esc(appTitle)}">
<meta property="og:description" content="${esc(appDesc)}">
<meta property="og:url" content="${BASE}">
<meta property="og:image" content="${BASE}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: "TGT CS Prep", url: BASE, inLanguage: "en", description: appDesc })}</script>
<script>window.SITE=${JSON.stringify(SITE)}</script>
<!-- site:end -->\n`;
  const appFile = readFileSync(DOCS + "/index.html", "utf8");
  const a0 = appFile.indexOf("<!-- site:start"), a1 = appFile.indexOf("<!-- site:end -->");
  if (a0 < 0 || a1 < a0) throw new Error("index.html: site:start / site:end markers not found");
  writeFileSync(DOCS + "/index.html", appFile.slice(0, a0) + head + appFile.slice(a1 + "<!-- site:end -->\n".length));

  // ---- robots.txt: lets crawlers find the sitemap (it only counts at the root of a host, as on Cloudflare)
  writeFileSync(DOCS + "/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${BASE}sitemap.xml\n`);

  // ---- sitemap with the public addresses
  const urls = ["index.html", ...PAGES].map(url);
  writeFileSync(DOCS + "/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join("\n")}\n</urlset>\n`);
  console.log(`site: ${BASE}${SITE.old.length ? " (moved from " + SITE.old.join(", ") + ")" : ""}`);
  console.log(`pages: ${PAGES.length} (+ the app, + 404) | sheets ${meta.sheets.length}, topics ${meta.topics.length}, collections ${meta.colls.length}, papers ${meta.papers.length}`);
  console.log("page exceptions while rendering:", errors.length ? errors : "none");
  if (errors.length) process.exitCode = 1;
} catch (e) {
  console.log("FAILED: " + e.message); process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  chrome.kill();
}
