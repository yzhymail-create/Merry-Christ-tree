// 验收测试（规格第12章）：本地 mock KV 跑 _worker.js，可模拟多 IP。
// 覆盖 R-120 干涉三试 / R-121 绕过试 / R-123 全链试 / R-124 滥用试。
import worker from "../site/_worker.js";
import crypto from "node:crypto";

const store = new Map();
const env = {
  DB: { get: async k => store.get(k) ?? null,
        put: async (k,v) => { store.set(k,v); },
        delete: async k => { store.delete(k); } },
  ASSETS: { fetch: async () => new Response("static") },
  ADMIN_TOKEN_HASH: crypto.createHash("sha256").update("test-admin-secret").digest("hex"),
};
let pass=0, fail=0; const fails=[];
function check(name, cond, extra=""){ if(cond){pass++;console.log("PASS",name);}
  else {fail++;fails.push(name);console.log("FAIL",name,extra);} }
async function call(path, body, ip="1.1.1.1", headers={}){
  const req = new Request("https://x.test"+path, { method: body?"POST":"GET",
    headers: {"Content-Type":"application/json","CF-Connecting-IP":ip,...headers},
    body: body?JSON.stringify(body):undefined });
  const res = await worker.fetch(req, env);
  return { status: res.status, data: await res.json().catch(()=>({})) };
}
const recipe = (c="#d42426") => ({v:1,fx:{loop:"swing",click:"stars"},parts:[
  {t:"ball",x:0,y:-0.28,z:0,s:1.15,c:"#f4f8ff",role:"main"},
  {t:"ball",x:0,y:0.32,z:0,s:0.8,c:"#f4f8ff",role:"main"},
  {t:"hat",x:0,y:0.62,z:0,s:0.8,c,role:"sub"},
  {t:"eyes",x:0,y:0.38,z:0.17,s:0.8,c:"#1a1a22",role:"accent"},
  {t:"nose",x:0,y:0.30,z:0.22,s:0.7,c:"#f28c28",role:"accent"}]});

// R-123 全链：搭建→直接公开
let r = await call("/api/design",{token:"userA_0001",name:"测试雪人",nick:"阿测",blessing:"平安喜乐",
  perm:"remix",recipe:recipe(),idem:"d1"});
check("R-123 搭建提交直接公开", r.data.ok && r.data.design.name==="测试雪人", JSON.stringify(r.data));
const designId = r.data.design.id;
r = await call("/api/design",{token:"userA_0001",name:"测试雪人",nick:"阿测",recipe:recipe(),idem:"d1"});
check("R-111 幂等重复提交不重复", r.data.ok && r.data.idempotent===true);
r = await call("/api/state?token=userB_0002");
check("R-123 共享库可见+预设", r.data.designs.some(d=>d.id===designId) && r.data.designs.some(d=>d.preset));
check("R-062 预设主题5套", r.data.schemes.filter(s=>s.preset).length===5);

// R-123 他人摆放 + 配色套用
r = await call("/api/place",{token:"userB_0002",designId,schemeId:"scheme-ice",zone:"tree",
  theta:0.68,y:3.6,scale:1,rotY:0,blessing:"挂上啦",nick:"小乙",idem:"p1"},"2.2.2.2");
check("R-123 他人摆放+配色", r.data.ok && r.data.placement.schemeId==="scheme-ice", JSON.stringify(r.data));
const placeId = r.data.placement.id;

// R-120 干涉三试
r = await call("/api/place",{token:"userC_0003",designId:"preset-ball",zone:"tree",theta:0.68,y:3.6,scale:1},"3.3.3.3");
check("R-120a 往已有挂件上放被拦", !r.data.ok && /重叠/.test(r.data.error), r.data.error);
r = await call("/api/place",{token:"userC_0003",designId:"preset-ball",zone:"tree",theta:0.68,y:0.8,scale:1},"3.3.3.3");
check("R-120b 往树叶里/树冠外塞被拦", !r.data.ok, r.data.error);
r = await call("/api/place",{token:"userC_0003",designId:"preset-ball",zone:"ground",x:4.45,z:-11.85,scale:1},"3.3.3.3");
check("R-120c 往雪橇上放被拦", !r.data.ok && /雪橇|超出/.test(r.data.error), r.data.error);
r = await call("/api/place",{token:"userC_0003",designId:"preset-ball",zone:"ground",x:5.15,z:-0.15,scale:1},"3.3.3.3");
check("R-041 往孩子位置放被拦", !r.data.ok && /孩子/.test(r.data.error), r.data.error);

// R-121 绕过试
r = await call("/api/place",{token:"userC_0003",designId:"preset-ball",zone:"tree",theta:0,y:99,scale:1},"3.3.3.3");
check("R-121 非法坐标后台退回", !r.data.ok);
r = await call("/api/design",{token:"userC_0003",name:"超零件",recipe:{v:1,fx:{loop:"none",click:"none"},
  parts:Array.from({length:13},(_,i)=>({t:"ball",x:i*0.05,y:0,z:0,s:0.5,c:"#d42426",role:"main"}))}},"3.3.3.3");
check("R-121 超12零件退回", !r.data.ok && /12/.test(r.data.error), r.data.error);
r = await call("/api/design",{token:"userC_0003",name:"脚本",recipe:{v:1,fx:{loop:"eval",click:"none"},
  parts:[{t:"ball",x:0,y:0,z:0,s:1,c:"#d42426",role:"main"}]}},"3.3.3.3");
check("R-071 自定义事件退回", !r.data.ok);

// R-090 限额：挂满3件第4件拒
for (let i=0;i<2;i++)
  await call("/api/place",{token:"userB_0002",designId:"preset-star",zone:"tree",theta:2+i*1.5,y:4.5,scale:0.8},"2.2.2.2");
r = await call("/api/place",{token:"userB_0002",designId:"preset-star",zone:"tree",theta:5.5,y:4.5,scale:0.8},"2.2.2.2");
check("R-090 第4件挂件被拒", !r.data.ok && /3 件/.test(r.data.error), r.data.error);
// 祝福限额3
for (let i=0;i<3;i++) await call("/api/message",{token:"userD_0004",text:"祝福"+i,nick:"丁"},"4.4.4.4");
r = await call("/api/message",{token:"userD_0004",text:"第四条",nick:"丁"},"4.4.4.4");
check("R-090 第4条祝福被拒", !r.data.ok, r.data.error);

// R-124 滥用：敏感词
r = await call("/api/design",{token:"userE_0005",name:"傻逼雪人",recipe:recipe("#2456e0")},"5.5.5.5");
check("R-124 违规名称被拦", !r.data.ok && /不合适/.test(r.data.error), r.data.error);
r = await call("/api/message",{token:"userE_0005",text:"加微信刷单赚钱",nick:"戊"},"5.5.5.5");
check("R-124 违规祝福被拦", !r.data.ok);
// 相同配方判重 R-092
r = await call("/api/design",{token:"userE_0005",name:"抄雪人",recipe:recipe()},"5.5.5.5");
check("R-092 相同配方判重", !r.data.ok && /一模一样/.test(r.data.error), r.data.error);

// R-054 改一版署名链
const forkRecipe = recipe("#1e6b34");
r = await call("/api/design",{token:"userF_0006",name:"绿帽雪人",nick:"小己",forkOf:designId,recipe:forkRecipe},"6.6.6.6");
check("R-054 改版保留署名链", r.data.ok && r.data.design.lineage.includes("阿测"), JSON.stringify(r.data.design?.lineage));
r = await call("/api/design",{token:"userF_0006",name:"改预设球",nick:"小己",forkOf:"preset-ball",
  recipe:recipe("#8338ec")},"6.6.6.6");
check("R-054 只能用权限不可改版", !r.data.ok && /只能用/.test(r.data.error), r.data.error);

// R-082/R-083 投票：同IP一票、改票、差评≥4且多于赞直接删除
r = await call("/api/vote",{token:"voter1_001",id:placeId,dir:1},"10.0.0.1");
check("R-082 点赞", r.data.ok && r.data.up===1);
r = await call("/api/vote",{token:"voterX_999",id:placeId,dir:1},"10.0.0.1");
check("R-082 同IP集群只计一票", r.data.ok && r.data.up===0, JSON.stringify(r.data)); // 同IP再点=取消
await call("/api/vote",{token:"voter1_001",id:placeId,dir:1},"10.0.0.1");
for (let i=2;i<=5;i++)
  r = await call("/api/vote",{token:"voter"+i+"_00"+i,id:placeId,dir:-1},"10.0.0."+i);
check("R-083 差评4>赞1直接删除", r.data.ok && r.data.deleted===true, JSON.stringify(r.data));
r = await call("/api/state?token=userB_0002");
check("R-083 删除后不在场景且名额释放", !r.data.placements.some(p=>p.id===placeId) && r.data.my.placements===2);

// R-084 举报 + R-086 管理员激活/删除/封禁/重置
r = await call("/api/report",{token:"userG_0007",id:designId,reason:"违规内容"},"7.7.7.7");
check("R-084 举报受理不直接删", r.data.ok);
r = await call("/api/admin/list",null,"7.7.7.7");
check("R-086 无管理员身份进不去", r.status===401);
r = await call("/api/admin/activate",{secret:"wrong"},"8.8.8.8");
check("R-086 错激活链接拒绝", r.status===401);
r = await call("/api/admin/activate",{secret:"test-admin-secret"},"8.8.8.8");
check("R-086 一次性链接激活", r.data.ok && !!r.data.session);
const sess = r.data.session;
r = await call("/api/admin/activate",{secret:"test-admin-secret"},"9.9.9.9");
check("R-086 激活链接用一次失效", r.status===403);
r = await call("/api/admin/list",null,"8.8.8.8",{"x-admin-session":sess});
check("R-086 管理员看举报清单", r.data.ok && r.data.reports.length===1);
r = await call("/api/admin/action",{action:"delete",kind:"design",id:designId},"8.8.8.8",{"x-admin-session":sess});
check("R-085 管理员删设计", r.data.ok);
r = await call("/api/admin/action",{action:"ban-token",value:"userE_0005"},"8.8.8.8",{"x-admin-session":sess});
r = await call("/api/message",{token:"userE_0005",text:"还想发",nick:"戊"},"5.5.5.5");
check("R-086 封令牌生效", r.status===403, JSON.stringify(r.data));
// R-044/R-085 他人不能撤挂件
r = await call("/api/state?token=userB_0002");
const otherPlace = r.data.placements[0];
r = await call("/api/place/remove",{token:"userH_0008",id:otherPlace.id},"11.0.0.1");
check("R-085 他人无删除权", r.status===403);
r = await call("/api/admin/action",{action:"reset"},"8.8.8.8",{"x-admin-session":sess});
check("R-103 管理员重置", r.data.ok);
r = await call("/api/state");
check("R-103 重置后只剩预设", r.data.placements.length===0 && r.data.designs.every(d=>d.preset));
// 限流 R-092：同IP刷提交
let limited=false;
for (let i=0;i<25;i++){
  const rr = await call("/api/message",{token:"spam_"+i+"_x",text:"刷"+i,nick:"刷"},"12.0.0.1");
  if (rr.status===429) { limited=true; break; }
}
check("R-092/R-124 刷提交限流", limited);

console.log(`\n== ${pass} pass, ${fail} fail ==`);
if (fails.length) console.log("FAILURES:", fails.join(" | "));
process.exit(fail?1:0);
