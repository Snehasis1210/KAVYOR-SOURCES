/**
 * Blender PeerTube Open Movies Provider (KAVYOR COMMUNITY_JS)
 * Official PeerTube v1 API: https://video.blender.org/api/v1
 */

const BLENDER_BASE = "https://video.blender.org";
const BLENDER_API = BLENDER_BASE + "/api/v1";
const WATCH_PREFIX = BLENDER_BASE + "/videos/watch/";
const DEFAULT_COUNT = 20;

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
  if (trimmed.indexOf("blender:") === 0) return true;
  if (/^https:\/\/video\.blender\.org\/videos\/watch\//i.test(trimmed)) return true;
  return !/^[a-z]+:\/\//i.test(trimmed) && !/^[a-z]+:/i.test(trimmed);
}

function extractVideoUuid(rawId) {
  if (!rawId || typeof rawId !== "string") return null;
  let trimmed = rawId.trim();
  if (trimmed.indexOf("blender:") === 0) {
    trimmed = trimmed.slice(8).trim();
  }
  const watchMatch = trimmed.match(/^https:\/\/video\.blender\.org\/videos\/watch\/([A-Za-z0-9-]{8,64})/i);
  if (watchMatch) return watchMatch[1];
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^[A-Za-z0-9]{16,32}$/.test(trimmed)) return trimmed;
  return null;
}

function toAbsBlenderUrl(pathOrUrl) {
  if (!pathOrUrl || typeof pathOrUrl !== "string") return null;
  const trimmed = pathOrUrl.trim();
  if (/^https:\/\/video\.blender\.org\//i.test(trimmed)) return trimmed;
  if (trimmed.indexOf("/") === 0) return BLENDER_BASE + trimmed;
  return null;
}

function inferYear(video) {
  const raw = (video && (video.originallyPublishedAt || video.publishedAt || video.createdAt)) || "";
  const m = String(raw).match(/^(\d{4})/);
  return m ? m[1] : null;
}

function mapVideoSummary(video) {
  if (!video || !video.uuid || !video.name) return null;
  const poster = toAbsBlenderUrl(video.previewPath) || toAbsBlenderUrl(video.thumbnailPath);
  const year = inferYear(video);
  const langLabel = video.language && video.language.id ? String(video.language.id) : null;
  const licenseLabel = video.licence && video.licence.label ? String(video.licence.label) : null;
  const header = [
    video.channel && video.channel.displayName ? video.channel.displayName : null,
    year ? ("Year: " + year) : null,
    langLabel && langLabel !== "zxx" ? ("Language: " + langLabel) : null,
    licenseLabel && licenseLabel !== "Unknown" ? licenseLabel : null
  ].filter(Boolean).join(" • ");
  const desc = stripHtml(video.truncatedDescription || video.description);

  return {
    id: WATCH_PREFIX + encodeURIComponent(video.uuid),
    title: String(video.name).trim(),
    kind: "MOVIE",
    description: desc ? (header ? header + "\n" + desc : desc) : header,
    posterUrl: poster,
    year: year
  };
}

async function fetchBlenderJson(pathAndQuery) {
  const resp = await fetch(BLENDER_API + pathAndQuery);
  if (!resp || !resp.ok) {
    throw new Error("Blender PeerTube API failed with HTTP " + (resp ? resp.status : 0));
  }
  return await resp.json();
}

async function fetchCaptions(uuid) {
  try {
    const json = await fetchBlenderJson("/videos/" + encodeURIComponent(uuid) + "/captions");
    const rows = json && Array.isArray(json.data) ? json.data : [];
    const subs = [];
    for (let i = 0; i < rows.length; i += 1) {
      const cap = rows[i];
      if (!cap || !cap.captionPath) continue;
      const capUrl = toAbsBlenderUrl(cap.captionPath);
      if (!capUrl) continue;
      const lang = cap.language && cap.language.id ? String(cap.language.id).toLowerCase() : "en";
      const label = cap.language && cap.language.label ? String(cap.language.label) : lang.toUpperCase();
      subs.push({
        url: capUrl,
        language: lang,
        label: label + " (VTT)",
        mimeType: "text/vtt",
        isDefault: lang === "en" || subs.length === 0
      });
    }
    return subs;
  } catch (_err) {
    return [];
  }
}

function buildSourcesFromDetail(detail, captions) {
  if (!detail || !detail.uuid) return [];
  const baseLang = detail.language && detail.language.id && detail.language.id !== "zxx"
    ? String(detail.language.id).toLowerCase()
    : "en";
  const sources = [];
  const seenUrls = {};

  function addSource(idSuffix, url, mimeType, quality, heightPx, isAdaptive, rankScore) {
    if (!url || seenUrls[url] || !/^https:\/\/video\.blender\.org\//i.test(url)) return;
    seenUrls[url] = true;
    sources.push({
      id: "blender:" + detail.uuid + ":" + idSuffix,
      url: url,
      mimeType: mimeType,
      quality: quality,
      heightPx: heightPx,
      isAdaptive: isAdaptive,
      audioKind: "ORIGINAL",
      language: baseLang,
      providerName: "Blender PeerTube Open Movies",
      subtitles: captions,
      _rank: rankScore
    });
  }

  const playlists = Array.isArray(detail.streamingPlaylists) ? detail.streamingPlaylists : [];
  for (let p = 0; p < playlists.length; p += 1) {
    const pl = playlists[p];
    if (pl && pl.playlistUrl) {
      addSource("hls-" + p, pl.playlistUrl, "application/x-mpegURL", "Auto (HLS)", null, true, 0);
    }
    const pFiles = Array.isArray(pl && pl.files) ? pl.files : [];
    for (let f = 0; f < pFiles.length; f += 1) {
      const file = pFiles[f];
      const resId = file && file.resolution && typeof file.resolution.id === "number" ? file.resolution.id : 0;
      if (resId <= 0 || !file.fileUrl) continue;
      const resLabel = (file.resolution && file.resolution.label) || (resId + "p");
      addSource("hlsfile-" + resId + "-" + f, file.fileUrl, "video/mp4", resLabel + " (fMP4)", resId, false, 30000 - resId);
    }
  }

  const files = Array.isArray(detail.files) ? detail.files : [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const resId = file && file.resolution && typeof file.resolution.id === "number" ? file.resolution.id : 0;
    if (resId <= 0 || !file.fileUrl) continue;
    const resLabel = (file.resolution && file.resolution.label) || (resId + "p");
    addSource("mp4-" + resId + "-" + i, file.fileUrl, "video/mp4", resLabel, resId, false, 10000 - resId);
  }

  sources.sort((a, b) => a._rank - b._rank);
  return sources.map((s) => ({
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
  }));
}

const provider = {
  id: "blender-open-movies",
  name: "Blender PeerTube Open Movies",
  version: "1.0.0",

  async search(query, page) {
    if (!query || typeof query !== "string" || !query.trim()) return [];
    const pageNum = typeof page === "number" && page >= 1 ? Math.floor(page) : 1;
    const start = (pageNum - 1) * DEFAULT_COUNT;
    const json = await fetchBlenderJson(
      "/videos?search=" + encodeURIComponent(query.trim()) +
      "&count=" + DEFAULT_COUNT +
      "&start=" + start +
      "&sort=-views"
    );
    const rows = json && Array.isArray(json.data) ? json.data : [];
    const items = [];
    for (let i = 0; i < rows.length; i += 1) {
      const mapped = mapVideoSummary(rows[i]);
      if (mapped) items.push(mapped);
    }
    return items;
  },

  async getHome() {
    const json = await fetchBlenderJson(
      "/video-channels/blender_studio/videos?count=" + DEFAULT_COUNT + "&start=0&sort=-views"
    );
    const rows = json && Array.isArray(json.data) ? json.data : [];
    const total = typeof json.total === "number" ? json.total : rows.length;
    const items = [];
    for (let i = 0; i < rows.length; i += 1) {
      const mapped = mapVideoSummary(rows[i]);
      if (mapped) items.push(mapped);
    }
    return {
      items: items,
      hasNextPage: rows.length < total,
      page: 1
    };
  },

  async popular(opts) {
    const page = opts && typeof opts.page === "number" && opts.page >= 1 ? Math.floor(opts.page) : 1;
    const start = (page - 1) * DEFAULT_COUNT;
    const json = await fetchBlenderJson(
      "/video-channels/blender_studio/videos?count=" + DEFAULT_COUNT + "&start=" + start + "&sort=-views"
    );
    const rows = json && Array.isArray(json.data) ? json.data : [];
    const total = typeof json.total === "number" ? json.total : rows.length;
    const items = [];
    for (let i = 0; i < rows.length; i += 1) {
      const mapped = mapVideoSummary(rows[i]);
      if (mapped) items.push(mapped);
    }
    return {
      items: items,
      hasNextPage: start + rows.length < total,
      page: page
    };
  },

  async getDetail(item) {
    if (!isOwnedId(item)) return null;
    const uuid = extractVideoUuid(item);
    if (!uuid) return null;
    const detail = await fetchBlenderJson("/videos/" + encodeURIComponent(uuid));
    if (!detail || !detail.uuid) return null;
    const captions = await fetchCaptions(detail.uuid);
    const mapped = mapVideoSummary(detail);
    if (!mapped) return null;

    const tags = Array.isArray(detail.tags) ? detail.tags.slice(0, 6) : [];
    const genres = ["Blender Open Movie"].concat(tags);
    const langs = captions.map((c) => c.language);
    const baseLang = detail.language && detail.language.id && detail.language.id !== "zxx"
      ? String(detail.language.id).toLowerCase()
      : "en";
    if (langs.indexOf(baseLang) === -1) langs.unshift(baseLang);

    return {
      id: mapped.id,
      title: mapped.title,
      kind: "MOVIE",
      posterUrl: mapped.posterUrl,
      year: mapped.year,
      synopsis: stripHtml(detail.description || detail.truncatedDescription) || mapped.description,
      genres: genres,
      status: detail.licence && detail.licence.label ? detail.licence.label : "Creative Commons",
      releaseDate: mapped.year,
      availableLanguages: langs,
      externalIds: { peertube_uuid: detail.uuid }
    };
  },

  async getEpisodes() {
    return [];
  },

  async getSources(item) {
    if (!isOwnedId(item)) return { sources: [] };
    let uuid = extractVideoUuid(item);
    if (!uuid) {
      const candidates = await this.search(String(item), 1);
      if (candidates.length > 0) {
        uuid = extractVideoUuid(candidates[0].id);
      }
    }
    if (!uuid) return { sources: [] };
    const detail = await fetchBlenderJson("/videos/" + encodeURIComponent(uuid));
    if (!detail || !detail.uuid) return { sources: [] };
    const captions = await fetchCaptions(detail.uuid);
    return { sources: buildSourcesFromDetail(detail, captions) };
  },

  async resolveStream(source) {
    if (!source || !source.uri) return { sources: [] };
    let uuid = null;
    if (typeof source.id === "string" && source.id.indexOf("blender:") === 0) {
      uuid = source.id.slice(8).split(":")[0];
    }
    if (!uuid) {
      const match = String(source.uri).match(/\/(?:hls|web_videos)\/([0-9a-f-]{36})\//i);
      if (match) uuid = match[1];
    }
    if (!uuid) return { sources: [] };
    const detail = await fetchBlenderJson("/videos/" + encodeURIComponent(uuid));
    if (!detail || !detail.uuid) return { sources: [] };
    const captions = await fetchCaptions(detail.uuid);
    const sources = buildSourcesFromDetail(detail, captions);
    if (sources.length === 0) return { sources: [] };
    const exact = sources.filter((s) => s.url === source.uri);
    return { sources: exact.length > 0 ? exact : [sources[0]] };
  }
};

export default provider;
