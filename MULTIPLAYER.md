# Multiplayer

## Quick match

1. Choose your car and paint in the [garage](https://hope028.github.io/driving-game/). Open **Multiplayer** and select **Join queue**. On a paired phone wheel, choose **Quick match**, pick a car and tap **Join queue**.
2. Keep the game open. The timer shows how long you've been searching. **Cancel search** or **Esc** takes you back to setup. After five minutes without an opponent you can search again.
3. When a second driver joins, both games load Tsukuba Circuit and the two cars. The countdown starts automatically. It's one dry lap with no vehicle contact and Crash simulator off. Cars can still take damage from barriers.
4. Select **Find new match** on the results screen to search again, or **Garage** to return to your own map. During a race, use **Race menu → Leave match**. A disconnect before either driver finishes ends the race. Once a driver finishes, their time stands and the other driver can finish even if the first driver leaves.

One queue keeps all cars together. Races are unranked and depend on another real driver being available. There is no account, invitation or AI substitute. On the LAN server the queue includes only drivers on that server.

Online matching uses a separate PeerJS waiting seat. The first driver reserves it and the next driver connects. Extra simultaneous arrivals automatically retry after a short delay. The pair releases the seat before loading cars, so other drivers can match while they race. There is no persistent list, guaranteed queue order or skill rating.

Quick matches leave out profile names and avatars. Each driver sees the other's car, paint and race data. The internet queue always uses the encrypted relay described below, without a direct WebRTC connection to the opponent. Both connection services must be reachable. As in private lobbies, times come from players' browsers and aren't independently verified.

## Private lobbies for two or three drivers

The lobby starts with each driver's garage car and the host's track and weather. You can change the setup before the first race and between races without sharing another code.

- **Change car** opens the garage picker. Select a car to load it or press **Esc** to keep yours. Pick a paint color under your name. Everyone sees your choice.
- **Settings** opens your driving controls, assists, timing, display and audio. Press **Esc** to return to the lobby. Each driver can choose their own map detail.
- The host uses **Change track** and **Weather** to set the conditions for everyone. **Race laps** ranges from 1 to 99 and defaults to 3. Each guest loads the course automatically. If a friend has an older version, they may need to refresh and rejoin to enable track changes.
- On the phone wheel, select **Car & paint** or, as host, **Track & weather**. Choose **Apply changes** or **Cancel** after previewing.
- **Start race** appears when all drivers have loaded the new setup. If a download fails, choose **Retry loading** or make another selection. Every race starts from a standing grid.

The host chooses **Vehicle contact** in the lobby before each race.

- **No contact** is the default. Rivals become translucent as they draw alongside or overlap you. You can drive through them without changing speed, direction or damage.
- **Cars collide** lets drivers push each other, spin or take damage. If someone has an older version, ask them to refresh and rejoin or switch back to **No contact**.

The host can also turn on **Crash simulator**. It starts off in every new lobby and works with either contact setting. Everyone sees the same rule. Amber marks a damaged part. Red means critical damage, and another impact can cause a failure. Engine or drivetrain failure stops the car.

After GO, open **Race menu → Driving settings → Reset car** at any damage level, even with Crash simulator off. With the simulator on, critical damage also unlocks the red **R** button and keyboard shortcut. Both repairs place you a short distance back in a clear spot. You keep your lap count and the clock keeps running. If other cars block the nearby spots, try again once they pass.

Track barriers work in both modes. The translucent leaderboard below the timer highlights your row in red. Cars are ordered by total distance across all laps. Speeds are in km/h and gaps show distance behind the leader. FIN means finished, INV means invalid race and DNF means the driver left. The fastest valid total time wins. A spin, shove or brief reversal can trigger a wrong-way warning. All backward travel costs distance. In multiplayer only, the race becomes invalid after 25 m of powered wrong-way travel in either gear. Forward progress reduces that total and each new lap starts the counter at zero. An invalid earlier lap still disqualifies the race. Results are separate from solo times and ghosts.

## Invite friends over the internet

1. Everyone should open the [current game](https://hope028.github.io/driving-game/?v=lobby1). Refresh older tabs and create a fresh lobby. Everyone needs the same lobby update.
2. The host opens **Multiplayer**, uses **−** or **+** or types a lap count, then selects **Create lobby**. Share the same six digits or **Copy link** invitation with one or two friends. On supported devices, **Share** opens the system share sheet.
3. Open the link to join automatically, or open **Multiplayer**, type the code or paste the link and select **Join**.
4. The host can select **Start race** after one friend is ready or wait for the second. Everyone sees the lap count, total distance, vehicle contact and Crash simulator settings. The grid locks for the race. New drivers can join between races.
5. Press **Esc** or **P** or click the settings icon to open the race menu. On a phone wheel, tap **Menu**. Your car coasts while the race and clock continue. Choose **Resume** to take control. If you held a driving key when you opened the menu, release it and press it again. Drivers cannot restart the race individually.

## Race again with the same lobby

- **Back to lobby** keeps your seat and the same invitation. An unfinished driver gets a DNF. Their car leaves the track and everyone else can keep racing, even when the host returns first. A recorded finish stands.
- **End race for everyone** is available to the host in the race menu and while waiting in the lobby. Confirm to bring all drivers back together.
- Once everyone is back, change cars and race options or keep the current setup. The host can invite a replacement or select **Start race** again.
- If everyone finishes and stays on the results screen, the host can change **Crash simulator** there before selecting **Rematch**. Guests see the new setting immediately. Older versions can race with the simulator off. Everyone needs the current version to turn it on.
- **Leave lobby** disconnects you and restores your garage circuit. If the host leaves the lobby or disconnects, the room closes. Between races the host can select **Remove** next to a guest and confirm to free that seat. This does not ban the guest from rejoining.

If the last guest disconnects during a race, the host can still finish. A lobby code expires after five minutes waiting without guests. Share it only with trusted friends. Keep your game tab open. Reloading the page ends your connection.

## Connections and privacy

For a private lobby, [PeerJS Cloud](https://peerjs.com/client/faq) reserves a random six-digit host ID. Each guest exchanges connection details with the host over secure WebSockets. The host checks incoming racing data and forwards it to the other guest. Guests do not need a direct route to one another. Signaling closes for guests once connected. The host keeps the invitation reserved through races. If signaling drops, connected drivers can keep racing while the host tries to restore the same code.

The ready screen shows the connection in use.

- **Direct** uses [WebRTC data channels](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels). [Cloudflare STUN](https://developers.cloudflare.com/realtime/turn/faq/) helps browsers find a direct path. Setup can reveal network addresses to the connection services and the other endpoint.
- **Encrypted relay** uses [Itty Sockets](https://ittysockets.com/docs/limits) over secure WebSockets on port 443. If WebRTC is disabled, fails or takes over 3.2 seconds to connect after negotiation, the game automatically tries this path with the same code. Wait while it says **Trying an encrypted relay**. The host may see **Direct + relay** when the guests use different routes.
- **LAN** uses the private-network server below.

The relay sees connection metadata, packet sizes and timing. Each guest and host exchange ephemeral P-256 public keys through signaling and encrypt the relay messages using AES-GCM. The relay channel has a random ID unrelated to the code. Messages have separate sequence numbers for each direction. This protects against snooping on the public relay channel. Players still rely on the signaling provider for key exchange, and the code does not verify identities.

Invites keep the code in the [URL fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment). The game clears it when joining. Rooms require no account, camera, microphone or saved lap upload. If you set a [driver profile](ONLINE.md), entering a room shares your username and preset picture with participants. Peers can imitate names. Use seat numbers to distinguish players. The free services have no guaranteed uptime. Relay traffic can add latency. The fallback applies when joining. A dropped connection after the start cannot rejoin a locked race.

If the code is unavailable, check that everyone loaded the current game and the host is still waiting, then make a new lobby. A network that blocks `0.peerjs.com` will prevent matching. When a network blocks direct connections, access to `itty.ws` is needed for the relay. Use LAN when everyone is on the same trusted network and the online services are unavailable.

## Phone steering wheels

Each player can pair one phone with their own computer. The phone talks only to that computer, so it adds nothing to the race connection, and each player keeps their own sensitivity. `phone-wheel.js` is the computer’s side and `wheel-link.js` the phone’s.

- **Pairing.** The QR code and the typed code are the same six digits. They work only while the card is open. The computer then gives the phone a random 128-bit key, and both save it to reconnect without a code. The public meeting point for reconnecting is a hash of that key. **Forget phone** replaces the key. On an iPhone in Safari, the key also stays in the page’s URL fragment so that a home screen icon can keep it.
- **Connection.** It uses the same direct WebRTC channel and encrypted relay as a race, under a separate namespace. Steering travels on the unordered channel with no resends, usually over UDP. Each message holds the full state of the wheel, so a lost one does no harm.
- **Lag.** Regular round trips match the two clocks. The wheel shows how old its readings are on arrival. The computer ignores readings that are out of order or at least 250 ms old. If a phone starts on the relay, it keeps trying for a direct connection and moves over while you drive. For a direct connection, use the same Wi-Fi and allow Local Network access for both browsers. The computer predicts up to 50 ms ahead, capped at 5°. Prediction stops on reversals and never crosses neutral before a reading does.
- **Dropouts.** Pedals and steering release after 250 ms without a reading. Time trials, Drift and AI races pause after one second. Multiplayer races keep running.
- **What is sent.** The phone sends its steering angle, button presses and song choices. The computer sends gauge numbers, position, lap data, the current song, impacts and what the tires are doing, so the phone can shake to match.

See the [Velocity Wheel protocol](WHEEL.md) for activation, command ordering, garage views and timing.

As with races, players rely on PeerJS to introduce the right two devices.

Phones only share motion with secure pages. On localhost and the LAN server, the QR code opens the public site, which then connects to your computer. To test unpublished changes on a phone, run the LAN server behind an HTTPS tunnel and set `PHONE_URL` to the tunnel’s address.

## Play on one trusted local network

1. From the game folder on one computer with Node.js installed, run `npm run lobby`. The server uses Node's built-in modules. The equivalent command is `node lobby-server.mjs --lan`.
2. All drivers open the same private-network address printed by the command. The address beginning with `127.0.0.1` works only on the computer running the server.
3. Create a lobby and send the six-digit code or link to one or two friends. Everyone must use this LAN server, including the host when copying a link. Codes created on the LAN server work only there. The server connects drivers locally without PeerJS or an internet relay.
4. Keep the server running during play. Press Ctrl+C to stop it. For two browser windows on just this computer, use `node lobby-server.mjs` without `--lan`.

The default port is 8086. Set the `PORT` environment variable to use another port. The LAN server serves the game to devices on the local network over plain HTTP. Other people on that network can fetch the game files. Only run it on a trusted network and follow the asset terms in [CREDITS.md](CREDITS.md). Guest Wi-Fi that isolates devices can prevent LAN play. Browser storage is separate for each website and port.

## How rival cars move

Direct peers send replaceable poses over an [unordered WebRTC channel](https://developer.mozilla.org/en-US/docs/Web/API/RTCDataChannel) without retransmissions. Starts and finishes use the reliable channel. The encrypted relay and LAN still use ordered connections. Each guest sends world velocity, body rotation rate and a timestamp from the physics simulation along with its position.

[Rival motion](rival-motion.js) buffers a short history per driver and samples the shared race clock. [Hermite interpolation](https://gafferongames.com/post/snapshot_interpolation/) follows a curve through known positions using the velocities at both ends. For gaps it estimates acceleration and changes in travel direction independently of body rotation so a sliding car can move sideways. New information corrects the displayed path gradually. During an outage prediction eases to a stop between 300 and 500 ms beyond the newest sample. A suspended tab or very large discrepancy can still cause a visible correction. Only a confirmed finish at the agreed race distance counts toward results.

## How vehicle contact works

At 120 Hz each browser checks its car against a [prediction of each rival](race-contact.js) at the same instant on the race clock. The [collision solver](impact-physics.js) checks the height and footprint of each car as it tilts. It uses each model's dimensions, mass and inertia to transfer momentum at the impact point, limit sliding friction and spin, and separate overlapping bodies gradually. A hard hit can roll the car, dent it and reduce grip and power. Multiplayer keeps damage enabled for everyone, including barrier impacts in no-contact races. The Vehicle damage preference applies only offline. Dents stay local to each driver and add no network traffic.

During jumps and crashes, motion updates include lift, pitch and roll relative to the road and their rates of change. Both contact settings show these movements. After about three seconds at rest, an overturned car rights itself in place with the same damage and lap progress. The clock keeps running.

After a repair, each motion update includes the number of repairs so far in this race. A new count tells the other browsers to discard the earlier path and start drawing the car at its new location. This works even if the first update after a repair gets lost.

Each browser applies its own side of a collision, so timing and force can differ between drivers, especially on a slow relay. A rival with no fresh motion for 250 ms becomes non-contact. If a car reappears inside yours, it stays non-contact until clear. Finished cars also become non-contact. For unreliable connections, use **No contact**.

## How timing and verification work

Each driver simulates their own car. The host waits for everyone to confirm the roster, laps, vehicle contact and Crash simulator settings, estimates the difference between each guest’s clock and the host clock, then schedules a shared start four seconds ahead. Race IDs, seat assignments and sequence numbers keep earlier samples out of a rematch. Results depend on each browser’s simulation and are intended for friendly competition.

Motion updates use a 20 Hz clock. At 30 FPS, for example, updates alternate between gaps of one and two frames. The game sends at most one pose per frame and skips missed updates after a stall. A slow connection can still drop or combine updates. Finish packets bypass the motion limit.

On LAN, the host sends its own position and forwards each guest’s position to the other guest. The first update leaves immediately. If two or three updates are already waiting for the previous HTTP request to finish, a compatible server can take them together. Each packet keeps its original recipients and counts toward the rate limit. Starts, finishes and other control messages remain separate. Older LAN servers continue to receive one update per request.

Run `npm test` for protocol, encryption, matchmaking and game checks. With Playwright and Chrome installed, run `node tests/quick-match.mjs` for a two-browser match using local signaling and the encrypted relay protocol. Add `--lan` to use the LAN server or `--full-lap` to steer the whole circuit instead of simulating the final crossing. The test also covers cancellation, a new match, disconnects and a private invitation.

With an existing Playwright harness, pass fresh pages at the same game URL to the functions in [tests/multiplayer.mjs](tests/multiplayer.mjs). Use separate browsers on one machine for the clock-skew check. Omit the third page for a two-driver run.

- `networkTest(host, guest, third)` checks pairing, room capacity, countdown, telemetry between every pair, finishes, rematches and departure. Run against the static game and again on LAN.
- `contactRaceTest(host, guest)` checks a ghost pass through a stopped rival. Run again with `contactRaceTest(host, guest, true)` to check a host rule change, momentum transfer, separation and damage.
- `raceCoastTest(host, guest)` checks forward and reverse coasting in the live race menu, motion and brake lights on the other screen, and held keys across settings and resume.
- `lobbyEditTest(host, guest)` checks that two drivers can change cars, settings, track and weather across two starts with the same invitation.
- `multiplayerCrashTest(host, guest)` in [tests/crash-mode.mjs](tests/crash-mode.mjs) checks a host enabling the simulator, both drivers repairing their cars and the host switching it off for a rematch.
- `blockedNetworkTest(host, guest, third)` prevents the last guest from gathering usable direct candidates. It verifies the live internet relay path and, with three drivers, a simultaneous direct connection.
- `raceMenuTest(host, guest, {third, laps:2, editLaps:true, fullLap:true})` changes the length after a guest joins and tests a two-lap race through the garage, lobby, race and rematch. Use `viaLink:true` to have the first guest open a fresh invite. The other guest uses the alternate join method. Omit `fullLap` for a shorter check with simulated finish-line crossings.

Run `node tests/motion-benchmark.mjs` to replay the same delayed updates through the original and current renderers. For browser testing, call `stressMotion(host)` in [tests/jitter-drive.mjs](tests/jitter-drive.mjs) before the full lap and `motionReport(host)` afterwards. Only the test host injects delays, loss and bursts.

Separate processes on one computer can exercise the live services but cannot establish reachability across every router or firewall.

## Measuring frame rate

While the lobby shows **Loading cars**, each browser prepares the other drivers’ full cars, pass-through silhouettes, and mirror views with the host’s weather. This can add time to joining a lobby. It keeps model uploads and shader compilation out of the first overtake. A rematch uses the same cars.

Drivers using the same model share embedded images and matching static geometry on that browser. The player's damageable panels stay separate. The two opponents can also share fixed body panels with each other. Each car retains its own paint, brake lights, steering and suspension. The last car using shared buffers releases them on departure.

The [WebGL endurance test](README.md#webgl-performance) can run a host or guest against one or two [local drivers](tests/multiplayer-performance.mjs). By default only the measured driver renders the race. The other browsers use the regular lobby and motion messages to stay about 14 and 28 metres ahead by default. Use `--gaps=14,-18` with two opponents to keep one in front and the other in the rear-view mirror. Distances follow the course in metres. This measures rendering, simulation and local message handling. Internet latency and relay throughput need separate tests.

For a shared-GPU stress test, use `--render-peers`. Each driver launches a separate game in a fresh Chrome context, loads the same map detail, joins the lobby through the UI and drives from its grid position. Seat 0 is the host. Each client checks its own frame times and resolution. They exchange counters once per measurement window. Sharing one GPU can make every driver's frame rate lower than in a race across separate computers.

For a comparison with the standard LAN run, repeat the same command with `--transport direct`, `--transport relay` or, with two opponents, `--transport mixed`. The test verifies the route on the host before the start. Chrome handles the WebRTC data channels. [Local signaling](tests/local-signaling.mjs) keeps the socket traffic in memory and prevents contact with public matchmaking or relay services. In a mixed race the first guest connects directly and the second uses the encrypted relay.

The log separates countdown work from racing frames. Each 30-second sample records sent and received motion, plus the animation callback rate on each peer without a 3D canvas. Check these rates when diagnosing a drop. A peer also slowing down can point to browser or system load. The test fails if motion stops in either direction, a driver drops out, the drawing size or detail changes, or frame pacing degrades late in the drive.

If one car hesitates, compare the gaps between its sends with the gaps between its arrivals at the other browser. Each peer reports its own seat number. Check `network.prediction.beyond300` for views where the game started slowing a rival because it ran short of fresh positions. A delayed update and a slow frame can occur independently.
