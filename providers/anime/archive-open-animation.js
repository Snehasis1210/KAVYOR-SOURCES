/**
 * Internet Archive Open Animation Provider (KAVYOR COMMUNITY_JS)
 * Official API: https://archive.org (/advancedsearch.php, /metadata/{identifier}, /download/{identifier}/{file})
 */

const IA_BASE = "https://archive.org";
const IA_ANIME_SCHEME = "ia-anime://";
const DEFAULT_ROWS = 20;

const ANIMATION_COLLECTIONS =
  "(collection:classic_cartoons OR collection:animationandcartoons OR subject:anime)";

function stripHtml(raw) {
  if (!raw) return "";
  const text = Array.isArray(raw) ? raw.join("\n") : String(raw);
  return text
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

function firstString(val) {
  if (typeof val === "string") return val.trim();
  if (Array.isArray(val) && val.length > 0 && typeof val[0] === "string") return val[0].trim();
  return "";
}

function extractYear(rawYear, rawDate) {
  const candidates = [firstString(rawYear), firstString(rawDate)];
  for (let i = 0; i < candidates.length; i += 1) {
    const m = candidates[i].match(/\b((?:18|19|20)\d{2})\b/);
    if (m) return m[1];
  }
  return null;
}

function isOwnedId(rawId) {
  if (!rawId || typeof rawId !== "string") return false;
  const trimmed = rawId.trim();
  if (!trimmed) return false;
  if (trimmed.indexOf(IA_ANIME_SCHEME) === 0 || trimmed.indexOf("ia-anime:") === 0) return true;
  return !/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) && !/^[a-z][a-z0-9-]*:/i.test(trimmed);
}

function extractIdentifierAndEpisodeStem(rawId) {
  if (!rawId || typeof rawId !== "string") return { id: null, stem: null };
  let trimmed = rawId.trim();
  if (trimmed.indexOf(IA_ANIME_SCHEME) === 0) {
    trimmed = trimmed.slice(IA_ANIME_SCHEME.length).trim();
  } else if (trimmed.indexOf("ia-anime:") === 0) {
    trimmed = trimmed.slice(9).trim();
  }
  const parts = trimmed.split("::");
  const idPart = parts[0] ? parts[0].split(/[/?#]/)[0].trim() : "";
  const stemPart = parts.length > 1 && parts[1] ? decodeSafe(parts[1]) : null;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,127}$/.test(idPart)) {
    return { id: null, stem: null };
  }
  return { id: idPart, stem: stemPart };
}

function decodeSafe(val) {
  try {
    return decodeURIComponent(val);
  } catch (_e) {
    return val;
  }
}

function normalizeLanguageCode(rawLang) {
  const raw = firstString(rawLang).toLowerCase();
  if (!raw) return "en";
  if (raw === "hin" || raw === "hindi" || raw === "hi") return "hi";
  if (raw === "jpn" || raw === "japanese" || raw === "ja") return "ja";
  if (raw === "eng" || raw === "english" || raw === "en") return "en";
  if (/^[a-z]{2,3}$/.test(raw)) return raw;
  return "en";
}

function encodeArchivePath(fileName) {
  return String(fileName || "")
    .split("/")
    .map((segment) => {
      if (!segment) return "";
      return encodeURIComponent(decodeSafe(segment));
    })
    .join("/");
}

function isPlayableVideoFile(fileObj) {
  if (!fileObj || typeof fileObj.name !== "string") return false;
  if (fileObj.private === true || fileObj.private === "true") return false;
  const lower = fileObj.name.trim().toLowerCase();
  const format = typeof fileObj.format === "string" ? fileObj.format.toLowerCase() : "";
  if (lower.indexOf(".thumbs/") !== -1 || lower.indexOf("__ia_thumb") !== -1) return false;
  if (/\.m3u8$/i.test(lower)) return true;
  if (/\.(?:mp4|m4v|webm|mkv)$/i.test(lower)) return true;
  if (format === "mpeg4" || format === "h.264 ia" || format === "h.264" || format === "512kb mpeg4" || format === "matroska" || format === "webm") {
    return !/\.(?:ogv|avi|mpg|mpeg|flv|mov|wmv|rmvb|iso)$/i.test(lower);
  }
  return false;
}

function inferVideoMeta(fileObj) {
  const name = String(fileObj.name || "");
  const lower = name.toLowerCase();
  const format = String(fileObj.format || "").toLowerCase();
  const parsedHeight = parseInt(fileObj.height, 10);
  let heightPx = !isNaN(parsedHeight) && parsedHeight > 0 ? parsedHeight : null;

  if (/\.m3u8$/i.test(lower)) {
    return { quality: "Auto (HLS)", heightPx: heightPx, mimeType: "application/x-mpegURL", isAdaptive: true, rank: 0 };
  }
  if (!heightPx) {
    if (/(?:^|[^\d])2160p?(?:[^\d]|$)/.test(lower)) heightPx = 2160;
    else if (/(?:^|[^\d])1440p?(?:[^\d]|$)/.test(lower)) heightPx = 1440;
    else if (/(?:^|[^\d])1080p?(?:[^\d]|$)/.test(lower)) heightPx = 1080;
    else if (/(?:^|[^\d])720p?(?:[^\d]|$)/.test(lower)) heightPx = 720;
    else if (/(?:^|[^\d])480p?(?:[^\d]|$)/.test(lower) || format === "512kb mpeg4") heightPx = 480;
  }

  const mimeType = /\.webm$/i.test(lower)
    ? "video/webm"
    : /\.mkv$/i.test(lower)
      ? "video/x-matroska"
      : "video/mp4";

  const quality = heightPx
    ? (heightPx >= 2160 ? "4K (2160p)" : heightPx + "p")
    : format === "h.264 ia"
      ? "MP4 (H.264)"
      : format === "mpeg4"
        ? "MP4"
        : /\.webm$/i.test(lower)
          ? "WebM"
          : /\.mkv$/i.test(lower)
            ? "MKV"
            : "MP4";

  const containerRank = mimeType === "video/mp4" ? 1 : mimeType === "video/webm" ? 3 : 4;
  const sourceRank = fileObj.source === "original" ? 0 : 1;
  const resPenalty = heightPx ? Math.max(0, 3000 - heightPx) : 1500;
  return {
    quality: quality,
    heightPx: heightPx,
    mimeType: mimeType,
    isAdaptive: false,
    rank: containerRank * 10000 + sourceRank * 1000 + resPenalty
  };
}

function inferAudioKind(metaText) {
  const lower = String(metaText || "").toLowerCase();
  if (lower.indexOf("dual audio") !== -1 || lower.indexOf("dual-audio") !== -1) return "DUAL_AUDIO";
  if (lower.indexOf("dubbed") !== -1 || lower.indexOf("hindi dub") !== -1 || lower.indexOf("eng dub") !== -1) return "DUBBED";
  if (lower.indexOf("subbed") !== -1 || lower.indexOf("eng sub") !== -1) return "SUBBED";
  return "ORIGINAL";
}

function extractSubtitles(identifier, files) {
  const subs = [];
  for (let i = 0; i < files.length; i += 1) {
    const f = files[i];
    if (!f || typeof f.name !== "string" || f.private === true || f.private === "true") continue;
    const lower = f.name.toLowerCase();
    const mime = /\.vtt$/i.test(lower)
      ? "text/vtt"
      : /\.srt$/i.test(lower)
        ? "application/x-subrip"
        : null;
    if (!mime) continue;
    const langMatch = lower.match(/\.([a-z]{2,3})\.(?:vtt|srt)$/i);
    const lang = normalizeLanguageCode(langMatch ? langMatch[1] : "en");
    subs.push({
      url: IA_BASE + "/download/" + encodeURIComponent(identifier) + "/" + encodeArchivePath(f.name),
      language: lang,
      label: lang.toUpperCase() + (mime === "text/vtt" ? " (VTT)" : " (SRT)"),
      mimeType: mime,
      isDefault: subs.length === 0
    });
  }
  return subs;
}

function normalizedStem(fileName) {
  return String(fileName || "")
    .replace(/^.*\//, "")
    .replace(/\.(?:ia\.)?(?:mp4|m4v|webm|mkv|m3u8)$/i, "")
    .replace(/_512kb$/i, "")
    .trim();
}

function buildAnimationSourcesAndEpisodes(identifier, metaJson, requestedStem) {
  if (!metaJson || metaJson.is_dark === true || metaJson.is_dark === "true" ||
      metaJson.is_restricted === true || metaJson.is_restricted === "true") {
    return { sources: [], episodes: [], restricted: true };
  }
  const md = metaJson.metadata || {};
  const acc = md["access-restricted-item"];
  if (acc === true || acc === "true" || acc === "1" || acc === 1) {
    return { sources: [], episodes: [], restricted: true };
  }
  const files = Array.isArray(metaJson.files) ? metaJson.files : [];
  if (files.length === 0) return { sources: [], episodes: [], restricted: true };

  const itemLang = normalizeLanguageCode(md.language);
  const audioKind = inferAudioKind([firstString(md.title), stripHtml(md.description)].join(" "));
  const subtitles = extractSubtitles(identifier, files);
  const itemTitle = firstString(md.title) || identifier;

  const grouped = {};
  const stemOrder = [];
  for (let i = 0; i < files.length; i += 1) {
    const f = files[i];
    if (!isPlayableVideoFile(f)) continue;
    const videoMeta = inferVideoMeta(f);
    const stem = normalizedStem(f.name) || itemTitle;
    if (!grouped[stem]) {
      grouped[stem] = [];
      stemOrder.push(stem);
    }
    grouped[stem].push({
      id: "ia-anime:" + identifier + ":" + encodeArchivePath(f.name),
      url: IA_BASE + "/download/" + encodeURIComponent(identifier) + "/" + encodeArchivePath(f.name),
      mimeType: videoMeta.mimeType,
      quality: videoMeta.quality,
      heightPx: videoMeta.heightPx,
      isAdaptive: videoMeta.isAdaptive,
      audioKind: audioKind,
      language: itemLang,
      providerName: "Internet Archive Open Animation",
      subtitles: subtitles,
      _stem: stem,
      _rank: videoMeta.rank
    });
  }

  stemOrder.sort();
  const episodes = [];
  const allSources = [];
  for (let sIdx = 0; sIdx < stemOrder.length; sIdx += 1) {
    const stem = stemOrder[sIdx];
    const variants = grouped[stem];
    variants.sort((a, b) => a._rank - b._rank);
    for (let v = 0; v < variants.length; v += 1) {
      allSources.push(variants[v]);
    }
    if (stemOrder.length > 1) {
      episodes.push({
        id: IA_ANIME_SCHEME + encodeURIComponent(identifier) + "::" + encodeURIComponent(stem),
        title: stem.replace(/[_]+/g, " ").trim(),
        seasonNumber: 1,
        episodeNumber: sIdx + 1,
        thumbnailUrl: IA_BASE + "/services/img/" + encodeURIComponent(identifier),
        url: variants[0].url,
        mimeType: variants[0].mimeType
      });
    }
  }

  const filtered = requestedStem
    ? allSources.filter((s) => s._stem === requestedStem)
    : allSources;
  const finalSources = filtered.length > 0 ? filtered : allSources;

  return {
    sources: finalSources,
    episodes: episodes,
    restricted: false
  };
}

async function fetchArchiveJson(url) {
  const resp = await fetch(url);
  if (!resp || !resp.ok) {
    throw new Error("Internet Archive API failed with HTTP " + (resp ? resp.status : 0));
  }
  return await resp.json();
}

function buildSearchUrl(lucene, sortExpr, page, rows) {
  return IA_BASE + "/advancedsearch.php?q=" + encodeURIComponent(lucene) +
    "&sort[]=" + encodeURIComponent(sortExpr) +
    "&fl[]=identifier,title,description,creator,year,publicdate,language" +
    "&rows=" + rows +
    "&page=" + page +
    "&output=json";
}

function docToItem(doc) {
  if (!doc || !doc.identifier) return null;
  const parsed = extractIdentifierAndEpisodeStem(String(doc.identifier));
  if (!parsed.id) return null;
  const year = extractYear(doc.year, doc.publicdate);
  const creator = firstString(doc.creator) || "Internet Archive";
  const lang = firstString(doc.language);
  const header = [
    "Creator: " + creator,
    year ? ("Year: " + year) : null,
    lang ? ("Language: " + lang) : null
  ].filter(Boolean).join(" • ");
  const desc = stripHtml(doc.description);

  return {
    id: IA_ANIME_SCHEME + encodeURIComponent(parsed.id),
    title: firstString(doc.title) || parsed.id,
    kind: "ANIME",
    description: desc ? (header + "\n" + desc) : header,
    posterUrl: IA_BASE + "/services/img/" + encodeURIComponent(parsed.id),
    year: year
  };
}

const provider = {
  id: "archive-open-animation",
  name: "Internet Archive Open Animation",
  version: "1.0.0",

  async search(query, page) {
    if (!query || typeof query !== "string" || !query.trim()) return [];
    const pageNum = typeof page === "number" && page >= 1 ? Math.floor(page) : 1;
    const cleanQ = query.trim().replace(/["()]/g, " ");
    const lucene = 'mediatype:movies AND NOT access-restricted-item:true AND ' + ANIMATION_COLLECTIONS +
      ' AND (title:("' + cleanQ + '") OR (' + cleanQ + ')) AND format:(MPEG4 OR "h.264 IA" OR "h.264" OR Matroska OR WebM)';
    const json = await fetchArchiveJson(buildSearchUrl(lucene, "downloads desc", pageNum, DEFAULT_ROWS));
    const docs = json && json.response && Array.isArray(json.response.docs) ? json.response.docs : [];
    const items = [];
    for (let i = 0; i < docs.length; i += 1) {
      const mapped = docToItem(docs[i]);
      if (mapped) items.push(mapped);
    }
    return items;
  },

  async getHome() {
    const lucene = 'mediatype:movies AND NOT access-restricted-item:true AND ' + ANIMATION_COLLECTIONS +
      ' AND format:(MPEG4 OR "h.264 IA" OR "h.264")';
    const json = await fetchArchiveJson(buildSearchUrl(lucene, "downloads desc", 1, DEFAULT_ROWS));
    const response = json && json.response ? json.response : {};
    const docs = Array.isArray(response.docs) ? response.docs : [];
    const numFound = typeof response.numFound === "number" ? response.numFound : docs.length;
    const items = [];
    for (let i = 0; i < docs.length; i += 1) {
      const mapped = docToItem(docs[i]);
      if (mapped) items.push(mapped);
    }
    return { items: items, hasNextPage: DEFAULT_ROWS < numFound, page: 1 };
  },

  async popular(opts) {
    const page = opts && typeof opts.page === "number" && opts.page >= 1 ? Math.floor(opts.page) : 1;
    const lucene = 'mediatype:movies AND NOT access-restricted-item:true AND ' + ANIMATION_COLLECTIONS +
      ' AND format:(MPEG4 OR "h.264 IA" OR "h.264")';
    const json = await fetchArchiveJson(buildSearchUrl(lucene, "downloads desc", page, DEFAULT_ROWS));
    const response = json && json.response ? json.response : {};
    const docs = Array.isArray(response.docs) ? response.docs : [];
    const numFound = typeof response.numFound === "number" ? response.numFound : docs.length;
    const items = [];
    for (let i = 0; i < docs.length; i += 1) {
      const mapped = docToItem(docs[i]);
      if (mapped) items.push(mapped);
    }
    return { items: items, hasNextPage: page * DEFAULT_ROWS < numFound, page: page };
  },

  async getDetail(item) {
    if (!isOwnedId(item)) return null;
    const parsed = extractIdentifierAndEpisodeStem(item);
    if (!parsed.id) return null;
    const metaJson = await fetchArchiveJson(IA_BASE + "/metadata/" + encodeURIComponent(parsed.id));
    const md = metaJson && metaJson.metadata ? metaJson.metadata : {};
    const resolved = buildAnimationSourcesAndEpisodes(parsed.id, metaJson, null);
    const title = firstString(md.title) || parsed.id;
    const year = extractYear(md.year, md.date || md.publicdate);
    const lang = normalizeLanguageCode(md.language);

    return {
      id: IA_ANIME_SCHEME + encodeURIComponent(parsed.id),
      title: title,
      kind: "ANIME",
      posterUrl: IA_BASE + "/services/img/" + encodeURIComponent(parsed.id),
      year: year,
      synopsis: stripHtml(md.description) || title,
      genres: ["Open Animation", "Public Domain Archive"],
      status: resolved.restricted ? "Unavailable / Restricted" : "Public Domain",
      releaseDate: year,
      availableLanguages: [lang],
      externalIds: { archive_org: parsed.id },
      seasons: resolved.episodes.length > 0 ? [{ seasonNumber: 1, title: "Animation Collection" }] : [],
      episodes: resolved.episodes.map((ep) => ({
        id: ep.id,
        title: ep.title,
        seasonNumber: ep.seasonNumber,
        episodeNumber: ep.episodeNumber,
        thumbnailUrl: ep.thumbnailUrl
      }))
    };
  },

  async getEpisodes(item) {
    if (!isOwnedId(item)) return [];
    const details = await this.getDetail(item);
    return details && Array.isArray(details.episodes) ? details.episodes : [];
  },

  async getSources(item) {
    if (!isOwnedId(item)) return { sources: [] };
    let parsed = extractIdentifierAndEpisodeStem(item);
    if (!parsed.id) {
      const results = await this.search(String(item), 1);
      if (results.length > 0) {
        parsed = extractIdentifierAndEpisodeStem(results[0].id);
      }
    }
    if (!parsed.id) return { sources: [] };
    const metaJson = await fetchArchiveJson(IA_BASE + "/metadata/" + encodeURIComponent(parsed.id));
    const resolved = buildAnimationSourcesAndEpisodes(parsed.id, metaJson, parsed.stem);
    if (resolved.restricted || resolved.sources.length === 0) return { sources: [] };

    return {
      sources: resolved.sources.map((s) => ({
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
      })),
      episodes: resolved.episodes
    };
  },

  async resolveStream(source) {
    if (!source || !source.uri) return { sources: [] };
    let identifier = null;
    if (typeof source.id === "string" && source.id.indexOf("ia-anime:") === 0) {
      const rest = source.id.slice(9).split(":")[0];
      identifier = extractIdentifierAndEpisodeStem(rest).id;
    }
    if (!identifier) {
      const m = String(source.uri).match(/^https:\/\/archive\.org\/download\/([^/]+)\//i);
      if (m) identifier = extractIdentifierAndEpisodeStem(decodeSafe(m[1])).id;
    }
    if (!identifier) return { sources: [] };
    const metaJson = await fetchArchiveJson(IA_BASE + "/metadata/" + encodeURIComponent(identifier));
    const resolved = buildAnimationSourcesAndEpisodes(identifier, metaJson, null);
    if (resolved.restricted || resolved.sources.length === 0) return { sources: [] };
    const exact = resolved.sources.filter((s) => s.url === source.uri);
    const chosen = exact.length > 0 ? exact[0] : resolved.sources[0];
    return {
      sources: [
        {
          id: chosen.id,
          url: chosen.url,
          mimeType: chosen.mimeType,
          quality: chosen.quality,
          heightPx: chosen.heightPx,
          isAdaptive: chosen.isAdaptive,
          audioKind: chosen.audioKind,
          language: chosen.language,
          providerName: chosen.providerName,
          subtitles: chosen.subtitles
        }
      ]
    };
  }
};

export default provider;
