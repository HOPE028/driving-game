# Two-player races

Select a car and paint in the garage. The host picks the weather. Both drivers run one lap at Tsukuba with separate physics, so the other car passes through you. Keep each game tab visible. The race clock keeps running in the background. The HUD shows the other driver's speed, the speed difference and the gap in metres. The fastest valid lap wins.

Multiplayer races start from a standstill. Their results stay separate from the solo leaderboard, where drivers can start a lap at speed. Racing a friend leaves your solo times and ghost unchanged.

## Play over the internet

1. In the [game](https://hope028.github.io/driving-game/), the host chooses **Multiplayer → Host → Create lobby** and shares the invitation privately. Keep the host tab open.
2. The guest opens the link, chooses a car and selects **Join race**. If the link was sent as text, choose **Multiplayer → Join** and paste it.
3. The guest selects **Join lobby**, copies the reply and sends it back privately.
4. The host pastes the reply into the original lobby and selects **Connect**. Once both cars have loaded, the host can select **Start race**.

An unanswered invitation expires in five minutes. Keep the whole invitation and reply intact. Use a fresh pair if a driver reloads or leaves. An accepted reply cannot be reused. After both drivers finish, the host can select **Rematch**. Pressing Escape during play ends the race for both drivers.

The exchange performs [WebRTC signaling](https://webrtc.org/getting-started/peer-connections) on a static website. The browser uses [Cloudflare's free STUN endpoint](https://developers.cloudflare.com/realtime/turn/faq/) to find possible routes. Once connected, the browsers exchange race data on an [encrypted WebRTC data channel](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels). No microphone or camera access is requested.

Share codes only with the intended opponent. They contain temporary connection details and may include IP addresses. The part of an invite link [after the hash](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment) stays out of the HTTP request to the website, but anyone with the link can read it. A messaging app or browser may keep a copy. The game does not send a player's saved lap history.

Some networks block direct connections even after the exchange. If a fresh invite fails, try another network or the LAN option below. Routing traffic between two restrictive networks can require a [TURN relay](https://developers.cloudflare.com/realtime/turn/). This build uses no TURN account, paid network service or permanent signaling server.

## Play on one trusted local network

1. From the game folder on one computer with Node.js installed, run `npm run lobby`. The server uses Node's built-in modules. The equivalent command is `node lobby-server.mjs --lan`.
2. Both players open the same private-network address printed by the command. The address beginning with `127.0.0.1` works only on the computer running the server.
3. The host creates a lobby. The guest enters the host's eight-character room code. Here the server pairs them directly and there is no return code.
4. Keep the server running during play. Press Ctrl+C to stop it. For two browser windows on just this computer, use `node lobby-server.mjs` without `--lan`.

The default port is 8086. Set the `PORT` environment variable to use another port. The LAN server serves the game to devices on the local network over plain HTTP. Other people on that network can fetch the game files. Only run it on a trusted network and follow the asset terms in [CREDITS.md](CREDITS.md). Guest Wi-Fi that isolates devices can prevent LAN play. Browser storage is separate for each website and port.

## How timing and verification work

Each player simulates their own car. A ready exchange estimates the difference between the two monotonic clocks and schedules one shared start four seconds ahead. Each side sends positions, steering, speed and lap data about 20 times per second. A finish bypasses this rate limit. Race IDs and sequence numbers keep packets from older races out of a rematch. Both drivers must finish before the host can start another race. Results depend on the two browsers' simulations and are suitable for friendly competition.

Run `npm test` for the protocol checks. With an existing Playwright harness, pass two fresh pages at the same game URL to either test in [tests/multiplayer.mjs](tests/multiplayer.mjs). Run once against the ordinary static game and once against the LAN server.

- `networkTest(host, guest)` covers room setup, invalid or reused replies, the two-player limit on LAN, countdown, bidirectional telemetry, finish status, rematch and departure. Use separate browsers on the same machine for the clock-skew assertion.
- `raceMenuTest(host, guest, {fullLap:true})` drives two cars through the actual garage, lobby, race and rematch. Omit the options for a shorter UI check that moves the cars to the timing line after the first straight. Use fresh contexts so these tests leave no times in a player's profile.

Two local browser processes can verify these exchanges but cannot establish reachability across every combination of routers and firewalls.
