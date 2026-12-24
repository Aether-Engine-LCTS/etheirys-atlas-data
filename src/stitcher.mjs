// Deterministic true 1:1 Etheirys global atlas stitcher.
// Reads the merged FFXIV export (manifest.json + per-zone meta.json, heightmap.json, heightmap.f32.gz, surface.u8.gz)
// and places all 148 real-geometry zones across 4 story-grounded custom dimensions with zero bounding-box overlaps.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

export const BEDROCK_MIN_Y = -512;
export const BEDROCK_MAX_Y = 512;
export const BEDROCK_USABLE_MIN_Y = -508;
export const BEDROCK_USABLE_MAX_Y = 508;
export const BEDROCK_USABLE_SPAN = BEDROCK_USABLE_MAX_Y - BEDROCK_USABLE_MIN_Y; // 1016

export const JAVA_MIN_Y = -2032;
export const JAVA_MAX_Y = 2031;
export const JAVA_USABLE_MIN_Y = -2024;
export const JAVA_USABLE_MAX_Y = 2024;

export const CUSTOM_DIMENSIONS = [
  {
    id: "etheirys:source",
    name: "The Source (Etheirys)",
    bedrock: { min_y: BEDROCK_MIN_Y, height_range: 1024, generator_type: "void", default_biome: "minecraft:plains" },
    java: { min_y: JAVA_MIN_Y, height: 4064, logical_height: 4064 },
  },
  {
    id: "etheirys:first",
    name: "The First (Norvrandt)",
    bedrock: { min_y: BEDROCK_MIN_Y, height_range: 1024, generator_type: "void", default_biome: "minecraft:plains" },
    java: { min_y: JAVA_MIN_Y, height: 4064, logical_height: 4064 },
  },
  {
    id: "etheirys:cosmos",
    name: "The Sea of Stars & Ancient World",
    bedrock: { min_y: BEDROCK_MIN_Y, height_range: 1024, generator_type: "void", default_biome: "minecraft:the_end" },
    java: { min_y: JAVA_MIN_Y, height: 4064, logical_height: 4064 },
  },
  {
    id: "etheirys:special",
    name: "Eureka, Diadem & The Thirteenth",
    bedrock: { min_y: BEDROCK_MIN_Y, height_range: 1024, generator_type: "void", default_biome: "minecraft:basalt_deltas" },
    java: { min_y: JAVA_MIN_Y, height: 4064, logical_height: 4064 },
  },
];

const SPECIAL_IDS = new Set([
  732, 763, 795, 827, // Eureka Anemos, Pagos, Pyros, Hydatos
  512, 656, 901,      // The Diadem variants
  1071, 1140, 1166, 1168, // Thirteenth / Void trials (Storm's Crown, Voidcast Dais, Memory of Embers, Abyssal Fracture)
  777, 950,           // Ultimacy, G-Savior Deck
]);

const COSMOS_REGIONS = new Set([
  "The Sea of Stars",
  "The World Unsundered",
  "Unlost World",
]);

export function classifyDimension(territoryId, regionName) {
  if (regionName === "Norvrandt") return "etheirys:first";
  if (COSMOS_REGIONS.has(regionName)) return "etheirys:cosmos";
  if (SPECIAL_IDS.has(territoryId)) return "etheirys:special";
  return "etheirys:source";
}

// Macro geographic sector anchors (X = east, Z = south) so disconnected continents sit in lore-accurate bearings.
const SOURCE_SECTOR_ANCHORS = {
  "Yok Tural":           { x: -24000, z:  2000 },
  "Xak Tural":           { x: -24000, z: -6000 },
  "La Noscea":           { x:  -9000, z:  5000 },
  "Thanalan":            { x:      0, z:  6000 },
  "The Black Shroud":    { x:   6000, z:  1000 },
  "Mor Dhona":           { x:      0, z:     0 },
  "Coerthas":            { x:  -1000, z: -7000 },
  "Dravania":            { x:  -9000, z: -9000 },
  "Abalathia's Spine":   { x:   1000, z: -15000 },
  "The Northern Empty":  { x: -16000, z: -14000 },
  "Gyr Abania":          { x:  12000, z: -2000 },
  "Ilsabard":            { x:  16000, z: -10000 },
  "Othard":              { x:  26000, z: -2000 },
  "Hingashi":            { x:  32000, z:  4000 },
  "???":                 { x:  -4000, z: 16000 }, // Unnamed Island (Island Sanctuary)
};

function boxesOverlap(a, b, pad = 0) {
  return (
    a.minX - pad < b.maxX &&
    a.maxX + pad > b.minX &&
    a.minZ - pad < b.maxZ &&
    a.maxZ + pad > b.minZ
  );
}

function zoneBoundsAt(z, ox, oz) {
  return {
    minX: ox + z.minX,
    maxX: ox + z.maxX,
    minZ: oz + z.minZ,
    maxZ: oz + z.maxZ,
  };
}

/**
 * Find minimal translation from ideal (ox, oz) so that zone z does not overlap any box in placedBoxes.
 * Uses outward spiral search along cardinal & diagonal directions for minimal seam drift.
 */
function findNonOverlappingOrigin(z, idealOx, idealOz, placedBoxes, pad = 32) {
  const tryBox = zoneBoundsAt(z, idealOx, idealOz);
  if (!placedBoxes.some((b) => boxesOverlap(tryBox, b, pad))) {
    return { ox: Math.round(idealOx), oz: Math.round(idealOz), shifted: 0 };
  }

  // Deterministic spiral search with increasing radius
  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
    [2, 1], [2, -1], [-2, 1], [-2, -1],
    [1, 2], [-1, 2], [1, -2], [-1, -2],
  ];
  let best = null;
  // First try exact push-out distances from colliding boxes
  const candidates = [];
  for (const b of placedBoxes) {
    if (!boxesOverlap(tryBox, b, pad)) continue;
    const pushRight = b.maxX + pad - (idealOx + z.minX);
    const pushLeft = b.minX - pad - (idealOx + z.maxX);
    const pushDown = b.maxZ + pad - (idealOz + z.minZ);
    const pushUp = b.minZ - pad - (idealOz + z.maxZ);
    candidates.push([idealOx + pushRight, idealOz]);
    candidates.push([idealOx + pushLeft, idealOz]);
    candidates.push([idealOx, idealOz + pushDown]);
    candidates.push([idealOx, idealOz + pushUp]);
  }
  for (const [cx, cz] of candidates) {
    const rx = Math.round(cx), rz = Math.round(cz);
    const box = zoneBoundsAt(z, rx, rz);
    if (!placedBoxes.some((b) => boxesOverlap(box, b, pad))) {
      const dist = Math.hypot(rx - idealOx, rz - idealOz);
      if (!best || dist < best.shifted) best = { ox: rx, oz: rz, shifted: dist };
    }
  }
  if (best) return best;

  // Fallback spiral out to 120,000 blocks
  for (let step = 128; step <= 120000; step = Math.round(step * 1.25 + 64)) {
    for (const [dx, dz] of dirs) {
      const rx = Math.round(idealOx + dx * step);
      const rz = Math.round(idealOz + dz * step);
      const box = zoneBoundsAt(z, rx, rz);
      if (!placedBoxes.some((b) => boxesOverlap(box, b, pad))) {
        const dist = Math.hypot(rx - idealOx, rz - idealOz);
        if (!best || dist < best.shifted) best = { ox: rx, oz: rz, shifted: dist };
      }
    }
    if (best) return best;
  }
  throw new Error(`Could not place zone ${z.territoryId} without overlap`);
}

/**
 * Compute exact Y stats from heightmap.f32.gz + surface.u8.gz and determine optimal
 * Bedrock (-512..+512) and Java (-2032..+2031) vertical offsets + outlier clipping.
 */
function computeVerticalPlacement(zdir, hm, meta) {
  const hmBuf = zlib.gunzipSync(fs.readFileSync(path.join(zdir, hm.file)));
  const sfBuf = zlib.gunzipSync(fs.readFileSync(path.join(zdir, hm.surfaceFile)));
  const f32 = new Float32Array(hmBuf.buffer, hmBuf.byteOffset, hmBuf.byteLength / 4);

  let minY = Infinity, maxY = -Infinity;
  let tMinY = Infinity, tMaxY = -Infinity;
  const step = Math.max(1, Math.floor(f32.length / 200000));
  const ys = [];
  for (let i = 0; i < f32.length; i++) {
    const v = f32[i];
    if (!Number.isNaN(v)) {
      if (v < minY) minY = v;
      if (v > maxY) maxY = v;
      if (sfBuf[i] === 1) {
        if (v < tMinY) tMinY = v;
        if (v > tMaxY) tMaxY = v;
      }
      if (i % step === 0) ys.push(v);
    }
  }
  ys.sort((a, b) => a - b);
  const q = (p) => (ys.length ? ys[Math.min(ys.length - 1, Math.floor(p * ys.length))] : 0);

  const p001 = q(0.001), p999 = q(0.999);
  const p01 = q(0.01), p99 = q(0.99);
  const medianY = q(0.5);
  const rawSpan = maxY - minY;
  const span998 = p999 - p001;

  // Walkable anchors: aetherytes + zoneLines
  const anchorYs = [];
  for (const a of meta.aetherytes || []) anchorYs.push(a.position[1]);
  for (const zl of meta.zoneLines || []) anchorYs.push(zl.position[1]);
  const anchorMin = anchorYs.length ? Math.min(...anchorYs) : p01;
  const anchorMax = anchorYs.length ? Math.max(...anchorYs) : p99;

  // Choose Bedrock window [clipMinY, clipMaxY] in FFXIV Y coordinates (span <= 1016)
  let clipMinY = minY;
  let clipMaxY = maxY;
  let clipMode = "none";

  if (rawSpan <= BEDROCK_USABLE_SPAN) {
    clipMode = "none";
  } else if (span998 <= BEDROCK_USABLE_SPAN) {
    // Expand 99.8% window symmetrically up to 1016 to keep as much as possible
    const slack = BEDROCK_USABLE_SPAN - span998;
    clipMinY = Math.max(minY, p001 - slack / 2);
    clipMaxY = Math.min(maxY, clipMinY + BEDROCK_USABLE_SPAN);
    clipMinY = Math.max(minY, clipMaxY - BEDROCK_USABLE_SPAN);
    clipMode = "outlier-0.1pct";
  } else {
    // Extreme zone (>1016 even at 99.8%): preserve all walkable anchors + terrain core
    clipMode = "walkable-window";
    // Check if terrain-only fits inside 1016 (e.g. Eureka Pagos)
    if (Number.isFinite(tMinY) && (tMaxY - tMinY) <= BEDROCK_USABLE_SPAN && anchorMax <= tMaxY + 64 && anchorMin >= tMinY - 64) {
      const center = (tMinY + tMaxY) / 2;
      clipMinY = Math.max(minY, center - BEDROCK_USABLE_SPAN / 2);
      clipMaxY = Math.min(maxY, clipMinY + BEDROCK_USABLE_SPAN);
      clipMinY = Math.max(minY, clipMaxY - BEDROCK_USABLE_SPAN);
    } else {
      // Anchor window so all aetherytes & zoneLines fit with generous margin, preferring upper peaks/spires
      const desiredTop = Math.min(maxY, Math.max(p99, anchorMax + 256));
      clipMaxY = desiredTop;
      clipMinY = clipMaxY - BEDROCK_USABLE_SPAN;
      if (clipMinY > anchorMin - 64) {
        clipMinY = Math.max(minY, anchorMin - 64);
        clipMaxY = clipMinY + BEDROCK_USABLE_SPAN;
      }
      if (clipMaxY > maxY) {
        clipMaxY = maxY;
        clipMinY = maxY - BEDROCK_USABLE_SPAN;
      }
    }
  }

  // Choose bedrockYOffset so FFXIV Y=0 lands as close to Y=64 as possible while keeping [clipMinY, clipMaxY] inside [-508, +508]
  let bedrockYOffset = 64;
  if (clipMinY + bedrockYOffset < BEDROCK_USABLE_MIN_Y) {
    bedrockYOffset = Math.ceil(BEDROCK_USABLE_MIN_Y - clipMinY);
  }
  if (clipMaxY + bedrockYOffset > BEDROCK_USABLE_MAX_Y) {
    bedrockYOffset = Math.floor(BEDROCK_USABLE_MAX_Y - clipMaxY);
  }

  // Java (-2032..+2031): zero clipping needed for all 148 zones!
  let javaYOffset = 64;
  if (minY + javaYOffset < JAVA_USABLE_MIN_Y) javaYOffset = Math.ceil(JAVA_USABLE_MIN_Y - minY);
  if (maxY + javaYOffset > JAVA_USABLE_MAX_Y) javaYOffset = Math.floor(JAVA_USABLE_MAX_Y - maxY);

  return {
    bedrockYOffset,
    bedrockClipMinY: +clipMinY.toFixed(2),
    bedrockClipMaxY: +clipMaxY.toFixed(2),
    bedrockClipMode: clipMode,
    javaYOffset,
    heightStats: {
      rawMinY: +minY.toFixed(2),
      rawMaxY: +maxY.toFixed(2),
      rawSpan: +rawSpan.toFixed(2),
      p001: +p001.toFixed(2),
      p999: +p999.toFixed(2),
      span998: +span998.toFixed(2),
      p01: +p01.toFixed(2),
      p99: +p99.toFixed(2),
      medianY: +medianY.toFixed(2),
      terrainMinY: Number.isFinite(tMinY) ? +tMinY.toFixed(2) : null,
      terrainMaxY: Number.isFinite(tMaxY) ? +tMaxY.toFixed(2) : null,
      anchorMinY: +anchorMin.toFixed(2),
      anchorMaxY: +anchorMax.toFixed(2),
    },
  };
}

export function buildAtlasLayout(exportDir) {
  const manifest = JSON.parse(fs.readFileSync(path.join(exportDir, "manifest.json"), "utf8"));
  const realZones = manifest.zones.filter((z) => z.status !== "empty");

  // Load metadata + vertical stats for all 148 zones
  const zoneById = new Map();
  for (const z of realZones) {
    const zdir = path.join(exportDir, z.folder);
    const meta = JSON.parse(fs.readFileSync(path.join(zdir, "meta.json"), "utf8"));
    const hm = JSON.parse(fs.readFileSync(path.join(zdir, "heightmap.json"), "utf8"));
    const region = meta.placeNameRegion?.name || "???";
    const dimension = classifyDimension(z.territoryId, region);
    const vertical = computeVerticalPlacement(zdir, hm, meta);

    zoneById.set(z.territoryId, {
      territoryId: z.territoryId,
      name: z.name,
      placeName: z.placeName,
      zoneName: meta.placeNameZone?.name || z.placeName,
      region,
      expansion: meta.expansion ?? 0,
      dimension,
      folder: z.folder,
      minX: z.minX,
      maxX: z.maxX,
      minZ: z.minZ,
      maxZ: z.maxZ,
      width: z.width,
      depth: z.depth,
      filledCells: hm.filledCells || 0,
      layers: hm.layers || 1,
      rawAetherytes: meta.aetherytes || [],
      ...vertical,
    });
  }

  // Group zoneLines by unordered zone pair (within same dimension)
  const validZoneLines = (manifest.zoneLines || []).filter(
    (zl) =>
      zl.fromTerritoryId !== zl.destTerritoryId &&
      zoneById.has(zl.fromTerritoryId) &&
      zoneById.has(zl.destTerritoryId) &&
      Number.isFinite(zl.x) &&
      Number.isFinite(zl.z) &&
      Number.isFinite(zl.destX) &&
      Number.isFinite(zl.destZ)
  );

  // Build adjacency per dimension with ideal relative offsets:
  // If zone A has exit at (xA, zA) and dest in zone B at (xB, zB),
  // then for the seam to coincide in world coords: oxA + xA == oxB + xB => oxB - oxA = xA - xB.
  const dimZones = new Map(CUSTOM_DIMENSIONS.map((d) => [d.id, []]));
  for (const z of zoneById.values()) dimZones.get(z.dimension).push(z);

  const placedById = new Map();

  for (const dim of CUSTOM_DIMENSIONS) {
    const zones = dimZones.get(dim.id).sort((a, b) => a.territoryId - b.territoryId);
    const idSet = new Set(zones.map((z) => z.territoryId));
    const adj = new Map(zones.map((z) => [z.territoryId, new Map()]));

    for (const zl of validZoneLines) {
      if (!idSet.has(zl.fromTerritoryId) || !idSet.has(zl.destTerritoryId)) continue;
      // Edge from -> dest: ideal (oxDest - oxFrom) = zl.x - zl.destX
      const addEdge = (u, v, dx, dz) => {
        if (!adj.get(u).has(v)) adj.get(u).set(v, []);
        adj.get(u).get(v).push({ dx, dz });
      };
      addEdge(zl.fromTerritoryId, zl.destTerritoryId, zl.x - zl.destX, zl.z - zl.destZ);
      addEdge(zl.destTerritoryId, zl.fromTerritoryId, zl.destX - zl.x, zl.destZ - zl.z);
    }

    // Find connected components
    const visited = new Set();
    const components = [];
    for (const z of zones) {
      if (visited.has(z.territoryId)) continue;
      const comp = [];
      const q = [z.territoryId];
      visited.add(z.territoryId);
      while (q.length) {
        const u = q.shift();
        comp.push(u);
        for (const v of [...adj.get(u).keys()].sort((a, b) => a - b)) {
          if (!visited.has(v)) { visited.add(v); q.push(v); }
        }
      }
      components.push(comp);
    }
    // Place largest connected components first so overland continents get prime territory
    components.sort((a, b) => b.length - a.length || a[0] - b[0]);

    const placedBoxes = [];

    for (const comp of components) {
      // Pick hub root = highest degree, tie-break largest filledCells
      const rootId = [...comp].sort((a, b) => {
        const da = adj.get(a).size, db = adj.get(b).size;
        if (db !== da) return db - da;
        return zoneById.get(b).filledCells - zoneById.get(a).filledCells;
      })[0];
      const rootZone = zoneById.get(rootId);

      // Anchor coordinate for this component
      let anchorX = 0, anchorZ = 0;
      if (dim.id === "etheirys:source") {
        const sec = SOURCE_SECTOR_ANCHORS[rootZone.region] || { x: 0, z: 0 };
        anchorX = sec.x;
        anchorZ = sec.z;
      } else if (dim.id === "etheirys:cosmos") {
        // Put Mare Lamentorum right at (0, 0) so flying straight up from Source lands cleanly on the Moon!
        if (rootId === 959) { anchorX = 0; anchorZ = 0; }
        else { anchorX = 4000; anchorZ = 0; }
      }

      const rootPos = findNonOverlappingOrigin(rootZone, anchorX, anchorZ, placedBoxes, 256);
      const compOrigins = new Map([[rootId, { ox: rootPos.ox, oz: rootPos.oz }]]);
      placedBoxes.push(zoneBoundsAt(rootZone, rootPos.ox, rootPos.oz));

      // BFS through the component using zone-line seam vectors
      const bfs = [rootId];
      while (bfs.length) {
        const u = bfs.shift();
        const uOrigin = compOrigins.get(u);
        const neighbors = [...adj.get(u).keys()].sort((a, b) => a - b);
        for (const v of neighbors) {
          if (compOrigins.has(v)) continue;
          const samples = adj.get(u).get(v);
          const avgDx = samples.reduce((s, e) => s + e.dx, 0) / samples.length;
          const avgDz = samples.reduce((s, e) => s + e.dz, 0) / samples.length;
          const idealOx = uOrigin.ox + avgDx;
          const idealOz = uOrigin.oz + avgDz;
          const vZone = zoneById.get(v);
          const pos = findNonOverlappingOrigin(vZone, idealOx, idealOz, placedBoxes, 16);
          compOrigins.set(v, { ox: pos.ox, oz: pos.oz });
          placedBoxes.push(zoneBoundsAt(vZone, pos.ox, pos.oz));
          bfs.push(v);
        }
      }

      // Record finalized placed zones
      for (const id of comp) {
        const z = zoneById.get(id);
        const { ox, oz } = compOrigins.get(id);
        const worldBounds = zoneBoundsAt(z, ox, oz);
        const aetherytes = z.rawAetherytes.map((a) => ({
          instanceId: a.instanceId,
          baseId: a.baseId,
          localPosition: a.position,
          worldX: +(ox + a.position[0]).toFixed(2),
          bedrockY: +(Math.min(BEDROCK_USABLE_MAX_Y, Math.max(BEDROCK_USABLE_MIN_Y, a.position[1] + z.bedrockYOffset))).toFixed(2),
          javaY: +(a.position[1] + z.javaYOffset).toFixed(2),
          worldZ: +(oz + a.position[2]).toFixed(2),
        }));
        placedById.set(id, {
          territoryId: z.territoryId,
          name: z.name,
          placeName: z.placeName,
          zoneName: z.zoneName,
          region: z.region,
          expansion: z.expansion,
          dimension: z.dimension,
          folder: z.folder,
          worldOriginX: ox,
          worldOriginZ: oz,
          localBounds: { minX: z.minX, maxX: z.maxX, minZ: z.minZ, maxZ: z.maxZ },
          worldBounds,
          width: z.width,
          depth: z.depth,
          filledCells: z.filledCells,
          layers: z.layers,
          bedrockYOffset: z.bedrockYOffset,
          bedrockClipMinY: z.bedrockClipMinY,
          bedrockClipMaxY: z.bedrockClipMaxY,
          bedrockClipMode: z.bedrockClipMode,
          javaYOffset: z.javaYOffset,
          heightStats: z.heightStats,
          aetherytes,
        });
      }
    }
  }

  // Resolve all valid zone-line portals with exact world coordinates and seam distances
  const zoneLinePortals = validZoneLines.map((zl) => {
    const fromZ = placedById.get(zl.fromTerritoryId);
    const destZ = placedById.get(zl.destTerritoryId);
    const fromX = +(fromZ.worldOriginX + zl.x).toFixed(2);
    const fromZCoord = +(fromZ.worldOriginZ + zl.z).toFixed(2);
    const fromY = Number.isFinite(zl.y) ? zl.y : fromZ.heightStats.medianY;
    const destY = Number.isFinite(zl.destY) ? zl.destY : destZ.heightStats.medianY;
    const fromBedrockY = +(Math.min(BEDROCK_USABLE_MAX_Y, Math.max(BEDROCK_USABLE_MIN_Y, fromY + fromZ.bedrockYOffset))).toFixed(2);
    const fromJavaY = +(fromY + fromZ.javaYOffset).toFixed(2);

    const destX = +(destZ.worldOriginX + zl.destX).toFixed(2);
    const destZCoord = +(destZ.worldOriginZ + zl.destZ).toFixed(2);
    const destBedrockY = +(Math.min(BEDROCK_USABLE_MAX_Y, Math.max(BEDROCK_USABLE_MIN_Y, destY + destZ.bedrockYOffset))).toFixed(2);
    const destJavaY = +(destY + destZ.javaYOffset).toFixed(2);

    const sameDim = fromZ.dimension === destZ.dimension;
    const seamDistance = sameDim ? +Math.hypot(destX - fromX, destZCoord - fromZCoord).toFixed(2) : null;
    return {
      exitInstanceId: zl.exitInstanceId,
      fromTerritoryId: zl.fromTerritoryId,
      fromPlaceName: fromZ.placeName,
      fromDimension: fromZ.dimension,
      from: { x: fromX, bedrockY: fromBedrockY, javaY: fromJavaY, z: fromZCoord },
      destTerritoryId: zl.destTerritoryId,
      destPlaceName: destZ.placeName,
      destDimension: destZ.dimension,
      dest: { x: destX, bedrockY: destBedrockY, javaY: destJavaY, z: destZCoord },
      seamDistance,
      mode: sameDim && seamDistance <= 64 ? "seamless" : "portal",
    };
  });

  // Helper to get a zone's spawn/hub point (first aetheryte or center of worldBounds)
  const hubPoint = (id) => {
    const z = placedById.get(id);
    if (!z) return null;
    if (z.aetherytes.length > 0) {
      const a = z.aetherytes[0];
      return { x: Math.round(a.worldX), bedrockY: Math.round(a.bedrockY) + 2, javaY: Math.round(a.javaY) + 2, z: Math.round(a.worldZ) };
    }
    return {
      x: Math.round((z.worldBounds.minX + z.worldBounds.maxX) / 2),
      bedrockY: Math.round(z.heightStats.medianY + z.bedrockYOffset) + 2,
      javaY: Math.round(z.heightStats.medianY + z.javaYOffset) + 2,
      z: Math.round((z.worldBounds.minZ + z.worldBounds.maxZ) / 2),
    };
  };

  // Story-grounded dimension gateways (including Source -> Moon high-altitude flight!)
  const mareHub = hubPoint(959);
  const morDhonaHub = hubPoint(156);
  const crystariumHub = hubPoint(819);
  const sharlayanHub = hubPoint(962);
  const ultimaHub = hubPoint(960);
  const elpisHub = hubPoint(961);
  const kuganeHub = hubPoint(628);
  const eurekaHub = hubPoint(732);
  const radzHub = hubPoint(963);
  const voidHub = hubPoint(1140);

  const dimensionGateways = [
    {
      id: "source-upper-atmosphere-to-moon",
      name: "Upper Atmosphere -> Mare Lamentorum (Fly to the Moon)",
      trigger: "altitude",
      fromDimension: "etheirys:source",
      minBedrockY: 480,
      minJavaY: 1800,
      toDimension: "etheirys:cosmos",
      toTerritoryId: 959,
      toPlaceName: "Mare Lamentorum",
      destination: mareHub,
      note: "Fly or build above Y=480 in The Source to break atmosphere and arrive on Mare Lamentorum.",
    },
    {
      id: "moon-descent-to-source",
      name: "Mare Lamentorum -> The Source (Orbital Re-entry)",
      trigger: "altitude_low",
      fromDimension: "etheirys:cosmos",
      maxBedrockY: -480,
      toDimension: "etheirys:source",
      toTerritoryId: 962,
      toPlaceName: "Old Sharlayan",
      destination: sharlayanHub ? { ...sharlayanHub, bedrockY: 440 } : null,
    },
    {
      id: "crystal-tower-to-first",
      name: "Mor Dhona (Crystal Tower) <-> The Crystarium (The First)",
      trigger: "portal",
      fromDimension: "etheirys:source",
      fromTerritoryId: 156,
      from: morDhonaHub,
      toDimension: "etheirys:first",
      toTerritoryId: 819,
      to: crystariumHub,
    },
    {
      id: "sharlayan-to-ultima-thule",
      name: "Old Sharlayan (Ragnarok) <-> Ultima Thule",
      trigger: "portal",
      fromDimension: "etheirys:source",
      fromTerritoryId: 962,
      from: sharlayanHub,
      toDimension: "etheirys:cosmos",
      toTerritoryId: 960,
      to: ultimaHub,
    },
    {
      id: "mor-dhona-to-elpis",
      name: "Crystal Tower -> Elpis (The World Unsundered)",
      trigger: "portal",
      fromDimension: "etheirys:source",
      fromTerritoryId: 156,
      from: morDhonaHub,
      toDimension: "etheirys:cosmos",
      toTerritoryId: 961,
      to: elpisHub,
    },
    {
      id: "kugane-to-eureka",
      name: "Kugane Pier <-> Eureka Anemos",
      trigger: "portal",
      fromDimension: "etheirys:source",
      fromTerritoryId: 628,
      from: kuganeHub,
      toDimension: "etheirys:special",
      toTerritoryId: 732,
      to: eurekaHub,
    },
    {
      id: "radz-to-thirteenth",
      name: "Radz-at-Han (Voidgate) <-> The Thirteenth",
      trigger: "portal",
      fromDimension: "etheirys:source",
      fromTerritoryId: 963,
      from: radzHub,
      toDimension: "etheirys:special",
      toTerritoryId: 1140,
      to: voidHub,
    },
  ];

  const placedZones = [...placedById.values()].sort((a, b) => a.territoryId - b.territoryId);

  return {
    schemaVersion: "1.0.0",
    generatedUtc: new Date().toISOString(),
    sourceExport: path.basename(exportDir),
    zoneCount: placedZones.length,
    totalFilledCells: placedZones.reduce((s, z) => s + z.filledCells, 0),
    dimensions: CUSTOM_DIMENSIONS,
    zones: placedZones,
    zoneLinePortals,
    dimensionGateways,
  };
}

export function verifyAtlasLayout(layout) {
  const errors = [];
  const byDim = new Map();
  for (const z of layout.zones) {
    if (!Number.isFinite(z.worldOriginX) || !Number.isFinite(z.worldOriginZ) ||
        !Number.isFinite(z.worldBounds?.minX) || !Number.isFinite(z.worldBounds?.maxX) ||
        !Number.isFinite(z.worldBounds?.minZ) || !Number.isFinite(z.worldBounds?.maxZ)) {
      errors.push(`Zone ${z.territoryId} (${z.placeName}) has non-finite world bounds`);
    }
    if (!byDim.has(z.dimension)) byDim.set(z.dimension, []);
    byDim.get(z.dimension).push(z);

    // Check Bedrock Y bounds
    const bMin = z.bedrockClipMinY + z.bedrockYOffset;
    const bMax = z.bedrockClipMaxY + z.bedrockYOffset;
    if (bMin < BEDROCK_MIN_Y || bMax > BEDROCK_MAX_Y) {
      errors.push(`Zone ${z.territoryId} (${z.placeName}) Bedrock Y [${bMin.toFixed(1)}..${bMax.toFixed(1)}] exceeds [-512..512]`);
    }
    // Check Java Y bounds
    const jMin = z.heightStats.rawMinY + z.javaYOffset;
    const jMax = z.heightStats.rawMaxY + z.javaYOffset;
    if (jMin < JAVA_MIN_Y || jMax > JAVA_MAX_Y) {
      errors.push(`Zone ${z.territoryId} (${z.placeName}) Java Y [${jMin.toFixed(1)}..${jMax.toFixed(1)}] exceeds [-2032..2031]`);
    }
  }

  // Check zero 2D bounding-box overlaps per dimension
  let overlapCount = 0;
  for (const [dim, list] of byDim.entries()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (boxesOverlap(list[i].worldBounds, list[j].worldBounds, 0)) {
          overlapCount++;
          errors.push(`Overlap in ${dim}: ${list[i].territoryId} (${list[i].placeName}) vs ${list[j].territoryId} (${list[j].placeName})`);
        }
      }
    }
  }

  const placedIds = new Set(layout.zones.map((z) => z.territoryId));
  for (const p of layout.zoneLinePortals) {
    if (!placedIds.has(p.fromTerritoryId) || !placedIds.has(p.destTerritoryId)) {
      errors.push(`Unresolved zone-line portal ${p.exitInstanceId}: ${p.fromTerritoryId} -> ${p.destTerritoryId}`);
    }
  }

  return { ok: errors.length === 0, overlapCount, errors };
}

// CLI entrypoint when run directly
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const exportDir = process.argv[2] || "/workspace/etheirys-export-data/etheirys-export";
  const outPath = process.argv[3] || path.join(path.dirname(new URL(import.meta.url).pathname), "../data/atlas_layout.json");
  const layout = buildAtlasLayout(exportDir);
  const check = verifyAtlasLayout(layout);
  if (!check.ok) {
    console.error("Verification failed:", check.errors.slice(0, 20));
    process.exit(1);
  }
  fs.writeFileSync(outPath, JSON.stringify(layout, null, 2) + "\n", "utf8");
  const dimCounts = {};
  for (const z of layout.zones) dimCounts[z.dimension] = (dimCounts[z.dimension] || 0) + 1;
  const seamless = layout.zoneLinePortals.filter((p) => p.mode === "seamless").length;
  console.log(`Wrote ${outPath}: ${layout.zoneCount} zones, ${(layout.totalFilledCells / 1e6).toFixed(2)}M filled cells`);
  console.log("Dimensions:", dimCounts);
  console.log(`Zone-line portals: ${layout.zoneLinePortals.length} (${seamless} seamless <=64b, ${layout.zoneLinePortals.length - seamless} portal)`);
  console.log("Overlaps:", check.overlapCount);
}
