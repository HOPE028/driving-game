# Velocity Wheel protocol v10

The game owns the vehicle, the race and the garage. The controller owns its grip, calibration and local feedback preferences. The Expo app currently hosts the same HTTPS page as the browser wheel. A future native client can use the same wire messages. See [pairing and transport](MULTIPLAYER.md#phone-steering-wheels) and the validators in [wheel-protocol.js](wheel-protocol.js).

## Connect and take control

Use the existing DirectLink transport in the `velocity-wheel-v1-` namespace. The namespace stays stable so older clients can receive a refresh prompt. Messages are JSON objects. All clocks are monotonic milliseconds relative to each device's own origin. Generate a fresh 32-character lowercase hex phone ID on launch. Keep it through reconnects and transport upgrades.

1. Connect using the six digits on the open pairing card. Send `hello` with `v: 10` and `id`. For a remembered device, use the room returned by `roomFor(key)` and include `key`. Save the key from `welcome` locally. Keep it out of logs and public links.
2. Include the phone ID in every message. On the reliable channel, attach an increasing positive integer `command` after the handshake. The receiver ignores duplicates. The unordered `state` stream uses its own ordering.
3. After setup, send `activate` with full lock in degrees (30–130 in steps of 5), dead zone (1–5), `feel` (feedback enabled), `arrows` (true only for button steering) and the next input sequence number. Wait for `control` with `active: 1`. A desktop takeover sends `active: 0`. Clear all touches and require an explicit start. Set `resume: true` only for automatic reconnects. Desktop takeover takes precedence over automatic resume.
4. An upgrade from relay to direct uses the same ID and key with `better: true`. Switch on welcome without resetting counters. On `replaced` stop driving. On `forget` or `denied` remove the saved key. On `refresh` match versions before retrying.

## Guided setup

The phone sends an ordered `guide` message on each step and once a second during setup. Include an increasing input sequence `n` and the `guide` object checked by `validGuide`. Between steps, send previews in `state.guide` with the same sequence counter. Only an ordered message can open the guide. Ignore stale previews and suspend driving input until activation.

Use the 30° upright check only for centering. The guide’s `turnIndex` counts completed practice turns from 0 to 4. Each turn requires 45° relative to the calibrated center, in order of right, left, right, left. Ordinary pitch changes leave the active arrow and completed turns intact.

The phone holds the draft and sends `lock`, `dead`, `feel` and optional `showCar` in each preview. The computer can request an edit with the ordered `setup` action `edit`. During review, use the driving response curve to animate the wheel and optional front tires. Adjust, recalibrate and save on the phone. Defaults are 60° full turn and 5° dead zone.

## Input and timing

The following illustrative messages share one input sequence. Sequence numbers are nonnegative safe integers. Never retransmit a backlog of motion.

```json
{"type":"activate","id":"00000000000000000000000000000001","command":1,"n":0,"lock":60,"dead":5,"feel":true,"arrows":false,"resume":false}
{"type":"state","id":"00000000000000000000000000000001","n":1,"at":405.2,"t":406.1,"a":18.3,"s":0,"g":1,"b":0,"h":0,"l":0}
{"type":"edge","id":"00000000000000000000000000000001","command":2,"n":2,"at":405.2,"t":408.5,"a":18.3,"s":0,"g":0,"b":1,"h":0,"l":0}
{"type":"release","id":"00000000000000000000000000000001","command":3,"n":3}
```

- `at` marks sensor capture, `t` marks send time. Repeat the capture timestamp for a held reading. `a` is rotation relative to calibrated center in degrees, positive left, wrapped to ±180°. Button steering `s` is +1 left, −1 right or 0. Gas `g`, brake `b`, drift `h` and rear view `l` are numeric 0 or 1.
- Send the newest state at up to 120 Hz direct or 30 Hz on relay, with periodic snapshots when still. Send touch changes immediately as reliable `edge` snapshots. Send reliable `release` on blur, suspension and mode changes. Its sequence blocks older packets from reviving inputs.
- Echo the game's `state.p` as `state.q` with the phone's current `t`. The quickest recent round trip estimates the clock offset. The displayed delay estimates transit to the computer. Sensor sampling, rendering and panel scanout add time.
- Ignore out-of-order input and expire it 250 ms after estimated send time. After a second without readings, pause local driving. An online race continues. Extrapolate by at most 50 ms and 5°, reducing the correction with jitter and age. Stop at neutral and on reversal.
- When the latest game state has `mode` set to `loading` and `track` set to `gotham`, release the controls and allow up to 45 seconds for the next update while shaders compile. Resume normal connection checks on the first state after loading. Input still expires after 250 ms.

## Garage, actions and feedback

Send absolute `view` objects in `state` up to 30 Hz while dragging. Finish with reliable `type: "view"` and a newer sequence. A view has its own increasing `n`, a catalog `car` ID, `yaw` in ±π radians, `elevation` in 0.051–0.77 radians and a camera distance multiplier `zoom` in 0.8–1.26. Smaller means closer. Reset to −2.36, 0.146 and 1.

Use reliable `pick` with `do` and optional `value` for the choices in `menuAction`. The computer sends authoritative `menu` updates and `state.mode`. Use reliable `do` with `name` for pause, camera or the Batmobile’s `rocket`. Fire each secondary action once on tap release. Cancel on slide-off or pointer cancellation. Keep pedals active while pressed. Toggle rear view on tap and clear it on release of control, pause or camera change. Confirm online exit. The desktop can update sensitivity with `tuning`.

When available, `menu.ai[3]` and `menu.lobby.crashSimulator` show the Crash simulator rule. Send a boolean `crashSimulator` pick from AI setup or the editable host lobby. A null lobby value means the host's selection is still pending. Omit controls for fields an older computer does not send.

Offer **Quick match** when the computer supplies `menu.quick`, including zero. Send a `go` pick with `["quick", car]` to join. While `menu.lobby.quick` is set, show the status and drivers, allow `leave` to cancel and hide setup and start controls. The race starts automatically. On the results screen with `menu.quick` set to one, `again` searches for a new opponent.

During a pause or in the live race menu, the computer includes `settings` with a pause ID and current values in `menu`. Send a reliable `pick` with `do: "setting"` and `value: [pauseId, name, value]`. Only accept [supported values](wheel-options.js) for the current pause. Disable any options listed in `settings.locked`. Changes take effect immediately. Persist wheel changes on receipt of `tuning`.

When provided, `graphicsPreset` and `assistPreset` take one [named level](settings-presets.js) per edit. The computer applies all the switches together and reports `custom` for manual combinations. Only display `custom` as a status. The phone always uses automatic gears, and a preset leaves the loaded map detail unchanged. If `settings.touring` is true, omit Normal because it has the same city controls as Beginner.

After an AI race, `again` opens **Race again** on both screens. While `menu.raceAgain` is present, show its draft values `[difficulty, laps, contact, crashSimulator]` and use the corresponding picks to edit them. Send `startAgain` to save and start or `cancelAgain` to return to the standings. The game stays in `finish` mode during setup.

When multiplayer results include a boolean `menu.rematchCrash`, the host can send `rematchCrash` with a boolean to change the next race’s rule.

When `menu.settings.resetCar` is present, offer **R Reset car** on the pause screen and in the Driving settings header at any damage level. Display the supplied hint there. Both buttons send a reliable `pick` with `do: "repair"` and the current `settings.pause` as its value. Keep **Restart** separate and available only offline.

While driving, a nonempty `menu.repair` string gives the reason for showing the center **R** button. Send a reliable `do` with `name: "recover"` on tap release. The game rechecks the reason and available space before moving the car. For either recovery path the `recovery` reply carries a boolean `repaired`. If it is false, the driver can retry when the road clears.

For the Batmobile, replace Recenter with Rocket. Display `state.spool` when present for seconds to ignition. Otherwise `state.rocket` reports seconds of thrust as a positive value, seconds of cooldown as a negative value and zero when ready. During spin-up and firing, label the button Stop and send the same action on a second tap. Ignore taps during cooldown and restore Rocket when the timer reaches zero. A full burn lasts 15 seconds and takes ten seconds to recharge. The game owns the timers.

Read `state.c` with `readCar` and `state.m` with `readMusic`. The game sends `hit.v` in m/s. Respect both `state.feel` and the local feedback switch. Apply [feedback rules](wheel-feel.js) only when supported. The iPhone bridge accepts only [known effects](phone-app/haptics.js) at finite strengths from 0 to 1. Steering never waits for feedback.

## Verification

Run from the repository root with the existing test dependencies.

- `npm test` checks controls, calibration, clock matching, simulated loss, jitter, handover, feedback and menu validation.
- `node tests/wheel-browser.mjs` pairs two Chrome contexts with synthetic tilt and isolated local signaling on direct and forced relay paths. It checks that the same wheel stays connected through a rainy Gotham Plus start with rush-hour traffic.
- `node tests/wheel-scan.mjs` checks home-screen pairing with a stale saved game, a simulated camera showing the game’s QR code, cancellation, manual entry, both tilt directions and reduced motion.
- `node tests/webgl.mjs --wheel --track monaco --minutes 30 --rain --cockpit --opponents 1,4 --gpu --auto` adds a wheel to the scripted wet Max lap test. The lap driver still supplies the trajectory.
- On a real phone, check permission denial, both grips, turning past 90°, multi-touch, screen lock, reconnect, backgrounding, and pedal release. In Expo Go test crash preview, open the wheel during playback and check that scheduled effects stop.
