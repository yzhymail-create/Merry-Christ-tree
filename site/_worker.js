// 圣诞树共创试点后端：Cloudflare Pages Functions(advanced mode) + KV。
// 需求依据：docs/需求规格说明书.md v0.6。每处功能标注 R-xxx 编号（R-002）。
// R-012 只存配方数据，不存、不运行用户代码。R-013 无上传/贴代码/注册/邀请码/人工审核。
// R-030 公开开放；R-031 浏览器令牌+IP 限流；R-032 不设人机验证。
// R-102 全部限额/干涉/敏感词/投票去重在此复查，前端校验不作防线。
// R-104 IP 只用于限流防刷（存哈希），管理员日志保留最近 200 条，举报/投票随试点数据重置清除。

const PARTS = ["ball","star","snowflake","bell","gift","cane","pinecone","candle","lantern","stocking","wreath","minitree",
               "eyes","nose","bow","scarf","hat","plaque"]; // R-051 主体12+配件6
const LOOPS = ["none","swing","spin","float","twinkle","music"];   // R-070
const CLICKS = ["none","bounce","spin1","stars","blessing"];       // R-070
const MATERIALS = ["matte","metal","glass","snow"];                 // R-060
const PATTERNS = ["none","stripes","dots","plaid"];                 // R-060
const ROLES = ["main","sub","accent","glow"];                       // R-060
const LIMITS = { // R-090 单用户限额；R-091 全局上限（试点草案，性能试后回写）
  myPlacements: 3, myMessages: 3, myDesigns: 10, mySchemes: 5,
  treeTotal: 120, groundTotal: 30, partsTotal: 1000, glowTotal: 60, animTotal: 40,
  recipeBytes: 16384, // R-092
};
// R-041 允许区/禁放区几何（与前端 cocreate.js 同一份数值，改一处须改两处）
// 树壳：coneR(y)=max(.25,3.05*(1-(y-1.5)/5.9)) 为名义锥面，针叶伸到 coneR+0.6~1.1，
// 已有彩球在叶尖约 coneR+0.5~0.9；用户挂件壳面 coneR+1.08，整体在叶外（R-023）。
const coneR = y => Math.max(0.25, 3.05 * (1 - (y - 1.5) / 5.9));
const shellR = y => coneR(y) + 1.08;
const TREE_Y = [1.75, 6.85];
const GROUND_R = [4.4, 8.6]; // 指定雪地区：树外环带（礼物堆 r<3.2、树冠投影 r<3.2 之外）
// 禁放圆 [x,z,r,名称]：孩子/雪人/雪橇/驯鹿/房子（R-041）
const FORBIDDEN = [
  [5.15,-0.15,1.5,"孩子"],[4.15,0.75,1.5,"孩子"],[5.9,4.4,1.6,"雪人"],
  [4.45,-11.85,3.4,"雪橇"],[4.50,-8.70,2.8,"驯鹿"],
  [-13.6,-5.3,3.6,"房子"],[6.0,15.0,3.6,"房子"],[12.8,-4.2,3.6,"房子"],[11.5,-15.5,3.6,"房子"],
  [-5.6,3.4,0.7,"路灯"],[7.6,1.6,0.7,"路灯"],
];
const TRACK = [[4.45,-11.85],[4.55,-15.2],[3.90,-18.8],[2.70,-23.5],[1.10,-29.0],[-0.90,-36.0]]; // 雪橇印迹/道路
function distToTrack(x,z){ let b=1e9; for(let i=0;i<TRACK.length-1;i++){const a=TRACK[i],c=TRACK[i+1];
  const dx=c[0]-a[0],dz=c[1]-a[1]; const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
  b=Math.min(b,Math.hypot(x-(a[0]+t*dx),z-(a[1]+t*dz)));} return b; }
// 雪地高度（与场景 groundH 同公式，地面物件贴地不浮空 R-023）
function groundH(x,z){ const r=Math.hypot(x,z); const lift=Math.min(1,Math.max(0,(r-4.5)/7)); const ly=-z;
  const far0=Math.min(1,Math.max(0,(34-r)/14)); const far=far0*far0*(3-2*far0);
  return (Math.sin(x*0.55+1.7)*Math.cos(ly*0.48-0.6)*0.16+Math.sin(x*1.35-ly*0.9)*0.07+Math.sin(r*0.8)*0.05)*lift*far
         -0.35*Math.min(1,Math.max(0,(r-34)/26)); }

// R-081 敏感词自动过滤（试点基础词表；命中拒绝并提示改，R-110）
const BAD_WORDS = ["傻逼","操你","妈的","去死","贱人","婊子","王八蛋","草泥马","尼玛","fuck","shit","bitch","nigger","porn","色情","赌博","博彩","代开发票","加微信","刷单","兼职赚钱"];
function badText(s){ const t=String(s||"").toLowerCase().replace(/[\s\-_*·.]/g,"");
  return BAD_WORDS.some(w=>t.includes(w)); }

const enc = new TextEncoder();
async function sha256hex(s){ const b=await crypto.subtle.digest("SHA-256",enc.encode(s));
  return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join(""); }
function json(obj,status=200){ return new Response(JSON.stringify(obj),
  {status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}}); }
const err=(msg,status=400)=>json({ok:false,error:msg},status); // R-110 拒绝给人话原因
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const isNum=v=>typeof v==="number"&&Number.isFinite(v);
const cleanStr=(v,max)=>String(v??"").trim().slice(0,max);

// R-100 数据模型分四类+投票/举报/管理员日志，单 KV key 存试点状态（竞品站同款做法）
async function loadState(env){
  const raw=await env.DB.get("state");
  if(!raw) return {v:1,designs:[],schemes:[],placements:[],messages:[],votes:{},reports:[],adminLog:[],
                   bannedTokens:[],bannedIps:[],idem:{},seq:0};
  return JSON.parse(raw);
}
async function saveState(env,st){ await env.DB.put("state",JSON.stringify(st)); }

// R-092 令牌+IP 双限流（KV 计数，窗口 60 秒）
async function rateLimit(env,bucket,key,max){
  const k=`rl:${bucket}:${key}`;
  const cur=parseInt(await env.DB.get(k)||"0",10);
  if(cur>=max) return false;
  await env.DB.put(k,String(cur+1),{expirationTtl:70});
  return true;
}

// R-052/R-060/R-070/R-071/R-081 配方校验（后台复查 R-102）
function validateRecipe(r){
  if(!r||typeof r!=="object") return "配方格式不对";
  if(r.v!==1) return "配方版本不支持"; // R-101 schema 版本号
  if(!Array.isArray(r.parts)||r.parts.length<1) return "至少放一个零件";
  if(r.parts.length>12) return "零件最多 12 个，先删掉几个"; // R-052
  const colors=new Set();
  for(const p of r.parts){
    if(!PARTS.includes(p.t)) return "有不认识的零件："+p.t;
    if(![p.x,p.y,p.z,p.s].every(isNum)) return "零件位置/大小不对";
    if(Math.abs(p.x)>1.3||Math.abs(p.y)>1.3||Math.abs(p.z)>1.3) return "零件离中心太远，收拢一点";
    if(p.s<0.25||p.s>2.4) return "零件大小超出范围";
    if(p.ry!==undefined&&!isNum(p.ry)) return "零件角度不对";
    if(!/^#[0-9a-fA-F]{6}$/.test(p.c||"")) return "零件颜色不对";
    colors.add(p.c.toLowerCase());
    if(p.role!==undefined&&!ROLES.includes(p.role)) return "颜色角色不对";
    if(p.t==="plaque"){ // R-081 文字牌 ≤6 字+敏感词
      const t=cleanStr(p.text,20);
      if([...t].length>6) return "文字牌最多 6 个字";
      if(badText(t)) return "文字牌里有不合适的词，改一下";
    }
  }
  if(colors.size>5) return "颜色最多 5 种，先合并相近的颜色"; // R-060
  const fx=r.fx||{};
  if(!LOOPS.includes(fx.loop||"none")) return "循环动画选项不对";   // R-070/R-071 无自定义脚本/定时
  if(!CLICKS.includes(fx.click||"none")) return "点击事件选项不对";
  // R-052 整体尺寸上下限
  const rad=recipeRadius(r);
  if(rad<0.12||rad>1.6) return "装饰整体太大或太小，调整零件大小";
  return null;
}
function recipeRadius(r){ let m=0; for(const p of r.parts)
  m=Math.max(m,Math.hypot(p.x,p.y,p.z)+0.24*p.s); return m; }
function recipeHashInput(r){ return JSON.stringify({p:r.parts.map(p=>[p.t,+p.x.toFixed(3),+p.y.toFixed(3),+p.z.toFixed(3),+p.s.toFixed(3),+(p.ry||0).toFixed(3),p.c.toLowerCase(),p.role||"main",p.text||""]),
  fx:[r.fx?.loop||"none",r.fx?.click||"none"]}); }

function validateTextFields({name,nick,blessing},needName){
  if(needName&&!name) return "给装饰起个名字吧"; // R-053
  if([...name].length>16) return "装饰名最多 16 个字";
  if([...nick].length>12) return "昵称最多 12 个字";
  if([...blessing].length>30) return "祝福语最多 30 个字"; // R-081
  if(badText(name)||badText(nick)||badText(blessing)) return "里面有不合适的词，改一下再提交"; // R-081
  return null;
}

// R-041/R-043 摆放位置后台复查：返回 {pos:[x,y,z],radius} 或 {error}
function placementGeom(st,design,zone,theta,y,x,z,scale,excludeId){
  const baseR=recipeRadius(design.recipe);
  const swing=(design.recipe.fx?.loop==="swing")?1.3:1; // R-041 摆动预留余量
  const radius=baseR*scale*swing;
  let pos;
  if(zone==="tree"){
    if(!isNum(theta)||!isNum(y)) return {error:"位置数据不对"};
    if(y<TREE_Y[0]||y>TREE_Y[1]) return {error:"树上只能挂在树冠高度范围内，往中间挪一挪"};
    const R=shellR(y);
    pos=[Math.cos(theta)*R,y,Math.sin(theta)*R]; // 壳面吸附朝外，叶外可见 R-023/R-041
  }else if(zone==="ground"){
    if(!isNum(x)||!isNum(z)) return {error:"位置数据不对"};
    const r=Math.hypot(x,z);
    if(r<GROUND_R[0]) return {error:"太靠近树了，放到树外一圈雪地上"};
    if(r>GROUND_R[1]) return {error:"超出指定雪地区，往树边收一点"};
    for(const f of FORBIDDEN) if(Math.hypot(x-f[0],z-f[1])<f[2]+radius*0.6)
      return {error:"这里是"+f[3]+"的位置，不能放，换个地方"};
    if(distToTrack(x,z)<1.7) return {error:"这里是雪橇的路，不能放，换个地方"};
    pos=[x,groundH(x,z)+baseR*scale*0.82,z]; // 贴地不浮空 R-023
  }else return {error:"摆放区域不对"};
  // 与已有挂件包围体查距（R-041）；先到先得，后到提示换位（R-043）
  for(const p of st.placements){
    if(p.id===excludeId) continue;
    const d=Math.hypot(pos[0]-p.pos[0],pos[1]-p.pos[1],pos[2]-p.pos[2]);
    if(d<radius+p.radius+0.06) return {error:"和已有挂件重叠了，换个位置"};
  }
  return {pos,radius};
}

function voteCounts(st,targetId){
  let up=0,down=0; const v=st.votes[targetId]||{};
  for(const k in v){ if(v[k].dir>0)up++; else if(v[k].dir<0)down++; }
  return {up,down};
}
// R-083 v0.4 差评≥4 且多于点赞直接删除、不做隐藏（没那么多空间），释放名额与空间，不可恢复
function applyAutoDelete(st,item){
  const {up,down}=voteCounts(st,item.id);
  let deleted=false;
  if(down>=4 && down>up){
    if(st.placements.includes(item)) st.placements=st.placements.filter(x=>x.id!==item.id);
    else item.deleted=true;
    delete st.votes[item.id];
    st.reports.forEach(r=>{ if(r.targetId===item.id) r.done=true; });
    deleted=true;
  }
  return {up,down,deleted};
}
function myCounts(st,token){
  return {
    placements: st.placements.filter(p=>p.token===token).length,
    messages: st.messages.filter(m=>m.token===token).length
            + st.placements.filter(p=>p.token===token&&p.blessing).length, // R-090 合计
    designs: st.designs.filter(d=>d.token===token&&!d.deleted).length,
    schemes: st.schemes.filter(s=>s.token===token&&!s.deleted).length,
  };
}
function publicDesign(d,st){ const {up,down}=voteCounts(st,d.id);
  return {id:d.id,name:d.name,nick:d.nick,blessing:d.blessing,recipe:d.recipe,perm:d.perm,
          lineage:d.lineage||[],forkOf:d.forkOf||null,createdAt:d.createdAt,up,down,preset:!!d.preset}; }
function publicPlacement(p,st){ const {up,down}=voteCounts(st,p.id);
  return {id:p.id,designId:p.designId,schemeId:p.schemeId||null,zone:p.zone,pos:p.pos,theta:p.theta??null,
          scale:p.scale,rotY:p.rotY||0,blessing:p.blessing||"",nick:p.nick||"",createdAt:p.createdAt,up,down}; }
function publicScheme(s){ return {id:s.id,name:s.name,nick:s.nick,colors:s.colors,material:s.material,
  pattern:s.pattern,createdAt:s.createdAt,preset:!!s.preset}; }

// R-040 预设装饰（内置配方，与用户设计同一渲染路径）
const PRESET_DESIGNS=[
 {id:"preset-ball",name:"经典彩球",nick:"圣诞树",perm:"use",recipe:{v:1,fx:{loop:"swing",click:"stars"},
   parts:[{t:"ball",x:0,y:0,z:0,s:1.1,c:"#d42426",role:"main"},{t:"hat",x:0,y:0.30,z:0,s:0.5,c:"#d4af37",role:"accent"}]}},
 {id:"preset-star",name:"金色星星",nick:"圣诞树",perm:"use",recipe:{v:1,fx:{loop:"twinkle",click:"bounce"},
   parts:[{t:"star",x:0,y:0,z:0,s:1.2,c:"#ffc21f",role:"glow"}]}},
 {id:"preset-snowman",name:"小雪人",nick:"圣诞树",perm:"remix",recipe:{v:1,fx:{loop:"float",click:"blessing"},
   parts:[{t:"ball",x:0,y:-0.28,z:0,s:1.15,c:"#f4f8ff",role:"main"},{t:"ball",x:0,y:0.32,z:0,s:0.8,c:"#f4f8ff",role:"main"},
          {t:"hat",x:0,y:0.62,z:0,s:0.8,c:"#d42426",role:"sub"},{t:"scarf",x:0,y:0.08,z:0,s:0.85,c:"#d42426",role:"sub"},
          {t:"eyes",x:0,y:0.38,z:0.17,s:0.8,c:"#1a1a22",role:"accent"},{t:"nose",x:0,y:0.30,z:0.22,s:0.7,c:"#f28c28",role:"accent"}]}},
 {id:"preset-gift",name:"礼物盒",nick:"圣诞树",perm:"use",recipe:{v:1,fx:{loop:"none",click:"bounce"},
   parts:[{t:"gift",x:0,y:0,z:0,s:1.2,c:"#1f9d4d",role:"main"},{t:"bow",x:0,y:0.28,z:0,s:0.9,c:"#e63946",role:"accent"}]}},
 {id:"preset-lantern",name:"暖光灯笼",nick:"圣诞树",perm:"remix",recipe:{v:1,fx:{loop:"swing",click:"stars"},
   parts:[{t:"lantern",x:0,y:0,z:0,s:1.1,c:"#ffb84d",role:"glow"},{t:"hat",x:0,y:0.34,z:0,s:0.7,c:"#8a4b1f",role:"sub"}]}},
 {id:"preset-wreath",name:"花环",nick:"圣诞树",perm:"remix",recipe:{v:1,fx:{loop:"none",click:"blessing"},
   parts:[{t:"wreath",x:0,y:0,z:0,s:1.2,c:"#1e6b34",role:"main"},{t:"bow",x:0,y:-0.30,z:0.06,s:0.9,c:"#d42426",role:"accent"},
          {t:"ball",x:0.24,y:0.16,z:0.05,s:0.42,c:"#d42426",role:"sub"},{t:"ball",x:-0.24,y:0.16,z:0.05,s:0.42,c:"#ffc21f",role:"glow"}]}},
];
// R-062 预设主题色
const PRESET_SCHEMES=[
 {id:"scheme-classic",name:"经典红金",nick:"圣诞树",colors:{main:"#d42426",sub:"#1e6b34",accent:"#d4af37",glow:"#ffc46b"},material:"metal",pattern:"none",preset:true},
 {id:"scheme-ice",name:"冰蓝银白",nick:"圣诞树",colors:{main:"#7fc4ff",sub:"#e8edf5",accent:"#2456e0",glow:"#bfe8ff"},material:"glass",pattern:"dots",preset:true},
 {id:"scheme-candy",name:"糖果粉",nick:"圣诞树",colors:{main:"#ff8fb5",sub:"#fff0f5",accent:"#e75480",glow:"#ffd1e3"},material:"matte",pattern:"stripes",preset:true},
 {id:"scheme-forest",name:"森林绿",nick:"圣诞树",colors:{main:"#1e6b34",sub:"#8a4b1f",accent:"#d42426",glow:"#ffe9a8"},material:"matte",pattern:"plaid",preset:true},
 {id:"scheme-warm",name:"暖冬橙",nick:"圣诞树",colors:{main:"#f28c28",sub:"#8a4b1f",accent:"#ffc21f",glow:"#ffb84d"},material:"snow",pattern:"none",preset:true},
];

export default {
  async fetch(req, env){
    const url=new URL(req.url); const path=url.pathname;
    if(!path.startsWith("/api/")) return env.ASSETS.fetch(req);
    const ip=req.headers.get("CF-Connecting-IP")||"local";
    const ipHash=(await sha256hex("ip:"+ip)).slice(0,16); // R-104 只存哈希
    try{
      const st=await loadState(env);
      const body=req.method==="POST"?await req.json().catch(()=>({})):{};
      const token=cleanStr(body.token||url.searchParams.get("token")||"",64);
      const needToken=()=>{ if(!/^[A-Za-z0-9_-]{8,64}$/.test(token)) return err("身份令牌不对，刷新页面再试",401);
        if(st.bannedTokens.includes(token)||st.bannedIps.includes(ipHash)) return err("这个身份已被管理员停用",403);
        return null; };
      // R-111 幂等：同 idem 重复提交返回原结果
      const idemKey=body.idem?token+":"+cleanStr(body.idem,64):null;
      if(idemKey&&st.idem[idemKey]) return json({ok:true,idempotent:true,...st.idem[idemKey]});
      const remember=(obj)=>{ if(idemKey){ st.idem[idemKey]=obj;
        const ks=Object.keys(st.idem); if(ks.length>500) delete st.idem[ks[0]]; } };

      // ---- 读状态（R-055 共享库搜索/排序/分页）----
      if(path==="/api/state"&&req.method==="GET"){
        const q=(url.searchParams.get("q")||"").toLowerCase();
        const sort=url.searchParams.get("sort")||"new";
        const page=Math.max(0,parseInt(url.searchParams.get("page")||"0",10)||0);
        const per=12;
        let designs=[...PRESET_DESIGNS.map(d=>({...d,createdAt:0,preset:true,blessing:""})),
                     ...st.designs.filter(d=>!d.deleted)]
          .map(d=>publicDesign(d,st));
        if(q) designs=designs.filter(d=>d.name.toLowerCase().includes(q)||d.nick.toLowerCase().includes(q));
        designs.sort(sort==="likes"?(a,b)=>b.up-a.up||b.createdAt-a.createdAt:(a,b)=>b.createdAt-a.createdAt);
        const total=designs.length;
        const myVotes={};
        if(token) for(const tid in st.votes){ const v=st.votes[tid][ipHash];
          if(v&&v.token===token) myVotes[tid]=v.dir; }
        return json({ok:true,
          designs:designs.slice(page*per,page*per+per),designTotal:total,page,per,
          schemes:[...PRESET_SCHEMES.map(publicScheme),...st.schemes.filter(s=>!s.deleted).map(publicScheme)],
          placements:st.placements.map(p=>publicPlacement(p,st)),
          messages:st.messages.slice(-50).map(m=>({id:m.id,text:m.text,nick:m.nick,createdAt:m.createdAt})),
          my:token?{...myCounts(st,token),
            placementIds:st.placements.filter(p=>p.token===token).map(p=>p.id),
            designIds:st.designs.filter(d=>d.token===token&&!d.deleted).map(d=>d.id),
            schemeIds:st.schemes.filter(s=>s.token===token&&!s.deleted).map(s=>s.id),
            messageIds:st.messages.filter(m=>m.token===token).map(m=>m.id)}:null,
          myVotes, limits:LIMITS});
      }

      // ---- R-053 搭建提交：直接公开进共享库（R-080 无人工审核）----
      if(path==="/api/design"&&req.method==="POST"){
        const bad=needToken(); if(bad)return bad;
        if(!(await rateLimit(env,"write",ipHash,20))) return err("提交太频繁了，歇一分钟再试",429); // R-092
        const raw=JSON.stringify(body.recipe||{});
        if(enc.encode(raw).length>LIMITS.recipeBytes) return err("配方数据太大了",413); // R-092 ≤16KB
        const name=cleanStr(body.name,40), nick=cleanStr(body.nick,30)||("游客"+token.slice(0,4)), // R-053 昵称可选
              blessing=cleanStr(body.blessing,60);
        const te=validateTextFields({name,nick,blessing},true); if(te)return err(te);
        const re=validateRecipe(body.recipe); if(re)return err(re);
        const mine=myCounts(st,token);
        if(mine.designs>=LIMITS.myDesigns) return err("你保留的装饰已满 10 件，删一件旧的再提交"); // R-090
        const hash=await sha256hex(recipeHashInput(body.recipe));
        if(st.designs.some(d=>!d.deleted&&d.hash===hash)) return err("共享库里已经有件一模一样的了，改一改再提交"); // R-092 判重
        let lineage=[],forkOf=null;
        if(body.forkOf){ // R-054 改一版署名链+权限
          const src=st.designs.find(d=>d.id===body.forkOf&&!d.deleted)
                 ||PRESET_DESIGNS.find(d=>d.id===body.forkOf);
          if(!src) return err("原作找不到了");
          if(src.perm!=="remix") return err("原作者设了只能用、不能改版");
          forkOf=src.id; lineage=[...(src.lineage||[]),src.nick];
        }
        const d={id:uid(),token,name,nick,blessing,recipe:body.recipe,hash,
                 perm:body.perm==="use"?"use":"remix", // R-054 默认可改版
                 forkOf,lineage,createdAt:Date.now(),deleted:false};
        st.designs.push(d); remember({design:publicDesign(d,st)});
        await saveState(env,st);
        return json({ok:true,design:publicDesign(d,st)});
      }

      // ---- R-061 配色方案保存共享 ----
      if(path==="/api/scheme"&&req.method==="POST"){
        const bad=needToken(); if(bad)return bad;
        if(!(await rateLimit(env,"write",ipHash,20))) return err("提交太频繁了，歇一分钟再试",429);
        const name=cleanStr(body.name,40), nick=cleanStr(body.nick,30)||("游客"+token.slice(0,4));
        const te=validateTextFields({name,nick,blessing:""},true); if(te)return err(te);
        const colors={};
        for(const role of ROLES){ const c=body.colors?.[role];
          if(!/^#[0-9a-fA-F]{6}$/.test(c||"")) return err("配色不完整，四种颜色都要选"); colors[role]=c; }
        if(!MATERIALS.includes(body.material)) return err("材质选项不对");
        if(!PATTERNS.includes(body.pattern)) return err("图案选项不对");
        if(myCounts(st,token).schemes>=LIMITS.mySchemes) return err("你的配色方案已满 5 套，删一套旧的再保存"); // R-090
        const s={id:uid(),token,name,nick,colors,material:body.material,pattern:body.pattern,
                 createdAt:Date.now(),deleted:false};
        st.schemes.push(s); remember({scheme:publicScheme(s)});
        await saveState(env,st);
        return json({ok:true,scheme:publicScheme(s)});
      }

      // ---- R-040 摆放（含 R-041 防干涉/R-043 后台复查/R-090/R-091 限额）----
      if(path==="/api/place"&&req.method==="POST"){
        const bad=needToken(); if(bad)return bad;
        if(!(await rateLimit(env,"place",ipHash,10))) return err("摆放太频繁了，歇一分钟再试",429);
        const design=st.designs.find(d=>d.id===body.designId&&!d.deleted)
                  ||PRESET_DESIGNS.find(d=>d.id===body.designId);
        if(!design) return err("这件装饰找不到了，刷新看看");
        const scheme=body.schemeId?(st.schemes.find(s=>s.id===body.schemeId&&!s.deleted)
                  ||PRESET_SCHEMES.find(s=>s.id===body.schemeId)):null;
        if(body.schemeId&&!scheme) return err("这套配色找不到了");
        const scale=clamp(isNum(body.scale)?body.scale:1,0.5,2.6);
        const blessing=cleanStr(body.blessing,60), nick=cleanStr(body.nick,30);
        const te=validateTextFields({name:"x",nick,blessing},false); if(te)return err(te);
        const mine=myCounts(st,token);
        if(mine.placements>=LIMITS.myPlacements) return err("你已经挂了 3 件，撤下一件才能再挂"); // R-090
        if(blessing&&mine.messages>=LIMITS.myMessages) return err("你的祝福留言已满 3 条，去掉祝福或删一条旧留言"); // R-090
        const vis=st.placements;
        if(body.zone==="tree"&&vis.filter(p=>p.zone==="tree").length>=LIMITS.treeTotal)
          return err("树上已经挂满了，等有人撤下再挂"); // R-091
        if(body.zone==="ground"&&vis.filter(p=>p.zone==="ground").length>=LIMITS.groundTotal)
          return err("雪地区已经放满了，等有人撤下再放");
        const partsNow=vis.reduce((n,p)=>{const dd=st.designs.find(d=>d.id===p.designId)
          ||PRESET_DESIGNS.find(d=>d.id===p.designId); return n+(dd?dd.recipe.parts.length:0);},0);
        if(partsNow+design.recipe.parts.length>LIMITS.partsTotal) return err("全场装饰零件已满，暂时不能再挂");
        const isGlow=design.recipe.parts.some(p=>p.role==="glow")||(design.recipe.fx?.loop==="twinkle");
        const isAnim=(design.recipe.fx?.loop||"none")!=="none";
        if(isGlow&&vis.filter(p=>p.glow).length>=LIMITS.glowTotal) return err("发光装饰已满，换件不发光的");
        if(isAnim&&vis.filter(p=>p.anim).length>=LIMITS.animTotal) return err("会动的装饰已满，换件安静的");
        const g=placementGeom(st,design,body.zone,body.theta,body.y,body.x,body.z,scale,null);
        if(g.error) return err(g.error);
        const p={id:uid(),token,designId:design.id,schemeId:scheme?scheme.id:null,zone:body.zone,
                 pos:g.pos,radius:g.radius,theta:body.zone==="tree"?body.theta:null,
                 scale,rotY:clamp(isNum(body.rotY)?body.rotY:0,-Math.PI,Math.PI),
                 blessing,nick:nick||design.nick,glow:isGlow,anim:isAnim,
                 createdAt:Date.now()};
        st.placements.push(p); remember({placement:publicPlacement(p,st)});
        await saveState(env,st);
        return json({ok:true,placement:publicPlacement(p,st)});
      }

      // ---- R-044 移动/撤下自己的挂件 ----
      if(path==="/api/place/move"&&req.method==="POST"){
        const bad=needToken(); if(bad)return bad;
        const p=st.placements.find(x=>x.id===body.id);
        if(!p) return err("挂件找不到了");
        if(p.token!==token) return err("只能移动自己的挂件",403); // R-044/R-085
        const design=st.designs.find(d=>d.id===p.designId)||PRESET_DESIGNS.find(d=>d.id===p.designId);
        if(!design) return err("这件装饰找不到了");
        const scale=clamp(isNum(body.scale)?body.scale:p.scale,0.5,2.6);
        const g=placementGeom(st,design,body.zone,body.theta,body.y,body.x,body.z,scale,p.id);
        if(g.error) return err(g.error);
        Object.assign(p,{zone:body.zone,pos:g.pos,radius:g.radius,scale,
          theta:body.zone==="tree"?body.theta:null,
          rotY:clamp(isNum(body.rotY)?body.rotY:p.rotY,-Math.PI,Math.PI)});
        await saveState(env,st);
        return json({ok:true,placement:publicPlacement(p,st)});
      }
      if(path==="/api/place/remove"&&req.method==="POST"){
        const bad=needToken(); if(bad)return bad;
        const i=st.placements.findIndex(x=>x.id===body.id);
        if(i<0) return err("挂件找不到了");
        if(st.placements[i].token!==token) return err("只能撤下自己的挂件",403); // R-085
        st.placements.splice(i,1); // R-085 只删摆放，不删共享库设计
        await saveState(env,st);
        return json({ok:true});
      }

      // ---- R-081/R-090 独立祝福留言 ----
      if(path==="/api/message"&&req.method==="POST"){
        const bad=needToken(); if(bad)return bad;
        if(!(await rateLimit(env,"write",ipHash,20))) return err("留言太频繁了，歇一分钟再试",429);
        const text=cleanStr(body.text,60), nick=cleanStr(body.nick,30)||("游客"+token.slice(0,4));
        if(!text) return err("写点祝福再发");
        const te=validateTextFields({name:"x",nick,blessing:text},false); if(te)return err(te);
        if(myCounts(st,token).messages>=LIMITS.myMessages) return err("你的祝福留言已满 3 条，删一条旧的再发");
        const m={id:uid(),token,text,nick,createdAt:Date.now()};
        st.messages.push(m); remember({message:{id:m.id,text:m.text,nick:m.nick,createdAt:m.createdAt}});
        await saveState(env,st);
        return json({ok:true,message:{id:m.id,text:m.text,nick:m.nick,createdAt:m.createdAt}});
      }

      // ---- R-085 作者删自己的设计/配色/留言 ----
      if(path==="/api/delete-mine"&&req.method==="POST"){
        const bad=needToken(); if(bad)return bad;
        const kind=body.kind;
        const list=kind==="design"?st.designs:kind==="scheme"?st.schemes:kind==="message"?st.messages:null;
        if(!list) return err("类型不对");
        const item=list.find(x=>x.id===body.id);
        if(!item) return err("找不到了");
        if(item.token!==token) return err("只能删自己的",403);
        if(kind==="message") st.messages=st.messages.filter(x=>x.id!==body.id);
        else item.deleted=true; // R-101 已发布版本不可变：下架标记，不改配方
        await saveState(env,st);
        return json({ok:true});
      }

      // ---- R-082 点赞/差评：次数不限、同一件一票可改、同 IP 集群只计一票 ----
      if(path==="/api/vote"&&req.method==="POST"){
        const bad=needToken(); if(bad)return bad;
        if(!(await rateLimit(env,"vote",ipHash,60))) return err("投票太频繁了，歇一分钟再试",429);
        const dir=body.dir===1?1:body.dir===-1?-1:0;
        if(!dir) return err("投票方向不对");
        const item=st.placements.find(p=>p.id===body.id)||st.designs.find(d=>d.id===body.id&&!d.deleted);
        if(!item) return err("这件找不到了");
        st.votes[item.id]=st.votes[item.id]||{};
        const prev=st.votes[item.id][ipHash];
        if(prev&&prev.dir===dir) delete st.votes[item.id][ipHash]; // 再点一次取消
        else st.votes[item.id][ipHash]={dir,token,at:Date.now()};  // 改票覆盖，IP 集群一票
        const {up,down,deleted}=applyAutoDelete(st,item); // R-083 v0.4 直接删除
        await saveState(env,st);
        return json({ok:true,up,down,deleted,
                     myDir:(st.votes[item.id]||{})[ipHash]?.dir||0});
      }

      // ---- R-084 举报（不直接删，进管理员清单）----
      if(path==="/api/report"&&req.method==="POST"){
        const bad=needToken(); if(bad)return bad;
        if(!(await rateLimit(env,"write",ipHash,20))) return err("举报太频繁了，歇一分钟再试",429);
        if(!["乱放","违规内容","刷屏"].includes(body.reason)) return err("选一个举报原因");
        const item=st.placements.find(p=>p.id===body.id)||st.designs.find(d=>d.id===body.id)
                ||st.messages.find(m=>m.id===body.id);
        if(!item) return err("这件找不到了");
        st.reports.push({id:uid(),targetId:item.id,reason:body.reason,token,ipHash,at:Date.now(),done:false});
        await saveState(env,st);
        return json({ok:true,msg:"已收到举报，管理员会事后处理"});
      }

      // ---- R-086 v0.6 管理员绑定用户本人手机：公开页无登录入口、无口令输入。
      // 一次性专属链接 ?admin_activate=<secret> 激活：服务端验哈希（env ADMIN_TOKEN_HASH，
      // secret 只存本机 .admin_token 与用户手机，不进仓库/聊天），激活后发管理员会话，
      // 手机浏览器记住；激活链接用一次即失效。普通访客无此功能。 ----
      if(path==="/api/admin/activate"&&req.method==="POST"){
        if(st.adminActivated) return err("激活链接已用过，不能重复激活",403);
        const given=String(body.secret||"");
        if(!env.ADMIN_TOKEN_HASH||(await sha256hex(given))!==env.ADMIN_TOKEN_HASH)
          return err("激活链接不对",401);
        const session=crypto.randomUUID().replace(/-/g,"")+crypto.randomUUID().replace(/-/g,"");
        st.adminActivated=true;
        st.adminSessions=st.adminSessions||[];
        st.adminSessions.push({hash:await sha256hex(session),at:Date.now(),
                               exp:Date.now()+180*24*3600*1000});
        st.adminLog.push({at:Date.now(),action:"activate",detail:"管理员手机激活"});
        await saveState(env,st);
        return json({ok:true,session,msg:"管理员身份已绑定这台手机浏览器"});
      }
      if(path.startsWith("/api/admin/")){
        const sess=req.headers.get("x-admin-session")||"";
        const sessHash=sess?await sha256hex(sess):"";
        const okSess=(st.adminSessions||[]).some(x=>x.hash===sessHash&&x.exp>Date.now());
        if(!okSess) return err("没有管理员身份",401);
        const log=(action,detail)=>{ st.adminLog.push({at:Date.now(),action,detail});
          if(st.adminLog.length>200) st.adminLog=st.adminLog.slice(-200); };
        if(path==="/api/admin/list"&&req.method==="GET"){
          const brief=(arr,kind)=>arr.map(x=>({kind,id:x.id,name:x.name||x.text||x.designId||"",
            nick:x.nick||"",deleted:!!x.deleted,token:x.token,
            ...voteCounts(st,x.id),createdAt:x.createdAt}));
          return json({ok:true,
            placements:brief(st.placements,"placement"),designs:brief(st.designs,"design"),
            messages:brief(st.messages,"message"),schemes:brief(st.schemes,"scheme"),
            reports:st.reports.filter(r=>!r.done),log:st.adminLog.slice(-50),
            bannedTokens:st.bannedTokens,bannedIps:st.bannedIps});
        }
        if(path==="/api/admin/action"&&req.method==="POST"){
          const {action,kind,id}=body;
          if(action==="reset"){ // R-103 试点数据可重置，管理员操作留日志（保留管理员绑定）
            const keepLog=st.adminLog,keepSess=st.adminSessions,keepAct=st.adminActivated;
            Object.assign(st,{designs:[],schemes:[],placements:[],messages:[],votes:{},reports:[],idem:{}});
            st.adminLog=keepLog; st.adminSessions=keepSess; st.adminActivated=keepAct;
            log("reset","试点数据重置");
            await saveState(env,st); return json({ok:true,msg:"试点数据已重置"});
          }
          if(action==="reset-activation"){ // 换手机时由现管理员放行重新激活，并撤销全部旧会话
            st.adminActivated=false; st.adminSessions=[];
            log("reset-activation","放行重新激活，旧会话已撤销");
            await saveState(env,st); return json({ok:true,msg:"已放行重新激活"});
          }
          if(action==="ban-token"||action==="ban-ip"){
            const list=action==="ban-token"?st.bannedTokens:st.bannedIps;
            if(body.value&&!list.includes(body.value)) list.push(body.value);
            log(action,String(body.value||"").slice(0,20));
            await saveState(env,st); return json({ok:true});
          }
          const list=kind==="placement"?st.placements:kind==="design"?st.designs
                    :kind==="message"?st.messages:kind==="scheme"?st.schemes:null;
          if(!list) return err("类型不对");
          const item=list.find(x=>x.id===id);
          if(!item) return err("找不到了");
          if(action==="delete"){ // R-085 管理员可删任何不合理的
            if(kind==="placement") st.placements=st.placements.filter(x=>x.id!==id);
            else if(kind==="message") st.messages=st.messages.filter(x=>x.id!==id);
            else item.deleted=true;
            st.reports.forEach(r=>{ if(r.targetId===id) r.done=true; });
          }else return err("动作不对");
          log(action,kind+":"+id);
          await saveState(env,st);
          return json({ok:true});
        }
        return err("管理员接口不对",404);
      }

      return err("接口不存在",404);
    }catch(e){
      return err("服务器出错了，稍后再试（"+String(e&&e.message||e).slice(0,80)+"）",500); // R-110
    }
  }
};
