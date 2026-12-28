import qi from './002408-20261228.html.json' with {type:'json'};
import hai from './601118-20261228.html.json' with {type:'json'};
import zhong from './000928-20261228.html.json' with {type:'json'};
import template from './template.json' with {type:'json'};

const archive = new Map([['002408-20261228.html',qi],['601118-20261228.html',hai],['000928-20261228.html',zhong]]);
export const origin = 'https://dashi-research.woollyalbum256.chatgpt.site';
const filePattern = /^\d{6}-\d{8}\.html$/;
const safeTag = /^<\/?(?:aside|b|details|figure|h3|p|small|span|strong|summary|div|i|table|tbody|thead|tr|td|th|caption|br|a)>$|^<div class="(?:key|bar)">$|^<i style="width:\d{1,3}(?:\.\d+)?%">$/;
const citation = /^<a target="_blank" rel="noopener" href="https:\/\/(?:[\w-]+\.)*(?:cninfo\.com\.cn|szse\.cn|sse\.com\.cn|bse\.cn|sina\.com\.cn)\/[\w%./?#&=;+-]+">$/;
function cleanBody(body) {
  if (!body || body.split('<details>').length !== 11 || !body.includes('class="key"') ||
      !body.includes('<figure>') || !body.includes('<aside>') || !body.includes('复算')) throw Error('Incomplete report');
  const tags = body.match(/<[^<>]*>/g) || [];
  if (tags.length !== body.split('<').length-1 || tags.filter(t=>citation.test(t)).length < 2 ||
      tags.some(t=>!safeTag.test(t) && !citation.test(t))) throw Error('Unsupported report');
  return body;
}
function catalogue(html) {
  const nav = html.match(/<nav>(.*?)<\/nav>/s)?.[1] || '';
  const list = new Map();
  for (const [,file,name] of nav.matchAll(/<a (?:aria-current="page" )?href="\/(\d{6}-\d{8}\.html)"><b>([^<>]{1,60})<\/b>/g)) {
    if (list.has(file)) throw Error('Duplicate version');
    list.set(file,name);
  }
  if (!list.size) throw Error('No catalogue');
  return list;
}
function renderRemote(html,file,name) {
  const id = file.slice(0,-5), version = id.slice(7);
  const title = html.match(/<h1>([^<>]+)<\/h1>/)?.[1];
  const sector = html.match(/class=head><small>[^<]*? · ([^<>]+)</)?.[1];
  const period = html.match(/<small>([^<]+?)\s+·\s+版本 /)?.[1];
  if (!title || !sector || !period || !html.includes('版本 '+version+'　·　AI 生成') ||
      !html.includes('aria-current="page" href="/'+file+'"><b>'+name+'</b>')) throw Error('Version mismatch');
  const body = cleanBody(html.match(/<section>(.*?)<\/section>/s)?.[1]);
  const fields = {id,version,name,title,sector,period,body};
  return template.replace(/@(id|version|name|title|sector|period|body)\b/g,(_,k)=>k==='body' ? body : fields[k].replaceAll('"','&quot;'));
}
export async function report(file,read) {
  if(file!=='index.html' && !filePattern.test(file)) return {status:404};
  const isIndex = file === 'index.html';
  let list, page, offline=false;
  try {
    const index = await read('/');
    list = catalogue(index);
    const latest = list.keys().next().value;
    if(isIndex) file=latest;
    if(!list.has(file)) return {status:404};
    const source = file===latest ? index : await read('/'+file.slice(0,-5));
    page = renderRemote(source,file,list.get(file));
    // Preserve the audited tables only for an exact match of the initial published body.
    const local = archive.get(file);
    if(local && source.split('<section>')[1].split('</section>')[0] === local.split('<section>')[1].split('<div id="work">')[0]) page=local;
  } catch {
    offline=true;
    if(isIndex) file=archive.keys().next().value;
    page=archive.get(file);
    if(!page) return {status:503};
    list=catalogue(qi.replaceAll('href="/research/','href="/'));
  }
  const links = Array.from(list,([id,name])=>'<a '+(id===file?'aria-current="page" ':'')+'href="/research/'+id+'"><b>'+name+'</b><small>'+id.slice(0,6)+' · '+id.slice(7,15)+'</small></a>').join('');
  const notice=offline?'<p role="status">暂时无法同步，当前为本地存档。</p>':'';
  const html=page.replace(/<nav>.*?<\/nav>/s,()=>notice+'<nav>'+links+'</nav>')
    .replace('</style>','nav a[hidden]{display:none}nav{max-height:65vh;overflow:auto}nav a{flex-wrap:wrap}nav small{font-size:12px}table{display:block;overflow:auto}button,a{touch-action:manipulation}</style>')
    .replace('查看每日更新 ↗','独立站 ↗');
  return {status:200,html,offline};
}
