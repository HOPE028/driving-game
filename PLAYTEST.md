# Playtest log

The game ran in locally installed Chrome with an Apple M3 Metal renderer at a 1440 × 900 CSS viewport. These results describe this machine, build and workload. The game can reduce internal resolution to protect frame rate. Tests used a fresh browser profile.

## Phone steering wheel

I ran the game and the wheel page in Chrome on one Mac, with simulated tilt and real multi-touch input, paired over live WebRTC. One player has also driven with an iPhone on iOS 27.2 in Safari and Chrome. Pairing, steering and the pedals worked, with about 50 ms of delay. The final strength of the ticks on that iPhone, the home screen icon and vibration on Android are unconfirmed.

- **Two players.** Two computers, each with its own phone, raced online. The same 11° turn gave 8% steering at the standard 90° setting and 12% at 60°. Braking on one phone slowed only that car. Closing one phone released its gas and the race kept running.
- **Lag.** On one computer, readings arrived 1–3 ms old over the direct connection. They were 46–91 ms old through the encrypted relay. A phone that started on the relay moved to a direct connection in mid-drive, from 49 ms to 2 ms, and the gas never let go. In `physics.js`, steering reaches 90% of a full turn in 42 ms with the wheel and 317 ms with a key.
- **Prediction.** In a simulation with hands weaving at 1 Hz, 40 ms of delay and a third of the updates lost, the RMS steering error fell from 5.9° to 2.1°.
- **Touch.** On 844 × 390 and 667 × 375 screens I touched the whole wheel on a grid while driving. Every point outside the middle screen reached its nearest button. A quick tap on **Pause** paused and resumed the game. Three fingers worked together at five sizes from 568 × 320 to 1180 × 820, including a page rotated to portrait.
- **Recovery.** A refreshed phone reconnected without a code. A phone that closed in a solo drive paused the game after about one second. A wrong code, a forgotten phone, a second phone and blocked motion each led to the right screen.
- **Wheel on screen.** With the phone turned 45° at over 100 km/h, the wheel in the GT-R and the F1 car turned 45°.
- **iPhone app.** In Chrome, I ran the wheel page inside a stand-in for the app and held Gas without moving the thumb at all. Eight crashes reached the app 0 to 1 ms after the computer reported them. Kerbs, gravel, grass, shifts and pedal presses each sent their own message, and nothing used the browser’s vibration. On an iPhone with iOS 27.2.1, one player felt every vibration on the app’s test screen and liked their strength. Driving with the app on that iPhone is unconfirmed.
- **Speed and gears.** I ran the phone's beat against a full-throttle launch in the GT-R and the WRX STI. Beats went from about 230 ms apart to 133 ms by 230 km/h, and from 19 to 38 ms long. Each of the four upshifts left one gap about 190 ms longer than the beat around it. How it feels on a phone is unconfirmed.
- **iPhone ticks.** I counted the moments a simulated iPhone would tick under a moving thumb. A 10 m/s crash gave about 46 in 0.7 seconds, and each kerb beat at 75 km/h gave a separate group of four.
- **Frame rate.** An AI race with six rivals ran at 61 fps with the phone connected.

- **Race setup on the phone.** From a simulated phone I started a solo drive, an AI race and a drift, then created a lobby on one phone, joined it from another and raced. Pause, resume, restart, race again and leaving an online race all worked. A track picked on the computer showed on the phone. Seven quick car changes downloaded only the last car. When a car failed to download, the phone returned to the car page and said so. Nothing overlapped or left the screen from 568 × 320 to 1180 × 820, or with the phone upright.
- **Cars on the phone.** The nine copies total 6.3 MB, from 162 KB for the WRX STI to 1.4 MB for the F1. On one computer the first car appeared in under a second. The 3D view closes before driving. With Gas held, the wheel page ran at 60 fps with 1–2 ms of delay, against 0–1 ms before this menu. The menu is unconfirmed on a real phone.

`tests/phone-wheel.test.js` covers the steering math, stale input, clock matching, prediction, pairing rules and feedback without a browser. `tests/phone-menu.test.js` covers the choices sent from the phone.

## Vehicle shadows on track

Run `node tests/shadows-benchmark.mjs` with Node 24. To compare the same inputs with the old implementation, append `--baseline /path/to/ddc16ef`. The benchmark loads the eight shipped vehicle rigs, exercises all five layouts, both graphics budgets, four driving cameras and both weather conditions. Its geometry reference projects every exterior and wheel triangle along the sky light. A local WebGL check for cycling driving views is available in [shadows-browser.mjs](tests/shadows-browser.mjs).

| Geometry check | Before | After |
| --- | ---: | ---: |
| GT-R on Bahrain, overlap with full-model shadow on level ground | 31.2% | 89.1% |
| Countach on Tsukuba, same overlap measure | 83.1% | 95.3% |
| GT3 RS on Eifel, covered samples on the raised kerb | 0 / 785 | 781 / 785 |
| Silvia on Drift, covered samples on the raised kerb | 47 / 1,032 | 1,030 / 1,032 |

Overlap is intersection area divided by union area at half edge opacity. The kerb checks compare the frontmost shadow and receiver along the same light ray on an 8 cm grid across three poses. Casting from a small set of body and wheel points fills some openings beneath wings and between wheels. The soft contact patch uses the actual wheel centres and a sampled ground mesh. Forest canopy shade remains approximate.

Across 360 moving frames per scenario after warm-up, dry player shadow updates took 0.05–0.21 ms at p95, up from 0.002–0.018 ms on the baseline. A second run on the integrated build under warning-level memory pressure measured 0.04–0.94 ms at p95, with the highest times on Eifel and Drift. Both runs measured CPU time on the shared Mac and excluded texture decoding, GPU draws and frame pacing. Nearby rivals use one additional directional draw in clear weather, fading to contact-only at 40 m or 22 m in economy mode. Eifel's receiver index took about 35 ms to build and 9.6 MB in typed arrays plus its cell maps. Browser visual and GPU frame-time verification remained pending under the shared machine's memory-pressure hold.

Run `node --test tests/damage-fleet.mjs` to check shadow geometry after damage and repair, AI mirror detail and the transition to contact-only shadows in rain and economy mode with the actual vehicle models. This test uses a flat road fixture and a stub renderer.

## Kirisame Hills drift practice

The [drift checks](tests/drift.test.js) run the same 120 Hz car and tire simulation used in the browser. In the dry GT-R test, accelerate for 3.6 seconds, coast to 146 m, then hold the gas and steer right. Pull the handbrake for the first 0.4 seconds of the turn. Change to left steering at 250 m and continue to 380 m.

| First uphill pair | Previous handling | Powered slides |
| --- | ---: | ---: |
| Longest linked drift | 22 m | 216 m |
| Peak right slide | 18° | 30° |
| Peak left slide | 3° | 31° |
| Maximum distance from centerline | 19.0 m | 4.2 m |

The earlier run hit the outside barrier at 361 m. The new run finished the pair with 15.5 m of elevation gain and no contact.

For a first-gear launch, hold full throttle and full steering from rest for 60 seconds without touching the handbrake. The 40 simulated runs covered all five cars, both directions, dry and wet asphalt and both traction control settings. The first limiter cut came at 0.50–0.56 seconds. The cars established a drift at 0.96–1.48 seconds and completed three to six full donuts without leaving the pad. From the third second onward, measured slide angles stayed between 20° and 30°.

The [browser check](tests/drift.mjs) passed in headless Chromium at 1024 × 576 with software WebGL, in both clear weather and rain. It exercises the garage button, live map, keyboard donut, replay, reset and return to a rolling time trial. The handling results are simulated, with no physical wheel or pedal testing.

## Camera feel and rival detail

The previous screen renderer dropped both kinds of rival at 340 m. AI switched to fixed wheels at 34 m (18 m in economy mode). Multiplayer switched to a single-color silhouette at 46 m (32 m in economy). The AI drivers, contact solver and multiplayer motion buffer ran separately from those choices.

The [detail selector](rival-detail.js) uses the final screen camera and each car’s interpolated 3D position. Its padded bounds promote approaching cars before the screen edge. Wider exit margins and 12% distance hysteresis prevent repeated swaps. Large opaque scenery blocks can hide an entire car. A partially covered car, a gap between buildings or an uncertain sight line retains priority. Terrain, fences and vegetation rely on ordinary depth testing. The small rear texture for paint and mirrors keeps a separate lightweight exterior so it never reads back from the active render target.

| Tier | Full AI exterior | AI moving wheels | Full multiplayer rig | Earliest offscreen skip |
| --- | ---: | ---: | ---: | ---: |
| Performance | 18 m | 54 m | 46 m | 36 m |
| Balanced | 36 m | 110 m | 90 m | 70 m |
| Quality | All visible | All visible | All visible | Half the longer circuit span, at least 400 m |

The first three columns are nominal in-view distances from the camera. The full AI exterior is the shared close-up body with animated wheels. Multiplayer uses the loaded driving model. Simpler exteriors retain paint, glass and brake lights. Pass-through ghosts keep their translucent treatment. Neither tier selection nor looking behind advances a race or samples network motion a second time.

Fun eases the chase arm from 5.88 to 6.78 m and adds up to 7° of vertical field of view between 30 and 230 km/h. The lens and arm share a 0.2 s time constant and the longer arm participates in wall clearance. During the tested GT-R launch the chase camera reached 6.20 m and 62.50° at 114 km/h. Braking to 59 km/h brought it back to 5.97 m and 60.68°. Switching to Simulation while paused preserved the first resumed frame and eased back to 5.88 m and 60°.

### Local checks

Run `node --test tests/camera-feel.test.js tests/rival-detail.test.js` for speed, wall clearance, projected size, moving screen edges, camera cuts, elevation, full and partial cover, and distance thresholds. For browser checks, start `node lobby-server.mjs` and use fresh Playwright pages at the loopback URL for each export.

- [cameraFeelTest(page) and driftCameraTest(page)](tests/camera-feel.mjs) exercise saved preferences, throttle, braking, camera cycling, look-behind, pause, drift and replay.
- [rivalDetailTest(page) and rivalMultiplayerTest(host, guest)](tests/rival-detail.mjs) inspect submitted meshes in a controlled AI field and a two-player room with different local preferences. They temporarily move test cars or override displayed samples to reproduce long sight lines.
- [aiDrivingTest(page)](tests/ai-driving.mjs), [contactRaceTest(host, guest, contact) and networkTest(host, guest)](tests/multiplayer.mjs) cover overtakes, damage, contact, synchronized starts and packet delivery.

Installed Chrome on Apple M3 Metal at 1280 × 720 and an emulated 844 × 390 touch viewport submitted the same main-pass triangle counts for six GT-R rivals on the start straight. Performance submitted 442,198 triangles in 105 draws, Balanced 635,522 in 113 and Quality 867,029 in 113. These include the track and local car. Sustained frame rates and physical phone performance were outside this measurement. The local network check received 13 of 13 packets in both directions. One contact run under heavy concurrent load missed the collision. A separate rerun passed.

## AI traffic and contact

In a 1280 × 720 Chrome run, the GT-R completed one dry Tsukuba lap with six Normal opponents and **Cars collide** enabled. All seven finished. The run averaged 60 FPS over 4,949 measured frames. Across 28,542 samples of visible opponents moving faster than 8 m/s, none repeated the previous frame's position. This checks for frozen poses, which are only one cause of perceived jitter.

The [AI browser check](tests/ai-driving.mjs) feeds the game 144 frames per simulated second to exercise frames between physics ticks. The slower car remained visible through a pass in **No contact** and stayed solid during a bumper hit in **Cars collide**. The [two-player check](tests/multiplayer.mjs) uses separate Chrome processes on a local connection. It covers both settings without simulating internet latency.

## Combined physics checks

The 120 Hz simulation now reduces predictive steering assistance on soft surfaces and while the rear tires recover from a handbrake slide. Repeating the 600 steering cases below after integrating suspension, elevation and gravel gave the same reversal count and minimum wheel angles as the standalone steering revision. Only the GT-R reversed the steering in one wet, full-lock 50 km/h case. The [camera tests](tests/driving-motion.test.js) check that wheel deflection and Eifelring road height use the same interpolated frame as the car and that a replay can estimate cornering motion without live acceleration data.

The five cars repeated the dry [Tsukuba gravel exit](tests/session.test.js) in 2.40–2.55 s at 43.7–57.3 km/h. They changed course by 68–80% as much as on asphalt in the 68 km/h turn. Their [stopping distances](tests/physics.test.js) from 100 km/h were 30–31% longer on gravel. All five also completed the [Eifelring simulation](tests/eifel.test.js) in dry and wet conditions. These checks measure simulated behavior and exclude rendering performance.

## Steering, speed cues and frame pacing

These measurements compare the standalone steering revision `ee64348` with its parent before the suspension, elevation and gravel changes.

[BeamNG.drive](https://www.beamng.com/game/news/patch/beamng-drive-v0-25/) describes countersteering assistance for keyboard and gamepad inputs. [Gran Turismo 7](https://www.gran-turismo.com/us/gt7/manual/drivingoption/05) separates chase response from the camera's pivot. [iRacing](https://support.iracing.com/support/solutions/articles/31000133498-active-roll-axis-cockpit-view) allows blending the driver's gaze toward the direction of travel. These are design references. The response times, viewing angles and gains below are estimates for this game.

I checked [Nissan Japan's 2020 GT-R NISMO onboard at Tsukuba](https://www.youtube.com/watch?v=EBNuvmmrgq0). At 2.20, 3.80 and 4.40 seconds on the embedded lap timer, the wheel's red stripe moves progressively clockwise into Turn 1. The center display and mirror stay about the same size. At 12.37 and 17.48 seconds the driver adds left lock. This is a cabin-mounted camera on a flying lap, so I used the footage to judge the sequence of motion and stability of the view. It doesn't provide a target steering ratio or a comparable standing-start lap time.

I compared build `a39321c` with the revision using the same five car specifications. For each car I held one steering input for two seconds on flat pavement. The 120 cases per car combine dry and wet roads, 50/80/100/180/240 km/h starts, 0/20/100% throttle and 10/25/50/100% left steering. I chose the first gear below 90% of redline at each starting speed, with automatic shifting and both aids enabled. A reversal means the front wheels steered right by more than 0.02 radians during the hold. The last two columns show the minimum angle of the **cockpit wheel** after the first half second in the dry 100 km/h full-left coasting test.

| Car | Reversals before | Reversals after | Wheel before | Wheel after |
| --- | ---: | ---: | ---: | ---: |
| GT-R | 24 | 1 | −32.7° | +8.9° |
| LaFerrari | 21 | 0 | −22.4° | +8.1° |
| Countach | 20 | 0 | −31.4° | +3.3° |
| Aventador | 18 | 0 | −27.4° | +6.7° |
| GT3 RS | 22 | 0 | −28.6° | +4.6° |

The remaining reversal was a wet, full-lock GT-R turn coasting from 50 km/h. At 100 km/h a one-second full-throttle turn moved the GT-R 2.98 m sideways, down from 3.14 m. A 100 ms coasting tap still moved it 1.05 m after one second. The [steering tests](tests/steering.test.js) also exercise release and deliberate countersteering. An early low-speed tune impaired recovery on very slippery surfaces. The prediction now fades with available traction.

The old chase lens widened so quickly that the 50 m board at Turn 1 shrank from 8.80 to 8.45 projected pixels during the GT-R's first 14.76 m. With a fixed lens it grows from 7.91 to 8.67 pixels at 1280 × 720. The [camera tests](tests/driving-motion.test.js) check growth for every car, verify each cockpit eye point and simulate 60, 90, 120 and 144 Hz displays. At 160 km/h a 144 Hz renderer sampling 120 Hz physics directly repeats about 24 poses per second. Interpolation advances 30.86 cm per frame after startup. It costs one 8.33 ms tick of visual delay relative to simulation time. Lap timing and network packets still use the completed physics tick.

The [tire sound tests](tests/tire-audio.test.js) check the existing noise and squeal gain controls on all five cars. A seeded 48 kHz [Chrome audio render](tests/audio.mjs) of the GT-R peaked at −1.32 dBFS. These checks measure signal levels and transitions. They cannot establish how clearly a driver will hear grip changes on different speakers.

I inspected separate chase and cockpit captures at 6.0 s and 10.5 s in the dry Tsukuba run. For timing I ran the [browser lap](tests/browser.mjs) without screenshots at 1280 × 720 in Chrome on Apple M3 Metal. Both runs saved a valid ghost. The GT-R completed the lap in 85.58 s before and 85.01 s after. Average FPS was 59.3 and 58.4 respectively. The 95th percentile frame interval rose from 18.0 to 18.9 ms, with 24 and 46 intervals above 34 ms. Machine load varied substantially between runs, so this comparison cannot isolate a rendering regression. The changes add no render passes, geometry or audio nodes.

## Raised kerbs and individual wheel contact

The [kerb tests](tests/kerbs.test.js) compare the visible triangles on the three flat circuits to the tire and shadow height queries. The [suspension checks](tests/suspension.test.js) cover asymmetric wheel positions, individual corners, rebound, resets and pose reconstruction.

In Chrome I placed each of the five cars across a kerb at an angle. With only one front wheel on the 68 mm crest, the hub rose 68 mm and the chassis center settled about 17 mm higher. The other three hubs stayed at their original heights. Both sides worked and reset returned all wheels to flat pavement.

For a moving check I started the GT-R at a shallow angle to the right kerb before Roggia at Monza. The front right tire climbed first, then both right tires rode the kerb, then the rear tire descended last. Peak chassis lift was 34.0 mm at 18 km/h, 32.7 mm at 72 km/h and 24.4 mm at 198 km/h. A short run across five passes at a 1920 × 1080 viewport averaged 60.0 FPS. The suspension uses estimated damping and limited vertical load transfer. The hub follows the road at the center of the tire and the simulation assumes continuous ground contact.

## Three-driver lobbies and automatic relay

Three separate Chrome processes on the same Mac completed a standing-start 2,045 m race at 1280 × 720. One guest used an invite link and a direct connection. The other typed the same six digits and had no usable direct candidates, forcing the encrypted internet relay. All three screens placed the LaFerrari first (1:23.208), the Countach second (1:26.650) and the Aventador third (1:29.058). The rematch started with three drivers. One guest left and the other two continued with that guest shown as DNF.

Shorter driving checks with simulated finish-line crossings covered the two-driver code-entry flow with forced fallback, three-driver WebRTC and three-driver LAN. Lobby and HUD screenshots were checked at desktop and compact sizes. A local HTTP server exhausted a socket buffer and truncated a model transfer during a repeat run. After adding bounded retries, a forced connection reset on the host’s first Aventador request recovered in the same lobby and all three cars finished the short run. The code and invite stay available to a ready pair until the host starts or the third driver joins.

With direct routes blocked for every driver, each browser received all 13 test packets from each rival. The three scheduled starts differed by 3.4 ms on this machine. A separate mixed-connection test with one browser’s WebRTC API disabled confirmed the relay still worked. Another join attempt was rejected when three seats were occupied. Tests exercise the public services, but they cannot reproduce every combination of home routers or measure latency between distant players. See [the multiplayer harness](tests/multiplayer.mjs) and [connection details](MULTIPLAYER.md).

## Garage, multiplayer and 1080p endurance

The four additional game models together use 25.54 MiB and 806,633 triangles, down from 110.60 MiB and 1,904,802 source triangles. In that two-driver build, only the selected car and one rival loaded. In Chrome, two complete cycles through the garage returned to the same per-car geometry and texture counts. A separate loader test observed 72 decoded images across the five cars, each closed once during teardown. [Model checks](tests/fleet-models.test.js) verify the shipped GLBs and [the garage harness](tests/garage.mjs) checks paint, driving, camera changes and repeated swaps.

All five cars completed standing-start digital-input laps in both clear and wet conditions. See [specifications and sound calibration](VEHICLES.md). Two Chrome processes on the same Mac completed a 2,045 m WebRTC race. Both reported the LaFerrari ahead of the Countach. Shorter runs on WebRTC and a local Node server checked the lobby, invalid invitations, simultaneous start, speed display, finish times, rematch, departure and isolation from solo records. Real-world router combinations remain untested. See [multiplayer checks](tests/multiplayer.mjs).

A 135-second GT-R run on the previous version at 1920 × 1080 held near 60 FPS on this Mac. The first lap submitted about 244,000 triangles per frame, including mirror draws. This rose to about 310,000 with the full-detail ghost. The updated build uses a position-clustered exterior for replay and a shared shape for the depth pass. It also limits reflection updates, releases superseded cars and audio nodes, and reduces display updates and duplicate audio parameter writes.

[The endurance test](tests/endurance.mjs) drives an unmodified circuit at 1920 × 1080 with adaptive internal resolution. Pass a fresh Chromium page to `endurance(page, {offline:true})`. The test keeps only the current 30-second sample window and summary counters. CPU heap and backing storage are browser measurements. Renderer counters measure the number of resources. They do not capture total physical GPU memory.

The six-minute GT-R run with networking disabled after loading averaged 59.5 FPS across twelve 30-second windows. It reached lap five. The slowest window averaged 56.5 FPS while other Chrome tests ran on the same machine. Internal width fell as low as 1,271 pixels at sample time and recovered to 1,920. The final window averaged 60.02 FPS with a 17.6 ms 95th percentile frame interval. Frame submissions were about 237,000 triangles on lap one and stayed below 262,000 on subsequent window averages. The JavaScript heap fluctuated between 10.4 and 24.2 MiB. Buffer backing storage was 19.5 MiB, with 80 geometries and 34 textures throughout. Shader programs increased from 92 to 94 with the ghost then stayed level. There were zero network requests during the timed drive. I could not reproduce the sustained 40–50 FPS report or confirm a growing leak on this setup.

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) and [Netlify caching](https://docs.netlify.com/build/caching/caching-overview/) affect asset delivery. Once the local car and track load, solo racing runs without additional requests. Frame time depends on [browser rendering work](https://web.dev/articles/rendering-performance/). No Netlify account or deployment was created, and initial download times between hosts have not been benchmarked.

## Lap eligibility and local times

In a fresh Chrome profile at 1280 × 720, the keyboard driver took all four tires onto the grass on the back straight, rejoined and finished in 1:32.608. The lap averaged 59.98 FPS with an 18.0 ms 95th percentile frame interval. Both the pause menu and the garage after a reload showed the same best time. The [browser test](tests/browser.mjs) includes this run as `lapTimesTest`.

I also simulated 10 dry laps and three wet laps in an isolated browser profile. I checked the combined top 10, the separate weather lists and the count after a reload and restart. Reversing down the straight triggered the wrong-way warning and disqualified the lap. The [session tests](tests/session.test.js) cover a brief rollback, turning around in a forward gear and completing the next lap. The [records tests](tests/lap-records.test.js) cover tied times, older ghosts and unavailable storage.

## Cockpit clarity and gear settings

I listened to recorded first- and second-gear pulls and compared both mixes with the same [48 kHz test](tests/audio.mjs). At 6,900 RPM, the stereo difference signal dropped from −15.04 to −24.33 dBFS. This measures noise that differs between the left and right channels, including intake, road and wind. The centered engine cancels in that measurement. Overall cockpit level changed from −5.91 to −6.20 dBFS, still 6.19 dB above 3,500 RPM. The chase level stayed at −5.96 dBFS. The recorded run had no clipped samples.

I checked the shift selectors in Driving settings at desktop and phone widths. The [browser test](tests/browser.mjs) drives with K up and J down, checks that swapping the pair survives a reload, assigns E and Q, reloads, then checks the HUD and drives with the saved keys. The old pair stops shifting after remapping.

## Gravel recovery across all five cars

In the [Tsukuba recovery test](tests/session.test.js) each car starts stationary on gravel at 1,688 m, 10.5 m left of center. The driver holds full throttle and 35% right steering until all four tires reach full-grip pavement. These fixed-step Node simulations used dry tires and traction control, before the suspension changes were integrated.

| Car | Rejoin before | Rejoin after | Speed on rejoining |
| --- | ---: | ---: | ---: |
| GT-R | 4.37 s | 2.48 s | 52.5 km/h |
| LaFerrari | 4.95 s | 2.54 s | 45.8 km/h |
| Countach | 4.23 s | 2.44 s | 55.3 km/h |
| Aventador | 4.13 s | 2.40 s | 57.4 km/h |
| GT3 RS | 4.97 s | 2.55 s | 43.8 km/h |

All five also rejoined without damage in rain and with traction control off. The tune combines 70% peak grip with less drag and less slip under power. In the 68 km/h turn below, the cars changed course by 67–77% as much as on asphalt. In the [braking test](tests/physics.test.js), stopping from 100 km/h took about 31% more distance on gravel.

## Earlier grass and sand handling

I started in second gear at 68 km/h and held full throttle and right steering for 0.85 seconds. The [repeatable turn test](tests/session.test.js) checks all four contact patches throughout. Slip measures the angle between the car's nose and its direction of travel. Course change measures how much the velocity vector turned. These dry runs used traction control.

| Surface | Slip before | Slip after | Course change after | Speed after |
| --- | ---: | ---: | ---: | ---: |
| Asphalt | 2.7° | 2.7° | 15.5° | 82.0 km/h |
| Grass | 4.0° | 6.3° | 6.2° | 72.7 km/h |
| Sand | 4.0° | 9.1° | 4.7° | 67.6 km/h |

In Chrome I eased back to 13% throttle and steered toward the track center after the turn. The GT-R returned to pavement without damage from grass and sand in the dry, in rain and with traction control off in the dry. The sand run reached pavement 3.1 seconds after the start in the dry and 5.6 seconds in rain. At 1280 × 720 a full dry keyboard lap took 85.37 seconds, saved a ghost and averaged 60.0 FPS with a 95th percentile frame time of 18.0 ms.

The model treats grip, tire slip and rolling resistance separately. References include [iRacing's off-track changes](https://support.iracing.com/support/solutions/articles/31000172086-2024-season-1-release-notes-2023-12-05-04-) and [research on tire forces in dry sand](https://www.sciencedirect.com/science/article/pii/S0022489814000640). These earlier runs used estimated peak grip of 42% for grass and 29% for sand relative to pavement. The simulation does not model individual grains or permanent ruts.

## Upper RPM volume in chase and cockpit

I ran the same [48 kHz audio test](tests/audio.mjs) against both mixes in Chrome. Each fixed note lasts one second in second gear at full throttle. The table shows stereo RMS in dBFS for the final half second of each note and the final 750 ms on the limiter, including the cuts.

| Engine state | Chase before | Chase after | Cockpit before | Cockpit after |
| --- | ---: | ---: | ---: | ---: |
| 3,500 RPM | −12.25 | −12.28 | −12.07 | −12.13 |
| 6,200 RPM | −9.75 | −7.92 | −9.65 | −7.89 |
| 6,900 RPM | −9.49 | −6.01 | −9.48 | −5.94 |
| Limiter | −9.87 | −6.68 | −9.74 | −6.48 |

The last 700 RPM gained about 1.9 dB in both views. The limiter still produced distinct cuts, with a 7.9–10.6 dB difference between quiet and loud intervals under power and on a forced downshift. The test includes simultaneous tire squeal, curb strikes, exhaust pops and an impact. The highest sample reached −1.32 dBFS.

I also recorded the game output directly while holding first and second on the limiter in both views. That run averaged 59.9 FPS at 1280 × 720 with zero clipped samples. A separate run with automatic shifts, a handbrake slide and a camera switch averaged 60.1 FPS.

## Smoke and sand trails

At 1280 × 720, I compared chase and trackside captures of the GT-R at 18, 54 and 97 km/h in the same sand trap. The chase run averaged 60.0 FPS. At 18 km/h the tread marks were the clearest part of the trail. At 97 km/h the dust rose above the roof. I also recorded a 97 km/h entry across the grass and a slower run back onto the circuit. The trackside camera was for inspection only.

For a repeatable comparison, I held all four tires on sand for five simulated seconds at each speed, resetting the test seed to 35 for each pass. The table shows the 95th percentile of each measurement, excluding particles past 70% of their lifetime. Lateral distance is measured from the car's centerline. These are simulation measurements, and the visible edge depends on lighting and viewpoint.

| Speed | Distance behind car | Lateral distance | Height above ground |
| ---: | ---: | ---: | ---: |
| 18 km/h | 8.1 m | 2.2 m | 2.0 m |
| 54 km/h | 23.9 m | 3.2 m | 2.1 m |
| 97 km/h | 53.5 m | 4.3 m | 3.0 m |

I entered Turn 1 at 85 km/h and held the handbrake for 1.5 seconds. The slide peaked at 23.8° and the smoke kept rising as the car straightened. In cockpit view the mirror showed both the dust and the tracks. With rain enabled, the tires threw a low spray. The cockpit and wet chase runs averaged 59.9–60.1 FPS. The [particle tests](tests/tire-plume.test.js) check individual tire contact, trail growth, wet slides, cleanup and sustained four-wheel spray.

## Rev limiter and sand traps

I listened to [Aaron Beckett’s R35 hitting the limiter](https://www.youtube.com/watch?v=adnYu47gltM) and [Over & Out’s tires on loose dirt, sand and gravel](https://www.youtube.com/watch?v=hl2K2rDS5EA&t=133s). The first has distinct cuts and sharp bursts as the engine picks back up. The second moves from separated crunches into a rough rolling sound. Both served as listening references. The game synthesizes the sounds. The pulse timing, RPM drop and clutch response on forced downshifts are gameplay estimates.

In Chrome at 1280 × 720, the old tach stayed at 7,100 RPM after a third-to-second downshift at 130 km/h. With this update the HUD swept from about 6,580 to 7,100 RPM, with 4.8 pulses per second. Engine braking brought the car back into second gear’s speed range after 2.53 s. Holding W in second produced 6.1 pulses per second with road speed between 109.5 and 110.0 km/h. Shifting up ended the cut immediately. Chase and cockpit runs averaged 60 FPS.

The [seeded Web Audio test](tests/audio.mjs) compares loud and quiet 20 ms intervals. On the limiter the difference was 7.9–9.7 dB across both camera mixes, compared with 1.4–1.6 dB at a steady 6,900 RPM. The full render peaked at −0.77 dBFS.

I recorded all four tires on the same sand trap at roughly 18, 54 and 97 km/h, with asphalt passes on either side. In a separate first-gear launch with traction control off, the car accelerated from 18 to 55 km/h in 4.25 s while wheelspin brought the engine to the limiter. Both runs averaged 60 FPS.

## Engine braking

In Chrome at 1280 × 720, I started each run on the main straight at 55 m with both pedals released. I sent zero, one or two downshift inputs before the first physics tick. These are speeds after two seconds. Peak deceleration includes rolling resistance and air drag.

| Start | Selected gear | Previous | Revised | Revised peak |
| --- | --- | ---: | ---: | ---: |
| 130 km/h in fourth | Fourth | 125.3 km/h | 123.1 km/h | 0.10 g |
| 130 km/h in fourth | Third | 123.9 km/h | 120.2 km/h | 0.20 g |
| 130 km/h in fourth | Second | 121.0 km/h | 113.1 km/h | 0.41 g |
| 100 km/h in third | Third | 95.4 km/h | 92.8 km/h | 0.11 g |
| 100 km/h in third | Second | 92.5 km/h | 86.7 km/h | 0.33 g |

The double downshift used 52% of rear grip in the dry and 76% in rain. Neither run triggered ABS. For Turn 1 I downshifted to second 0.15 s into the trail-braking test below. The car stayed on track from 100 km/h in the dry and 85 km/h in rain. A separate dry stop with S from 100 km/h took 32.0 m.

I also accelerated from the grid, released W at 120 km/h and downshifted once. In chase and cockpit views, revs hit the limiter, fell as the car slowed to 101 km/h and rose again under power. Both runs together averaged 60 FPS.

[Nissan’s GT-R manual](https://www.nissanusa.com/content/dam/Nissan/us/manuals-and-guides/gtr/2024/2024-nissan-gtr-owner-manual.pdf#page=249) describes stronger engine braking in low gears. [Nissan’s transmission description](https://uk.nissannews.com/en-GB/releases/nissan-gt-r-the-supercar-for-anyone-anytime-anywhere) explains throttle blips during downshifts. The 115 Nm of drag at redline, residual inertia of 0.055 kg·m² and clutch timing are simulation estimates. The game still permits forced downshifts above the selected gear’s normal speed range.

## Braking and axle grip

I tested standing starts and rolling stops in Chrome at 1280 × 720. The rolling test sets the car to 100 km/h in third on the main straight and presses S at 92 m. Distance follows the car’s actual path from the first brake input. Deceleration comes from changes in speed at 120 Hz.

| Rolling stop | Distance | Time |
| --- | ---: | ---: |
| Dry with ABS, previous | 34.05 m | 2.47 s |
| Dry with ABS, revised | 32.13 m | 2.30 s |
| Wet with ABS, revised | 43.31 m | 3.09 s |
| Dry without ABS, revised | 45.20 m | 3.27 s |

The dry car reached 0.55 g after 25 ms, 0.87 g after 50 ms and 1.19 g after 100 ms. ABS first intervened at 92 ms. In a separate simulated 70 mph stop, the car took 40.5 m. [RAC’s review of the 2020–2022 GT-R NISMO](https://www.rac.co.uk/drive/car-reviews/nissan/gt-r/gt-r-nismo-2020-2022/) reports 40.9 m from that speed. That earlier model provides a rough comparison. Brake pressure response, bias, tire coefficients and steering assistance are game estimates.

For Turn 1, I applied 76% pedal travel at 209 m, began easing off at 0.15 s and released by 1.12 s. The car stayed on track at 100 km/h in the dry. The same entry ran wide in rain. At 85 km/h in rain it held the turn. Both successful corner runs averaged 60 FPS.

The [braking tests](tests/braking.test.js) isolate the contribution of each end of the car. At 75% pedal travel with ABS off, only the axle on grass locked. In the same 40% brake turn with ABS on, putting the front tires on grass produced 4.5° of body rotation over 0.75 s. Putting the rear tires on grass produced 11.3°. Previously both gave 14.4°. Each axle now combines its two tire loads before solving for steering and braking forces. The simulation does not model separate left and right wheel speeds.

The [browser driver](tests/browser.mjs) completed a valid dry lap in 1:25.400 with a peak of 189 km/h. The lap averaged 59.96 FPS, with 95% of frame intervals at or below 18.1 ms. The saved ghost appeared on lap two.

## Engine volume at redline

I compared identical second-gear runs in Chrome at 48 kHz. Each row measures the last half second of a steady note. Values are stereo RMS in dBFS, with higher values indicating a louder signal.

| Engine state | Chase before | Chase after | Cockpit before | Cockpit after |
| --- | ---: | ---: | ---: | ---: |
| 3,500 RPM at full throttle | −16.1 | −12.4 | −15.6 | −11.8 |
| 6,900 RPM at full throttle | −15.6 | −9.4 | −15.4 | −9.4 |
| 7,100 RPM on the limiter | −16.1 | −9.4 | −16.1 | −9.5 |

In a separate 1280 × 720 keyboard run, I held first and second at the limiter in both views. The game averaged 60 FPS and the captured output peaked at −0.77 dBFS with zero samples at full scale. The [audio test](tests/audio.mjs) checks that the engine gets louder through the rev range, holds its level on the limiter and leaves headroom when a curb strike, slide, impact and exhaust pop overlap.

## Surface sound

At 54 km/h in second gear, a 1280 × 720 Chrome run crossed asphalt, grass, sand and both red-and-white curbs in separate rolling starts. I recorded the stereo mix and checked the tire contacts against screenshots. The run averaged 60.0 FPS. The left curb was 5.0 dB louder in the left channel and the right curb was 5.2 dB louder in the right channel. I also checked the muffled cockpit mix and a faster pass over the left curb at 108 km/h.

On a shallow approach to the left curb, the first hit came from the front-left wheel with three tires still on asphalt. The rear-left wheel joined 187 ms later. The front wheel cleared the curb first. The green strip beyond the last painted edge produced no curb impacts.

The [Web Audio test](tests/audio.mjs) repeats the 54 km/h comparison. In the seeded stereo render, sand produced 6.7 dB more energy than grass between 3.2 and 6.4 kHz. After returning to asphalt, the level was within 0.2 dB of the first asphalt pass. [Track](tests/circuit.test.js) and [contact](tests/session.test.js) tests cover the paint boundaries, mixed surfaces, single-wheel entry, rejoining and reset.

## Drift path through Turn 1

Two Chrome runs entered the right-hander at about 85 km/h in second gear with traction control on. At 212 m the driver held W and D for four seconds and Space for the first 1.5 seconds. The previous build ran wide into the gravel and hit the barrier. The updated car stayed on the asphalt, slowed to 61 km/h at two seconds and recovered without damage.

| Measurement | Previous | Updated |
| --- | ---: | ---: |
| Change in direction of travel after 1 s | 3.55° | 13.50° |
| Change in body heading after 1 s | 31.89° | 36.59° |
| Change in direction of travel at handbrake release | 6.65° | 26.66° |
| Distance outside the centerline after 2 s | 10.53 m | 3.47 m |

The test measures the angle of the world velocity vector independently of body yaw, following the distinction in [Stanford’s drifting research](https://ddl.stanford.edu/sites/g/files/sbiybj25996/files/media/file/marty_avec2018_fullpaper_0.pdf). The game uses its own simplified handbrake and steering assists. These are simulated results. The 1280 × 720 browser run averaged 60 FPS during the six-second gameplay capture.

[Physics checks](tests/physics.test.js) exercise both directions, straight braking, release, speed loss and traction control on and off. A [rolling-start check](tests/session.test.js) repeats the turn against the actual track edges.

## Exhaust flames and sound

A third-to-second downshift at 133 km/h lit all four exhaust outlets. Chase-camera captures in dry and wet weather showed a longer first burst and a smaller flash roughly 120 ms later. The light on the road stretched farther in the rain. In a separate 1280 × 720 recording of the approach to Turn 1, two downshifts each produced a pair of pops. The game averaged 60.0 FPS over the 6.45 s capture. A 1440 × 900 run with both camera views and audio recording averaged 58.9 FPS.

The [timing tests](tests/afterfire.test.js) cover rapid taps at 30, 60 and 120 FPS, automatic downshifts, quiet low-speed shifts and resetting during a burst. The [audio test](tests/audio.mjs) checks the synthesized pop in isolation with exterior gain, cockpit gain and mute. No recording is required for playback.

## Rapid downshifts

At 133 km/h in third, two rapid downshifts previously left the car in third. On the same straight after the change, the HUD showed first gear, 132 km/h and 7,100 RPM. Pressing M while coasting returned the car to third at 126 km/h and 5,660 RPM. Braking and downshifting at 90 km/h gave 5,810 RPM in second.

In cockpit view, two simulated LB presses at 135 km/h selected first. The first RB press selected second at 7,100 RPM. The next selected third at 5,830 RPM. Both runs ended with zero damage. The controller check used a simulated browser gamepad.

## Engine and tire sound

For the R35 engine, I listened to [AutoTopNL’s GT-R NISMO acceleration and flyby](https://www.youtube.com/watch?v=ETUNtvkXhRk&t=412s) and [Bros FOURR Speed’s stock exhaust and POV run](https://www.youtube.com/watch?v=zRWKDKn8TTw&t=93s). Short frequency analyses helped balance the lower bank rhythm, the stronger firing note and the broader intake noise under load. The microphone positions and road noise differ, so these are listening references. All in-game audio is synthesized.

[The audio test](tests/audio.mjs) runs a seeded Web Audio render in Chrome at 48 kHz. It simulates a launch, upshift and handbrake turn. It then holds speed, angle and engine RPM steady to compare microphones and surfaces. The test estimates the strongest additional tire band at 40 Hz intervals against the same car with zero slip.

| Measurement in that test | Previous | Revised |
| --- | ---: | ---: |
| Bank rhythm relative to firing band under acceleration | −10.1 dB | −0.9 dB |
| Strongest additional tire band on dry asphalt | 1,280 Hz | 2,000 Hz |
| Cockpit reduction at that band | −0.4 dB | 5.3 dB |
| Wet asphalt reduction at that band | 0.2 dB | 9.1 dB |
| Gravel reduction at that band | 3.5 dB | 15.5 dB |
| Peak signal level | −3.2 dBFS | −3.9 dBFS |

The screech varies with speed, tire slip and drift angle. A separate real-time keyboard test in Chrome checked two launches, a handbrake slide, recovery, a camera switch, braking and mute.

## Handling, scale and direct GLB loading

A dry run of the 2,045 m layout finished in **1:25.167** with the original supplied GLB rigged at load time. The automated keyboard driver peaked at 188.7 km/h. It recorded a valid ghost and stayed within 41% of the distance from centerline to track edge. Frame rate averaged 59.29 FPS. The 95th percentile interval was 19.2 ms.

- The rendered car measures 4.70 m long. The 1,024 road segments cover 2,044.93 m measured as straight chords. Sampling the curves every 10 cm gives 2,045.00 m.
- At a displayed 100 km/h, 100 m takes 3.60 s. The first straight’s 150 m, 100 m and 50 m boards are at 62 m, 112 m and 162 m from the grid. The camera widens and moves lower as speed builds. No distance multiplier is applied.
- In separate browser recovery scenarios, the car started stationary on the left at 1,300 m on grass and 1,688 m on gravel. Holding W and steering right to rejoin gave 36 → 69 km/h on grass and 29 → 45 km/h on gravel at 2 → 4 seconds. Both returned to the road by six seconds without damage. That earlier build disqualified those laps. The current rules allow both excursions.
- On uniform grass, holding full gas and steering from rest previously produced 20 → 16 → 7 km/h at 2, 4 and 6 s. The revised response gave 26 → 37 → 42 km/h. Gravel changed from 17 → 15 → 5 to 22 → 32 → 35 km/h. The handling tests also exercise wet tires, traction control off and wall contact.

## Earlier browser sessions

The automated driver in [tests/browser.mjs](tests/browser.mjs) sends digital keyboard inputs, reacting to the actual car position and track curvature. It does not teleport the car, write velocities or replace the integrator. Times are standing-start laps. FPS is the number of frame intervals divided by elapsed wall time, including screenshots during the lap where specified.

| Session | Clean lap | Peak | Mean FPS | 95th percentile frame interval |
| --- | ---: | ---: | ---: | ---: |
| Dry, before live mirrors | 1:25.100 | 189.3 km/h | 59.93 | 17.5 ms |
| Dry, mirrors and screenshots | 1:25.125 | 189.4 km/h | 58.43 | 19.2 ms |
| Rain, mirrors and screenshots | 1:40.300 | 175.4 km/h | 58.26 | 19.7 ms |
| Dry run before handling changes | 1:25.133 | 189.2 km/h | 59.71 | 18.4 ms |

The first run exposed a frame-time spike when smoke first appeared. The game now prepares the smoke and road programs under the loading screen. The later passes added a rear camera shared by the clear coat and mirrors, projected car shadows and instrument animation. Ghost playback was checked on lap two. The final optimization merges the ghost shell into a depth pass and a single translucent draw, isolates its geometry from impact damage and skips hidden dashboard parts in chase mode.

## Driving and interface

- Accelerated, shifted, turned and used Space at speed. A captured slide reached 24° at 88 km/h, leaving tire marks and smoke. Releasing the handbrake restored rear-wheel rotation.
- Struck a barrier, checked damage and reset the run. Fixed stale post-impact speed and the direction of yaw from an oblique impact. Added regression checks for both.
- Started, paused, resumed, returned to the garage, switched paint and weather, orbited the car and switched to the right-hand-drive cockpit. Checked desktop and portrait/landscape phone layouts.
- Verified per-weather ghost records and fixed interpolation across the last fraction of the recording interval. Reverse crossings and out-of-bounds laps cannot set a best time.
- Tested simulated controllers, device selection, shared axes and reversed pedals. No physical wheel, pedal set or force feedback was tested. A separate offline Web Audio test exercised idle, acceleration, shifts, drifting, curb noise, off-track noise, an impact and muting.

## Physics checks

The [Node tests](tests/) exercise the 120 Hz simulation independently of rendering. A different steering and braking strategy from the real-time browser test completed a dry lap in 81.39 s and a wet lap in 95.67 s. Example simulation results include a 3.24 s launch to 100 km/h, a 33.52 m dry ABS stop from 100 km/h and a 45.52 m wet ABS stop. These are estimates from the model. Tire, suspension and collision responses have not been calibrated against instrumented real-car runs.

## Repeatable browser checks

Screenshots stay in the local `screenshots/` directory. The speed check sets up a rolling start in third gear, controls the gas pedal and uses wall-clock timestamps at measured world coordinates. It compares physical displacement, the displayed speed and projected lap distance. Use a fresh page for each check.

For a repeatable test, start the server and call `lapTest` on a fresh Playwright page. Use `output: false` to time uninterrupted driving. A typical script, run from this directory where Playwright is already available, follows.

```js
import { chromium } from 'playwright'
import { lapTest, speedTest } from './tests/browser.mjs'
import { audioTest } from './tests/audio.mjs'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({viewport:{width:1440, height:900}})
  await page.goto('http://127.0.0.1:8085/')
  console.log(await audioTest(page))
  console.log(await speedTest(page))
  await page.reload()
  console.log(await lapTest(page, { rain: false, output: false }))
} finally {
  await browser.close()
}
```
