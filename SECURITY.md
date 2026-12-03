# Security policy

## Supported versions

Only the latest release receives fixes.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: **Security → Report a vulnerability** on this repository ([private advisory form](https://github.com/YehsukasThelomassus/JazzTube/security/advisories/new)). Do not open a public issue for security problems.

Include the JazzTube version, Firefox version, operating system and steps to reproduce. You should get a first response within a week.

## Design notes

- The extension only talks to the native companion registered for its add-on ID (`jazztube@local.studio`).
- The companion accepts a strict request schema: an 11-character YouTube video ID and whitelisted export settings. Messages larger than 64 KiB close the connection.
- External tools are started without a shell, with absolute paths recorded at install time. yt-dlp runs with `--ignore-config` and `--no-plugin-dirs`.
- JazzTube does not read browser cookies and sends no media to remote services.
