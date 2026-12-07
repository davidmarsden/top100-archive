#!/usr/bin/env node
// Screenshots of the live league tables on archive.smtop100.blog, for the weekly
// round-up. Each image is the division's table in "League table" order, with
// the chat button hidden.
//
//   node scripts/table-shots.mjs                      # all five divisions into ./table-shots
//   node scripts/table-shots.mjs --divisions 1,2 --out /tmp/shots
//   node scripts/table-shots.mjs --scale 1            # smaller files (default 2)
//
// Needs Playwright with Chromium (pre-installed in Claude Code cloud sessions;
// elsewhere `npm i -g playwright && npx playwright install chromium`).
// Prints one JSON line per image: {division, file, games, alt}.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const SITE = (flag("--site") || "https://archive.smtop100.blog").replace(/\/+$/, "");
const OUT = path.resolve(flag("--out") || "table-shots");
const SCALE = Number(flag("--scale") || 2);
const DIVISIONS = (flag("--divisions") || "1,2,3,4,5").split(",").map((d) => Number(d.trim()));
if (DIVISIONS.some((d) => !(d >= 1 && d <= 5))) throw new Error("--divisions takes numbers 1 to 5");

// CommonJS require honours NODE_PATH, so a globally installed Playwright is found.
const { chromium } = createRequire(import.meta.url)("playwright");

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: SCALE });
  await page.goto(`${SITE}/#stats-archive`, { waitUntil: "networkidle", timeout: 90000 });

  // Hide floating widgets (the chat button sits over the table's bottom-right corner).
  await page.addStyleTag({ content: "[class*=chat i],[id*=chat i],[aria-label*=chat i]{display:none!important}" });
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("body *")) {
      const s = getComputedStyle(el);
      if (s.position === "fixed" && /chat/i.test(el.textContent || "")) el.style.display = "none";
    }
  });

  const rankBy = page.locator("select").filter({ hasText: "League table" }).first();
  await rankBy.waitFor({ timeout: 60000 });
  await rankBy.selectOption({ label: "League table" });

  for (const d of DIVISIONS) {
    await page.getByRole("button", { name: `D${d}`, exact: true }).first().click();
    const table = page.locator("table").filter({ hasText: "Manager" }).first();
    await table.waitFor();
    await page.waitForTimeout(1000);

    // Sanity check: 20 rows, in league order 1..20.
    const positions = await table.locator("tbody tr td:first-child").allInnerTexts();
    const nums = positions.map((t) => Number(t.trim()));
    if (nums.length !== 20 || nums.some((n, i) => n !== i + 1)) {
      throw new Error(`Division ${d}: table isn't in league order (got ${nums.join(",")})`);
    }
    const games = Math.max(...(await table.locator("tbody tr td:nth-child(4)").allInnerTexts()).map(Number));

    const file = path.join(OUT, `table-d${d}.png`);
    await table.screenshot({ path: file });
    console.log(JSON.stringify({ division: d, file, games, alt: `Division ${d} table after ${games} game${games === 1 ? "" : "s"}` }));
  }
} finally {
  await browser.close();
}
