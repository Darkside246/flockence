import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(process.env.VISUAL_DEPS + "/package.json");
const { chromium } = require("playwright");
const origin = process.env.VISUAL_ORIGIN || "http://localhost:3000";
const output = process.env.VISUAL_OUTPUT;
const themes = (process.env.VISUAL_THEMES ? process.env.VISUAL_THEMES.split(",") : null) || ["poultry", "crystal", "aero", "heritage", "workhorse", "sol", "terra", "field"];
const pages = [
  ["/", "dashboard"], ["/pens", "housing"], ["/batches", "flocks"],
  ["/layers", "eggs"], ["/layers/performance", "layer-performance"], ["/inventory", "inventory-feed"], ["/reports", "reports"],
  ["/settings", "appearance"], ["/farm-setup", "farm-setup"], ["/team", "team"],
  ["/operations", "daily-round"], ["/operations#records", "daily-round-records"], ["/operations#harvest", "daily-round-harvest"], ["/operations#transport", "daily-round-transport"], ["/health", "health"], ["/health/treatments", "treatments"], ["/health/tests", "diagnostics"],
  ["/layers/packing", "packing"], ["/house", "house"], ["/finances", "finances"], ["/performance", "performance"],
  ["/planning", "planning"], ["/trace", "trace"], ["/account", "account"], ["/vision", "vision"], ["/cameras", "cameras"],
  // Phase 13 (directive §77): the rest of the main pages.
  ["/farm-data", "farm-data"], ["/suppliers", "suppliers"], ["/devices", "devices"], ["/inspections", "inspections"], ["/vision/reports", "vision-reports"],
  // Product experience audit (17 December 2026): the remaining pages in the sidebar.
  ["/housing", "housing-workspace"], ["/guide", "guide"], ["/health/tests", "health-tests"],
];
// With VISUAL_COLLECT_FINDINGS=true a layout problem is written to report.json and the run carries on, so one run
// covers every page; otherwise the first problem stops the run.
const collect = process.env.VISUAL_COLLECT_FINDINGS === "true";
function problem(where, message) {
  if (!collect) assert.fail(message);
  report.push({ ...where, finding: message });
}
// Waits until the page has finished loading its data: no network for a moment and no loading message left.
async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForFunction(() => !/^(Loading|Checking your records)/m.test(document.querySelector("main")?.innerText ?? ""), null, { timeout: 15000 }).catch(() => {});
}

// What a floating button (Record activity) sits on top of, at the top of the page: text or controls under its box.
async function coveredByFloatingButton(page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  return page.evaluate(() => {
    const fab = [...document.querySelectorAll("button, a")].find((el) => getComputedStyle(el).position === "fixed" && /Record activity/.test(el.textContent + (el.getAttribute("aria-label") ?? "")));
    if (!fab || !fab.getClientRects().length) return [];
    const box = fab.getBoundingClientRect(), found = new Set();
    for (const [fx, fy] of [[0.1, 0.5], [0.5, 0.5], [0.9, 0.5], [0.5, 0.15], [0.5, 0.85]]) {
      for (const el of document.elementsFromPoint(box.left + box.width * fx, box.top + box.height * fy)) {
        if (el === fab || fab.contains(el) || !el.closest("main")) continue;
        const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (ownText || el.matches("button, a, input, select, textarea, img, svg, canvas")) { found.add(el.tagName.toLowerCase() + ": " + (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 40)); break; }
      }
    }
    return [...found];
  });
}

const devices = { desktop: { width: 1440, height: 1000 }, tablet: { width: 820, height: 1180 }, mobile: { width: 390, height: 844 } };
const report = [];

async function seedDashboard() {
  const db = new URL(process.env.DATABASE_URL);
  assert.equal(db.pathname, "/flockence_visual_test");
  assert.ok(["localhost", "127.0.0.1"].includes(db.hostname));
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
  const { PrismaClient } = require(join(process.cwd(), "node_modules", "@prisma", "client"));
  const prisma = new PrismaClient();
  try {
    const { farmId } = await prisma.user.findUniqueOrThrow({ where: { email: "desktop@visual.example.test" }, select: { farmId: true } });
    await prisma.batch.create({
      data: {
        farmId, name: "VISUAL TEST Broilers", species: "CHICKEN", productionType: "BROILER", status: "ACTIVE",
        startDate: new Date("2024-01-01"), initialChicks: 23, chickCostMinor: 0,
        mortalityEvents: { create: { date: new Date("2024-01-02"), quantity: 2 } },
      },
    });
    await prisma.batch.create({
      data: { farmId, name: "VISUAL TEST Layers", species: "CHICKEN", productionType: "LAYER", layerStage: "LAYING",
        status: "ACTIVE", startDate: new Date("2024-01-01"), initialChicks: 17, chickCostMinor: 0 },
    });
  } finally {
    await prisma.$disconnect();
  }
}

async function verifyKeyboardSearch(page) {
  const trigger = page.getByRole("button", { name: "Search Flockence" });
  if (!await trigger.isVisible()) return;
  await trigger.focus();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Flockence search" });
  const input = dialog.getByRole("textbox", { name: "Search Flockence" });
  await input.waitFor();
  assert.equal(await input.evaluate(el => document.activeElement === el), true);
  await page.keyboard.press("Shift+Tab");
  assert.equal(await dialog.getByRole("link").last().evaluate(el => document.activeElement === el), true);
  await page.keyboard.press("Tab");
  assert.equal(await input.evaluate(el => document.activeElement === el), true);
  await page.keyboard.press("ArrowDown");
  assert.equal(await dialog.getByRole("link").first().evaluate(el => document.activeElement === el), true);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await trigger.evaluate(el => document.activeElement === el), true);
}

const browser = await chromium.launch();
await mkdir(output, { recursive: true });

async function snapshot(page, name) {
  await page.screenshot({ path: join(output, name + ".png"), animations: "disabled", fullPage: true, timeout: 15000 });
}

try {
  for (const [device, viewport] of Object.entries(devices)) {
    const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
    // Signed out first: the sign-in page.
    const signedOut = await context.newPage();
    await signedOut.goto(origin + "/login");
    await signedOut.locator("form").first().waitFor();
    await snapshot(signedOut, device + "-login");
    await signedOut.close();
    const email = device + "@visual.example.test";
    const password = "Flockence-V1sual!";
    // Account forms only accept same-site JSON posts (lib/account-form-security.ts), as a browser would send.
    const response = await context.request.post(origin + (device === "desktop" ? "/api/auth/signup" : "/api/auth/login"), {
      headers: { origin, "content-type": "application/json" },
      data: { name: "Visual Test Owner", email: device === "desktop" ? email : "desktop@visual.example.test", password, inviteCode: process.env.FARM_OWNER_SETUP_CODE },
    });
    assert.ok(response.ok(), "Could not authenticate visual test: " + await response.text());
    if (device === "desktop" && process.env.VISUAL_SEED_DASHBOARD === "true") await seedDashboard();
    const page = await context.newPage();
    for (const theme of themes) {
      // A fresh page startup exercises the real first-paint bootstrap and persisted-preference path.
      // Settings opens on Account; the theme picker is in the Appearance section.
      await page.goto(origin + "/settings#appearance");
      await page.locator(".theme-grid button").first().waitFor();
      const label = { poultry: "Poultry Farm", crystal: "Cyber Crystal", aero: "Aero Glass",
        heritage: "Heritage Sovereign", workhorse: "Field Workhorse", sol: "Sol Tactical", terra: "Terra Flora", field: "Flockence Field" }[theme];
      const choice = page.getByRole("button", { name: new RegExp(label) });
      await choice.click();
      await page.waitForFunction((id) => document.documentElement.dataset.theme === id, theme);
      assert.equal(await choice.getAttribute("aria-pressed"), "true");

      for (const [route, name] of pages) {
        const response = await page.goto(origin + route);
        // A hash route (/operations#records) on the same page is an in-page change with no response.
        assert.ok(route.includes("#") || response?.ok(), route + " returned " + response?.status());
        await page.locator("main").filter({ hasNotText: "Checking your session" }).first().waitFor({ state: "visible" });
        if (collect) await settle(page);
        await page.waitForFunction((id) => document.documentElement.dataset.theme === id, theme);
        if (route === "/" && process.env.VISUAL_SEED_DASHBOARD === "true") {
          // The redesigned overview folds groups away; open them all so the recorded figures are on the page.
          const openAll = page.getByRole("button", { name: "Open all" });
          if (await openAll.isVisible()) { await openAll.click(); await settle(page); }
          try {
            await page.locator(".pipe-col").filter({ hasText: "Live birds" }).getByText("38", { exact: true }).waitFor();
            await page.locator(".pipe-col").filter({ hasText: "Losses" }).getByText("2", { exact: true }).waitFor();
            report.push({ device, theme, route, dashboardTotals: { liveBirds: 38, losses: 2 } });
          } catch (error) {
            problem({ device, theme, route }, "Dashboard did not show 38 live birds and 2 losses: " + error.message.split("\n")[0]);
          }
        }
        if (route === "/settings" && process.env.VISUAL_REVISION === "after" && process.env.VISUAL_SEED_DASHBOARD === "true") {
          await verifyKeyboardSearch(page);
        }
        const metrics = await page.evaluate(() => ({
          documentWidth: document.documentElement.scrollWidth,
          viewportWidth: document.documentElement.clientWidth,
          theme: document.documentElement.dataset.theme,
          // Product experience audit (directive §16, §20): what a person meets on the page, measured in the browser.
          // Counts are of visible elements inside <main>; the shell (sidebar, top bar) is the same on every page.
          ux: (() => {
            const shown = (el) => { const r = el.getBoundingClientRect(); const st = getComputedStyle(el); return r.width > 0 && r.height > 0 && st.visibility !== "hidden" && st.display !== "none"; };
            const main = document.querySelector("main") ?? document.body;
            const controls = [...main.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], summary")].filter(shown);
            const nameOf = (el) => (el.getAttribute("aria-label") ?? (el.getAttribute("aria-labelledby") ? document.getElementById(el.getAttribute("aria-labelledby"))?.textContent : null) ?? el.labels?.[0]?.textContent ?? el.textContent ?? "").trim() || (el.getAttribute("title") ?? "").trim();
            // Links inside running text are exempt from the target-size rule (WCAG 2.2 SC 2.5.8), so only controls count.
            const targets = controls.filter((el) => !(el.matches("a") && el.closest("p, li")));
            const size = (el) => el.getBoundingClientRect();
            const buttons = controls.filter((el) => el.matches("button, [role=button], summary"));
            return {
              controls: controls.length,
              buttons: buttons.length,
              links: controls.filter((el) => el.matches("a")).length,
              fields: controls.filter((el) => el.matches("input, select, textarea")).length,
              unnamed: controls.filter((el) => !nameOf(el)).length,
              under24: targets.filter((el) => size(el).height < 24 || size(el).width < 24).length,
              under44: targets.filter((el) => size(el).height < 44).length,
              headings: main.querySelectorAll("h1, h2, h3").length,
              words: (main.innerText || "").split(/\s+/).filter(Boolean).length,
              height: document.documentElement.scrollHeight,
              buttonLabels: [...new Set(buttons.map(nameOf).map((t) => t.replace(/\s+/g, " ").slice(0, 60)).filter(Boolean))].slice(0, 120),
            };
          })(),
          photography: [...document.querySelectorAll(".theme-photo")].map((photo) => ({
            source: getComputedStyle(photo, "::before").backgroundImage,
            grade: getComputedStyle(photo, "::before").filter,
            width: Math.round(photo.getBoundingClientRect().width),
          })),
        }));
        // Farm setup moved onto the design system's page header in §49c and no longer has a photograph.
        if (process.env.VISUAL_REVISION === "after" && (route === "/" || (route === "/farm-setup" && !collect))) {
          const expectedAsset = route === "/farm-setup" ? "poultry-housing.webp" : theme === "crystal" ? "chick-eggs.jpg" : "hen-chicks.jpg";
          const photo = metrics.photography[0];
          if (metrics.photography.length !== 1) problem({ device, theme, route }, "Missing theme photograph on " + route);
          else if (photo.width <= 100) problem({ device, theme, route }, "Photo panel collapsed on " + route);
          else if (!photo.source.includes(expectedAsset)) problem({ device, theme, route }, "Unexpected photo on " + route);
          else if (photo.grade === "none") problem({ device, theme, route }, "Photo has no colour grade on " + route);
          const asset = await context.request.get(origin + "/brand/" + expectedAsset, { maxRetries: 2 });
          if (!asset.ok()) problem({ device, theme, route }, "Missing image asset: " + expectedAsset);
        }
        const overflow = metrics.documentWidth > metrics.viewportWidth + 2;
        if (collect) {
          const covered = await coveredByFloatingButton(page);
          if (covered.length) problem({ device, theme, route }, "Floating button covers content on the first screen: " + covered.join(" | "));
        }
        report.push({ device, theme, route, ...metrics, overflow });
        await snapshot(page, device + "-" + theme + "-" + name);
        if (process.env.VISUAL_REVISION === "after" && process.env.VISUAL_SEED_DASHBOARD === "true") {
          if (overflow) {
            // Name the widest offenders so a failure says what to fix.
            const culprits = await page.evaluate(() => {
              const limit = document.documentElement.clientWidth + 1;
              return [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().right > limit)
                .filter((el) => ![...el.children].some((child) => child.getBoundingClientRect().right > limit))
                .slice(0, 8).map((el) => {
                  const name = (node) => node.tagName.toLowerCase() + (typeof node.className === "string" && node.className.trim() ? "." + node.className.trim().split(/\s+/).join(".") : "") + (node.getAttribute("type") ? "[type=" + node.getAttribute("type") + "]" : "");
                  const path = []; for (let node = el; node && node !== document.body && path.length < 5; node = node.parentElement) path.unshift(name(node) + "(" + Math.round(node.getBoundingClientRect().width) + ")");
                  return path.join(" > ") + " right=" + Math.round(el.getBoundingClientRect().right) + " text=" + (el.textContent || "").trim().slice(0, 40);
                });
            });
            problem({ device, theme, route }, "Horizontal overflow on " + device + " " + route + ": " + culprits.join(" | "));
          }
        }
      }

      if (device === "mobile") {
        const menu = page.getByRole("button", { name: /Open menu|More destinations/ }).filter({ visible: true }).first();
        if (await menu.isVisible()) {
          await menu.click();
          if (theme === "poultry" && process.env.VISUAL_REVISION === "after") {
            const widths = await page.locator('.mobile-drawer.open .drawer-links a > span:not(.nav-glyph)').evaluateAll(labels => labels.map(label => label.getBoundingClientRect().width));
            assert.ok(widths.length > 0 && widths.every(width => width >= 80), "Mobile destination labels are constrained to icon width");
          }
          await snapshot(page, device + "-" + theme + "-navigation");
          await page.getByRole("button", { name: /Find anything/ }).filter({ visible: true }).click();
          await page.getByRole("dialog", { name: "Flockence search" }).waitFor();
          await snapshot(page, device + "-" + theme + "-search");
          await page.keyboard.press("Escape");
        } else report.push({ device, theme, finding: "Mobile drawer trigger not visible on farm setup" });
      }
      const search = page.getByRole("button", { name: "Search Flockence" });
      if (await search.isVisible()) {
        await search.click();
        await page.getByRole("dialog", { name: "Flockence search" }).waitFor();
        await snapshot(page, device + "-" + theme + "-search");
        await page.keyboard.press("Escape");
      }
    }
    await context.close();
  }
} finally {
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
// Collected problems still fail the redesigned revision, after every page has been captured.
const findings = report.filter((r) => r.finding);
if (collect && findings.length) {
  for (const f of findings) console.error(`${f.device} ${f.route ?? ""}: ${f.finding}`);
  if (process.env.VISUAL_REVISION === "after") process.exitCode = 1;
}
