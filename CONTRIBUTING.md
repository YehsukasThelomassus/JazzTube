# Contributing

Thanks for helping improve JazzTube.

## Development setup

1. Install Node.js 22.2 or newer, yt-dlp, FFmpeg and ffprobe (see the README for platform notes).
2. Clone the repository and run `node install.cjs` to register the companion from your checkout.
3. In Firefox, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and choose `extension/manifest.json`.

## Checks

```sh
npm test                 # unit tests (no network, no media tools needed)
npm run build            # builds dist/JazzTube.xpi and the release kit
npm run lint:extension   # Mozilla web-ext lint
```

Set `JAZZTUBE_FFMPEG` and `JAZZTUBE_FFPROBE` to absolute paths to also run the real encoding tests.

## Guidelines

- Keep the extension and the companion dependency-free: standard JavaScript and Node built-ins only.
- The companion must validate every field it receives from the extension; never pass user-controlled strings to a shell.
- `companion/fsrcnnx.glsl` is third-party and must stay byte-identical (the installer checks its SHA-256).
- Bump the version in both `extension/manifest.json` and `package.json`, and add a `CHANGELOG.md` entry.
- Open an issue before large changes so the approach can be discussed.
