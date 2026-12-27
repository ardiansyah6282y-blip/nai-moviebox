export const config={api:{responseLimit:false}};
export default async function handler(req,res){
 const url=req.query?.url;
 if(!url||!/^https:\/\//.test(url))return res.status(400).json({error:'url wajib'});
 try{
  const headers={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36','Referer':'https://moviebox01.com/','Origin':'https://moviebox01.com'};
  if(req.headers.range)headers.Range=req.headers.range;
  const r=await fetch(url,{headers});
  res.status(r.status);
  for(const h of ['content-type','content-length','content-range','accept-ranges'])if(r.headers.get(h))res.setHeader(h,r.headers.get(h));
  res.setHeader('Access-Control-Allow-Origin','*');
  if(!r.body)return res.end();
  const reader=r.body.getReader();
  while(true){const{done,value}=await reader.read();if(done)break;res.write(Buffer.from(value));}
  res.end();
 }catch(e){if(!res.headersSent)res.status(502).json({error:String(e.message||e)});else res.end();}
}
