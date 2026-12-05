// Renders route-inventory JSON to markdown tables. Usage: node scripts/modernization/route-tables.mjs out.json pages.md apis.md
import fs from "node:fs";
const j = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const ws = r => {
  const m = [
    [/^\/$/, "1 Overview"], [/^\/operations$/, "2 Daily operations"],
    [/^\/(batches|housing|house|pens|movements)$/, "3 Flocks & housing"],
    [/^\/layers(\/packing)?$/, "4 Production · Layer"],
    [/^\/(health|vision|inspections)(\/|$)/, "5 Health & biosecurity"],
    [/^\/(inventory|suppliers)$/, "6 Inventory & supplies"], [/^\/finances$/, "7 Business & finances"],
    [/^\/(performance|layers\/performance|planning|trace|reports|farm-data)$/, "8 Intelligence & reports"],
    [/^\/studio/, "8 Intelligence & reports · AgriData Studio (partner/official, own shell)"],
    [/^\/(cameras|devices)$/, "9 Farm monitoring"],
    [/^\/(settings|settings\/plan|account|team|farm-setup|design-system)$/, "Settings & administration"],
    [/^\/platform$/, "Platform administration (operator only)"],
    [/^\/(login|signup|forgot-password|reset-password|partners)/, "Authentication"],
  ];
  return (m.find(([re]) => re.test(r)) ?? [, "UNMAPPED"])[1];
};
let out = "| Current route | Lines | Redirects to | APIs called by the page file | Shared components | Proposed workspace |\n|---|---:|---|---|---|---|\n";
for (const p of j.pages) out += `| \`${p.route}\` | ${p.lines} | ${p.redirect ? "`" + p.redirect + "`" : ""} | ${p.apis.map(a => "`" + a + "`").join(" ")} | ${p.comps.join(", ")} | ${ws(p.route)} |\n`;
fs.writeFileSync(process.argv[3], out);
let api = "| API route | Methods | Guard found in source | Role literals in source | Retry-safe key |\n|---|---|---|---|---|\n";
for (const a of j.apis) api += `| \`${a.route}\` | ${a.methods.join(" ")} | ${a.guard.join(", ") || "public sign-in flow (token in body/link)"} | ${a.roles.join(" ")} | ${a.idem ? "yes" : ""} |\n`;
fs.writeFileSync(process.argv[4], api);
console.log(j.pages.filter(p => ws(p.route) === "UNMAPPED").map(p => p.route));
