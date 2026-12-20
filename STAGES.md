# Red Mesa and Kelo Forest

Both courses are original closed stages so the existing flying lap, race grids, lap records, sectors, ghost, replay and multiplayer distance rules apply. Kirisame Hills remains the untimed drift venue. The maps project the first centerline point and its local normal into a short amber crossbar. This is a display operation only.

## Red Mesa hills and jumps

Red Mesa gains about 168 m per lap. The high shelf sits 46 m above the grid and the wash dips 14 m below it. The steepest sections reach a 20% grade. The countdown starts on the descent into the last dip, so a flying start gives you a practice jump before the clock starts.

The four rounded crests sit 74, 1,450, 2,588 and 3,110 m from the timing gate. Each has a pair of amber **JUMP** boards 45 m ahead of the striped crest posts. Straighten the car before takeoff. At lower speeds the wheels follow the curve. At higher speeds the road drops away faster than gravity and aerodynamic load can pull the car down.

The simulation carries the takeoff velocity through the air, applies drag and lets the springs absorb the landing. Steering assist damps rotation in flight. Braking can slow the wheels, but the tires only change your path when they touch down. Ghosts, replays and online rivals estimate the arc from their recorded positions and speed, so touchdown can differ slightly from live driving. The stage keeps its original 3,300 m horizontal timing distance and saved lap records.

## Surface choices

[WorkSafe New Zealand, Table 8](https://www.worksafe.govt.nz/topic-and-industry/extractives/guidance-position-statements/health-and-safety-at-opencast-mines-alluvial-mines-and-quarries/part-c/8-0-planning-for-roads-and-other-vehicle-operating-areas/) gives overlapping dry friction ranges for loose sand (0.10–0.20), loose gravel (0.20–0.40) and packed snow (0.10–0.40). Firm gravel is higher (0.50–0.80). These are broad industrial road design values. Surface preparation, vehicle and tire matter.

[Navin, Macnabb and Nicolletti](https://saemobilus.sae.org/papers/vehicle-traction-experiments-snow-ice-960652) measured passenger car braking and lateral coefficients of 0.35 and 0.38 on packed snow at −6 °C, well above 0.09 on bare ice. [Dry sand tire research](https://www.sciencedirect.com/science/article/pii/S0022489814000640) relates longitudinal and lateral forces to slip, sideslip and sinkage. [Rolling resistance experiments in sand](https://www.sciencedirect.com/science/article/pii/S0022489807000158) also show why sand depth matters.

Red Mesa has compacted sandy gravel from wall to wall. Kelo Forest has groomed snow across the full road. Tire marks and scattered stones are visual details. The grip, rolling resistance and roughness stay consistent as you move across each stage. Sand drags more on a lift. Packed snow coasts farther, breaks away sooner and needs more braking room. Wet runs use the game's rain modifiers and diffuse darkening.

The values below are gameplay multipliers relative to dry pavement. Tune them in `stage-surfaces.js`. Grip controls peak tire force, softness affects lateral response, shear increases power slip, plow adds resistance and roughness drives suspension motion.

| Course | Surface key | Grip | Plow |
| --- | --- | --- | --- |
| Red Mesa, 12 bends | `dirt` | 0.76 | 0.145 |
| Kelo Forest, 14 bends | `snow` | 0.62 | 0.08 |

Grass retains its 0.42 peak multiplier. A sudden pedal step adds driven-wheel slip, including with TC. Grip recovers at walking pace to help the car pull away from a wall. Holding throttle and steering into an existing slide on a stage can overcome the countersteering assist. Lifting and unwinding restores its authority.

On Red Mesa and in circuit sand traps, a driven axle can still slip under power below the peak traction limit. The amount depends on drive force, the sand under each tire and the remaining speed available in that gear. During brief ignition cuts, each axle sheds its own excess rotation. Measured tread travel drives the spray even at a standstill.

## Road edges and landmarks

Continuous concrete barriers follow the left and right offsets in `stages.js`. The road mesh reaches the inside faces of the walls. Near a wall the collision solver also checks all four body corners so a bumper stays clear as the wall curves. The narrower `halfWidth` guides the AI and suggested path through each bend. Driving guidance stays visible out to the walls.

Red Mesa pairs red and white panels with sandstone spires on the approach to selected turns. Kelo Forest has blue and white panels, with timber lookouts in two clearings. The banks and untracked ground sit behind the walls.

## Surface detail

[Ara Carrasco's DiRT Rally 2.0 materials](https://aracarrasco.artstation.com/projects/rRerG2) show how height, normals, roughness, blending masks and decals help gravel sit in the terrain. [WRC 7 level design](https://www.gamedeveloper.com/design/racing-level-design-the-rally-case) uses road undulations to vary the path. [MudRunner's developers](https://www.gamedeveloper.com/programming/mud-and-water-of-spintires-mudrunner) describe depth data for ground deformation. These are technique references. All new road tiles, geometry, signs, scenery and silhouettes are generated here from original code.

* Performance samples prelit, mipmapped color. Standard adds near-camera height parallax and up to 1,320 instanced stones.
* Max Max Max keeps parallax and up to 2,640 stones in one instanced draw. Swept wheel positions kick stones, which hop, rotate and settle. The stone bed recycles over about 44 m.
* Every graphics setting records the local car’s tire paths on Red Mesa, Kelo Forest and Bahrain’s sandy runoff. The newest segment follows the tire for at least half a metre before the next begins. Up to 64 batches of 512 segments retain roughly 4 km of continuous four-wheel tracks or more. Distant batches come back into view as you approach. Restarting clears the tracks. Changing quality preserves them and replay hides them until driving resumes.
* The early wheel marks stacked bright ridges from both axles. Revised marks use broken highlights, changing width, offset tread phases, independently varying sides and translucent compaction. A straight rolling pass raises the edges about 5–10 mm. More slip builds a little more material. In isolated software renders the paths read as scuffed strips at chase height, with gravel still visible through them at road level.

## Integration

* Keep the stable IDs `mesa` and `kelo`. Add future entries to `tracks.js` and register their layouts in `layout.js`. Chooser sections and shortcuts use the first occurrence of each group. The stream selector uses the same registry. Its existing vehicle limit remains separate.
* The optional car spec `surfaceGrip` object maps `dirt` and `snow` to tire multipliers. Each defaults to 1. Suspension, AI and the suggested driving line share `tireGrip`. The STI gains grip on snow and the Raptor on both surfaces. Circuit traps still use `gravelBite` separately.
* Dry stage tires throw red dust and grains on dirt or pale powder on snow. Rain adds mist. Stage tire contacts omit absolute height, so the plume follows the road tangent. Only loaded wheels press tracks into the snow or push gravel aside.
* In **Driving settings → Display**, Standard is the default. Performance limits gravel detail. Max Max Max adds wheel-displaced stones on Red Mesa. **Automatic performance** adjusts scene resolution and secondary effects under load. Turn it off for fixed graphics. Shadows use the stage lighting and the road, paint and bank geometry.

## Checks and remaining work

Run `node --test --test-concurrency=1 tests/*.test.js`. The isolated scene check runs with `node tests/stage-gravel.mjs` on Node 24 using the repository's Three.js. It also exports a Playwright helper. The chooser and map helpers are in `tests/track-menu.mjs` and `tests/minimap.mjs`.

| GT-R digital input, 120 Hz simulation | Clear lap / peak | Wet lap / peak |
| --- | --- | --- |
| Red Mesa | 135.117 s / 195 km/h | 162.075 s / 179 km/h |
| Kelo Forest | 160.850 s / 198 km/h | 193.558 s / 175 km/h |

All four runs finished without damage. On Red Mesa the GT-R took all four jumps in both weather conditions. The dry lap reached about 2.1 m of wheel clearance. `node tests/driving-line-laps.mjs mesa` completed 18 clear and wet laps across all nine cars without wall contact. The collision test launches the Raptor at 198 km/h into the outside of each of the 26 bends and checks all four corners through impact and recovery. Separate tests cover grip beside either wall, slide recovery, braking and coasting, grid clearance, reset, valid recordings and Pro fields passing a stationary player.

On Tsukuba, two-second full-power starts in the AWD GT-R and RWD GT3 RS reached 17–27 km/h on grass and 63–68 km/h on pavement across assists on/off. Checks included both split-grip directions, steering, gradual versus sudden power and rejoining pavement. Earlier isolated browser runs covered keyboard driving, restarts, completed laps, the touch chooser and map alignment on all timed layouts. The first gravel pass rendered all three tiers.

Chromium checks covered the GT-R’s chase and rear views, near-wall acceleration, tire tracks, impacts and restarts on Red Mesa and Kelo Forest. All 4,096 wall segments per stage met the road mesh and their neighbours without gaps. The Playwright helper in `tests/wheelspin.mjs` measures rim and tire rotation relative to each hub, with TC on and off. The offline scene check covers a full lap of tracks, split contacts, stationary wheelspin, reverse, stone displacement and settling, buffer limits, quality changes, reset, replay and disposal. Software rendering does not measure frame cost on a physical GPU.
