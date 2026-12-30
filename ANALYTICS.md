# Velocity analytics

## What ships

The [public game](https://hope028.github.io/driving-game/) loads the optional [analytics controller](analytics.js) after page load. The game never waits for it. **Driving settings → Game analytics** controls both services. The existing `velocity.analytics` preference uses `allow` or `decline`. No saved choice means on. A saved decline skips both external scripts and SDK storage. The setting also follows changes in other tabs and restores from the back-forward cache.

Only the public GitHub Pages game root and its `index.html` qualify. The controller accepts an empty query, the README Play link’s exact `?v=ipad1` or the invite versions `?v=lobby1` and `?v=frames3`. It waits for a multiplayer invite to be consumed and skips fragments, URL credentials, all other queries and incoming referrers with a path or query. This can undercount visits. Do not extend the allowlist to the account host, private API, controller or previews.

## PostHog configuration

The intended destination is **Velocity, US Cloud, project 832700**. The numeric ID is for checking the project in PostHog. It is never used as the token.

The only deployment values are in the `setupAnalytics` call near the bottom of [index.html](index.html). The checked-in values are

```js
posthogHost: 'https://us.i.posthog.com',
posthogToken: ''
```

An empty token leaves GA4 alone. After approval and testing, put only the Velocity project's **public write-only project token** (`phc_` prefix) in the empty string. Never put a personal key, project secret or account credential in this site. Anyone can inspect a configured token and submit events, so counts are estimates. The controller rejects other hosts and token prefixes.

This static site uses the [official PostHog browser SDK](https://posthog.com/docs/libraries/js), `posthog-js` 1.467.2. No npm installation or build step is required. [analytics.js](analytics.js) appends an asynchronous, anonymous, no-referrer script from [PostHog's pinned US CDN](https://us-assets.i.posthog.com/static/1.467.2/array.js) only when configured and allowed. It rechecks the preference on load before calling `window.posthog.init`. The core script uses the SHA-384 value from the [release manifest](https://us-assets.i.posthog.com/static/1.467.2/integrity.json). The SDK can request project configuration and versioned extensions. [Extension integrity checks](https://posthog.com/docs/libraries/js/security) are required.

### Diagnosing zero events

Check the HTML returned by the [public game](https://hope028.github.io/driving-game/) for the `publicAnalytics` script. GitHub Pages serves these values directly. A blank token skips the SDK request, initialization and every PostHog event, including the [automatic pageview](https://posthog.com/docs/product-analytics/autocapture). Passing the mocked tests does not verify the deployed token or ingestion.

The [Installation Health](https://us.posthog.com/project/832700/web/health) authorized URLs check concerns filters. The public origin is `https://hope028.github.io` and the game path is `/driving-game/`. A passing [reverse proxy](https://posthog.com/docs/advanced/proxy) check cannot establish delivery. This client targets US Cloud directly.

After an approved release, verify the SDK and event requests on a clean direct visit with analytics allowed, then confirm a matching `$pageview` in Velocity. Separately verify a saved decline makes neither provider request. The LAN and account builds strip the public script and its configuration.

## Enabled when configured

Pages with an enabled `velocity-online` meta tag skip both providers even on the public host. Otherwise the shared switch governs the features below. There are no project changes in this implementation. An empty project has no experiments or surveys to show.

| Feature | Data and behavior |
| --- | --- |
| GA4 | Existing stream, one standard page view per eligible load. Fixed public URL and title, empty referrer, session cookies on the game path, ad consent denied, signals and ad personalization disabled. Google can generate [automatic events](https://support.google.com/analytics/answer/9234069). Keep Enhanced Measurement, form tracking and user-provided data collection off in the stream. |
| PostHog product analytics | Automatic page view and leave, plus one `game_started` on the first real drive per page, including a city tour. The start signal carries no game data. Warm-up, reset, replay and resume do not trigger it. Use a Trends insight for unique users of `game_started` over the desired period. Counts represent browsers. Shared devices, multiple devices, cleared storage, blockers and opt-outs affect the estimate. It does not measure live concurrency. |
| PostHog IDs and transport | The SDK manages random browser, session and window IDs using browser storage. No game account association or person profiles. The [event filter](visit-privacy.js) allows the project token, event name, SDK UUIDs, timestamps, fixed game URL, path and title, numeric screen and viewport sizes and page duration. It requests no GeoIP enrichment. The SDK adds protocol metadata. Requests also expose network IP, browser headers and origin. |
| [Autocapture](https://posthog.com/docs/product-analytics/autocapture) | Permitted when enabled in the project. Only clicks on the listed garage buttons for driving, modes, car, track, weather and wheel setup qualify. Only a button tag, numeric position and an approved ID if available survive filtering. Text, free-form attributes, form events, values and clipboard capture are excluded. |
| [Session replay](https://posthog.com/docs/session-replay/privacy) | Permitted when enabled and sampled in the project. Replay sends encoded DOM snapshots, changes, timing and pointer activity with session and window IDs. Text, inputs and source attributes are masked. Account, leaderboards, lobby, pairing, settings, forms, HUD, game replay and canvas are blocked. Replay shows a limited menu reconstruction and cannot reproduce the 3D drive. |
| [Heatmaps](https://posthog.com/docs/toolbar/heatmaps) and repeated clicks | Heatmaps and rage clicks are enabled. The SDK observes pointers locally. Velocity rebuilds each heatmap under the fixed game URL, keeping only click coordinates and a fixed-position bit that match trusted clicks on public garage buttons. It drops movements, dead clicks and private interactions. The separate rage-click event uses the same masked button format as autocapture. |
| [Web Vitals](https://posthog.com/docs/web-analytics/web-vitals) | Only numeric CLS, FCP, INP and LCP measurements, with no element attribution, selectors, resource URLs or network timing. These measure the web page, not frame rate. |
| [Error tracking](https://posthog.com/docs/error-tracking/capture) | Unhandled errors and promise rejections are enabled. Only a known exception class and a fixed generic message survive filtering. Unknown classes become `Error`. This groups failures broadly and loses source-level diagnostics. No exception messages, stacks, console arguments or request context are forwarded. |
| [Feature flags and experiments](https://posthog.com/docs/experiments) | Anonymous SDK flag evaluation and code-based experiments are enabled. Flag requests can include SDK IDs, evaluation context and browser metadata. Exposure events retain a public flag key, validated variant and optional request UUID. No account identity, flag payload, targeting rules or person properties are copied into these events. |
| [API surveys](https://posthog.com/docs/surveys/implementing-custom-surveys) | The SDK can request matching survey definitions. The settings panel offers a single optional rating when an eligible survey exists. Show, skip and send events carry the survey UUID and optional iteration. A response also includes a question UUID, submission UUID, completion flag and a score from 1 to 5. |

### Project-dependent features

- [Local UI code](visit-features.js) reads `velocity-drive-label` when the flag is available. The `control` variant keeps **Drive** and `test` uses **Start**. Opt-out restores **Drive**. A future experiment can use the standard `$feature_flag_called` exposure and `game_started` conversion. The event filter supports public `velocity-` keys with lowercase letters, digits and hyphens, and boolean, `control`, `test`, `variant-a` or `variant-b` responses. The game does not render arbitrary flag payloads.
- **Rate Velocity** requires an active matching API survey with a single five-point rating question reading exactly “How would you rate Velocity?”. The prompt and six choices including **Skip** are local. Remote survey HTML, automatic popovers and free-text answers are unavailable. Local event names are mapped to the standard survey names in the event filter to avoid implicit survey person updates. A survey can appear again on a later visit.
- The SDK may fetch and cache flag results, project configuration, surveys and versioned extensions separately from event traffic. Evaluations and triggered features can depend on remote project settings, support for anonymous users, content blockers and SDK compatibility.

### Unavailable by design

Visual experiments that can rewrite arbitrary DOM, site apps, chat, person profiles, identification, automatic survey display, unrestricted form or clipboard tracking, standalone dead-click reports and raw pointer trails are off. Console logs, raw error details, request bodies and headers, network timings, frame and canvas recording stay off. No game account or lobby details are supplied to the SDK. The dedicated account host runs neither tag.

Ordinary events are rebuilt from an allowlist. Replay uses the recorder's own masking before encoding. The event filter cannot audit encoded replay content, SDK configuration requests or the behavior of third-party scripts. Keep new identity, avatar, pairing and private panels under `.ph-no-capture` or `[data-private]`. Review new DOM surfaces, URL formats and SDK upgrades before release.

On withdrawal, Velocity sets Google's [measurement disable flag](https://developers.google.com/tag-platform/security/guides/privacy), attempts to expire its scoped cookies, drops pending starts, closes the PostHog filter and aborts the SDK's fetch requests. It stops recording, opts out, disables persistence and autocapture, shuts down the client and removes the two project-specific window keys. SDK opt-out markers may remain. A temporary private URL suspends analytics without writing a permanent opt-out. Already delivered data cannot be recalled. If preference storage fails, a reload may restore the default.

The SDK can retry failed requests after the event filter has run. Velocity disables beacon transport and gives each active client its own abort signal. Re-enabling reuses the script with a fresh client so that a retired retry queue never receives the new signal. The first drive and automatic pageview still count at most once per page. A default visit respects an existing SDK opt-out.

## Verification before activation

1. Run `node --test tests/analytics.test.js` for mocked lifecycle, event and privacy checks.
2. With the shared browser lock and a disposable browser profile, run [analyticsTest(page)](tests/analytics.mjs). It intercepts requests, uses a fake token in memory and substitutes both scripts.
3. Run the [real SDK test](tests/analytics-sdk.mjs) below. Mocks alone cannot verify encoded replay, browser storage or SDK retries.
4. Confirm project recording, retention and masking settings, GA4 stream settings and the site's privacy notice before activating the public token.

### Offline SDK test

Use existing Playwright and Chrome. Supply a local directory with the approved 1.467.2 release files `integrity.json`, `array.js`, `lazy-recorder.js`, `web-vitals.js` and `dead-clicks-autocapture.js` from the [US CDN](https://us-assets.i.posthog.com/static/1.467.2/integrity.json). Keep these temporary files outside the repository. The test downloads nothing.

```sh
node tests/analytics-sdk.mjs /path/to/approved-sdk-files
```

The test verifies the integrity pins and runs a disposable browser under the shared Chrome lock. It uses a fake project token and enables PostHog's automated-browser test option only in the intercepted fixture. The game engine and GA4 are stubbed. All network responses come from local files or synthetic fixtures.

The test decodes event bodies, full DOM snapshots and compressed changes. It checks private markers in forms, driver details, lobby, pairing, leaderboards, controls, URLs, console and network data with replay off and simulated on. It exercises delayed SDK arrival, cross-tab withdrawal, reload, failed requests and immediate re-enabling. Re-run these checks for every SDK or privacy change. They do not establish live delivery or cover future project settings.
