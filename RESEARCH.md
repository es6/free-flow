# Playback experiments

These notes cover controlled tests and possible future integrations. See the [preview](README.md) for working features and the [architecture](ARCHITECTURE.md) for current plans.

## Compare playback sources

Use **30 specific, permitted titles or episodes** with known identities. Include 6 current, 6 older or less common, 6 episodic including a special, 4 international, 4 with multiple edits and 4 difficult HDR or subtitle cases. Use a verified local copy for controls where available. Test each source alone, then the combined result, using the same downstream service, settings and client. Repeat at different times across three days. Distinguish a cold query from a repeat. Rotate the order because playing a candidate can change its cache status.

A pass requires the right edition or episode, acceptable picture and audio, first frame, two successful seeks, and accurate full English captions. Record failures even when no candidate appears. Compare the share of passing cases, 95th-percentile successful start time, failures by stage and titles passed **only** by the added source. A source delivering 100 duplicates and zero new passes may be expendable unless it demonstrates independent recovery during an outage. A few dozen tests help select components but cannot establish a 99.9% guarantee.

Copy [TRIALS.example.csv](TRIALS.example.csv) to the ignored `TRIALS.csv` in the project root. Give each source the same case alias, run number and client for a paired comparison. Keep titles, account details, manifests and signed links out of the file.

- Use `pass` or `fail` for each attempted trial and leave untested rows blank. Record startup seconds and a short failure stage when applicable.
- Run `node score.mjs` from the project root. It reads `TRIALS.csv` when present and otherwise uses the empty example. The first source is the baseline. To select a different file and baseline, run `node score.mjs path/to/trials.csv candidate`.
- The [scorer](score.mjs) counts a gain when the candidate passes and the baseline fails. A loss means the reverse. It computes the 95th percentile from timed successes only.

## Check English captions

1. **Inventory at import.** Use [ffprobe](https://ffmpeg.org/ffprobe.html) to read streams, language and disposition flags, duration, codecs and color metadata. Inspect the actual content of unknown tracks. Confirm the audio is the intended program and the English track contains the full feature. Check timecodes and that cues still exist late in the movie.
2. **Preserve good originals.** Prefer a professionally authored, matching embedded or external track. Keep the original PGS or styled ASS when significant for placement, signs or overlapping speakers. Add a portable UTF-8 English SRT alongside it when possible. Converting ASS to plain text sacrifices styling. Bitmap subtitles require OCR or another text source.
3. **Automate one writer.** For a simple library use [Jellyfin's Open Subtitles and Subtitle Extract plugins](https://jellyfin.org/docs/general/server/plugins/) where compatible. Extraction can reduce startup delay for embedded tracks. For managed libraries use [Bazarr](https://wiki.bazarr.media/Getting-Started/Setup-Guide/) with Radarr and Sonarr, mount the same paths and grant the worker appropriate write access in staging. Jellyfin can stay read-only. Avoid simultaneous sidecar writers. If using Jellyfin to download files, verify that its configured destination is writable.
4. **Set the right policy.** In [Bazarr settings](https://wiki.bazarr.media/Additional-Configuration/Settings/Subtitles/), assign an English language profile to existing and new items, retain language suffixes, request full dialogue and keep SDH as a distinct option. If PGS or VobSub presence stops the text search, ignore those formats when evaluating coverage. Use a provider account such as [OpenSubtitles.com](https://wiki.bazarr.media/Troubleshooting/OpenSubtitles-migration/) plus an independent provider allowed for your use if tests show gaps. Watch quotas and authentication failures. Prefer release or hash matches and review low-confidence results.
5. **Fix timing deliberately.** A constant error can take a simple offset. Increasing drift suggests a speed or frame-rate difference. A sudden jump after a recap, ad break or alternate scene suggests another edit. Try [ffsubsync](https://github.com/smacke/ffsubsync) or Bazarr's supported alignment engine on a copy, using the intended audio. A different cut usually needs a different subtitle file. Preserve the original until checked.
6. **Recover genuine gaps.** If good bitmap subtitles exist, try [Subtitle Edit OCR](https://github.com/SubtitleEdit/subtitleedit/blob/main/docs/features/ocr.md) with manual review. If no suitable track exists, local [Whisper](https://github.com/openai/whisper/blob/main/model-card.md) transcription for English or speech translation for other languages can draft one. Review names, silences, songs, overlaps and translations. Automatic dialogue transcription does not provide complete SDH descriptions. Never give an unchecked draft a verified badge.
7. **Revalidate when the file changes.** Store the file identity, runtime, cut, audio language, subtitle origin, last review and client test. Invalidate approval after a replacement, changed edit or caption revision. Account for episodes with different cuts or season numbering. A shared title ID is insufficient.

Use the [Jellyfin external file and version conventions](https://jellyfin.org/docs/general/server/media/shows/). For example, in a folder named `Harbor (2026)` use these filenames for a hypothetical film.

~~~text
Harbor (2026) - 2160p.mkv
Harbor (2026) - 2160p.en.srt
Harbor (2026) - 2160p.en.sdh.srt
Harbor (2026) - 2160p.en.forced.srt
Harbor (2026) - 1080p.mp4
Harbor (2026) - 1080p.en.srt
~~~

**Full English** contains the dialogue. **SDH** can add speaker identification and sound cues. **Forced** usually covers selected dialogue or signs. Never count a forced-only file as full coverage. Set each interested user's preferred subtitle language to English and [playback mode](https://typescript-sdk.jellyfin.org/variables/generated-client.SubtitlePlaybackMode.html) to Always. Check the actual selected track with both English and non-English audio. Verify previously remembered choices on the target player.

### A practical inspection command

~~~sh
ffprobe -v error -show_format -show_streams -of json "Harbor (2026) - 2160p.mkv"
~~~

Look for subtitle streams and each stream's language, title, default, forced and hearing-impaired flags. Sidecars are separate files, so probing the movie alone will miss them. Inspect their names and contents as well. A successful probe cannot establish the language's accuracy or prove sync. Review three dialogue points and a seek. My suggested acceptance target is within about half a second at all three points without worsening drift. Flag tough cases for full review.

## Picture, audio and client strategy

Aim for **Direct Play** when the client, display, audio chain and connection support it. A remux changes the container while preserving video. Audio conversion alone can also leave the original picture intact. Video transcoding re-encodes the picture. Burning subtitles into the image can force that expensive step. [Jellyfin's codec and HDR matrix](https://jellyfin.org/docs/general/clients/codec-support/) explains why two players can give different results for exactly the same file.

| Situation | Preferred path | Practical fallback |
|---|---|---|
| 4K HDR TV with compatible player | Original 2160p HEVC Main 10 and supported HDR format, compatible audio and full English | HDR10-compatible edition where available, or tested SDR conversion |
| 1440p monitor | Play a good 2160p original and scale locally if possible, or a native 1440p source | Test a 1440p encode only if bandwidth and the client justify it. A strong 1080p source can be the better option |
| Browser, mobile or constrained remote link | Original if supported, otherwise 1080p SDR H.264 8-bit, AAC stereo, external English text | Lower bitrate or resolution with an explicit label when the link cannot sustain 1080p |
| Lossless multichannel track on a basic TV | Preserve original audio and provide a compatible alternate track | Convert audio only when possible. Check speech clarity and sync after downmix |
| Animation with styled ASS or bitmap PGS | Native rendering on a tested player | Alternate SRT or burn in when visual meaning requires it and capacity permits |

**Ranking rule.** Check identity, correct edit, usable source, full English and device support first. Among passing files, prefer the best actual source with adequate bandwidth. Compare encode quality, grain, banding, motion, color, sound and dynamic range. A resolution label, file size or bitrate alone cannot establish quality. Avoid making 1440p a required intermediate copy. Do not upscale an older source and label it as new detail. For material only available below the stated floor, choose between excluding it and offering a clearly labeled exception.

**Test the living room first.** Try the platform's native app on Android TV, Infuse on Apple TV if available, and a dedicated Jellyfin desktop client alongside the web player. Check the specific Dolby Vision profile and display output, HDR-to-SDR mapping, subtitles after seeking and surround passthrough. A browser is useful for discovery and diagnostics, but its codecs depend on OS and device. Check Jellyfin's active session and FFmpeg log for the actual playback method and transcode reason. Repeat with subtitles off and on.

## Internet throughput

Measure sustained upload over Ethernet during peak hours. Set a tentative media budget of 70% of the measured rate and divide by simultaneous remote viewers. This extends [Jellyfin's guidance for slower links](https://jellyfin.org/docs/general/administration/hardware-selection/) as a conservative planning assumption. Leave room for variable bitrate peaks, protocol overhead and other household traffic. Test from the receiving household too. For Direct Play the file bitrate approximates the outgoing bitrate. For a transcode use the **outgoing** rate in the network calculation and the **original** rate for storage.

| Sustained upload | 70% media budget | Each of 3 remote viewers | Planning implication |
|---|---:|---:|---|
| 20 Mbps | 14 Mbps | 4.7 Mbps | A strict high-quality 1080p floor for three people is doubtful |
| 50 Mbps | 35 Mbps | 11.7 Mbps | Test efficient 1080p versions and stagger demanding sessions |
| 100 Mbps | 70 Mbps | 23.3 Mbps | Three 40 Mbps originals exceed capacity. One 40 and two 10 Mbps streams fit on average |
| 300 Mbps | 210 Mbps | 70 Mbps | Several high-quality streams are plausible if routes and devices cooperate |
| 1,000 Mbps | 700 Mbps | 233.3 Mbps | Check home network, destination, disk throughput and conversions next |

Three simultaneous 40 Mbps originals call for about **172 Mbps measured upload** at this budget. Test peak scenes before committing. A 40 Mbps stream uses approximately 18 GB per hour of outbound traffic. If the home connection remains restrictive, compare a faster uplink with hosting an authorized replica elsewhere. Count storage, outbound transfer, backups, privacy and provider restrictions before deciding.

## Test operations and recovery

**Monitoring.** [Jellyfin's health endpoint](https://jellyfin.org/docs/general/networking/monitoring/) checks HTTP and database availability. The [deployment guide](https://jellyfin.org/docs/general/installation/advanced/kubernetes/) shows the probe path. It can pass while every movie is missing. Check the expected mount and a sentinel file independently. Use a limited test account and a short rights-cleared sample for periodic playback checks, including a seek and fetching an English cue. Add a second sample that forces conversion. A file read alone cannot verify decoding, subtitle display or audio. Run real-device checks after updates. Alert on disk health, free space, transcode failures, repeated playback errors and missed backups. Allow for migrations during startup to avoid restart loops.

**Recovery.** Put the server, storage, router and modem or fiber terminal on battery backup with graceful shutdown. Configure automatic power recovery and restart policies. Verify media mounts before starting Jellyfin or running cleanup tasks. [Jellyfin warns](https://jellyfin.org/docs/general/administration/storage/) that some maintenance can remove entries when storage is missing. Keep application data on a local SSD, separate from growing transcode files. Back up deployment definitions, user state, databases, custom metadata, captions, secrets and irreplaceable media to an independent encrypted destination. Use the [supported backup procedure](https://jellyfin.org/docs/general/administration/backup-and-restore/) and verify what is included. Restore the matching pre-upgrade state to roll back a migrated database.

**Higher availability.** Measure the causes of downtime before adding complexity. For long power or ISP outages, consider a second uplink or a separate site with an independently playable, authorized subset of favorites. Test failover and expect to reconcile watch history. Avoid two active servers writing the same Jellyfin database. A single home host still has failure points, even with a UPS and mirrored disks.

## Rollout and acceptance tests

1. **Inventory before spending.** Measure upload on three evenings, list simultaneous viewers, exact TVs and streaming boxes, audio systems, browsers, available disks, budget and the intended number of hours retained. Set a quality exception policy for older titles.
2. **Pilot the local path.** Configure private accounts, hardware acceleration and a set of authorized test clips. Test local and remote. Log first frame, seeks, subtitles, resume, HDR appearance and actual transcode reasons. Compare the hardest client with Plex or another player if needed.
3. **Establish the English workflow.** Deliberately test a forced-only track, a bad offset, an alternate cut, an absent track and a replacement. Each should be rejected or flagged until corrected. Verify the full track on the least capable player.
4. **Exercise failures.** In a test environment disconnect discovery services and confirm an already-published movie still plays. Simulate an unavailable mount with test media and ensure the system alerts without cleaning the library. Reboot, check automatic recovery, restore a backup separately and test a revoked viewer account.
5. **Add requests and pilot viewers.** Invite one household. Have them find a title, request a missing episode, start playback, turn on English, seek and report a problem without operator help. Measure how many interventions are needed.
6. **Compare sources independently.** Only after the baseline works, run the permitted search-source trial. Add a service if it closes measured gaps or improves recovery enough to justify cost, privacy and maintenance. Keep unverified items out of Watch.
7. **Expand or simplify.** Monitor for a month. If apps work and capacity is ample, stop adding services. If the bottleneck is upload, choose a compatible lighter rendition or better uplink. If hardware conversion is saturated, address the problematic client first, then consider hardware. If the collection is full, expand usable storage and backup capacity together.

For an optional local GPU test, run `node desktop-test.mjs <path-to-ffmpeg>` with a compatible NVIDIA GPU and FFmpeg build. The [experiment](desktop-test.mjs) generates temporary synthetic media, checks loopback range reads and compares conversion with and without burned-in captions. Keep raw machine reports outside the checkout.
