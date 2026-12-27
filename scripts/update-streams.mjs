import fs from 'node:fs/promises';
import * as s from '../scraper/moviebox01.js';

// Prefetch stream+subtitle judul teratas. Cap jelas anti rate-limit:
// STREAM_LIMIT judul (default 30), series maks EP_LIMIT episode awal season 1,
// total panggilan getStream maks CALL_LIMIT, jeda PACE_MS antar panggilan.
const STREAM_LIMIT = Number(process.env.STREAM_LIMIT || 30);
const EP_LIMIT = Number(process.env.EP_LIMIT || 5);
const CALL_LIMIT = Number(process.env.CALL_LIMIT || 120);
const PACE_MS = Number(process.env.PACE_MS || 450);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dataDir = new URL('../data/', import.meta.url);
const streamsDir = new URL('streams/', dataDir);
await fs.mkdir(streamsDir, { recursive: true });

const readJson = async n => JSON.parse(await fs.readFile(new URL(n, dataDir), 'utf8'));
const [trending, home, catalog, details] = await Promise.all([
  readJson('trending.json'), readJson('home.json'), readJson('catalog.json'),
  readJson('details.json').catch(() => ({}))
]);

const seen = new Set(); const top = [];
const isIndoVar = i => /indonesia|bahasa/i.test(i.label || '') || /indonesia/i.test(i.dubLanguage || '');
// Prioritas: varian dub/label Indonesia (termasuk Teach You a Lesson Indonesia),
// lalu trending/teratas, lalu katalog berlabel Indonesia/sub Indo.
const indoVars = catalog.filter(isIndoVar)
  .sort((a, b) => (/teach you a lesson/i.test(b.baseTitle || b.title) ? 1 : 0)
    - (/teach you a lesson/i.test(a.baseTitle || a.title) ? 1 : 0)
    || (b.imdbVotes || 0) - (a.imdbVotes || 0));
const pool = [...indoVars.slice(0, Math.ceil(STREAM_LIMIT / 2)), ...trending.items,
  ...home.sections.filter(x => /popular|trending|new release/i.test(x.title)).flatMap(x => x.items),
  ...catalog.filter(i => i.indo), ...catalog];
// Selang-seling series & film supaya keduanya kebagian prefetch
const uniq = pool.filter(i => i?.subjectId && i?.detailPath && !seen.has(i.subjectId) && seen.add(i.subjectId));
const seriesPool = uniq.filter(i => i.type === 'series'), filmPool = uniq.filter(i => i.type !== 'series');
while (top.length < STREAM_LIMIT && (seriesPool.length || filmPool.length)) {
  if (seriesPool.length) top.push(seriesPool.shift());
  if (top.length < STREAM_LIMIT && filmPool.length) top.push(filmPool.shift());
}

const srtToVtt = srt => 'WEBVTT\n\n' + srt.replace(/^\uFEFF/, '')
  .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2').trim() + '\n';

async function fetchSubs(subtitles) {
  const pick = [...subtitles].sort((a, b) =>
    (/indonesia|^id$|bahasa/i.test(b.label + b.lang) ? 1 : 0) - (/indonesia|^id$|bahasa/i.test(a.label + a.lang) ? 1 : 0))
    .filter(x => /indonesia|^id$|bahasa|english|^en$/i.test(x.label + ' ' + x.lang)).slice(0, 1); // subtitle Indonesia prioritas (hemat ukuran data)
  const out = [];
  for (const sub of pick) {
    try {
      const r = await fetch(sub.url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!r.ok) continue;
      const text = await r.text();
      if (text.length > 400_000) continue;
      out.push({ lang: sub.lang, label: sub.label, vtt: srtToVtt(text) });
    } catch {}
  }
  return out;
}

let calls = 0, okTitles = 0;
const index = [];
for (const item of top) {
  if (calls >= CALL_LIMIT) { console.log('CALL_LIMIT tercapai'); break; }
  const detail = details[item.subjectId];
  const isSeries = item.type === 'series' || item.subjectType === 2;
  const seasons = detail?.seasons?.length ? detail.seasons
    : (isSeries ? [{ season: 1, maxEpisode: EP_LIMIT }] : [{ season: 0, maxEpisode: 0 }]);
  const episodes = {};
  let titleOk = false;
  for (const season of seasons.slice(0, 1)) { // season pertama saja saat prefetch
    const maxEp = isSeries ? Math.min(season.maxEpisode || EP_LIMIT, EP_LIMIT) : 0;
    const eps = isSeries ? Array.from({ length: maxEp }, (_, i) => i + 1) : [0];
    for (const ep of eps) {
      if (calls >= CALL_LIMIT) break;
      calls++;
      try {
        const info = await s.getStream(item.detailPath, {
          subjectId: item.subjectId, subjectType: item.subjectType,
          season: isSeries ? season.season : 0, episode: ep
        });
        const streams = [...info.streams, ...info.hls]
          .filter(x => x.url && !x.vipLocked)
          .map(x => ({ format: x.format, resolution: x.resolution, url: x.url }))
          .sort((a, b) => b.resolution - a.resolution);
        if (!streams.length) continue;
        episodes[`${isSeries ? season.season : 0}-${ep}`] = {
          streams, subtitles: await fetchSubs(info.subtitles)
        };
        titleOk = true;
        console.log(item.title, `S${isSeries ? season.season : 0}E${ep}`,
          streams.map(x => x.resolution + 'p').join('/'), 'sub', episodes[`${isSeries ? season.season : 0}-${ep}`].subtitles.length);
      } catch (e) { console.error(item.title, ep, e.message); }
      await sleep(PACE_MS);
    }
  }
  if (titleOk) {
    okTitles++;
    await fs.writeFile(new URL(`${item.subjectId}.json`, streamsDir), JSON.stringify({
      subjectId: item.subjectId, detailPath: item.detailPath, title: item.title,
      type: item.type, seasons, episodes, updatedAt: new Date().toISOString()
    }));
    index.push(item.subjectId);
  }
}

// Prune file stream basi (di luar index run ini)
for (const f of await fs.readdir(streamsDir)) {
  if (f.endsWith('.json') && !index.includes(f.replace('.json', '')))
    await fs.unlink(new URL(f, streamsDir)).catch(() => {});
}
await fs.writeFile(new URL('streams-index.json', dataDir),
  JSON.stringify({ updatedAt: new Date().toISOString(), ids: index }));
console.log('SELESAI judul', okTitles, '/', top.length, 'calls', calls);
