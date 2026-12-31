# Corner practice

[Open practice in Velocity](https://hope028.github.io/driving-game/?v=practice2#practice) on a computer or iPad. Continue past the wheel prompt. If you last selected a city or the drift venue, the link opens Maps so you can choose a timed course first.

Choose Tsukuba Circuit in **Maps**, then open **Practice → First hairpin**. Watch the coach, then take the rolling start. Brake at the amber marks, release the brake as you turn and try to beat the coach to the checkered boards. A run includes the corner exit, so getting back on the throttle cleanly matters.

## How to use it

- Pick any car, surface conditions and time of day. Four sections per course cover Tsukuba, Monaco, Monza, Bahrain, Eifelring, Red Mesa and Kelo Forest. Practice is a solo mode. City drives, the drift venue and races keep their own rules.
- From a paused solo lap, **Corner practice** opens the recommended section when there is enough lap data. Starting a drill replaces the current run. Closing the picker leaves the lap paused.
- **Watch coach** opens an in-engine replay with the usual views, speed controls and timeline. The clock starts when control passes to you at the green line. Hold your inputs before the handover. **R** restarts the same approach with a repaired car.
- The live gap compares elapsed time at the same distance along the road. A negative number means you are ahead. Your first reference is the coach. After a clean run, the target and ghost switch to your best. The amber braking marks and the post-run comparison always refer to the coach.
- **Show driving line in practice** starts on. Choosing an assistance level in the garage sets the line for both practice and laps. Once you’re in practice, changing the line affects only drills. **Driving settings → Assists → Practice braking cues** controls the amber marks and the coach’s braking countdown. The ghost and live gap switches also apply. The ghost fades out at close range to keep your own car visible.
- Kerbs are allowed in a drill. Contact, leaving the course, driving the wrong way or reaching 90 seconds stops the attempt. A failed run keeps your previous best.
- Drag across the graph or use the arrow keys, Home and End on its slider. The marker starts at the first coached apex, or the last completed metre on a shorter attempt. The table gives first braking distance from the start, speed at the coached apex and speed through the finish. **Replay** lets you switch between your attempt and the coach.
- Finish three consecutive clean runs within half a second of one another to earn **Consistent**. The three bars on the results screen show your streak. The spread measures the difference between the fastest and slowest of your last three runs. A failed attempt, a mid-run restart, switching drills or leaving practice resets the streak.
- Choose **Full lap** to return to a normal time trial. The map keeps the practiced corner highlighted. With live gaps on, the timer appears 100 metres before the section. It shows the section time and the difference from the same section of your best full lap. With no saved lap, it shows the time alone. The readout lasts five seconds and can carry over the finish line. Restarting the lap removes the highlight.
- Gold matches or beats the coach. Silver allows 10% extra time and Bronze allows 25%, rounded up to the next simulation tick. The picker shows completed sections for the current car and dry or wet conditions. Times stay in this browser. If storage is full or blocked, a new best lasts for this session. Drills never submit laps or change personal lap records.

## What informed the prototype

| Source | Observation | Decision for Velocity |
| --- | --- | --- |
| [Gran Turismo 7 at Tsukuba, 0:10–0:40](https://www.youtube.com/watch?v=sVvGEXBBR1I&t=10s) and the [Circuit Experience guide](https://www.gran-turismo.com/us/gt7/manual/worldcircuit/04) | The footage shows a highlighted piece of the circuit, three target times, an automatic approach with the clock at zero, then a timed corner and its exit. | Give each drill a readable map and a short run-up. Put the finish far enough down the road for exit speed to count. |
| [iRacing Active Reset, 1:22](https://www.youtube.com/watch?v=AXgPGJ6BtLk&t=82s) and [the timed retry at 2:22](https://www.youtube.com/watch?v=AXgPGJ6BtLk&t=142s) | A single action returns the driver to the approach. The subsequent pass shows a signed time difference. The [Active Reset manual](https://iracing.freshdesk.com/support/solutions/articles/31000168816-how-to-use-active-reset) describes saved states and custom timing sectors. | One input repeats a fixed approach without reloading the car or track. The same start makes attempts comparable. |
| [Forza Motorsport on Track Mastery](https://forza.net/news/forza-motorsport-builders-cup) and its [practice scoring explanation](https://support.forza.net/hc/en-us/articles/17466893801619-Forza-Motorsport-June-2023-Update) | Feedback during practice addresses individual sections and the car being driven. | Simulate a clean coach run in the selected car and grip conditions. A wet GT-R and a dry single-seater get different goals. |
| [Gran Turismo 7 Data Logger guide](https://www.gran-turismo.com/us/news/00_5736734.html) | Its Tsukuba comparison uses speed and gap traces to explain how sacrificing entry speed can improve the exit. | Compare the two runs at the same road position, then suggest one change to try on the next attempt. |

## How recommendations work

After a valid lap, opening Practice compares each section with the same stretch of the personal best you had when you started the lap. Only the latest lap is considered. The picker selects the largest loss over 75 milliseconds. Losing time in an earlier corner cannot count against a later one. This also works if the new lap was faster overall. With no comparison, the picker defaults to the next section on track.

The coach uses the game's suggested path and analog controls with the same 120 Hz vehicle simulation. On Monaco's tight street corners the coach aims closer to the car at low speed, then looks farther ahead as speed builds. It sets a repeatable target that drivers can beat. The 10 Hz traces interpolate between measured samples. The apex is a fixed coaching point in each section, so two drivers can compare speeds at the same place. The first brake measurement is the first application over 8% up to that point. Recommendations are heuristics. A slower exit can also be caused by wheelspin, damage or a different gear.

## What to prototype next

1. **Set your own section.** Save a start and end during a solo lap, then retry with the same speed, gear, tire temperatures and suspension state. Require a complete forward crossing and clear the marks after a car or weather change. This would cover bends outside the 28 fixed drills.
2. **Practice overtaking.** Place one existing AI opponent ahead at a known speed. Count a pass only if both cars clear the exit without touching or leaving the road. Vary the rival’s defensive line after three clean passes.
3. **Fade the coaching aids.** After a consistent set, offer one attempt with the colored driving line and the brake cue hidden. Compare braking point spread and exit speed against the assisted set to see whether the driver learned the corner.

## Rendering measurements

The table compares the same 16 dry daytime views per circuit in revisions [da3ee75](https://github.com/HOPE028/driving-game/commit/da3ee754356459bd4e31a89a16e40d7375273bd4) and [ec65bab](https://github.com/HOPE028/driving-game/commit/ec65bab68da9631e385aa5a5176319c81339c534). It counts the main WebGL pass using the F1 car, Max map, a 960 × 540 viewport and a 1440 × 810 drawing buffer in Chrome 159 on an Apple M3. Twelve views use the chase camera and four use the cockpit. The Reduced column isolates level 3 of automatic scenery detail at the same resolution.

| Circuit | Draw calls before → full | Triangles before → full | Triangles at Reduced |
| --- | ---: | ---: | ---: |
| Monaco | 4,064 → 3,507 (−13.7%) | 15,277,036 → 14,109,106 (−7.6%) | 12,268,251 (−19.7%) |
| Tsukuba | 2,057 → 1,805 (−12.3%) | 12,152,204 → 11,803,848 (−2.9%) | 8,960,680 (−26.3%) |

The renderer batches spectators by detail level, skips occluded geometry behind solid walls and reduces distant detail under load. At each of the two detail settings the optimized render matched a same-frame render with the extra visibility checks disabled across all 32 camera positions. These counts describe rendering work. Frame rate also depends on display refresh, GPU load and other work on the device.

Between frames the CPU skips checks inside a strip that will already be drawn in full, reuses unchanged rows of spectators and remembers which part of a ridge hid a grove. Every hidden grove in view is checked again from the new camera position. Previously visible trees can stay in the draw for up to 8 metres of horizontal or 1 metre of vertical camera movement, even if a ridge has just covered them. Walls and the edges of the view are still checked for each camera.

In a separate CPU test I advanced the camera in 0.45 m steps through 16 stretches of each track, 100 positions per stretch. Compared with the first practice build (`8020063`), the follow-up tested 44% fewer scenery blocks on Monaco and 47% fewer on Tsukuba. On Tsukuba it checked 93% fewer ridge cross-sections while submitting 0.26% more distant tree clusters. This counted decisions in the real scenery code with the graphics calls stubbed out.

### Render times

I ran the main pass twice per version at each of the 16 positions. Each sample is the median of three batches of five draws after warm-up, divided by five. Each batch includes one pixel read to wait for the GPU. The table shows the median over the 32 samples per setting. Pixel comparisons ran outside the timed batches.

| Circuit | Scenery | Earlier | Updated | Faster views out of 32 |
| --- | --- | ---: | ---: | ---: |
| Monaco | Full | 4.11 ms | 4.08 ms | 18 |
| Monaco | Reduced | 3.93 ms | 3.54 ms | 29 |
| Tsukuba | Full | 4.00 ms | 3.95 ms | 16 |
| Tsukuba | Reduced | 3.68 ms | 3.52 ms | 26 |

Full-detail timings were close and varied between runs. Tsukuba's Reduced median was slower on the first sweep and faster on the second. The most repeatable timing gain was at Reduced detail on Monaco.

I also drove the same dry Monaco start in the chase camera with Max graphics, stepping the simulation at 1/60 s for 500 frames and excluding the first 30. Both drives ended at the same position and speed. Across all passes the average frame went from 368 to 312 draw calls and from 1.28 to 1.14 million triangles. Both builds averaged 60 FPS with an 18.1 ms frame interval at the 95th percentile. This short run establishes a reduction in rendering work at the same frame rate on this machine.

## Verification

Run `node --test --test-concurrency=1 tests/corner-practice.test.js tests/pace.test.js tests/circuit-cover.test.js tests/monaco-detail.test.js tests/forest.test.js tests/max-maps.test.js tests/pacing.test.js tests/scenery.test.js`. The coach check covers all 28 sections, 10 cars and two grip conditions. It also checks storage failures, invalid attempts, retries, lap isolation and interpolation at the last partial sample. The scenery check compares every visibility pattern for 14 blocks against a linear scan.

Run `node tests/driving-line-laps.mjs` to check all 140 full laps as well. This checks each car on every timed course in dry and wet conditions, including road limits and wall contacts.

For browser checks, use fresh pages with the wheel prompt dismissed. [practiceTest](tests/practice.mjs) exercises a coach replay, gold attempt, keyboard graph controls, failed retry, next section and return to laps. Pass `{index:1,followUp:true}` with Tsukuba and live gaps enabled to also check the streak and full-lap split.

[renderSweep](tests/render-sweep.mjs) counts the main WebGL pass at full and reduced scenery detail. Use the same car, viewport and Max map on each revision. Pass `{timings:true}` for the per-view batches in `ms` and the sweep median in `medianMs`. Pass `{pixels:true}` on the current version to compare both detail settings against their unculled frames. [sceneryTest](tests/scenery.mjs) compares the culled view with the complete geometry in dry and wet conditions, including the rear view.
