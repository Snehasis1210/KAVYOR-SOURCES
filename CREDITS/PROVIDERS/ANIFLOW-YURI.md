# Provider Attribution & Compliance Record — AniFlow Yuri (`aniflow-yuri`)

## 1. Provider Identity & File Verification

- **Provider ID:** `aniflow-yuri` (`VERSION = "1.0.0-kavyor.1"`, manifest `version = "1.0.0"`)
- **Provider JS File:** [`providers/anime/aniflow-yuri.js`](../../providers/anime/aniflow-yuri.js)
- **File Size:** `45,617` bytes
- **Verified SHA-256:** `04e82fd0e34984e492deb89d166e61bbd8ad53ca01f420f831ee22e3eee82ce1`
- **Runtime & Manifest:** `COMMUNITY_JS`, registered in [`manifests/anime.json`](../../manifests/anime.json) (`enabledByDefault: true`, `status: "active"`)
- **Allowed Hosts:** `graphql.anilist.co`, `aniembed.se`, `pp.animex.one` *(CDN stream hosts resolved directly for Media3 playback: `sc.123movieshd.se`, `sv.123movieshd.se`)*

---

## 2. Upstream Source & Provenance

- **Original Upstream Repository:** `https://github.com/realmichaelstetson/AniFlow-API`
- **Pinned Source URL:** `https://github.com/realmichaelstetson/AniFlow-API/tree/c53416974f60c7810f3ca2de5baa9c06822658fe/lib`
- **Exact Upstream Commit Reference:** `c53416974f60c7810f3ca2de5baa9c06822658fe` (`2026-11-30T20:56:30Z`)
- **Original Author / Contributors (Verified Records Only):**
  - **License Copyright Entity:** `AniFlow` (`Copyright (c) 2026 AniFlow`)
  - **Commit Author Recorded at Pinned SHA:** `kamshi`
  - **Repository Owner Handle:** `realmichaelstetson`
  - **Manual Review Note:** Full upstream GitHub contributor roster and commit-author legal names beyond the license notice (`AniFlow`), GitHub repository handle (`realmichaelstetson`), and recorded commit author (`kamshi`) were **not** queried against the live GitHub API during offline verification and should be manually checked before public release if full contributor enumeration is required.
- **Exact Upstream Source Modules Adapted:**
  - `lib/aniembed-extractor.ts` (`20,833` B, SHA-256 `babacb02b465a7c3840baac287dd4447d3a099a12cabf65400f0fe5b4627cd74`) — `"yuki"` / `"yuri"` SUB & DUB extractor
  - `lib/anime-resolver.ts` (`5,211` B, SHA-256 `da76f912d61b68dee2c079a070cfbf58ca95a0ca6f5deec83d309e5d431767ba`) — AniList GraphQL catalog/detail/ARM metadata resolver

---

## 3. License & Copyright Notice

- **License:** MIT License (`MIT`)
- **Verbatim License File:** [`CREDITS/LICENSES/MIT.txt`](../LICENSES/MIT.txt) (`1,064` B, SHA-256 `77f6237967223e804c212a8d98b0b9bf97a7ffe8106fa3325e8f952fe19015b3`)
- **Upstream Copyright Notice:** `Copyright (c) 2026 AniFlow` (`realmichaelstetson/AniFlow-API contributors`)
- **Derivative Copyright Notice:** `Copyright (c) 2026 KAVYOR-SOURCES contributors`

---

## 4. Original Source Behavior & KAVYOR Modifications

- Adapted `lib/anime-resolver.ts` (`https://graphql.anilist.co`) and `lib/aniembed-extractor.ts` (`yuki` / `yuri` target on `aniembed.se` + `pp.animex.one`) into a self-contained KAVYOR `COMMUNITY_JS` module implementing `getInfo`, `getSettings` (`audio_mode` = `all`/`sub`/`dub`, `prefer_quality` = `auto`/`1080p`/`720p`), `getHome`, `getHomePage`, `popular`, `latest`, `search`, `getDetail`, `getEpisodes`, and `getVideoSources`.
- Removed Node/Next.js outbound proxy dependencies (`got-scraping`, `resilientFetch`, `hasOutboundProxy`, `SCRAPER_API_KEY`, `FLARESOLVERR_URL`), unused `XOR_KEY` literal, and Next.js `/api/play` / `/api/proxy/m3u8` proxy wrappers.
- Added SvelteKit `__data.json` devalue pointer decoding and HTML SSR fallback, strict owned scheme scoping (`aniflow-yuri://`, `aniflow-yuri-ep://`), placeholder CDN filtering (`vibevibe`, `vivibebe`, `ibyteimg`), and filtered HTTP request headers (`Referer`, `Origin`, `User-Agent`).
- Added Animex `v1` token CDN resolution (`yuki`/`yuri` -> `https://sc.123movieshd.se/uwu/<v1-token>/master.txt` for video and `asset.txt` for subtitles, `video/mpegurl` HLS MIME normalization in `classifyMediaStream()`), thumbnail-duplicate filtering in `normalizeSubtitles()`, and official `https://aniembed.se/e/{id}/{ep}?s=yuki` embed fallback when direct stream extraction yields no playable URLs.
- Declared unused constant `ARM_API = "https://arm.haglund.dev/api/v2/ids"` remains in the script without runtime `fetch()` calls.

---

## 5. Redistribution & Attribution Obligations

1. Retain the upstream MIT copyright notice (`Copyright (c) 2026 AniFlow`) and full MIT permission text ([`MIT.txt`](../LICENSES/MIT.txt)) in all source and binary distributions containing this provider adapter.
2. Preserve this modification log and upstream commit lineage (`realmichaelstetson/AniFlow-API` @ `c53416974f60c7810f3ca2de5baa9c06822658fe`).
3. **Content Disclaimer:** The MIT License governs the provider adapter source code only and grants **no** copyright license, endorsement, or authorization to stream or redistribute third-party media content from any upstream host or CDN.
