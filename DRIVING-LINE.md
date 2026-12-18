# Suggested driving line

Enable **Suggested driving line** in **Driving settings** in the garage or pause menu. It starts off. The browser saves the local boolean `drivingLine` in `apex.prefs.2`.

| Marking ahead | Suggested response |
| --- | --- |
| Green chevrons | Build speed if the way is clear. |
| Yellow | Hold speed or lift. |
| Orange | Ease off and prepare to brake. |
| Red bars | Brake. Ease the pressure as the color changes back. |

The markings change with speed. Look along the line to anticipate the next turn. If you arrive slowly, a corner that usually calls for braking can be green. Leave room for rivals and adjust for the condition of your tires.

The aid runs in forward driving views during solo runs, AI races and multiplayer races. It hides in reverse, when facing or traveling the wrong way, when the car center leaves the road, and on race completion. Drift practice, replay, the garage, look-behind and mirrors have no line. Only the local driver sees their choice. No controls, timing, AI, ranking, ghost or race data depend on it.

## How the estimate works

[The planner](driving-line-plan.js) is a heuristic. It does not establish the fastest path or a guaranteed corner speed.

- Starting from the closed centerline, points about 8 m apart move along the road normals to spread abrupt curvature changes into the approach and exit. The solver first considers broad turns, then adjacent points. A cubic B-spline smooths the offsets onto the actual road mesh stations. Each offset leaves half the selected car's width plus 0.95 m to the edge. This assumes the car follows the path closely.
- The planner measures curvature on that path and estimates corner speed from lateral acceleration divided by curvature, taking the square root. It budgets 60–69% of nominal lateral grip, with more steering margin at speed. It uses the car's tire coefficient, road grip, the game's speed-dependent rain loss, a 6% wet tire allowance, 75% of nominal downforce and reduced normal load over crests. It never plans above the car's listed top speed.
- Two backward passes carry braking through the start line. Squared entry speed is capped at squared exit speed plus twice available deceleration times path distance. The estimate budgets 64% of the lower of brake pressure and tire capacity, reduces it while turning, adds aerodynamic drag and subtracts downhill acceleration. Uphill braking help and extra grip in compressions are left in reserve.
- [The renderer](driving-line.js) starts each preview at the player's measured speed. Future colors assume a driver following the speed envelope, with acceleration limited by estimated wheel power, grip, grade, drag and rolling resistance. Urgency compares speed with the envelope about half a second ahead and also checks current overspeed. This avoids painting every exit red after an early braking warning.
- A single depth-tested strip follows the road cross-sections 22 mm above the surface. Its markings stay anchored across the lap seam. The view reuses fixed buffers, showing 85–195 m ahead with a 130 m cap in economy mode. Disabling it or returning to the garage releases the mesh and material.

The estimates assume a clear road and a car in good condition. They omit live tire temperature, damage, gear changes, individual wheel loads, detailed soil deformation, driver reaction time, obstacles and traffic. The aid does not plan a recovery path or account for starting off-line. Conditions can change faster than the estimate, especially when sliding, braking without ABS or approaching a blind crest.

## Integration

- Keep the checkbox and its help text immediately after `#steeringHelp` in the settings worktree's `#settingsAssists` panel. The existing checkbox handler saves the setting without reconfiguring the car. Keep both import map entries, the combined entry script's cache version and the two static JavaScript filenames in the LAN server allowlist.
- The planner expects the existing closed-loop `sample`, `centerline` and `locate` interfaces. It uses the road station and index from the live trial, including the flying start and grid. Elevation uses `baseY`, `grade` and `curvatureY` when present. Open stages, banked roads or a changing surface would need explicit support.
- Dirt and snow use the proposed stage contact contract. For contacts with `soil`, use `soil.grip` times the optional `spec.surfaceGrip[road.surface]` multiplier. Other roads use `road.grip`. No track IDs or stage files are required. When the stage helper lands, keep this lookup aligned with `tireGrip` in `stage-surfaces.js`. Recheck gravel coverage and surface calibration when stage meshes or physics change.

## Checks

Run `node --test --test-concurrency=1 tests/driving-line.test.js` for path bounds, braking and weather comparisons, surface fitment, visibility, camera projections, and unchanged trial state. The optional [browser check](tests/driving-line.mjs) takes one fresh Playwright page at the local game URL. It also accepts a screenshot callback. Use a landscape touch viewport for the mobile controls. Run heavy checks one at a time.

Run `node tests/driving-line-laps.mjs` separately for serial analog driving checks across the installed fleet and tracks. Pass track IDs to narrow the run. The test driver follows the sampled offsets and speed limits with steering updates at 30 Hz and the game's 120 Hz simulation. During development it completed a dry and wet flying lap with each of the six cars on Tsukuba, Monza, Bahrain and Eifelring, plus the separate Red Mesa and Kelo Forest worktree layouts. All 72 laps completed without wall contacts or a recorded tire beyond the road edge. This exercised the proposed targets directly.

An isolated headless Chromium touch viewport at 844 × 390 in Performance mode ran the same moving GT-R approach twice. After 60 warm-up frames, 360 frame intervals averaged about 60 FPS both ways. The 95th percentile was 18.0 ms off and 17.9 ms on. Final position, speed and tick count matched. A separate high-chase comparison added one draw call and 132 triangles. These short desktop measurements cannot predict sustained performance on a physical phone.

The browser checks covered all four driving cameras, look-behind, toggling, reload, replay, wet AI and drift. A temporary combined preview also exercised the Assists tab, GT3 RS on dirt and wet snow, and a loopback LAN race with a second lobby client in the same page. Recheck after merging the final stage and settings changes. Human reaction, physical devices and remote multiplayer were outside these checks.
