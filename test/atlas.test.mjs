import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import {
  ROOT, MINECRAFT_BORDER, loadAtlas, validateAtlas, getRegionsByExpansion, getRegionsByDimension,
  findGateways, findRoute, resolveDimension, checkWorldSourceAnchors, summarize
} from "../src/atlas.mjs";

const atlas = loadAtlas();
const c = (id) => { const r = atlas.regionById.get(id); assert.ok(r, "region exists: " + id); return r.center; };

test("atlas validates cleanly", () => {
  const v = validateAtlas(atlas);
  assert.deepEqual(v.errors, []);
  assert.equal(v.ok, true);
});

test("scale is 1 block = 1 meter with x east, z south", () => {
  assert.equal(atlas.scale.blocks_per_meter, 1);
  assert.equal(atlas.scale.horizontal_axes.x, "east");
  assert.equal(atlas.scale.horizontal_axes.z, "south");
});

test("core Era IDs match etheirys-world-source and modern eras are extensible", () => {
  const ids = atlas.eras.map((e) => e.id);
  for (const e of ["era-00-amaurot", "era-01-pre-calamity", "era-02-post-calamity"]) assert.ok(ids.includes(e), e);
  atlas.eras.forEach((e, i) => assert.equal(e.index, i));
  assert.ok(ids.length >= 3);
});

test("dimensions cover Source, First, Thirteenth, Moon, Ultima Thule and all 13 shard slots", () => {
  for (const d of ["etheirys:source", "etheirys:first", "etheirys:thirteenth", "etheirys:mare_lamentorum", "etheirys:ultima_thule"]) assert.ok(atlas.dimensionById.has(d), d);
  for (let i = 1; i <= 13; i++) assert.ok(atlas.dimensions.some((d) => d.world_source_dimension === "shard_" + String(i).padStart(2, "0")), "shard " + i);
  assert.equal(atlas.dimensionById.get("etheirys:first").world_source_dimension, "shard_01");
  assert.equal(atlas.dimensionById.get("etheirys:thirteenth").world_source_dimension, "shard_13");
  assert.equal(atlas.dimensionById.get("etheirys:source").invisible_walls, false);
  assert.equal(resolveDimension("shard_13", atlas), "etheirys:thirteenth");
});

test("geographic cardinal invariants on the Source", () => {
  const aldenard = c("uldah");
  // Tural west of Aldenard, across the Indigo Deep
  for (const t of ["tuliyollal", "yok_tural", "xak_tural", "solution_nine", "tural"]) assert.ok(c(t).x < aldenard.x, t + " west of Aldenard");
  assert.ok(c("tuliyollal").x < c("indigo_deep").x && c("indigo_deep").x < c("limsa_lominsa").x, "Indigo Deep between Tural and Vylbrand");
  // Old Sharlayan northwest of Aldenard
  assert.ok(c("old_sharlayan").x < aldenard.x && c("old_sharlayan").z < aldenard.z, "Old Sharlayan northwest");
  // Ilsabard north/northeast of Aldenard
  for (const i of ["ilsabard", "garlemald"]) { assert.ok(c(i).z < aldenard.z, i + " north"); assert.ok(c(i).x >= aldenard.x, i + " not west"); }
  // Thavnair south of Ilsabard
  assert.ok(c("thavnair").z > c("ilsabard").z && c("thavnair").z > c("garlemald").z, "Thavnair south of Ilsabard");
  // Othard east of Ilsabard; Hingashi east of Othard
  assert.ok(c("othard").x > c("ilsabard").x && c("othard").x > c("garlemald").x, "Othard east of Ilsabard");
  for (const o of ["yanxia", "ruby_sea", "azim_steppe"]) assert.ok(c("hingashi").x > c(o).x, "Hingashi east of " + o);
  assert.ok(c("kugane").x > c("doma").x, "Kugane east of Doma");
  // Coerthas / Ishgard north of Thanalan
  assert.ok(c("ishgard").z < c("uldah").z && c("coerthas_central_highlands").z < c("thanalan").z, "Coerthas north of Thanalan");
  // Vylbrand west of Aldenard mainland; Mor Dhona north of the Black Shroud's south; Gyr Abania east of Mor Dhona
  assert.ok(c("limsa_lominsa").x < c("gridania").x, "Limsa west of Gridania");
  assert.ok(c("mor_dhona").z < c("south_shroud").z, "Mor Dhona north of South Shroud");
  assert.ok(c("ala_mhigo").x > c("mor_dhona").x, "Ala Mhigo east of Mor Dhona");
  assert.ok(c("azys_lla").y > 320 && c("sea_of_clouds").y > 320, "sky zones in the cloud/airship band");
  assert.ok(c("elpis").y > 1024, "Elpis in the upper sky");
});

test("all expansions ARR, HW, SB, ShB, EW, DT are represented", () => {
  for (const x of ["ARR", "HW", "SB", "ShB", "EW", "DT"]) assert.ok(getRegionsByExpansion(x, atlas).length > 0, x);
  assert.equal(getRegionsByExpansion("dawntrail", atlas).length, getRegionsByExpansion("DT", atlas).length);
  for (const id of ["uldah", "copperbell_mines", "tam_tara_deepcroft", "amdapor_keep", "lost_city_of_amdapor", "limsa_lominsa", "dzemael_darkhold", "crystal_tower", "indigo_deep",
    "ishgard", "azys_lla", "idyllshire", "rhalgrs_reach", "kugane", "bozja", "old_sharlayan", "alzadaals_legacy", "garlemald", "bestways_burrow", "watchers_palace", "elpis", "ultima_thule",
    "tuliyollal", "skydeep_cenote", "solution_nine", "living_memory", "crystarium", "eulmore", "mt_gulg", "amaurot_tempest", "the_empty", "fell_court_of_troia", "baron", "world_of_darkness", "contramemoria"])
    assert.ok(atlas.regionById.has(id), "listed region present: " + id);
});

test("regions group by dimension", () => {
  assert.ok(getRegionsByDimension("first", atlas).every((r) => r.dimension === "etheirys:first"));
  assert.ok(getRegionsByDimension("etheirys:thirteenth", atlas).length >= 5);
  assert.ok(getRegionsByDimension("moons", atlas).some((r) => r.id === "mare_lamentorum"));
});

test("every gateway endpoint resolves to a valid dimension and region, with required schema fields", () => {
  const fields = ["id", "name", "from", "to", "kind", "stability", "eras", "storyline_source", "aether_aspect", "notes"];
  for (const g of atlas.gateways) {
    for (const f of fields) assert.notEqual(g[f], undefined, g.id + "." + f);
    for (const side of ["from", "to"]) {
      assert.ok(atlas.dimensionById.has(g[side].dimension), g.id + "." + side + " dimension");
      const r = atlas.regionById.get(g[side].region);
      assert.ok(r, g.id + "." + side + " region");
      assert.equal(r.dimension, g[side].dimension);
    }
  }
});

test("required lore-grounded gateways are registered", () => {
  const has = (a, b) => atlas.gateways.some((g) => (g.from.region === a && g.to.region === b) || (g.from.region === b && g.to.region === a));
  assert.ok(has("crystal_tower", "crystarium"), "Crystal Tower <-> Crystarium");
  assert.ok(has("crystal_tower", "world_of_darkness"), "Crystal Tower <-> World of Darkness");
  assert.ok(atlas.gateways.some((g) => g.from.region === "lost_city_of_amdapor" && g.to.dimension === "etheirys:first"), "Amdapor <-> First");
  assert.ok(atlas.gateways.some((g) => g.from.region === "amdapor_keep" && g.to.dimension === "etheirys:thirteenth"), "Amdapor <-> Thirteenth");
  assert.ok(atlas.gateways.some((g) => g.from.region === "tam_tara_deepcroft" && g.to.dimension === "etheirys:thirteenth"), "Tam-Tara <-> Thirteenth");
  assert.ok(atlas.gateways.some((g) => g.id.includes("blm") && g.to.dimension === "etheirys:thirteenth"), "BLM Voidgate");
  assert.ok(atlas.gateways.some((g) => g.from.region === "dzemael_darkhold" && g.to.dimension === "etheirys:thirteenth"), "Dzemael <-> Thirteenth");
  assert.ok(has("alzadaals_legacy", "fell_court_of_troia") && has("alzadaals_legacy", "baron"), "Alzadaal <-> Troia/Baron");
  assert.ok(has("tower_of_babil", "mare_lamentorum") && has("lunar_subterrane", "red_moon"), "Babil -> Moon -> Red Moon");
  assert.ok(has("crystal_tower", "elpis"), "Crystal Tower time rift <-> Elpis");
  assert.ok(has("golden_city", "living_memory") && has("living_memory", "alexandria_ninth"), "Skydeep/Golden City <-> Living Memory / Ninth");
  assert.ok(has("old_sharlayan", "ultima_thule"), "Ragnarok <-> Ultima Thule");
  assert.ok(findGateways({ aspect: "void" }, atlas).length >= 6);
  assert.ok(findGateways({ dimension: "etheirys:first" }, atlas).length >= 2);
});

test("every coordinate sits inside Minecraft's ±29,999,984 world border", () => {
  const ok = (v) => Number.isFinite(v) && Math.abs(v) <= MINECRAFT_BORDER;
  for (const r of atlas.regions) { assert.ok(ok(r.center.x) && ok(r.center.z), r.id); }
  for (const g of atlas.gateways) for (const s of ["from", "to"]) assert.ok(ok(g[s].x) && ok(g[s].z), g.id + "." + s);
});

test("coordinates are labelled as calibrated macro-scale placeholders", () => {
  assert.ok(atlas.regions.every((r) => r.coordinate_status === "calibrated_macro_placeholder"));
});

test("anchors shared with etheirys-world-source match exactly (when sibling repo present)", () => {
  const res = checkWorldSourceAnchors(atlas, join(ROOT, "..", "etheirys-world-source"));
  assert.deepEqual(res.errors, []);
});

test("route Ul'dah -> The Crystarium crosses via the Crystal Tower gateway", () => {
  const r = findRoute("uldah", "crystarium", atlas);
  assert.equal(r.found, true);
  assert.ok(r.steps.some((s) => s.via === "gateway" && s.id === "gw_crystal_tower_crystarium"));
  assert.equal(r.dimensions[0], "etheirys:source");
  assert.equal(r.dimensions.at(-1), "etheirys:first");
  const noGw = findRoute("uldah", "crystarium", atlas, { gateways: false });
  assert.equal(noGw.found, false, "no corridor alone crosses dimensions");
});

test("route Ul'dah -> Troia uses a Void gateway (Tam-Tara / BLM / Alzadaal's Legacy)", () => {
  const r = findRoute("uldah", "fell_court_of_troia", atlas);
  assert.equal(r.found, true);
  const gw = r.steps.filter((s) => s.via === "gateway");
  assert.ok(gw.length >= 1);
  const voidIds = new Set(findGateways({ aspect: "void" }, atlas).map((g) => g.id));
  assert.ok(gw.every((s) => voidIds.has(s.id)));
  assert.ok(r.dimensions.includes("etheirys:thirteenth"));
  // Each named Void access path is individually usable.
  for (const start of ["tam_tara_deepcroft", "milvaneth_sacrarium", "alzadaals_legacy"]) {
    const rr = findRoute(start, "fell_court_of_troia", atlas);
    assert.equal(rr.found, true, start);
    assert.ok(rr.steps.some((s) => s.via === "gateway"), start + " crosses a gateway");
  }
});

test("routes reach the Moon, Elpis, Ultima Thule, the Ninth slot and Tural", () => {
  for (const dest of ["bestways_burrow", "elpis", "ultima_thule", "alexandria_ninth", "tuliyollal", "kugane", "red_moon", "amaurot_tempest", "the_empty"]) {
    const r = findRoute("uldah", dest, atlas);
    assert.equal(r.found, true, "uldah -> " + dest);
  }
  assert.ok(findRoute("uldah", "elpis", atlas).steps.some((s) => s.id === "gw_crystal_tower_elpis_time_rift"));
});

test("every region is reachable from Ul'dah across corridors and gateways", () => {
  const missing = atlas.regions.filter((r) => r.id !== "uldah" && !findRoute("uldah", r.id, atlas).found).map((r) => r.id);
  assert.deepEqual(missing, []);
});

test("era filter limits gateway traversal", () => {
  const r = findRoute("uldah", "crystarium", atlas, { era: "era-01-pre-calamity" });
  assert.equal(r.found, false, "no gateway to the First is open before the Calamity");
});

test("corridors declare zero invisible walls", () => {
  assert.ok(atlas.corridors.every((x) => x.invisible_walls === false));
  const modes = new Set(atlas.corridors.map((x) => x.mode));
  for (const m of ["overland", "sea_lane", "airship"]) assert.ok(modes.has(m), m);
});

test("CLI commands run", () => {
  const cli = join(ROOT, "src", "cli.mjs");
  const run = (...args) => execFileSync(process.execPath, [cli, ...args], { encoding: "utf8" });
  assert.match(run("validate"), /^OK atlas/);
  assert.match(run("summary"), /gateways: 16/);
  assert.match(run("regions", "--expansion", "ShB"), /crystarium/);
  assert.match(run("regions", "--dimension", "etheirys:thirteenth"), /fell_court_of_troia/);
  assert.match(run("gateways", "--aspect", "void"), /gw_tam_tara_thirteenth/);
  assert.match(run("route", "uldah", "crystarium"), /gw_crystal_tower_crystarium/);
  assert.equal(summarize(atlas).counts.gateways, atlas.gateways.length);
});

test("newly recalled locations: Mhach, Gold Saucer, Nym, Sylphlands", () => {
  for (const id of ["weeping_city_of_mhach", "yafaem_saltmoor", "manderville_gold_saucer", "floating_city_of_nym", "sylphlands"]) {
    const r = atlas.regionById.get(id);
    assert.ok(r, id);
    assert.equal(r.dimension, "etheirys:source");
    assert.equal(findRoute("uldah", id, atlas).found, true, "reachable: " + id);
  }
  const linked = (a, b, mode) => atlas.corridors.some((c) => ((c.from === a && c.to === b) || (c.from === b && c.to === a)) && (!mode || c.mode === mode));
  const mh = findRoute("weeping_city_of_mhach", "world_of_darkness", atlas);
  assert.ok(atlas.gateways.some((g) => g.id === "mhach_void_egress" && g.from.region === "weeping_city_of_mhach" && g.to.dimension === "etheirys:thirteenth" && g.aether_aspect === "void"));
  assert.ok(mh.steps.some((s) => s.id === "mhach_void_egress"));
  assert.ok(linked("weeping_city_of_mhach", "uldah", "airship") || linked("yafaem_saltmoor", "western_thanalan", "overland"));
  for (const city of ["uldah", "gridania", "limsa_lominsa"]) assert.ok(linked("manderville_gold_saucer", city, "airship"), "Gold Saucer airship to " + city);
  assert.ok(atlas.regionById.get("manderville_gold_saucer").tags.includes("leap_of_faith"));
  assert.ok(linked("floating_city_of_nym", "outer_la_noscea") && linked("floating_city_of_nym", "upper_la_noscea"));
  assert.ok(linked("sylphlands", "east_shroud") && linked("sylphlands", "gridania"));
  for (const id of ["floating_city_of_nym", "sylphlands"]) assert.ok(atlas.regionById.get(id).tags.includes("gold_saucer_leap_of_faith_venue"), id);
  for (const id of ["weeping_city_of_mhach", "floating_city_of_nym"]) assert.ok(atlas.regionById.get(id).tags.includes("war_of_the_magi"), id);
});
