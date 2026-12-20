// R-122 性能四档（无头软件渲染，fps 不代表真机；记录网格数与相对帧率）
import { chromium } from "/home/hatch/workspace/.pwtest/node_modules/playwright-core/index.mjs";
const SITE="/home/hatch/workspace/christmas-cocreate/site";
const server=Bun.serve({port:0,async fetch(req){const u=new URL(req.url);
  if(u.pathname.startsWith("/api/"))return new Response(JSON.stringify({ok:true,designs:[],schemes:[],placements:[],messages:[],my:null,myVotes:{}}),{headers:{"Content-Type":"application/json"}});
  const f=Bun.file(SITE+(u.pathname==="/"?"/index.html":u.pathname));
  return (await f.exists())?new Response(f):new Response("404",{status:404});}});
const browser=await chromium.launch();
for(const n of [50,100,200,400]){
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const t0=Date.now();
  await p.goto("http://127.0.0.1:"+server.port+"/?perf="+n,{waitUntil:"domcontentloaded"});
  await p.waitForFunction(()=>window.__ccPerfResult,null,{timeout:120000});
  console.log("PERF",JSON.stringify(await p.evaluate(()=>window.__ccPerfResult)),"wallMs",Date.now()-t0);
  await p.close();
}
await browser.close(); server.stop(); console.log("PERF DONE");
