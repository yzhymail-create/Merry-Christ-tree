/* 圣诞树共创试点前端。需求依据 docs/需求规格说明书.md v0.6，功能标注 R-xxx（R-002）。
   R-012 受约束创造：零件+参数配方，页面按配方重建，不运行用户代码。
   R-102 前端校验只作体验，后台 _worker.js 复查为准。 */
(function(){
"use strict";
var $=function(id){return document.getElementById(id);};
var clamp=function(v,a,b){return Math.max(a,Math.min(b,v));};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){
  return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});};

/* R-031 浏览器自动令牌（用户无感）；清浏览器数据会换身份，交付说明明示 */
var token=localStorage.getItem("cc_token");
if(!token){ token="u"+Math.random().toString(36).slice(2,10)+Date.now().toString(36);
  localStorage.setItem("cc_token",token); }
var myNick=localStorage.getItem("cc_nick")||"";
/* R-086 v0.6 管理员绑定本人手机：无登录入口；一次性链接激活后本浏览器记住 */
var adminSession=localStorage.getItem("cc_admin")||"";
function adminApi(path,body){
  var opt={method:body?"POST":"GET",headers:{"x-admin-session":adminSession}};
  if(body){opt.headers["Content-Type"]="application/json";opt.body=JSON.stringify(body);}
  return fetch(path,opt).then(function(r){return r.json();}).then(function(d){
    if(!d.ok) throw new Error(d.error||"管理员操作失败"); return d; });
}
(function activateAdmin(){
  var m=location.search.match(/[?&]admin_activate=([^&]+)/);
  if(!m) return;
  fetch("/api/admin/activate",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({secret:decodeURIComponent(m[1])})})
  .then(function(r){return r.json();}).then(function(d){
    history.replaceState(null,"",location.pathname); // 激活后抹掉链接参数
    if(d.ok){ adminSession=d.session; localStorage.setItem("cc_admin",d.session);
      alert("管理员身份已绑定这台手机。点右下角装扮入口，面板里多一页「管理」。"); }
    else alert(d.error||"激活失败");
  }).catch(function(){ alert("激活失败，网络问题，稍后再点链接"); });
})();

/* 与 _worker.js 同一份几何数值（R-041） */
var coneR=function(y){return Math.max(0.25,3.05*(1-(y-1.5)/5.9));};
var shellR=function(y){return coneR(y)+1.08;};
var TREE_Y=[1.75,6.85], GROUND_R=[4.4,8.6];
var FORBIDDEN=[[5.15,-0.15,1.5,"孩子"],[4.15,0.75,1.5,"孩子"],[5.9,4.4,1.6,"雪人"],
  [4.45,-11.85,3.4,"雪橇"],[4.50,-8.70,2.8,"驯鹿"],[-13.6,-5.3,3.6,"房子"],[6.0,15.0,3.6,"房子"],
  [12.8,-4.2,3.6,"房子"],[11.5,-15.5,3.6,"房子"],[-5.6,3.4,0.7,"路灯"],[7.6,1.6,0.7,"路灯"]];
var TRACK=[[4.45,-11.85],[4.55,-15.2],[3.90,-18.8],[2.70,-23.5],[1.10,-29.0],[-0.90,-36.0]];
function distToTrack(x,z){var b=1e9;for(var i=0;i<TRACK.length-1;i++){var a=TRACK[i],c=TRACK[i+1];
  var dx=c[0]-a[0],dz=c[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
  b=Math.min(b,Math.hypot(x-(a[0]+t*dx),z-(a[1]+t*dz)));}return b;}

/* R-051 零件目录：主体12+配件6 */
var PART_DEFS=[
 ["ball","球"],["star","星星"],["snowflake","雪花"],["bell","铃铛"],["gift","礼物盒"],["cane","拐杖糖"],
 ["pinecone","松果"],["candle","蜡烛"],["lantern","灯笼"],["stocking","圣诞袜"],["wreath","花环"],["minitree","小松树"],
 ["eyes","眼睛"],["nose","鼻子"],["bow","蝴蝶结"],["scarf","围巾"],["hat","帽子"],["plaque","文字牌"]];
var PART_NAME={}; PART_DEFS.forEach(function(p){PART_NAME[p[0]]=p[1];});
var PALETTE=["#d42426","#ffc21f","#1e6b34","#2456e0","#f4f8ff","#ff8fb5","#f28c28","#8338ec","#0e9594","#8a4b1f","#1a1a22","#d4af37"];
var LOOPS=[["none","不动"],["swing","轻轻摆动"],["spin","慢慢旋转"],["float","上下浮动"],["twinkle","闪烁"],["music","随音乐闪"]];

var state=null;            // /api/state 缓存
var designById={};
var placementsGroup=null, previewGroup=null, ghostGroup=null, ghost2Group=null;
var placedObjs={};         // placementId -> {group,basePos,fx,phase,clickFx,cooldown}
var mode="place";          // place|build|color|mine
var selDesignId=null, selSchemeId=null;
var placeCtx=null;         // {zone,theta,y,x,z,scale,rotY,valid,reason,moveId}
var build=null;            // 搭建草稿 {parts,fx,sel,undo,redo,forkOf}
var colorCtx={designId:null,scheme:{name:"",colors:{main:"#d42426",sub:"#1e6b34",accent:"#d4af37",glow:"#ffc46b"},material:"metal",pattern:"none"}};

/* ---------- API（R-110 拒绝原因直接显示；R-111 草稿本地保存） ---------- */
function api(path,body){
  var opt=body?{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(Object.assign({token:token},body))}:{method:"GET"};
  return fetch(path,opt).then(function(r){return r.json();}).then(function(d){
    if(!d.ok) throw new Error(d.error||"出错了，稍后再试"); return d; });
}
function loadState(q,sort,page){
  var qs="?token="+encodeURIComponent(token)+"&q="+encodeURIComponent(q||"")+
         "&sort="+(sort||"new")+"&page="+(page||0);
  return api("/api/state"+qs).then(function(d){ state=d;
    designById={}; d.designs.forEach(function(x){designById[x.id]=x;});
    // 摆放引用的设计可能不在当前页，逐个补进缓存（试点量小）
    return d; });
}
function msg(t,bad){ var m=$("cc-msg"); if(m){m.textContent=t||"";m.className="cc-msg"+(bad?" bad":"");}
  var st=$("cc-pstatus"); if(st&&placeCtx){st.textContent=t||"";st.className="cc-pstatus"+(bad?" bad":"");}
  if(t&&panel&&panel.hidden&&!placeCtx){ var to=$("cc-toast"); if(to){to.textContent=t;to.hidden=false;
    clearTimeout(to._t); to._t=setTimeout(function(){to.hidden=true;},2600);} } }

/* ---------- 零件几何/材质缓存（R-093 共用几何与材质） ---------- */
