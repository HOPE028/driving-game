# Velocity analytics

## What ships

The [public game](https://hope028.github.io/driving-game/) loads the optional [analytics controller](analytics.js) after page load. The game never waits for it. **Driving settings → Game analytics** controls both services. The existing `velocity.analytics` preference uses `allow` or `decline`. No saved choice means on. A saved decline skips both external scripts and SDK storage. The setting also follows changes in other tabs and restores from the back-forward cache.

Only the public GitHub Pages game root and its `index.html` qualify. The controller waits for a multiplayer invite to be consumed. It skips fragments, URL credentials, queries other than the exact `?v=lobby1` or legacy `?v=frames3` invite versions and incoming referrers with a path or query. This can undercount visits. Do not extend the allowlist to the account host, private API, controller or previews.

## PostHog configuration

The intended destination is **Velocity, US Cloud, project 832700**. The numeric ID is for checking the project in PostHog. It is never used as the token.

The only deployment values are in the `setupAnalytics` call near the bottom of [index.html](index.html). The checked-in values are

```js
posthogHost: 'https://us.i.posthog.com',
posthogToken: ''
```

An empty token leaves GA4 alone. After approval and testing, put only the Velocity project's **public write-only project token** (`phc_` prefix) in the empty string. Never put a personal key, project secret or account credential in this site. Anyone can inspect a configured token and submit events, so counts are estimates. The controller rejects other hosts and token prefixes.

This static site uses the [official PostHog browser SDK](https://posthog.com/docs/libraries/js), `posthog-js` 1.467.2. No npm installation or build step is required. [analytics.js](analytics.js) appends an asynchronous, anonymous, no-referrer script from [PostHog's pinned US CDN](https://us-assets.i.posthog.com/static/1.467.2/array.js) only when configured and allowed. It rechecks the preference on load before calling `window.posthog.init`. The SDK can request project configuration and versioned recorder code. [Extension integrity checks](https://posthog.com/docs/libraries/js/security) are required. The core URL is version-pinned but has no locally verified integrity hash.

## Measurements and boundaries

| Feature | Data and behavior |
| --- | --- |
| GA4 | Existing stream, one standard page view per eligible load. Fixed public URL and title, empty referrer, session cookies on the game path, ad consent denied, signals and ad personalization disabled. Google can generate [automatic events](https://support.google.com/analytics/answer/9234069). Keep Enhanced Measurement, form tracking and user-provided data collection off in the stream. |
| PostHog product analytics | Automatic page view and leave, plus one `game_started` on the first real drive per page, including a city tour. The start signal carries no game data. Warm-up, reset, replay and resume do not trigger it. Use a Trends insight for unique users of `game_started` over the desired period. Counts represent browsers. Shared devices, multiple devices, cleared storage, blockers and opt-outs affect the estimate. It does not measure live concurrency. |
| PostHog IDs and transport | The SDK manages random browser, session and window IDs using browser storage. No game account association or person profiles. The [event filter](visit-privacy.js) allows the project token, event name, SDK UUIDs, timestamps, fixed game URL, path and title, numeric screen and viewport sizes and page duration. It requests no GeoIP enrichment. The SDK adds protocol metadata. Requests also expose network IP, browser headers and origin. |
| [Autocapture](https://posthog.com/docs/product-analytics/autocapture) | Permitted when enabled in the project. Only clicks on the listed garage buttons for driving, modes, car, track, weather and wheel setup qualify. Only a button tag, numeric position and an approved ID if available survive filtering. Text, free-form attributes, form events, values and clipboard capture are excluded. |
| [Session replay](https://posthog.com/docs/session-replay/privacy) | Permitted when enabled and sampled in the project. Replay sends encoded DOM snapshots, changes, timing and pointer activity with session and window IDs. Text, inputs and source attributes are masked. Account, leaderboards, lobby, pairing, settings, forms, HUD, game replay and canvas are blocked. Replay shows a limited menu reconstruction and cannot reproduce the 3D drive. |
| Other SDK features | Remote project configuration is allowed. Feature flag evaluation, web experiments, conversations, surveys, site apps, error capture, heatmaps, rage/dead clicks, performance collection, console recording, network headers and bodies, and cross-origin frame recording are disabled. There is no manual Capture API client, identify call, gameplay telemetry or login API instrumentation. |

Ordinary events are rebuilt from an allowlist. Replay uses the recorder's own masking before encoding. The event filter cannot audit encoded replay content, SDK configuration requests or the behavior of third-party scripts. Keep new identity, avatar, pairing and private panels under `.ph-no-capture` or `[data-private]`. Review new DOM surfaces, URL formats and SDK upgrades before release.

On withdrawal, Velocity sets Google's [measurement disable flag](https://developers.google.com/tag-platform/security/guides/privacy), attempts to expire its scoped cookies, drops pending game starts, closes the PostHog event filter, stops recording, opts out and disables SDK persistence and autocapture. Re-enabling reuses loaded scripts. Already sent or in-flight data cannot be recalled. SDK opt-out markers may remain. If preference storage fails, a reload may restore the default.

## Verification before activation

1. Run `node --test tests/analytics.test.js` for mocked lifecycle, event and privacy checks.
2. With the shared browser lock and a disposable browser profile, run [analyticsTest(page)](tests/analytics.mjs). It intercepts requests, uses a fake token in memory and substitutes both scripts.
3. Before enabling live collection, separately verify the approved pinned SDK with all outbound requests intercepted, including remote config and recorder assets. Inspect decoded event and replay batches with synthetic secret and username markers in forms, lobby, pairing, profile, leaderboard, URLs and referrers. Check for residual requests and storage after opt-out, including queued retries, delayed scripts, tab changes and reloads. Mocks alone cannot verify these behaviors.
4. Confirm project recording, retention and masking settings, GA4 stream settings and the site's privacy notice before activating the public token.
