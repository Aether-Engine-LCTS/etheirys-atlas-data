import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { verifyAtlasLayout, BEDROCK_MIN_Y, BEDROCK_MAX_Y, JAVA_MIN_Y, JAVA_MAX_Y } from "../src/stitcher.mjs";

const LAYOUT_PATH = path.join(path.dirname(new URL(import.meta.url).pathname), "../data/atlas_layout.json");
const layout = JSON.parse(fs.readFileSync(LAYOUT_PATH, "utf8"));

test("stitched atlas_layout.json places all 148 real-geometry zones", () => {
  assert.equal(layout.zoneCount, 148);
  assert.equal(layout.zones.length, 148);
  const ids = new Set(layout.zones.map((z) => z.territoryId));
  assert.equal(ids.size, 148);
  // Newly merged Dawntrail & Gold Saucer zones present
  assert.ok(ids.has(1188), "Kozama'uka (1188) placed");
  assert.ok(ids.has(1190), "Shaaloani (1190) placed");
  assert.ok(ids.has(144), "The Gold Saucer (144) placed");
  // Skipped Limsa decks present
  assert.ok(ids.has(128), "Limsa Upper Decks (128) placed");
  assert.ok(ids.has(129), "Limsa Lower Decks (129) placed");
});

test("zero bounding-box overlaps and all Y bounds valid for Bedrock & Java", () => {
  const res = verifyAtlasLayout(layout);
  assert.equal(res.overlapCount, 0);
  assert.deepEqual(res.errors, []);
  assert.equal(res.ok, true);
  for (const z of layout.zones) {
    assert.ok(z.bedrockClipMinY + z.bedrockYOffset >= BEDROCK_MIN_Y);
    assert.ok(z.bedrockClipMaxY + z.bedrockYOffset <= BEDROCK_MAX_Y);
    assert.ok(z.heightStats.rawMinY + z.javaYOffset >= JAVA_MIN_Y);
    assert.ok(z.heightStats.rawMaxY + z.javaYOffset <= JAVA_MAX_Y);
  }
});

test("all 4 custom dimensions populated with 1024-block void Bedrock spec", () => {
  const dimIds = layout.dimensions.map((d) => d.id);
  assert.deepEqual(dimIds, ["etheirys:source", "etheirys:first", "etheirys:cosmos", "etheirys:special"]);
  for (const d of layout.dimensions) {
    assert.equal(d.bedrock.min_y, -512);
    assert.equal(d.bedrock.height_range, 1024);
    assert.equal(d.bedrock.generator_type, "void");
    assert.equal(d.java.height, 4064);
    assert.ok(layout.zones.some((z) => z.dimension === d.id), `dimension ${d.id} has zones`);
  }
});

test("all valid zone-line endpoints resolved and Source->Moon flight gateway defined", () => {
  assert.ok(layout.zoneLinePortals.length >= 140, "at least 140 finite zone-line portals resolved");
  for (const p of layout.zoneLinePortals) {
    assert.ok(Number.isFinite(p.from.x) && Number.isFinite(p.from.z) && Number.isFinite(p.dest.x) && Number.isFinite(p.dest.z));
  }
  const moonGw = layout.dimensionGateways.find((g) => g.id === "source-upper-atmosphere-to-moon");
  assert.ok(moonGw, "Source -> Moon flight gateway exists");
  assert.equal(moonGw.fromDimension, "etheirys:source");
  assert.equal(moonGw.toDimension, "etheirys:cosmos");
  assert.equal(moonGw.toTerritoryId, 959);
  assert.ok(moonGw.minBedrockY >= 480);
  assert.ok(moonGw.destination && typeof moonGw.destination.x === "number");
});
