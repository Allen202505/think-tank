import test from 'node:test';
import assert from 'node:assert/strict';
import {report} from '../src/research/render.mjs';
const fail = async()=>{throw Error('offline')};
for (const code of ['002408','601118','000928']) test('公开研究存档 '+code,async()=>{
 const {html:s,offline}=await report(code+'-20261228.html',fail);
 assert.ok(offline);
 assert.ok(s.includes("location.origin+'/research/"+code+"-20261228.html'"));
 assert.equal(s.match(/<details>/g).length,10);
 assert.equal(s.match(/<table /g).length,2);
 for(const [,file] of s.matchAll(/href="\/research\/([^"]+)"/g)) assert.equal((await report(file,fail)).status,200);
 assert.match(s,/不构成证券买卖建议/);
 assert.match(s,/复算与原始公告/);
});
const file='123456-20261229.html';
const sample='<nav><a aria-current="page" href="/'+file+'"><b>示例</b></a></nav>'+
 '<div class=head><small>示例 · 行业</small></div><h1>新问题</h1><small>三季报　·　版本 20261229　·　AI 生成</small>'+
 '<section><div class="key">三成</div><p>样本</p><figure>图</figure><aside>限制</aside>'+
 '<details><summary>复算</summary></details>'.repeat(10)+
 '<a target="_blank" rel="noopener" href="https://static.cninfo.com.cn/a.pdf">公告</a>'.repeat(2)+'</section>';
test('自动收录和本站分享',async()=>{
 for(const path of ['index.html',file]){
  const {html,offline}=await report(path,async()=>sample);
  assert.equal(offline,false);
  assert.ok(html.includes("location.origin+'/research/"+file+"'"));
  assert.match(html,/<h1>新问题<\/h1>/);
  assert.doesNotMatch(html,/齐翔腾达|@period|@title/);
 }
});
test('离线不伪装为新版，撤稿及非法地址不回填',async()=>{
 assert.equal((await report(file,fail)).status,503);
 assert.equal((await report('002408-20261228.html',async()=>sample)).status,404);
 assert.equal((await report('../index.html',fail)).status,404);
});
test('拒绝脚本、外域、缺引用和版本错配',async()=>{
 for(const bad of [sample.replace('样本','<script>alert(1)</script>'),sample.replace('cninfo.com.cn','invalid.example'),sample.replace('版本 20261229','版本 20261228'),sample.replaceAll('复算','')]){
  assert.equal((await report(file,async()=>bad)).status,503);
 }
});

import {resolveReport} from '../src/research/source.mjs';
test('独立站断连时验证备用目录和当前版本',async()=>{
 const result = await resolveReport('index.html',async(url,type)=>{
   if(type==='text/html') throw Error('offline');
   assert.equal(url,'https://raw.githubusercontent.com/Allen202505/think-tank/research-feed/feed/index.html');
   return sample;
 });
 assert.equal(result.via,'github');
 assert.equal(result.offline,false);
 assert.match(result.html,/新问题/);
});
test('双源断连回退存档，明确撤稿不恢复',async()=>{
 assert.equal((await resolveReport('index.html',fail)).offline,true);
 assert.equal((await resolveReport('002408-20261228.html',async()=>sample)).status,404);
});
