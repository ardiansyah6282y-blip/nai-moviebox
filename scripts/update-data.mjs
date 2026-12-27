import fs from 'node:fs/promises';
import * as s from '../scraper/moviebox01.js';

const out = new URL('../data/', import.meta.url);
await fs.mkdir(out, { recursive: true });
const write = async (name, obj) => {
  await fs.writeFile(new URL(name, out), JSON.stringify(obj));
  console.log(name, Array.isArray(obj) ? obj.length : (obj.items?.length ?? obj.sections?.length ?? ''));
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DETAIL_LIMIT = Number(process.env.DETAIL_LIMIT || 60);

const home = await s.getHome({ limit: 20 });
const trendingPages = [];
for (let p = 0; p < 3; p++) { trendingPages.push(await s.getTrending(p, 50)); await sleep(300); }
const trending = { items: trendingPages.flatMap(x => x.items) };
const hot = await s.getHotSearch();
const filters = {};
for (const ch of ['movie', 'series', 'anime']) { filters[ch] = await s.getFilterOptions(ch); await sleep(300); }

// Katalog: filter movie/series/anime beberapa halaman + home/trending/hot
const catalog = new Map();
const add = (item, channel) => {
  if (!item?.subjectId || !item?.title || !item?.detailPath) return;
  const cur = catalog.get(item.subjectId) || { ...item, channels: [] };
  for (const k of ['cover','stills','releaseDate','country','imdbRating','duration','url'])
    if (!cur[k] && item[k]) cur[k] = item[k];
  cur.genres = [...new Set([...(cur.genres||[]), ...(item.genres||[])])];
  if (channel && !cur.channels.includes(channel)) cur.channels.push(channel);
  catalog.set(item.subjectId, cur);
};
home.sections.forEach(sec => sec.items.forEach(i => add(i)));
trending.items.forEach(i => add(i));
(hot.hot||[]).forEach(i => add(i));

const plan = [['movie', 10], ['series', 8], ['anime', 6]];
for (const [channel, pages] of plan) {
  for (let page = 1; page <= pages; page++) {
    try {
      const r = await s.filter({ channel, page, perPage: 50 });
      r.items.forEach(i => add(i, channel));
      console.log(channel, page, r.items.length, 'katalog', catalog.size);
      if (!r.pager.hasMore) break;
    } catch (e) { console.error(channel, page, e.message); break; }
    await sleep(350);
  }
}
const catalogArr = [...catalog.values()];

// Detail + cast + rekomendasi untuk judul teratas (trending dulu)
const seen = new Set(); const top = [];
for (const i of [...trending.items, ...catalogArr]) {
  if (seen.has(i.subjectId)) continue; seen.add(i.subjectId); top.push(i);
  if (top.length >= DETAIL_LIMIT) break;
}
const details = {};
for (const item of top) {
  try {
    const d = await s.getDetail(item.detailPath);
    let recs = [];
    try { recs = (await s.getRecommendations(item.subjectId, 1, 12)).items; } catch {}
    details[item.subjectId] = { ...d, recommendations: recs };
    console.log('detail', item.title, d.type, 'seasons', d.seasons.length, 'cast', d.stars.length, 'rec', recs.length);
  } catch (e) { console.error('detail', item.title, e.message); }
  await sleep(400);
}

await write('home.json', home);
await write('trending.json', trending);
await write('hot.json', hot);
await write('filters.json', filters);
await write('catalog.json', catalogArr);
await write('details.json', details);
await write('meta.json', { updatedAt: new Date().toISOString(), catalog: catalogArr.length, details: Object.keys(details).length });
console.log('SELESAI katalog', catalogArr.length, 'details', Object.keys(details).length);
