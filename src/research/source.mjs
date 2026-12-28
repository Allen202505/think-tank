import {origin,report} from './render.mjs';
const mirror='https://raw.githubusercontent.com/Allen202505/think-tank/research-feed/feed';
export async function resolveReport(file,read) {
  // A version address is immutable. Only use a second origin on an outage
  // and never override a confirmed removal.
  const primary=await report(file,path=>read(origin+path,'text/html'));
  if(primary.status===200 && !primary.offline) return {...primary,via:'site'};
  if(primary.status===404 && !/^\d{6}-\d{8}\.html$/.test(file)) return primary;
  const backup=await report(file,path=>read(mirror+(path==='/'?'/index':path)+'.html','text/plain'));
  if(backup.status===200 && !backup.offline && primary.status!==404) return {...backup,via:'github'};
  if(primary.status===404 || backup.status===404) return {status:404};
  return primary;
}
