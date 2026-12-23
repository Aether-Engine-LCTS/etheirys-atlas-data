# etheirys-atlas-data

The **full-world geographic atlas** for the FFXIV anchor world of the #OneMoment Minecraft / Vexel project: every relevant region of the Warrior of Light's journey, from ARR through Heavensward, Stormblood, Shadowbringers, Endwalker and Dawntrail, placed in true continuous geography, plus **The First**, **The Thirteenth**, the Moon and Ultima Thule, joined by an extensible, lore-grounded **dimensional gateway registry**.

Plain Node ESM, **zero dependencies**, no \`node_modules\`. Built by Glasswing.

> **An extensible foundation, not a limit.** Every region, corridor and gateway listed here is a starting point. The atlas is designed to grow additively: more Source zones, more gateways remembered from the storylines, and the other reflection slots as they are explored. Nothing here walls the world off.

## Coordinate system (shared with etheirys-world-source)

- **1 block = 1 meter.** Nothing is shrunk because the target is Minecraft.
- \`x\` = east, \`z\` = south, \`y\` = up (blocks). Sea level is \`y = 63\`.
- Every coordinate is kept inside Minecraft's world border, **±29,999,984**.
- Regions tagged \`world_source_landmark\` reuse the exact \`x\`/\`z\` of the matching landmark in [etheirys-world-source](https://github.com/Aether-Engine-LCTS/etheirys-world-source) \`layer0/world.json\` (Ul'dah, Copperbell Mines, Ishgard, Limsa Lominsa, Gridania, Toto-Rak, Tam-Tara Deepcroft, Amaurot anchor, Garlemald). \`validate\` checks this parity whenever the sibling repo sits next to this one.
- **All numeric coordinates and elevations are calibrated macro-scale placeholders** (\`"coordinate_status": "calibrated_macro_placeholder"\`), laid out to honour true relative geography and ready to be refined against lore measurements.

## Eorzean scale units (`src/units.mjs`)

The Survival edition uses the Eorzean convention **ilm for ilm, yalm for yalm, malm for malm**:

- **1 yalm = 1 Minecraft block** (1 yalm is about 0.9144 m, one yard).
- **1 malm = 1,760 yalms = 1,760 blocks.**
- **1 ilm = 1/36 yalm.**

Helpers: `toYalms`, `toMalms`, `toIlms`, `fromMalms`, `fromYalms`, `splitEorzeanDistance`, `formatEorzeanDistance`, `horizontalDistance`, `compassDirection` (re-exported from `src/atlas.mjs`). The stored grid itself stays 1 block = 1 m as shared with etheirys-world-source; the yalm convention is the gameplay/navigation layer on the same block grid.

## Eras

| Era | Status |
| --- | --- |
| \`era-00-amaurot\` | From etheirys-world-source (Elpis lives here) |
| \`era-01-pre-calamity\` | From etheirys-world-source |
| \`era-02-post-calamity\` | From etheirys-world-source (ARR) |
| \`era-03-heavensward\` … \`era-07-dawntrail\` | Proposed additive modern Eras, to append to world-source \`eras/\` when adopted |

## Data files

| File | Contents |
| --- | --- |
| \`data/dimensions.json\` | Era registry and dimensions: \`etheirys:source\` (full continuous planet surface, sky islands and seas, no invisible walls), \`etheirys:first\` (Norvrandt, The Empty, Flood-of-Light expanse), \`etheirys:thirteenth\` (the Void), \`etheirys:mare_lamentorum\` (the Moon, linked to the Source space band at \`y >= 10000\`), \`etheirys:ultima_thule\`, and reflection slots \`etheirys:shard_02\` … \`etheirys:shard_12\` (the Ninth carries the Alexandria tie-in). Each dimension maps to its world-source id (\`source\`, \`shard_01\` … \`shard_13\`, \`moons\`) and its Minecraft dimension name. |
| \`data/regions.json\` | Regions with dimension, continent, kind, expansion, Eras, center \`{x, y, z}\`, radius, biome and elevation band. Tural lies west across the Indigo Deep; Aldenard/Eorzea is center-west; Old Sharlayan is northwest; Ilsabard is north-center; Thavnair lies south of Ilsabard; Othard is east; Hingashi is far east. |
| \`data/corridors.json\` | Overland passes, sea lanes, airship routes, boat and cave links between regions. Every corridor declares \`invisible_walls: false\`. |
| \`data/settlements.json\` | Populated Source settlements (cities, towns, camps, outposts, taverns, hamlets) with vanilla villager population data for the Survival edition: \`id\`, \`name\`, \`region_id\`, \`dimension\`, \`x\`/\`y\`/\`z\`, \`kind\`, \`villager_type\`, \`villager_count\`, \`professions\`, \`workstations\`, \`beds\`, \`notes\`. Extensible: append entries whose \`region_id\` exists in \`regions.json\`. |
| \`data/gateways.json\` | Dimensional gateways: \`id\`, \`name\`, \`from\`/\`to\` (\`dimension\`, \`region\`, \`x\`, \`y\`, \`z\`), \`kind\`, \`stability\`, \`eras\`, \`storyline_source\`, \`aether_aspect\`, \`notes\`. |

### Gateways (starter registry)

- Crystal Tower (Mor Dhona) <-> The Crystarium (The First)
- Inside the Crystal Tower <-> World of Darkness (The Thirteenth)
- Amdapor <-> The First (Light-aspected echoes) and Amdapor Keep <-> The Thirteenth (Diabolos / Voidsent rifts)
- Tam-Tara Deepcroft <-> The Thirteenth
- Black Mage questline Voidgate (Milvaneth Sacrarium, Southern Thanalan) <-> The Thirteenth
- Dzemael Darkhold <-> The Thirteenth (Batraal / Voidsent)
- Alzadaal's Legacy / Isle of Haam underwater Voidgate <-> Fell Court of Troia and Zero's Domain / Baron
- Tower of Babil <-> Mare Lamentorum, and Lunar Subterrane <-> Red Moon (The Thirteenth)
- Crystal Tower / Elpis time rift <-> Elpis (\`era-00-amaurot\`)
- Golden City / Skydeep Cenote <-> Living Memory, and Living Memory <-> Alexandria (Ninth reflection)
- Ragnarok (Old Sharlayan) <-> Ultima Thule
- Weeping City of Mhach (Yafaem Saltmoor) <-> The Thirteenth (`mhach_void_egress`; Shadow of Mhach / Void Ark)

### Newly recalled locations

- **The Weeping City of Mhach** and **Yafaem Saltmoor** (west of Thanalan): Fifth Astral Era Void mage capital, with overland, boat and airship links to Aldenard.
- **The Manderville Gold Saucer** (above Southern Thanalan): airship links to Ul'dah, Gridania and Limsa Lominsa; tagged `gate`, `leap_of_faith`, `parkour`.
- **The Floating City of Nym** (Outer/Upper La Noscea): Fifth Astral Era Scholar city-state; tagged as a Gold Saucer Leap of Faith venue and a War of the Magi counterpart to Mhach and Amdapor.
- **The Sylphlands** (East Shroud): linked to East Shroud and Gridania; tagged as a Gold Saucer Leap of Faith venue.

Optional `tags` arrays on regions are additive metadata.

Lore grounding reflects the storylines as remembered; refine it with lore surveys.

## Library

\`\`\`js
import { loadAtlas, validateAtlas, getRegionsByExpansion, getRegionsByDimension, findGateways, findRoute } from "./src/atlas.mjs";

const atlas = loadAtlas();
validateAtlas(atlas);                          // { ok, errors, warnings, counts, world_source_anchors }
getRegionsByExpansion("ShB", atlas);
getRegionsByDimension("etheirys:thirteenth", atlas);
findGateways({ aspect: "void" }, atlas);
findRoute("uldah", "crystarium", atlas);       // BFS across corridors + gateways
getSettlements({}, atlas);                     // populated settlements + villager data
formatEorzeanDistance(9000);                   // "5 malms 200 yalms"
\`\`\`

## CLI

\`\`\`bash
npm test                                                   # node --test suite
node src/cli.mjs validate                                  # integrity, bounds, coverage, world-source anchor parity
node src/cli.mjs summary
node src/cli.mjs regions [--expansion ARR|HW|SB|ShB|EW|DT] [--dimension <dim>]
node src/cli.mjs gateways [--dimension <dim>] [--aspect void|light|astral|temporal|lightning]
node src/cli.mjs route <from-region> <to-region> [--era <era-id>] [--no-gateways]
node src/cli.mjs settlements [--kind camp] [--region <id>] [--from uldah]   # coordinates + yalm/malm distances
\`\`\`

Add \`--json\` to any command for machine-readable output.

## How it fits together

- **etheirys-world-source** holds the terrain truth: Layer 0 parametric geology, stacked Era deltas, Conservation of Stone provenance, and the Minecraft / Vexel compilers. This atlas supplies the full-world layout on top of it: where every region sits, which dimension it belongs to, and which gateways connect the shards.
- **etheirys-mc-region-builder** (upcoming) will read this atlas plus the world source to compile playable Minecraft Anvil (\`.mca\`) regions and gateway structures anywhere on the map, so you can walk or fly across the whole world with no invisible walls.

## Roadmap doorways

1. Refine placeholder coordinates and elevations against lore measurements and in-game map surveys.
2. Add more Source zones (side areas, raids, further Dawntrail patches) and more storyline gateways.
3. Fill reflection slots for the other Shards as their geography becomes known.
4. Feed regions and gateways into etheirys-mc-region-builder and the seaside-harbor-mcp index.
