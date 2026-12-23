// Eorzean scale units for the Etheirys atlas.
// Survival convention: 1 yalm = 1 Minecraft block (ilm for ilm, yalm for yalm, malm for malm).
// 1 yalm is roughly 0.9144 m (one yard); the atlas/world-source grid stores 1 block = 1 m, so
// yalm-based distances are the gameplay/navigation convention layered on the same block grid.

export const YALM_IN_METERS = 0.9144;
export const BLOCKS_PER_YALM = 1;
export const YALMS_PER_MALM = 1760;
export const ILMS_PER_YALM = 36;
export const ILMS_PER_MALM = YALMS_PER_MALM * ILMS_PER_YALM; // 63,360
export const BLOCKS_PER_MALM = YALMS_PER_MALM * BLOCKS_PER_YALM; // 1,760

const UNITS = {
  block: 1, blocks: 1,
  yalm: BLOCKS_PER_YALM, yalms: BLOCKS_PER_YALM,
  malm: BLOCKS_PER_MALM, malms: BLOCKS_PER_MALM,
  ilm: BLOCKS_PER_YALM / ILMS_PER_YALM, ilms: BLOCKS_PER_YALM / ILMS_PER_YALM,
  m: 1, meter: 1, meters: 1, metre: 1, metres: 1,
};

function toBlocks(value, unit) {
  const f = UNITS[String(unit).toLowerCase()];
  if (f === undefined) throw new Error("unknown Eorzean/metric unit '" + unit + "'");
  const v = Number(value);
  if (!Number.isFinite(v)) throw new TypeError("distance must be a finite number");
  return v * f;
}

/** Convert a distance in the given unit (default yalm) to yalms (= blocks). */
export function toYalms(value, unit = "yalm") { return toBlocks(value, unit) / BLOCKS_PER_YALM; }
/** Convert a distance in the given unit (default yalm) to malms. */
export function toMalms(value, unit = "yalm") { return toBlocks(value, unit) / BLOCKS_PER_MALM; }
/** Convert a distance in the given unit (default yalm) to ilms. */
export function toIlms(value, unit = "yalm") { return (toBlocks(value, unit) / BLOCKS_PER_YALM) * ILMS_PER_YALM; }
/** Convert malms to yalms (= blocks). */
export function fromMalms(malms) { return toYalms(malms, "malm"); }
/** Convert yalms to ilms. */
export function fromYalms(yalms) { return toIlms(yalms, "yalm"); }

/** Split a block distance into whole malms, whole yalms and whole ilms. */
export function splitEorzeanDistance(blocks) {
  const totalIlms = Math.round(Math.abs(Number(blocks)) * ILMS_PER_YALM / BLOCKS_PER_YALM);
  const malms = Math.floor(totalIlms / ILMS_PER_MALM);
  const rem = totalIlms - malms * ILMS_PER_MALM;
  const yalms = Math.floor(rem / ILMS_PER_YALM);
  const ilms = rem - yalms * ILMS_PER_YALM;
  return { sign: Number(blocks) < 0 ? -1 : 1, malms, yalms, ilms, total_yalms: Math.abs(Number(blocks)) / BLOCKS_PER_YALM };
}

/** Human-readable Eorzean distance, e.g. 9000 blocks -> "5 malms 200 yalms". */
export function formatEorzeanDistance(blocks) {
  const s = splitEorzeanDistance(blocks);
  const parts = [];
  if (s.malms) parts.push(s.malms + (s.malms === 1 ? " malm" : " malms"));
  if (s.yalms) parts.push(s.yalms + (s.yalms === 1 ? " yalm" : " yalms"));
  if (s.ilms || parts.length === 0) parts.push(s.ilms + (s.ilms === 1 ? " ilm" : " ilms"));
  return (s.sign < 0 ? "-" : "") + parts.join(" ");
}

/** Horizontal distance in blocks between two {x, z} points. */
export function horizontalDistance(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }

/** Compass bearing name from a to b (x east, z south). */
export function compassDirection(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  if (dx === 0 && dz === 0) return "here";
  const names = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
  const ang = (Math.atan2(dz, dx) * 180) / Math.PI; // 0 = east, 90 = south
  return names[((Math.round(ang / 45) % 8) + 8) % 8];
}
