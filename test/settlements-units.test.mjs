import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import {
  loadAtlas, validateAtlas, getSettlements, resolveSettlement, validateSettlements,
  toYalms, toMalms, toIlms, fromMalms, formatEorzeanDistance, compassDirection,
  YALMS_PER_MALM, ILMS_PER_YALM, BLOCKS_PER_YALM, YALM_IN_METERS,
} from "../src/atlas.mjs";

const atlas = loadAtlas();

test("Eorzean units: 1 yalm = 1 block, 1 malm = 1,760 yalms, 1 ilm = 1/36 yalm", () => {
  assert.equal(BLOCKS_PER_YALM, 1);
  assert.equal(YALMS_PER_MALM, 1760);
  assert.equal(ILMS_PER_YALM, 36);
  assert.equal(YALM_IN_METERS, 0.9144);
  assert.equal(fromMalms(1), 1760);
  assert.equal(toMalms(1760), 1);
  assert.equal(toMalms(1, "malm"), 1);
  assert.equal(toYalms(2, "malm"), 3520);
  assert.equal(toIlms(1), 36);
  assert.equal(toIlms(1, "malm"), 63360);
  assert.equal(toYalms(36, "ilm"), 1);
  assert.throws(() => toYalms(1, "furlong"));
});

test("formatEorzeanDistance renders malms / yalms / ilms", () => {
  assert.equal(formatEorzeanDistance(0), "0 ilms");
  assert.equal(formatEorzeanDistance(1), "1 yalm");
  assert.equal(formatEorzeanDistance(1760), "1 malm");
  assert.equal(formatEorzeanDistance(9000), "5 malms 200 yalms");
  assert.equal(formatEorzeanDistance(0.5), "18 ilms");
  assert.equal(formatEorzeanDistance(1761.5), "1 malm 1 yalm 18 ilms");
});

test("settlements registry loads via loadAtlas() and getSettlements()", () => {
  assert.ok(Array.isArray(atlas.settlements));
  assert.ok(atlas.settlements.length >= 35, "at least 35 settlements");
  assert.equal(getSettlements({}, atlas).length, atlas.settlements.length);
  assert.equal(getSettlements({ kind: "city" }, atlas).every((s) => s.kind === "city"), true);
  assert.equal(resolveSettlement("Buscarron's Druthers", atlas)?.id, "buscarrons_druthers");
});

test("every named starter settlement is present on the Source", () => {
  const required = [
    "uldah", "lost_hope", "stonesthrow", "horizon", "black_brush_station", "camp_drybone", "little_ala_mhigo", "forgotten_springs", "ceruleum_processing_plant", "manderville_gold_saucer",
    "gridania", "buscarrons_druthers", "quarrymill", "hawthorne_hut", "bentbranch_meadows", "camp_tranquil", "hyrstmill", "fallgourd_float",
    "limsa_lominsa", "camp_overlook", "bronze_lake", "aleport", "swiftperch", "summerford_farms", "costa_del_sol", "wineport", "moraby_drydocks",
    "camp_dragonhead", "ishgard", "revenants_toll", "falcons_nest", "tailfeather", "anyx_trine", "idyllshire", "rhalgrs_reach", "kugane", "namai", "reunion", "old_sharlayan", "radz_at_han", "tuliyollal",
  ];
  for (const id of required) {
    const s = atlas.settlementById.get(id);
    assert.ok(s, "missing settlement " + id);
    assert.equal(s.dimension, "etheirys:source");
    assert.ok(atlas.regionById.has(s.region_id), id + " region_id resolves");
    assert.ok(s.villager_count >= 1);
  }
});

test("validateAtlas() checks settlement region_id, coordinates and villager data", () => {
  const v = validateAtlas(atlas);
  assert.deepEqual(v.errors, []);
  assert.equal(v.counts.settlements, atlas.settlements.length);
  assert.equal(v.counts.villagers, atlas.settlements.reduce((n, s) => n + s.villager_count, 0));

  const bad = { ...atlas, settlements: [{ ...atlas.settlements[0], id: "bad_one", region_id: "nowhere", x: 1e9, villager_type: "martian", professions: ["wizard"], workstations: ["furnace"] }] };
  const errs = validateSettlements(bad);
  assert.ok(errs.some((e) => e.includes("unknown region_id nowhere")));
  assert.ok(errs.some((e) => e.includes("outside Minecraft world border")));
  assert.ok(errs.some((e) => e.includes("invalid villager_type")));
  assert.ok(errs.some((e) => e.includes("invalid profession")));
  assert.ok(errs.some((e) => e.includes("invalid workstation")));
});

test("compassDirection uses x east, z south", () => {
  assert.equal(compassDirection({ x: 0, z: 0 }, { x: 0, z: -10 }), "N");
  assert.equal(compassDirection({ x: 0, z: 0 }, { x: 10, z: 10 }), "SE");
});

test("CLI settlements lists the registry", () => {
  const out = execFileSync(process.execPath, [join(atlas ? "." : ".", "src/cli.mjs"), "settlements", "--json"], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
  const list = JSON.parse(out);
  assert.equal(list.length, atlas.settlements.length);
});
