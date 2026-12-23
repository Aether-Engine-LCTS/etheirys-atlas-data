// etheirys-atlas-data library: full-world Etheirys atlas loader, validator, filters and router.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export * from "./units.mjs";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const MINECRAFT_BORDER = 29999984;
export const REQUIRED_EXPANSIONS = ["ARR", "HW", "SB", "ShB", "EW", "DT"];
export const CORE_ERAS = ["era-00-amaurot", "era-01-pre-calamity", "era-02-post-calamity"];

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

/** Load the atlas from data/. */
export function loadAtlas(dataDir = join(ROOT, "data")) {
  const dims = readJson(join(dataDir, "dimensions.json"));
  const regs = readJson(join(dataDir, "regions.json"));
  const cors = readJson(join(dataDir, "corridors.json"));
  const gws = readJson(join(dataDir, "gateways.json"));
  const setPath = join(dataDir, "settlements.json");
  const sets = existsSync(setPath) ? readJson(setPath) : { settlements: [] };
  const atlas = {
    scale: dims.scale,
    minecraft_world_border: dims.minecraft_world_border,
    eras: dims.eras,
    dimensions: dims.dimensions,
    regions: regs.regions,
    corridors: cors.corridors,
    gateways: gws.gateways,
    settlements: sets.settlements ?? []
  };
  atlas.dimensionById = new Map(atlas.dimensions.map((d) => [d.id, d]));
  atlas.regionById = new Map(atlas.regions.map((r) => [r.id, r]));
  atlas.eraIds = new Set(atlas.eras.map((e) => e.id));
  atlas.settlementById = new Map(atlas.settlements.map((x) => [x.id, x]));
  return atlas;
}

const inside = (v) => Number.isFinite(v) && v >= -MINECRAFT_BORDER && v <= MINECRAFT_BORDER;

/** Validate referential integrity, bounds, era/expansion coverage. Returns { ok, errors, warnings, counts }. */
export function validateAtlas(atlas = loadAtlas(), opts = {}) {
  const errors = [], warnings = [];
  const dup = (arr, label) => {
    const seen = new Set();
    for (const x of arr) { if (seen.has(x.id)) errors.push("duplicate " + label + " id: " + x.id); seen.add(x.id); }
  };
  dup(atlas.dimensions, "dimension"); dup(atlas.regions, "region"); dup(atlas.corridors, "corridor"); dup(atlas.gateways, "gateway");
  dup(atlas.settlements ?? [], "settlement");

  if (atlas.scale?.blocks_per_meter !== 1) errors.push("scale must be 1 block = 1 meter");
  for (const e of CORE_ERAS) if (!atlas.eraIds.has(e)) errors.push("missing core era " + e);

  for (const d of atlas.dimensions) {
    if (!/^etheirys:[a-z0-9_]+$/.test(d.id)) errors.push("dimension id not namespaced: " + d.id);
    if (d.open_from_era && !atlas.eraIds.has(d.open_from_era)) errors.push(d.id + ": unknown open_from_era " + d.open_from_era);
  }
  for (const id of ["etheirys:source", "etheirys:first", "etheirys:thirteenth", "etheirys:mare_lamentorum", "etheirys:ultima_thule"])
    if (!atlas.dimensionById.has(id)) errors.push("missing dimension " + id);
  for (let i = 1; i <= 13; i++) {
    const nn = String(i).padStart(2, "0");
    if (!atlas.dimensions.some((d) => d.world_source_dimension === "shard_" + nn)) errors.push("missing reflection slot for shard_" + nn);
  }

  for (const r of atlas.regions) {
    if (!atlas.dimensionById.has(r.dimension)) errors.push(r.id + ": unknown dimension " + r.dimension);
    if (r.parent && !atlas.regionById.has(r.parent)) errors.push(r.id + ": unknown parent " + r.parent);
    for (const e of r.eras ?? []) if (!atlas.eraIds.has(e)) errors.push(r.id + ": unknown era " + e);
    const c = r.center ?? {};
    if (!inside(c.x) || !inside(c.z)) errors.push(r.id + ": center outside Minecraft world border");
    if (!Number.isFinite(c.y)) errors.push(r.id + ": center.y missing");
  }
  const exps = new Set(atlas.regions.flatMap((r) => r.expansions_present ?? [r.expansion]));
  for (const x of REQUIRED_EXPANSIONS) if (!exps.has(x)) errors.push("expansion not represented: " + x);

  for (const c of atlas.corridors) {
    const a = atlas.regionById.get(c.from), b = atlas.regionById.get(c.to);
    if (!a) errors.push(c.id + ": unknown corridor from " + c.from);
    if (!b) errors.push(c.id + ": unknown corridor to " + c.to);
    if (a && b && a.dimension !== b.dimension) errors.push(c.id + ": corridor crosses dimensions (use a gateway)");
    if (c.invisible_walls !== false) errors.push(c.id + ": corridors must declare invisible_walls: false");
  }

  const GW_FIELDS = ["id", "name", "from", "to", "kind", "stability", "eras", "storyline_source", "aether_aspect", "notes"];
  for (const g of atlas.gateways) {
    for (const f of GW_FIELDS) if (g[f] === undefined || g[f] === null) errors.push(g.id + ": missing gateway field " + f);
    for (const side of ["from", "to"]) {
      const ep = g[side] ?? {};
      if (!atlas.dimensionById.has(ep.dimension)) errors.push(g.id + "." + side + ": unknown dimension " + ep.dimension);
      const r = atlas.regionById.get(ep.region);
      if (!r) errors.push(g.id + "." + side + ": unknown region " + ep.region);
      else if (r.dimension !== ep.dimension) errors.push(g.id + "." + side + ": region " + ep.region + " is in " + r.dimension + ", not " + ep.dimension);
      for (const ax of ["x", "z"]) if (!inside(ep[ax])) errors.push(g.id + "." + side + ": " + ax + " outside Minecraft world border");
      if (!Number.isFinite(ep.y)) errors.push(g.id + "." + side + ": y missing");
    }
    for (const e of g.eras ?? []) if (!atlas.eraIds.has(e)) errors.push(g.id + ": unknown era " + e);
  }

  errors.push(...validateSettlements(atlas));

  // Anchor parity with etheirys-world-source, when the sibling repo is present.
  const wsRoot = opts.worldSourceRoot ?? join(ROOT, "..", "etheirys-world-source");
  const anchors = checkWorldSourceAnchors(atlas, wsRoot);
  errors.push(...anchors.errors);
  if (anchors.skipped) warnings.push(anchors.skipped);

  return {
    ok: errors.length === 0,
    errors, warnings,
    counts: { dimensions: atlas.dimensions.length, regions: atlas.regions.length, corridors: atlas.corridors.length, gateways: atlas.gateways.length, eras: atlas.eras.length, settlements: (atlas.settlements ?? []).length, villagers: (atlas.settlements ?? []).reduce((n, x) => n + (x.villager_count || 0), 0) },
    world_source_anchors: anchors
  };
}

/** Check that regions tagged world_source_landmark match etheirys-world-source layer0 landmarks exactly. */
export function checkWorldSourceAnchors(atlas, wsRoot) {
  const p = join(wsRoot, "layer0", "world.json");
  if (!existsSync(p)) return { checked: 0, errors: [], skipped: "etheirys-world-source not found at " + wsRoot + "; anchor parity skipped" };
  const world = readJson(p);
  const lm = new Map(world.landmarks.map((l) => [l.id, l]));
  const errors = [];
  let checked = 0;
  for (const r of atlas.regions) {
    if (!r.world_source_landmark) continue;
    const l = lm.get(r.world_source_landmark);
    if (!l) { errors.push(r.id + ": world_source_landmark " + r.world_source_landmark + " not in world-source"); continue; }
    checked++;
    if (l.x !== r.center.x || l.z !== r.center.z) errors.push(r.id + ": x/z " + r.center.x + "," + r.center.z + " differs from world-source " + l.x + "," + l.z);
  }
  if (world.scale?.blocks_per_meter !== atlas.scale?.blocks_per_meter) errors.push("scale differs from etheirys-world-source");
  const wsDims = new Set(world.dimensions.map((d) => d.id));
  for (const d of atlas.dimensions) if (d.world_source_dimension && !wsDims.has(d.world_source_dimension)) errors.push(d.id + ": world_source_dimension " + d.world_source_dimension + " unknown");
  return { checked, errors };
}

const norm = (s) => String(s ?? "").toLowerCase().replace(/[\s_-]+/g, "");
const EXP_ALIASES = { arr: "ARR", hw: "HW", heavensward: "HW", sb: "SB", stormblood: "SB", shb: "ShB", shadowbringers: "ShB", ew: "EW", endwalker: "EW", dt: "DT", dawntrail: "DT" };
export function normalizeExpansion(x) { return EXP_ALIASES[norm(x)] ?? x; }

export function getRegionsByExpansion(expansion, atlas = loadAtlas()) {
  const x = normalizeExpansion(expansion);
  return atlas.regions.filter((r) => (r.expansions_present ?? [r.expansion]).includes(x));
}

/** Accepts "etheirys:first", "first", "shard_01", "source", etc. */
export function resolveDimension(ref, atlas = loadAtlas()) {
  const s = String(ref);
  if (atlas.dimensionById.has(s)) return s;
  if (atlas.dimensionById.has("etheirys:" + s)) return "etheirys:" + s;
  const hit = atlas.dimensions.find((d) => d.world_source_dimension === s || d.minecraft_dimension === s);
  if (!hit) throw new Error("Unknown dimension '" + ref + "'. Known: " + atlas.dimensions.map((d) => d.id).join(", "));
  return hit.id;
}

export function getRegionsByDimension(dimension, atlas = loadAtlas()) {
  const id = resolveDimension(dimension, atlas);
  return atlas.regions.filter((r) => r.dimension === id);
}

/** Filter gateways. dimension matches either endpoint; aspect matches aether_aspect; region matches either endpoint; era filters by gateway eras. */
export function findGateways(filter = {}, atlas = loadAtlas()) {
  const dim = filter.dimension ? resolveDimension(filter.dimension, atlas) : null;
  return atlas.gateways.filter((g) => {
    if (dim && g.from.dimension !== dim && g.to.dimension !== dim) return false;
    if (filter.aspect && norm(g.aether_aspect) !== norm(filter.aspect)) return false;
    if (filter.region && g.from.region !== filter.region && g.to.region !== filter.region) return false;
    if (filter.kind && norm(g.kind) !== norm(filter.kind)) return false;
    if (filter.era && !(g.eras ?? []).includes(filter.era)) return false;
    return true;
  });
}

/** Resolve a region by id or name (case/space-insensitive). */
export function resolveRegion(ref, atlas = loadAtlas()) {
  const s = String(ref);
  if (atlas.regionById.has(s)) return s;
  const hit = atlas.regions.find((r) => norm(r.id) === norm(s) || norm(r.name) === norm(s));
  if (!hit) throw new Error("Unknown region '" + ref + "'");
  return hit.id;
}

export function buildGraph(atlas = loadAtlas(), opts = {}) {
  const adj = new Map(atlas.regions.map((r) => [r.id, []]));
  const add = (a, b, edge) => { if (adj.has(a) && adj.has(b)) adj.get(a).push({ to: b, ...edge }); };
  if (opts.corridors !== false) for (const c of atlas.corridors) {
    add(c.from, c.to, { via: "corridor", id: c.id, mode: c.mode });
    if (c.bidirectional !== false) add(c.to, c.from, { via: "corridor", id: c.id, mode: c.mode });
  }
  if (opts.gateways !== false) for (const g of atlas.gateways) {
    if (opts.era && !(g.eras ?? []).includes(opts.era)) continue;
    add(g.from.region, g.to.region, { via: "gateway", id: g.id, mode: g.kind });
    if (g.bidirectional !== false) add(g.to.region, g.from.region, { via: "gateway", id: g.id, mode: g.kind });
  }
  return adj;
}

/** BFS shortest route (fewest legs) across corridors and gateways. Returns { found, from, to, hops, steps, regions, dimensions }. */
export function findRoute(fromRef, toRef, atlas = loadAtlas(), opts = {}) {
  const from = resolveRegion(fromRef, atlas), to = resolveRegion(toRef, atlas);
  const adj = buildGraph(atlas, opts);
  const prev = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (cur === to) break;
    for (const e of adj.get(cur) ?? []) if (!prev.has(e.to)) { prev.set(e.to, { from: cur, edge: e }); queue.push(e.to); }
  }
  if (!prev.has(to)) return { found: false, from, to, hops: null, steps: [], regions: [], dimensions: [] };
  const steps = [];
  for (let cur = to; prev.get(cur); cur = prev.get(cur).from) { const p = prev.get(cur); steps.unshift({ from: p.from, to: cur, via: p.edge.via, id: p.edge.id, mode: p.edge.mode }); }
  const regions = [from, ...steps.map((s) => s.to)];
  const dimensions = [...new Set(regions.map((r) => atlas.regionById.get(r).dimension))];
  return { found: true, from, to, hops: steps.length, steps, regions, dimensions };
}

export function summarize(atlas = loadAtlas()) {
  const count = (arr, key) => arr.reduce((m, x) => { const k = typeof key === "function" ? key(x) : x[key]; m[k] = (m[k] ?? 0) + 1; return m; }, {});
  return {
    counts: { dimensions: atlas.dimensions.length, regions: atlas.regions.length, corridors: atlas.corridors.length, gateways: atlas.gateways.length, eras: atlas.eras.length, settlements: (atlas.settlements ?? []).length, villagers: (atlas.settlements ?? []).reduce((n, x) => n + (x.villager_count || 0), 0) },
    settlements_by_kind: count(atlas.settlements ?? [], "kind"),
    regions_by_dimension: count(atlas.regions, "dimension"),
    regions_by_expansion: count(atlas.regions, "expansion"),
    corridors_by_mode: count(atlas.corridors, "mode"),
    gateways_by_aspect: count(atlas.gateways, "aether_aspect")
  };
}

// ---- Settlements & villager population registry (Survival edition) ----

export const SETTLEMENT_KINDS = ["city", "town", "camp", "outpost", "tavern", "hamlet"];
export const VILLAGER_TYPES = ["desert", "plains", "savanna", "snow", "swamp", "taiga", "jungle"];
export const VILLAGER_PROFESSIONS = ["farmer", "armorer", "weaponsmith", "toolsmith", "cleric", "librarian", "butcher", "fisherman", "shepherd", "mason", "cartographer", "leatherworker", "fletcher"];
export const JOB_SITE_BLOCKS = ["composter", "blast_furnace", "grindstone", "smithing_table", "brewing_stand", "lectern", "smoker", "barrel", "loom", "stonecutter", "cartography_table", "cauldron", "fletching_table"];
export const PROFESSION_WORKSTATION = Object.freeze({
  farmer: "composter", armorer: "blast_furnace", weaponsmith: "grindstone", toolsmith: "smithing_table",
  cleric: "brewing_stand", librarian: "lectern", butcher: "smoker", fisherman: "barrel", shepherd: "loom",
  mason: "stonecutter", cartographer: "cartography_table", leatherworker: "cauldron", fletcher: "fletching_table"
});
const SETTLEMENT_FIELDS = ["id", "name", "region_id", "dimension", "x", "y", "z", "kind", "villager_type", "villager_count", "professions", "workstations", "beds", "notes"];

/** Validate the settlements registry. Returns an array of error strings. */
export function validateSettlements(atlas) {
  const errors = [];
  const list = atlas.settlements ?? [];
  for (const s of list) {
    const tag = "settlement " + (s.id ?? "<no id>");
    for (const f of SETTLEMENT_FIELDS) if (s[f] === undefined || s[f] === null) errors.push(tag + ": missing field " + f);
    if (typeof s.id === "string" && !/^[a-z0-9_]+$/.test(s.id)) errors.push(tag + ": id must be snake_case");
    const r = atlas.regionById.get(s.region_id);
    if (!r) errors.push(tag + ": unknown region_id " + s.region_id);
    else if (r.dimension !== s.dimension) errors.push(tag + ": region " + s.region_id + " is in " + r.dimension + ", not " + s.dimension);
    if (!atlas.dimensionById.has(s.dimension)) errors.push(tag + ": unknown dimension " + s.dimension);
    if (!inside(s.x) || !inside(s.z)) errors.push(tag + ": coordinates outside Minecraft world border");
    if (!Number.isFinite(s.y) || s.y < -64 || s.y > 319) errors.push(tag + ": y outside build height -64..319");
    if (!SETTLEMENT_KINDS.includes(s.kind)) errors.push(tag + ": invalid kind " + s.kind);
    if (!VILLAGER_TYPES.includes(s.villager_type)) errors.push(tag + ": invalid villager_type " + s.villager_type);
    if (!Number.isInteger(s.villager_count) || s.villager_count < 1) errors.push(tag + ": villager_count must be a positive integer");
    if (!Number.isInteger(s.beds) || s.beds < s.villager_count) errors.push(tag + ": beds must be an integer >= villager_count");
    if (!Array.isArray(s.professions) || s.professions.length === 0) errors.push(tag + ": professions must be a non-empty array");
    else for (const p of s.professions) if (!VILLAGER_PROFESSIONS.includes(p)) errors.push(tag + ": invalid profession " + p);
    if (!Array.isArray(s.workstations) || s.workstations.length === 0) errors.push(tag + ": workstations must be a non-empty array");
    else {
      for (const w of s.workstations) if (!JOB_SITE_BLOCKS.includes(w)) errors.push(tag + ": invalid workstation " + w);
      for (const p of s.professions ?? []) {
        const w = PROFESSION_WORKSTATION[p];
        if (w && !s.workstations.includes(w)) errors.push(tag + ": profession " + p + " needs workstation " + w);
      }
    }
  }
  // Settlements must not overlap each other's build footprints (same dimension, < 64 blocks apart).
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (a.dimension === b.dimension && Math.hypot(a.x - b.x, a.z - b.z) < 64) errors.push("settlements " + a.id + " and " + b.id + " overlap (< 64 blocks apart)");
  }
  return errors;
}

/** All settlements, optionally filtered by { region, kind, dimension }. */
export function getSettlements(filter = {}, atlas = loadAtlas()) {
  let list = atlas.settlements ?? [];
  if (filter.region) list = list.filter((s) => s.region_id === filter.region);
  if (filter.kind) list = list.filter((s) => s.kind === filter.kind);
  if (filter.dimension) { const d = resolveDimension(filter.dimension, atlas); list = list.filter((s) => s.dimension === d); }
  return list;
}

/** Look up a settlement by id or name (case/space/underscore-insensitive). */
export function resolveSettlement(ref, atlas = loadAtlas()) {
  const n = (v) => String(v ?? "").toLowerCase().replace(/[\s_'-]+/g, "");
  const k = n(ref);
  return (atlas.settlements ?? []).find((s) => n(s.id) === k || n(s.name) === k) ?? null;
}
