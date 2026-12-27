import fs from 'node:fs/promises';
import * as s from '../scraper/moviebox01.js';

// Katalog menyeluruh: semua halaman yang bisa dijangkau API filter
// (maks 100 halaman/channel, halaman 101 ditolak 400) untuk 3 channel
// x sort stabil (Latest/Hot/Rating; ForYou acak tiap panggilan).
// Katalog lama digabung (akumulasi antar-run), dedupe per subjectId.
// Varian dub/sub berlabel (mis. "Teach You A Lesson [Indonesian]") adalah
// subjectId tersendiri di sumber -> jadi entri katalog sendiri berlabel bahasa.
const out = new URL('../data/', import.meta.url);
await fs.mkdir(out, { recursive: true });
const write = async (name, obj) => {
  await fs.writeFile(new URL(name, out), JSON.stringify(obj));
  console.log(name, Array.isArray(obj) ? obj.length : (obj.items?.length ?? obj.sections?.length ?? ''));
};
const readJson = async (name, fb) => {
  try { return JSON.parse(await fs.readFile(new URL(name, out), 'utf8')); } catch { return fb; }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DETAIL_NEW = Number(process.env.DETAIL_NEW || 80);
const PAGES = Number(process.env.PAGES || 100);
const SORTS = (process.env.SORTS || 'Latest,Hot,Rating').split(',').filter(Boolean);
const CHANNELS = (process.env.CHANNELS || 'movie,series,anime').split(',').filter(Boolean);
const CONCURRENCY = Number(process.env.CONCURRENCY || 4);
const CHECKPOINT = new URL('../.harvest-checkpoint.json', import.meta.url);

const labelOf = title => {
  const m = String(title || '').match(/\[([^\]]{2,30})\]\s*$/);
  return m ? m[1].trim() : null;
};
const baseTitleOf = title => String(title || '').replace(/\s*\[[^\]]{2,30}\]\s*$/, '').trim();
const isIndo = x => /indonesia|bahasa/i.test(String(x || ''));

const catalog = new Map();
const add = (item, channel) => {
  if (!item?.subjectId || !item?.title || !item?.detailPath) return;
  const cur = catalog.get(item.subjectId) || {
    subjectId: item.subjectId, detailPath: item.detailPath, title: item.title,
    type: item.type, subjectType: item.subjectType, channels: []
  };
  for (const k of ['cover', 'releaseDate', 'country', 'imdbRating', 'imdbVotes', 'duration', 'hasResource'])
    if (!cur[k] && item[k]) cur[k] = item[k];
  cur.genres = [...new Set([...(cur.genres || []), ...(item.genres || [])])];
  if ((item.subtitles || []).some(isIndo)) cur.subIndo = true;
  if (channel && !cur.channels.includes(channel)) cur.channels.push(channel);
  catalog.set(item.subjectId, cur);
};

// Seed katalog + detail lama (akumulasi, tidak ada judul yang hilang antar-run)
const oldCatalog = await readJson('catalog.json', []);
oldCatalog.forEach(i => { add(i); const c = catalog.get(i.subjectId); if (c) { c.channels = [...new Set([...(c.channels || []), ...(i.channels || [])])]; if (i.subIndo) c.subIndo = true; if (i.dubLanguage) c.dubLanguage = i.dubLanguage; } });
const details = await readJson('details.json', {});
console.log('seed katalog', catalog.size, 'details', Object.keys(details).length);

const home = await s.getHome({ limit: 20 });
const trendingPages = [];
for (let p = 0; p < 3; p++) { trendingPages.push(await s.getTrending(p, 50)); await sleep(300); }
const trending = { items: trendingPages.flatMap(x => x.items) };
const hot = await s.getHotSearch();
const filters = {};
for (const ch of ['movie', 'series', 'anime']) { filters[ch] = await s.getFilterOptions(ch); await sleep(300); }
home.sections.forEach(sec => sec.items.forEach(i => add(i)));
trending.items.forEach(i => add(i));
(hot.hot || []).forEach(i => add(i));

// Panen semua halaman filter (checkpoint supaya bisa resume)
let done = new Set();
try { done = new Set(JSON.parse(await fs.readFile(CHECKPOINT, 'utf8'))); } catch {}
const tasks = [];
for (const channel of CHANNELS) for (const sort of SORTS)
  for (let page = 1; page <= Number(process.env.MAIN_PAGES ?? PAGES); page++) tasks.push({ channel, sort, page });
let fetched = 0, failed = 0;
const queue = tasks.filter(t => !done.has(`${t.channel}|${t.sort}|${t.page}`));
console.log('tugas panen', tasks.length, 'sisa', queue.length);
async function worker() {
  while (queue.length) {
    const t = queue.shift();
    const key = `${t.channel}|${t.sort}|${t.page}`;
    let ok = false;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      try {
        const r = await s.filter({ channel: t.channel, page: t.page, perPage: 50, sort: t.sort });
        r.items.forEach(i => add(i, t.channel));
        ok = true;
      } catch (e) {
        if (attempt === 2) { failed++; console.error(key, e.message); }
        else await sleep(1500 * (attempt + 1));
      }
    }
    if (ok) { done.add(key); fetched++; }
    if (fetched % 50 === 0) {
      console.log('panen', fetched, 'gagal', failed, 'katalog', catalog.size);
      await fs.writeFile(CHECKPOINT, JSON.stringify([...done])).catch(() => {});
      // simpan katalog berkala supaya progres tidak hilang
      await write('catalog.json', finalize());
    }
    await sleep(200);
  }
}
function finalize() {
  // Label bahasa dari judul [English]/[Indonesian] + peta dub dari detail
  const dubLang = new Map();
  for (const d of Object.values(details))
    for (const dub of d.dubs || [])
      if (dub.subjectId && dub.language && !/original/i.test(dub.language))
        dubLang.set(dub.subjectId, dub.language);
  const arr = [...catalog.values()];
  for (const i of arr) {
    i.label = labelOf(i.title);
    i.baseTitle = baseTitleOf(i.title);
    if (dubLang.has(i.subjectId)) i.dubLanguage = dubLang.get(i.subjectId);
    i.languages = [...new Set([i.label, i.dubLanguage].filter(Boolean))];
    i.indo = Boolean(isIndo(i.label) || isIndo(i.dubLanguage) || i.subIndo);
  }
  return arr.sort((a, b) => (b.imdbVotes || 0) - (a.imdbVotes || 0));
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
await fs.unlink(CHECKPOINT).catch(() => {});
console.log('panen selesai', fetched, 'gagal', failed, 'katalog', catalog.size);

// Panen varian berlabel bahasa lewat filter classify (default Indonesian dub):
// semua halaman movie+series, entri ditandai dubLanguage.
const CLASSIFY = (process.env.CLASSIFY || 'Indonesian dub').split(',').map(x => x.trim()).filter(Boolean);
let classifyFetched = 0;
for (const classify of CLASSIFY) {
  const cTasks = [];
  for (const channel of ['movie', 'series']) for (const sort of ['Latest', 'Rating'])
    for (let page = 1; page <= PAGES; page++) cTasks.push({ channel, sort, page });
  async function cWorker() {
    while (cTasks.length) {
      const t = cTasks.shift();
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const r = await s.filter({ channel: t.channel, page: t.page, perPage: 50, sort: t.sort, classify });
          for (const i of r.items) {
            add(i, t.channel);
            const c = catalog.get(i.subjectId);
            if (c) c.dubLanguage = classify;
          }
          classifyFetched++;
          break;
        } catch (e) {
          if (attempt === 2) console.error('classify', classify, t.channel, t.sort, t.page, e.message);
          else await sleep(1500 * (attempt + 1));
        }
      }
      if (classifyFetched % 100 === 0) console.log('classify', classify, classifyFetched, 'katalog', catalog.size);
      await sleep(200);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, cWorker));
  console.log('classify selesai', classify, 'katalog', catalog.size);
}

// Detail baru: trending teratas + varian Indonesia + Teach You a Lesson semua varian
const catalogArr0 = finalize();
const want = [];
const seenWant = new Set();
const pushWant = i => { if (i && !details[i.subjectId] && !seenWant.has(i.subjectId)) { seenWant.add(i.subjectId); want.push(i); } };
trending.items.forEach(i => pushWant(catalog.get(i.subjectId)));
catalogArr0.filter(i => /teach you a lesson/i.test(i.baseTitle)).forEach(pushWant);
catalogArr0.filter(i => isIndo(i.label) || isIndo(i.dubLanguage)).slice(0, 40).forEach(pushWant);
for (const item of want.slice(0, DETAIL_NEW)) {
  try {
    const d = await s.getDetail(item.detailPath);
    let recs = [];
    try { recs = (await s.getRecommendations(item.subjectId, 1, 12)).items; } catch {}
    details[item.subjectId] = { ...d, recommendations: recs };
    // varian dub dari detail ini masuk katalog sebagai entri berlabel sendiri
    for (const dub of d.dubs || []) {
      if (!catalog.has(dub.subjectId))
        add({ subjectId: dub.subjectId, detailPath: dub.detailPath, title: item.baseTitle || item.title,
              type: item.type, subjectType: item.subjectType, cover: item.cover,
              releaseDate: item.releaseDate, country: item.country, genres: item.genres,
              imdbRating: item.imdbRating, imdbVotes: item.imdbVotes }, item.channels?.[0]);
      const c = catalog.get(dub.subjectId);
      if (c && !/original/i.test(dub.language)) c.dubLanguage = dub.language;
    }
    console.log('detail', item.title, 'dubs', (d.dubs || []).length);
  } catch (e) { console.error('detail', item.title, e.message); }
  await sleep(400);
}

const catalogArr = finalize();
const indoCount = catalogArr.filter(i => i.indo).length;
const labelCount = catalogArr.filter(i => i.label || i.dubLanguage).length;
await write('home.json', home);
await write('trending.json', trending);
await write('hot.json', hot);
await write('filters.json', filters);
await write('catalog.json', catalogArr);
await write('details.json', details);
await write('meta.json', {
  updatedAt: new Date().toISOString(), catalog: catalogArr.length,
  details: Object.keys(details).length, indo: indoCount, labeled: labelCount,
  harvest: { channels: CHANNELS, sorts: SORTS, pages: PAGES, fetched, failed, classify: CLASSIFY, classifyFetched }
});
console.log('SELESAI katalog', catalogArr.length, 'indo', indoCount, 'berlabel', labelCount,
  'details', Object.keys(details).length);
