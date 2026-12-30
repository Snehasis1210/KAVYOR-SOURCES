/**
 * AniFlow Yuri Provider (KAVYOR COMMUNITY_JS Offline-Verified Adaptation)
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 AniFlow (realmichaelstetson/AniFlow-API contributors)
 * Copyright (c) 2026 KAVYOR-SOURCES contributors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
 *
 * Adapted from unbundled MIT-licensed TypeScript modules in:
 *   Repository: https://github.com/realmichaelstetson/AniFlow-API
 *   Commit:     c53416974f60c7810f3ca2de5baa9c06822658fe
 *   Files:      lib/aniembed-extractor.ts, lib/anime-resolver.ts
 *
 * See CREDITS/LICENSES/MIT.txt and CREDITS/PROVIDERS/ANIFLOW.md for full details.
 *
 * KAVYOR Modifications:
 *  - Ported lib/anime-resolver.ts (AniList GraphQL + ARM fallback) and
 *    lib/aniembed-extractor.ts ("yuki" / "yuri" SUB+DUB extractor) to KAVYOR
 *    COMMUNITY_JS entrypoints (getInfo, getSettings, getHome, getHomePage,
 *    popular, latest, search, getDetail, getEpisodes, getVideoSources).
 *  - Removed Node/Next.js outbound proxy dependencies (resilientFetch,
 *    hasOutboundProxy, ScraperAPI/FlareSolverr) and unused XOR_KEY literal.
 *  - Replaced Next.js /api/play and /api/proxy/m3u8 wrapper URLs with direct
 *    validated HTTPS stream URLs + filtered Referer/Origin/User-Agent headers.
 *  - Added SvelteKit __data.json devalue pointer resolver + HTML SSR fallback,
 *    strict owned ID scoping (aniflow-yuri://, aniflow-yuri-ep://), truthful
 *    resolution/audio/subtitle normalization, and blocked placeholder CDN filter.
 */

var SOURCE_ID = "aniflow-yuri";
var NAME = "AniFlow Yuri";
var VERSION = "1.0.0-kavyor.1";
var TYPE = "anime";
var ANILIST_GQL = "https://graphql.anilist.co";
var ARM_API = "https://arm.haglund.dev/api/v2/ids";
var ANIEMBED_BASE = "https://aniembed.se";
var ANIMEX_API_BASE = "https://pp.animex.one";
var SCHEME = "aniflow-yuri://";
var EP_SCHEME = "aniflow-yuri-ep://";
var SOURCE_URL =
  "https://github.com/realmichaelstetson/AniFlow-API/tree/c53416974f60c7810f3ca2de5baa9c06822658fe/lib";

var BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

var ANIMEX_SOURCES_TIMEOUT_MS = 8500;

var ANIMEX_HEADERS = {
  "User-Agent": BROWSER_UA,
  "Accept": "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
  "Referer": ANIEMBED_BASE + "/",
  "Origin": ANIEMBED_BASE
};

var BLOCKED_PROVIDERS = {
  loli: true,
  sora: true,
  imgnex: true,
  megaplay: true,
  vidwish: true,
  playmogo: true,
  otakuvid: true,
  goyabu: true,
  beep: true,
  neko: true
};

function getInfo() {
  return {
    id: SOURCE_ID,
    name: NAME,
    version: VERSION,
    type: TYPE,
    lang: "en",
    supportedContentTypes: ["ANIME"],
    capabilities: [
      "search",
      "anime_catalog",
      "popular",
      "details",
      "episodes",
      "streams",
      "subtitles"
    ],
    sourceUrl: SOURCE_URL,
    license: "MIT"
  };
}

function getSettings() {
  return [
    {
      key: "audio_mode",
      label: "Audio Preference",
      type: "select",
      default: "all",
      options: [
        { value: "all", label: "Sub & Dub (All)" },
        { value: "sub", label: "Sub Only (Japanese)" },
        { value: "dub", label: "Dub Only (English)" }
      ]
    },
    {
      key: "prefer_quality",
      label: "Preferred Quality",
      type: "select",
      default: "auto",
      options: [
        { value: "auto", label: "Auto" },
        { value: "1080p", label: "1080p" },
        { value: "720p", label: "720p" }
      ]
    }
  ];
}

function cleanText(raw) {
  return String(raw || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isNonPublicIpv4Octets(b0, b1, b2) {
  if (b0 === 0 || b0 === 10 || b0 === 127 || b0 >= 224) return true;
  if (b0 === 100 && b1 >= 64 && b1 <= 127) return true;
  if (b0 === 169 && b1 === 254) return true;
  if (b0 === 172 && b1 >= 16 && b1 <= 31) return true;
  if (b0 === 192 && b1 === 0 && (b2 === 0 || b2 === 2)) return true;
  if (b0 === 192 && b1 === 88 && b2 === 99) return true;
  if (b0 === 192 && b1 === 168) return true;
  if (b0 === 198 && (b1 === 18 || b1 === 19)) return true;
  if (b0 === 198 && b1 === 51 && b2 === 100) return true;
  if (b0 === 203 && b1 === 0 && b2 === 113) return true;
  return false;
}

function isBlockedPublicHost(host) {
  if (!host || typeof host !== "string") return true;
  var clean = host.trim().replace(/\.+$/, "").toLowerCase();
  if (!clean || clean.indexOf("%") !== -1 || /[\s@\/\\?#\[\]]/.test(clean)) return true;
  if (
    clean === "localhost" ||
    clean === "ip6-localhost" ||
    clean === "ip6-loopback" ||
    /\.localhost$/.test(clean) ||
    /\.local$/.test(clean) ||
    /\.internal$/.test(clean) ||
    /\.home\.arpa$/.test(clean)
  ) {
    return true;
  }
  // Reject integer/hex/octal IPv4 obfuscation forms.
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(clean)) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(clean)) {
    var parts = clean.split(".");
    var nums = [];
    for (var i = 0; i < 4; i++) {
      if (parts[i].length > 1 && parts[i].charAt(0) === "0") return true;
      var n = parseInt(parts[i], 10);
      if (isNaN(n) || n < 0 || n > 255) return true;
      nums.push(n);
    }
    return isNonPublicIpv4Octets(nums[0], nums[1], nums[2]);
  }
  // Require valid multi-label DNS hostname (rejects bare single-label hosts).
  var labels = clean.split(".");
  if (labels.length < 2) return true;
  for (var j = 0; j < labels.length; j++) {
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(labels[j])) return true;
  }
  return false;
}

function isBlockedPublicIpv6(inner) {
  if (!inner || inner.indexOf("%") !== -1) return true;
  var low = inner.toLowerCase();
  if (!/^[0-9a-f:.]+$/.test(low) || low.indexOf(":") === -1) return true;
  if (low === "::" || low === "::1" || /^(?:0+:){1,7}0*[01]?$/.test(low)) return true;
  if (low.indexOf("::ffff:") === 0 || /^0*:0*:0*:0*:0*:ffff:/i.test(low)) {
    var tail = low.slice(low.lastIndexOf(":") + 1);
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(tail)) {
      return isBlockedPublicHost(tail);
    }
    return true;
  }
  if (/^(?:fc|fd|fe[89ab]|fe[cdef]|ff)/.test(low)) return true;
  if (/^2001:0?db8(?::|$)/.test(low) || /^2001:0*(?::|$)/.test(low) || /^2002:/.test(low)) return true;
  if (/^(?:0*64:ff9b:0*1:|0*100::|5f00:)/.test(low)) return true;
  return false;
}

function isValidPublicAuthority(authority) {
  if (!authority || typeof authority !== "string") return false;
  if (/[\s@\/\\?#\x00-\x1F\x7F]/.test(authority)) return false;
  if (authority.charAt(0) === "[") {
    var v6 = authority.match(/^\[([^\]]+)\](?::(\d{1,5}))?$/);
    if (!v6) return false;
    if (v6[2] !== undefined) {
      var p6 = parseInt(v6[2], 10);
      if (isNaN(p6) || p6 < 1 || p6 > 65535) return false;
    }
    return !isBlockedPublicIpv6(v6[1]);
  }
  if (authority.indexOf("[") !== -1 || authority.indexOf("]") !== -1) return false;
  var colonIdx = authority.indexOf(":");
  var host = authority;
  if (colonIdx !== -1) {
    if (authority.indexOf(":", colonIdx + 1) !== -1) return false;
    var portStr = authority.slice(colonIdx + 1);
    if (!/^\d{1,5}$/.test(portStr)) return false;
    var port = parseInt(portStr, 10);
    if (isNaN(port) || port < 1 || port > 65535) return false;
    host = authority.slice(0, colonIdx);
  }
  return !isBlockedPublicHost(host);
}

function sanitizeHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  var trimmed = rawUrl.trim();
  if (!trimmed || /[\x00-\x1F\x7F\\]/.test(trimmed)) return null;
  if (/^https:\/\//i.test(trimmed)) {
    var authMatch = trimmed.match(/^https:\/\/([^\/?#]+)(?:[\/?#]|$)/i);
    if (!authMatch || !isValidPublicAuthority(authMatch[1])) return null;
    return "https://" + trimmed.slice(8);
  }
  if (trimmed.indexOf("//") === 0 && trimmed.charAt(2) !== "/") {
    var relMatch = trimmed.match(/^\/\/([^\/?#]+)(?:[\/?#]|$)/);
    if (!relMatch || !isValidPublicAuthority(relMatch[1])) return null;
    return "https:" + trimmed;
  }
  return null;
}

var ANIMEX_V1_TOKEN_REGEX = /^v1\.[A-Za-z0-9_-]+\.[0-9a-f]{64}$/;
var ANIMEX_UWU_MASTER_REGEX = /^https:\/\/(?:sc|sv)\.123movieshd\.se\/uwu\/v1\.[A-Za-z0-9_-]+\.[0-9a-f]{64}\/master\.txt(?:[?#]|$)/i;
var ANIMEX_TOKEN_CDN_BASES = {
  yuki: "https://sc.123movieshd.se",
  yuri: "https://sc.123movieshd.se",
  zuna: "https://sv.123movieshd.se",
  zuri: "https://sv.123movieshd.se"
};

function resolveAnimexStreamUrl(rawUrl, providerId, tokenKind) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  var trimmed = rawUrl.trim();
  if (!trimmed || /[\x00-\x1F\x7F\\]/.test(trimmed)) return null;
  if (/^https:\/\//i.test(trimmed) || trimmed.indexOf("//") === 0) {
    return sanitizeHttpsUrl(trimmed);
  }
  // Resolve origin-relative "/path" (never bare "file.m3u8" or "//...") strictly against ANIMEX_API_BASE.
  if (trimmed.charAt(0) === "/" && trimmed.charAt(1) !== "/") {
    var pathOnly = trimmed.split("?")[0].split("#")[0];
    if (/(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(pathOnly)) {
      return null;
    }
    return sanitizeHttpsUrl(ANIMEX_API_BASE + trimmed);
  }
  // Resolve verified Animex v1 playback tokens using upstream aniembed.se CDN host mapping.
  if (ANIMEX_V1_TOKEN_REGEX.test(trimmed)) {
    var normProvider = String(providerId || "yuki").trim().toLowerCase();
    var cdnBase = Object.prototype.hasOwnProperty.call(ANIMEX_TOKEN_CDN_BASES, normProvider)
      ? ANIMEX_TOKEN_CDN_BASES[normProvider]
      : null;
    if (!cdnBase) return null;
    var suffix = tokenKind === "asset" ? "asset.txt" : "master.txt";
    return sanitizeHttpsUrl(cdnBase + "/uwu/" + trimmed + "/" + suffix);
  }
  return null;
}

function isBlockedStreamUrl(urlStr) {
  var lower = String(urlStr || "").toLowerCase();
  return (
    lower.indexOf("vibevibe") !== -1 ||
    lower.indexOf("vivibebe") !== -1 ||
    lower.indexOf("ibyteimg") !== -1
  );
}

function isWebpageOrEmbedUrl(absUrl, cleanPath, hint) {
  if (
    hint === "text/html" ||
    hint === "application/xhtml+xml" ||
    hint === "embed" ||
    hint === "iframe" ||
    hint === "webpage" ||
    hint === "html"
  ) {
    return true;
  }
  if (/\.(?:html?|php|aspx?|jsp|xhtml|shtml)$/.test(cleanPath)) {
    return true;
  }
  var hostMatch = absUrl.match(/^https:\/\/([^\/:?#]+)/i);
  var host = hostMatch ? hostMatch[1].toLowerCase() : "";
  if (host === "aniembed.se" || /\.aniembed\.se$/.test(host)) {
    return true;
  }
  return false;
}

function classifyMediaStream(rawUrl, explicitType) {
  var abs = sanitizeHttpsUrl(rawUrl);
  if (!abs || isBlockedStreamUrl(abs)) return null;
  var cleanPath = abs.split("?")[0].split("#")[0].toLowerCase();
  var hint = String(explicitType || "").toLowerCase().split(";")[0].trim();
  if (isWebpageOrEmbedUrl(abs, cleanPath, hint)) return null;
  if (
    hint === "application/octet-stream" ||
    hint === "binary/octet-stream" ||
    hint === "video/*" ||
    hint === "*/*" ||
    hint === "auto" ||
    hint === "video" ||
    hint === "stream"
  ) {
    hint = "";
  }

  if (
    cleanPath.endsWith(".m3u8") ||
    cleanPath.endsWith(".m3u") ||
    ANIMEX_UWU_MASTER_REGEX.test(abs) ||
    hint === "hls" ||
    hint === "m3u8" ||
    hint === "video/mpegurl" ||
    hint === "application/mpegurl" ||
    hint === "application/x-mpegurl" ||
    hint === "application/vnd.apple.mpegurl" ||
    hint === "audio/mpegurl" ||
    hint === "audio/x-mpegurl"
  ) {
    return { uri: abs, mimeType: "application/x-mpegURL", adaptive: true };
  }
  if (
    cleanPath.endsWith(".mpd") ||
    hint === "dash" ||
    hint === "mpd" ||
    hint === "application/dash+xml"
  ) {
    return { uri: abs, mimeType: "application/dash+xml", adaptive: true };
  }
  if (
    cleanPath.endsWith(".mp4") ||
    cleanPath.endsWith(".m4v") ||
    hint === "mp4" ||
    hint === "video/mp4"
  ) {
    return { uri: abs, mimeType: "video/mp4", adaptive: false };
  }
  if (
    cleanPath.endsWith(".mkv") ||
    hint === "mkv" ||
    hint === "video/x-matroska" ||
    hint === "video/mkv"
  ) {
    return { uri: abs, mimeType: "video/x-matroska", adaptive: false };
  }
  if (
    cleanPath.endsWith(".webm") ||
    hint === "webm" ||
    hint === "video/webm"
  ) {
    return { uri: abs, mimeType: "video/webm", adaptive: false };
  }
  return null;
}

function parseExplicitHeight(rawQuality, rawUrl, isAdaptiveMaster) {
  var combined = String(rawQuality || "").trim().toLowerCase();
  if (combined === "auto" || combined === "adaptive") {
    return null;
  }
  if (/\b(4k|uhd)\b/.test(combined)) return 2160;
  if (/\b(2k|qhd)\b/.test(combined)) return 1440;
  if (/\b(fhd|full\s*hd)\b/.test(combined)) return 1080;
  var attrMatch = combined.match(/\b(360|480|720|1080|1440|2160)p?\b/i);
  if (attrMatch) {
    return parseInt(attrMatch[1], 10);
  }
  if (isAdaptiveMaster) return null;
  var cleanPath = String(rawUrl || "").split("?")[0].split("#")[0];
  var pathMatch = cleanPath.match(/(?:^|[\/_.-])(360|480|720|1080|1440|2160)p(?:\.|[\/_.-]|$)/i);
  return pathMatch ? parseInt(pathMatch[1], 10) : null;
}

function inferSubtitleMime(urlStr) {
  var cleanPath = String(urlStr || "").split("?")[0].split("#")[0].toLowerCase();
  if (cleanPath.endsWith(".srt")) return "application/x-subrip";
  if (cleanPath.endsWith(".ass") || cleanPath.endsWith(".ssa")) return "text/x-ssa";
  if (cleanPath.endsWith(".ttml") || cleanPath.endsWith(".dfxp")) return "application/ttml+xml";
  if (cleanPath.endsWith(".vtt") || cleanPath.endsWith(".webvtt")) return "text/vtt";
  return "text/vtt";
}

function isOwnedMediaId(rawId) {
  if (!rawId || typeof rawId !== "string") return false;
  var t = rawId.trim();
  return t.indexOf(SCHEME) === 0 || t.indexOf(EP_SCHEME) === 0;
}

function extractAnilistId(rawId) {
  if (!isOwnedMediaId(rawId)) return null;
  var t = String(rawId).trim();
  var m = t.match(/^aniflow-yuri(?:-ep)?:\/\/anilist\/(\d+)(?:\/(\d+))?/);
  if (!m) return null;
  return parseInt(m[1], 10);
}

function extractEpisodeTarget(rawTarget, opts) {
  var str = String(rawTarget || "").trim();
  var mEp = str.match(/^aniflow-yuri-ep:\/\/anilist\/(\d+)\/(\d+)$/);
  if (mEp) {
    return {
      anilistId: parseInt(mEp[1], 10),
      epNum: parseInt(mEp[2], 10)
    };
  }
  var mShow = str.match(/^aniflow-yuri:\/\/anilist\/(\d+)$/);
  if (mShow) {
    var ep = opts && typeof opts.episode === "number" && opts.episode > 0 ? Math.floor(opts.episode) : 1;
    return {
      anilistId: parseInt(mShow[1], 10),
      epNum: ep
    };
  }
  return null;
}

async function fetchJson(url, options) {
  var res = await fetch(url, options);
  if (!res || !res.ok) return null;
  try {
    return await res.json();
  } catch (_) {
    return null;
  }
}

async function queryAniList(query, variables) {
  var res = await fetch(ANILIST_GQL, {
    method: "POST",
    timeoutMs: 8000,
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
      "Origin": "https://anilist.co",
      "Referer": "https://anilist.co/",
      "User-Agent": BROWSER_UA
    },
    body: JSON.stringify({ query: query, variables: variables || {} })
  });
  if (!res) return null;
  if (!res.ok) {
    if (res.status === 429 || res.status >= 500) {
      throw new Error("AniList GraphQL returned HTTP " + res.status);
    }
    return null;
  }
  try {
    return await res.json();
  } catch (_) {
    return null;
  }
}

function formatCatalogItem(media) {
  if (!media || !media.id) return null;
  var title =
    (media.title && (media.title.english || media.title.userPreferred || media.title.romaji || media.title.native)) ||
    ("Anime " + media.id);
  var poster =
    (media.coverImage && (media.coverImage.extraLarge || media.coverImage.large || media.coverImage.medium)) ||
    null;
  var year = media.seasonYear ? String(media.seasonYear) : (media.startDate && media.startDate.year ? String(media.startDate.year) : undefined);
  return {
    id: SCHEME + "anilist/" + media.id,
    title: cleanText(title),
    kind: "ANIME",
    description: media.description ? cleanText(media.description) : undefined,
    posterUrl: sanitizeHttpsUrl(poster),
    year: year
  };
}

async function fetchAniListCatalog(sortKey, page) {
  var safePage = typeof page === "number" && page > 0 ? Math.floor(page) : 1;
  var gql =
    "query ($page: Int, $sort: [MediaSort]) { " +
    "Page(page: $page, perPage: 20) { " +
    "pageInfo { hasNextPage currentPage } " +
    "media(type: ANIME, isAdult: false, sort: $sort) { " +
    "id title { english romaji native userPreferred } description(asHtml: false) " +
    "coverImage { extraLarge large medium } seasonYear startDate { year } " +
    "} } }";
  var payload = await queryAniList(gql, { page: safePage, sort: [sortKey] });
  var pageData = payload && payload.data && payload.data.Page;
  if (!pageData || !Array.isArray(pageData.media)) {
    return { items: [], hasNextPage: false, page: safePage };
  }
  var items = [];
  for (var i = 0; i < pageData.media.length; i++) {
    var formatted = formatCatalogItem(pageData.media[i]);
    if (formatted) items.push(formatted);
  }
  return {
    items: items,
    hasNextPage: Boolean(pageData.pageInfo && pageData.pageInfo.hasNextPage),
    page: safePage
  };
}

async function popular(opts) {
  var page = opts && opts.page ? opts.page : 1;
  return await fetchAniListCatalog("TRENDING_DESC", page);
}

async function latest(opts) {
  var page = opts && opts.page ? opts.page : 1;
  return await fetchAniListCatalog("UPDATED_AT_DESC", page);
}

async function getHome() {
  var trending = await fetchAniListCatalog("TRENDING_DESC", 1);
  var updated = await fetchAniListCatalog("UPDATED_AT_DESC", 1);
  var sections = [];
  if (trending.items.length > 0) {
    sections.push({
      id: "trending",
      title: "Trending Anime",
      hasMore: trending.hasNextPage,
      items: trending.items
    });
  }
  if (updated.items.length > 0) {
    sections.push({
      id: "latest",
      title: "Recently Updated",
      hasMore: updated.hasNextPage,
      items: updated.items
    });
  }
  return sections;
}

async function getHomePage(rowId, page) {
  if (rowId === "latest") {
    return await fetchAniListCatalog("UPDATED_AT_DESC", page);
  }
  return await fetchAniListCatalog("TRENDING_DESC", page);
}

async function search(query, page) {
  var q = String(query || "").trim();
  var safePage = typeof page === "number" && page > 0 ? Math.floor(page) : 1;
  if (!q) return { items: [], hasNextPage: false, page: safePage };

  var gql =
    "query ($page: Int, $search: String) { " +
    "Page(page: $page, perPage: 20) { " +
    "pageInfo { hasNextPage currentPage } " +
    "media(type: ANIME, isAdult: false, search: $search, sort: SEARCH_MATCH) { " +
    "id title { english romaji native userPreferred } description(asHtml: false) " +
    "coverImage { extraLarge large medium } seasonYear startDate { year } " +
    "} } }";
  var payload = await queryAniList(gql, { page: safePage, search: q });
  var pageData = payload && payload.data && payload.data.Page;
  if (!pageData || !Array.isArray(pageData.media)) {
    return { items: [], hasNextPage: false, page: safePage };
  }
  var items = [];
  for (var i = 0; i < pageData.media.length; i++) {
    var formatted = formatCatalogItem(pageData.media[i]);
    if (formatted) items.push(formatted);
  }
  return {
    items: items,
    hasNextPage: Boolean(pageData.pageInfo && pageData.pageInfo.hasNextPage),
    page: safePage
  };
}

function buildEpisodesForMedia(anilistId, count, thumbnailUrl) {
  var safeCount = Math.min(Math.max(0, Math.floor(count || 0)), 2000);
  var episodes = [];
  for (var ep = 1; ep <= safeCount; ep++) {
    var epId = EP_SCHEME + "anilist/" + anilistId + "/" + ep;
    episodes.push({
      id: epId,
      uri: epId,
      title: "Episode " + ep,
      seasonNumber: 1,
      episodeNumber: ep,
      thumbnailUrl: thumbnailUrl || undefined
    });
  }
  return episodes;
}

async function fetchMediaDetail(anilistId) {
  var gql =
    "query ($id: Int) { " +
    "Media(id: $id, type: ANIME) { " +
    "id idMal title { english romaji native userPreferred } description(asHtml: false) " +
    "coverImage { extraLarge large medium } bannerImage genres status format episodes " +
    "seasonYear startDate { year month day } nextAiringEpisode { episode } " +
    "} }";
  var payload = await queryAniList(gql, { id: anilistId });
  return payload && payload.data && payload.data.Media ? payload.data.Media : null;
}

function computeAvailableEpisodeCount(media) {
  if (!media) return 0;
  var status = String(media.status || "").toUpperCase();
  if (status === "NOT_YET_RELEASED") return 0;
  if (media.nextAiringEpisode && typeof media.nextAiringEpisode.episode === "number" && media.nextAiringEpisode.episode > 1) {
    var aired = media.nextAiringEpisode.episode - 1;
    return media.episodes && media.episodes > 0 ? Math.min(media.episodes, aired) : aired;
  }
  if (typeof media.episodes === "number" && media.episodes > 0) {
    return media.episodes;
  }
  if (String(media.format || "").toUpperCase() === "MOVIE") {
    return 1;
  }
  return 0;
}

async function getDetail(id) {
  var anilistId = extractAnilistId(id);
  if (!anilistId) return null;
  var media = await fetchMediaDetail(anilistId);
  if (!media) return null;

  var poster = sanitizeHttpsUrl(
    media.coverImage && (media.coverImage.extraLarge || media.coverImage.large || media.coverImage.medium)
  );
  var banner = sanitizeHttpsUrl(media.bannerImage) || poster;
  var epCount = computeAvailableEpisodeCount(media);
  var episodes = buildEpisodesForMedia(anilistId, epCount, banner);
  var title =
    (media.title && (media.title.english || media.title.userPreferred || media.title.romaji || media.title.native)) ||
    ("Anime " + anilistId);
  var year = media.seasonYear ? String(media.seasonYear) : (media.startDate && media.startDate.year ? String(media.startDate.year) : undefined);

  return {
    id: SCHEME + "anilist/" + anilistId,
    title: cleanText(title),
    kind: "ANIME",
    synopsis: media.description ? cleanText(media.description) : undefined,
    posterUrl: poster,
    backdropUrl: banner,
    year: year,
    genres: Array.isArray(media.genres) ? media.genres : [],
    status: media.status || undefined,
    availableLanguages: ["ja", "en"],
    externalIds: {
      anilistId: media.id,
      malId: media.idMal || undefined
    },
    episodes: episodes
  };
}

async function getEpisodes(id) {
  var anilistId = extractAnilistId(id);
  if (!anilistId) return [];
  var media = await fetchMediaDetail(anilistId);
  if (!media) return [];
  var poster = sanitizeHttpsUrl(
    media.coverImage && (media.coverImage.extraLarge || media.coverImage.large || media.coverImage.medium)
  );
  var banner = sanitizeHttpsUrl(media.bannerImage) || poster;
  return buildEpisodesForMedia(anilistId, computeAvailableEpisodeCount(media), banner);
}

/**
 * Resolve SvelteKit devalue table pointers safely with bounded recursion depth.
 */
function resolveDevalueNode(table, val, depth) {
  if (depth > 8) return null;
  if (typeof val === "number") {
    if (val === -1) return null;
    if (val >= 0 && val < table.length) {
      return resolveDevalueNode(table, table[val], depth + 1);
    }
    return val;
  }
  if (Array.isArray(val)) {
    return val.map(function (item) {
      return resolveDevalueNode(table, item, depth + 1);
    });
  }
  if (val && typeof val === "object") {
    var out = {};
    var keys = Object.keys(val);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      out[k] = resolveDevalueNode(table, val[k], depth + 1);
    }
    return out;
  }
  return val;
}

function parseAniembedDataJson(jsonObj) {
  if (!jsonObj || !Array.isArray(jsonObj.nodes)) return null;
  var dataNode = jsonObj.nodes[1] && jsonObj.nodes[1].data;
  if (!Array.isArray(dataNode) || dataNode.length === 0 || !dataNode[0]) return null;
  var root = dataNode[0];
  var slugVal = typeof root.id === "number" ? dataNode[root.id] : root.id;
  if (typeof slugVal !== "string" || !slugVal.trim()) return null;

  var serversRaw = typeof root.servers === "number" ? resolveDevalueNode(dataNode, root.servers, 0) : root.servers;
  var subProviders = Array.isArray(serversRaw && serversRaw.subProviders) ? serversRaw.subProviders : [];
  var dubProviders = Array.isArray(serversRaw && serversRaw.dubProviders) ? serversRaw.dubProviders : [];
  return {
    slug: slugVal.trim(),
    subProviders: subProviders.filter(function (p) { return p && p.id && !BLOCKED_PROVIDERS[String(p.id).toLowerCase()]; }),
    dubProviders: dubProviders.filter(function (p) { return p && p.id && !BLOCKED_PROVIDERS[String(p.id).toLowerCase()]; })
  };
}

function parseAniembedHtml(html) {
  var dataMatch = String(html || "").match(/data:\s*\[null,\s*\{type:"data",data:(\{[\s\S]*?\})\s*,uses:/);
  if (!dataMatch) return null;
  var dataStr = dataMatch[1];
  var slugMatch = dataStr.match(/,id:"([^"]+)",anilistId:/) || dataStr.match(/\bid:"([^"]+)",anilistId:/);
  if (!slugMatch || !slugMatch[1]) return null;

  function parseProviderBlock(blockRegex) {
    var m = dataStr.match(blockRegex);
    if (!m || !m[1]) return [];
    var out = [];
    var re = /\{id:"([^"]+)",default:(true|false),tip:"([^"]*)"\}/g;
    var match;
    while ((match = re.exec(m[1])) !== null) {
      if (!BLOCKED_PROVIDERS[match[1].toLowerCase()]) {
        out.push({ id: match[1], default: match[2] === "true", tip: match[3] });
      }
    }
    return out;
  }

  return {
    slug: slugMatch[1].trim(),
    subProviders: parseProviderBlock(/subProviders:\[([\s\S]*?)\]/),
    dubProviders: parseProviderBlock(/dubProviders:\[([\s\S]*?)\]/)
  };
}

function describeAniembedHttpStatus(status) {
  if (status === 403) return "aniembed.se returned HTTP 403 (access restricted or challenge active)";
  if (status === 429) return "aniembed.se returned HTTP 429 (rate limited)";
  if (status === 522) return "aniembed.se returned HTTP 522 (Cloudflare origin connection timed out)";
  if (status === 524) return "aniembed.se returned HTTP 524 (Cloudflare origin response timed out)";
  return "aniembed.se returned HTTP " + status;
}

async function resolveAniembedInfo(anilistId, epNum) {
  var dataUrl = ANIEMBED_BASE + "/e/" + anilistId + "/" + epNum + "/__data.json";
  var dataRes = await fetch(dataUrl, { headers: ANIMEX_HEADERS, timeoutMs: 7000 });
  if (dataRes && dataRes.ok) {
    try {
      var jsonData = await dataRes.json();
      var parsedJson = parseAniembedDataJson(jsonData);
      if (parsedJson) return parsedJson;
    } catch (_) {}
  } else if (dataRes && (dataRes.status === 403 || dataRes.status === 429 || dataRes.status >= 500)) {
    throw new Error(describeAniembedHttpStatus(dataRes.status));
  }

  var htmlRes = await fetch(ANIEMBED_BASE + "/e/" + anilistId + "/" + epNum, {
    timeoutMs: 7000,
    headers: {
      "User-Agent": BROWSER_UA,
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Referer": ANIEMBED_BASE + "/"
    }
  });
  if (!htmlRes) return null;
  if (!htmlRes.ok) {
    if (htmlRes.status === 403 || htmlRes.status === 429 || htmlRes.status >= 500) {
      throw new Error(describeAniembedHttpStatus(htmlRes.status));
    }
    return null;
  }
  try {
    return parseAniembedHtml(await htmlRes.text());
  } catch (_) {
    return null;
  }
}

function buildSafePlaybackHeaders(rawHeaders) {
  var out = {
    "Referer": ANIEMBED_BASE + "/",
    "Origin": ANIEMBED_BASE,
    "User-Agent": BROWSER_UA
  };
  if (rawHeaders && typeof rawHeaders === "object") {
    var ref = sanitizeHttpsUrl(rawHeaders.Referer || rawHeaders.referer);
    var orig = sanitizeHttpsUrl(rawHeaders.Origin || rawHeaders.origin);
    var ua = rawHeaders["User-Agent"] || rawHeaders["user-agent"];
    if (ref) out["Referer"] = ref;
    if (orig) out["Origin"] = orig;
    if (typeof ua === "string" && ua.trim()) out["User-Agent"] = ua.trim();
  }
  return out;
}

function normalizeSubtitles(tracks, providerId) {
  if (!Array.isArray(tracks)) return [];
  var nonCaptionUrls = {};
  for (var k = 0; k < tracks.length; k++) {
    var metaTr = tracks[k];
    if (!metaTr || typeof metaTr !== "object") continue;
    var metaKind = String(metaTr.kind || "subtitles").toLowerCase();
    if (metaKind === "thumbnails" || metaKind === "storyboard" || metaKind === "thumbs" || metaKind === "chapters" || metaKind === "metadata") {
      var metaUrl = resolveAnimexStreamUrl(metaTr.url || metaTr.file || metaTr.src, providerId, "asset");
      if (metaUrl) nonCaptionUrls[metaUrl] = true;
    }
  }
  var out = [];
  var seen = {};
  for (var i = 0; i < tracks.length; i++) {
    var tr = tracks[i];
    if (!tr || typeof tr !== "object") continue;
    var kind = String(tr.kind || "subtitles").toLowerCase();
    if (kind === "thumbnails" || kind === "storyboard" || kind === "thumbs" || kind === "chapters" || kind === "metadata") continue;
    var absUrl = resolveAnimexStreamUrl(tr.url || tr.file || tr.src, providerId, "asset");
    if (!absUrl || nonCaptionUrls[absUrl] || seen[absUrl]) continue;
    seen[absUrl] = true;
    var lang = String(tr.lang || tr.language || "").trim();
    if (!lang) lang = "und";
    out.push({
      url: absUrl,
      language: lang,
      label: cleanText(tr.label || lang),
      mimeType: inferSubtitleMime(absUrl),
      isDefault: Boolean(tr.default)
    });
  }
  return out;
}

function buildYuriEmbedUrl(anilistId, epNum, audioType, providerId) {
  var lang = audioType === "dub" ? "dub" : "sub";
  var serverId = providerId || "yuki";
  return (
    ANIEMBED_BASE +
    "/e/" +
    anilistId +
    "/" +
    epNum +
    "?s=" +
    encodeURIComponent(serverId) +
    "&lang=" +
    encodeURIComponent(lang) +
    "&autoplay=1"
  );
}

function findMatchingYuriProviderId(providers, allowEmptyListFallback) {
  if (!Array.isArray(providers) || providers.length === 0) {
    return allowEmptyListFallback ? "yuki" : null;
  }
  for (var i = 0; i < providers.length; i++) {
    var rawId = providers[i] && providers[i].id ? String(providers[i].id).trim() : "";
    var idLower = rawId.toLowerCase();
    if (idLower === "yuki" || idLower === "yuri") {
      return rawId;
    }
  }
  return null;
}

function buildEmbedFallbackSource(anilistId, epNum, audioType, embedUrl) {
  var isDub = audioType === "dub";
  var language = isDub ? "en" : "ja";
  return {
    id: "aniflow-yuri:" + anilistId + ":" + epNum + ":" + audioType + ":embed",
    uri: embedUrl,
    url: embedUrl,
    sourceType: "embed",
    embedUrl: embedUrl,
    allowedEmbedHosts: ["aniembed.se"],
    mimeType: "text/html",
    quality: "Auto",
    isAdaptive: true,
    audioKind: isDub ? "DUBBED" : "SUBBED",
    language: language,
    audioTracks: [
      {
        language: language,
        label: isDub ? "English" : "Japanese",
        isDefault: true
      }
    ],
    providerName: isDub ? "AniFlow Yuri (Web Embed • English Dub)" : "AniFlow Yuri (Web Embed • Sub)",
    requestHeaders: {
      "Referer": ANIEMBED_BASE + "/",
      "User-Agent": BROWSER_UA
    },
    subtitles: []
  };
}

function buildSourcesFromAnimexPayload(anilistId, epNum, audioType, payload, embedUrl, providerId) {
  if (!payload || !Array.isArray(payload.sources)) return [];
  var effectiveProviderId = providerId || "yuki";
  var isDub = audioType === "dub";
  var audioKind = isDub ? "DUBBED" : "SUBBED";
  var language = isDub ? "en" : "ja";
  var audioTracks = [
    {
      language: language,
      label: isDub ? "English" : "Japanese",
      isDefault: true
    }
  ];
  var headers = buildSafePlaybackHeaders(payload.headers);
  var subtitles = normalizeSubtitles(payload.tracks, effectiveProviderId);
  var out = [];
  var seenUri = {};

  for (var i = 0; i < payload.sources.length; i++) {
    var src = payload.sources[i];
    if (!src || !src.url) continue;
    var resolvedStreamUrl = resolveAnimexStreamUrl(src.url, effectiveProviderId, "master");
    if (!resolvedStreamUrl) continue;
    var typeHint = src.type || src.mimeType || src.format || src.container ||
      (src.isM3U8 || src.isHls || src.hls ? "hls" : (src.isDash || src.dash || src.isMpd ? "dash" : ""));
    var stream = classifyMediaStream(resolvedStreamUrl, typeHint);
    if (!stream || seenUri[stream.uri]) continue;
    seenUri[stream.uri] = true;

    var isMaster = /\/master\.(?:m3u8|txt)(?:[?#]|$)/i.test(stream.uri);
    var heightPx = parseExplicitHeight(src.quality, stream.uri, isMaster);
    var qualityLabel = heightPx ? heightPx + "p" : "Auto";

    var item = {
      id: "aniflow-yuri:" + anilistId + ":" + epNum + ":" + audioType + (i > 0 ? ":" + (i + 1) : ""),
      uri: stream.uri,
      url: stream.uri,
      mimeType: stream.mimeType,
      quality: qualityLabel,
      isAdaptive: isMaster || (stream.adaptive && heightPx === null),
      audioKind: audioKind,
      language: language,
      audioTracks: audioTracks,
      providerName: isDub ? "AniFlow Yuri (English Dub)" : "AniFlow Yuri (Sub)",
      requestHeaders: headers,
      subtitles: subtitles
    };
    if (embedUrl) {
      item.embedUrl = embedUrl;
      item.allowedEmbedHosts = ["aniembed.se"];
    }
    if (heightPx) item.heightPx = heightPx;
    out.push(item);
  }
  return out;
}

function extractSanitizedUrlMeta(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { scheme: "none", host: "none", ext: "none" };
  }
  var trimmed = rawUrl.trim();
  if (!trimmed) {
    return { scheme: "none", host: "none", ext: "none" };
  }
  var schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  var scheme = schemeMatch
    ? schemeMatch[1].toLowerCase()
    : (trimmed.indexOf("//") === 0 && trimmed.charAt(2) !== "/"
      ? "protocol-relative"
      : (trimmed.charAt(0) === "/" && trimmed.charAt(1) !== "/"
        ? "root-relative"
        : (ANIMEX_V1_TOKEN_REGEX.test(trimmed) ? "animex-v1-token" : "relative")));
  var host = "none";
  var hostMatch = trimmed.match(/^(?:[a-zA-Z][a-zA-Z0-9+.-]*:)?\/\/([^\/?#]+)/);
  if (hostMatch && hostMatch[1]) {
    var rawAuthority = hostMatch[1];
    var atIdx = rawAuthority.lastIndexOf("@");
    var hostPort = atIdx !== -1 ? rawAuthority.slice(atIdx + 1) : rawAuthority;
    host = hostPort.split(":")[0].toLowerCase() || "none";
  }
  var pathOnly = trimmed.split("?")[0].split("#")[0];
  var pathAfterHost = hostMatch ? pathOnly.slice(hostMatch[0].length) : pathOnly;
  var lastSlash = pathAfterHost.lastIndexOf("/");
  var lastSeg = lastSlash !== -1 ? pathAfterHost.slice(lastSlash + 1) : pathAfterHost;
  var dotIdx = lastSeg.lastIndexOf(".");
  var ext = dotIdx > 0 && dotIdx < lastSeg.length - 1 ? lastSeg.slice(dotIdx).toLowerCase().slice(0, 12) : "none";
  if (ext !== "none" && !/^\.[a-z0-9]+$/i.test(ext)) {
    ext = "none";
  }
  return { scheme: scheme, host: host, ext: ext };
}

function classifyRejectedUrlReason(rawUrl) {
  var trimmed = String(rawUrl || "").trim();
  if (!trimmed || /[\x00-\x1F\x7F\\]/.test(trimmed)) {
    return "non_https_or_relative:malformed_url";
  }
  if (/^https:\/\//i.test(trimmed) || (trimmed.indexOf("//") === 0 && trimmed.charAt(2) !== "/")) {
    var authMatch = trimmed.match(/^(?:https:)?\/\/([^\/?#]+)(?:[\/?#]|$)/i);
    if (!authMatch) return "non_https_or_relative:malformed_url";
    if (authMatch[1].indexOf("@") !== -1) return "non_https_or_relative:userinfo";
    return "non_https_or_relative:invalid_or_private_host";
  }
  if (trimmed.charAt(0) === "/" && trimmed.charAt(1) !== "/") {
    var pathOnly = trimmed.split("?")[0].split("#")[0];
    if (/(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(pathOnly)) {
      return "non_https_or_relative:unsafe_path";
    }
    return "non_https_or_relative:invalid_base_host";
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return "non_https_or_relative:non_https_scheme";
  }
  return "non_https_or_relative:bare_relative_path";
}

function diagnoseAnimexPayload(label, httpStatus, jsonOk, payload, errTag, providerId) {
  var parts = [label + ": http=" + (httpStatus == null ? "none" : httpStatus) + ", jsonOk=" + Boolean(jsonOk)];
  if (!jsonOk) {
    parts.push("reason=" + (errTag || "json_parse_error"));
    return parts.join(" | ");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    parts.push("topType=" + (Array.isArray(payload) ? "array" : typeof payload));
    parts.push("reason=non_object_payload");
    return parts.join(" | ");
  }
  var topKeys = Object.keys(payload).slice(0, 16);
  parts.push("topKeys=[" + topKeys.join(",") + "]");
  if (!Array.isArray(payload.sources)) {
    parts.push("sourcesCount=not_array");
    parts.push("reason=missing_sources_array");
    return parts.join(" | ");
  }
  var count = payload.sources.length;
  parts.push("sourcesCount=" + count);
  if (count === 0) {
    parts.push("reason=empty_sources_array");
    return parts.join(" | ");
  }
  var first = payload.sources[0];
  if (first && typeof first === "object" && !Array.isArray(first)) {
    parts.push("firstKeys=[" + Object.keys(first).slice(0, 16).join(",") + "]");
  } else {
    parts.push("firstType=" + typeof first);
  }
  var seenUri = {};
  var itemNotes = [];
  var limit = count < 8 ? count : 8;
  for (var i = 0; i < limit; i++) {
    var src = payload.sources[i];
    if (!src || typeof src !== "object") {
      itemNotes.push("#" + i + ":invalid_item");
      continue;
    }
    var candidateUrl = src.url || src.file || src.src || src.link || src.streamUrl || "";
    var meta = extractSanitizedUrlMeta(candidateUrl);
    var displayMeta = meta;
    var reason = "accepted";
    if (!src.url) {
      reason = "missing_url_field";
    } else {
      var abs = resolveAnimexStreamUrl(src.url, providerId || "yuki", "master");
      if (!abs) {
        reason = classifyRejectedUrlReason(src.url);
      } else {
        displayMeta = extractSanitizedUrlMeta(abs);
        if (isBlockedStreamUrl(abs)) {
          reason = "blocked_placeholder_cdn";
        } else {
          var typeHint = src.type || src.mimeType || src.format || src.container ||
            (src.isM3U8 || src.isHls || src.hls ? "hls" : (src.isDash || src.dash || src.isMpd ? "dash" : ""));
          var stream = classifyMediaStream(abs, typeHint);
          if (!stream) {
            var safeType = typeof typeHint === "string" ? typeHint.trim().slice(0, 32).replace(/[^a-zA-Z0-9/+._-]/g, "") : String(typeof typeHint);
            reason = "unrecognized_stream_type(type=" + (safeType || "empty") + ")";
          } else if (seenUri[stream.uri]) {
            reason = "duplicate_uri";
          } else {
            seenUri[stream.uri] = true;
          }
        }
      }
    }
    var rawFormNote = meta.scheme !== displayMeta.scheme ? (",rawScheme=" + meta.scheme) : "";
    itemNotes.push("#" + i + "(scheme=" + displayMeta.scheme + ",host=" + displayMeta.host + ",ext=" + displayMeta.ext + rawFormNote + ",reason=" + reason + ")");
  }
  if (count > limit) {
    itemNotes.push("...+" + (count - limit) + "more");
  }
  parts.push("items=[" + itemNotes.join("; ") + "]");
  return parts.join(" | ");
}

async function fetchAnimexYuriSources(slug, anilistId, epNum, audioType, embedUrl, preferredProviderId) {
  var candidates = preferredProviderId ? [preferredProviderId] : ["yuki"];
  var label = audioType === "dub" ? "Yuri DUB" : "Yuri SUB";
  var lastDiag = label + ": not_attempted";
  for (var i = 0; i < candidates.length; i++) {
    var url =
      ANIMEX_API_BASE +
      "/rest/api/sources?id=" + encodeURIComponent(slug) +
      "&epNum=" + epNum +
      "&type=" + audioType +
      "&providerId=" + encodeURIComponent(candidates[i]);
    var data = null;
    try {
      var res = await fetch(url, { headers: ANIMEX_HEADERS, timeoutMs: ANIMEX_SOURCES_TIMEOUT_MS });
      if (!res) {
        lastDiag = diagnoseAnimexPayload(label, null, false, null, "fetch_null");
      } else if (!res.ok) {
        lastDiag = diagnoseAnimexPayload(label, res.status, false, null, "http_non_2xx");
      } else {
        var rawText = null;
        try {
          rawText = typeof res.text === "function" ? await res.text() : null;
        } catch (_) {
          rawText = null;
        }
        if (typeof rawText === "string") {
          try {
            data = JSON.parse(rawText);
          } catch (_) {
            data = null;
            lastDiag = diagnoseAnimexPayload(label, res.status, false, null, "json_parse_error");
          }
        } else {
          try {
            data = await res.json();
          } catch (_) {
            data = null;
            lastDiag = diagnoseAnimexPayload(label, res.status, false, null, "json_parse_error");
          }
        }
        if (data !== null) {
          lastDiag = diagnoseAnimexPayload(label, res.status, true, data, null, candidates[i]);
        }
      }
    } catch (err) {
      data = null;
      var errMsg = err && err.message ? String(err.message).toLowerCase() : "";
      var errTag = (errMsg.indexOf("timed out") !== -1 || errMsg.indexOf("timeout") !== -1)
        ? "fetch_timeout"
        : (errMsg.indexOf("abort") !== -1 || errMsg.indexOf("cancel") !== -1 ? "fetch_aborted" : "fetch_exception");
      lastDiag = diagnoseAnimexPayload(label, null, false, null, errTag, candidates[i]);
    }
    var built = buildSourcesFromAnimexPayload(anilistId, epNum, audioType, data, embedUrl, candidates[i]);
    if (built.length > 0) return { sources: built, diagnostic: lastDiag };
  }
  return { sources: [], diagnostic: lastDiag };
}

async function getVideoSources(targetId, fast, opts) {
  var mediaTypePref = opts && opts.mediaType ? String(opts.mediaType).toLowerCase() : "";
  var categoryPref = opts && opts.category ? String(opts.category).toLowerCase() : "";
  if (mediaTypePref === "movie" || categoryPref === "movies") {
    return { sources: [] };
  }

  var target = extractEpisodeTarget(targetId, opts);
  if (!target) return { sources: [] };

  var info = await resolveAniembedInfo(target.anilistId, target.epNum);
  if (!info || !info.slug) return { sources: [] };

  var audioSetting =
    typeof getSetting === "function"
      ? String(getSetting("audio_mode", "all") || "all").toLowerCase()
      : "all";
  var wantSub = audioSetting !== "dub" && categoryPref !== "dub";
  var wantDub = audioSetting !== "sub" && categoryPref !== "sub";

  var subProviderId = wantSub ? findMatchingYuriProviderId(info.subProviders, true) : null;
  var dubProviderId = wantDub ? findMatchingYuriProviderId(info.dubProviders, false) : null;

  var tasks = [];
  if (subProviderId) {
    tasks.push((async function () {
      var subEmbedUrl = buildYuriEmbedUrl(target.anilistId, target.epNum, "sub", subProviderId);
      var subRes = await fetchAnimexYuriSources(info.slug, target.anilistId, target.epNum, "sub", subEmbedUrl, subProviderId);
      return {
        sources: subRes.sources.length > 0
          ? subRes.sources
          : [buildEmbedFallbackSource(target.anilistId, target.epNum, "sub", subEmbedUrl)],
        diagnostic: subRes.diagnostic
      };
    })());
  }
  if (dubProviderId) {
    tasks.push((async function () {
      var dubEmbedUrl = buildYuriEmbedUrl(target.anilistId, target.epNum, "dub", dubProviderId);
      var dubRes = await fetchAnimexYuriSources(info.slug, target.anilistId, target.epNum, "dub", dubEmbedUrl, dubProviderId);
      return {
        sources: dubRes.sources.length > 0
          ? dubRes.sources
          : [buildEmbedFallbackSource(target.anilistId, target.epNum, "dub", dubEmbedUrl)],
        diagnostic: dubRes.diagnostic
      };
    })());
  }

  var resolvedGroups = await Promise.all(tasks);
  var allSources = [];
  var allDiagnostics = [];
  for (var i = 0; i < resolvedGroups.length; i++) {
    if (resolvedGroups[i].diagnostic) {
      allDiagnostics.push(resolvedGroups[i].diagnostic);
    }
    for (var j = 0; j < resolvedGroups[i].sources.length; j++) {
      allSources.push(resolvedGroups[i].sources[j]);
    }
  }

  var out = { sources: allSources };
  if (allDiagnostics.length > 0) {
    out.diagnostics = allDiagnostics.join("\n");
  }
  return out;
}

module.exports = {
  getInfo: getInfo,
  getSettings: getSettings,
  getHome: getHome,
  getHomePage: getHomePage,
  popular: popular,
  latest: latest,
  search: search,
  getDetail: getDetail,
  getEpisodes: getEpisodes,
  getVideoSources: getVideoSources,
  _internal: {
    parseAniembedDataJson: parseAniembedDataJson,
    parseAniembedHtml: parseAniembedHtml,
    buildSourcesFromAnimexPayload: buildSourcesFromAnimexPayload,
    sanitizeHttpsUrl: sanitizeHttpsUrl,
    resolveAnimexStreamUrl: resolveAnimexStreamUrl,
    classifyMediaStream: classifyMediaStream,
    extractSanitizedUrlMeta: extractSanitizedUrlMeta,
    diagnoseAnimexPayload: diagnoseAnimexPayload
  }
};
