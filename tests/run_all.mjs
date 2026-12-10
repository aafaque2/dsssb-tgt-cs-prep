// Runs every browser test suite, one after another, and prints a summary.
//   node tests/run_all.mjs [index.html path or http(s) URL of the site]     (default: docs/index.html)
// Needs Node 22+ and Google Chrome (set CHROME to its path if it isn't in the usual place).
// Screenshots and throw-away browser profiles go to <temp>/tgtcs-tests/.
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const PROJ = resolve(HERE, "..").replace(/\\/g, "/");
const target = (process.argv[2] || PROJ + "/docs/index.html").replace(/\\/g, "/");
const web = /^https?:/.test(target);
const fileUrl = web ? target : "file:///" + target.replace(/^\/+/, "");
const TMP = (tmpdir() + "/tgtcs-tests").replace(/\\/g, "/");
const dirs = name => [`${TMP}/shots/${name}`, `${TMP}/profiles/${name}`];

// each suite and its arguments (see the comment at the top of each file)
const SUITES = [
  ["e2e", [target, ...dirs("e2e")]],             // the whole app: mocks, drills, review, history, sheets, settings
  ["cbt", [target, ...dirs("cbt")]],             // exam mode: sections that lock in order, one clock, pause
  ["new2026", [target, ...dirs("new2026")]],     // the 2026 recalled-questions and sample papers
  ["official2026", [target, ...dirs("off")]],    // the 2 Dec 2026 paper from DSSSB's answer-key sheet
  ["seo", [PROJ + "/docs", target, ...dirs("seo")]], // the static pages, sitemap and deep links
  ["res", [target, ...dirs("res")]],             // study resources
  ["tabs", [fileUrl, dirs("tabs")[1]]],          // two open tabs don't overwrite each other's progress
  ["mobile", [target, ...dirs("mobile")]],       // phone layout
  ["move", [PROJ, `${TMP}/move`]],               // a move to a new address, rehearsed on two local servers
];

let failed = 0;
console.log(`target: ${target}\n`);
for (const [name, args] of SUITES) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [`${HERE}/${name}.mjs`, ...args], { encoding: "utf8", timeout: 15 * 60e3 });
  const out = (r.stdout || "") + (r.stderr || "");
  const pass = (out.match(/^PASS /gm) || []).length, fail = (out.match(/^FAIL /gm) || []).length;
  const broken = r.status !== 0 && !fail; // crashed or timed out without a FAIL line
  if (fail || broken) failed++;
  console.log(`${(fail || broken) ? "✗" : "✓"} ${name.padEnd(13)} ${String(pass).padStart(3)} passed${fail ? `, ${fail} failed` : ""}${broken ? ", exited " + r.status : ""}  (${Math.round((Date.now() - t0) / 1000)} s)`);
  for (const line of out.split("\n").filter(l => /^FAIL |^SKIP |exceptions: \[|errors: \[|requests: \[/.test(l))) console.log("    " + line.slice(0, 300));
}
console.log(failed ? `\n${failed} suite(s) failed.` : "\nAll suites passed.");
process.exitCode = failed ? 1 : 0;
