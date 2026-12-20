// R-125 界面试截图（手机竖屏）+ R-122 性能四档。用 bun 跑（playwright-core）。
import { chromium } from "/home/hatch/workspace/.pwtest/node_modules/playwright-core/index.mjs";
const BASE = "https://xmas-cocreate-temp.pages.dev";
const OUT = "/home/hatch/workspace/christmas-cocreate/shots";
const browser = await chromium.launch();
// 本地静态服务 site/ + /api/* 转发线上真实后端（沙箱浏览器走不了出口代理）
const SITE="/home/hatch/workspace/christmas-cocreate/site";
const server=Bun.serve({port:0,async fetch(req){
  const u=new URL(req.url);
  if(u.pathname.startsWith("/api/")){
    const r=await fetch(BASE+u.pathname+u.search,{method:req.method,
      headers:{"Content-Type":"application/json"},
      body:req.method==="POST"?await req.text():undefined});
    return new Response(await r.text(),{status:r.status,headers:{"Content-Type":"application/json"}});
  }
  const f=Bun.file(SITE+(u.pathname==="/"?"/index.html":u.pathname));
  return (await f.exists())?new Response(f):new Response("404",{status:404});
}});
const LOCAL="http://127.0.0.1:"+server.port;
console.log("local server",LOCAL);
const page = await browser.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2,
  isMobile:true, hasTouch:true, userAgent:"Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36" });
const errors=[]; page.on("pageerror",e=>errors.push(String(e)));
const t0=Date.now();
await page.goto(LOCAL+"/",{waitUntil:"domcontentloaded"});
await page.waitForFunction(()=>window.__sceneReady===true,null,{timeout:90000});
const loadMs=Date.now()-t0;
await page.waitForTimeout(6000);
await page.screenshot({path:OUT+"/01_default_mobile.png"});
console.log("default shot, sceneReady ms:",loadMs);
await page.tap("#decor-btn");
await page.waitForTimeout(1800);
await page.screenshot({path:OUT+"/02_panel_place.png"});
console.log("panel place shot");
const card = await page.$(".cc-card");
if(card){ await card.tap(); await page.waitForTimeout(800);
  await page.screenshot({path:OUT+"/03_place_ghost.png"}); console.log("ghost shot"); }
await page.tap('[data-mode="build"]');
await page.waitForTimeout(900);
await page.screenshot({path:OUT+"/04_panel_build.png"});
console.log("build shot");
await page.tap('[data-mode="color"]');
await page.waitForTimeout(900);
await page.screenshot({path:OUT+"/05_panel_color.png"});
console.log("color shot");
await page.tap("#cc-close");
await page.waitForTimeout(600);
const pt = await page.evaluate(()=>{
  const X=window.__xmas; if(!X) return null;
  return fetch("/api/state").then(r=>r.json()).then(d=>{
    const p=d.placements.find(x=>x.designId==="preset-snowman");
    if(!p) return null;
    const V = X.scene.children[0].position.constructor;
    const vec=new V(p.pos[0],p.pos[1],p.pos[2]).project(X.camera);
    return {x:(vec.x*0.5+0.5)*innerWidth, y:(-vec.y*0.5+0.5)*innerHeight};
  });
});
console.log("snowman screen pt:",JSON.stringify(pt));
if(pt){ await page.touchscreen.tap(pt.x,pt.y); await page.waitForTimeout(900);
  await page.screenshot({path:OUT+"/06_pop_card.png"}); console.log("pop shot");
  const popVisible=await page.evaluate(()=>{const p=document.getElementById("cc-pop");
    return p&&!p.hidden?p.innerText.slice(0,160):null;});
  console.log("pop text:",popVisible);
}
console.log("pageerrors:",errors.slice(0,5));
await browser.close();
console.log("DONE");
