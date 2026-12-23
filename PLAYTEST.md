# Playtest log

These results describe the machine, build and workload in each test. Unless otherwise specified, older browser checks used a fresh profile in locally installed Chrome on Apple M3 Metal at a 1440 × 900 CSS viewport. Those earlier builds could reduce internal resolution automatically. New profiles use fixed settings. Timed WebGL tests use fixed settings unless invoked with `--auto`.

## Automatic performance on Max

I used installed Chrome 159 on an Apple M2 Pro with 16 GB of memory, a 1920 × 1080 CSS viewport at 1× density and the GT-R. Both wet races used the cockpit, Quality rivals and two local motion peers driving the LaFerrari and 911 GT3 RS. Only the measured driver rendered the race. See the [WebGL commands](README.md#webgl-performance) to repeat these tests.

| Max drive | Minutes | FPS | p95 | p99 | Over 50 ms | Worst |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Monaco, wet | 30 | 59.51 | 18.5 ms | 22.9 ms | 31 of 107,206 | 654.6 ms |
| Monza, wet | 15 | 59.94 | 18.6 ms | 19.3 ms | 6 of 53,974 | 122.1 ms |
| Tsukuba, dry, six AI drivers | 3 | 59.94 | 19.4 ms | 20.0 ms | 2 of 10,799 | 84.7 ms |

The wet runs met the frame-time targets of 20 ms at p95, 30 ms at p99 and fewer than 0.1% of frames over 50 ms. Both maintained about 20 outgoing updates per second with no late shader checks or sustained slowdown. Monaco’s slowest 30 seconds averaged 57.41 FPS. Its longest pause occurred on lap three, 315 metres in. The prior frame submitted in 3.4 ms. The cause of the interruption is unknown.

Automatic mode kept the 1080p canvas and selected detail throughout. Monaco rendered 74.8% of frames internally at 1080p, 15.0% at 972p, 8.6% at 900p and 1.6% at 720p. Monza stayed at 1080p. A simulated 20 FPS check exercised all levels, camera changes, pause and switching back to fixed graphics. It detected no blank frames at the sampled points or shifts of the timer, map or meters.

For a same-build comparison, the first three minutes at wet Monaco averaged 59.96 FPS with automatic rendering. Five of 10,797 intervals exceeded 30 ms. A separate three-minute run with automatic rendering switched off averaged 46.43 FPS at 2880 × 1620. It recorded 1,484 of 8,363 intervals over 30 ms and failed the late slowdown check. The fixed run drew more pixels and refreshed reflections more frequently.

An earlier 15-minute automatic Monaco run averaged 54.30 FPS and failed the late slowdown check under heavy system load. The final run included short reuse of car shadows on straights. Background load also varied. These measurements cannot isolate the effect of that change or guarantee 60 FPS on other machines.

### Fixed Max and the default setting

The Display switch is saved separately. An unset preference used Automatic in `fca9a1f` and uses fixed rendering since `58c576b`. At a 1920 × 1080 window and 1× density, the GT-R starts at 1920 × 1080 on Automatic and draws 2880 × 1620 on fixed Max. The latter has 2.25 times as many pixels. A previously saved choice still applies.

I compared three wet Monaco cockpit views in installed Chrome on Apple silicon. At each position I alternated six pairs of 12 draws with the GT-R and no opponents, waiting for the GPU with a one-pixel read at each batch boundary. With the preference unset, median time per draw rose from 6.25 ms on `fca9a1f` to 11.48 ms on `c0b11ae`. Both submitted about 1.49 million triangles. The camera also requested four multisamples instead of two and the secondary passes used different schedules.

For a fixed-size comparison I used 2880 × 1620, three locations and eight alternating pairs of 16 draws per location. Dry Tsukuba chase views took 11.33 ms on `fca9a1f` and 11.38 ms on `61475c9`. In the latter build, going from Max to Max + took Hikari’s dry daytime chase views from 5.31 to 5.42 ms and the original Gotham’s wet cockpit views from 9.62 to 9.63 ms with Normal traffic. These measurements isolate drawing at stationary viewpoints. Use a timed drive to capture moving traffic, newly streamed blocks, network activity and stutters.

### Hikari and fixed Max after the Gotham 4K update

I used installed Chrome with ANGLE Metal on an Apple M3. In wet Hikari at night with Max + scenery, rush traffic and the GT-R cockpit, the move to an offscreen multisampled scene in `337616d` increased median time per draw from 6.85 to 8.22 ms. I used four starting locations, 24 alternating pairs of 16 advancing frames and a one-pixel read at each batch boundary. The scene stayed at 2880 × 1620.

Hikari's final pass only samples colour. The scaler still renders with depth testing and four samples per pixel, then resolves colour alone. I compared this with `fae720a` using three or four locations per scene. The Max post-processing pass on other maps still samples resolved depth for contact shadows.

| Fixed Hikari scene | Alternating pairs | Earlier median | Colour-only resolve |
| --- | ---: | ---: | ---: |
| GT-R, Max, dry chase, 2880 × 1620 | 32 × 20 frames | 5.75 ms | 5.08 ms |
| GT-R, Max +, wet night cockpit, 2880 × 1620 | 32 × 20 frames | 7.44 ms | 6.85 ms |
| F1, Max +, dry hood, 3840 × 2160 | 24 × 16 frames | 9.90 ms | 9.09 ms |

The change won 87 of 88 pairs. All 504,442,368 pixels matched in 186 comparisons. These batches measure rendering throughput, excluding display pacing. A separate 21-second dry start and 20-second wet start had no new program lookups during driving after preparing the shrine and barrier materials at load time. Their longest intervals were 17.9 and 18.7 ms.

A garage check also caught the STI refraction pass restoring the canvas while a multisampled showroom was active. Registering the external target with Three fixed the invalid blit. Four angles each of the STI, GT-R and F1 matched the earlier multisampled canvas in `9b422ed` at 1440 × 810.

For the exhaust loops, I used a fixed random sequence and compared every sample from eight voices at five rates with nine seeds in Chrome's offline audio context. All 360 loops matched. At 48 kHz, median preparation time for all eight fell from 10.2 to 5.4 ms. The city caches each loop after its first use.

### Spreading out Gotham County streetlight updates

In `50d86d1`, Ali split nearby building construction across frames. The loader works toward a 2.35 ms budget, keeps the previous skyline visible and finishes urgent blocks immediately. I compared the loader with the earlier one in Chrome over four 2.1 km routes in 1.5 m steps. Of 5,600 updates, 267 took over 5 ms before the change and 44 after it. With the order reversed, those counts were 271 and 30. These timings exclude scene drawing.

I applied the same idea to lighting in dense blocks. A spare pair of canvases takes about 5 MiB at Max. The visible map stays in place until the 128 m boundary. A turn, teleport or change of tiles can still trigger a complete redraw. Across 97 updates on Bowery, Times Square, Civic Centre and Trigate, both lighting layers matched a fresh redraw byte for byte.

I measured one moving update per animation frame in Chrome on an Apple M3, including Three.js texture uploads and excluding traffic and scene drawing. The 1.5 m test ran the new version first. The 2.5 m tests ran the earlier version first.

| Route and step | Updates | Earlier p99 | Prepared lights p99 | Updates over 16.7 ms, before → after |
| --- | ---: | ---: | ---: | ---: |
| Bowery, 1.5 m | 830 | 22.8 ms | 11.0 ms | 12 → 2 |
| Bowery, 2.5 m | 348 | 23.1 ms | 16.1 ms | 9 → 3 |
| Times Square, 2.5 m | 348 | 21.3 ms | 14.0 ms | 9 → 2 |

The mean changed by at most 0.23 ms per update. The improvement was concentrated at the cell boundaries. There were still individual stalls, including one 119 ms update in the second Bowery test.

### Wet City starts and late rush-hour stops

In two short Chrome traces at Trigate, the first moving frame took 94.4 and 77.4 ms. I used a GT-R, rain, rush-hour traffic, Max + scenery and fixed 2880 × 1620 rendering. The first trace spent 75.2 ms in a program log query. The second identified the traffic tire spray shader. Since `e58b72a`, the loading screen draws zero instances of that effect using the actual wet material. The next five-second sample had 302 frames, a 17.7 ms worst interval and no late program links. The [spray test](tests/city-optics.test.js) compares the first live particles with a cold start. These short traces isolate startup and exclude the time spent loading.

On the updated County highway route, two stopped drivers could each mistake the other for crossing traffic when their predicted movement was zero. Both the dry and wet GT-R simulations stopped near 21 km on Somerset Expressway after about 15 minutes. With `2f655f9`, the traffic simulation uses the cars' headings for very small forecast movements on the same highway. I ran each route for 2,535 simulated seconds with 82 traffic cars. The wet run covered 58.5 km and the dry run 58.4 km, with no contacts. A separate check varied starting offsets, update order and direction across all three lane drops. 84 of 84 pairs cleared within 27 seconds, up from 48, with no overlaps. The [regression test](tests/gotham-traffic.test.js) covers both directions from a standing start. These simulations verify that the driver keeps moving, without timing WebGL.


### Driving into Times Square at 4K

I used a fresh Chrome profile and one scene at a time, with a 384 MiB JavaScript heap limit and a 2 GiB ceiling for the browser process family. The Theatre District check used the Batmobile, normal traffic, rain, Max Max Max +, fixed maximum graphics and a 3840 × 2160 drawing buffer. Before splitting block construction across frames, the HUD read 49 FPS with a 33.4 ms p95 frame interval. A 3.9 second drive with the change recorded 236 frames and 16.7 ms at p95. Peak sampled browser RSS was 1,847 MiB. These are short local checks.

For a fast approach I ran `node tests/county-street.mjs 'highway=brown/7800/-10.6' display uhd air rain profile approach`. The 432 m camera pass sampled 290 frames across three sections. The p95 frame intervals were 16.7, 16.7 and 16.8 ms. None of the 794 new building meshes observed by the probe appeared more than a metre inside its outer visibility radius. This test isolates the scenery.

The CPU comparison at rest used the same Theatre District location, an empty signals list, placeholder materials and 380 streaming updates. Both versions finished with 66 blocks, 272 detail groups, 55 mirror meshes and 5,810,977 vertices. The p95 time spent loading fell from 9.5 ms to 3.3 ms. `tests/gotham-stream.test.js` checks visibility during loading and cleanup when jumping or leaving the scene.

### Gotham County block generation

I compared building and courtyard placement with `2fc4451` at 2,778 street tiles plus 500 offset positions. The two versions returned the same ordered data for 47,771 lots, including 11,718 storefronts, and 28,170 courtyards. All 165,063 entries used to protect adjacent footprints matched. The lighter skyline pass and the detailed pass retained the same visible addresses.

I also ran the Max + block loader without GPU drawing in installed Chrome. Each pass covered the Theatre District, Bowery, Trigate and Civic Centre in 3 m steps, with 1,482 block requests. I averaged two runs of each version in opposite order. Building placement took 584 ms before and 464 ms after across the four routes. Courtyard placement took 88 ms and 71 ms. For moving updates that requested buildings, p95 stayed at 2.3 ms. In the Civic Centre, retained JS heap after collection fell from 55.4 to 53.8 MiB. The improvement reduces CPU work during streaming. These timings exclude rendering and traffic.

## Max maps and multiplayer

I tested the Max maps and camera-specific roadside trees from `7ecb211` with the additional woodland, lighting and vehicle changes. I used installed Chrome 159, ANGLE Metal on an Apple M3 and a 1920 × 1080 viewport. With Max maps, maximum graphics and Quality rivals the drawing buffer stayed at 2880 × 1620. Dynamic resolution was off.

### Image checks and memory

The [scenery test](tests/scenery.mjs) compares whole tiles and groves against the selected geometry in the same scene. All 456 images matched byte for byte across 713,318,400 pixels. Each of the eight layouts used 12 poses at each detail setting, including rear views, wet roads and all four driving cameras. These figures compare with the full reference inside the test. They include optimizations already present in the game.

| Map setting | Images | Triangles in reference | Triangles submitted | Draw calls before and after | Packed scenery buffer savings |
| --- | ---: | ---: | ---: | ---: | ---: |
| Performance | 228 | 45,079,406 | 36,048,204 | 13,072 → 13,962 | 39.0% |
| Max Max Max | 228 | 252,223,602 | 142,069,820 | 34,825 → 34,358 | 48.8% |

The Max comparison saved 43.7% of the triangle submissions. The buffer figures cover the measured indexed scenery and colour palettes. They exclude vehicle assets, postprocessing targets and other textures. Fewer triangles can leave room for more geometry without shortening a frame that spends most of its time shading pixels.

I also tested rain against an always-allocated sunlight reference. After warming the live F1 instruments, all 64 paired wet and clear views across eight layouts matched, including their mirrors and available wet-road reflections. The cold reference differed from itself in a small dashboard region. Rain freed the 4096 × 4096 and 2048 × 2048 colour and depth targets on seven layouts. Monaco retained the 4096 × 4096 target for the harbour. Returning to dry weather restored the full shadows.

For three GT-Rs, the six original and updated views matched across paint changes, departures and reloads. The embedded images decoded 13 times instead of 39, reducing the uncompressed RGBA size from 152.25 to 50.75 MiB. In the isolated car renderer, Three reported 17 textures with the three cars loaded, down from 43. The Aventador, Countach, LaFerrari, GT3 RS and Silvia passed the same checks. All 36 frames matched, and no embedded car bitmaps remained open after the last vehicle left. Sharing applies only when cars use the same source.

### Max map images in a multiplayer lobby

When a guest visits the host's track, the game keeps the home map for the return to the garage. Maps can now reuse the same decoded photographs and sky canvas by URL. Each map still creates its own textures with independent settings. Unreferenced images are eligible for garbage collection.

I loaded Monaco and Monza together in installed Chrome using the local game server and normal browser caching. Calls to decode an image fell from 19 to 11. Sharing the sky avoided one 4096 × 1024 canvas, equivalent to 16 MiB at four bytes a pixel. Both versions made 11 image requests and created 19 textures. Keeping all eight Max layouts for a stress test reduced the number of distinct images from 77 to 19 and sky canvases from eight to three. All image pixels, dimensions, formats, colour spaces, wrapping and anisotropy matched. The [image tests](tests/map-images.test.js) also cover retries and simultaneous loads.

I also connected two Chrome pages through WebRTC with local signaling. A guest with Monaco as the home track joined Monza. The host switched to Tsukuba, Monaco, Eifelring and Monza. The guest then left for the garage. The guest's cumulative image decodes fell from 49 to 11 and sky crops fell from five to one. Both versions reported 83 textures on the last visit to Monza and 23 when the guest returned. The number of decodes on a longer tour can depend on when the browser collects unused images.

### Room for more scenery and cars

I repeated the 456 image comparisons with the smaller index buffers. All 713,318,400 pixels matched. Summed across the eight layouts, the measured Performance buffers used 63,060,688 of 103,398,868 reference bytes and the Max buffers used 204,833,335 of 368,822,588 reference bytes. Only the active layout needs to be resident.

I then removed unused texture coordinates on Max surfaces that project by world position. Wall lighting still needs the original vertical coordinate, including on the edges of tiny triangles. All 228 Max views matched the original geometry again, at 188,707,716 bytes. The combined savings against the unpacked reference were 39.0% on Performance and 48.8% on Max.

Grouping neighboring tiles to use 16-bit indices trades some loading work for that space. On Max Monaco the extra work took about 111 ms during loading. Of 120 paired batches with two nearby cars, 61 were faster. The median difference rounded to zero. I would budget the extra memory for objects without assuming the smaller buffers will raise FPS.

I compared the terrain visibility test with the same packed scenery using only camera frustum checks. A group of trees can be skipped if every line from the eye to its canopy passes through opaque terrain. Across 124 poses each at Tsukuba, Monza, Eifelring, Kelo Forest and Kirisame Hills, 1,480 images matched byte for byte (3,279,444,480 pixels). These included rear views, wet reflections, 4K, wide and portrait buffers. Submissions fell from 1,128,123,862 to 937,065,806 triangles, down 16.9%.

A separate survey of 360 forward views per course cut triangle submissions by 17.1% overall. It showed the most benefit on Eifelring (26.4% fewer triangles) and the least on Monza (6.2%). Testing terrain cost roughly 0.06–0.16 ms of CPU time per view.

For a capacity check I spaced extra copies of Monza's existing 118-triangle street lamp along the course, alternating sides in the same batch. With 2,000 extra lamps, the measured Max buffers used 29,237,558 bytes, still below the 35,888,228-byte unpacked reference **without** extra lamps. Each density passed 30 image comparisons against its own unpacked version.

At eight spots in wet Max Monza I timed 24 batches of 18 frames per density from the cockpit of a LaFerrari, with a GT-R and GT3 RS ahead. The averages grew from 2.305 to 2.360 million submitted triangles with about 605 draws in both cases. Median render times were 14.97, 14.39 and 15.69 ms with 0, 1,000 and 2,000 extra lamps. Separate runs varied enough that the 1,000-lamp result should not be read as a speedup. The lamps were only in the test. Animated or individually drawn objects have different costs.

I loaded three copies of each of the nine imported vehicles in turn, with different paint, steering and wheel angles. The first was the player, the other two were multiplayer rivals. All 54 images matched the previous renderer, including departures and reloads. Denting the player left the opponent's image unchanged. Each group returned to zero tracked buffers and geometries when the last car was disposed.

With three GT-Rs, the tracked WebGL vertex and index buffers fell from 20.66 to 9.99 MiB and the uploaded geometry count fell from 126 to 59. The Raptor went from 17.02 to 9.82 MiB and the STI from 2.82 to 1.32 MiB. The savings across the nine three-car groups ranged from 1.49 to 10.66 MiB per group. These measurements exclude textures. All drivers can share identical fixed parts, including the seats and interior trim. The player's damageable panels stay private. Rivals can share identical, fixed panels because the multiplayer protocol only transmits their motion and driving state.

The three F1 cars went from 25 to 11 active textures by sharing the fixed artwork while keeping the live instruments separate. The Raptor and F1 loaders also skip copying attributes that their original adapters discarded. Instrumenting `ArrayBuffer.slice` during one load showed 25,431,456 fewer bytes copied for the Raptor and 1,477,536 fewer for the F1. Download sizes are unchanged.

The Max foliage mask now uses one eight-bit channel. The asphalt, sand and snow normal maps each use two. At 1024 × 1024 including all 11 mip levels this saves 4 MiB for the mask and 2.67 MiB for the active normal map. Chrome and a local WebKit view each matched every channel used by the shaders and 1,048,576 filtered samples per map against the four-channel versions.

The garage now releases its floor reflection and refraction buffers when leaving for a race or replay. For the STI at 1920 × 1080, Chrome reported 29 active textures during a Performance drive, down from 32. The two unused studio refraction targets requested 98.9 MiB of four-sample and resolved RGBA16F colour storage alone, excluding depth, mipmaps and driver overhead. Actual physical memory use depends on the GPU. Switching to Max also released the old Performance race target. Over 24 checks with the STI and GT-R, the garage images before disposal and after recreation matched exactly.

### Memory retained after the first draw

The static geometry upload in Gotham County (`337616d`) now applies to circuit and city tiles too. The same WebGL context draws the main view, mirrors, shadows and reflections. It keeps the uploaded buffers. The CPU keeps the bounds, draw counts, material palettes, moving parts and editable positions and UVs for collisions. Static road textures can also release their source canvases after upload.

I compared with `749cd1d` in local Chrome on an Apple M3. I used fixed Max at 2880 × 1620 with the GT-R cockpit and rain. I stopped the simulation at the start and several more locations, rendered each view and collected garbage before reading Chrome's `Runtime.getHeapUsage().backingStorageSize`. The cities used Max + scenery, night and rush-hour traffic. The final readings include other live buffers on the page. They exclude GPU allocations and canvas backing stores.

| Scene | Locations | Earlier | After upload |
| --- | ---: | ---: | ---: |
| Monaco | 7 | 96.1 MiB | 35.1 MiB |
| Hikari | 5 | 114.0 MiB | 81.9 MiB |
| Original Gotham | 4 | 98.6 MiB | 76.9 MiB |
| Gotham County | 4 | 150.5 MiB | 137.6 MiB |

The WebGL scenery comparison covered 19 combinations of layout and detail. All 696 images matched the reference, including mirrors and wet roads. The Max views released 61.0 MiB of geometry arrays at Monaco, 28.6 MiB at Eifelring and 38.1 MiB at Hikari Max +. The total varies with the tiles seen. This measures room for more assets. GPU drawing still costs time.

### Memory while building a map

Most scenery quads send four positions, one tint and one texture rectangle to the builder. The common case now holds 19 numbers per quad, down from 38. Road lighting, terrain normals and hand-edited UVs still use individual corner values. The builder generates the same triangles in the same order when it packs the mesh.

I compared the builder in [7e5d265](https://github.com/HOPE028/driving-game/commit/7e5d265) and the compact builder in Chrome 159, with the same local artwork and Max detail. I loaded each venue twice per version, reversing the order on the second pass. I measured the increase in live JavaScript heap from just before building the map to the first scenery batch being packed, collecting garbage at both points in the **test only**. Median savings across the nine venues were 32.9%.

| Max scenery | Before | After |
| --- | ---: | ---: |
| Monaco | 283.3 MiB | 198.8 MiB |
| Eifelring | 172.2 MiB | 114.5 MiB |
| Kirisame Hills | 124.4 MiB | 83.1 MiB |
| Bahrain | 119.1 MiB | 77.1 MiB |
| Monza | 109.9 MiB | 73.7 MiB |
| Hikari City | 98.2 MiB | 61.8 MiB |
| Tsukuba | 59.1 MiB | 43.1 MiB |
| Kelo Forest | 48.0 MiB | 38.1 MiB |
| Red Mesa | 46.6 MiB | 34.4 MiB |

This measures temporary build data. It excludes the garage, cars, traffic, GPU memory and frame buffers. The game releases the build arrays after packing, so the memory occupied by the finished meshes is unchanged. Peak usage between collections varies with the browser's collection schedule. In a separate set of 36 builds without forced collection inside the builder, the mean of the two sampled heap peaks fell from 802.9 to 531.3 MiB at Monaco and from 333.5 to 312.4 MiB at Eifelring. One earlier Eifelring pair went up by 24.7 MiB.

I also built all nine layouts at both detail settings in Node using canvas stubs. The mesh and instance arrays, indices, material palettes, bounds and transforms matched in each pair. With Hikari's coastal expressway, the Max layouts stored 44.8% fewer numbers before packing 2,764,454 quads. The Performance layouts stored 42.9% fewer before packing 908,515. These counts describe the temporary arrays, independent of the engine's allocation policy.

The Hikari checks include the coastal routes and their ramps. At both detail settings, the main camera, mirrors and wet road matched the original vertex colours and triangle order in 110 image comparisons covering 160,022,016 pixels.

After packing, the tiler used to append six indices per quad to growing JavaScript arrays and copy those arrays into the final buffers. It now keeps a single link per quad and uses the face counts to size each tile's index buffer. Faces remain in the same order, including on walls that cross a tile boundary.

I replayed the large tiled batches on each Max layout below in Node 24, rotating the order of the implementations and collecting garbage before each pass. Median process CPU time for this step fell in all four cases. The new tiler was faster in 32 of 32 pairs, with matching indices, index widths and bounding spheres. This only measures tile construction during loading. It excludes texture generation, asset transfer and in-race rendering.

| Large tiled batches | Previous | Linked faces |
| --- | ---: | ---: |
| Monaco | 102.9 ms | 43.5 ms |
| Eifelring | 45.7 ms | 27.2 ms |
| Monza | 31.7 ms | 18.9 ms |
| Hikari City | 26.0 ms | 17.9 ms |

### Daylight shadows in Hikari

A nighttime start uses the street lamps. Keeping the 3,277 building footprints in drawing order lets us wait to paint the sun shadows until a daytime drive needs them. Switching back to night releases the daylight texture. This avoids one 3072 × 3072 canvas on both Max presets, or 36 MiB of RGBA pixels. On Performance it avoids a 2048 × 2048 canvas, or 16 MiB. These are backing image sizes. The browser can allocate physical memory differently.

I compared the original and deferred canvases in the same Chrome scene, switching from a dry night to daylight, rain, a wet night and daylight again. The shadow pixels matched at every detail level. I also switched between the original and deferred texture on the same camera, including the rear view. The daylight images matched across all three presets. A fresh night drive allocated no daylight canvas, and changing the rain alone did not allocate one.

### Keeping the Gotham test moving

The longer Gotham route turns onto Seventh Avenue before rejoining the Crosstown Expressway. The [test driver](tests/city-driver.js) moves into the curb lane before its right turn. Without that lane change it cut across through traffic, and the F1 stopped about 7.1 km into a dry run. A stopped car could give an artificially high frame rate.

I repeated the loop with all ten cars using the 120 Hz driving simulation on the road layout from `36af4ce`. Across 9,941 seconds of simulated driving and 175.6 km in normal and rush traffic, no car took damage and the longest continuous stop was 17 seconds. The F1 alone covered 33.25 km in 30 minutes 50 seconds. With the updated fleet from `2b1a5df`, the F1, GT-R and Batmobile covered 84.65 km in 4,860 seconds without damage. The longest stop was 21 seconds. These are route checks, separate from the Chrome frame measurements.

### Traffic simulation cost on Max

I repeated the traffic test in Hikari and the original Gotham districts with a shared set of fields for street and district traffic. Gotham County uses a separate traffic loop. I used the traffic rules from `61475c9` with the same fleet, seeds and 120 Hz steps. For each scenario I rotated the order of three Chrome pages over 28 blocks, discarding the first rotation for timing. Original A and B used the same code. Times are median microseconds for one traffic step.

| City | Traffic | Cars | Original A | Shared layout | Original B | Time saved |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Hikari | Normal | 982 | 448 | 234 | 442 | 47.3% |
| Hikari | Rush hour | 1,682 | 855 | 447 | 863 | 47.8% |
| Gotham | Normal | 403 | 181 | 94 | 181 | 48.4% |
| Gotham | Rush hour | 702 | 342 | 174 | 336 | 48.8% |
| Hikari | Rush hour with three displaced cars | 1,682 | 918 | 489 | 909 | 46.9% |

Time saved is the median reduction relative to each block’s two-control average. The new code used less time in all 125 timed blocks. At two simulation steps per frame the Hikari rush-hour result saves about 0.82 ms of CPU time. The change does not affect the number of cars, their models or drawing distance. A separate Node heap test after garbage collection estimated an extra 0.24 MiB per Hikari rush-hour fleet and 0.02 MiB in Gotham.

The sampled state agreed for 152,628 cars across the Chrome blocks and 167,334 across longer Node runs. I also checked the GT-R at 2880 × 1620 with City Max + in dry daylight and rainy night conditions in Hikari and at night in the rain in the original Gotham districts. All 70 forward and mirror images matched across 166,199,040 pixels.

### Traffic in Hikari City and Gotham

Straight city lanes keep their direction. At 120 Hz the game can reuse the sine and cosine of the lane heading for every car on a straight. Turning, sideways movement during a lane change and travel on the curved expressways still use the car's current heading. [Traffic tests](tests/city-traffic.test.js) check both velocity components against that heading.

I compared this change with two copies of the traffic code from `c29483a` in three isolated Chrome pages. Each page simulated the same fleet and player path for 1,200 warm-up ticks and then 28 blocks of 144 ticks, rotating the execution order. I compared positions, velocities, steering, signals, wheel angles, pitch, roll and traffic links after every block. All 105,000 vehicle snapshots matched.

| Layout | Traffic | Cars | Original copies, µs/tick | Reused heading, µs/tick | Tick time saved |
| --- | --- | ---: | ---: | ---: | ---: |
| Hikari | Normal | 982 | 465 / 462 | 415 | 9.7% |
| Hikari | Rush hour | 1,683 | 804 / 810 | 719 | 10.1% |
| Gotham | Normal | 413 | 198 / 197 | 186 | 6.1% |
| Gotham | Rush hour | 672 | 324 / 323 | 306 | 5.3% |

Times are medians after the first rotation. Percentages are median savings against the mean of the two original timings in each block. The measurement covers the traffic simulation alone. Use the [city drives](README.md) for frame times with rendering and collisions enabled.

### Loading the original garage and multiplayer models

I compared the existing loader at `643e662` with the same files served in sections. Installed Chrome used a fresh cache, a loopback server and simulated 40 Mbit/s downloads with 40 ms latency. Times run from the first model request through assembly, before the first draw. The garage numbers are medians of two runs per version in opposite orders. The opponent rows cover one load per version, with both cars requested together.

| Model and role | Response bytes before → after | Load and assembly before → after | ArrayBuffer slices before → after |
| --- | ---: | ---: | ---: |
| Raptor driver | 35,269,724 → 9,838,268 | 7.25 → 2.21 s | 44.84 → 9.70 MB |
| Two Raptor opponents | 35,269,724 → 9,838,268 | 7.32 → 2.24 s | 89.68 → 19.41 MB |
| F1 driver | 6,883,776 → 5,406,240 | 1.53 → 1.28 s | 12.26 → 5.39 MB |
| Two F1 opponents | 6,883,776 → 5,406,240 | 1.57 → 1.31 s | 24.52 → 10.78 MB |

Both versions shared the transfer between opponents. The new loader reads the header, indices, positions and normals from the two untextured exports. It falls back to the whole GLB on servers without range support. Each driver gets private writable buffer views. Bytes copied count calls to `ArrayBuffer.slice` during loading, in decimal MB. These measurements describe loading work only. They do not measure peak memory or sustained frame rate.

Three 1920 × 1080 views per model and role matched byte for byte. [Loader tests](tests/model-loading.test.js) compare every original buffer view, simulate partial responses and exercise retries. [Rig tests](tests/damage-fleet.mjs) compare the wheel and body transforms, geometry and material names on assembled cars. The [Worker test](tests/online-worker.mjs) checks each partial response and the full Raptor against the source file.

### Silvia cockpit memory

The supplied 180SX groups the body and cabin data in large buffers. On a server with range support, the loader now keeps the eight original sections separately. This needs 6,334,770 bytes of temporary storage for the cabin file instead of 24,279,308. The download itself is unchanged. A server that ignores the first range request can still send the whole file.

I loaded the Silvia five times in Chrome with the original loader, the new loader, a full response, the new loader again and the original loader again. I compared the geometry of all 32 cabin parts and eight views from the driver's seat at 1920 × 1080. All bytes and pixels matched. The backing buffers kept by those parts fell from 14,651,044 to 3,814,480 bytes. The temporary and retained figures measure different stages of loading. The [cabin tests](tests/silvia-loading.test.js) check every selected attribute and index against the credited source.

### Loading opponents' interiors

The GT-R and the four cars using the fleet loader used to decode cockpit meshes that the exterior multiplayer camera always hides. Opponents now skip those meshes while loading. Seats and trim visible through glass, the glass itself, the wheels and the surfaces used by the ghost remain. The player's own car still loads the original cockpit. The GLBs and network transfer sizes are unchanged.

I loaded a rival, a second rival of the same model and then the player's copy in Chrome. These figures count four bytes per decoded image pixel, before GPU storage and mipmaps. Opponents using the same car share their images, so the saving applies once per model in a browser.

| Opponent | Images decoded before → after | Image data before → after | Saving |
| --- | ---: | ---: | ---: |
| Nissan GT-R NISMO | 13 → 10 | 50.75 → 41.75 MiB | 9 MiB |
| Porsche 911 GT3 RS | 32 → 30 | 15.13 → 7.13 MiB | 8 MiB |
| Lamborghini Aventador SVJ | 16 → 13 | 57 → 52 MiB | 5 MiB |

The LaFerrari and Countach saved geometry only. Across the five cars, hidden vertex and index storage fell by 0.10 to 1.14 MiB per opponent. Loading the driver's copy after a rival restored all the cockpit images. After the last car left, the tracked images, vertex buffers and geometries were back to zero.

I compared the five affected vehicles with `58c576b` using 17 views per vehicle. All 85 images at 1920 × 1080 matched across 176,256,000 pixels, including close views through the windows, the ghost, the distant car, the wet-road reflection mesh and departures. The [vehicle tests](tests/damage-fleet.mjs) check the visible parts and the additional image decodes when loading the driver's car. A separate check on all nine vehicles compared the visible meshes and transforms at three steering angles, ghost and reflection geometry and sun-shadow profiles. All matched.

### Sharing vehicle shaders on Max

The earlier renderer put every imported material name into the shader cache key. Two wheel finishes could compile the same code twice. Unmodified materials now use the generated surface finish and the tunnel lighting choice. Three still tracks texture flags, light counts and other program settings. Custom paint and sun glints retain their own hooks.

I checked 167 material names from the supplied assets and the adapters, including a glint key that changes when a shadow atlas is bound. All 2,004 generated shader comparisons matched. The unmodified materials used 11 combinations of surface finish and tunnel lighting. A separate check switched keys in the same frozen scene, then switched back. All 100 images at 2880 × 1620 matched across 466,560,000 pixels, with all nine cars represented.

In 160 paired 12-frame batches on ten three-car grids spanning all seven circuits, the renderer linked 30 to 109 fewer programs per scene. The median paired reductions were 25.0% in linked programs and 11.5% in program switches. The submitted draw and triangle counts matched in every pair. The new build finished drawing faster in 107 pairs, with a median paired reduction of 2.7%. CPU submission increased by a median 0.10 ms. The clearest benefit is the space freed in the shader cache.

### Changing spectator detail on Max

Each seating tile now keeps one geometry and selects the required range of indices for the original close, middle and standard models. The distance thresholds, animation, distant figures and shadows remain the same. The [crowd test](tests/monaco-detail.test.js) checks the indices, positions, normals and colours as a camera moves past two tiles.

I compared the change with `332a5d9` in the same frozen scenes, switching back to the original geometry as a control. All 144 images matched across 671,846,400 pixels at 2880 × 1620. The nine three-car grids covered all seven circuits. At wet Monaco the renderer used 2,204 WebGL vertex arrays, down from 2,483. It created 2,470 fewer geometry objects and used 1.57 MiB less JavaScript heap. At wet Monza the savings were 116 vertex arrays, 1,692 geometry objects and 0.98 MiB of heap.

I used separate animated scenes for timing. Draw and triangle counts matched in all 288 paired 12-frame batches. The median paired change was a 0.04 ms reduction in total drawing time and a 0.08 ms reduction in CPU submission. The main benefit is capacity. A separate test with 8,944 people in 1,755 tiles created 1,828 geometries instead of 5,338. The median heap cost in Node fell from 9.25 to 5.87 MiB. Updating that crowd took about 52 µs per frame, up from 50 µs.

### Circuit sampling

I compared the cached start of each straight and bend with integrating the course from the timing line for every query. All eight centreline meshes, 192,224 samples and 96,112 road lookups matched exactly, including samples on either side of section boundaries. The [route tests](tests/layouts.test.js) repeat the integration at tangents and around the start of a lap.

Across seven timed batches of 40,000 samples in Node, the median time per query fell from 2.28 to 0.30 µs at Monaco, 2.26 to 0.32 µs at Eifelring and 0.58 to 0.12 µs at Tsukuba. This saves CPU time when building the circuit and querying positions along a route. It does not change the physics tick rate or the cost of shading a frame.

### WRX STI on Performance maps

The original combined lens bounds enclose the driver. In a forward cockpit or hood view the physical transmission pass could redraw the opaque scene for lamps hidden by the intact body. The [lens check](tests/sti-lamps.mjs) covers a head turn, a rearward look, exterior views, damage and repair. A separate sweep matched all 540 poses across Tsukuba, Monaco and Kelo Forest. Max maps already use their own vehicle reflection shader.

At 1920 × 1080 with two nearby opponents, the median batch time per frame went from 6.81 to 2.27 ms at wet Tsukuba, 7.22 to 3.24 ms at dry Monaco and 7.08 to 2.33 ms at wet Kelo Forest. These timed draws included GPU completion at the end of each batch and excluded browser presentation, the HUD and networking.

When the STI belongs to a rival, its lamps can be visible for most of the lap. Three resolves the refraction target twice. The second resolve now copies only the area enclosing all back faces of the lenses. It keeps the full first resolve, both mip chains and the original sample count. Damage, a near-plane intersection or another transmissive object keeps the full copy. All 544 paired frames across five courses matched (1,029,265,920 pixels), including 34 damage cases. Of the 416 poses with a lens pass, 371 used the smaller copy.

In 24 pairs of timed batches per scene at 1920 × 1080 with two rivals, median frame time went from 6.43 to 5.50 ms at dry Tsukuba, 5.84 to 4.97 ms at wet Kelo, 7.80 to 6.86 ms at wet Monaco and 5.89 to 5.02 ms with three STIs at dry Monza. The median paired reductions ranged from 12.5% to 14.9%. These measurements apply to Performance scenery.

### Separating car count from map detail

I measured draw time with the same 2880 × 1620 output for both maps, including on Performance, which normally uses 1920 × 1080 at this viewport. At 5%, 43% and 71% of each course I varied the number of rivals in the same browser scene. The cars used the imported rigs at Quality, about 14 and 28 metres ahead. The columns show median milliseconds per frame across 12 batches of 18 frames. Each batch waited for GPU completion. The test omits presentation, the HUD, networking and the physics loop. These numbers cannot predict live FPS.

| Track and camera | Performance solo | One rival | Two rivals | Max solo | One rival | Two rivals |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Tsukuba, dry chase | 4.18 | 12.19 | 12.64 | 10.16 | 10.36 | 11.15 |
| Monza, wet cockpit | 4.46 | 4.74 | 4.81 | 13.79 | 14.49 | 14.47 |
| Bahrain, dry chase | 3.85 | 4.16 | 4.51 | 7.93 | 8.68 | 9.24 |
| Eifelring, dry chase | 4.73 | 5.16 | 5.34 | 12.17 | 12.49 | 12.96 |
| Monaco, wet cockpit | 6.83 | 7.35 | 7.01 | 28.84 | 29.47 | 28.79 |
| Red Mesa, wet chase | 4.11 | 4.54 | 12.58 | 11.91 | 12.67 | 13.11 |
| Kelo Forest, wet chase | 11.45 | 12.44 | 12.85 | 10.91 | 11.36 | 11.68 |

On Performance the WRX STI was the first rival at Tsukuba, the second at Red Mesa and the driver's car at Kelo. A visible STI lens can trigger a second opaque pass and two full-size multisample resolves. On Max the existing vehicle shader uses the street environment probe. At wet Monaco the Max scene alone was already above the 16.67 ms budget for 60 FPS. The small differences between its one-, two- and three-car timings were within run-to-run variation.

I repeated dry Tsukuba at Performance's usual 1920 × 1080. The GT-R alone took 2.20 ms and adding the Countach brought it to 2.46 ms. With the GT3 RS in the second slot the median was 2.67 ms. With the STI in that slot it was 6.53 ms. These measurements use the original full-size lamp pass.

### Two nearby opponents on all seven circuits

I compared `7ecb211` with `5dccd22` at six locations on each race circuit, using the weather and cameras from the table above. The two opponents followed the road 14 and 28 metres ahead of the camera car. I ran four pairs of 12-frame batches per location, alternating which build ran first and waiting for GPU completion after each batch. This measures drawing the same workload without networking, game physics, HUD updates or presentation. Two independently loaded copies of the same build sometimes produced different animated frames. The pixel checks above use a single frozen scene.

| Circuit | Max, 2880 × 1620 | Performance, 1920 × 1080 |
| --- | ---: | ---: |
| Tsukuba | 12.64 → 12.08 ms | 6.74 → 5.78 ms |
| Monza | 14.88 → 14.61 ms | 2.90 → 2.88 ms |
| Bahrain | 9.78 → 9.55 ms | 2.75 → 2.75 ms |
| Eifelring | 13.11 → 12.40 ms | 3.18 → 3.11 ms |
| Monaco | 17.43 → 17.17 ms | 3.20 → 3.10 ms |
| Red Mesa | 9.73 → 9.16 ms | 6.37 → 5.40 ms |
| Kelo Forest | 9.85 → 9.39 ms | 6.02 → 5.09 ms |

The table gives median milliseconds per frame for each build. Of the 168 Max pairs, 147 were faster in the new build. The median of the individual time reductions was 3.4%. The median CPU submission time rose from 2.55 to 2.70 ms, including the extra visibility checks. Devices limited by CPU time may see less benefit.

Of the 168 Performance pairs, 132 were faster. The median reduction was 4.6% overall and 14.6% across the 72 pairs with an STI, all of which improved. The other 96 pairs had a median reduction of 0.7%, small enough to warrant a repeat before drawing conclusions.

### Race starts

I traced two different stalls during multiplayer starts. With the Countach, STI and GT-R together at Tsukuba on Performance, the STI's lens first drew the GT-R into its refraction buffer about one second after launch. Seven new shaders were linked then, whichever opponent had arrived first. The worst frame was 54.1 or 56.8 ms depending on that order. Preparing both opponents together in the lobby linked all seven before the countdown. The worst frame in the repeat was 17.8 ms.

On Max the number of linked programs stayed level. I timed the individual WebGL calls. The first use of a linked program in a puddle at Monaco and in the mirror at Monza still made synchronous driver queries. The lobby now finishes those lookups too.

| Wet Max cockpit, GT-R | Games on one GPU | Buffer per driver | Worst interval in first 8 seconds | Work in that frame |
| --- | ---: | ---: | ---: | ---: |
| Monaco, local relay | 2 | 2880 × 1620 | 164.6 → 72.6 ms | 161.3 → 11.3 ms |
| Monza, LAN | 3 | 1920 × 1080 | 234.9 → 67.4 ms | 233.5 → 11.0 ms |

Both repeats had zero program log queries during the timed 16 seconds. The preparation costs time before the race. Warming the F1 rival on the GT-R page at Monaco took 586 ms before and 732 ms after. GPU load and frame rate varied between runs. The GT-R averaged only 18.1 FPS at Monaco and 17.1 at Monza in those first eight seconds of the repeats, so removing this hitch did not resolve sustained GPU saturation.

The [launch regressions](tests/webgl.mjs) run one game with two scripted LAN opponents. In eight seconds after the lights, Tsukuba on Performance averaged 60.0 FPS and wet Max Monza averaged 49.3 FPS. Their longest intervals were 17.6 and 26.0 ms respectively. Neither race had any in-race program log queries.

### Delivery during multiplayer

I alternated the LAN host's old and new send paths in eight 12-second windows per drive, four per mode. The host rendered Max with two scripted guests on the same machine. I measured the rate at which each guest accepted the host's state and counted gaps over 100 ms across both guests. The updated host sends the next two or three positions together only when they're already waiting behind an outstanding request.

| Scene | Host motion requests/s | Positions received/s per guest | Gaps over 100 ms | Mean window FPS |
| --- | ---: | ---: | ---: | ---: |
| Tsukuba, dry chase | 59.9 → 45.7 | 20.0 → 20.0 | 2 → 0 | 59.6 → 60.0 |
| Monaco, wet cockpit | 60.1 → 58.8 | 20.0 → 19.9 | 2 → 2 | 32.2 → 31.9 |
| Tsukuba, 20 ms extra wait | 41.1 → 41.3 | 13.6 → 20.0 | 53 → 0 | 50.3 → 51.5 |

The extra wait delayed the host's next send by 20 ms after each HTTP response. It models a busy LAN connection. In that run the first four windows averaged 60 FPS and the last window dropped to 24.6 FPS. Delivery improved under load, but batching did not fix the rendering slowdown. The public game's direct WebRTC and encrypted relay connections do not use this LAN path.

### Local and delayed links

I repeated four three-player races for 90 seconds each with one full Max renderer and two scripted peers. Each used local signaling. I added delay to motion after transport and before lobby processing on each hop. A direct hop took an extra 39–71 ms, dropped every thirteenth update and had a 140 ms outage every seven seconds. A relay hop took an extra 61–93 ms and queued updates in order through the outage. A guest sees the other guest via the host, so that path includes two hops.

| Driver and link to host | Local FPS | Delayed FPS | Received gaps over 100 ms with delays | Views predicting any car over 100 ms ahead of its last update |
| --- | ---: | ---: | ---: | ---: |
| Tsukuba guest, direct | 32.70 | 30.45 | 300 | 25.4% |
| Tsukuba guest, mixed room | 29.11 | 46.72 | 213 | 50.1% |
| Wet Monaco host, mixed room | 37.43 | 31.13 | 104 | 3.6% |
| Wet Monza guest, relay | 59.05 | 59.23 | 76 | 78.7% |

The four local runs had zero incoming gaps over 100 ms and no predictions that long. Monza had just two frame intervals over 30 ms in each run. Tsukuba and Monaco triggered the late slowdown check with both link conditions. Rendering throughput varied between runs, so these FPS differences do not measure the cost of adding latency. These were controlled conditions on one Mac, with no public room or external relay.

The [opponent motion test](tests/rival-motion.test.js) isolates playback jitter. At 38 m/s, 20 position updates per second and a varying 48–80 ms transit time, the 95th percentile change in apparent speed between frames at 60 FPS fell from 1.09 to 0.09 m/s. Small timing errors now settle gradually. With another 88 ms of sustained delay, the buffer still grew from about 52 to 71 ms and returned to 52 ms. The test spans 20, 24, 30, 60, 120 and 144 FPS. The 1.5% playback speed limit, physics and contact rules are unchanged.

I also replayed the actual position updates from two 65-second three-driver races. I compared the speed of each displayed car with the speed along its driver's recorded path at the same playback time. Across the 12 sender and receiver pairs, the mean of the 95th percentile speed errors fell from 0.238 to 0.133 m/s. The mean of the median playback delays stayed at about 38.2 ms. This comparison used 17,994 samples after the first three seconds and excluded intervals longer than 200 ms.

One guest averaged 30.2 FPS after the first eight seconds but alternated longer and shorter frames. Replaying those frame times with the previous 25 ms minimum send gap gave 15.2 updates/s. With a 12.5 ms minimum and the clock correction below, the same 20 Hz clock gave 20.0 updates/s and the 95th percentile send interval fell from 78.9 to 72.0 ms.

An uneven 25 FPS drive exposed a second source of missed updates. A frame coming more than a tick late could restart the clock even if the last packet had gone out less than 100 ms earlier. The next short frame then missed its turn. The clock can now keep a deadline as early as the current frame. After 250 ms of silence it restarts with a full interval, matching the game's simulation catch-up limit. Only the newest position goes out, once per frame, and finishes still go straight through.

I replayed a second three-player recording with all three games averaging 22–23 FPS after the first eight seconds. Send rates rose from 11.8–12.0 to 18.1–18.3 updates/s. Gaps of at least 100 ms across all three drivers fell from 139 to 45. In a third race with more even frames at 18.7 FPS, rates stayed near 18.5–18.6 updates/s.

I also replayed the frames from a wet Max Monza race with all three games sharing the GPU. At 16.3–16.4 FPS, send rates improved from 8.2–8.3 to 16.3 updates/s. The number of gaps of at least 100 ms fell from 984 to 264 across all drivers. In these replays, no pair of ordinary updates was closer than 12.5 ms and no three spanned less than 49 ms. A driver still has to complete a frame to send a fresh position.

### Maximum race distance in simulation

I exercised the send, forward, receive and playback code for three drivers over 99 simulated laps per circuit. I replayed three recorded frame schedules, switching schedules each minute. Positions followed the centreline at a constant 44 m/s. I added 11–27 ms on one link and 55–71 ms on the other. Each hop independently dropped about 3% of ordinary updates and held deliveries for 170 ms every 9.7 seconds. Finishes stayed reliable. This used the game's lobby and playback code in memory, without sockets, physics or WebGL.

Across all seven races the two builds each processed 5,829,390 driver frames. Sending averaged 15.45 Hz on `7ecb211` and 18.77 Hz on `5dccd22`. The updated build delivered 8,300,224 position messages, including forwarded messages, and all 42 expected finish notifications arrived. Histories never exceeded 12 samples. Comparing the first and last thirds of each race, the largest change in mean send rate was 0.08 Hz and the largest change in mean playback delay was 0.03 ms. The different send rates change which packets encounter a simulated loss, so individual drops do not match across builds.

### Two browsers racing on one GPU

I also ran two separate Chrome instances, each playing the game and rendering a 1920 × 1080 viewport. They joined the same dry Tsukuba race over direct WebRTC with local signaling. The host drove the GT-R and the guest drove the STI. Both ran maximum graphics and Quality rivals. They started together with contact off, so the overlap silhouette was visible for much of the start. This stresses one Mac with two complete games. On separate machines each GPU would only have to render its own driver's view.

| Host and guest maps | Seconds | Host FPS | Guest FPS | Host received per second | Guest received per second |
| --- | ---: | ---: | ---: | ---: | ---: |
| Max and Performance | 70 | 42.99 | 48.62 | 20.01 | 20.00 |
| Max and Max | 70 | 33.37 | 33.59 | 19.85 | 19.87 |
| Performance and Performance | 80 | 57.48 | 51.52 | 19.90 | 19.97 |

With both on Max, the first 14 seconds averaged 35.88 and 36.18 FPS and the last 14 seconds averaged 23.02 and 22.80 FPS. Samples of total GPU use taken about every five seconds ranged from 97% to 100%. Each driver had two gaps between updates over 100 ms. Neither needed to project an opponent more than 100 ms beyond the latest position. During the Performance run the Node test runner also recorded timer delays of up to two seconds, so the three rows are observations under different loads. Both Performance clients reached 60 FPS in their last window.

In a separate test three Chrome contexts played Tsukuba for 65 seconds each, using one direct and one locally relayed connection to the host. The GT-R host ran Max. The STI and Countach guests first used Performance, then Max. The three drivers averaged 31.41, 31.41 and 30.67 FPS in the first race and 18.03 FPS each in the second. With all three on Max, the last 13 seconds averaged 15.1 FPS per driver and position updates averaged 17.8 Hz over the race. These tests multiply both rendering work and browser scheduling on one computer.

### Six and eight minutes sharing the GPU

I ran three independent games in Chrome contexts at dry Tsukuba for six minutes, with one direct and one locally relayed connection. The GT-R, STI and Countach each drew a 2880 × 1620 Max view with Quality opponents. The host completed four full laps at 20.10, 19.04, 12.27 and 12.25 FPS. All three games slowed in all 11 matched track sections. The median host frame rate fell from 20.32 FPS in the first two minutes to 12.67 in the last two. All three failed the late-frame check.

The program, texture and geometry allocation counts stayed flat after the first window. The number of geometries uploaded rose as each car rounded the track. The host's backing storage was 61.8 MiB at 30 seconds and 61.3 MiB at six minutes. A timer outside the browser also began running late. In 26 five-second samples during the latter part of the race, the Mac compressed a median 308 MiB of memory per second across all apps. This dropped to zero with the test windows closed. The samples indicate pressure on the shared computer. They cannot identify which process caused it.

The host sent 15.26 updates per second overall. Of 5,616 views, the host had to project an opponent more than 100 ms ahead in 37 views and more than 300 ms ahead in one. The longest frame across the three games took 633 ms.

On wet Monza, a LaFerrari and GT-R raced each other over local direct WebRTC for eight minutes. Each game averaged 19.37 FPS. Both dropped to about 12.2 FPS and later recovered to 28.5 FPS in the same race. Each driver needed three predictions beyond 100 ms and none beyond 300 ms. The check passed because the slowdown was temporary. Neither race changed resolution or map detail.

### Returning to the lobby

I joined, started and left 24 wet Max Monaco races on the same page, rotating through three different pairs of opponents. The host rendered both rivals and their wet-road reflections in each race. Both rivals and both reflection objects were gone after every departure.

After the first two visits, the garage held steady at 52 textures, 146 programs, 600 uploaded geometries and 247 event listeners. Chromium reported 102.16 MiB of backing storage after garbage collection. The first three extra geometries belonged to sections of the trackside crowd. The page kept 2,932 connected descendants. Chromium's broader node count grew by one per visit, so this check does not rule out smaller retained allocations.

## WebGL frame pacing and scenery

I used headless Chrome 159 on an Apple M3 through ANGLE Metal. The 1920 × 1080 viewport used four-sample MSAA. Monaco with both settings on Max rendered at 2880 × 1620. All timed drives ran from local files with no network requests during driving. For comparisons, I held the starting resolution fixed on both builds.

### Image and geometry checks

[The WebGL check](tests/webgl.mjs) renders each frozen pose twice. The reference uses the original four vertices per quad and submits whole scenery tiles. The second draw uses packed vertices and skips hidden blocks. All 258 main, rear and wet-road images (275,844,096 pixels) matched byte for byte. Each layout and Monaco variant had 12 poses spanning all four driving cameras and both weather conditions. The test forces reflections to refresh, so the totals apply to this specific camera sweep.

| Layout | Scenery buffers before | After | Fewer submitted triangles |
| --- | ---: | ---: | ---: |
| Tsukuba | 4.77 MiB | 3.43 MiB | 16.6% |
| Monza | 9.67 MiB | 6.52 MiB | 27.1% |
| Bahrain | 8.82 MiB | 5.69 MiB | 27.2% |
| Eifelring | 23.45 MiB | 14.05 MiB | 7.9% |
| Monaco Performance | 18.71 MiB | 11.11 MiB | 17.1% |
| Monaco Max Max Max | 117.43 MiB | 73.86 MiB | 8.1% |
| Red Mesa | 11.02 MiB | 7.30 MiB | 8.4% |
| Kelo Forest | 11.68 MiB | 7.53 MiB | 9.1% |
| Kirisame Hills | 10.47 MiB | 7.14 MiB | 38.5% |

I counted each scenery vertex and index array once per course, including arrays shared across tiles. The totals include the exact floating-point colour tables used by large meshes. Combined storage fell 36.8%, from 216.04 to 136.64 MiB. Only one layout is active at a time. The figures exclude other textures, car models and graphics driver overhead. Each source triangle remains in the model. Opaque surfaces share identical vertices. Transparent surfaces keep their vertex order to preserve blend rounding. The rendered views submitted 61,411,261 triangles, down 15.5% from 72,692,659. Skipping hidden sections raised draw calls from 19,384 to 20,346.

I also placed 240 additional copies of Monza's existing trackside lamp in a local test scene. They added 29,760 triangles to the model. That larger scene used 7.62 MiB of packed scenery buffers and submitted 4,866,620 triangles across the camera sweep, below the original track's 9.67 MiB and 6,189,276 triangles. All 30 images matched the same extra lamps rendered with the old buffers. This measures room for geometry. Each new material, texture and light still has its own rendering cost. The extra lamps only appeared in the test.

Another 46 images (62,815,920 pixels) matched across three drawing sizes. Monaco rendered at 3840 × 2160. Tsukuba and Red Mesa rendered at 1863 × 1165 on a high-density display and 1365 × 719 at native scale.

I compared the smaller [sun reflection scan](sun-glints.js) to the full scan with 10 poses and 10 viewing directions each at Tsukuba, Monza and Monaco. All 600 front and rear images matched. From the GT-R chase camera at the start of Tsukuba, the scan covered 7,110 of 57,600 blocks. The copy used 640 × 360 pixels of a 1280 × 720 canvas at 1:1 scale. The hood and cockpit views retained the full scan when the camera intersected the car's bounds. The full city already has a texture of the frame and needs no copy.

The vehicle checks used the nine supplied models. Across 270 impacts and 45 repairs, position, normal, wear and exhaust buffers matched the original byte for byte. Projected shadow vertices and colors matched across 2,880 poses and 1,465,037 triangles.

I cycled through all eight layouts four times in the same browser, with a wet cockpit and driving line. Measuring after 1.1 seconds of wall time produced 812, 807, 806 and 804 uploaded geometries in Monaco. That exceeded the test tolerance of two. Repeating with exactly 66 steps at 1/60 s and matching vehicle positions gave 794 geometries, 63 textures and 246 programs on every visit to Monaco. After the first cycle, each layout returned to its own geometry, texture and program counts. Backing storage measured after returning to the garage and collecting garbage also held steady to 0.01 MiB.

### Work per frame

I compared the performance branch against `087b69d` with automatic scaling disabled on both. The 14 short runs covered every layout, with additional cases for wet cockpits, the driving line, AI rivals and both Monaco detail levels. Each case advanced the simulation by 1/60 s per frame for 75 warmup frames and 480 measured frames. Both builds ended at the same lap, distance and damage in each case. These runs measure rendering costs on matching paths. The longer drives below use elapsed time.

| Mean per frame across 6,720 frames per build | Before | After |
| --- | ---: | ---: |
| Dynamic buffer writes (`bufferSubData`) | 46,592 bytes | 21,533 bytes |
| Framebuffer pixels copied (`copyTexSubImage2D`) | 1,481,143 | 514,311 |
| Triangles submitted across all passes | 625,988 | 552,285 |
| Draw calls | 150.3 | 156.2 |
| Simulation and draw submission, with instrumentation | 1.80 ms | 2.25 ms |

The biggest upload savings came from Red Mesa. The GT-R with the driving line active went from 189,620 to 45,671 bytes per frame. With the same car and line at Tsukuba, writes fell from 23,948 to 11,781 bytes. The byte counts exclude initial allocations and texture uploads. Copy counts exclude framebuffer resolves.

At 1920 × 1080 both versions delivered 59.9–60.0 FPS across 12 cases. The highest p95 interval was 17.6 ms on each version. Mean time inside the update and render calls went from 1.57 to 1.66 ms in those cases. Mean GPU query time went from 6.32 to 6.06 ms.

The two full-city cases ran slower on the updated build. Dry chase went from 54.8 to 48.5 FPS and wet cockpit from 51.6 to 38.9 FPS. The wet cockpit accounted for most of the change in mean CPU time, rising from 3.61 to 8.35 ms. The updated runs went first. The external timer ran up to 156 ms late during those two cases and less than 10 ms late in the corresponding baseline runs. An empty page and empty WebGL canvas both ran at 60 Hz before and after the whole comparison. Separate runs under different loads cannot isolate a rendering change.

### Matched rendering times

To test rendering cost independently of the display refresh rate, I ran consecutive frames without waiting for browser animation callbacks. I read one pixel at the end of each batch so the timer included GPU completion. This omits browser presentation and the HUD. Negative values mean the updated batch took less time. The figures are medians of percentage changes between matching views or moving batches.

| Scene | Fixed views | Moving car | Moving batches faster |
| --- | ---: | ---: | ---: |
| Tsukuba | -10.0% | -9.3% | 44 / 48 |
| Red Mesa | -10.4% | -8.7% | 38 / 48 |
| Monaco Performance | -11.1% | -7.0% | 42 / 48 |
| Monaco full city, dry chase | -0.9% | -0.9% | 54 / 96 |
| Monaco full city, wet cockpit | -3.8% | -1.5% | 65 / 96 |

For each fixed view, I compared the median of four 36-frame batches per build. I used eight positions and reversed the order for the second run. For the moving tests, I alternated builds in the same Chrome process, reversing which ran first in successive pairs of 24-frame batches. The cars advanced at 1/60 s per frame and reached identical coordinates, laps and damage after each pair. I repeated both full-city tests with the pages loaded in reverse order. The small difference on full Monaco, especially in dry chase, is close to run-to-run variation.

### Shadows and collisions

I compared the shadow buffers before and after reusing the clipping and road-surface calculations. The projected vertices and colours matched byte for byte across 2,880 poses and 1,465,037 triangles. In two 540-frame runs at Bahrain with six AI rivals on Quality, Chrome's allocation sampler estimated 359–360 kB of JavaScript allocations per frame before the shadow changes and 239–246 kB afterward. These are estimates of temporary allocation activity. Retained memory is measured separately below.

I also tested 24 alternating impacts and repairs per car at Bahrain, twice each way with the GT-R, Raptor, Countach and F1 car. Median first impact time fell from 11.6 to 6.8 ms. Preparing the deformation code during loading took a median of 10.9 ms. Subsequent impacts had medians of 2.2 and 2.3 ms. On frames with an impact the mean upload fell from 2.11 MB to 0.47 MB in smaller writes, averaging 27 calls instead of 13.

### Sustained driving with the updated stages and city

These drives use maximum graphics with Dynamic resolution off. Early and late FPS are the medians of the 30-second windows in the first and last thirds. Overall FPS includes every interval, including any browser or system stalls.

| Drive | Elapsed | Frames | Early FPS | Late FPS | Overall FPS | Over 30 ms | Worst interval |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Red Mesa, GT-R with driving line | 15m 00s | 53,825 | 60.00 | 60.00 | 59.78 | 0.123% | 158.5 ms |
| Monaco, full city, dry F1 chase | 15m 01s | 28,958 | 30.00 | 29.75 | 32.16 | 80.955% | 209.7 ms |

The Red Mesa run completed six laps without damage at 1920 × 1080. The first sample had 159 geometries including nine tire-print buffers. At 4m 30s, the print pool reached its limit of 64. From then on the renderer held 214 geometries and Chrome reported 63.0 MiB of backing storage. The 35 textures and 105 shader programs stayed constant throughout. Median p95 went from 17.45 ms to 17.50 ms. The slowest window averaged 56.54 FPS. Its longest interval included 1.6 ms in the preceding game update and draw submission. The external timer also ran 85.8 ms late in that window.

Two other windows had their longest interval just after the 1,940 m crest. I drove the 1,700–2,250 m section four more times with GPU timers, advancing faster between passes and using 1/60 s simulation steps in the measured stretch. Each pass averaged 60 FPS. None of the 7,022 intervals exceeded 30 ms. At 1,950–2,000 m the median GPU time was 6.03 ms and p95 was 12.23 ms. The earlier slowdown did not repeat reliably at this corner.

The full city run on the performance branch based on `182876e` flagged a slowdown. Monaco's opening two minutes had a median of 46.34 FPS. The next 13 minutes held close to 30 FPS, so even the first third's median was already down to 30. The six completed laps averaged 44.22, 29.96, 29.91, 30.00, 29.97 and 29.56 FPS. All samples used 2880 × 1620, with 57 textures and 108 programs. Backing storage fell from 206.6 to 124.7 MiB during lap one and ended at 124.8 MiB.

The original geometry check also failed here. The first window after lap one reported 3,593 geometries and the last had 3,628. That prompted a second measurement of geometry construction independent of first GPU uploads.

I checked the browser separately after this run. A fresh full-city session with the render loop stopped reported 30 callbacks per second before and after both a dry and a wet test. A blank foreground page in a fresh Chrome process also ran at 30 Hz, with a median of 33.3 ms between callbacks. Clearing an otherwise empty 1920 × 1080 WebGL canvas gave the same result. The control later returned to 60 Hz. A page using `requestAnimationFrame` cannot present 60 frames a second while the browser offers 30 callbacks. These follow-up checks cannot establish exactly when the browser rate changed during the earlier drive.

An eight-minute full-city repeat with GPU timing averaged 26.74 FPS during heavy system load. This time, the paused browser reached 60 Hz. The renderer reported 3,551 geometries in the first sample of lap two and 3,597 at the end. Only one geometry was constructed during the drive, already present in the first sample. The later increases came from first uploads of existing scenery. Backing storage held at 124.8–124.9 MiB after the first two minutes.

The repeat failed the pacing check. Intervals over 30 ms rose from 37.6% of frames in the first third to 89.3% in the last third. The worst window averaged 13.99 FPS with median GPU time of 44.9 ms. A timer outside Chrome ran up to 1,085 ms late during the drive. Even in the final window, the median GPU sample took 26.5 ms, longer than the 16.7 ms budget for 60 FPS.

### Sustained driving on the initial seven layouts

These tests target 60 FPS. I ran these three checks on the performance branch based on `5f3d24e`, before the Monaco, sunlight and Red Mesa updates arrived. Each drive used maximum graphics and the same 1920 × 1080 drawing buffer throughout. Durations include delayed samples. The middle columns compare the median of the 30-second windows in the first and last thirds. The last columns include every frame, including stalls.

| Drive | Elapsed | Frames | Early FPS | Late FPS | Overall FPS | Over 30 ms | Worst interval |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Kirisame Hills, GT-R donuts | 35m 58s | 123,837 | 59.67 | 60.00 | 57.38 | 1.83% | 915.1 ms |
| Bahrain, GT-R and six Quality rivals | 16m 16s | 54,358 | 59.99 | 60.00 | 55.68 | 1.88% | 1,690.1 ms |
| Monza, wet Countach cockpit | 15m 01s | 53,983 | 59.98 | 60.00 | 59.95 | 0.052% | 101.2 ms |

The drift run completed 202 donuts. Both 15-minute replay rollovers landed in 60 FPS windows with no intervals above 30 ms. The longest intervals in those two windows were 17.8 and 20.5 ms. All 66 samples reported 80 geometries, 96 shader programs and 36 textures. Chrome's backing storage stayed between 49.0 and 49.1 MiB. The slowest window was 34.99 FPS. The preceding game update and draw submission took 3.6 ms of the worst 915 ms interval. A separate timer in the Playwright process also ran more than 13 seconds late during this period.

The GT-R completed five Bahrain laps without damage in the repeat drive. During lap three a sample stretched to 95 seconds and averaged 21.84 FPS. A 250 ms timer outside Chrome ran 38.6 seconds late. The worst interval occurred 828 m into the lap, with 10.1 ms in the preceding update and draw submission. Later laps passed the same section in 60 FPS windows. Only four of 18,001 intervals in the final third exceeded 30 ms. The renderer tracked 101 geometries throughout and backing storage stayed at 50.7–51.0 MiB.

On the Monza repeat, even the slowest window averaged 59.33 FPS. Of the 28 frames over 30 ms, only one fell in the last third. The car completed five laps as the ghost and cockpit instruments ran. The renderer kept the same 93 geometries, 40 textures and 74 programs.

### Frame delays under load

Two early drives flagged worse pacing late in the session. Bahrain ran for 12 minutes 31 seconds with six Quality AI rivals. Overall it averaged 58.27 FPS, with a low window of 37.86 FPS and a 367 ms worst interval. The fraction of intervals over 30 ms went from 0.61% in the first third to 3.08% in the last. This run included a crash and tracks in the sand. The first impact coincided with 29 ms of game update work.

In the wet Countach cockpit on Monza, 53,164 frames averaged 55.82 FPS over 15 minutes 52 seconds. The median window fell from 60 to 55.17 FPS. All samples had 93 geometries, 40 textures and 74 programs. Of the worst 506 ms interval, 5.8 ms ran inside the preceding game callback and 500 ms elapsed before the next. Both drives returned to 60 FPS by the last window at the same quality.

These traces came from a shared Mac during heavy system load. Time between callbacks can include GPU work, browser scheduling and contention from other processes. The traces do not isolate those causes. They show why one average FPS value or stable resource counts alone can miss a problem.

### Repeatable checks

The [endurance test](tests/endurance.mjs) logs each window's FPS, 95th and 99th percentile intervals, worst frame and location, frames over 30 ms, renderer resources and browser memory. `workP95` measures wall time from simulation entry through draw submission. GPU completion, the HUD and waits between callbacks can take additional time. The driver supplies steering, throttle and braking on the simulation clock, so a slow draw cannot delay a steering correction. The report uses actual elapsed time even if Chrome delays a sample. Screenshots and pixel readbacks stay out of timed runs.

The test records `timerLagMs`, the largest delay beyond a 250 ms timer interval in the Node test process. A large value means even the test harness outside Chrome was delayed. It gives context for the result and never removes any slow frames. After the last sample, `pausedFps` measures browser animation callbacks for two seconds with the pause menu open. This indicates how frequently the browser can call the game while rendering has stopped.

For a separate diagnostic pass, add `--gpu`. It uses `EXT_disjoint_timer_query_webgl2` to sample the elapsed GPU time from the simulation step through the end of rendering. The original tests sampled every 30 frames. The current interval of 31 frames samples both sides of an alternating mirror refresh. The test reads completed queries later, discards pending queries when the GPU clock is interrupted and skips new measurements if four queries are outstanding. GPU and CPU work overlap, so their durations cannot be added to estimate the frame interval.

The lap report groups intervals by 200-metre sections, excluding the starting approach and the unfinished lap. It lists the three slowest sections below 59 FPS on at least two laps and at least half the laps measured there. `start` is the distance from the start line in metres. `medianWorkMs` is the median of each lap's mean update and draw submission time for that section. It helps distinguish a recurring problem at one corner from a slowdown that affects the whole lap.

The test compares the first and last thirds of each drive. It flags a drop above 5% in median window FPS, a rise above 20% in median p95, a rise above 30% in median p99 or an increase above one percentage point in the fraction of frames over 30 ms. It also reports four or more consecutive windows running over 10% slower than the opening two minutes. A drop like that fails the test if it continues to the end.

The renderer reports geometry when it first reaches the GPU. The separate `created` count tracks new geometry objects during the drive, using the consecutive IDs in the bundled Three.js version. This distinguishes a late allocation from a first view of a previously built object. The test checks tire-print buffers separately because a trip into Bahrain's sand can add prints several laps into a race. See the [commands and options](README.md#webgl-performance).

On that seven-layout build, four cycles through every layout, driving in a wet cockpit with maximum graphics, returned to the same geometry, texture, shader program and browser backing storage counts for each layout. A simulated 20 FPS on desktop and landscape touch kept the starting resolution and detail by default. Enabling Dynamic resolution reduced them, and switching it off restored both.

## Phone steering wheel

### Protocol v3

[Reproduction steps](WHEEL.md#verification) use two Chrome contexts and synthetic motion. On one Mac, median arrival-to-game-read times were 9.9 ms direct and 17.4 ms with an isolated local relay. The 95th percentiles were 16.1 and 32.4 ms respectively. These figures exclude time before receipt and display scanout. Both routes passed calibration, orbit, pinch, reset, car selection, simultaneous pedals, the original hold protection and desktop handover. The current wheel uses single taps and tests cancellation on slide-off. The direct test also covered blur and reconnection.

At 1 Hz with 40 ms transit time and one in three updates lost, the 5° prediction cap and neutral guard gave 4.33° RMS error against 7.64° uncorrected. The revised test allows up to 58% of uncorrected error. The previous 50% limit required leading farther or guessing across neutral.

The first endurance attempt lost its browser after 13½ minutes. On the completed 30-minute run, a paired phone sent continuous steering during scripted wet Monaco laps in cockpit view at 1920 × 1080, automatic Max, with two LAN rivals. The wheel registered direction changes in all 60 windows. The game averaged 59.57 FPS across 107,287 frames, with frame times of 18.3 ms at p95 and 21.3 ms at p99. Seventeen frames exceeded 50 ms. The worst frame took 1,584 ms on lap one, and the slowest window averaged 54.12 FPS. The late windows showed no sustained degradation. The cause of the isolated freezes remains open.

The iOS bundle exported offline. These checks do not measure physical phone sensors or haptic strength.

### Earlier wheel results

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

Across 360 moving frames per scenario after warm-up, dry player shadow updates took 0.05–0.21 ms at p95, up from 0.002–0.018 ms on the baseline. A second run on the integrated build under warning-level memory pressure measured 0.04–0.94 ms at p95, with the highest times on Eifel and Drift. Both runs measured CPU time on the shared Mac and excluded texture decoding, GPU draws and frame pacing. Nearby rivals use one additional directional draw in clear weather, fading to contact-only at 40 m or 22 m in economy mode. Eifel's receiver index took about 35 ms to build and 9.6 MB in typed arrays plus its cell maps. The later [WebGL checks](#webgl-frame-pacing-and-scenery) cover the integrated renderer.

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

[The earlier endurance test](tests/endurance.mjs) drove an unmodified circuit at 1920 × 1080 with adaptive internal resolution. CPU heap and backing storage are browser measurements. Renderer counters measure the number of resources. They do not capture total physical GPU memory.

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
