# Security policy

## Supported versions

Only the latest release receives fixes.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: **Security → Report a vulnerability** on this repository ([private advisory form](https://github.com/YehsukasThelomassus/JazzTube/security/advisories/new)). Do not open a public issue for security problems.

Include the JazzTube version, Firefox version, operating system and steps to reproduce. You should get a first response within a week.

## Design notes

- Firefox exports accept only validated HTTPS Google Video playback URLs. The split-track path omits credentials, rejects redirects and limits combined input to 256 MiB. JazzTube stores no media URLs in its Activity history. Firefox maintains separate download records.
- Native exports only use the companion registered for the add-on ID (`jazztube@local.studio`).
- The companion accepts a strict request schema: an 11-character YouTube video ID and whitelisted export settings. Messages larger than 64 KiB close the connection.
- External tools are started without a shell, with absolute paths recorded at install time. yt-dlp runs with `--ignore-config` and `--no-plugin-dirs`.
- JazzTube does not read browser cookies or upload media for remote processing. A user-initiated companion export passes the video ID and export preferences to the local native companion; yt-dlp communicates with YouTube and its delivery services. Settings and recent export history are stored in the Firefox profile.

## Safe installation

- Install the signed extension from [Mozilla Add-ons](https://addons.mozilla.org/addon/jazztube/).
- Obtain the native companion from the [official GitHub releases](https://github.com/YehsukasThelomassus/JazzTube/releases), check the published SHA-256 checksums, and use current trusted installations of Node.js, yt-dlp, FFmpeg and optional aria2. Checksums detect corruption but are not independent publisher authentication.
- Do not install the companion as administrator or root. The installer targets the current user's Firefox registration and data directories.
- Keep Firefox and the external media-processing tools updated. Native media parsers are part of the security boundary and are not sandboxed by the extension.
- Only download media that you have permission to save.

## Maintainer release checklist

- Review changes to native messaging, process invocation, filesystem writes, permissions, and packaging especially carefully.
- Keep third-party GitHub Actions pinned to reviewed full commit SHAs; review Dependabot updates before merging.
- Require successful CI checks and review changes before creating a release tag. The release tag must match the package and extension version.
- Never replace published release binaries under the same version. Publish a new version for corrections.
- Keep repository secret scanning, push protection, private vulnerability reporting, Dependabot alerts and code scanning enabled where available.
- Protect the default branch and release tags against deletion and force pushes; restrict release creation to trusted maintainers.
- Review external media-tool advisories separately; Dependabot cannot track software installed by users' operating-system package managers.
