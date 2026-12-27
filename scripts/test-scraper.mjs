import * as s from '../scraper/moviebox01.js';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function rangeCheck(url) {
  const r = await fetch(url, { headers: { Range: 'bytes=0-1023', 'User-Agent': 'Mozilla/5.0' } });
  const buf = await r.arrayBuffer();
  return `${r.status} ${r.headers.get('content-type')} range=${r.headers.get('content-range') || '-'} bytes=${buf.byteLength}`;
}
const home = await s.getHome({ limit: 10 });
console.log('home banners', home.banners.length, 'sections', home.sections.length);
const trending = await s.getTrending(0, 18);
console.log('trending', trending.items.length, trending.items[0]?.title);
const found = await s.search('avengers', { page: 1 });
console.log('search avengers', found.items.length, found.items[0]?.title);
const film = found.items.find(i => i.type === 'movie') || trending.items.find(i => i.type === 'movie');
const series = trending.items.find(i => i.type === 'series');
for (const [label, item] of [['film', film], ['series', series]]) {
  const d = await s.getDetail(item.detailPath);
  console.log('detail', label, d.title, d.type, 'seasons', d.seasons.length, 'cast', d.stars.length);
  await sleep(400);
  const info = await s.getStream(item.detailPath, label === 'series' ? { season: 1, episode: 1 } : {});
  const streams = [...info.streams, ...info.hls].filter(x => !x.vipLocked);
  console.log('stream', label, streams.map(x => x.resolution + 'p/' + x.format).join(' '),
    'subtitles', info.subtitles.map(x => x.label).join(', ') || '-');
  const pick = streams.find(x => x.resolution <= 720) || streams[0];
  if (pick) console.log('range', label, pick.resolution + 'p', await rangeCheck(pick.url));
  await sleep(400);
}
console.log('TES SELESAI');
