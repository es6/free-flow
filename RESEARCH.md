# Free Flow • A private media server that plays what it promises

> **Updated for your desktop** — [Read the no-purchase plan and GPU test results first](DESKTOP.md). It supersedes the hardware shopping and large-library recommendations below for your 1 TB limit. This original report remains useful for troubleshooting, player comparisons and the alternative of a retained collection.

Research and build plan · 23 December 2026 · Intended for a small friends-and-family group

**Decision.** Start with Jellyfin on Linux, a local library and a tested English track for every published edition. Use Seerr for discovery and requests. Give viewers a short path from a poster to a playing video. Keep Gelato and AIOStreams in a separate personal experiment until they demonstrate a benefit. If the group struggles with its actual TV apps, run Plex against the same read-only sample and compare the experience before buying hardware or writing a new player.

**The tradeoff.** Discovery can span a much larger catalog than the library you can play immediately. A new request might take time or remain unfulfilled. In exchange, an upstream outage or disappearing cache entry need not interrupt a movie already on the server. A 512 GB mini PC can host the software and a small library. A dependable large 4K collection takes separate storage.

**Reading guide.** For today's playback issues, start with sections 4 and 6. For a new build, read sections 2, 7 and 8, then use the rollout checklist in section 11. Section 5 covers sources and service rules. Section 10 outlines the proposed website changes.

**Scope.** I used the supplied description, the photographed diagram, upstream documentation, software configuration, release notes and issue fixes. I had no instance configuration, server logs, test titles, household device list or measured internet speeds. The findings below are testable explanations and design recommendations. No live source was benchmarked, no friend's account was accessed, and no infrastructure was deployed. Use material you have permission to obtain and stream to this group. That permission and each service's account rules are separate questions.

## 1. What actually happens after someone clicks Play

### Your friend's design

| Step | Component | What success proves | What can still fail |
|---|---|---|---|
| 1 | Jellyfin client and server | A user has access to an item | A poster may represent metadata alone |
| 2 | Gelato | Search or a catalog import created a library entry | The chosen edition or episode may have no usable source |
| 3 | AIOStreams | Add-ons returned candidates, which passed some selection rules | Filters, duplicate removal, slow providers or a stale list can leave a poor choice |
| 4 | Search add-on and cache provider | The service located a particular file or reports it cached | The entry can expire, be removed, reference the wrong file in a pack or fail to open |
| 5 | Gelato, Jellyfin and FFmpeg | The server can open and inspect the stream | The client may need a different container, audio track, video codec or caption format |
| 6 | TV, browser or app | The first frame arrived | Seeking, sustained throughput, HDR rendering or captions may still fail |

This is a logical flow. A provider check can happen inside an add-on, and probing can start when you open the details page. The [Stremio protocol](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md) treats catalogs, metadata, streams and subtitles as distinct resources. [Gelato](https://github.com/lostb1t/Gelato) imports selected catalogs and resolves streams on demand. [AIOStreams](https://github.com/Viren070/AIOStreams) coordinates add-ons, filters and services. Jellyfin handles users, libraries, progress, playback negotiation and conversion as well as serving a web player.

A remote viewer of a proxied 40 Mbps original consumes roughly 40 Mbps down **and** 40 Mbps up at the server, before overhead. Transcoding the output to 10 Mbps relieves the upload side while the original still arrives at its original rate. A local file eliminates the inbound internet transfer. A viewer on the same home LAN also avoids the outbound internet leg.

### The photograph shows a different design

The diagram shows **acquisition before playback**. [Prowlarr](https://wiki.servarr.com/prowlarr/quick-start-guide) maintains indexer settings. Sonarr manages series and Radarr manages movies. They can hand a selected release to a download client, then import it into a library. Plex in the diagram can be replaced with Jellyfin. Lidarr handles music and adds nothing to this video use case. The advertised seedbox speed says nothing about a home uplink. The import manager generally organizes and renames the files. See the [Servarr Docker guide](https://wiki.servarr.com/docker-guide) and [Sonarr import behavior](https://wiki.servarr.com/sonarr/faq).

Persistent storage is the important decision. A folder of links, a cloud mount and a folder of complete local files look similar to a player but have very different failure modes. Neither a download client nor an indexer is necessary if you already have a suitable library.

## 2. Proposed layout

~~~text
Private viewers ── permitted app ports ──┬── Jellyfin ── read-only published media
                                         │       └────── local database and transcode SSD
                                         └── Seerr ───── requests and status
                                                            │
Administrator ── review and permitted acquisition ───────────┘
       │
       └── staged file → verify edition, video and English → publish → rescan

Optional personal lab ── separate Jellyfin + Gelato → AIOStreams → permitted services
~~~

**Start small.** A Linux host with [Docker Compose and the official Jellyfin image](https://jellyfin.org/docs/general/installation/container/), local persistent configuration, separate cache, read-only media and private remote access is enough to measure playback. Add [Seerr](https://docs.seerr.dev/) when the group wants requests. Keep a simple manual review process while building the first collection.

**When the library grows**, add Radarr and Sonarr if their management features save time. Add Bazarr for ongoing English track management. Prowlarr is useful only if you use multiple compatible indexers. These services work in the background. Turning them off should leave a published film playable. Put incomplete downloads outside every Jellyfin library. A single consistent filesystem beneath the import manager helps hardlinks and atomic moves. Give each container access only to the paths it needs.

**Make publication explicit.** With automation, let the managers and subtitle worker operate on a managed library outside the viewer's tree. After checks pass, create a release folder in staging on the published filesystem, include the exact sidecars, and rename the complete folder into place. Use hardlinks for unchanged large files on the same filesystem if appropriate. A hardlink shares the underlying bytes, so prohibit in-place edits and replace whole files on upgrades. Prefer independent copies or snapshots if you need isolation. Coordinate removals, revalidation and free-space accounting. With a small library, just stage and move manually.

**Keep Seerr honest.** Its [media server scan](https://docs.seerr.dev/using-seerr/settings/mediaserver/) should see the published libraries. [Linked managers](https://docs.seerr.dev/using-seerr/settings/services/) can also influence status. Gelato's [Seerr webhook](https://github.com/lostb1t/Gelato#seerr-requests) can make an approved title appear available on the next scan purely through a catalog entry. Avoid that webhook on the shared instance. If the interface promises “Verified”, derive that badge from your own file and playback checks. Treat Seerr's status as a request or inventory signal.

## 3. Which server and player to use

| Candidate | Good reason to use it | Tradeoff for this group | Verdict |
|---|---|---|---|
| [Jellyfin](https://jellyfin.org/downloads/clients/all/) | Local accounts, no official client subscription, hardware acceleration and flexible integration | You own updates, remote access and device testing | First choice for a private library |
| [Plex](https://support.plex.tv/articles/requirements-for-remote-playback-of-personal-media/) | Worth testing when TV onboarding and client consistency dominate | For affected remote video clients the server admin's Plex Pass covers users, otherwise each viewer needs an eligible pass. Account and feature dependencies matter | Best alternative to trial on the hardest household TV |
| [Emby](https://www.emby.media/support/articles/Premiere-Feature-Matrix.html) | Integrated server and apps with in-player subtitle search | Premiere and app unlock rules vary. Hardware acceleration and several playback features have paid restrictions | Trial if a particular client solves a demonstrated issue |
| [Stremio with AIOStreams](https://github.com/Viren070/AIOStreams/blob/main/packages/docs/content/docs/faq.mdx) | A simpler personal test of the same add-ons with fewer server plugin layers | Remote availability, account terms and player-specific compatibility still apply | Control test for Gelato and personal discovery |
| [Remux](https://github.com/lostb1t/remux) | Jellyfin-compatible server combining local, WebDAV and add-on sources | Compatibility with the group's specific clients, migrations and backup process needs testing | Interesting second experiment for a mixed catalog |
| [Infuse](https://support.firecore.com/hc/en-us/articles/360006462093-Streaming-from-Plex-Emby-and-Jellyfin) or [Kodi with Jellyfin](https://jellyfin.org/downloads/clients/all/?platform=Kodi) | Change the playback client while keeping one library | Separate client setup and potential client costs. Infuse Direct Mode describes browsing. Verify playback separately | Try before migrating servers |

Plex has a real subtitle advantage worth testing. [Auto-Sync](https://support.plex.tv/articles/auto-sync-subtitles/) analyzes the primary audio and adjusts compatible external SRTs. It requires server-side analysis, a supported player, an admin Plex Pass and qualifying viewer access for this feature. A remote streaming entitlement alone does not give every friend Auto-Sync. It cannot supply missing dialogue or repair the wrong edit.

**How to pick a winner.** Put the same six permitted files on Jellyfin and the alternative in read-only mode. Test an ordinary 1080p file, 4K HDR, 4K to SDR, styled subtitles, bitmap subtitles and a dubbed episode. Measure time from invitation to first play, failures, manual steps, correctness after seeking and simultaneous playback. If only one client fails on Jellyfin, price replacing that client before replacing the whole platform.

## 4. Diagnose the missing options before adding sources

Start with one failing movie, one episode and one known-good control on the same device. Record the title ID, year, season and episode, selected version, language, app version and time. Compare the same version across devices. If you only have a viewer account, you can do the playback comparisons. The operator of the instance needs to check admin settings and redacted logs.

| What you see | First test | What to do with the result |
|---|---|---|
| Search can't find a title | Compare metadata ID, alternate name and release year. Check catalog search in AIOStreams and library visibility in Jellyfin | Confirm a search-capable metadata add-on, such as TMDB, and a separate stream add-on. Refresh Gelato catalogs after configuration changes |
| Poster exists, no options | Compare the exact episode ID in the upstream add-on, AIOStreams and Gelato | If the first is empty, check episode order, release date and coverage. If only AIOStreams is empty, inspect its filter statistics |
| Too few versions | Check result limits, duplicate rules, format and language requirements, plan limits and timeouts | Change one setting at a time on a copied profile. Compare cold and warm searches |
| AIOStreams shows a choice, Jellyfin doesn't | Compare fresh results with Gelato's cached list, then inspect Jellyfin Web after the probe completes | Verify user-specific add-on, plugin compatibility and client version picker. Check the same title on a second client |
| A choice exists but fails immediately | Compare automatic Play with explicitly selecting that version. Check file and cache status and whether a probe opens it | Distinguish an expired link, provider denial, wrong file and invalid media from a decode error |
| Starts but stalls on seek | Try the same position in a local copy, then a remote client | For progressive files inspect [range support](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Range_requests) and partial responses. For HLS inspect playlist and segment errors. Check timeouts, throughput and transcode speed |
| Playback works until captions turn on | Compare Off, full English SRT, then original image or styled subtitles | A new video transcode implicates caption rendering or client support. A wrong offset with smooth video points to matching |
| One household fails, others work | Repeat on its browser and another app, then on the same device on a different network | Check the actual client, remote bitrate setting, display and audio chain, network route and Wi-Fi |

### Specific settings with high diagnostic value

1. In the [AIOStreams troubleshooting guide](https://github.com/Viren070/AIOStreams/blob/main/packages/docs/content/docs/troubleshooting.mdx), the Advanced interface exposes **Results → Also in the list → Statistic Streams**. Select filter statistics and **Show Filter Stats on No Streams**. Check the raw count, which rules removed results, add-on errors and response time. Use this in an operator test profile.
2. Prefer English when ranking audio. A required filename language can eliminate files without language tags, and a film with original Japanese audio may have excellent English captions. Enforce the English caption requirement on **verified tracks**. Check digital release rules, exact episode matching, year, size, codec, resolution limits and any preset that only returns a few choices. Preserve safeguards against wrong episodes. Check inclusion overrides that can let uncached results through.
3. In [Gelato's playback configuration](https://github.com/lostb1t/Gelato/blob/main/Config/config.html), test pre-play probing and automatic fallback. The inspected implementation can try the first three streams when it detects dead or video-less candidates. An explicitly selected version stays selected. It cannot promise seamless recovery mid-film. A separate live track-list refresh option depends on a web plugin. First try reopening the page after probing.
4. The inspected Gelato configuration defaults to a one-hour stream cache. Saving settings clears it according to the [project FAQ](https://github.com/lostb1t/Gelato#faq). Retest a stale result once, then adjust cache lifetime only if that explains the failure. Do not purge the library to refresh a link. Review add-on caches separately.
5. Check versions before migrating. [Jellyfin 12](https://jellyfin.org/posts/jellyfin-release-12.0/) moved subtitle configuration to each library and changed subtitle handling. [Gelato's migration instructions](https://github.com/lostb1t/Gelato#usage) call for the final compatible 10.11 plugin and a clean shutdown before moving an older installation to 12. Take a restorable backup before any upgrade. Verify the [server release](https://github.com/jellyfin/jellyfin/releases/latest) and [plugin ABI](https://github.com/lostb1t/Gelato/blob/main/build.yaml) together on the day of installation.

## 5. Source strategy and sharing constraints

| Option | What it contributes | What to measure |
|---|---|---|
| Existing local files and authorized publisher downloads | Stable bytes, inspectable tracks and offline playback at home | Exact edition, quality, rights to share, required disk and backup space |
| [Torrentio](https://torrentio.strem.fun/configure) | Searches aggregated torrent listings, with provider and quality options | Which permitted titles survive matching and actually open, plus latency and stale hits |
| [Comet](https://github.com/g0ldyy/comet) | Configurable scraper with multiple upstreams and Torznab support | Unique good results after duplicates, maintenance cost, enabled upstreams and privacy settings |
| [MediaFusion](https://github.com/mhdzumair/MediaFusion/blob/main/docs/configuration/content-sources.md) | Multiple ways to collect and index listings | Coverage of genuinely missing titles. Some configurations query Torrentio too |
| [Prowlarr](https://wiki.servarr.com/prowlarr/quick-start-guide) with authorized feeds | One place to manage indexers for acquisition tools | Reliable import success, correct categories, independent coverage and retry behavior |
| Real-Debrid or TorBox | A service may already have the file available to the account | Actual open and seek success, retention, terms, concurrency and recovery when missing |

**My order of preference.** Use complete local files for the shared library. For personal add-on testing, use one baseline search source, compare Comet side by side, then try MediaFusion on the remaining gaps. Comet can query Torrentio and MediaFusion. Three names may represent one upstream listing. Neither the number of results nor the number of paid accounts measures independent coverage. Avoid circular configurations in which a source ultimately queries itself. Self-hosting gives control over configuration and logs, while introducing its own operating burden and leaving upstream dependencies intact.

[An uncached result](https://github.com/Viren070/AIOStreams/blob/main/packages/docs/content/docs/faq.mdx) may need to be fetched before it plays. Separate it from instant choices. An entry with seeders still needs the correct file and working delivery. For an interactive lookup, start experiments near five seconds per primary add-on, put slow backups in a second group and compare the total elapsed time. Keep background searches out of the viewer's wait. For a title with no suitable authorized source, offer a request, a waitlist or a link to an authorized provider where available.

### Provider terms matter for family use

- [Real-Debrid's terms](https://real-debrid.com/terms?lang=en) reserve the account for its holder, prohibit sharing accounts and generated links, and place conditions on dedicated servers, VPS and cloud use. A proxy presenting a single IP does not establish permission.
- The [TorBox multi-IP help article](https://support.torbox.app/en/articles/9836406-can-i-use-my-account-with-many-different-ip-s) says friends and family can share. Its [terms under account security](https://torbox.app/policies/terms) restrict sharing the account, tokens, capacity and paid features without express written permission. The terms also allow cache removal. Get specific written confirmation for the proposed multi-household server before relying on it. Keep credentials private in every case.
- Neither provider is necessary for local playback. Neither gives a guarantee that a catalog title will remain available or that a particular work can be redistributed. Only enable sources and uses you are authorized for.

### A reproducible test of source quality

Use **30 specific, permitted titles or episodes** with known identities. Include 6 current, 6 older or less common, 6 episodic including a special, 4 international, 4 with multiple edits and 4 difficult HDR or subtitle cases. Use a verified local copy for controls where available. Test each source alone, then the combined result, using the same downstream service, settings and client. Repeat at different times across three days. Distinguish a cold query from a repeat. Rotate the order because playing a candidate can change its cache status.

A pass requires the right edition or episode, acceptable picture and audio, first frame, two successful seeks, and accurate full English captions. Record failures even when no candidate appears. Compare the share of passing cases, 95th-percentile successful start time, failures by stage and titles passed **only** by the added source. A source delivering 100 duplicates and zero new passes may be expendable unless it demonstrates independent recovery during an outage. A few dozen tests help select components but cannot establish a 99.9% guarantee.

Use [the trial log](TRIALS.csv) for paired observations. Replace case IDs with non-sensitive aliases if needed. Add rows for other providers, clients and repeat runs. Keep secrets, account details, private URLs and raw manifests out of the log.

## 6. Make full English subtitles a release requirement

### First check for the reported Gelato problem

Two upstream fixes closely match a real failure mode. [PR 375](https://github.com/lostb1t/Gelato/pull/375) added filename and size, plus hash when available, to manual subtitle searches. [PR 385](https://github.com/lostb1t/Gelato/pull/385) added file-specific details for automatic downloads after probing. Its author describes one case where the automatic result was up to four seconds off while manual search worked. These changes appear in [0.26.31.0 and 0.26.31.1](https://github.com/lostb1t/Gelato/releases). The general scheduled task was still described as title-based. The installed version and a repeatable comparison would tell us whether this explains your friend's issue.

**Test now with ordinary viewer access.** Choose one affected edition. Note the filename or version, the English track and an early line of dialogue. Compare embedded English, automatically selected English and a manually searched English track if the client offers it. Repeat near the middle and end. Seek back and resume. Repeat the same version in a second app. If manual beats automatic, test the plugin fixes. If a single app fails, investigate its renderer. If every app drifts equally, replace or resync the track.

### For media on your own disk

1. **Inventory at import.** Use [ffprobe](https://ffmpeg.org/ffprobe.html) to read streams, language and disposition flags, duration, codecs and color metadata. Inspect the actual content of unknown tracks. Confirm the audio is the intended program and the English track contains the full feature. Check timecodes and that cues still exist late in the movie.
2. **Preserve good originals.** Prefer a professionally authored, matching embedded or external track. Keep the original PGS or styled ASS when significant for placement, signs or overlapping speakers. Add a portable UTF-8 English SRT alongside it when possible. Converting ASS to plain text sacrifices styling. Bitmap subtitles require OCR or another text source.
3. **Automate one writer.** For a simple library use [Jellyfin's Open Subtitles and Subtitle Extract plugins](https://jellyfin.org/docs/general/server/plugins/) where compatible. Extraction can reduce startup delay for embedded tracks. For managed libraries use [Bazarr](https://wiki.bazarr.media/Getting-Started/Setup-Guide/) with Radarr and Sonarr, mount the same paths and grant the worker appropriate write access in staging. Jellyfin can stay read-only. Avoid simultaneous sidecar writers. If using Jellyfin to download files, verify that its configured destination is writable.
4. **Set the right policy.** In [Bazarr settings](https://wiki.bazarr.media/Additional-Configuration/Settings/Subtitles/), assign an English language profile to existing and new items, retain language suffixes, request full dialogue and keep SDH as a distinct option. If PGS or VobSub presence stops the text search, ignore those formats when evaluating coverage. Use a provider account such as [OpenSubtitles.com](https://wiki.bazarr.media/Troubleshooting/OpenSubtitles-migration/) plus an independent provider allowed for your use if tests show gaps. Watch quotas and authentication failures. Prefer release or hash matches and review low-confidence results. Bazarr can inspect some .strm links. That does not establish that a virtual Gelato item has a stable, managed media file.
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

## 7. Picture, audio and client strategy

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

**One master first.** Enable tested hardware transcodes for exceptions. Pre-encode a second 1080p SDR version only for repeatedly troublesome files or households. For a handful of titles use Jellyfin's version naming. The default version can be the highest resolution, so verify selection on each app. If using Seerr to manage separate ongoing 4K and non-4K requests, its [services guide](https://docs.seerr.dev/using-seerr/settings/services/) calls for separate manager instances for the two tiers. Avoid that operational cost until justified.

## 8. Hardware and bandwidth sizing

These starting designs require load testing. Size the system with the slowest supported device and the busiest viewing hour. Do not buy a GPU until a real test shows that the existing decoder, encoder or tone mapper is the bottleneck.

| Plan | Compute and disk | Best fit |
|---|---|---|
| Pilot | Reuse a recent computer with a supported GPU. A 512 GB SSD can hold the system, database, cache and a small sample | Establish client behavior and realistic uplink before spending money |
| Low-power library | Intel N100-class mini PC, 16 GB RAM, 512 GB SSD, separate media disk or NAS, wired gigabit | Mostly Direct Play, occasional conversion. Stress-test HDR plus subtitles |
| My default for a new family build | Modern non-F Intel Core i5 with enabled integrated graphics, 16–32 GB RAM, 512 GB–1 TB SSD, expandable case and two equal 8–16 TB drives mirrored, UPS | More room for audio conversion, library jobs, multiple users and local media growth. Verify the iGPU and codecs for the exact model |
| Growth | Separate storage and playback hosts only when capacity, heat, noise or maintenance justifies it. Consider an Intel Arc card if measured conversions need it | Adds a network dependency. Keep the database local and plan for mount failures |

Jellyfin's [hardware guidance](https://jellyfin.org/docs/general/administration/hardware-selection/) includes the N100 and modern Intel options. For Linux follow its [Intel acceleration guide](https://jellyfin.org/docs/general/post-install/transcoding/hardware-acceleration/intel/). Map the correct GPU render device such as `/dev/dri/renderD128` and host render group into the container, select QSV and supported codecs, and test a forced lower-bitrate transcode. Verify GPU activity with `intel_gpu_top` and the actual FFmpeg command. Confirm that speed remains above real time with room to spare during simultaneous starts, seeks and HDR-to-SDR mapping. Try image burn-in separately. An enabled checkbox proves very little.

### Storage in decimal units

For a two-hour film, total average bitrate in Mbps multiplied by 0.9 gives approximate GB. One TB is 1,000 GB here. The following examples reserve 20% free space, assume one copy and exclude OS, database, independent backup, filesystem overhead and temporary transcodes. When storage is shared with the OS, subtract its allocation first.

| Illustrative total bitrate | GB per 2 h | 512 GB dedicated | 8 TB usable | 16 TB usable |
|---|---:|---:|---:|---:|
| 10 Mbps | 9 | 45 | 711 | 1,422 |
| 25 Mbps | 22.5 | 18 | 284 | 568 |
| 40 Mbps | 36 | 11 | 177 | 355 |
| 60 Mbps | 54 | 7 | 118 | 237 |
| 80 Mbps | 72 | 5 | 88 | 177 |

A pair of mirrored 8 TB drives offers roughly 8 TB before overhead. For example, 100 two-hour 40 Mbps movies plus 500 45-minute episodes at 10 Mbps take about 5.29 TB. Including the 20% free-space target requires about 6.61 TB usable. A second 10 Mbps version of every movie adds 0.9 TB before headroom. This is why I would start with a measured sample and selective second versions. A mirror provides continuity after a disk failure. It cannot undo deletion, corruption, theft or fire.

### Internet throughput

Measure sustained upload over Ethernet during peak hours. Set a tentative media budget of 70% of the measured rate and divide by simultaneous remote viewers. This extends [Jellyfin's guidance for slower links](https://jellyfin.org/docs/general/administration/hardware-selection/) as a conservative planning assumption. Leave room for variable bitrate peaks, protocol overhead and other household traffic. Test from the receiving household too. For Direct Play the file bitrate approximates the outgoing bitrate. For a transcode use the **outgoing** rate in the network calculation and the **original** rate for storage.

| Sustained upload | 70% media budget | Each of 3 remote viewers | Planning implication |
|---|---:|---:|---|
| 20 Mbps | 14 Mbps | 4.7 Mbps | A strict high-quality 1080p floor for three people is doubtful |
| 50 Mbps | 35 Mbps | 11.7 Mbps | Test efficient 1080p versions and stagger demanding sessions |
| 100 Mbps | 70 Mbps | 23.3 Mbps | Three 40 Mbps originals exceed capacity. One 40 and two 10 Mbps streams fit on average |
| 300 Mbps | 210 Mbps | 70 Mbps | Several high-quality streams are plausible if routes and devices cooperate |
| 1,000 Mbps | 700 Mbps | 233.3 Mbps | Check home network, destination, disk throughput and conversions next |

Three simultaneous 40 Mbps originals call for about **172 Mbps measured upload** at this budget. Test peak scenes before committing. A 40 Mbps stream uses approximately 18 GB per hour of outbound traffic. If the home connection remains restrictive, compare a faster uplink with hosting an authorized replica elsewhere. Count storage, outbound transfer, backups, privacy and provider restrictions before deciding.

## 9. Private access, operations and uptime

### Access policy

1. Prefer [Tailscale with Jellyfin](https://jellyfin.org/docs/general/post-install/networking/tailscale/) on supported devices. [Apple TV](https://tailscale.com/docs/install/appletv) and [Android devices](https://tailscale.com/docs/install/android) are candidates. Check the [plan's user limit](https://tailscale.com/docs/account/manage-plans/free-plans-discounts) for your group. Keep a local path for home viewing during an internet outage.
2. Prefer [sharing just the media device](https://tailscale.com/docs/reference/inviting-vs-sharing) or a dedicated group with [explicit grants](https://tailscale.com/docs/reference/syntax/grants). Allow the intended playback and request ports only. Review broad existing grants because adding a narrow rule cannot cancel other permissions. Verify from a viewer device that the NAS, management interfaces and other machines are unreachable. Check [direct versus relayed connections](https://tailscale.com/docs/reference/connection-types) during remote tests. A relay can become the limiting link.
3. Give each person a unique non-admin Jellyfin login. Disable broad library access and grant only the intended libraries. Restrict deletion, downloads, other-user control and administrative functions. Verify with a fresh account. Keep a separate administrator login and use multifactor authentication on the network identity. Revoke network and app access together. See [Jellyfin users](https://jellyfin.org/docs/general/server/users/adding-managing-users/).
4. If a TV cannot join the private network, first consider a compatible streaming box. A public HTTPS endpoint with private accounts is a different exposure choice. If accepted, use a maintained [reverse proxy](https://jellyfin.org/docs/general/post-install/networking/reverse-proxy/), TLS, WebSockets, narrowly trusted proxies, restricted backend ports and redacted query strings. Keep admin services and metrics private. Test native logins before adding browser-only single sign-on. Use the private option if the endpoint itself must stay invisible to outsiders.
5. Keep credentials out of client code, logs, screenshots and source control. Treat add-on manifest URLs as secrets. [Gelato's RemuxDB integration](https://github.com/lostb1t/Gelato#remuxdb) can send title identifiers, a random install ID and, when contributing, file and torrent metadata. Disable both lookup **and** contribution for a private lab if that sharing is unwanted. Disable unnecessary plugins and leave local-network source access off unless required and reviewed.

### Operate to a measurable objective

| Measure | Starting target | How to check |
|---|---|---|
| Remote availability | Aim for 99.9% over 30 days, about 43 minutes of downtime | A private off-site probe checks the real route and a known-good file. Count power, ISP and planned outages consistently |
| Playback starts on verified items | Aim for at least 99% successful starts. Track raw counts at low volume | Record starts, failures and reasons. Separate remote and LAN, original and converted |
| Time to first frame | Initial 95th percentile goals of 3 seconds on LAN and 8 seconds remote | Measure click to visible video, distinguish cold and warm starts and report failed attempts separately |
| Caption coverage | 100% of editions labeled verified have a reviewed full English option | Recheck after every replacement. Log forced-only and badly timed tracks as failures |
| Catalog coverage | Report fulfilled eligible requests divided by eligible requests and time waiting | Count unavailable requests separately, including age and reason. Never inflate success by dropping the hard titles |
| Recovery | Aim for less than 24 hours of lost configuration changes. Time a full restore | Nightly versioned backups and a quarterly test on an isolated instance |

**Monitoring.** [Jellyfin's health endpoint](https://jellyfin.org/docs/general/networking/monitoring/) checks HTTP and database availability. The [deployment guide](https://jellyfin.org/docs/general/installation/advanced/kubernetes/) shows the probe path. It can pass while every movie is missing. Check the expected mount and a sentinel file independently. Use a limited test account and a short rights-cleared sample for periodic playback checks, including a seek and fetching an English cue. Add a second sample that forces conversion. A file read alone cannot verify decoding, subtitle display or audio. Run real-device checks after updates. Alert on disk health, free space, transcode failures, repeated playback errors and missed backups. Allow for migrations during startup to avoid restart loops.

**Recovery.** Put the server, storage, router and modem or fiber terminal on battery backup with graceful shutdown. Configure automatic power recovery and restart policies. Verify media mounts before starting Jellyfin or running cleanup tasks. [Jellyfin warns](https://jellyfin.org/docs/general/administration/storage/) that some maintenance can remove entries when storage is missing. Keep application data on a local SSD, separate from growing transcode files. Back up deployment definitions, user state, databases, custom metadata, captions, secrets and irreplaceable media to an independent encrypted destination. Use the [supported backup procedure](https://jellyfin.org/docs/general/administration/backup-and-restore/) and verify what is included. Restore the matching pre-upgrade state to roll back a migrated database.

**Higher availability.** Measure the causes of downtime before adding complexity. For long power or ISP outages, consider a second uplink or a separate site with an independently playable, authorized subset of favorites. Test failover and expect to reconcile watch history. Avoid two active servers writing the same Jellyfin database. A single home host still has failure points, even with a UPS and mirrored disks.

## 10. Where custom coding earns its keep

**Start with two destinations.** “Watch” should show the published Jellyfin library, Continue Watching and recently added titles. “Discover & request” should use Seerr and show a clear status for other titles. Keep raw add-on names, hashes, filenames and provider errors out of the family interface. If this solves the original problems, keep the design simple.

**The first custom feature I would build is a verification queue.** It should run after imports and whenever a file changes. This would require custom development alongside Jellyfin and Seerr. Record the stable movie or episode identifier, edition, file fingerprint, actual video and audio properties, full English track and last verification. Keep per-device checks separate from general file readiness. Invalidate the record on replacement and mark the media offline when storage disappears. Preserve a previously working edition during a failed upgrade.

| What the viewer sees | Required evidence | Primary action |
|---|---|---|
| Available in 4K HDR · English | Local edition passed checks. Client compatibility still matters | Play best compatible version |
| 1080p SDR recommended | A tested lighter version fits the device or remote link | Play 1080p, with original available when appropriate |
| Preparing English captions | File exists but full English is missing or needs review | Follow request |
| Requested or awaiting release | Request recorded without a verified copy | View status |
| Temporarily offline | Published storage or playback check failed | Retry or report |
| Unable to fulfill | No suitable source or rights for this group | Explain briefly and offer an authorized alternative where possible |

Provide “Report a problem” for wrong episode, bad timing, no captions, wrong audio or buffering. With user consent, attach the version ID, client, playback position and transcode reason. Do not attach tokens or full request URLs. Minimize playback history retention. Give admins separate views of failures and unresolved requests. A [Jellyfin SDK integration](https://typescript-sdk.jellyfin.org/classes/generated-client.SessionApi.html) should enforce each user's permissions, including on search results. Keep privileged API keys server-side. Leave playback negotiation, seeking, progress and TV apps with the platform until you can demonstrate a specific limitation.

## 11. Rollout and acceptance tests

1. **Inventory before spending.** Measure upload on three evenings, list simultaneous viewers, exact TVs and streaming boxes, audio systems, browsers, available disks, budget and the intended number of hours retained. Set a quality exception policy for older titles.
2. **Pilot the local path.** Configure private accounts, hardware acceleration and six sample files from section 3. Test local and remote. Log first frame, seeks, subtitles, resume, HDR appearance and actual transcode reasons. Compare the hardest client with Plex or another player if needed.
3. **Establish the English workflow.** Deliberately test a forced-only track, a bad offset, an alternate cut, an absent track and a replacement. Each should be rejected or flagged until corrected. Verify the full track on the least capable player.
4. **Exercise failures.** In a test environment disconnect discovery services and confirm an already-published movie still plays. Simulate an unavailable mount with test media and ensure the system alerts without cleaning the library. Reboot, check automatic recovery, restore a backup separately and test a revoked viewer account.
5. **Add requests and pilot viewers.** Invite one household. Have them find a title, request a missing episode, start playback, turn on English, seek and report a problem without operator help. Measure how many interventions are needed.
6. **Compare sources independently.** Only after the baseline works, run the permitted search-source trial. Add a service if it closes measured gaps or improves recovery enough to justify cost, privacy and maintenance. Keep unverified items out of Watch.
7. **Expand or simplify.** Monitor for a month. If apps work and capacity is ample, stop adding services. If the bottleneck is upload, choose a compatible lighter rendition or better uplink. If hardware conversion is saturated, address the problematic client first, then consider hardware. If the collection is full, expand usable storage and backup capacity together.

### Using the trial log and scorer

[TRIALS.csv](TRIALS.csv) has 30 aliases across four source configurations, with no fabricated results. It works for other comparisons too. Replace source names consistently to test alternative server stacks. Duplicate records for new runs or clients and give each a unique combination of case, run, client and source.

- Enter `pass` only after the complete acceptance test in section 5, `fail` for any unsuccessful trial and leave untested rows blank. A missing result after an actual search is a failure. Use plain positive numbers for measured seconds.
- Record actual video, audio, English track type and sync, and playback mode. Use short failure labels such as `catalog`, `filter`, `cache`, `open`, `wrong_cut`, `seek`, `caption` or `buffering`. Keep the header and UTF-8 comma-separated format.
- From this folder run `node score.mjs TRIALS.csv Torrentio` with Node 18 or newer. Substitute your baseline name when needed. [The scorer](score.mjs) reads local data only. It uses the explicit pass/fail judgments, excludes blank trials and computes nearest-rank p95 on successful timed starts. It groups failures by stage.
- Gains and losses count **paired trials** against the baseline for the same case, run and client. A gain means the alternative passed when the baseline failed. Repeated trials are counted separately. A paired gain does not imply exclusivity across all sources. Compare the combined set with one source removed to isolate that source's incremental benefit. Keep hardware, client and network constant for a fair comparison.

**Decision to revisit after the pilot.** If the group mostly watches on one TV ecosystem, the best investment might be a compatible client, more upload capacity or extra disks. The useful evidence is a specific failure on a specific file and device. That is the point at which a platform switch or custom player becomes worth evaluating.
