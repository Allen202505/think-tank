import {parseComplianceFlag} from '../../../lib/compliancePolicy.mjs';
import {origin, report} from '../../../research/render.mjs';

async function read(path) {
  const response = await fetch(origin+path, {redirect:'error',signal:AbortSignal.timeout(5500),next:{revalidate:180}});
  if(!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw Error('Unavailable');
  const html=await response.text();
  if(html.length>1500000) throw Error('Oversized');
  return html;
}
export async function GET(request,{params}) {
  if(parseComplianceFlag(process.env.COMPLIANCE_MODE)) return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  const {file}=await params;
  const {status,html,offline}=await report(file,read);
  return new Response(html || (status===404?'未收录该版本':'暂时无法读取，请稍后重试'),{status,headers:{
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':status!==200||offline?'no-store':'public, max-age=60',
    'Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'X-Research-Source':offline?'archive':status===200?'catalogue':'error'
  }});
}
