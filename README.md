# Free Flow

The first working piece is a local React player for **Umbra**, a silent 24-second eclipse animation. Start with [the preview](http://127.0.0.1:5173/) and select **Totality**. Open **Playback details** to see which source Chrome selected. Go back, reload and resume.

## Run on this desktop

From PowerShell in the project root, run `.\web.ps1`. Leave the window open and use Ctrl+C to stop it. Use `.\web.ps1 build` to check TypeScript and bundle the UI, and `.\web.ps1 test` to run the Chrome tests. The launcher chooses a compatible Node installation for that command only.

On a fresh machine use Node 24 with npm, Chrome and FFmpeg with libx264. Set `FFMPEG_PATH` to the executable if needed. In `apps/web`, run `npm ci` once, then `npm run dev`, `npm run build` or `npm test`. The Vite development and preview servers generate the sample at startup, read it into memory and remove the temporary files. The static bundle alone has no video endpoint.

## First code review

Predict what will happen if a server returns HTTP 200 and labels an HTML error page as video. Read [the first browser test](apps/web/tests/playback.spec.ts), then [the player](apps/web/src/Player.tsx) and [the two test sources](apps/web/vite.config.ts).

The browser tries the sources in order. The test checks that the media clock advances on the backup and the active English cue changes after two seeks. This catches failures that a check of HTTP status alone misses. It covers initial source selection. A stream stalling halfway through needs separate recovery logic.

The preview saves one timestamp in this browser. It has no accounts or external providers. The sample checks timed descriptions on a known timeline. Testing real speech, edition mismatches, long-term drift and other devices remains open.

## Project notes

- [Architecture and next milestones](ARCHITECTURE.md)
- [Review and testing guide](CONTRIBUTING.md)
- [Desktop measurements](DESKTOP.md)
- [Research](RESEARCH.md)
