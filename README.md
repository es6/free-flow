# Free Flow

The first working piece is a local React player for **Umbra**, a silent 24-second eclipse animation. Start with [the preview](http://127.0.0.1:5173/) and select **Totality**. Open **Playback details** to see which source Chrome selected. Go back, reload and resume.

## Run on this desktop

In two PowerShell terminals at the project root, run `.\web.ps1 api` for Rust and `.\web.ps1` for React. Leave both running and use Ctrl+C to stop each. Restart the API after editing Rust. The launcher uses the current user's Rust installation and chooses a compatible Node installation without changing your system PATH.

Run `.\web.ps1 build` for TypeScript and bundling. Run `.\web.ps1 test` for the Chrome tests. Playwright can start both servers or reuse them if already running.

On a fresh machine use Rust stable, Node 24 with npm, Chrome and FFmpeg with libx264. Set `FFMPEG_PATH` to the executable if needed. Run `cargo run --locked` from `apps/server`. In `apps/web`, run `npm ci` once, then `npm run dev`, `npm run build` or `npm test`. The Vite development and preview servers generate the sample at startup, read it into memory and remove the temporary files. The static bundle alone has no video endpoint.

## T3 Code on Windows

In **Settings → Projects → free-flow → Actions**, use **Import scripts** if an action from [t3.json](t3.json) is missing. These actions run manually. In a new checkout, run **Set up fresh checkout** once to install the locked web dependencies. It skips an existing `node_modules` folder.

Start **Start Rust API** and **Start web preview** in the same checkout. **Check web** checks formatting, types and the build. **Check Rust** runs rustfmt, Clippy and tests. **Test playback in Chrome** runs the browser suite. The preview and API share fixed ports across checkouts. Stop an older checkout's servers before testing another branch so Playwright won't reuse the wrong build.

Use an Astra High thread for planning. During the frontend trial, ask T3 to delegate a specific change to Sonnet 5.6 and use Sol Medium for independent verification if needed. Check that the child thread shows the requested provider. The model names in [AGENTS.md](AGENTS.md) are preferences. [CLAUDE.md](CLAUDE.md) imports the same instructions for Claude Code. Keep the next change separate from setup and review it on GitHub.

## Review the Rust API

1. Read [the HTTP tests](apps/server/tests/playback.rs). Predict what should happen when a title is unknown.
2. Follow [the handler](apps/server/src/lib.rs). Axum gives it an owned title string for this request. The reply borrows fixed paths that live for the lifetime of the program. Real dynamically generated paths will need owned data.
3. Follow [the browser request](apps/web/src/playbackPlan.ts) and [player](apps/web/src/Player.tsx). Click Play with the API stopped, then start it and retry. A failed lookup and a bad video have different recovery paths.

The Rust API listens on loopback port 3817 by default. Vite proxies `/api` to it. To override the port, set `FREE_FLOW_API_PORT` in both terminals before starting. Check [health](http://127.0.0.1:3817/health) or inspect [the plan through Vite](http://127.0.0.1:5173/api/playback/umbra). Logs show the lookup outcome without the requested title or media URLs. Keep this unauthenticated preview local.

From `apps/server` with Cargo on PATH, run `cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo test --locked`. For this PowerShell session only, use `$env:Path = "$HOME\.cargo\bin;$env:Path"` if needed.

## First code review

Predict what will happen if a server returns HTTP 200 and labels an HTML error page as video. Read [the first browser test](apps/web/tests/playback.spec.ts), then [the player](apps/web/src/Player.tsx) and [the two test sources](apps/web/vite.config.ts).

The browser tries the sources in order. The test checks that the media clock advances on the backup and the active English cue changes after two seeks. This catches failures that a check of HTTP status alone misses. It covers initial source selection. A stream stalling halfway through needs separate recovery logic.

The preview saves one timestamp in this browser. It has no accounts or external providers. The sample checks timed descriptions on a known timeline. Testing real speech, edition mismatches, long-term drift and other devices remains open.

## Project notes

- [Architecture and next milestones](ARCHITECTURE.md)
- [Review and testing guide](CONTRIBUTING.md)
- [Desktop measurements](DESKTOP.md)
- [Research](RESEARCH.md)
