# Two-player races

Select a car and paint in the garage. The host picks the weather. Both drivers run one lap at Tsukuba with separate physics, so the other car passes through you. Keep each game tab visible. The race clock keeps running in the background. The HUD shows the other driver's speed, the speed difference and the gap in metres. The fastest valid lap wins.

Multiplayer races start from a standstill. Their results stay separate from the solo leaderboard, where drivers can start a lap at speed. Racing a friend leaves your solo times and ghost unchanged.

## Play over the internet

1. Open [APEX](https://hope028.github.io/driving-game/?v=rooms1), choose your car and weather, then select **Multiplayer → Create lobby**.
2. Send your friend the six-digit code or use **Copy link**. On supported devices, **Share** opens the system share sheet. Keep the host tab open.
3. Your friend can open the link and join automatically with their last selected car and paint. To pick a different car first, they can open the game, choose their car, then open **Multiplayer**, enter the six digits and select **Join**. Pasting a link into the code field also works.
4. When both drivers are ready, the host selects **Start race**. After the finish, select **Rematch** to go again. Escape leaves the race.

The code expires after five minutes if nobody joins. Only one guest can connect. If either driver reloads or leaves, create a fresh lobby. Keep the code private. Anyone with it can try to take the guest seat.

## How online matching works

The static game uses the [free PeerJS Cloud signaling server](https://peerjs.com/client/faq) through a browser WebSocket. The host reserves a random six-digit code and retries if it is already in use. A joining browser locates the host by that code. Both browsers exchange [WebRTC connection details](https://webrtc.org/getting-started/peer-connections) automatically. Once the [encrypted data channel](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels) opens, both browsers close their signaling sockets. Race data goes directly between drivers.

The game URL carries the code in the [fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment). The game clears it when joining. Connection setup uses [Cloudflare STUN](https://developers.cloudflare.com/realtime/turn/faq/) and can expose IP addresses to the other driver and connection services. Only open invitations from people you trust. The game does not request camera or microphone access or transmit saved lap history.

Online matching depends on the free signaling service being available. Some networks block WebRTC or require a [TURN relay](https://developers.cloudflare.com/realtime/turn/). This build has no TURN service. If a fresh lobby fails, try a different network or use the LAN option below.

## Play on one trusted local network

1. From the game folder on one computer with Node.js installed, run `npm run lobby`. The server uses Node's built-in modules. The equivalent command is `node lobby-server.mjs --lan`.
2. Both players open the same private-network address printed by the command. The address beginning with `127.0.0.1` works only on the computer running the server.
3. Create a lobby and send the six-digit code or link to the second driver. Both players must use this LAN server, including the host when copying a link. Codes created on the LAN server work only there. The server pairs drivers locally without PeerJS.
4. Keep the server running during play. Press Ctrl+C to stop it. For two browser windows on just this computer, use `node lobby-server.mjs` without `--lan`.

The default port is 8086. Set the `PORT` environment variable to use another port. The LAN server serves the game to devices on the local network over plain HTTP. Other people on that network can fetch the game files. Only run it on a trusted network and follow the asset terms in [CREDITS.md](CREDITS.md). Guest Wi-Fi that isolates devices can prevent LAN play. Browser storage is separate for each website and port.

## How timing and verification work

Each player simulates their own car. A ready exchange estimates the difference between the two monotonic clocks and schedules one shared start four seconds ahead. Each side sends positions, steering, speed and lap data about 20 times per second. A finish bypasses this rate limit. Race IDs and sequence numbers keep packets from older races out of a rematch. Both drivers must finish before the host can start another race. Results depend on the two browsers' simulations and are suitable for friendly competition.

Run `npm test` for the protocol checks. With an existing Playwright harness, pass two fresh pages at the same game URL to either test in [tests/multiplayer.mjs](tests/multiplayer.mjs). Run once against the ordinary static game and once against the LAN server.

- `networkTest(host, guest)` covers six-digit pairing, the two-player limit on LAN, countdown, bidirectional telemetry, finish status, rematch and departure. Use separate browsers on the same machine for the clock-skew assertion.
- `raceMenuTest(host, guest, {fullLap:true})` drives two cars through the actual garage, lobby, race and rematch. Use `viaLink:true` to open a shared link in a fresh document instead of entering the code. Omit the options for a shorter UI check that moves the cars to the timing line after the first straight. Use fresh contexts so these tests leave no times in a player's profile.

Two local browser processes can verify these exchanges but cannot establish reachability across every combination of routers and firewalls.
