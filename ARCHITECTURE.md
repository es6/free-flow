# Free Flow · Architecture proposal for 1.0

**Agreed for 1.0.** One monorepo, React and TypeScript for the web app, PostgreSQL for durable data, and an independent Free Flow application with selective Jellyfin reuse. One backend process on the host supervises FFmpeg child processes. Keep temporary video in a bounded working directory with automatic expiry. Plan for up to 50 invited accounts. Concurrent playback capacity requires separate measurement.

**Backend decision.** The [local web preview](README.md) requests a playback plan from an Axum and Tokio service in `apps/server`. Vite serves generated media. Progress stays in browser storage until we implement authenticated profiles and PostgreSQL with SQLx. See [playback checks](experiments/playback-check.mjs), [the progress model](experiments/progress-model.mjs) and [test methodology](RESEARCH.md).

The first milestone is a complete viewing session across two browsers, including synchronized captions and resume.

## Why this stack

| Decision | What buys its place | When to change |
|---|---|---|
| React, strict TypeScript, Vite, React Router, CSS Modules and shared design tokens | A private app has little need for search engine indexing. [Vite's static build](https://vite.dev/guide/build) can ship from the API on one origin. CSS variables keep typography, focus, spacing, motion and layering consistent | Consider Next.js if public, server-rendered pages become important. Avoid a second set of server routes for the same domain |
| Rust with [Axum](https://docs.rs/axum/latest/axum/) and Tokio | Typed playback decisions, explicit errors and practice with ownership and concurrency. One Cargo package with a library and a thin executable. Model mutually exclusive states with enums and handle them [exhaustively](https://doc.rust-lang.org/book/ch06-02-match.html) | Split the package only when a component needs independent deployment or reuse |
| Local PostgreSQL with versioned SQL migrations | Practice writing SQL, constraints, transactions and operating one relational service. Use [SQLx](https://docs.rs/sqlx/latest/sqlx/macro.query.html) to check static queries against a migrated test schema | Revisit hosting if uptime requirements exceed the desktop's availability |
| HTML video, native HLS where supported, [hls.js](https://github.com/video-dev/hls.js) where needed, WebVTT text tracks | Build custom controls while keeping media timing and buffering close to browser primitives. Start with progressive MP4. Add HLS for adaptive delivery and conversion | Re-evaluate Shaka if DASH becomes a real requirement. Validate HDR and audio on each target device |
| A bounded in-process queue with durable rows only for resumable work | One deployment to start and recover. Avoid Redis or a separate job server while the work fits inside one host | Split a worker when measured contention, trust boundaries or independent scaling justify it |

### Why these choices fit this project

The primary engineering goals are reliable family viewing and learning to review production-quality changes. We chose Rust for practice with explicit ownership, error handling and concurrency. We accept a steeper learning curve than Go, especially for asynchronous work. Video quality and throughput still depend heavily on FFmpeg, the GPU and the network.

A concrete Rust lesson is cancellation. When the user leaves a title, dropping the Rust handle alone can leave FFmpeg running. [Tokio's process documentation](https://docs.rs/tokio/latest/tokio/process/struct.Command.html#method.kill_on_drop) explains the default. Make one task responsible for the job, cancellation, termination, waiting for exit and releasing the cache reservation. Test cancellation with a real child. The compiler cannot decide when a film is no longer wanted.

**Cancellation test.** Have one viewer start a conversion, leave during startup and immediately select a different edition. Delay the old job's completion until the new job starts. Verify that the old result cannot replace the new session, its child exits, its files are reclaimed and its GPU slot is released exactly once. Capture the trace, process count and disk usage before and after. The reviewer should be able to predict the failure and explain the fix without asking an agent.

**Reference implementations.** [Axum's SQLx example](https://github.com/tokio-rs/axum/blob/main/examples/sqlx-postgres/src/main.rs) demonstrates the HTTP, runtime and PostgreSQL combination. [Windmill](https://github.com/windmill-labs/windmill/blob/main/backend/Cargo.toml) uses those components in a much larger backend. Borrow patterns that solve a concrete problem here. Its workspace size and dependency patches are specific to that project.

**Styles.** Design tokens are shared named values for color, type, spacing and motion. [Tailwind theme variables](https://tailwindcss.com/docs/theme) can express them too. Prefer [CSS Modules](https://vite.dev/guide/features#css-modules) here so player overlays, focus states, reduced motion and fullscreen layout can be reviewed together next to the component. Tailwind's strengths are quick composition and consistent utility scales. Both approaches require design review. Avoid two complete styling systems.

**Cache ownership.** Keep small, replaceable results like metadata and recent probe evidence in bounded API memory. Deduplicate concurrent checks for the same authorized key. Limit entries by size and time, scope them by identity and entitlement where needed, and recheck permissions on every access. Losing a cache entry must cause at most a fresh lookup. Persist accounts, progress and reviewed caption mappings in SQL. Keep temporary video on disk. A [shared Redis cache](https://redis.io/docs/latest/develop/use-cases/cache-aside/) becomes relevant when separate processes must coordinate or repeated upstream calls become a measured bottleneck. An in-memory job queue and a lookup cache serve different purposes.

### Player controls and state ownership

Keep the HTML video element as the authority for position, buffering, playback rate and timed cues. The preview uses its native controls. Build the branded timeline, chapter navigation, caption and audio menus around that same element. Keep native controls available until keyboard, touch, focus, fullscreen and caption behavior work on the target devices.

The player and details dialog share a local reducer. Play and Retry start a fresh attempt. Back cancels the lookup, returns delivery to idle and restores title focus. Reject results from older attempts even if both lookups are in the same phase. Metadata identifies a selected source. Verify actual playback separately with advancing media time. A failed source candidate during selection and a fatal error on the video after selection require different handling.

Keep controls local and playback ticks out of application-wide state. Store navigable filters in the URL. As the catalog grows, let a query cache own reusable server data and PostgreSQL own durable profile progress.

Revisit Redux Toolkit if independent screens need to coordinate frequent client-side changes, such as editing the same queue from a mini-player and a queue manager with undo. Try a feature reducer first if the only issue is complex transitions within one feature.

**Shared UI.** The title, playback details and retry screens use the same button and heading components. CSS custom properties define shared colors, typography, focus treatment and control sizes. Keep layout and artwork in the screen’s CSS Module. Choose the heading level for the document outline and its appearance separately. Ordinary buttons default to `type="button"`. The close control explicitly submits the native dialog form so the browser can restore focus to its opener.

**Startup timing.** Play and Retry start the clock before lookup and source fallback. A video frame callback supplies the first playing frame's presentation timestamp. A later frame must advance in media time to confirm it. Skip still frames while paused or seeking to the requested position. A manual seek, pause, tab visibility change or completion before confirmation makes the timing unavailable. A failure after a confirmed start belongs to interruption tracking.

Keep only the latest attempt in memory. Back marks a pending attempt abandoned and removes the startup row from the dialog. No timing data leaves the browser. These local observations cannot establish a service-wide success rate.

**Buffering after startup.** Count waits only after a confirmed start. A network slowdown may leave plenty of frames buffered. Use the video element's `waiting` event to open a single interval and `playing` to close it. Count each interval once. A pause, seek, error or end closes an active interval at that boundary. Ignore further waits until `playing`, including any delay while resuming. Show total and longest completed waits separately from the current buffering state.

**Interrupted playback.** Let the browser handle ordinary waits. After playback advances, a network error on the video can trigger one automatic retry of the selected source. Keep the original startup measurement, close any open wait and resume at the interrupted position or pending seek target. Give playback five seconds to advance. If recovery fails, show the interruption screen. Back cancels recovery.

Each retry consumes one of two slots for five minutes of elapsed time, even if it succeeds. Pausing lets time pass. Seeking changes only the media position. Starting again from the title resets the budget. The video element reports a network error without a reliable HTTP status, so even a permanent failure may cost one retry.

**Next frontend steps.** Verify the edition, media timeline and English cue timing before switching sources automatically. The preview currently supplies one playable source and a deliberately broken first choice. Keep custom transport controls for a separate accessibility and design review.

### Backend and repository are separate decisions

One proposed repository lets one change update an API response, generated client, screen and acceptance test together. Build the web and API projects independently. Generate TypeScript from the API's OpenAPI document and check for drift in CI. Do not expose database entities as wire contracts. Split repositories for different owners, access rights or independent releases. In that case publish a versioned contract and run old-client compatibility tests before changing the server.

### What the database actually does

Even 50 simultaneous viewers sending a progress update every 15 seconds would average about 3.3 such writes per second. Updates can arrive in bursts. This estimate says little about actual video capacity. [SQLite](https://sqlite.org/whentouse.html) is credible here. PostgreSQL wins for this plan because learning concurrent SQL, migrations and recovery is an explicit goal.

[PostgreSQL is free to self-host](https://www.postgresql.org/about/licence/). It adds a service to start and patch, database roles, credentials, a connection pool, local test setup, [backups](https://www.postgresql.org/docs/current/app-pgdump.html), restore drills and [major upgrades](https://www.postgresql.org/docs/current/upgrading.html). Keep it local and outside synced folders, with a limited runtime role. Keep transactions short. Never hold a pool connection for an entire stream. Never put video bytes in SQL. If the database is unavailable, fail closed on new protected requests and show a clear retry state.

| Data | Identity and invariant |
|---|---|
| Accounts, profiles and sessions | One invited account per person. Authorize every profile read, playback token, playlist, segment and subtitle request. Separate admin privileges |
| Titles, episodes and editions | Catalog IDs identify a work. A stable file identity plus edition, timeline and selected audio identify a playback match. Expiring URLs are never primary keys |
| Watchlist and progress | Unique per profile and item. Save edition too. Reject stale session updates by generation and sequence. Accept an intentional backward seek |
| Caption matches | Key by edition fingerprint, audio track, subtitle revision and timing transform. Store provenance and review evidence. Keep personal offsets separate from shared corrections |
| Playback attempts | Short-lived outcome and timings, no raw URLs. Evict old records. Separate operational data from watch history |

### Worked example · delayed progress after a rewind

Assume the newest playback session for a profile and episode owns its resume point. A phone has an update in flight when a TV takes over. The TV sends position 120 seconds, then rewinds to 30. The stored position is allowed to decrease. The order of viewer intent must never move backward.

Run `node experiments/progress-model.mjs`. The [model](experiments/progress-model.mjs) enumerates 30 event orderings given the pending phone write and two TV requests. Checking the session at write time but checking sequence only on the earlier read failed 10 orderings. The atomic comparison passed all 30. These counts describe the finite scenario, never a production failure probability.

For an existing row, a proposed PostgreSQL write after authenticating and authorizing the session is

~~~sql
UPDATE playback_progress
SET position_ms = $1, last_sequence = $2
WHERE profile_id = $3 AND item_id = $4
  AND active_session_id = $5 AND last_sequence < $2
RETURNING position_ms;
~~~

The server assigns the active session on takeover, with a fresh sequence baseline. The player numbers updates when the user acts and keeps that number on retry. The session and profile must come from validated context. A zero-row update may be stale, duplicated or missing. Never blindly insert or overwrite in response. [PostgreSQL at Read Committed](https://www.postgresql.org/docs/current/transaction-iso.html) rechecks the predicate after waiting for a concurrent writer on the row. Test the SQL with real independent connections, including simultaneous takeover and retries. The model assumes takeover has already happened and does not execute the SQL.

## Application boundaries

~~~text
Browser    React UI, player, accessibility, per-device capabilities
   │       same-origin API with authenticated sessions
   ▼
Free Flow API
   ├── Accounts, catalog, watchlists, progress ── PostgreSQL
   ├── Playback coordinator ── source adapters ── permitted media
   ├── Caption matching ── timing checks ── verified cue files
   └── Bounded media jobs ── FFmpeg / NVENC ── temporary segments
~~~

Free Flow owns identity, title mapping, timing evidence, progress and the choice of playback route. A source adapter can supply candidates without controlling the UI. Start with controlled fixtures, then one permitted real integration. No arbitrary URL entry, embedded third-party sites, advertising scripts, popups or provider credentials in the client.

**Optional Jellyfin integration.** Test native TV support and delivery features before introducing a second backend. A separate service adds another login, playback history and subtitle behavior to reconcile. Keep one authoritative progress store.

Optional components mean a provider outage must leave sign-in, history, lists and other independent sources usable. A missing dependency can still prevent playback of a particular title. Avoid writing a Jellyfin-compatible server just to preserve that option.

**Reuse policy.** Keep stock clients and a compatible service for the first device trial. A Rust API will not automatically satisfy a Jellyfin client. Measure the specific TV failure before forking. If required, keep a narrow patch against a pinned upstream version, a reproducible device test, a source and notice bundle and an update plan. Contribute generally useful changes upstream when feasible.

The [server](https://github.com/jellyfin/jellyfin), [Web](https://github.com/jellyfin/jellyfin-web) and [Android TV](https://github.com/jellyfin/jellyfin-androidtv/blob/master/LICENSE) use GPL-family licenses. Treat distributing a modified binary to friends and serving modified web code to browsers as distribution. Follow the exact version's [terms](https://opensource.org/license/gpl-2.0), including notices, licensing the covered derivative work and providing corresponding source in a permitted manner. Merely running a modified GPLv2 server privately generally does not trigger distribution duties. [Swiftfin](https://github.com/jellyfin/Swiftfin) uses [MPL 2.0](https://www.mozilla.org/en-US/MPL/2.0/FAQ/) with file-level obligations. Check dependencies and [branding](https://jellyfin.org/docs/general/contributing/branding/) separately. Use an installed FFmpeg executable first. Before redistributing any build check [FFmpeg's build-specific licensing](https://www.ffmpeg.org/legal.html). No Jellyfin code has been imported.

## What happens after a viewer opens a title

1. **Resolve a few options.** On deliberate interest, such as opening an episode, request candidates with a short deadline. Avoid fan-out for every poster. Validate title, episode, cut, runtime, audio and access. Cancel obsolete work on navigation. Do not initiate chargeable downloads as a side effect of browsing.
2. **Check the media.** For a permitted progressive file read a bounded byte range, check actual container metadata, then decode a short piece of video and program audio. Probe a later keyframe when seeking is supported or risk justifies the extra cost. For HLS validate a playable rendition, initialization data when needed, and actual segments. A manifest alone proves little. Use hard time and byte ceilings around the process and network, since [ffprobe intervals](https://ffmpeg.org/ffprobe-all.html) can seek approximately. Surface incomplete checks as unknown. Never silently read a whole movie to check it.
3. **Check the viewing device.** Prefer compatible direct delivery if permitted, if no provider secret is exposed, and if the browser can request the media and text tracks. Use [Media Capabilities](https://developer.mozilla.org/en-US/docs/Web/API/MediaCapabilities/decodingInfo) as a hint. Otherwise remux, convert audio only, or use FFmpeg/NVENC for incompatible video or a slow link. Protect picture quality where possible. Prefer a stable 1080p SDR stream over unreliable 4K. A compatible 2160p original can scale to a 1440p display.
4. **Check English against this version.** Apply the policy below before automatic playback. Among qualified versions rank by rendering compatibility, source quality, sustainable throughput and measured reliability. Keep a backup of the same edit if possible. Do not show a green verified badge for metadata or a title-level match.
5. **Start and measure.** At play time recheck expired credentials and the selected route. Cache short-lived evidence per viewer entitlement, file and delivery path, bounded by the link expiry. In the actual client record first [presented frame](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback), advancing playback time and stalls. A server-side decoder cannot prove a specific TV will display the video.
6. **Recover safely.** On a stall distinguish intentional pause, buffering, expired delivery and decode failure. Try a bounded retry, then a verified copy on the same timeline, resume near the saved position and reselect captions. If timing is uncertain, pause and offer another version. Prevent retry loops. Never replace a selected edition with a different cut silently.

Use provider-specific allowlists, validate destinations again after redirects, prevent access to local infrastructure from media inputs and restrict subprocess protocols and privileges. Isolate provider secrets and sanitize process errors. Review [OWASP's server-side request guidance](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html). Keep access private, use framework authentication with secure cookies, [antiforgery protections](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and trusted origins. Verify the desktop's patch status before inviting anyone.

### Playback reliability targets

These are design targets for supported playback, pending measurement. Report sample size, route, device, bitrate and network conditions. Include failures in the results.

| Metric | Target |
|---|---|
| Successful starts | At least 99.5% of attempts reach a presented frame and advancing playback |
| Warm start with a valid plan | Median under 1 second and 95th percentile under 2 seconds |
| Cold start including lookup | 95th percentile under 5 seconds |
| Uninterrupted viewing | Zero unplanned mid-stream interruptions per session. Report the percentage of sessions with zero interruptions, targeting 100% |
| Time lost to buffering | Below 0.2% of intended playback time, measured separately from interruption count |
| Recovery with a healthy compatible backup | At least 99% resume on the same timeline without a manual restart |
| Monthly service uptime | At least 99.9% |
| Permanent video storage | 0 GB |

Measure startup from Play until the first presented frame with confirmed playback advancement. After startup, count involuntary stalls, playback errors that stop the video and forced restarts. Exclude intentional pauses, seeks and normal completion. A visible interruption still counts even when recovery succeeds. A source switch that keeps playback advancing counts as uninterrupted. Test with a connection cut after playback has started, an available same-edition backup and a separate run with no backup. Record the longest stall and verify playhead and caption continuity.

### Evidence from the local check

Run `node experiments/playback-check.mjs` from the project root, passing the path to a compatible FFmpeg executable as the first argument. This creates an eight-second synthetic clip with H.264 video and AAC audio, serves it over loopback and cleans up. Each decode requires output from both streams. No internet or provider accounts are needed.

| Input | HTTP HEAD | Decode near start | Decode after seeking to 6 s |
|---|---:|---|---|
| Complete MP4 | 200 | Passed | Passed |
| Same MP4 cut in half | 200 | Passed | Failed |
| Error page labeled video/mp4 | 200 | Failed | Failed |

These are observed results from the experiment. Even two successful samples say nothing conclusive about other positions, the intended language or future upstream uptime.

## English in sync is a release condition

**When English is enabled, never silently play an unverified track.** Search for another verified version first. If none exists, show “English timing unverified” and let the viewer wait, choose another version or explicitly continue without captions. No automatic downgrade to unsynced text. This intentionally reduces immediate coverage. A track's existence and its timing are distinct facts.

- Preserve full dialogue and SDH as separate options. A forced-only track does not qualify. Prefer timed text authored for the exact edition. Use WebVTT in the browser where lossless enough. Preserve styled or bitmap originals when layout carries meaning.
- Bind cue timestamps to the [media timeline](https://developer.mozilla.org/en-US/docs/Web/API/WebVTT_API), accounting for source start time, HLS discontinuities and conversion offsets. Use a single media clock through pause, seek and speed changes. Never run an independent wall-clock caption timer.
- Keep **content timing** separate from **renderer timing**. A correctly rendered cue can be aligned to the wrong scene. Check matched dialogue across the start, middle and end, and after cuts, against reference cues or the chosen audio where meaningful. Dubbing and translation often differ. Never equate speech detection with a correct English translation.
- A constant offset can be shifted. Uniform drift can be rescaled after validating anchors. Abrupt changes around a recap or extended cut require a rematch or reviewed segment-specific correction. Reject ambiguous matches. Treat machine-generated tracks as drafts.
- In the pilot, mark tracks verified only for reviewed fixtures or human-approved matches on the exact timeline. Start with a proposed engineering budget of 100 ms against authored cue timestamps in controlled foreground playback. Test visible text and seeking. This measures the player's error, not artistic timing or arbitrary subtitle accuracy. Require review for perceptible dialogue mismatch. Calibrate on real devices before promising wider coverage.
- Invalidate evidence on changed media, timing map, track revision or credible sync report. Preserve user offsets separately and never silently apply them to the next episode. Recheck on fallback. A real end-to-end guarantee across arbitrary remote media is impossible. The enforceable commitment is what the app will display when evidence is missing.

## Scope, cost and delivery

**Temporary storage only.** Use an application-owned working directory outside synced folders. Set a byte limit and minimum free space for each deployment. Track reservations before writing, enforce actual byte limits, stop admission on pressure and clean up on completion, cancellation, expiry and restart. Never evict active jobs or touch unrelated files. Keep logs, backups, settings and caption evidence separate. Increase the budget only if measured rebuffering or startup improves.

**Interface.** Use familiar streaming interactions and original branding. Prioritize a responsive home page, predictable Back behavior, keyboard and remote focus, reduced motion, touch targets, clear loading and error states, persistent controls for captions and audio, and a countdown with Cancel before the next episode. No autoplaying audio, focus traps or unexpected new tabs. For 1.0 use Continue Watching, My List and a simple “More like this” row based on shared genres and exclusions for completed titles. Leave advanced personalization, shared social features and watch parties for later.

| Stage | Exit evidence |
|---|---|
| 1 · One complete viewing session | An invited user opens a test title, plays with synchronized English, seeks, closes and resumes on a second browser. Another profile cannot read their progress. A broken first option is skipped. No permanent video remains |
| 2 · One real authorized provider | Compare direct and converted playback on the same edition. Show honest missing-caption states, handle an expired URL and survive an outage without losing progress. Test actual household bandwidth and GPU contention during gaming |
| 3 · Family pilot | Check the least capable living-room device, phone and desktop. Verify cold boot, revoke access, prove cache cleanup and restore account data. Confirm a failed play can be traced by support ID without recording secrets |
| After 1.0 | Consider extra providers, native integrations, a richer dashboard or recommendations using measured gaps |

**Tooling readiness.** The Windows preview was tested with Rust 1.100.1, the Visual Studio 2022 linker and Node 24. Both applications have lockfiles. See the [run instructions](README.md). PostgreSQL setup is a separate step.

[Review workflow, proposed file tree and tests](CONTRIBUTING.md) · [Playback experiments](RESEARCH.md)
