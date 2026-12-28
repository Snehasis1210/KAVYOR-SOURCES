/**
 * Wikimedia Commons Open Cinema Provider (KAVYOR COMMUNITY_JS)
 * Official API: https://commons.wikimedia.org/w/api.php
 * Media / Transcode CDN: https://upload.wikimedia.org
 */

const WM_API = "https://commons.wikimedia.org/w/api.php";
const WM_WIKI_PREFIX = "https://commons.wikimedia.org/wiki/";
const DEFAULT_LIMIT = 20;

const CURATED_OPEN_FILMS = [
  "File:Tears of Steel in 4k - Official Blender Foundation release.webm",
  "File:Sintel movie 4K.webm",
  "File:Big Buck Bunny 4k.webm",
  "File:Caminandes - Gran Dillama - Blender Foundation's new Open Movie.webm",
  "File:Cosmos Laundromat - First Cycle. Official Blender Foundation release.webm",
  "File:Agent 327 - Operation Barbershop.webm",
  "File:Hero - Blender Open Movie.webm",
  "File:Spring - Blender Open Movie.webm"
];

function stripHtml(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

function isOwnedId(rawId) {
  if (!rawId || typeof rawId !== "string") return false;
  const trimmed = rawId.trim();
  if (!trimmed) return false;
  if (trimmed.indexOf("wm:") === 0 || trimmed.indexOf("File:") === 0) return true;
  if (/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/i.test(trimmed)) return true;
  return !/^[a-z]+:\/\//i.test(trimmed) && !/^[a-z]+:/i.test(trimmed);
}

function extractFileTitle(rawId) {
  if (!rawId || typeof rawId !== "string") return null;
  let trimmed = rawId.trim();
  if (trimmed.indexOf("wm:") === 0) {
    trimmed = trimmed.slice(3).trim();
  }
  const wikiMatch = trimmed.match(/^https:\/\/commons\.wikimedia\.org\/wiki\/(File:.+)$/i);
  if (wikiMatch) {
    try {
      trimmed = decodeURIComponent(wikiMatch[1]).replace(/_/g, " ");
    } catch (_e) {
      trimmed = wikiMatch[1].replace(/_/g, " ");
    }
  }
  if (!/^File:/i.test(trimmed)) return null;
  return "File:" + trimmed.slice(5).trim();
}

function encodeWikiFileUrl(fileTitle) {
  const slug = String(fileTitle || "").replace(/ /g, "_");
  const slashIdx = slug.indexOf(":");
  if (slashIdx <= 0) return WM_WIKI_PREFIX + encodeURIComponent(slug);
  return WM_WIKI_PREFIX + slug.slice(0, slashIdx + 1) + encodeURIComponent(slug.slice(slashIdx + 1));
}

function inferYear(meta) {
  if (!meta) return null;
  const raw = (meta.DateTimeOriginal && meta.DateTimeOriginal.value) ||
    (meta.DateTime && meta.DateTime.value) || "";
  const m = String(raw).match(/\b((?:18|19|20)\d{2})\b/);
  return m ? m[1] : null;
}

function mapVideoPageToItem(page) {
  if (!page || !page.title || !Array.isArray(page.videoinfo) || page.videoinfo.length === 0) {
    return null;
  }
  const vi = page.videoinfo[0];
  if (!vi || !vi.url || !/^https:\/\/upload\.wikimedia\.org\//i.test(vi.url)) {
    return null;
  }
  const meta = vi.extmetadata || {};
  const license = stripHtml(meta.LicenseShortName && meta.LicenseShortName.value);
  const artist = stripHtml(meta.Artist && meta.Artist.value);
  const descText = stripHtml(meta.ImageDescription && meta.ImageDescription.value);
  const displayTitle = page.title.replace(/^File:/i, "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/_/g, " ").trim();
  const header = [
    vi.width && vi.height ? (vi.width + "x" + vi.height) : null,
    license ? ("License: " + license) : null,
    artist ? ("By " + artist) : null
  ].filter(Boolean).join(" • ");

  return {
    id: encodeWikiFileUrl(page.title),
    title: displayTitle,
    kind: "MOVIE",
    description: descText ? (header ? header + "\n" + descText : descText) : header,
    posterUrl: (typeof vi.thumburl === "string" && /^https:\/\/upload\.wikimedia\.org\//i.test(vi.thumburl))
      ? vi.thumburl
      : null,
    year: inferYear(meta)
  };
}

async function fetchWmJson(params) {
  const qs = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null)
    .map((k) => {
      let encodedVal = encodeURIComponent(String(params[k]));
      if (k === "gsrsearch") {
        // Wikimedia CirrusSearch requires literal colon in filetype:video
        encodedVal = encodedVal.replace(/^filetype%3Avideo/i, "filetype:video");
      }
      return encodeURIComponent(k) + "=" + encodedVal;
    })
    .join("&");
  const resp = await fetch(WM_API + "?" + qs);
  if (!resp || !resp.ok) {
    throw new Error("Wikimedia Commons API failed with HTTP " + (resp ? resp.status : 0));
  }
  return await resp.json();
}

function normalizeMimeFromType(typeStr, url) {
  const lowerType = String(typeStr || "").toLowerCase();
  const lowerUrl = String(url || "").toLowerCase();
  if (lowerType.indexOf("mpegurl") !== -1 || /\.m3u8(?:\?|$)/i.test(lowerUrl)) {
    return "application/x-mpegURL";
  }
  if (lowerType.indexOf("dash+xml") !== -1 || /\.mpd(?:\?|$)/i.test(lowerUrl)) {
    return "application/dash+xml";
  }
  if (lowerType.indexOf("mp4") !== -1 || /\.mp4(?:\?|$)/i.test(lowerUrl)) {
    return "video/mp4";
  }
  if (lowerType.indexOf("webm") !== -1 || /\.webm(?:\?|$)/i.test(lowerUrl)) {
    return "video/webm";
  }
  if (lowerType.indexOf("ogg") !== -1 || /\.ogv(?:\?|$)/i.test(lowerUrl)) {
    return "video/ogg";
  }
  return null;
}

function buildQualityLabel(width, height, mimeType, isAdaptive) {
  if (mimeType === "application/x-mpegURL") {
    return height ? ("Auto HLS (" + height + "p)") : "Auto HLS";
  }
  if (mimeType === "application/dash+xml") {
    return height ? ("DASH (" + height + "p)") : "Adaptive DASH";
  }
  if ((width && width >= 3800) || (height && height >= 2160)) {
    return height ? ("4K (" + width + "x" + height + ")") : "4K";
  }
  if (height && height > 0) {
    return height + "p";
  }
  return isAdaptive ? "Adaptive" : "Original";
}

async function fetchTimedTextSubtitles(fileTitle) {
  const prefix = String(fileTitle || "").replace(/^File:/i, "").replace(/ /g, "_");
  if (!prefix) return [];
  try {
    const json = await fetchWmJson({
      action: "query",
      list: "allpages",
      apprefix: prefix,
      apnamespace: 102,
      aplimit: 50,
      format: "json",
      origin: "*"
    });
    const pages = json && json.query && Array.isArray(json.query.allpages) ? json.query.allpages : [];
    const seenLangs = {};
    const subs = [];
    for (let i = 0; i < pages.length; i += 1) {
      const title = pages[i] && pages[i].title ? String(pages[i].title) : "";
      const match = title.match(/\.([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})?)\.(?:srt|vtt)$/i);
      if (!match) continue;
      const lang = match[1].toLowerCase();
      if (seenLangs[lang]) continue;
      seenLangs[lang] = true;
      subs.push({
        url: WM_API + "?action=timedtext&title=" + encodeURIComponent(fileTitle) +
          "&lang=" + encodeURIComponent(lang) + "&trackformat=vtt",
        language: lang,
        label: lang.toUpperCase() + " (WebVTT)",
        mimeType: "text/vtt",
        isDefault: lang === "en" || subs.length === 0
      });
    }
    return subs;
  } catch (_err) {
    return [];
  }
}

async function buildSourcesForFile(fileTitle) {
  const json = await fetchWmJson({
    action: "query",
    titles: fileTitle,
    prop: "videoinfo",
    viprop: "url|mime|size|derivatives|extmetadata",
    viurlwidth: 500,
    format: "json",
    origin: "*"
  });
  const pages = json && json.query && json.query.pages ? json.query.pages : {};
  const pageKeys = Object.keys(pages);
  if (pageKeys.length === 0) return null;
  const page = pages[pageKeys[0]];
  if (!page || page.missing !== undefined || !Array.isArray(page.videoinfo) || page.videoinfo.length === 0) {
    return null;
  }
  const vi = page.videoinfo[0];
  const subtitles = await fetchTimedTextSubtitles(page.title);
  const meta = vi.extmetadata || {};
  const itemMeta = mapVideoPageToItem(page);
  const rawSources = [];
  const seenUrls = {};

  function addCandidate(url, rawMime, width, height, priorityHint) {
    if (!url || typeof url !== "string" || seenUrls[url]) return;
    if (!/^https:\/\/upload\.wikimedia\.org\//i.test(url)) return;
    const mimeType = normalizeMimeFromType(rawMime, url);
    if (!mimeType) return;
    seenUrls[url] = true;

    const w = typeof width === "number" && width > 0 ? width : null;
    const hRaw = typeof height === "number" && height > 0 ? height : null;
    const effectiveHeight = (w && w >= 3800 && (!hRaw || hRaw < 2160)) ? 2160 : hRaw;
    const isAdaptive = mimeType === "application/x-mpegURL" || mimeType === "application/dash+xml";
    const quality = buildQualityLabel(w, hRaw, mimeType, isAdaptive);

    const is4k = (w && w >= 3800) || (hRaw && hRaw >= 2160);
    const rankBase = isAdaptive
      ? (mimeType === "application/x-mpegURL" ? 1 : 2)
      : (mimeType === "video/mp4" ? 3 : 4);
    const resScore = is4k ? 2160 : (effectiveHeight || 0);

    rawSources.push({
      id: encodeWikiFileUrl(page.title) + "#s" + rawSources.length,
      url: url,
      mimeType: mimeType,
      quality: quality,
      heightPx: effectiveHeight,
      isAdaptive: isAdaptive,
      audioKind: "ORIGINAL",
      language: "en",
      providerName: "Wikimedia Commons Open Cinema",
      subtitles: subtitles,
      _rank: (priorityHint || rankBase) * 10000 - resScore
    });
  }

  // Original file (stripped of utm parameters if desired, or exact https CDN url)
  if (vi.url) {
    addCandidate(String(vi.url).split("?")[0], vi.mime, vi.width, vi.height, 4);
  }
  if (Array.isArray(vi.derivatives)) {
    for (let i = 0; i < vi.derivatives.length; i += 1) {
      const d = vi.derivatives[i];
      if (!d || !d.src) continue;
      addCandidate(d.src, d.type, d.width, d.height, null);
    }
  }

  rawSources.sort((a, b) => a._rank - b._rank);

  return {
    page: page,
    meta: meta,
    item: itemMeta,
    subtitles: subtitles,
    sources: rawSources.map((s) => ({
      id: s.id,
      url: s.url,
      mimeType: s.mimeType,
      quality: s.quality,
      heightPx: s.heightPx,
      isAdaptive: s.isAdaptive,
      audioKind: s.audioKind,
      language: s.language,
      providerName: s.providerName,
      subtitles: s.subtitles
    }))
  };
}

const provider = {
  id: "wikimedia-open-cinema",
  name: "Wikimedia Commons Open Cinema",
  version: "1.0.0",

  async search(query, page) {
    if (!query || typeof query !== "string" || !query.trim()) return [];
    const pageNum = typeof page === "number" && page >= 1 ? Math.floor(page) : 1;
    const offset = (pageNum - 1) * DEFAULT_LIMIT;
    const json = await fetchWmJson({
      action: "query",
      generator: "search",
      gsrsearch: "filetype:video " + query.trim(),
      gsrnamespace: 6,
      gsrlimit: DEFAULT_LIMIT,
      gsroffset: offset,
      prop: "videoinfo",
      viprop: "url|mime|size|extmetadata",
      viurlwidth: 500,
      format: "json",
      origin: "*"
    });
    const pages = json && json.query && json.query.pages ? json.query.pages : {};
    const list = Object.keys(pages)
      .map((k) => pages[k])
      .sort((a, b) => (a.index || 0) - (b.index || 0));
    const items = [];
    for (let i = 0; i < list.length; i += 1) {
      const mapped = mapVideoPageToItem(list[i]);
      if (mapped) items.push(mapped);
    }
    return items;
  },

  async getHome() {
    const json = await fetchWmJson({
      action: "query",
      titles: CURATED_OPEN_FILMS.join("|"),
      prop: "videoinfo",
      viprop: "url|mime|size|extmetadata",
      viurlwidth: 500,
      format: "json",
      origin: "*"
    });
    const pages = json && json.query && json.query.pages ? json.query.pages : {};
    const items = [];
    const keys = Object.keys(pages);
    for (let i = 0; i < keys.length; i += 1) {
      const mapped = mapVideoPageToItem(pages[keys[i]]);
      if (mapped) items.push(mapped);
    }
    return {
      items: items,
      hasNextPage: false,
      page: 1
    };
  },

  async popular(opts) {
    const page = opts && typeof opts.page === "number" && opts.page >= 1 ? Math.floor(opts.page) : 1;
    if (page === 1) {
      return await this.getHome();
    }
    const items = await this.search("Blender Foundation open movie", page);
    return {
      items: items,
      hasNextPage: items.length >= DEFAULT_LIMIT,
      page: page
    };
  },

  async getDetail(item) {
    if (!isOwnedId(item)) return null;
    const fileTitle = extractFileTitle(item);
    if (!fileTitle) return null;
    const resolved = await buildSourcesForFile(fileTitle);
    if (!resolved || !resolved.item) return null;

    const license = stripHtml(resolved.meta.LicenseShortName && resolved.meta.LicenseShortName.value);
    const langs = resolved.subtitles.map((s) => s.language);
    if (langs.indexOf("en") === -1) langs.unshift("en");

    return {
      id: resolved.item.id,
      title: resolved.item.title,
      kind: "MOVIE",
      posterUrl: resolved.item.posterUrl,
      year: resolved.item.year,
      synopsis: resolved.item.description,
      genres: ["Open Cinema", "Creative Commons"],
      status: license || "Open License",
      releaseDate: resolved.item.year,
      availableLanguages: langs,
      externalIds: { wikimedia_file: resolved.page.title }
    };
  },

  async getEpisodes() {
    return [];
  },

  async getSources(item) {
    if (!isOwnedId(item)) return { sources: [] };
    let fileTitle = extractFileTitle(item);
    if (!fileTitle) {
      const candidates = await this.search(String(item), 1);
      if (candidates.length > 0) {
        fileTitle = extractFileTitle(candidates[0].id);
      }
    }
    if (!fileTitle) return { sources: [] };
    const resolved = await buildSourcesForFile(fileTitle);
    if (!resolved) return { sources: [] };
    return { sources: resolved.sources };
  },

  async resolveStream(source) {
    if (!source || !source.uri) return { sources: [] };
    const rawId = typeof source.id === "string" ? source.id.split("#")[0] : "";
    const fileTitle = extractFileTitle(rawId);
    if (!fileTitle) {
      if (/^https:\/\/upload\.wikimedia\.org\//i.test(source.uri)) {
        return {
          sources: [
            {
              id: source.id || "wm:direct",
              url: source.uri,
              mimeType: source.mimeType || normalizeMimeFromType(null, source.uri) || "video/webm",
              quality: source.quality || "Original",
              heightPx: source.heightPx || null,
              audioKind: "ORIGINAL",
              language: source.language || "en",
              providerName: "Wikimedia Commons Open Cinema"
            }
          ]
        };
      }
      return { sources: [] };
    }
    const resolved = await buildSourcesForFile(fileTitle);
    if (!resolved || resolved.sources.length === 0) return { sources: [] };
    const exact = resolved.sources.filter((s) => s.url === source.uri);
    return { sources: exact.length > 0 ? exact : [resolved.sources[0]] };
  }
};

export default provider;
