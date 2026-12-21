#!/usr/bin/env node
// League-table graphics for a Top 100 round-up, from the same live tables as
// round-brief.mjs (archive.smtop100.blog live-season + division-stats).
//
//   node scripts/round-tables.mjs                  # writes public/roundup/s<season>/
//   node scripts/round-tables.mjs --out some/dir   # somewhere else
//   node scripts/round-tables.mjs --live live.json --stats stats.json  # saved responses
//   node scripts/round-tables.mjs --division 3     # feature Division 3 instead of the rotation
//
// Two 1200x675 cards, as WebP (and PNG with --png):
//   s<season>-g<games>-leaders.webp     the top five of every division
//   s<season>-g<games>-division-<n>.webp the full table of the featured division
// The featured division rotates: it's the one after the division of the most recent
// earlier s<season>-g*-division-<n>.webp in the output folder or on any
// origin/round-up-cards/* branch (Division 1 if none, and 5 wraps round to 1), so each
// round-up features a different division even before last week's cards PR has merged.
// Needs Playwright with Chromium (preinstalled in Claude Code cloud sessions)
// and sharp or Python Pillow for the WebP conversion.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const SITE = (flag("--site") || "https://archive.smtop100.blog").replace(/\/+$/, "");

const get = async (fn) => {
  const res = await fetch(`${SITE}/.netlify/functions/${fn}`, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`${fn} ${res.status}`);
  return res.json();
};
// --live <file> and --stats <file> use saved live-season / division-stats responses
// (e.g. to redraw an earlier week's cards) instead of the live endpoints.
const load = (fn, opt) => (flag(opt) ? Promise.resolve(JSON.parse(fs.readFileSync(flag(opt), "utf8"))) : get(fn));
const [{ rows = [] }, { stats }] = await Promise.all([load("live-season", "--live"), load("division-stats", "--stats")]);
if (!rows.length || !stats?.divisions?.length) throw new Error("No live tables (is Sync configured?)");

const season = Number(rows[0].season);
const games = Math.max(...rows.map((r) => r.played));
const valueAdded = new Map(stats.divisions.flatMap((d) => d.clubs.map((c) => [`${d.division}|${c.club}`, c.value_added])));
// Soccer Manager names carry decoration (⍟, ツ, emoji); keep letters, digits and ordinary punctuation.
const cleanName = (s) => String(s || "").replace(/[^\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N} .'’()-]/gu, "").replace(/\s+/g, " ").trim();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
const observed = new Date(rows[0].observed_at || stats.observedAt || Date.now());
const day = observed.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const byDivision = (d) => rows.filter((r) => r.division === d).sort((a, b) => a.position - b.position);

const css = `*{box-sizing:border-box;margin:0;padding:0}
body{background:#0b1220;font-family:"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#e8eef8;padding:20px}
.card{width:1200px;height:675px;margin:0 0 30px;border-radius:28px;padding:34px 48px;position:relative;overflow:hidden;display:flex;flex-direction:column;
 background:radial-gradient(circle at 85% 10%,rgba(16,185,129,.16) 0,transparent 45%),linear-gradient(135deg,#0f1d33 0%,#0a1428 100%);border:2px solid #10b981}
.top{display:flex;justify-content:space-between;align-items:center;font-size:18px;letter-spacing:.14em;text-transform:uppercase;color:#8fd9bf}
.badge{background:#10b981;color:#06231a;font-weight:800;padding:7px 16px;border-radius:999px;letter-spacing:.06em}
h1{font-size:40px;line-height:1.05;margin-top:12px;font-weight:800}
.sub{font-size:19px;margin-top:6px;color:#b9c8de}
.foot{position:absolute;bottom:18px;left:48px;right:48px;display:flex;justify-content:space-between;font-size:15px;color:#6f8aa8;letter-spacing:.05em}
.cols{display:grid;grid-template-columns:repeat(5,1fr);gap:14px;margin-top:22px}
.div{background:rgba(255,255,255,.04);border:1px solid rgba(16,185,129,.35);border-radius:14px;padding:12px 12px 8px}
.div h2{font-size:17px;color:#10b981;letter-spacing:.08em;text-transform:uppercase;margin-bottom:8px}
.row{display:grid;grid-template-columns:20px 1fr 30px;gap:6px;align-items:baseline;padding:6px 0;border-top:1px solid rgba(255,255,255,.07)}
.row:first-of-type{border-top:0}
.row .p{color:#6f8aa8;font-size:14px}
.row .c{font-size:15px;font-weight:700;line-height:1.15}
.row .m{display:block;font-size:12px;font-weight:400;color:#8ea3bd}
.row .pts{font-size:17px;font-weight:800;text-align:right;color:#fff}
.row .va{display:block;font-size:11px;font-weight:600;text-align:right}
.up{color:#34d399}.down{color:#f87171}.flat{color:#8ea3bd}
table{width:100%;border-collapse:collapse;margin-top:8px;font-size:13.5px;line-height:1.15}
th{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#6f8aa8;text-align:right;padding:0 6px 3px;font-weight:600}
.table h1{font-size:30px;margin-top:6px}.table .sub{font-size:16px;margin-top:2px}
th.l,td.l{text-align:left}
td{padding:2.6px 6px;text-align:right;border-top:1px solid rgba(255,255,255,.06)}
td.club{font-weight:700}td.club span{font-weight:400;color:#8ea3bd;font-size:12px;margin-left:6px}
td.pts{font-weight:800;color:#fff}
tr.lead td{background:rgba(16,185,129,.10)}
tr.drop td{background:rgba(248,113,113,.07)}`;

const vaHtml = (va) => (va == null ? "" : `<span class="va ${va > 0 ? "up" : va < 0 ? "down" : "flat"}">${va > 0 ? "▲" : va < 0 ? "▼" : "="} ${Math.abs(va)}</span>`);
const head = (title, sub) => `<div class="top"><span>Top 100 · Season ${season}</span><span class="badge">After game ${games}</span></div><h1>${esc(title)}</h1><div class="sub">${esc(sub)}</div>`;
const foot = `<div class="foot"><span>Live tables from Soccer Manager Sync · ${esc(day)} · ▲▼ places against the pre-season prediction</span><span>archive.smtop100.blog</span></div>`;

const leaders = `<div class="card" id="leaders">${head("The top five in every division", "Points, and places gained or lost against Mister TRX's pre-season prediction")}
<div class="cols">${[1, 2, 3, 4, 5].map((d) => `<div class="div"><h2>Division ${d}</h2>${byDivision(d).slice(0, 5).map((r) => `<div class="row"><span class="p">${r.position}</span><span class="c">${esc(r.team)}<span class="m">${esc(cleanName(r.manager))}</span></span><span class="pts">${r.points}${vaHtml(valueAdded.get(`${d}|${r.team}`))}</span></div>`).join("")}</div>`).join("")}</div>${foot}</div>`;

const outDir = path.resolve(flag("--out") || `public/roundup/s${season}`);
fs.mkdirSync(outDir, { recursive: true });
// Featured division: --division, else the next one after the latest earlier round-up's.
const pickDivision = () => {
  if (flag("--division")) {
    const n = Number(flag("--division"));
    if (![1, 2, 3, 4, 5].includes(n)) throw new Error("--division must be 1 to 5");
    return n;
  }
  // Earlier cards in the output folder, plus any on origin/round-up-cards/* branches whose
  // PRs haven't merged yet (so the rotation holds when last week's cards are still in review).
  const names = new Set(fs.readdirSync(outDir));
  try {
    try { execFileSync("git", ["fetch", "--quiet", "origin", "+refs/heads/round-up-cards/*:refs/remotes/origin/round-up-cards/*"], { stdio: "ignore", timeout: 60000 }); } catch {}
    const refs = execFileSync("git", ["for-each-ref", "--format=%(refname)", "refs/remotes/origin/round-up-cards/"], { encoding: "utf8" }).split("\n").filter(Boolean);
    for (const ref of refs) {
      execFileSync("git", ["ls-tree", "-r", "--name-only", ref, "--", `public/roundup/s${season}/`], { encoding: "utf8" })
        .split("\n").filter(Boolean).forEach((f) => names.add(path.basename(f)));
    }
  } catch { /* not a git checkout: the output folder alone decides */ }
  const earlier = [...names]
    .map((f) => f.match(new RegExp(`^s${season}-g(\\d+)-division-([1-5])\\.webp$`)))
    .filter((m) => m && Number(m[1]) < games)
    .sort((a, b) => Number(b[1]) - Number(a[1]));
  if (!earlier.length) return 1;
  const next = (Number(earlier[0][2]) % 5) + 1;
  console.log(`Featured division ${next}: game ${earlier[0][1]} featured Division ${earlier[0][2]}`);
  return next;
};
const fd = pickDivision();
const fdId = `division-${fd}`;
const d1 = byDivision(fd);
const division1 = `<div class="card table" id="${fdId}">${head(`Division ${fd}`, `${d1.length} clubs · predicted = Mister TRX's pre-season order`)}
<table><thead><tr><th>#</th><th class="l">Club</th><th>P</th><th>W</th><th>D</th><th>L</th><th>Goals</th><th>GD</th><th>Pts</th><th>Pred</th><th>+/-</th></tr></thead><tbody>
${d1.map((r) => { const va = valueAdded.get(`${fd}|${r.team}`); return `<tr class="${r.position <= 4 ? "lead" : r.position > d1.length - 4 ? "drop" : ""}"><td>${r.position}</td><td class="l club">${esc(r.team)}<span>${esc(cleanName(r.manager))}</span></td><td>${r.played}</td><td>${r.won}</td><td>${r.drawn}</td><td>${r.lost}</td><td>${r.goals_for}-${r.goals_against}</td><td>${sign(r.goal_difference)}</td><td class="pts">${r.points}</td><td>${r.predicted_position ?? ""}</td><td class="${va > 0 ? "up" : va < 0 ? "down" : "flat"}">${va == null ? "" : sign(va)}</td></tr>`; }).join("")}
</tbody></table>${foot}</div>`;

const htmlPath = path.join(outDir, `.round-tables-g${games}.html`);
fs.writeFileSync(htmlPath, `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${leaders}${division1}</body></html>`);

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch { playwright = require(path.join(execFileSync("npm", ["root", "-g"]).toString().trim(), "playwright")); }
const browser = await playwright.chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1280, height: 1500 } });
await page.goto(`file://${htmlPath}`);
const written = [];
for (const id of ["leaders", fdId]) {
  const png = path.join(outDir, `s${season}-g${games}-${id}.png`);
  await (await page.$(`#${id}`)).screenshot({ path: png });
  const webp = png.replace(/\.png$/, ".webp");
  try { const sharp = require("sharp"); await sharp(png).webp({ quality: 85 }).toFile(webp); }
  catch { execFileSync("python3", ["-c", "import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], 'WEBP', quality=85)", png, webp]); }
  if (!args.includes("--png")) fs.rmSync(png);
  written.push(webp);
}
await browser.close();
fs.rmSync(htmlPath);
console.log(written.join("\n"));
