# Free Flow · Proposed engineering and review guide

Use this with the [architecture proposal](ARCHITECTURE.md). The monorepo uses React and TypeScript for the web app and Rust for the API. Add a folder when it earns its first file. The [local preview](README.md), Axum playback endpoint, HTTP tests and Playwright tests are available. The expanded folder structure below is planned.

## Where changes belong

[Cargo conventions](https://doc.rust-lang.org/cargo/guide/project-layout.html) define the package manifest, source files and integration test location. With both `src/lib.rs` and `src/main.rs`, one package builds a library crate and a binary crate. Tests can use the library without starting the production process. The outer `apps/` and `contracts/` paths and the grouping by feature are our choices.

~~~text
apps/
  web/
    src/
      app/                     routing, session startup, error boundaries
      features/
        browse/                home, search, title detail
        player/                controls, media clock, captions, recovery UI
        library/               lists and progress
      ui/                      reusable accessible controls and design tokens
      api/generated/           TypeScript generated from OpenAPI
      api/client.ts            cookies, cancellation, error translation
  server/
    Cargo.toml
    migrations/                versioned PostgreSQL schema changes
    src/
      main.rs                  process startup and shutdown
      lib.rs                   application assembly for tests and production
      accounts/                authentication and profile permissions
      catalog/                 title identity, search and metadata
      playback/                selection, planning and session transitions
      captions/                edition matches, cues and timing decisions
      library/                 lists, progress and recommendations
      media/                   FFmpeg supervision and temporary storage
      providers/               external clients and normalization
      telemetry/               redaction, event schemas and metrics
    tests/                     PostgreSQL and API integration tests
contracts/
  openapi.json                 generated API contract
tests/
  models/                      only if ongoing model checks become release gates
  browser/                     Playwright viewing journeys
  fixtures/                    generators and expected timelines, no real movies
experiments/                   isolated technical investigations
docs/decisions/                short rationale for consequential changes
~~~

### Rules for keeping code easy to review

Keep each PR focused on one behavior. Aim for at most 500 changed lines, counting additions and deletions. Split larger changes where practical. Disclose generated files separately and isolate large lockfile updates in their own commit. Explain any unavoidable oversize diff in the PR description.

Run `.\web.ps1 check` from the root for Prettier, ESLint, strict TypeScript and the production build. Use `.\web.ps1 format` to apply Prettier and `.\web.ps1 lint` to run ESLint alone. Run `.\web.ps1 test` for playback or API changes.

- Organize each feature around a user action. A playback request might cross `features/player/usePlayback.ts`, `src/playback/start.rs` and `src/playback/select.rs`. A small Rust feature can begin in one file with unit tests in a private test module.
- Keep routes thin. Authorize resources on the server. Put selection and timing rules in deterministic functions. Pass time and normalized data explicitly. Keep SQL close to its feature and share the connection pool. Avoid generic repository layers and one trait for every type.
- Keep dependencies pointed inward. The playback rules consume normalized candidates. Provider SDK objects, HTTP responses and FFmpeg arguments stay in adapters. A new source should require no changes to player controls. Avoid adding an interface for every type.
- Treat player state as explicit transitions such as resolving, starting, playing, buffering, recovering, ended and failed. Give every load an attempt ID. Abort stale requests and ignore a late response from the previous selection. Prefer the browser media clock over frequent React state updates.
- Name values for what they represent and include units where relevant, such as `positionMs` or `sizeBytes`. Name booleans as conditions and functions for the result they return or the effect they cause. Prefer `invalidateStartupIfEnded` over `checkForEnd` when the check changes state.
- Persist UTC timestamps separately from elapsed media time. Define timing-offset signs once. A positive subtitle offset delays display. Use stable error codes and a short remediation message, never raw provider errors.
- Use TypeScript strict mode, ESLint and Prettier. Validate external payloads at runtime. Use Rust stable, rustfmt, Clippy and explicit errors at boundaries. Use Rust enums for mutually exclusive variants. Avoid panicking on recoverable failures. Explain any narrow lint suppression. Generate the TypeScript client from OpenAPI and never hand-edit generated files.
- Apply cancellation, deadlines and concurrency limits at every external operation. Terminate orphaned process trees. Retry only safe operations within an overall deadline. Avoid duplicate playback sessions when the user double-clicks.
- Keep credentials, local databases, logs, captured traffic, viewing history and signed links outside the checkout. Git ignores `.local/` and the root `TRIALS.csv` for working notes and anonymized trials. Cloud sync can still copy ignored files. Store private machine reports outside synced folders.
- Before publishing a branch, check the staged diff and commit author address. Use a GitHub noreply address for this repository if you want to keep your personal email private.

### Continuous integration

[GitHub Actions](.github/workflows/ci.yml) runs three checks in parallel on pull requests, including drafts and stacked branches, and on pushes to `main`. A new commit cancels the previous run for that PR. Open the failed step in the Checks tab to see which command to reproduce.

| Check | What it verifies | Local command from the root |
|---|---|---|
| Web build | Prettier, ESLint, strict TypeScript and the production bundle | `.\web.ps1 check` |
| Rust API | Formatting, Clippy with warnings denied and locked Cargo tests | `.\web.ps1 rust-check` |
| Chrome playback | TypeScript tests and real Chrome journeys against the local Rust API and generated MP4 | `.\web.ps1 test` |

CI starts fresh servers and rejects focused, skipped or flaky tests. Local runs can reuse the servers on ports 3817 and 5173. If results differ, stop the preview servers and run the suite with `CI=true` in the environment. Check the Chrome version in the job log before investigating media differences.

### Frontend conventions

- Use `const` arrows for named functions and components. Keep generators as `function*`. Move destructuring into the body when it makes the signature hard to scan. Use braces for control flow and prefer the positive case first in simple ternaries. Avoid nesting and side effects in ternaries.
- Prefer clearer names and simpler control flow before adding a comment. Keep comments for external constraints or surprising behavior a future edit could break.
- Start work caused by a click in the event handler. Give one hook ownership of a request and its cancellation. Use effects for lifecycle cleanup and synchronization with external systems. Keep reducers pure.
- Model mutually exclusive states as discriminated unions. Keep switches exhaustive and branches short. Extract a view when its markup obscures the decision. Preserve the identity of a live video element across metadata and source selection.
- Validate external data at the boundary and infer internal types from the schema. Keep origin restrictions and failure behavior explicit. Avoid repeating validation in components.
- Prefer semantic HTML and CSS Modules. Share a component when it owns repeated visual or accessibility decisions. Keep heading level independent of appearance. See [state and component ownership](ARCHITECTURE.md#player-controls-and-state-ownership).
- Test a schema or transition without a browser. Use Chrome for media decoding, focus, cancellation and timed cues. A table of named cases works when only inputs and expectations vary. Separate journeys with different actions or failure paths. Keep fixture mechanics outside the story and synchronize on observable events.
- During review, identify the owner of each side effect and the mistake each new test would catch. Check whether the viewer's steps are clear without first reading the mock. Review the actual diff even when every automated check passes.

## Tests that justify their maintenance

Each test should answer **what failure would a viewer or operator notice if this code broke?** Choose the cheapest level that can expose it. Use a real browser for browser behavior, an isolated PostgreSQL database with production migrations for concurrency and recovery, and synthetic media for decode checks.

| Failure to catch | Test and pass condition | Where |
|---|---|---|
| A bad 4K candidate wins over a working 1080p one | Given a corrupt source and a valid compatible backup, start the backup without another click. Verify playback advances | API integration and one browser journey |
| The source returns a fake success | A misleading HTTP 200 fails the decode check. A truncated clip fails a later seek. [Reproducible experiment](experiments/playback-check.mjs) | Media integration |
| Captions slip or the wrong cue flashes | Use known cue times and synthetic audio markers. Check rendered text before and after seek, pause, resume, speed change and discontinuity. A delayed fixture must fail the original timing check | Timing unit tests and browser |
| A different cut inherits approved subtitles | Change the timeline or audio identity under the same title. Old approval is invalid. A forced-only or unreviewed track cannot substitute silently | Domain rules |
| One household sees another's activity | Try a second profile's history, manifest, segment and caption identifiers. Deny each and repeat after revocation | API integration |
| A late provider response interrupts the next episode | Resolve A after the viewer has already opened B. Only B plays. Check that A's job is released | Browser with controlled provider |
| Progress moves to the wrong position | Submit a stale update after a newer explicit rewind. Restart the server and resume at the deliberate rewind on another client | API with PostgreSQL and separate connections |
| A provider or cache fails | Simulate stalls, rate limits, repeated disconnects and near-full disk. Confirm bounded retries, one actionable failure and no loss of active streams or unrelated files | Integration with private temporary paths |
| A release breaks the interface | Navigate by keyboard, viewport resize, Back, mobile portrait and fullscreen. Focus returns to the correct card. Captions and controls remain readable together | Playwright plus real-device review |
| Diagnostics disclose credentials | Seed fake tokens in errors and query strings. Capture exported logs and traces. Assert no token, raw URL or caption text survives | Integration |

**Do not spend time on** tests for simple getters, framework behavior, exact mock call sequences, arbitrary coverage percentages or snapshots of entire pages. Keep focused visual checks for repeatable layout risks with fixed local artwork. A bug fix should normally include a failing reproducer and its passing result. If hardware is required, record the exact manual setup and evidence.

**On each proposed change** run the affected format, type, build, unit, contract and integration checks. For UI or playback changes include the shortest relevant browser journey. Use controlled network fixtures and realistic failures. Keep production providers out of required CI. Run heavier codec, GPU and cross-browser checks before relevant releases. [Playwright recommends testing user-visible behavior](https://playwright.dev/docs/best-practices). Use a [browser channel with the actual codecs](https://playwright.dev/docs/browsers) for playback tests. Never count a skipped media test as a pass.

### Learning and evidence

For each meaningful change, explain the user problem, one design choice and the alternative that lost. Introduce new terms in plain language. Point the reviewer to the smallest decision-making function, then its test and the failure it prevents. Include a prediction to try before reading the result. Finish with one short interview takeaway and any remaining uncertainty. Keep the lesson in the review unless it changes a durable project decision.

Use [Lauren Tan's talk](https://ai.engineer/talks/O_zcc6Xl12g-all-code-is-slop-except-mine) as an example of using code and evidence to guide review. Fix recurring mistakes at the cheapest effective level. Prefer an unrepresentable state in a type, a focused test or a narrow lint rule over repeating instructions. Review the first implementation carefully because later code tends to copy it. For a playback change, show the actual screen and a failure path as well as tests.

**Example exercise.** In [the progress model](experiments/progress-model.mjs), predict what happens if a viewer rewinds while an older save is still running. Run `node experiments/progress-model.mjs`. Read the example that checks the sequence too early. Find the two reads and reverse the order of the writes on paper. Then inspect [the proposed atomic update](ARCHITECTURE.md#worked-example--delayed-progress-after-a-rewind). Explain why keeping the maximum position would lose intent.

**Verification ladder.** Start with compilation, formatting, lint and focused tests. Add property-based tests for many generated inputs, for example confirming that a subtitle timing adjustment preserves cue ordering. Use a bounded model for a small set of interacting operations such as session handoff or cache eviction. Consider [TLA+ and TLC](https://lamport.azurewebsites.net/tla/tools.html) if retries, leases or competing workers make the rules hard to reason about. Check the real implementation separately. No model of a player can establish that real dialogue matches the text or a TV rendered it correctly.

**Proposed automated checks when scaffolded.** Run `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test` from the server project. Validate SQLx queries against a newly migrated test schema. Run frontend type checks, Vitest and the affected Playwright journeys. Start with one important browser path. Add a check when it catches a meaningful failure. Keep timing-sensitive integration tests deterministic with controlled ordering rather than sleeps.

## Minimal diagnostics that answer real questions

Use structured application logs, counters and histograms from the start. Show a short support ID on failure. Correlate it with a randomly generated playback attempt ID and [OpenTelemetry trace context](https://opentelemetry.io/docs/concepts/context-propagation/) across the UI, API, provider calls and media jobs. An attempt can span several requests. Keep trace IDs in logs or traces, never as metric labels.

[Prometheus](https://prometheus.io/docs/introduction/overview/) and [Grafana OSS](https://grafana.com/docs/learning-hub/which-grafana/02-understand-your-options/03-grafana-oss/) are free to self-host. Start with local structured logs, support IDs and a private metrics endpoint. Add Prometheus for historical measurements and Grafana for the family pilot once we need a dashboard. Track failed starts, time to first frame, caption rejection, transcode failures and cache pressure. Use bounded retention. OpenTelemetry instruments and exports signals. Storing full traces requires a separate backend if we decide to retain them.

| Question | Capture | Avoid |
|---|---|---|
| Did playback start? | One terminal result per attempt, time to first frame, route, cause and retry count. Record abandoned attempts separately | One event per request, frame, segment or progress tick |
| Why was English missing? | Match outcome, full or forced, verification reason, correction applied, recovery outcome | Dialogue, watch history, original filenames |
| Why did it buffer? | Stall count and total duration per session, backend latency by stage, bounded error categories and transcode speed | Repeated warnings while the same stall is active |
| Why is storage growing? | Active jobs, reserved and actual bytes, cleanup failures and free space | Individual file paths or unbounded job ID labels |

Count every outcome. Start by retaining all redacted failed traces and a small sample of successful traces where the exporter supports it. Log one structured failure at the boundary responsible for handling it. Aggregate repeated outages by provider and reason. Maintain a separate restricted security audit of access changes. Keep debug output off by default, scoped to a support ID with automatic expiry. Start with a seven-day or 250 MB local log limit, whichever comes first. Review [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html). Never send signed URLs, cookies, access keys, request bodies or private identifiers to telemetry. Diagnostic failure must not block playback.

## Review checklist for each change

1. What can I do now that I could not do before? What stays the same?
2. Which file owns the rule? Can I understand it without learning a provider's API?
3. What happens on slow internet, no subtitles, cancellation, a second click or a server restart?
4. Which test would have failed before this change? What did we actually run? What still needs a real device?
5. Did the change introduce a secret, migration, new dependency, permission, long-running process or extra disk use? How do we undo it?
6. For visible changes include a desktop and phone view, keyboard behavior, and loading, empty and error states. For media changes include the exact synthetic fixture or permitted device test and outcome.
