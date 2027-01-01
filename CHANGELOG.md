# Changelog

All notable changes to JazzTube are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.2.0] - 2027-01-01

- Open Archive beside Activity. Save a local collection, review vulnerable recordings and flag low peer counts. Export or import metadata without granting any rights.
- Play a local file, register a piece fingerprint and compare independent copies. Prepare trackerless torrent metadata only after checking redistribution rights.
- Read a single local qBittorrent observation on request with the updated Companion. No new required permissions or automatic sharing.

## [1.1.0] - 2027-01-01

- Save compatible videos in Firefox without installing a companion. See the resolution before downloading, or join compatible separate MP4 tracks locally up to 256 MiB.
- Request download, media host and native messaging permissions only for the chosen operation. Activity supports cancellation and shows browser downloads in their folder.
- Keep Best MKV, FLAC and upscaling available through the bundled companion. Reinstall it for the optional ArtCNN C4F32 animation model. Auto stays on FSRCNNX with a CPU fallback.
- Check Windows extraction, runtime versions, executable launch, shader integrity and folder access. Use existing aria2 installations without requiring one.
- Get the signed add-on from [Firefox Add-ons](https://addons.mozilla.org/addon/jazztube/). The GitHub XPI is an unsigned development build.

## [1.0.2] - 2026-12-06

- Open saved videos in the default media player from Activity.
- Fix the download folder launcher on Windows and allow browsing exports even if a media tool is unavailable.
- Show the configured destination and report moved or deleted exports.
- Bundle the companion download and privacy page introduced in the Firefox distribution. Rerun the companion installer after upgrading.

## [1.0.0] - 2026-12-03

First public release.

### Added
- Firefox WebExtension (Firefox 140+) with an in-page **JazzTube** button on YouTube videos and Shorts, a toolbar studio, export queue, Activity history and cancellation.
- **Original** export: best separate video and audio streams, packaged in Matroska without re-encoding.
- **Upscale** export to 1080p / 1440p / 4K / 8K bounds, respecting vertical video and display aspect ratio.
- Auto engine: Vulkan libplacebo with the bundled FSRCNNX shader above 1.3× and EWA Lanczos, with automatic CPU Spline36 fallback. 10-bit HEVC, CRF 16, frame timing passed through.
- Optional 24-bit / 96 kHz FLAC companion track via SoX resampling; the original audio stays the default track.
- Parallel fragment transfers (4 / 8 / 16) and optional aria2 byte-range downloads.
- HDR, wide-gamut, rotated, interlaced and unusual pixel formats keep the source video.
- Node.js native-messaging companion and installer for Windows (WinGet-assisted), macOS and Linux.

[1.0.0]: https://github.com/YehsukasThelomassus/JazzTube/releases/tag/v1.0.0
