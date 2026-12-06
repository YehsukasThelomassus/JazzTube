# JazzTube companion

This is the local processor for the JazzTube Firefox add-on. It receives a selected video ID and export options through Firefox native messaging. Media files are saved in Downloads/JazzTube.

## Windows

1. Extract the entire ZIP into a local folder.
2. Run **Install JazzTube.cmd**. It locates Node.js 22+, yt-dlp, FFmpeg and ffprobe. It uses WinGet to obtain missing tools, including aria2 for parallel HTTP ranges. Windows or WinGet may prompt during installation. If an older Node.js is already installed, update it to 22 or newer and rerun setup.
3. In Firefox, open JazzTube, click the connection indicator, then click **Check connection**. Once it shows **Connected**, open a YouTube video, choose your output, and start the download.

Setup copies the processor to `%LOCALAPPDATA%\JazzTube` and registers `com.jazztube.studio` for the current Windows user. It accepts messages from the JazzTube Firefox extension ID `jazztube@local.studio`.

## macOS and Linux

With a standard desktop Firefox installation, put Node.js 22+, a current official yt-dlp (including its JavaScript components) and FFmpeg/ffprobe on PATH. The full feature set needs FFmpeg with libx265 (10-bit), zimg, libsoxr and Vulkan-enabled libplacebo. aria2 is optional. Run `node install.cjs` from the extracted kit and click **Check connection** in JazzTube. These Unix setup paths are supplied for manual use. Windows is the tested release platform. Confined Firefox installations can require separate native-host integration.

## Updates and removal

Update media tools through their package managers. Rerun setup after changing executable locations. To unregister and remove the processor, run `node install.cjs --uninstall` from the extracted kit. Downloaded videos and independently installed media tools remain on your computer.

The unmodified FSRCNNX shader is copyright igv and distributed under LGPL-3.0-or-later. The shader is a separate, readable file in the installed companion directory. Third-party license texts are in `licenses/`. [FSRCNNX upstream release](https://github.com/igv/FSRCNN-TensorFlow/releases/tag/1.1)

Support: danilkavassiliev2@gmail.com

In Activity, select a saved video title to play the MKV with your system default media player. Use Open download folder to browse exports. When upgrading from 1.0.1, rerun the installer from the new companion ZIP and select Check connection.
