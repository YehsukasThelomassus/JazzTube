<p align="center"><img src="extension/mark.svg" width="96" height="96" alt="JazzTube logo"></p>

<h1 align="center">JazzTube</h1>

<p align="center">
  <a href="https://github.com/YehsukasThelomassus/JazzTube/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/YehsukasThelomassus/JazzTube"></a>
  <a href="https://github.com/YehsukasThelomassus/JazzTube/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/YehsukasThelomassus/JazzTube/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-c6ff6a"></a>
  <img alt="Firefox 140+" src="https://img.shields.io/badge/Firefox-140%2B-FF7139?logo=firefoxbrowser&logoColor=white">
</p>

JazzTube adds a download control to YouTube videos and Shorts in desktop Firefox. [Install the signed Firefox extension](https://addons.mozilla.org/addon/jazztube/), open a video you have permission to save, then click **JazzTube** beside the player or on the toolbar.

[Setup guide](https://yehsukasthelomassus.github.io/jazztube/) · [Archive guide](ARCHIVE.md) · [Try the preservation study](https://yehsukasthelomassus.github.io/archive/)

## Preserve a performance

Open **Archive** to save a catalogue entry, check independent copies and flag low peer counts. Play a local file or compare it against a registered reference. Verified material cleared for public redistribution can be prepared for a torrent client. Nothing seeds by itself. [How it works](ARCHIVE.md)

## Choose a download

| Choice | What you get | Setup |
| --- | --- | --- |
| Download · Single file | One MP4 or WebM, with the resolution shown before download | Firefox download permission |
| Download · Join tracks | Separate compatible H.264 and AAC tracks joined into an MP4 in Firefox, without re-encoding | Firefox download permission and access to YouTube’s Google Video media hosts |
| Best MKV | Best available video and audio selected by yt-dlp and remuxed into an MKV | Local companion |
| Upscale or extra 96 kHz FLAC | Local video or audio processing with the original audio preserved | Local companion |

Single file is the default when available. Choose **Firefox quality** for a higher-resolution browser merge when offered. Firefox joins one pair at a time, up to 256 MiB of combined input, and needs additional memory for the output. It requires direct URLs and compatible fragmented MP4 layouts. Some videos provide only separate, session-specific or unsupported streams. If Firefox cannot save a video, try refreshing the page or choosing **Best MKV**. JazzTube does not promise every video or quality will be available.

No installer runs when the extension opens. Firefox requests the permissions for the method you choose. In **Activity**, selecting a Firefox download reveals the file in its folder. Selecting a companion export opens it in your default media player. Clearing Activity leaves saved files and Firefox's own download history intact.

## Optional Windows companion

1. Open **Setup and help** in JazzTube, expand **Install or repair the companion** and save the ZIP. Alternatively, get **JazzTube-1.1.0.zip** from [GitHub releases](https://github.com/YehsukasThelomassus/JazzTube/releases).
2. Choose **Extract All**. Run **Install JazzTube.cmd** in the extracted folder as your regular Windows user. It locates Node.js 22+, yt-dlp, FFmpeg and ffprobe, and uses WinGet for missing packages. It uses aria2 only if already installed.
3. Return to JazzTube and select **Check connection**. Existing users can keep their working companion for previous features. Rerun setup to add ArtCNN or repair a missing tool. See [troubleshooting](COMPANION.md).

Use the signed AMO distribution for normal browsing. The GitHub-built XPI is intended for development and temporary installation; it is not a substitute for the Mozilla-signed add-on. [Mozilla temporary installation guide](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)

## Export controls

| Control | Behavior |
| --- | --- |
| Best MKV | Selects the best available separate video and audio streams, with a combined-stream fallback. Packages them in Matroska without re-encoding. |
| Upscale | Fits within 1080p, 1440p, 4K or 8K bounds, respecting vertical video and display aspect ratio. Sources that meet or exceed the bounds keep their original video stream. |
| Auto engine | Uses a Vulkan GPU for scaling. The bundled 16-feature FSRCNNX model reconstructs luminance above 1.3× enlargement, and EWA Lanczos handles the final size. Smaller enlargements use EWA Lanczos directly. If GPU processing fails, JazzTube retries with CPU Spline36. |
| ArtCNN engine | Optional C4F32 model for animation above 1.3× on both axes. Shader compilation can take a while on first use. Falls back to Auto if the GPU cannot run the model. |
| CPU engine | Resizes using zimg Spline36 with error-diffusion dithering. Both processing modes encode 10-bit HEVC at CRF 16 and pass through frame timing. |
| Audio tracks | Copies the downloaded audio stream. Choosing **Original + 96 kHz FLAC** adds a 24-bit track using 28-bit precision SoX resampling when the input is below 96 kHz. The original remains the default. The resampled track contains the same recorded bandwidth. |
| Parallel transfers | Uses 4, 8 or 16 concurrent fragments on supported streams. When aria2 is available, direct HTTP transfers can also use parallel byte ranges. The default is 8. Throughput depends on the stream, server, connection and disk. |
| Activity | Shows transfer progress, processing, cancellation, completion and the actual method used. Closing the studio leaves jobs running while Firefox stays open. **Clear history** clears the list and keeps saved files. |

HDR and wide-gamut inputs keep the source video to retain color and mastering information. Interlaced, rotated, and unsupported pixel formats also keep the source. If an enhancement fails after a valid download, JazzTube saves the source and reports the reason in Activity. Neural enhancement estimates detail and can change textures. Best MKV preserves the supplied picture.

Files are saved under **Downloads/JazzTube**. Exports with the same title receive distinct filenames. During processing, the source and render coexist in a temporary job folder, so allow space for both. After a forced system shutdown, a hidden `.jazztube-*` staging folder can remain in the output directory.

## macOS and Linux

Use desktop Firefox, Node.js 22+, a current official yt-dlp build with its JavaScript components, and a recent FFmpeg/ffprobe build (7.1+ recommended). The full processing pipeline requires libx265 with 10-bit support, zimg, libsoxr and Vulkan-enabled libplacebo. aria2 is optional. The processor uses the Node runtime already installed for JazzTube. [yt-dlp dependencies](https://github.com/yt-dlp/yt-dlp/wiki/EJS) · [FFmpeg filters](https://ffmpeg.org/ffmpeg-filters.html)

Make the tools available on your terminal PATH, then run `node install.cjs` in the extracted kit. Install the signed Firefox add-on linked above. The installer targets standard per-user Mozilla native-messaging locations. Sandboxed Firefox distributions such as Snap and Flatpak can require additional host integration. The Unix setup paths are supplied for use with compatible local toolchains. [Mozilla native manifests](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Native_manifests)

## Local processing and maintenance

Firefox saves direct downloads using its own download manager. For browser merges it fetches two tracks from Google Video without credentials. Starting a companion export sends the selected video ID and export preferences to the local companion. yt-dlp retrieves the video from YouTube and its delivery services. Scaling and audio resampling run locally. JazzTube does not read browser cookies or send media to an AI service. Settings and recent export history are stored in the Firefox profile.

If YouTube changes its delivery format, update yt-dlp through its original installer or package manager. In Windows Terminal, a WinGet installation can be updated with `winget upgrade --id yt-dlp.yt-dlp --exact`. Rerun JazzTube setup after moving tools or changing FFmpeg builds. On a disconnected studio, open **Setup and help** and click **Check connection**. A logged-in-only video, an active livestream, or a video unavailable in your region may not be downloadable.

To remove the companion, run `node install.cjs --uninstall` from the kit. Remove JazzTube through Firefox’s Add-ons Manager. Media tools, saved videos and third-party license notices stay on disk.

## Source and verification

The unpacked WebExtension is in `extension/`. The native processor and shader are in `companion/`. Both use standard JavaScript, and the companion uses Node built-ins. The XPI is a ZIP of the files inside `extension/`, with `manifest.json` at its root.

Run `npm test` (or `node --test tests/media.test.cjs`). Run `npm run build` to create `dist/JazzTube.xpi`, the release kit and `SHA256SUMS.txt` with Node built-ins only. Run `npm run lint:extension` to check the extension with Mozilla’s add-ons linter. GitHub Actions runs the tests on Windows, macOS and Linux and publishes release assets for each `v*` tag. Set `JAZZTUBE_FFMPEG` and `JAZZTUBE_FFPROBE` to absolute executable paths to include real encoding tests. Those tests generate a variable-frame-rate clip, verify the output dimensions, compare original audio packet hashes, check the alternate track’s bit depth and sample rate, and compare frame timing. On a compatible GPU they also compare rendered pixels with the neural shader enabled and disabled.

For Mozilla review, extract the generated source ZIP into an empty directory and run `node scripts/build.cjs` with Node.js 24.19.0. No external dependencies or network are needed. The output is `dist/JazzTube.xpi`, including the companion kit. The extension runs the packaged scripts as written. Both model shaders are used only by the optional native processor.

The ArtCNN C4F32 shader for animation carries its original MIT license. The unmodified FSRCNNX shader is copyright igv, distributed under LGPL-3.0-or-later. The kit includes its license texts under `licenses/`. The bundled Geist font is distributed under the SIL Open Font License in `extension/Geist-OFL.txt`. Media executables are obtained separately. [FSRCNNX release 1.1](https://github.com/igv/FSRCNN-TensorFlow/releases/tag/1.1) · [Geist](https://github.com/vercel/geist-font) · [yt-dlp](https://github.com/yt-dlp/yt-dlp) · [aria2](https://github.com/aria2/aria2) · [Windows FFmpeg builds](https://www.gyan.dev/ffmpeg/builds/)

## License

JazzTube's code is released under the [MIT License](LICENSE). Bundled third-party files keep their own licenses, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Report security issues as described in [SECURITY.md](SECURITY.md). For contributions, see [CONTRIBUTING.md](CONTRIBUTING.md).

JazzTube is an independent project. It is not affiliated with or endorsed by YouTube, Google or Mozilla. Download only content you have the right to save, and follow YouTube's Terms of Service and the copyright law that applies where you live.
