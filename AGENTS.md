# Free Flow

Read [the run instructions](README.md) and the relevant sections of [the architecture](ARCHITECTURE.md) and [review guide](CONTRIBUTING.md). Distinguish working features from planned ones.

## Playback priorities

- Optimize for fast starts and uninterrupted viewing first. Prefer a sustainable quality level over a stream that repeatedly stalls. Keep English captions synchronized to the chosen edition. Report missing or unverified captions honestly.
- Use the existing desktop and bounded, temporary buffering. Avoid permanent video storage. Keep the unauthenticated preview on loopback.
- Test startup failures separately from failures after the first frame. For recovery, check playback advances from the intended position, the edition stays the same and captions follow the media clock. Exclude intentional pauses and seeks from stall metrics.
- Use controlled media and failures. Report the device, network and sample size behind performance claims. Keep credentials, signed URLs and viewing history out of logs.

## Review workflow

- Keep one behavior per PR. Target at most 500 changed lines including deletions. Split larger work when practical. Report the raw total and isolate generated changes. Leave merging to the reviewer unless asked.
- When answering review questions, explain the current code before recommending a change. Use TypeScript or Java comparisons for unfamiliar Rust concepts. Include the failure a test protects against. Avoid unrelated rewrites.
- For explanations, use simple UML-style diagrams in Mermaid. Show one scenario per diagram. Separate the normal path from recovery when arrows would cross. Avoid ASCII diagrams.
- Reserve Astra High for design discussions, teaching and orchestration. In T3, prefer Sonnet 5.6 for the frontend trial and Sol Medium for scoped backend work or independent tests. Use Astra Low or Medium for more involved implementation. Consider Opus 5.6 for an independent review when requested. These are preferences, subject to availability and usage limits.
- When asked to delegate in T3, give each worker a specific scope, constraints and acceptance test. Keep one writer per file. Ask for a brief report of changes, tests and remaining risks. Review the diff before proposing a PR. Keep small tasks in one thread.
- For Rust changes run `cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo test --locked` in `apps/server`. For web changes use `.\web.ps1 format:check` and `.\web.ps1 build` from the root. Run `.\web.ps1 test` for playback or API changes. State which checks ran and what remains unverified.
