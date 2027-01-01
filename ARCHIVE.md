# JazzTube Archive

[Try the preservation study](https://yehsukasthelomassus.github.io/archive/) · [Propose a catalogue lead](https://github.com/YehsukasThelomassus/JazzTube/issues/new?template=archive-lead.yml)

One surviving upload is a lead. It might be the only known video of a performance, or one of several transfers from a well-preserved master. We need a way to tell the difference before that upload disappears.

## Available in 1.2

In the JazzTube popup select **Archive**. Confirm the title and ID, then record how many independent copies are verified. Leave unknown fields blank. Opt in to a warning for a single or absent complete peer. Fresh observations show in the collection and the popup when revisiting a saved performance. Warnings are local, on view, and expire after 24 hours. An unknown count never becomes zero. The public catalogue form accepts leads for human review.

Play a permitted local video or check its fingerprint. Register a reference only after verifying its origin and edition. The fingerprint is SHA-256 over the concatenated SHA-256 digests of consecutive 2 MiB pieces, independent of the file name. It detects a changed file, not bad attribution. Back up the original independently. The exported JSON is a portable catalogue, excluding fingerprints, peer observations, monitoring preferences and any rights decisions.

After confirming public redistribution rights for a matching file you can save a trackerless, single-file BitTorrent v1 descriptor with a generic name. It does not contain a path or embedded media. Point a trusted client to the exact local file, recheck it while paused and opt in separately before sharing. The extension never starts transfers, adds trackers, uploads media or enables a WebUI. The optional Companion reads one aggregate observation via the local qBittorrent properties endpoint if already accessible without credentials. Never disable authentication. Manual counts work without any Companion.

The following describes the next phase. Public streaming, institutional custody and background notification services require separate agreements and infrastructure.

## A pilot a small archive could evaluate

1. **Start with ten cleared performances.** Ask the artist or custodian for a catalogue reference, permitted uses, territories, attribution, expiry and a private contact route. Keep consent records and contact details outside the public catalogue. An open issue is never evidence of permission.
2. **Count independent sources.** Reconcile personnel, event, date, venue, set, duration and transfer lineage. Ask a curator about uncertain matches. A cropped reupload of the same tape gives us another access route, not a second master. Distinguish an unknown count from zero.
3. **Preserve the source.** Keep the authorized original bitstream unchanged. Record checksums, provenance, technical metadata, fixity checks and test restores. Aim for three copies with separate administrators, locations and failure modes, including an offline copy. Label upscales and streams as derivatives.
4. **Test loss and recovery.** Remove a synthetic replica, detect the change, notify volunteers who opted in, rebuild from a verified copy, then test a restriction and removal request. Measure restore success, false alarms, days with fewer than two independent copies and notice response time.
5. **Decide together.** Publish pilot findings only with the participants’ approval. Expand after curators and rights holders have reviewed the failure cases.

## Two signals, two different jobs

The website prototype uses a transparent triage rule. Zero or one known independent copy calls for urgent review. Two copies or a sole public upload merits a check. Recent rediscovery raises priority. Unknown counts need investigation. This ranks fragility and does not price, authenticate or establish the rarity of the music.

Availability is separate. Show complete peers with a timestamp and observation scope. Treat stale or missing observations as unknown. Do not equate reported peers with custodians or add tracker counts across overlapping swarms. For a future pilot, request confirmation across two fresh observations before alerting at one or zero complete peers. Deduplicate notices, allow muting and send a recovery notice. Never disclose a peer address or volunteer identity in the catalogue.

## From the player to a preservation network

- **Extension.** Optional catalogue lookup on explicit request. Show confidence, uncertainty and a way to correct a match. Keep the download path independent of all archive features.
- **Companion.** A separate opt-in action for material cleared for redistribution. Confirm the file, licence, storage budget, network exposure and stop control first. Evaluate a locally managed [qBittorrent adapter](https://github.com/qbittorrent/qBittorrent/wiki/WebUI-API-%28qBittorrent-5.0%29) with a dedicated session, loopback-only authenticated interface and an allowlist of reviewed manifests. Never expose an existing torrent list, passwords or a remote control port to the extension.
- **Website.** Publish metadata and review status first. Prefer ordinary HTTPS for an approved stream. Consider [PeerTube redundancy](https://docs.joinpeertube.org/admin/following-instances) between consenting institutions and read the [privacy guide](https://docs.joinpeertube.org/admin/privacy-guide) before enabling peer delivery. Make peer delivery a distinct choice. Peers may see each other’s network address.
- **Rights desk.** Before distribution, establish a private notice channel and a documented review and appeal process. Immediately suspend disputed access and managed distribution, notify participating custodians, enforce expiry and remove material where required. Independent redistribution cannot be recalled reliably. Use it only for material whose permissions and risk assessment support that property. Keep a restricted preservation copy only with its own legal basis.

Public access, copying, preservation and redistribution need separate review for the recording, performance, composition, images and platform terms. An archive exception does not automatically cover a public network. Starting points for a German pilot include [UrhG § 19a](https://www.gesetze-im-internet.de/urhg/__19a.html), [§ 60e](https://www.gesetze-im-internet.de/urhg/__60e.html), [§ 60f](https://www.gesetze-im-internet.de/urhg/__60f.html) and the [YouTube terms](https://www.youtube.com/static?template=terms). Obtain qualified review before a live pilot.

## Conversations worth starting

| Potential contact or precedent | A specific question |
| --- | --- |
| [Jazzinstitut Darmstadt](https://www.jazzinstitut.de/en/kontact-contact/) | Could a curator check ten candidate records against existing holdings and help distinguish separate transfers? |
| [Montreux Jazz Digital Project at EPFL](https://www.epfl.ch/research/domains/centre-innovation-patrimoines-culturels/cultural-heritage-innovation-center/montreux-jazz-digital-project/) | Which metadata and quality checks have proved most useful for identifying and preserving concert video? |
| [etree](https://wiki.etree.org/index.php?page=SeedingGuidelines) | How can a volunteer community make artist permission and recording lineage easy to check before sharing? |
| [PeerTube](https://docs.joinpeertube.org/admin/following-instances) | Could two consenting hosts rehearse failure and restoration with a rights-cleared test video? |

These are leads and precedents. No partnership or hosting arrangement is implied. The extension licence covers software and does not grant rights to recordings.
