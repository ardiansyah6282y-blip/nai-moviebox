import { getStream, getDetail } from '../scraper/moviebox01.js';
function srt2vtt(s){return 'WEBVTT\n\n'+s.replace(/\r/g,'').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g,'$1.$2')}
export default async function handler(req,res){
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Access-Control-Allow-Methods','GET,OPTIONS');
 if(req.method==='OPTIONS')return res.status(204).end();
 const {detailPath,season,episode,subjectId,subjectType}=req.query||{};
 if(!detailPath)return res.status(400).json({error:'detailPath wajib'});
 try{
  if(req.query.detail==='1'){
   const d=await getDetail(detailPath);
   res.setHeader('Cache-Control','s-maxage=3600, stale-while-revalidate=86400');
   return res.status(200).json(d);
  }
  const info=await getStream(detailPath,{season:season!==undefined?Number(season):undefined,episode:episode!==undefined?Number(episode):undefined,subjectId,subjectType:subjectType?Number(subjectType):undefined});
  const streams=[...info.streams,...info.hls,...(info.downloads||[]),...(info.dash||[]).map(s=>({...s,format:'DASH',resolution:0}))].filter(s=>!s.vipLocked);
  const subtitles=[];
  for(const sub of (info.subtitles||[]).slice(0,4)){
   try{const r=await fetch(sub.url);if(r.ok)subtitles.push({lang:sub.lang,label:sub.label,vtt:srt2vtt(await r.text())})}catch{}
  }
  subtitles.sort((a,b)=>(/indo/i.test(b.label+b.lang)?1:0)-(/indo/i.test(a.label+a.lang)?1:0));
  res.setHeader('Cache-Control','s-maxage=1800, stale-while-revalidate=3600');
  return res.status(200).json({season:info.season,episode:info.episode,episodes:{[info.season+'-'+info.episode]:{streams,subtitles}}});
 }catch(e){return res.status(502).json({error:String(e.message||e)})}
}
