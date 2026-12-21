# Velocity accounts and world laps

## Try it locally

Use Node 24 with its built-in SQLite module. From the repository root, run `npm run online` and open [the loopback game](http://127.0.0.1:8087/). The server runs the real Worker handler with an in-memory SQLite adapter and both SQL migrations. It creates no persistent database. Use throwaway names and unique test passwords. Closing the server discards the online data. Browser records follow the normal origin-specific storage rules. For separate players, use isolated browser contexts.

1. Open **Sign in → Create account**. Choose a public username and a password of 15–128 characters. Your profile shows synced solo laps, clean laps, distinct tracks and distinct cars. Renaming changes the sign-in name and the name on previous results. The old spelling becomes available to others. There is no email collection, password reset or account recovery.
2. Select a car, course and settings. Drive across the start line in solo mode. Check the timer for eligibility and the reason a lap stops qualifying. The local timer, ghost and personal ranking work independently of the service.
3. Open **Lap times → World leaderboard**. The filters start with your driving setup. Change any filter to browse another board without altering the car. The board shows up to 20 drivers, one best each. Equal times share rank. Signed-in players see their personal and clean bests for this setup and their rank even outside the top 20.
4. Sign out for local-only play. **Guest** lets you set a separate multiplayer name and picture. Clear the field and save to use the original seat and car presentation. Static builds and the private LAN server offer this guest profile without collecting passwords.

## What counts

**Personal.** The existing local top ten, ghost and run data stay in their original browser keys. Accounts on a shared browser can see the same local records. No old times or ghosts are uploaded. A full forward lap can count despite grass, sand, kerbs or collisions. The existing three-metre backtracking rule still voids both results. The server keeps a separate private personal best for each stable setup, including otherwise valid laps that fail the world rules.

**World.** A lap has to stay clean from line to line. The car center and all four wheel-center ground projections are checked at 120 Hz. On the five paved tracks the simulator must report asphalt. This includes asphalt shoulders and paved drainage areas and excludes raised kerbs, grass and sand traps. Any physical collision with a barrier, solid obstacle or another vehicle disqualifies the lap, even a silent scrape with damage disabled. Current timed courses have solid barriers. Traffic and block obstacles are in untimed city touring, and opponents are in unranked races. Non-solid scenery and ghosts have no collision signal. The crossing sample is shared with the following lap. The untimed approach is excluded.

**Stages.** Red Mesa uses packed dirt and Kelo Forest uses snow. The road extends between the two inside wall faces in [stage-road.js](stage-road.js). The game checks the native surface, lateral limit and side of the actual edge segment for each sample, including the projected path over jumps. A matching material outside the road fails. The narrower half-width in [stages.js](stages.js) guides the driving line. These are discrete point and collision-hull tests. They cannot certify every millimetre of tire tread or the path between physics ticks.

**Comparison.** The shared [rules](lap-conditions.js) key uses version, timed track ID, car ID, weather, traction control, ABS, countersteer assist, automatic/manual transmission, damage and driving line. Phone steering forces automatic. Camera, graphics, paint, audio, controller sensitivity, ghost and pace displays are outside the key. Changing a ranked setting, even temporarily, keeps that lap local. Guest laps, races, drift, untimed city touring, restarts and old replays cannot submit through the game. Bump the rules version in both releases for incompatible physics or course changes.

## Trust and moderation

The browser sends the setup at the timing line, then simulation ticks and eligibility flags. D1 stores a server-issued start bound to a session and setup. A transaction updates the minima and counts and consumes the start once. Requests require a live session, matching setup, integer tick count, an average at most 120 m/s, and plausible elapsed time with five seconds of latency tolerance. Starts expire after one hour of wall time, including pauses. Network failures leave browser play intact. A lost response can mean the server saved a lap even though the client reports a sync failure. Refresh to check. There is no background upload queue.

**Client-reported times can be forged.** A modified game can lie about its settings, race mode, route, contacts or clock. The server does not replay physics or receive ghost frames. Use these boards for informal comparison. Competition with prizes would need independent verification such as authoritative simulation and a dispute process.

The shared [name policy](driver-profile.js) normalizes NFKC, trims, permits 3–20 ASCII letters, digits, underscores and hyphens with at least three alphanumerics, and checks common English slurs and variants including substitutions, repetition and split words. Registration and profile updates enforce this on the Worker. The host and each receiving peer validate lobby data. Unsupported values fall back to seat and car labels. The list can miss abuse or reject innocent names, and the character policy excludes many languages. Add reporting, human review and an appeal process before a large rollout. Pictures are eight built-in emoji. Only an integer travels over the network. There are no file uploads, remote image URLs or photo storage, and artwork varies by device.

Names and pictures in peer rooms are self-reported, even for signed-in players. They are shared when entering a room, including by invitation. Seat numbers remain the authority for routing. Guests can imitate a name. The phone roster retains seat, car and paint only. Passwords, sessions, profile stats and account IDs never belong in room packets.

## Production

[Create an account or sign in](https://hope028.github.io/driving-game/#profile) and [browse world laps](https://hope028.github.io/driving-game/#world) in the GitHub Pages game. Continue past the steering-wheel prompt to open the requested panel. The [Cloudflare game](https://velocity-records.yaypasha.workers.dev/) uses the same accounts and online records. Sign-in sessions, guest names, local records and settings are separate on each site.

Only the public garage embeds the Worker’s `/account` form. The [frame](account-frame.js) owns password entry, registration, login and all same-origin API requests. The [garage](pages-account.js) and frame check each other’s origin and window before exchanging messages. The garage can request session details, profile edits, logout, board reads and lap sync. Passwords and session tokens stay inside the account origin. The dedicated game and controller still disallow framing.

The [production entry point](online/production.js) routes the API and the oversized Raptor model. The remaining game files are Worker static assets. [The build](online/build-assets.mjs) uses the LAN server's public file list, enables the account page, generates the security headers and splits only the original Raptor GLB into two transport pieces under the [per-file limit](https://developers.cloudflare.com/workers/platform/limits/). The Worker streams both pieces back as one unchanged model. The account site permits no third-party analytics scripts. It does allow multiplayer and wheel signaling over the game's existing WebSocket services.

### Releasing an update

Pushing main updates GitHub Pages only. Update the Cloudflare game separately from the same revision. Use existing authorized access. Keep the project token blank and all private configuration and generated assets out of Git.

1. Use the ignored `online/wrangler.local.jsonc` with [the template](online/wrangler.example.jsonc) as a reference. Set the exact HTTPS origin without a trailing slash and the existing D1 database identifier. Production uses Worker and D1 name `velocity-records`, binding `DB`. Use a separate database and origin for staging. Keep Node compatibility enabled and budget for scrypt. The configured per-request CPU cap is 1,000 ms. The [free CPU allowance](https://developers.cloudflare.com/workers/platform/limits/) is too small to rely on for this workload.
2. Run `node online/build-assets.mjs` from the project root, then the checks below including the production asset option. Run `wrangler deploy --dry-run --config online/wrangler.local.jsonc` and inspect bindings and the public asset set.
3. Review pending migrations and backups before applying any schema changes. Use `wrangler d1 migrations apply DB --remote --config online/wrangler.local.jsonc` for approved migrations. The initial deployment uses [0001-auth.sql](online/0001-auth.sql) and [0002-laps.sql](online/0002-laps.sql).
4. Publish with `wrangler deploy --config online/wrangler.local.jsonc`. Verify the page, security headers, anonymous session, board, origin rejection and static models. Use isolated test accounts only in local fixtures. Never put cookies, request bodies or personal details in diagnostics.

The edge rate limiter allows 120 API requests per minute per IP per location. D1 also limits authentication attempts and player writes. Monitor abuse, costs, CPU and database use. Define retention, deletion, backups, name reclamation and abuse-response procedures. There is no built-in administrative console, MFA, password change or self-service account deletion.

The Worker uses salted [scrypt](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt) with N=16384, r=8 and p=5. It stores only digests of random 256-bit session tokens. Seven-day sessions use host-only Secure, HttpOnly cookies and server-side expiry. The dedicated game uses SameSite=Lax. The embedded form uses a separate SameSite=None, Partitioned cookie. When the browser blocks embedded cookies, the frame keeps a temporary token in memory for up to two hours. Reloading ends that browser session. Login rotates the current session and logout revokes it.

The API requires same-origin JSON POSTs with an explicit header and checks the configured origin. The HTTP development cookie is separate and limited to loopback by the server. Cookies can span ports on the same host, so use isolated test profiles. Player records persist until removed by the operator. Expired sessions, rate buckets and unused starts are cleaned opportunistically on subsequent activity.

## Checks

- `npm test` runs the Node suite including isolated SQLite, moderation, lobby protocol, timing, surface, API and client lifecycle tests.
- `node --test tests/online-worker.mjs` uses an existing Miniflare installation with local D1 and outbound requests disabled.
- `node tests/online-browser.mjs` uses an existing Playwright installation and Chrome. It acquires the shared Chrome lock and runs fresh contexts on loopback with external game requests blocked. It advances a real solo simulation and adjusts only the disposable database clock fixture. After a fresh asset build, add `--production-assets` to test the packaged page with its generated content security policy on loopback. Add `--combined` for a mocked public game visit and a two-driver race using a separate loopback lobby. This also checks private panels, city starts, opt-out, driver labels and coasting. Run when the machine is available for WebGL checks.
