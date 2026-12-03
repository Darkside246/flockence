// Read-only scan of app/ pages and API routes. Usage: node scripts/modernization/route-inventory.mjs . out.json
import fs from "node:fs"; import path from "node:path";
const root = process.argv[2];
const walk = (d, f = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p, f) : f.push(p); } return f; };
const rel = p => path.relative(root, p).replaceAll("\\", "/");
const files = walk(path.join(root, "app"));
const pages = files.filter(f => /page\.tsx$/.test(f)).map(f => {
  const src = fs.readFileSync(f, "utf8");
  const route = "/" + rel(f).replace(/^app\/?/, "").replace(/\/?page\.tsx$/, "");
  const apis = [...new Set([...src.matchAll(/["'`](\/api\/[a-z0-9\-\/\[\]]+)/gi)].map(m => m[1].replace(/\/$/, "")))].sort();
  const comps = [...new Set([...src.matchAll(/from "@\/components\/([^"]+)"/g)].map(m => m[1]))].sort();
  const redirect = /redirect\(|router\.replace\(/.test(src) ? (src.match(/redirect\(["'`]([^"'`]+)/)?.[1] ?? "yes") : "";
  return { route, lines: src.split("\n").length, apis, comps, redirect, roleGate: /role|canManage|OWNER|MANAGER/.test(src) };
}).sort((a, b) => a.route.localeCompare(b.route));
const apis = files.filter(f => /route\.ts$/.test(f)).map(f => {
  const src = fs.readFileSync(f, "utf8");
  const route = "/" + rel(f).replace(/^app\//, "").replace(/\/route\.ts$/, "");
  const methods = [...src.matchAll(/export (?:async )?function (GET|POST|PUT|PATCH|DELETE)/g)].map(m => m[1]);
  const guard = ["requireCurrentUser", "studioAccess", "authorizeAuraIntegration", "Bearer", "platformAdministrator", "partnerSession", "PartnerSession", "signature", "Signature", "currentUserOrRoleResponse", "currentUserOrResponse", "agridataAccess", "platformAccess", "requirePlatform", "partnerSession", "METRICS_SECRET", "INTERNAL", "requireFarm", "withFarm", "runAsFarm"].filter(g => src.includes(g));
  const roles = [...new Set([...src.matchAll(/"(OWNER|MANAGER|SUPERVISOR|WORKER|VIEWER|STAFF)"/g)].map(m => m[1]))];
  return { route, methods, guard, roles, idem: /submissionId|idempot/i.test(src) };
}).sort((a, b) => a.route.localeCompare(b.route));
fs.writeFileSync(process.argv[3], JSON.stringify({ pages, apis }, null, 1));
console.log(pages.length, apis.length);
