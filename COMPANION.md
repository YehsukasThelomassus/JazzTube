# JazzTube companion

This is the local processor for the JazzTube Firefox add-on. It receives a selected video ID and export options through Firefox native messaging. Media files are saved in Downloads/JazzTube.

## Windows

1. Choose **Extract All**. Keep the companion and licenses folders beside the installer.
2. Run **Install JazzTube.cmd** as your regular Windows user. WinGet prompts may appear for missing prerequisites. If aria2 is already installed, JazzTube can use it for parallel HTTP ranges.
3. In Firefox, open JazzTube, select **Setup and help**, then **Check connection**. Grant native messaging for companion exports.

### If setup stops

- **Missing files or checksum mismatch** — extract a fresh copy of the complete kit, including both model files.
- **No WinGet** — install or update App Installer through Microsoft Store. Alternatively, install [Node.js LTS](https://nodejs.org/) version 22 or newer, [official yt-dlp](https://github.com/yt-dlp/yt-dlp/releases) and [full FFmpeg with ffprobe](https://www.gyan.dev/ffmpeg/builds/). Make all four commands available on PATH.
- **Old Node.js or tools still missing** — update the named tool, open a fresh terminal in the kit directory and run `node install.cjs --check`. This checks the kit and tools without installing anything or changing Firefox registration.
- **Cannot write to Downloads** — check free space, folder permissions and whether your Downloads folder is reachable.
- **Registration or connection failed** — use the same Windows account as Firefox. Managed machines may disallow local programs. Keep the exact installer error code if you contact support. Redact personal paths and video URLs.
- **ArtCNN unavailable** — reinstall from the 1.1.0 kit or use Auto. ArtCNN is designed for animation. It needs a compatible Vulkan GPU and may compile slowly the first time.

Setup copies the processor to `%LOCALAPPDATA%\JazzTube` and registers `com.jazztube.studio` for the current Windows user. It accepts messages from the JazzTube Firefox extension ID `jazztube@local.studio`.

## macOS and Linux

With a standard desktop Firefox installation, put Node.js 22+, a current official yt-dlp (including its JavaScript components) and FFmpeg/ffprobe on PATH. The full feature set needs FFmpeg with libx265 (10-bit), zimg, libsoxr and Vulkan-enabled libplacebo. aria2 is optional. Run `node install.cjs` from the extracted kit and click **Check connection** in JazzTube. These Unix setup paths are supplied for manual use. Windows is the tested release platform. Confined Firefox installations can require separate native-host integration.

## Updates and removal

Update media tools through their package managers. Rerun setup after changing executable locations. To unregister and remove the processor, run `node install.cjs --uninstall` from the extracted kit. Downloaded videos and independently installed media tools remain on your computer.

The ArtCNN C4F32 shader retains its MIT license header. The unmodified FSRCNNX shader is copyright igv and distributed under LGPL-3.0-or-later. The shader is a separate, readable file in the installed companion directory. Third-party license texts are in `licenses/`. [FSRCNNX upstream release](https://github.com/igv/FSRCNN-TensorFlow/releases/tag/1.1)

Support: danilkavassiliev2@gmail.com

In Activity, select a saved video title to play the MKV with your system default media player. Use Open download folder to browse exports.
