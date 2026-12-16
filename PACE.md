# Time trial feedback

**On track.** S1, S2 and S3 divide each circuit into thirds by distance. The small strip fills as you drive. With a matching personal best, **VS BEST** shows the difference in seconds at your current position on the circuit. A minus sign means you're ahead. Each sector ends with a four-second readout of its time and the difference for that sector alone. You can lose time in S1, gain time in S2 and still be behind overall.

**After a lap.** Pause and open **Lap times** to see the latest five laps and any completed sectors of your current lap. Highlighted times are the best sectors from valid laps this run. **Optimal** adds those best sectors together, including sectors from earlier laps beyond the five shown. It's a target. Only actual laps go on the existing leaderboard. Restarting or leaving the run clears the sector history.

**Settings.** Turn off **Personal best ghost** to drive with just the time comparison. Turn off **Sector times and live gap** to hide the on-track timing extras. The red and mint bars by the rev counter show the car's brake pressure and throttle respectively. In reverse they follow the simulated controls as the pedals swap roles.

## What informed this change

The reference was Gran Turismo 7. Its [Spec IV Part 2 announcement](https://www.gran-turismo.com/us/news/00_1944258.html) dates update 1.73 to December 10, 2026. I sampled two of Tidgney's time-trial videos around that release. The videos don't establish the executable versions.

- **Observed on December 3 footage.** At [4:35](https://www.youtube.com/watch?v=roKGb2Mr-bw&t=275s) the previous result and a positive difference are still visible after the lap counter advances. At [5:32](https://www.youtube.com/watch?v=roKGb2Mr-bw&t=332s) the Session Best display shows S1 at +0.054 and S2 at −0.046. At [6:20](https://www.youtube.com/watch?v=roKGb2Mr-bw&t=380s) a separate small signed number appears above the rev bar. The [official display guide](https://www.gran-turismo.com/us/gt7/manual/race/04) explains the session comparison.
- **Observed on December 13 footage.** The [chase view around 8:16–8:40](https://www.youtube.com/watch?v=w2Io8_VmopQ&t=496s) keeps a stack of timed laps at the right with one highlighted. The narrow gauges beside the central instruments change fill as the car corners and accelerates.
- **Interpretation and design.** I read the separate number as a pace cue and the changing bars as pedal feedback. The footage doesn't establish the calculation or filtering. Velocity already had best and last lap times, a saved ghost, a ranked leaderboard and a brake gauge. The same-distance comparison, equal thirds, four-second hold, paired pedal layout and pause-menu history are choices for Velocity. Both signed comparisons use the driver's best lap for the same car, circuit and weather. Only the optimal target uses independent sector bests.

## Integration

The solo hooks in `session.js` measure crossings on the existing 120 Hz clock. `pace.js` keeps the recent laps in memory. `pace-reference.js` projects the existing 10 Hz ghost onto the selected route once per reference. The live gap is an estimate displayed to hundredths after 5 m. With a missing or unsuitable trace you still get sector times. The saved lap and ghost format is unchanged.

Keep the stylesheet and import map in `index.html` in sync with the four assets listed in `lobby-server.mjs`. If other changes add race or replay modes, keep their timing outside solo time trials and preserve the `race.active` visibility guard in `main.js`. The display needs the existing track length and position lookup, with no track-specific markers, car tuning or network messages.

Run `node --test --test-concurrency=1 tests/pace*.test.js tests/lap.test.js tests/race-laps.test.js tests/lan-rooms.test.js` for focused checks. For a browser lap and reload check, run `lapTimesTest(page, {output:false})` from [the browser harness](tests/browser.mjs) on a fresh local page.
