# Spool

The first working piece is a local React player for **Umbra**, a silent 24-second eclipse animation. Start with [the preview](http://127.0.0.1:5173/) and select **Totality**. Open **Playback details** to see which source Chrome selected and how long it took to reach the first playing frame. Go back, reload and resume.

**Startup** includes the wait for playback options and fallback. The time appears once a later frame confirms playback advanced. If timing is unavailable, you can still watch the clip. Back clears the display and Retry starts a new measurement.

After a confirmed start, **Buffering** counts waits, including any wait in progress. **Total wait** and **Longest wait** include completed waits in milliseconds. A pause or seek stops the timer. Counting starts again once the video is playing, so any delay while resuming is excluded.

## Run locally

In two PowerShell terminals at the project root, run `.\web.ps1 api` for Rust and `.\web.ps1` for React. Leave both running and use Ctrl+C to stop each. Restart the API after editing Rust. The launcher uses the current user's Rust installation and chooses a compatible Node installation without changing your system PATH.

Run `.\web.ps1 check` for formatting, ESLint, TypeScript and bundling. Run `.\web.ps1 test` for the focused TypeScript checks and Chrome journeys. Playwright can start both servers or reuse them if already running.

On a fresh machine use Rust stable, Node 24 with npm, Chrome and FFmpeg with libx264. Set `FFMPEG_PATH` to the executable if needed. Run `cargo run --locked` from `apps/server`. In `apps/web`, run `npm ci` once, then `npm run dev`, `npm run build` or `npm test`. The Vite development and preview servers generate the sample at startup, read it into memory and remove the temporary files. The static bundle alone has no video endpoint.

## T3 Code on Windows

In **Settings → Projects → Spool → Actions**, use **Import scripts** if an action from [t3.json](t3.json) is missing. These actions run manually. In a new checkout, run **Set up fresh checkout** once to install the locked web dependencies. It skips an existing `node_modules` folder. After a lockfile change, run `npm ci` in `apps/web` with Node 24 to refresh an existing checkout.

Run **Start Rust API** and **Start web preview** in the same checkout. **Check web** runs `.\web.ps1 check`. **Check Rust** runs rustfmt, Clippy and tests. **Test playback in Chrome** runs the playback suite. The preview and API share fixed ports across checkouts. Stop an older checkout's servers before testing another branch so Playwright won't reuse the wrong build.

Use the model preferences in [AGENTS.md](AGENTS.md) and the [frontend conventions](CONTRIBUTING.md#frontend-conventions) when handing off work. [CLAUDE.md](CLAUDE.md) imports the same guidance for Claude Code. Review changes on GitHub.

## Review the Rust API

1. Read [the HTTP tests](apps/server/tests/playback.rs). Predict what should happen when a title is unknown.
2. Follow [the handler](apps/server/src/lib.rs). Axum gives it an owned title string for this request. The reply borrows fixed paths that live for the lifetime of the program. Real dynamically generated paths will need owned data.
3. Follow [the browser request](apps/web/src/playbackPlan.ts) and [player](apps/web/src/Player.tsx). Click Play with the API stopped, then start it and retry. A failed lookup and a bad video have different recovery paths.

The Rust API listens on loopback port 3817 by default. Vite proxies `/api` to it. To override the port, set `SPOOL_API_PORT` in both terminals before starting. The API, Vite and Playwright still accept `FREE_FLOW_API_PORT` when `SPOOL_API_PORT` is unset. Check [health](http://127.0.0.1:3817/health) or inspect [the plan through Vite](http://127.0.0.1:5173/api/playback/umbra). Logs show the lookup outcome without the requested title or media URLs. Keep this unauthenticated preview local.

From `apps/server` with Cargo on PATH, run `cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo test --locked`. For this PowerShell session only, use `$env:Path = "$HOME\.cargo\bin;$env:Path"` if needed.

## First code review

Predict what will happen if a server returns HTTP 200 and labels an HTML error page as video. Read [the first browser test](apps/web/tests/playback.spec.ts), then [the player](apps/web/src/Player.tsx) and [the two test sources](apps/web/vite.config.ts).

The browser tries the sources in order. The test checks that the media clock advances on the backup and the active English cue changes after two seeks. This catches failures that a check of HTTP status alone misses. It covers initial source selection. A stream stalling halfway through needs separate recovery logic.

The [buffering tests](apps/web/tests/buffering.spec.ts) hold the next byte range until Chrome runs out of frames. If delivery resumes, the same video element continues with the expected English cue. If Chrome reports a network failure after playback has advanced, the player can reconnect to the same source once per interruption, up to twice in five minutes. If playback cannot recover, choose **Back to title**, then **Resume** when delivery is available again. Automatic source switching during playback remains planned.

The preview saves one timestamp in this browser. It keeps the original bookmark key so existing viewers can resume after the rename. It has no accounts or external providers. The sample checks timed descriptions on a known timeline. Testing real speech, edition mismatches, long-term drift and other devices remains open.

## Brand assets

Use [Leader](apps/web/public/brand/leader.svg) in the desktop header, [Hub](apps/web/public/brand/hub.svg) for compact headers and [Print](apps/web/public/brand/print.svg) at larger sizes where the film perforations are visible.

## Project notes

- [Architecture and next milestones](ARCHITECTURE.md)
- [Review and testing guide](CONTRIBUTING.md)
- [Playback experiments and trial template](RESEARCH.md)
