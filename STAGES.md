# Red Mesa and Kelo Forest

Both courses are original closed stages so the existing flying lap, race grids, lap records, sectors, ghost, replay and multiplayer distance rules apply. Kirisame Hills remains the untimed drift venue. The maps project the first centerline point and its local normal into a short amber crossbar. This is a display operation only.

## Surface choices

[WorkSafe New Zealand, Table 8](https://www.worksafe.govt.nz/topic-and-industry/extractives/guidance-position-statements/health-and-safety-at-opencast-mines-alluvial-mines-and-quarries/part-c/8-0-planning-for-roads-and-other-vehicle-operating-areas/) gives overlapping dry friction ranges for loose sand (0.10–0.20), loose gravel (0.20–0.40) and packed snow (0.10–0.40). Firm gravel is higher (0.50–0.80). These are broad industrial road design values. Surface preparation, vehicle and tire matter.

[Navin, Macnabb and Nicolletti](https://saemobilus.sae.org/papers/vehicle-traction-experiments-snow-ice-960652) measured passenger car braking and lateral coefficients of 0.35 and 0.38 on packed snow at −6 °C, well above 0.09 on bare ice. [Dry sand tire research](https://www.sciencedirect.com/science/article/pii/S0022489814000640) relates longitudinal and lateral forces to slip, sideslip and sinkage. [Rolling resistance experiments in sand](https://www.sciencedirect.com/science/article/pii/S0022489807000158) also show why sand depth matters.

Red Mesa assumes compacted sandy gravel with a looser verge. Kelo assumes groomed snow with softer powder at the sides. Both show grains, disturbed shoulders and compressed paths. Sand drags more on a lift. Packed snow coasts farther, breaks away sooner and needs more braking room. Wet runs use the game's rain modifiers and diffuse darkening. Freeze/thaw, individual snow types and deforming collision terrain are outside this model.

The values below are gameplay multipliers relative to dry pavement. Tune them in `stage-surfaces.js`. Grip controls peak tire force, softness affects lateral response, shear increases power slip, plow adds resistance and roughness drives suspension motion.

| Course | Surface key | Line / verge grip | Line / verge plow |
| --- | --- | --- | --- |
| Red Mesa, 12 bends | `dirt` | 0.76 / 0.52 | 0.145 / 0.65 |
| Kelo Forest, 14 bends | `snow` | 0.62 / 0.39 | 0.08 / 0.58 |

Grass retains its 0.42 peak multiplier. A sudden pedal step adds driven-wheel slip, including with TC. Grip recovers at walking pace to help the car pull away from a bank. Holding throttle and steering into an existing slide on a stage can overcome the countersteering assist. Lifting and unwinding restores its authority. Paved tire limits, sand traps and timing rules stay as before.

## Gravel appearance

[Ara Carrasco's DiRT Rally 2.0 materials](https://aracarrasco.artstation.com/projects/rRerG2) show how height, normals, roughness, blending masks and decals help gravel sit in the terrain. [WRC 7 level design](https://www.gamedeveloper.com/design/racing-level-design-the-rally-case) uses road undulations to vary the path. [MudRunner's developers](https://www.gamedeveloper.com/programming/mud-and-water-of-spintires-mudrunner) describe depth data for ground deformation. These are technique references. All new road tiles, geometry, signs, scenery and silhouettes are generated here from original code.

* Performance samples prelit, mipmapped color. Adaptive adds near-camera height parallax and up to 1,320 instanced stones, falling back under load.
* Max Max Max keeps parallax and up to 2,640 stones in one instanced draw. Swept wheel positions kick stones, which hop, rotate and settle. A second draw holds up to 512 short track segments. The effect follows the live local car only. The stone bed recycles over about 44 m. Resets, quality transitions and replay clear the interaction. None of it writes into the vehicle, lap or collision state.
* The early wheel marks stacked bright ridges from both axles. Revised marks use broken highlights, changing width, offset tread phases, independently varying sides and translucent compaction. A straight rolling pass raises the edges about 5–10 mm. More slip builds a little more material. In isolated software renders the paths read as scuffed strips at chase height, with gravel still visible through them at road level.

## Integration

* Keep the stable IDs `mesa` and `kelo`. Add future entries to `tracks.js` and register their layouts in `layout.js`. Chooser sections and shortcuts use the first occurrence of each group. The stream selector uses the same registry. Its existing vehicle limit remains separate.
* The optional car spec `surfaceGrip` object maps `dirt` and `snow` to tire multipliers. Each defaults to 1. Suspension contacts and AI plans use the same helper. Existing trap-specific `gravelBite` is independent. No vehicle IDs are hard-coded into stage physics. The STI and Raptor remain in their vehicle worktree.
* For spray, use `car.tireContacts[i]?.surface` in FR, FL, RR, RL order. Stage patches have `soil` and names `dirt` or `snow`. Circuit traps still use `gravel`. Clear-line patches share material and omit absolute height, so use the road tangent as for asphalt. The existing plume may still show smoke on sliding stage wheels until its separate material mapping is integrated. Keep wheel rotation tied to the existing axle speeds. No particle or wheel animation code changed here.
* Merge `graphics=max` into the settings selector and help, preserving the Adaptive default and the Performance fallback. The existing pixel budget still adapts. Gravel uses its own material hook, prelit colors and the existing car shadows. It adds no shadow pass. Preserve both shader operations if adding a shared shadow receiver to the stage materials. Combine the module versions and local server allowlist during integration.

## Checks and remaining work

Run `node --test --test-concurrency=1 tests/*.test.js`. The isolated scene check runs with `node tests/stage-gravel.mjs` on Node 24 using the repository's Three.js. It also exports a Playwright helper. The chooser and map helpers are in `tests/track-menu.mjs` and `tests/minimap.mjs`.

| GT-R digital input, 120 Hz simulation | Clear lap / peak | Wet lap / peak |
| --- | --- | --- |
| Red Mesa | 134.533 s / 200 km/h | 160.850 s / 183 km/h |
| Kelo Forest | 160.917 s / 198 km/h | 193.558 s / 175 km/h |

All four runs finished without damage. A more aggressive braking plan hit the banks on Red Mesa. Separate tests cover slide recovery, braking and coasting, mixed shoulders, bank impacts, grid clearance, reset, valid recordings and Pro fields passing a stationary player. Both stages passed simulated three-driver lobby checks. Read-only tests with the incoming STI and Raptor specs finished eight clear/wet runs without damage, using some snow shoulder. Integrated vehicle rigs, public-network multiplayer and physical phone controls still need verification.

On Tsukuba, two-second full-power starts in the AWD GT-R and RWD GT3 RS reached 17–27 km/h on grass and 63–68 km/h on pavement across assists on/off. Checks included both split-grip directions, steering, gradual versus sudden power and rejoining pavement. Earlier isolated browser runs covered keyboard driving, restarts, completed laps, the touch chooser and map alignment on all timed layouts. The first gravel pass rendered all three tiers.

**Pending after the browser pause** — verify the revised marks in live motion and in-game chase, wheel and low road views. Measure GPU frame cost on all three tiers and check with merged shadows, settings and particle effects. The offline scene check verifies displacement, settling, finite buffers, quality changes, reset, replay and disposal. The software comparisons isolate just the surface. Neither measures final in-game GPU time.
