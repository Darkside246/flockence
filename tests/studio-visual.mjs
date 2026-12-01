// AgriData Intelligence Studio: screenshots for visual review (CI, the screenshot job's "after" build only).
// Starts a second server on the disposable visual database with the Studio switched on and the visual test owner as a
// data steward, then captures each Studio page at the brief's viewports in both themes, using the demo scope (invented
// data, labelled) so the charts have something to draw. Fails on horizontal overflow and on page errors.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(process.env.VISUAL_DEPS + "/package.json");
const { chromium } = require("playwright");
const output = join(process.env.VISUAL_OUTPUT, "studio");
const port = 3001, origin = `http://localhost:${port}`;
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.pathname, "/flockence_visual_test");
assert.ok(["localhost", "127.0.0.1"].includes(db.hostname));

const { PrismaClient } = require(join(process.cwd(), "node_modules", "@prisma", "client"));
const prisma = new PrismaClient();
const steward = await prisma.user.findUniqueOrThrow({ where: { email: "desktop@visual.example.test" }, select: { id: true } });
await prisma.$disconnect();

const server = spawn("npm", ["run", "start", "--", "-H", "127.0.0.1", "-p", String(port)], {
  stdio: ["ignore", "inherit", "inherit"],
  env: { ...process.env, AGRIDATA_ENABLED: "on", FLOCKENCE_PLATFORM_ADMIN_IDS: steward.id, APP_URL: origin },
});
const stop = () => { try { server.kill("SIGTERM"); } catch { /* already stopped */ } };
process.on("exit", stop);

let ready = false;
for (let i = 0; i < 40 && !ready; i++) {
  ready = await fetch(origin + "/login").then((r) => r.ok).catch(() => false);
  if (!ready) await new Promise((r) => setTimeout(r, 500));
}
assert.ok(ready, "The Studio server did not start");

const viewports = { "1440x900": [1440, 900], "1600x1000": [1600, 1000], "1280x800": [1280, 800], "1024x768": [1024, 768], "768x1024": [768, 1024], "390x844": [390, 844], "360x800": [360, 800] };
const pages = [["/studio", "overview"], ["/studio/explorer?measure=feed_kg", "explorer"], ["/studio/builder", "builder"]];
// A report of two figures, as the Export menu builds it (base64 JSON of titles and checked queries).
const reportItems = Buffer.from(JSON.stringify([
  { t: "Live birds", q: { measure: "live_birds", period: { from: "2025-09-01", to: "2026-08-31" }, grain: "month", groupBy: null, filters: {}, compare: "previous_year" } },
  { t: "Live birds by parish", q: { measure: "live_birds", period: { from: "2025-09-01", to: "2026-08-31" }, grain: "none", groupBy: "parish", filters: {}, compare: null } },
])).toString("base64");
const desktopOnly = [[`/studio/report?source=items&title=Visual%20check&items=${encodeURIComponent(reportItems)}`, "report"], ["/studio/builder?template=overview", "builder-edit"], ["/studio/topic/geography", "geography"], ["/studio/catalogue", "catalogue"], ["/studio/official", "official"], ["/studio/governance/publishing", "publishing"]];
const report = [];
await mkdir(output, { recursive: true });
const browser = await chromium.launch();

async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => undefined);
  await page.locator(".st-main").waitFor({ timeout: 15000 });
  // Charts load as they come near the screen: scroll through once, then wait for the skeletons to go.
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } window.scrollTo(0, 0); });
  await page.waitForFunction(() => document.querySelectorAll(".st-main .st-skeleton").length === 0, null, { timeout: 20000 }).catch(() => undefined);
  await page.waitForTimeout(300);
}

// Sign in once (sign-ins are rate limited) and reuse the session cookies for every viewport and theme.
const auth = await browser.newContext();
const login = await auth.request.post(origin + "/api/auth/login", { headers: { origin, "content-type": "application/json" }, data: { email: "desktop@visual.example.test", password: "Flockence-V1sual!" } });
assert.ok(login.ok(), "Could not sign in: " + await login.text());
const storageState = await auth.storageState();
await auth.close();

try {
  for (const theme of ["dark", "light"]) {
    for (const [name, [width, height]] of Object.entries(viewports)) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce", storageState });
      await context.addInitScript((t) => { localStorage.setItem("flockence.studio.theme", t); localStorage.setItem("flockence.studio.scope", "DEMO"); }, theme);
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
      const list = width >= 1280 ? [...pages, ...desktopOnly] : pages;
      for (const [route, label] of list) {
        const response = await page.goto(origin + route);
        assert.ok(response?.ok(), route + " returned " + response?.status());
        await settle(page);
        const metrics = await page.evaluate(() => ({ documentWidth: document.documentElement.scrollWidth, viewportWidth: document.documentElement.clientWidth, demoBanner: Boolean(document.querySelector(".st-alert.is-demo, .st-report-demo")), theme: document.querySelector(".studio")?.getAttribute("data-st-theme") }));
        const overflow = metrics.documentWidth > metrics.viewportWidth + 2;
        report.push({ theme, viewport: name, route, ...metrics, overflow, errors: [...errors] });
        await page.screenshot({ path: join(output, `${theme}-${name}-${label}.png`), fullPage: true, animations: "disabled", timeout: 20000 });
        if (overflow) {
          const culprits = await page.evaluate(() => [...document.querySelectorAll(".studio *")].filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 6).map((el) => el.tagName.toLowerCase() + "." + String(el.className).split(" ").join(".") + " right=" + Math.round(el.getBoundingClientRect().right)));
          report.push({ theme, viewport: name, route, culprits });
        }
      }
      if (width < 1024) {
        await page.goto(origin + "/studio");
        await settle(page);
        await page.getByRole("button", { name: "Open navigation" }).click();
        await page.waitForTimeout(300);
        await page.screenshot({ path: join(output, `${theme}-${name}-navigation.png`), animations: "disabled" });
      }
      await context.close();
    }
  }
} finally {
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
  stop();
}
// Pages that show figures must say the data is invented; the catalogue and governance pages show none.
const showsFigures = (route) => !/\/studio\/(catalogue|governance|help|official)/.test(route ?? "");
const failures = report.filter((r) => r.overflow || (r.errors && r.errors.length) || (r.demoBanner === false && showsFigures(r.route)));
assert.equal(failures.length, 0, "Studio visual checks failed: " + JSON.stringify(failures.slice(0, 6)));
