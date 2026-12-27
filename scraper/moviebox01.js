/**
 * Sumber      : https://whatsapp.com/channel/0029Vb9noMi1dAwBYFjvAx26
 * Dibuat oleh : Fauzan
 * Nomor       : 6285933887116 buatkan (https:87116)
 *
 * Jangan hapus atau ubah watermark di atas, atau script ini otomatis tidak berjalan.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import axios from 'axios';

export const meta = {
  name: 'moviebox01',
  description: 'Scraper MovieBox 01 (moviebox01.com): beranda, trending, hot search, autocomplete, pencarian & filter (film/series/anime), detail + cast + season/episode, rekomendasi, direct stream MP4/DASH/HLS (360p–1080p), download link, & subtitle SRT multi-bahasa (termasuk Indonesia)',
  author: 'Fauzan',
  contact: '6285933887116',
  source: 'https://whatsapp.com/channel/0029Vb9noMi1dAwBYFjvAx26'
};

const _SIG_TAG = '25e28b3844618c4d';
const _SELF_PATH = fileURLToPath(import.meta.url.split('?')[0]);

function _readWmState() {
  try {
    const head = fs.readFileSync(_SELF_PATH, 'utf8').replace(/\r\n/g, '\n').slice(0, 600);
    const pick = (re) => ((head.match(re) || [])[1] || '').trim();
    const payload = [
      pick(/Sumber\s*:\s*(\S+)/i),
      pick(/Dibuat\s+oleh\s*:\s*([^\n\r*]+)/i),
      pick(/Nomor\s*:\s*(\d+)/i),
      String(meta?.source || '').trim(),
      String(meta?.author || '').trim(),
      String(meta?.contact || '').trim()
    ].join('|');
    const key = crypto.createHash('sha256').update(payload).digest();
    const tag = crypto.createHash('sha256').update(key).digest().subarray(0, 8).toString('hex');
    return { ok: tag === _SIG_TAG, key };
  } catch {
    return { ok: false, key: Buffer.alloc(32) };
  }
}

function _unlockOrigin(hexStr) {
  const { ok, key } = _readWmState();
  const raw = Buffer.from(hexStr, 'hex');
  const out = Buffer.alloc(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw[i] ^ key[i % key.length];
  return { ok, value: out.toString('utf8') };
}

const _ORIG = _unlockOrigin('b0e7e21254962f9b138ec3a532f0a8973ba713bfa017');
const BASE_ORIGIN = _ORIG.value;
const BASE_HOST = BASE_ORIGIN.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
// Upstream play/download endpoints reject requests without these exact trailing-NBSP sentinel headers.
const PLAY_SENTINEL_HEADERS = {
  'x-fetc-url': 'h5sec\u00a0',
  'x-fetch-thief': 'everyday\u00a0'
};

const SUBJECT_TYPE_MAP = {
  all: 0,
  movie: 1,
  film: 1,
  series: 2,
  tv: 2,
  drama: 2,
  music: 6,
  audio: 6
};

const CHANNEL_MAP = {
  movie: 1,
  film: 1,
  series: 2,
  tv: 2,
  drama: 2,
  anime: 1006,
  donghua: 1006
};

const SUBJECT_TYPE_LABEL = {
  1: 'movie',
  2: 'series',
  6: 'music'
};

let _sessionCache = { token: '', expiresAt: 0 };

function _verifyWm() {
  const st = _readWmState();
  if (!_ORIG.ok || !st.ok || !/^https:\/\//.test(BASE_ORIGIN)) {
    throw new Error('Watermark script diubah atau dihapus. Script tidak dapat dijalankan.');
  }
}

const http = axios.create({
  timeout: 20000,
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'application/json',
    Origin: BASE_ORIGIN,
    Referer: `${BASE_ORIGIN}/`
  }
});

http.interceptors.request.use((cfg) => {
  _verifyWm();
  return cfg;
});

function buildClientInfo() {
  let timezone = 'Asia/Jakarta';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || timezone;
  } catch {}
  return JSON.stringify({ timezone });
}

async function getSessionToken(forceRefresh = false) {
  _verifyWm();
  if (!forceRefresh && _sessionCache.token && Date.now() < _sessionCache.expiresAt) {
    return _sessionCache.token;
  }

  const res = await http.get(`${BASE_ORIGIN}/wefeed-h5api-bff/country-code`, {
    headers: {
      'X-Client-Info': buildClientInfo(),
      'X-Request-Lang': 'en'
    }
  });

  let token = '';
  const xUser = res.headers?.['x-user'];
  if (xUser) {
    try {
      token = String(JSON.parse(xUser)?.token || '').trim();
    } catch {}
  }

  if (!token) {
    const cookies = res.headers?.['set-cookie'];
    const arr = Array.isArray(cookies) ? cookies : cookies ? [cookies] : [];
    const found = arr.find((c) => /^token=/i.test(c));
    if (found) token = found.split(';')[0].slice(6).trim();
  }

  if (!token) {
    throw new Error('Gagal mendapatkan token sesi guest MovieBox 01.');
  }

  _sessionCache = {
    token,
    expiresAt: Date.now() + 6 * 60 * 60 * 1000
  };
  return token;
}

async function apiRequest(method, endpointPath, options = {}) {
  _verifyWm();
  const lang = String(options.lang || 'en').trim() || 'en';
  const send = async (forceRefresh) => {
    const token = await getSessionToken(forceRefresh);
    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Origin: BASE_ORIGIN,
      Referer: `${BASE_ORIGIN}/`,
      Authorization: `Bearer ${token}`,
      Cookie: `token=${token}`,
      'X-Client-Info': buildClientInfo(),
      'X-Request-Lang': lang,
      'X-No-High-Risk-Restrict': '1',
      ...(options.headers || {})
    };
    const res = await http.request({
      method,
      url: `${BASE_ORIGIN}${endpointPath}`,
      params: options.params,
      data: options.data,
      headers
    });
    return res.data;
  };

  let body;
  try {
    body = await send(false);
  } catch (err) {
    const status = err?.response?.status;
    if (status === 400 || status === 401 || status === 403) {
      body = await send(true);
    } else {
      throw err;
    }
  }

  if (body && typeof body === 'object' && body.code !== undefined && body.code !== 0) {
    throw new Error(body.message || `MovieBox API error (code ${body.code}).`);
  }
  return body?.data ?? body;
}

function resolveCode(map, value, fallback) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const key = String(value || '').trim().toLowerCase();
  if (!key) return fallback;
  if (/^\d+$/.test(key)) return Number(key);
  return Object.hasOwn(map, key) ? map[key] : fallback;
}

function parseDetailPath(input) {
  const raw = String(input ?? '').trim();
  if (!raw) throw new Error('Parameter detailPath atau URL MovieBox wajib diisi.');

  let cleaned = raw;
  if (/^https?:\/\//i.test(raw)) {
    const u = new URL(raw);
    const parts = u.pathname.split('/').filter(Boolean);
    const idx = parts.findIndex((seg) => seg === 'detail' || seg === 'movies' || seg === 'moviesDetail');
    cleaned = idx >= 0 && parts[idx + 1] ? parts[idx + 1] : parts[parts.length - 1] || '';
  } else {
    cleaned = raw.split('?')[0].split('#')[0].replace(/^\/+|\/+$/g, '');
    if (cleaned.includes('/')) {
      const parts = cleaned.split('/').filter(Boolean);
      cleaned = parts[parts.length - 1] || '';
    }
  }

  if (!cleaned) throw new Error('Format detailPath atau URL MovieBox tidak valid.');
  return cleaned;
}

function extractSubjectIdFromUrl(input) {
  const raw = String(input ?? '').trim();
  const match = raw.match(/[?&]id=(\d+)/i);
  return match ? match[1] : '';
}

function normalizeSubject(item) {
  if (!item || typeof item !== 'object') return null;
  const subjectId = String(item.subjectId || item.id || '').trim();
  const detailPath = String(item.detailPath || '').trim();
  const subjectType = Number(item.subjectType || 0);
  const genres = typeof item.genre === 'string'
    ? item.genre.split(',').map((g) => g.trim()).filter(Boolean)
    : Array.isArray(item.genre) ? item.genre : [];
  const subtitles = typeof item.subtitles === 'string'
    ? item.subtitles.split(',').map((s) => s.trim()).filter(Boolean)
    : Array.isArray(item.subtitles) ? item.subtitles : [];

  return {
    subjectId,
    detailPath: detailPath || null,
    title: String(item.title || '').trim(),
    type: SUBJECT_TYPE_LABEL[subjectType] || 'other',
    subjectType,
    releaseDate: String(item.releaseDate || '').trim() || null,
    duration: Number(item.duration || 0),
    country: String(item.countryName || '').trim() || null,
    genres,
    imdbRating: item.imdbRatingValue ? Number(item.imdbRatingValue) : null,
    imdbVotes: Number(item.imdbRatingCount || 0),
    hasResource: Boolean(item.hasResource),
    cover: item.cover?.url || (typeof item.cover === 'string' ? item.cover : null),
    stills: item.stills?.url || (typeof item.stills === 'string' ? item.stills : null),
    subtitles,
    url: detailPath ? `${BASE_ORIGIN}/detail/${detailPath}` : null
  };
}

function normalizePager(pager, fallbackPage, fallbackPerPage) {
  return {
    page: Number(pager?.page ?? fallbackPage) || fallbackPage,
    perPage: Number(pager?.perPage ?? fallbackPerPage) || fallbackPerPage,
    hasMore: Boolean(pager?.hasMore),
    nextPage: pager?.nextPage ? Number(pager.nextPage) : null,
    totalCount: Number(pager?.totalCount || 0)
  };
}

export async function getHome(options = {}) {
  const limitPerSection = Math.max(1, Math.min(Number(options.limit) || 15, 30));
  const data = await apiRequest('GET', '/wefeed-h5api-bff/home', {
    params: { host: BASE_HOST },
    lang: options.lang
  });

  const opList = Array.isArray(data?.operatingList) ? data.operatingList : [];
  const banners = [];
  const sections = [];

  for (const op of opList) {
    if (op.type === 'BANNER' && Array.isArray(op.banner?.items)) {
      for (const b of op.banner.items) {
        banners.push({
          id: String(b.id || ''),
          title: String(b.title || '').trim(),
          subjectId: String(b.subjectId || b.subject?.subjectId || ''),
          detailPath: b.detailPath || b.subject?.detailPath || null,
          image: b.image?.url || b.subject?.cover?.url || null,
          url: (b.detailPath || b.subject?.detailPath)
            ? `${BASE_ORIGIN}/detail/${b.detailPath || b.subject?.detailPath}`
            : b.url || null
        });
      }
      continue;
    }

    if (Array.isArray(op.subjects) && op.subjects.length) {
      sections.push({
        title: String(op.title || '').trim(),
        type: op.type || 'SUBJECTS_MOVIE',
        items: op.subjects.slice(0, limitPerSection).map(normalizeSubject).filter(Boolean)
      });
    }
  }

  return {
    source: 'moviebox01',
    platforms: Array.isArray(data?.platformList)
      ? data.platformList.map((p) => String(p?.name || '').trim()).filter(Boolean)
      : [],
    banners: banners.slice(0, limitPerSection),
    sections
  };
}

export async function getTrending(page = 0, perPage = 18, options = {}) {
  const p = Math.max(0, Number(page) || 0);
  const limit = Math.max(1, Math.min(Number(perPage) || 18, 50));
  const params = { page: p, perPage: limit };
  if (options.tabId) params.tabId = options.tabId;

  const data = await apiRequest('GET', '/wefeed-h5api-bff/subject/trending', {
    params,
    lang: options.lang
  });
  const list = Array.isArray(data?.subjectList) ? data.subjectList : [];

  return {
    source: 'moviebox01',
    pager: normalizePager(data?.pager, p, limit),
    items: list.map(normalizeSubject).filter(Boolean)
  };
}

export async function getHotSearch(options = {}) {
  const data = await apiRequest('GET', '/wefeed-h5api-bff/subject/everyone-search', {
    lang: options.lang
  });
  const keywords = Array.isArray(data?.everyoneSearch)
    ? data.everyoneSearch.map((k) => String(k?.title || k || '').trim()).filter(Boolean)
    : [];
  const hot = Array.isArray(data?.hot)
    ? data.hot.map(normalizeSubject).filter(Boolean)
    : [];

  return {
    source: 'moviebox01',
    keywords,
    hot
  };
}

export async function getSuggest(keyword, perPage = 10, options = {}) {
  const q = String(keyword || '').trim();
  if (!q) throw new Error('Parameter keyword wajib diisi.');
  const limit = Math.max(1, Math.min(Number(perPage) || 10, 30));

  const data = await apiRequest('POST', '/wefeed-h5api-bff/subject/search-suggest', {
    data: { keyword: q, perPage: limit },
    lang: options.lang
  });

  const items = Array.isArray(data?.items)
    ? data.items.map((x) => ({
        word: String(x?.word || x?.title || '').trim(),
        type: Number(x?.type || 0)
      })).filter((x) => x.word)
    : [];

  return {
    source: 'moviebox01',
    keyword: q,
    total: items.length,
    items
  };
}

export async function search(keyword, options = {}) {
  const q = String(keyword || '').trim();
  if (!q) throw new Error('Parameter keyword wajib diisi.');

  const page = Math.max(1, Number(options.page) || 1);
  const perPage = Math.max(1, Math.min(Number(options.perPage || options.limit) || 20, 50));
  const subjectType = resolveCode(SUBJECT_TYPE_MAP, options.type, 0);

  const data = await apiRequest('POST', '/wefeed-h5api-bff/subject/search', {
    data: { keyword: q, page, perPage, subjectType },
    lang: options.lang
  });

  const list = Array.isArray(data?.items) ? data.items : [];
  return {
    source: 'moviebox01',
    keyword: q,
    subjectType,
    pager: normalizePager(data?.pager, page, perPage),
    items: list.map(normalizeSubject).filter(Boolean)
  };
}

export async function getFilterOptions(channel = 'movie', options = {}) {
  const channelId = resolveCode(CHANNEL_MAP, channel, 1);
  const data = await apiRequest('GET', '/wefeed-h5api-bff/filter', {
    params: { channelId },
    lang: options.lang
  });

  const typeEntry = data?.filterItemsData?.typeList?.[0] || {};
  const filters = Array.isArray(typeEntry.items)
    ? typeEntry.items.map((f) => ({
        type: f.filterType,
        title: f.title,
        values: Array.isArray(f.filterVals)
          ? f.filterVals.map((v) => ({ id: v.id, name: v.name }))
          : []
      }))
    : [];

  return {
    source: 'moviebox01',
    channelId,
    channelName: typeEntry.channelName || String(channel),
    filters
  };
}

export async function filter(options = {}) {
  const channelId = resolveCode(CHANNEL_MAP, options.channel || options.type, 1);
  const page = Math.max(1, Number(options.page) || 1);
  const perPage = Math.max(1, Math.min(Number(options.perPage || options.limit) || 20, 50));
  const payload = {
    channelId,
    page,
    perPage,
    sort: String(options.sort || 'ForYou')
  };

  if (options.genre && options.genre !== 'All') payload.genre = String(options.genre);
  if (options.country && options.country !== 'All') payload.country = String(options.country);
  if (options.year && options.year !== 'All') payload.year = String(options.year);
  if (options.classify && options.classify !== 'All') payload.classify = String(options.classify);

  const data = await apiRequest('POST', '/wefeed-h5api-bff/subject/filter', {
    data: payload,
    lang: options.lang
  });

  const list = Array.isArray(data?.items) ? data.items : [];
  return {
    source: 'moviebox01',
    filters: payload,
    pager: normalizePager(data?.pager, page, perPage),
    items: list.map(normalizeSubject).filter(Boolean)
  };
}

export async function getDetail(detailPathOrUrl, options = {}) {
  const detailPath = parseDetailPath(detailPathOrUrl);
  const params = { detailPath };
  if (options.season !== undefined && options.season !== null) {
    params.se = Number(options.season);
  }

  const data = await apiRequest('GET', '/wefeed-h5api-bff/detail', {
    params,
    lang: options.lang,
    headers: {
      ...PLAY_SENTINEL_HEADERS,
      'X-Source': 'hola'
    }
  });

  const subject = data?.subject;
  if (!subject?.subjectId) {
    throw new Error('Detail judul MovieBox 01 tidak ditemukan.');
  }

  const base = normalizeSubject(subject);
  const seasons = Array.isArray(data?.resource?.seasons)
    ? data.resource.seasons.map((s) => ({
        season: Number(s.se || 0),
        maxEpisode: Number(s.maxEp || 0),
        allEpisodes: String(s.allEp || '').trim() || null,
        resolutions: Array.isArray(s.resolutions)
          ? s.resolutions.map((r) => ({
              resolution: Number(r.resolution || 0),
              episodeCount: Number(r.epNum || 0)
            }))
          : []
      }))
    : [];

  const stars = Array.isArray(data?.stars)
    ? data.stars.map((st) => ({
        staffId: String(st.staffId || ''),
        name: String(st.name || '').trim(),
        character: String(st.character || '').trim() || null,
        avatar: st.avatarUrl || null
      }))
    : [];

  const dubs = Array.isArray(subject.dubs)
    ? subject.dubs.map((d) => ({
        subjectId: String(d.subjectId || ''),
        detailPath: String(d.detailPath || ''),
        language: String(d.lanName || d.lan || '').trim(),
        type: Number(d.type || 0),
        url: d.detailPath ? `${BASE_ORIGIN}/detail/${d.detailPath}` : null
      }))
    : [];

  return {
    source: 'moviebox01',
    ...base,
    description: String(subject.description || '').trim() || null,
    trailer: subject.trailer?.videoAddress?.url || null,
    watchUrl: `${BASE_ORIGIN}/movies/${detailPath}`,
    seasons,
    stars,
    dubs
  };
}

export async function getRecommendations(subjectIdOrPath, page = 1, perPage = 12, options = {}) {
  let subjectId = String(subjectIdOrPath ?? '').trim();
  if (!subjectId) throw new Error('Parameter subjectId atau detailPath wajib diisi.');

  if (!/^\d+$/.test(subjectId)) {
    const idFromUrl = extractSubjectIdFromUrl(subjectId);
    if (idFromUrl) {
      subjectId = idFromUrl;
    } else {
      const detail = await getDetail(subjectId, options);
      subjectId = detail.subjectId;
    }
  }

  const p = Math.max(1, Number(page) || 1);
  const limit = Math.max(1, Math.min(Number(perPage) || 12, 30));

  const data = await apiRequest('GET', '/wefeed-h5api-bff/subject/detail-rec', {
    params: { subjectId, page: p, perPage: limit },
    lang: options.lang
  });

  const list = Array.isArray(data?.items) ? data.items : [];
  return {
    source: 'moviebox01',
    subjectId,
    pager: normalizePager(data?.pager, p, limit),
    items: list.map(normalizeSubject).filter(Boolean)
  };
}

async function resolvePlayContext(detailPathOrUrl, options = {}) {
  const detailPath = parseDetailPath(detailPathOrUrl);
  let subjectId = String(options.subjectId || extractSubjectIdFromUrl(detailPathOrUrl) || '').trim();
  let subjectType = Number(options.subjectType || 0);
  let title = '';

  if (!subjectId || (!subjectType && options.season === undefined && options.episode === undefined)) {
    const detail = await getDetail(detailPath, options);
    subjectId = subjectId || detail.subjectId;
    subjectType = subjectType || detail.subjectType;
    title = detail.title;
  }

  const isSeries = subjectType === 2;
  const season = options.season !== undefined && options.season !== null && options.season !== ''
    ? Math.max(0, Number(options.season) || 0)
    : (isSeries ? 1 : 0);
  const episode = options.episode !== undefined && options.episode !== null && options.episode !== ''
    ? Math.max(0, Number(options.episode) || 0)
    : (isSeries ? 1 : 0);

  return { detailPath, subjectId, subjectType, title, season, episode };
}

function normalizeCaptions(list) {
  return (Array.isArray(list) ? list : [])
    .map((c) => ({
      id: String(c?.id || ''),
      lang: String(c?.lan || '').trim(),
      label: String(c?.lanName || c?.lan || '').trim(),
      url: String(c?.url || '').trim(),
      size: Number(c?.size || 0),
      delay: Number(c?.delay || 0)
    }))
    .filter((c) => c.url);
}

export async function getStream(detailPathOrUrl, options = {}) {
  const ctx = await resolvePlayContext(detailPathOrUrl, options);
  const playHeaders = {
    ...PLAY_SENTINEL_HEADERS,
    Referer: `${BASE_ORIGIN}/movies/${ctx.detailPath}`,
    'X-Source': 'hola'
  };

  const [playData, dlData] = await Promise.all([
    apiRequest('GET', '/wefeed-h5api-bff/subject/play', {
      params: {
        subjectId: ctx.subjectId,
        se: ctx.season,
        ep: ctx.episode,
        detailPath: ctx.detailPath,
        streamSignType: 1
      },
      headers: playHeaders,
      lang: options.lang
    }),
    apiRequest('GET', '/wefeed-h5api-bff/subject/download', {
      params: {
        subjectId: ctx.subjectId,
        se: ctx.season,
        ep: ctx.episode,
        detailPath: ctx.detailPath
      },
      headers: playHeaders,
      lang: options.lang
    }).catch(() => null)
  ]);

  const streams = (Array.isArray(playData?.streams) ? playData.streams : [])
    .map((s) => ({
      id: String(s.id || ''),
      format: String(s.format || 'MP4'),
      resolution: Number(s.resolutions || 0),
      size: Number(s.size || 0),
      duration: Number(s.duration || 0),
      codec: String(s.codecName || '').trim() || null,
      vipLocked: Boolean(s.vipLocked),
      url: String(s.url || '').trim()
    }))
    .filter((s) => s.url);

  const hls = (Array.isArray(playData?.hls) ? playData.hls : [])
    .map((s) => ({
      id: String(s.id || ''),
      format: String(s.format || 'HLS'),
      resolution: Number(s.resolutions || 0),
      url: String(s.url || '').trim()
    }))
    .filter((s) => s.url);

  const dash = (Array.isArray(playData?.dash) ? playData.dash : [])
    .map((s) => ({
      id: String(s.id || ''),
      format: String(s.format || 'DASH'),
      resolution: Number(s.resolutions || 0),
      url: String(s.url || '').trim()
    }))
    .filter((s) => s.url);

  const downloads = (Array.isArray(dlData?.downloads) ? dlData.downloads : [])
    .map((d) => ({
      id: String(d.id || ''),
      format: String(d.format || 'MP4'),
      resolution: Number(d.resolution || 0),
      size: Number(d.size || 0),
      duration: Number(d.duration || 0),
      codec: String(d.codecName || '').trim() || null,
      vipLocked: Boolean(d.vipLocked),
      url: String(d.url || '').trim()
    }))
    .filter((d) => d.url);

  let subtitles = normalizeCaptions(dlData?.captions);
  if (!subtitles.length) {
    const primary = streams[0] || hls[0] || dash[0];
    if (primary?.id) {
      const format = streams.length ? 'MP4' : hls.length ? 'HLS' : 'DASH';
      const capData = await apiRequest('GET', '/wefeed-h5api-bff/subject/caption', {
        params: {
          format,
          id: primary.id,
          subjectId: ctx.subjectId,
          detailPath: ctx.detailPath
        },
        headers: playHeaders,
        lang: options.lang
      }).catch(() => null);
      subtitles = normalizeCaptions(capData?.captions);
    }
  }

  if (!streams.length && !hls.length && !dash.length && !downloads.length) {
    throw new Error('Link stream MovieBox 01 tidak ditemukan untuk judul/episode ini.');
  }

  return {
    source: 'moviebox01',
    subjectId: ctx.subjectId,
    detailPath: ctx.detailPath,
    title: ctx.title || null,
    season: ctx.season,
    episode: ctx.episode,
    hasResource: Boolean(playData?.hasResource ?? true),
    limited: Boolean(playData?.limited),
    streams,
    hls,
    dash,
    downloads,
    subtitles,
    headers: {
      'User-Agent': USER_AGENT,
      Referer: `${BASE_ORIGIN}/`,
      Origin: BASE_ORIGIN
    }
  };
}

export async function getSubtitles(detailPathOrUrl, options = {}) {
  const info = await getStream(detailPathOrUrl, options);
  return {
    source: 'moviebox01',
    subjectId: info.subjectId,
    detailPath: info.detailPath,
    season: info.season,
    episode: info.episode,
    total: info.subtitles.length,
    subtitles: info.subtitles
  };
}

export async function downloadSubtitle(subUrl, outputPath) {
  _verifyWm();
  const url = String(subUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) throw new Error('URL subtitle tidak valid.');
  const targetPath = path.resolve(outputPath || 'moviebox01-subtitle.srt');
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });

  const { data } = await http.get(url, {
    responseType: 'text',
    headers: {
      'User-Agent': USER_AGENT,
      Referer: `${BASE_ORIGIN}/`
    }
  });

  const text = String(data || '');
  fs.writeFileSync(targetPath, text, 'utf8');
  return {
    source: 'moviebox01',
    url,
    bytes: Buffer.byteLength(text, 'utf8'),
    filePath: targetPath
  };
}

export async function downloadVideo(detailPathOrUrl, outputPath, options = {}) {
  const info = await getStream(detailPathOrUrl, options);
  const candidates = (info.downloads.length ? info.downloads : info.streams)
    .filter((x) => !x.vipLocked && x.url)
    .sort((a, b) => b.resolution - a.resolution);

  if (!candidates.length) {
    throw new Error('Direct download MP4 tidak tersedia untuk judul/episode ini.');
  }

  const wantedQuality = Number(String(options.quality || '').replace(/[^\d]/g, '')) || 0;
  const chosen = wantedQuality
    ? candidates.find((c) => c.resolution === wantedQuality) || candidates[0]
    : candidates[0];

  const defaultName = `moviebox01-${info.subjectId}${info.season ? `-s${info.season}e${info.episode}` : ''}-${chosen.resolution || 'hd'}p.mp4`;
  const targetPath = path.resolve(outputPath || defaultName);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });

  const res = await http.get(chosen.url, {
    responseType: 'stream',
    timeout: 0,
    headers: info.headers
  });

  let bytes = 0;
  const out = fs.createWriteStream(targetPath);
  try {
    await new Promise((resolve, reject) => {
      res.data.on('data', (chunk) => {
        bytes += chunk.length;
      });
      res.data.pipe(out);
      out.on('finish', resolve);
      out.on('error', reject);
      res.data.on('error', reject);
    });
  } catch (err) {
    out.destroy();
    try { fs.unlinkSync(targetPath); } catch {}
    throw err;
  }

  return {
    source: 'moviebox01',
    subjectId: info.subjectId,
    detailPath: info.detailPath,
    season: info.season,
    episode: info.episode,
    resolution: chosen.resolution,
    bytes,
    filePath: targetPath
  };
}

export default {
  meta,
  getHome,
  getTrending,
  getHotSearch,
  getSuggest,
  search,
  getFilterOptions,
  filter,
  getDetail,
  getRecommendations,
  getStream,
  getSubtitles,
  downloadSubtitle,
  downloadVideo
};

if (process.argv[1] && path.resolve(process.argv[1]) === _SELF_PATH) {
  const [cmd = 'home', arg1 = '', arg2 = '', arg3 = ''] = process.argv.slice(2);
  (async () => {
    let out;
    if (cmd === 'trending') out = await getTrending(Number(arg1) || 0, Number(arg2) || 18);
    else if (cmd === 'hot') out = await getHotSearch();
    else if (cmd === 'suggest') out = await getSuggest(arg1 || 'avengers', Number(arg2) || 10);
    else if (cmd === 'search') out = await search(arg1 || 'avengers', { type: arg2 || 'all', page: Number(arg3) || 1 });
    else if (cmd === 'filters') out = await getFilterOptions(arg1 || 'movie');
    else if (cmd === 'filter') out = await filter({ channel: arg1 || 'movie', genre: arg2 || undefined, page: Number(arg3) || 1 });
    else if (cmd === 'detail') out = await getDetail(arg1);
    else if (cmd === 'rec' || cmd === 'recommendations') out = await getRecommendations(arg1, Number(arg2) || 1);
    else if (cmd === 'stream' || cmd === 'play') out = await getStream(arg1, { season: arg2 || undefined, episode: arg3 || undefined });
    else if (cmd === 'subtitles' || cmd === 'sub') out = await getSubtitles(arg1, { season: arg2 || undefined, episode: arg3 || undefined });
    else if (cmd === 'download') out = await downloadVideo(arg1, arg2 || undefined, arg3 ? { quality: arg3 } : {});
    else out = await getHome({ limit: Number(arg1) || 10 });
    console.log(JSON.stringify(out, null, 2));
  })().catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}
