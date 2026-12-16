// With Vite running, capture three read-only comparison views at a laptop size.
import { chromium } from 'playwright';
import { readFileSync,writeFileSync,mkdirSync } from 'node:fs';
const browser = await chromium.launch();
const page = await browser.newPage({viewport:{width:+process.env.W||1512,height:+process.env.H||828},serviceWorkers:'block'});
const out='test/screenshots/laptop/';
mkdirSync(out,{recursive:true});
try {
  page.on('pageerror',e=>console.log(e.message));
  page.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url())});
  await page.route('**/api/auth/me',r=>r.fulfill({json:{user:null}}));
  await page.goto('http://127.0.0.1:3294/?variant=A');
  await page.waitForSelector('#variant-switch',{timeout:9000});
  await page.addStyleTag({content:'#variant-switch{opacity:0}'});
  await page.waitForTimeout(700);
  let views='';
  for(const key of ['A','B','C']){
    await page.waitForSelector('body[data-variant="'+key+'"]');
    await page.waitForTimeout(500);
    const bytes=await page.screenshot({path:out+key+'.png'});
    views+='<img class="'+key+'" src="data:image/png;base64,'+bytes.toString('base64')+'">';
    await page.keyboard.press('ArrowRight');
  }
  const code=readFileSync('src/ui/Switcher.prototype.js','utf8').replace('export ','');
  const style=readFileSync('src/ui/Laptop.prototype.css','utf8').split('\n#variant-switch').slice(1).join('\n#variant-switch');
  writeFileSync(out+'Compare.html','<!doctype html><meta charset=utf-8><title>Clowder &amp; Crest · Laptop layouts</title><style>body{margin:0;background:#130f13}img{display:none;width:100vw;height:calc(100vh - 48px);object-fit:contain}body[data-variant=A] .A,body[data-variant=B] .B,body[data-variant=C] .C{display:block}#variant-switch'+style+'</style>'+views+'<script>'+code+';switcher()</script>');
}finally{await browser.close()}
