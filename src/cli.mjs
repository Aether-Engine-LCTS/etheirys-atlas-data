#!/usr/bin/env node
// etheirys-atlas CLI: validate | summary | regions | gateways | route | settlements
import { loadAtlas, validateAtlas, getRegionsByExpansion, getRegionsByDimension, findGateways, findRoute, summarize, resolveDimension, getSettlements, formatEorzeanDistance } from "./atlas.mjs";
import { horizontalDistance, compassDirection } from "./units.mjs";

const argv = process.argv.slice(2);
const cmd = argv[0];
const flags = {};
const pos = [];
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith("--")) { const [k, v] = a.slice(2).split("="); flags[k] = v ?? (argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true); }
  else pos.push(a);
}
const json = !!flags.json;
const usage = "Usage:\n  etheirys-atlas validate [--json]\n  etheirys-atlas summary [--json]\n  etheirys-atlas regions [--expansion ARR|HW|SB|ShB|EW|DT] [--dimension <dim>] [--json]\n  etheirys-atlas gateways [--dimension <dim>] [--aspect void|light|astral|temporal|...] [--region <id>] [--json]\n  etheirys-atlas route <from-region> <to-region> [--era <era-id>] [--no-gateways] [--json]\n  etheirys-atlas settlements [--kind city|town|camp|outpost|tavern|hamlet] [--region <id>] [--from <settlement-id>] [--json]";

try {
  const atlas = loadAtlas();
  if (cmd === "validate") {
    const v = validateAtlas(atlas);
    if (json) console.log(JSON.stringify(v, null, 2));
    else {
      console.log((v.ok ? "OK" : "FAIL") + " atlas: " + Object.entries(v.counts).map(([k, n]) => n + " " + k).join(", "));
      console.log("world-source anchor parity: " + v.world_source_anchors.checked + " anchors checked" + (v.world_source_anchors.skipped ? " (skipped)" : ""));
      for (const w of v.warnings) console.log("warning: " + w);
      for (const e of v.errors) console.log("error: " + e);
    }
    process.exitCode = v.ok ? 0 : 1;
  } else if (cmd === "summary") {
    const s = summarize(atlas);
    if (json) console.log(JSON.stringify(s, null, 2));
    else for (const [k, v] of Object.entries(s)) { console.log(k + ":"); for (const [a, b] of Object.entries(v)) console.log("  " + a + ": " + b); }
  } else if (cmd === "settlements") {
    const list = getSettlements({ kind: flags.kind, region: flags.region }, atlas);
    const origin = atlas.settlementById.get(flags.from || "uldah") ?? atlas.settlementById.get("uldah");
    if (json) console.log(JSON.stringify(list, null, 2));
    else {
      for (const s of list) {
        const d = origin ? horizontalDistance(origin, s) : 0;
        const dir = origin ? compassDirection(origin, s) : "";
        console.log([s.id.padEnd(28), s.kind.padEnd(8), s.region_id.padEnd(28), ("(" + s.x + ", " + s.y + ", " + s.z + ")").padEnd(30), String(s.villager_count).padStart(3) + " villagers", (origin && s.id !== origin.id ? formatEorzeanDistance(d) + " " + dir + " of " + origin.name : "").padEnd(40), s.name].join(" "));
      }
      console.log(list.length + " settlements, " + list.reduce((n, s) => n + s.villager_count, 0) + " villagers");
    }
  } else if (cmd === "regions") {
    let list = atlas.regions;
    if (flags.expansion) { const ids = new Set(getRegionsByExpansion(flags.expansion, atlas).map((r) => r.id)); list = list.filter((r) => ids.has(r.id)); }
    if (flags.dimension) { const ids = new Set(getRegionsByDimension(flags.dimension, atlas).map((r) => r.id)); list = list.filter((r) => ids.has(r.id)); }
    if (json) console.log(JSON.stringify(list, null, 2));
    else { for (const r of list) console.log([r.id.padEnd(28), r.expansion.padEnd(4), r.dimension.padEnd(26), ("(" + r.center.x + ", " + r.center.y + ", " + r.center.z + ")").padEnd(28), r.name].join(" ")); console.log(list.length + " regions"); }
  } else if (cmd === "gateways") {
    const list = findGateways({ dimension: flags.dimension, aspect: flags.aspect, region: flags.region }, atlas);
    if (json) console.log(JSON.stringify(list, null, 2));
    else { for (const g of list) console.log([g.id.padEnd(40), g.aether_aspect.padEnd(10), g.stability.padEnd(12), g.from.dimension + "/" + g.from.region + " <-> " + g.to.dimension + "/" + g.to.region].join(" ")); console.log(list.length + " gateways"); }
  } else if (cmd === "route") {
    if (pos.length < 2) throw new Error("route needs <from> <to>");
    const r = findRoute(pos[0], pos[1], atlas, { era: flags.era, gateways: !flags["no-gateways"] });
    if (json) console.log(JSON.stringify(r, null, 2));
    else if (!r.found) { console.log("No route from " + r.from + " to " + r.to); process.exitCode = 2; }
    else {
      console.log(r.from + " -> " + r.to + ": " + r.hops + " legs; dimensions: " + r.dimensions.join(", "));
      for (const s of r.steps) console.log("  " + s.from + " -> " + s.to + "  [" + s.via + " " + s.id + ", " + s.mode + "]");
    }
  } else { console.log(usage); process.exitCode = cmd ? 1 : 0; }
} catch (e) { console.error("error: " + e.message); process.exitCode = 1; }
