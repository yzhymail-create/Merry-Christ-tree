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
var geoCache={}, matCache={};
function starGeo(R,r,depth){ var sh=new THREE.Shape();
  for(var i=0;i<10;i++){var a=Math.PI/2+i*Math.PI/5,rr=i%2?r:R;
    var x=Math.cos(a)*rr,y=Math.sin(a)*rr; if(i===0)sh.moveTo(x,y);else sh.lineTo(x,y);}
  sh.closePath(); var g=new THREE.ExtrudeGeometry(sh,{depth:depth,bevelEnabled:false}); g.center(); return g; }
function partGeo(t){
  if(geoCache[t]) return geoCache[t];
  var g;
  switch(t){
    case "ball": g=new THREE.SphereGeometry(0.22,18,14); break;
    case "star": g=starGeo(0.26,0.11,0.08); break;
    case "snowflake": g=new THREE.CylinderGeometry(0.24,0.24,0.035,6); g.rotateX(Math.PI/2); break;
    case "bell": g=new THREE.ConeGeometry(0.20,0.30,14); break;
    case "gift": g=new THREE.BoxGeometry(0.36,0.32,0.36); break;
    case "cane": { var pts=[]; for(var i=0;i<=10;i++){var a=i/10*Math.PI;
        pts.push(new THREE.Vector3(Math.cos(a)*0.13,0.28+Math.sin(a)*0.13,0));}
      pts.push(new THREE.Vector3(-0.13,-0.05,0)); pts.push(new THREE.Vector3(-0.13,-0.30,0));
      g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),24,0.055,8); break; }
    case "pinecone": g=new THREE.ConeGeometry(0.17,0.38,9); g.rotateX(Math.PI); break;
    case "candle": g=new THREE.CylinderGeometry(0.11,0.12,0.38,12); break;
    case "lantern": g=new THREE.CylinderGeometry(0.17,0.19,0.34,8); break;
    case "stocking": g=new THREE.BoxGeometry(0.20,0.42,0.10); break;
    case "wreath": g=new THREE.TorusGeometry(0.26,0.085,10,24); break;
    case "minitree": g=new THREE.ConeGeometry(0.26,0.55,10); break;
    case "eyes": g=new THREE.SphereGeometry(0.045,10,8); break;
    case "nose": g=new THREE.ConeGeometry(0.06,0.24,10); g.rotateX(Math.PI/2); break;
    case "bow": g=new THREE.ConeGeometry(0.13,0.22,4); g.rotateZ(Math.PI/2); break;
    case "scarf": g=new THREE.TorusGeometry(0.20,0.07,8,20); g.rotateX(Math.PI/2); break;
    case "hat": g=new THREE.ConeGeometry(0.20,0.36,14); break;
    case "plaque": g=new THREE.BoxGeometry(0.44,0.26,0.04); break;
    default: g=new THREE.SphereGeometry(0.2,12,10);
  }
  geoCache[t]=g; return g;
}
function patternTex(pattern,color){
  var key=pattern+color; if(matCache["tex:"+key]) return matCache["tex:"+key];
  var cv=document.createElement("canvas"); cv.width=cv.height=64; var c=cv.getContext("2d");
  c.fillStyle=color; c.fillRect(0,0,64,64); c.fillStyle="rgba(255,255,255,.85)";
  if(pattern==="stripes"){ for(var i=0;i<4;i++) c.fillRect(0,i*16,64,7); }
  else if(pattern==="dots"){ for(var y=0;y<4;y++)for(var x=0;x<4;x++){
    c.beginPath();c.arc(8+x*16,8+y*16,4,0,7);c.fill(); } }
  else if(pattern==="plaid"){ c.fillStyle="rgba(255,255,255,.45)";
    for(var j=0;j<4;j++){c.fillRect(j*16,0,6,64);c.fillRect(0,j*16,64,6);} }
  var tex=new THREE.CanvasTexture(cv); tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  matCache["tex:"+key]=tex; return tex;
}
function partMat(color,material,pattern,glow){
  var key=[color,material,pattern,glow?1:0].join("|");
  if(matCache[key]) return matCache[key];
  var m;
  if(material==="glass") m=new THREE.MeshStandardMaterial({color:color,roughness:0.08,metalness:0.1,
    transparent:true,opacity:0.55,envMapIntensity:1.4});
  else if(material==="metal") m=new THREE.MeshStandardMaterial({color:color,roughness:0.22,metalness:0.9,envMapIntensity:1.25});
  else if(material==="snow") m=new THREE.MeshStandardMaterial({color:color,roughness:0.95,metalness:0});
  else m=new THREE.MeshStandardMaterial({color:color,roughness:0.55,metalness:0.08});
  if(pattern&&pattern!=="none"){ m.map=patternTex(pattern,color); m.color=new THREE.Color("#ffffff"); }
  if(glow){ m.emissive=new THREE.Color(color); m.emissiveIntensity=0.85; } // R-072 假辉光，不加真光源
  matCache[key]=m; return m;
}
var glowTex=null;
function makeGlowSprite(color,scale){ // R-072 假辉光精灵
  if(!glowTex){ var cv=document.createElement("canvas"); cv.width=cv.height=128;
    var c=cv.getContext("2d"); var g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,"rgba(255,255,255,1)"); g.addColorStop(0.3,"rgba(255,255,255,.4)");
    g.addColorStop(1,"rgba(255,255,255,0)"); c.fillStyle=g; c.fillRect(0,0,128,128);
    glowTex=new THREE.CanvasTexture(cv); }
  var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:color,transparent:true,
    opacity:0.55,blending:THREE.AdditiveBlending,depthWrite:false}));
  sp.scale.set(scale,scale,1); return sp;
}
/* 按配方重建装饰组（R-012）；scheme 非空时按角色套色（R-061） */
function buildRecipeGroup(recipe,scheme,ghostTint){
  var grp=new THREE.Group();
  recipe.parts.forEach(function(p){
    var color=p.c, material="matte", pattern="none";
    if(scheme){ color=scheme.colors[p.role||"main"]||p.c; material=scheme.material; pattern=scheme.pattern; }
    var isGlow=(p.role==="glow");
    var mesh=new THREE.Mesh(partGeo(p.t), ghostTint
      ? new THREE.MeshBasicMaterial({color:ghostTint,transparent:true,opacity:0.55,depthWrite:false})
      : partMat(color,material,pattern,isGlow));
    mesh.position.set(p.x,p.y,p.z); mesh.scale.setScalar(p.s); mesh.rotation.y=p.ry||0;
    mesh.userData.part=p;
    if(p.t==="eyes"&&!ghostTint){ // 眼睛成对
      var e2=mesh.clone(); e2.position.x+=0.13*p.s; mesh.position.x-=0.13*p.s; grp.add(e2); }
    if(p.t==="plaque"&&p.text&&!ghostTint){ // R-081 文字牌贴字
      var cv=document.createElement("canvas"); cv.width=256; cv.height=152;
      var c=cv.getContext("2d"); c.fillStyle=color; c.fillRect(0,0,256,152);
      c.fillStyle="#fff7e0"; c.font="bold 64px sans-serif"; c.textAlign="center"; c.textBaseline="middle";
      c.fillText(p.text,128,78);
      mesh.material=new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(cv),roughness:0.6}); }
    grp.add(mesh);
    if(isGlow&&!ghostTint){ var sp=makeGlowSprite(color,0.9*p.s);
      sp.position.copy(mesh.position); grp.add(sp); }
  });
  return grp;
}
function recipeRadius(recipe){ var m=0; recipe.parts.forEach(function(p){
  m=Math.max(m,Math.hypot(p.x,p.y,p.z)+0.24*p.s); }); return m; }

/* ---------- 场景挂载与动画（R-070/R-071 上限写死） ---------- */
function ensureGroups(){
  var X=window.__xmas; if(!X||placementsGroup) return !!X;
  placementsGroup=new THREE.Group(); X.scene.add(placementsGroup);
  previewGroup=new THREE.Group(); previewGroup.visible=false; X.scene.add(previewGroup);
  return true;
}
window.__xmasAnim=function(t){
  for(var id in placedObjs){ var o=placedObjs[id], g=o.group, fx=o.fx;
    g.position.copy(o.basePos); g.rotation.z=0;
    if(fx.loop==="swing") g.rotation.z=Math.sin(t*1.6+o.phase)*0.16;          // R-071 幅度上限
    else if(fx.loop==="spin") g.rotation.y=o.baseRotY+t*0.5;                  // R-071 速度上限
    else if(fx.loop==="float") g.position.y+=Math.sin(t*1.4+o.phase)*0.07;
    else if(fx.loop==="twinkle"||fx.loop==="music"){
      var bgm=$("bgm"); var on=fx.loop==="music"&&bgm&&!bgm.paused;
      var k=0.75+0.45*Math.sin(t*(on?6.0:2.4)+o.phase);                        // R-071 频率上限
      g.traverse(function(m){ if(m.isSprite) m.material.opacity=0.55*k; }); }
    if(o.flashUntil&&performance.now()<o.flashUntil){ // 刚挂上闪几下，让用户看见挂在哪
      var fk=1+0.9*Math.abs(Math.sin(performance.now()/140)); g.rotation.z=Math.sin(performance.now()/70)*0.35;
      g.scale.setScalar((o.baseScale||1)*fk); }
    else if(o.baseScale) g.scale.setScalar(o.baseScale);
    if(o.clickT>0){ var e=(performance.now()-o.clickT)/650;
      if(e>=1){ o.clickT=0; }
      else if(fx.click==="bounce") g.position.y+=Math.sin(e*Math.PI)*0.22;
      else if(fx.click==="spin1") g.rotation.y=o.baseRotY+e*Math.PI*2; }
  }
  if(ghostGroup&&ghostGroup.visible) ghostGroup.rotation.y+=0.004;
  if(previewGroup&&previewGroup.visible){ // 预览贴在镜头前上半屏，永远看得见
    var cam=window.__xmas.camera, dir=new THREE.Vector3();
    cam.getWorldDirection(dir);
    previewGroup.position.copy(cam.position).add(dir.multiplyScalar(7));
    previewGroup.position.y+=1.6;
    previewGroup.quaternion.copy(cam.quaternion);
  }
};
/* R-070 点击冒星 ≤20 粒、冷却 2 秒（R-071） */
function burstStars(pos){
  var X=window.__xmas; if(!X) return;
  for(var i=0;i<18;i++){ var sp=makeGlowSprite("#ffe9a8",0.22);
    sp.position.copy(pos); X.scene.add(sp);
    (function(sp){ var vx=(Math.random()-0.5)*1.6,vy=Math.random()*1.4+0.4,vz=(Math.random()-0.5)*1.6,t0=performance.now();
      var iv=setInterval(function(){ var e=(performance.now()-t0)/900;
        if(e>=1){clearInterval(iv);X.scene.remove(sp);return;}
        sp.position.set(pos.x+vx*e,pos.y+vy*e-0.7*e*e,pos.z+vz*e);
        sp.material.opacity=0.8*(1-e); },30); })(sp); }
}

function renderPlacements(){
  if(!ensureGroups()||!state) return;
  while(placementsGroup.children.length) placementsGroup.remove(placementsGroup.children[0]);
  placedObjs={};
  state.placements.forEach(function(p){
    var d=designById[p.designId]; if(!d) return;
    var scheme=p.schemeId?state.schemes.filter(function(s){return s.id===p.schemeId;})[0]:null;
    var g=buildRecipeGroup(d.recipe,scheme);
    g.position.set(p.pos[0],p.pos[1],p.pos[2]); g.scale.setScalar(p.scale);
    var baseRotY=p.rotY||0;
    if(p.zone==="tree"&&p.theta!=null) baseRotY=Math.atan2(p.pos[0],p.pos[2])+(p.rotY||0); // 朝外 R-041
    g.rotation.y=baseRotY; g.userData.placementId=p.id;
    g.traverse(function(m){m.userData.placementId=p.id;});
    placementsGroup.add(g);
    placedObjs[p.id]={group:g,basePos:g.position.clone(),baseRotY:baseRotY,
      fx:d.recipe.fx||{loop:"none",click:"none"},phase:Math.random()*6.28,clickT:0,coolUntil:0,baseScale:p.scale};
  });
}
function refreshAll(q,sort,page){
  return loadState(q,sort,page).then(function(d){
    // 补齐摆放引用但不在当前设计页的设计
    var missing=d.placements.filter(function(p){return !designById[p.designId];});
    if(missing.length&&page){ return loadState("","new",0).then(function(){renderPlacements();}); }
    renderPlacements(); return d; });
}

/* ---------- 缩略图（R-055 自动生成，2D 示意） ---------- */
function thumb(canvas,recipe){
  var c=canvas.getContext("2d"); canvas.width=320; canvas.height=220; c.scale(2,2);
  c.fillStyle="#101a3d"; c.fillRect(0,0,160,110);
  recipe.parts.forEach(function(p){
    var x=80+p.x*52,y=55-p.y*52,r=13*p.s; c.fillStyle=p.c; c.strokeStyle=p.c;
    if(p.t==="star"){ c.beginPath(); for(var i=0;i<10;i++){var a=Math.PI/2+i*Math.PI/5,rr=i%2?r*0.45:r;
      var px=x+Math.cos(a)*rr,py=y-Math.sin(a)*rr; i?c.lineTo(px,py):c.moveTo(px,py);} c.closePath(); c.fill(); }
    else if(p.t==="wreath"||p.t==="scarf"){ c.lineWidth=r*0.45; c.beginPath(); c.arc(x,y,r*0.8,0,7); c.stroke(); }
    else if(p.t==="gift"||p.t==="plaque"||p.t==="stocking"){ c.fillRect(x-r*0.8,y-r*0.8,r*1.6,r*1.6); }
    else if(p.t==="minitree"||p.t==="hat"||p.t==="pinecone"||p.t==="bell"){
      c.beginPath(); c.moveTo(x,y-r); c.lineTo(x-r*0.8,y+r); c.lineTo(x+r*0.8,y+r); c.closePath(); c.fill(); }
    else if(p.t==="eyes"){ c.beginPath();c.arc(x-r*0.5,y,r*0.28,0,7);c.arc(x+r*0.5,y,r*0.28,0,7);c.fill(); }
    else { c.beginPath(); c.arc(x,y,r*0.85,0,7); c.fill(); }
  });
}

/* ---------- 面板（R-022 点开才出现） ---------- */
var panel=null;
function buildPanel(){
  panel=document.createElement("div"); panel.id="cc-panel"; panel.hidden=true;
  panel.innerHTML=
   '<div class="cc-head"><h3>装扮圣诞树</h3><button class="cc-exit" id="cc-close" type="button">退出</button></div>'+
   '<div class="cc-tabs">'+
     '<button data-mode="place">挂件</button><button data-mode="build">拼一个</button>'+
     '<button data-mode="color">配色</button><button data-mode="mine">我的</button>'+
     (adminSession?'<button data-mode="admin">管理</button>':"")+'</div>'+
   '<div id="cc-body"></div><div class="cc-msg" id="cc-msg"></div>';
  document.body.appendChild(panel);
  var bar=document.createElement("div"); bar.id="cc-placebar"; bar.hidden=true; // R-025 底部大按钮常驻可见
  document.body.appendChild(bar);
  var toast=document.createElement("div"); toast.id="cc-toast"; toast.hidden=true;
  document.body.appendChild(toast);
  panel.querySelectorAll(".cc-tabs button").forEach(function(b){
    b.addEventListener("click",function(){ setMode(b.dataset.mode); }); });
  $("cc-close").addEventListener("click",function(){ panel.hidden=true; stopPlace(); stopPreview(); });
}
function quotaText(){
  if(!state||!state.my) return "";
  var m=state.my;
  return "我的挂件 "+m.placements+"/3 · 祝福 "+m.messages+"/3 · 装饰 "+m.designs+"/10 · 配色 "+m.schemes+"/5"; // R-090
}
function setMode(m){
  mode=m; if(panel&&m!=="build") panel.classList.remove("cc-buildmode"); stopPlace(); if(m!=="build"&&m!=="color") stopPreview();
  panel.querySelectorAll(".cc-tabs button").forEach(function(b){
    b.classList.toggle("on",b.dataset.mode===m); });
  var _q=$("cc-quota"); if(_q)_q.textContent=quotaText(); msg("");
  if(m==="place") renderPlaceTab();
  else if(m==="build") renderBuildTab();
  else if(m==="color") renderColorTab();
  else if(m==="admin") renderAdminTab();
  else renderMineTab();
}
function designCardsHTML(list,selId){
  return '<div class="cc-grid">'+list.map(function(d){
    return '<div class="cc-card'+(d.id===selId?" sel":"")+'" data-id="'+d.id+'">'+
      '<canvas></canvas><div class="nm">'+esc(d.name)+'</div>'+
      '<button class="cc-hang" type="button">挂这个</button></div>'; }).join("")+'</div>'; // R-025/R-026
}
function paintThumbs(list){
  var cards=panel.querySelectorAll(".cc-card");
  cards.forEach(function(card,i){ var d=list[i]; if(d) thumb(card.querySelector("canvas"),d.recipe); });
}

/* ===== 玩法一：摆放（R-040~R-044） ===== */
var libQ="",libSort="new",libPage=0;
function renderPlaceTab(){ // R-026 第一屏只有挂件和「挂这个」
  if(panel) panel.classList.remove("cc-buildmode","cc-compact");
  $("cc-body").innerHTML='<div id="cc-lib"><p class="cc-small">挂件加载中…</p></div>';
  refreshLib();
}
function refreshLib(){
  loadState(libQ,libSort,libPage).then(function(d){
    renderPlacements(); var _q=$("cc-quota"); if(_q)_q.textContent=quotaText();
    var lib=$("cc-lib"); if(!lib) return;
    lib.innerHTML=d.designs.length?designCardsHTML(d.designs,selDesignId)
      :'<p class="cc-small">还没有挂件，去「拼一个」做一件。</p>';
    paintThumbs(d.designs);
    lib.querySelectorAll(".cc-card").forEach(function(card){
      card.addEventListener("click",function(){ startPlace(card.dataset.id,null); }); });
  }).catch(function(e){ msg(e.message,true); });
}
/* R-041 前端干涉判定（体验层；后台复查 R-043） */
function checkPlace(design,zone,theta,y,x,z,scale,excludeId){
  var baseR=recipeRadius(design.recipe);
  var radius=baseR*scale; // 手点容差: 不预留摆动余量
  var pos;
  if(zone==="tree"){
    y=clamp(y,TREE_Y[0],TREE_Y[1]); // 点高点低自动收到树冠内
    var R=shellR(y); pos=[Math.cos(theta)*R,y,Math.sin(theta)*R];
  }else{
    var r=Math.hypot(x,z);
    if(r<GROUND_R[0]) return {ok:false,reason:"太靠近树了，放到树外一圈雪地上"};
    if(r>GROUND_R[1]) return {ok:false,reason:"超出指定雪地区，往树边收一点"};
    for(var i=0;i<FORBIDDEN.length;i++){var f=FORBIDDEN[i];
      if(Math.hypot(x-f[0],z-f[1])<f[2]+radius*0.6) return {ok:false,reason:"这里是"+f[3]+"的位置，不能放"};}
    if(distToTrack(x,z)<1.7) return {ok:false,reason:"这里是雪橇的路，不能放"};
    var gh=(window.__xmas&&window.__xmas.groundH)?window.__xmas.groundH(x,z):0;
    pos=[x,gh+baseR*scale*0.82,z];
  }
  var others=state?state.placements:[];
  for(var j=0;j<others.length;j++){var p=others[j]; if(p.id===excludeId) continue;
    var od=designById[p.designId]; var orad=od?recipeRadius(od.recipe)*p.scale:0.3;
    if(Math.hypot(pos[0]-p.pos[0],pos[1]-p.pos[1],pos[2]-p.pos[2])<(radius+orad)*0.45)
      return {ok:false,reason:"和已有挂件重叠了",pos:pos}; }
  return {ok:true,pos:pos,radius:radius};
}
/* R-042 最近合法位置搜索 */
function nearestValid(design,ctx){
  for(var ring=1;ring<=16;ring++){
    for(var k=0;k<12;k++){
      var a=k/12*Math.PI*2, d=ring*0.16;
      var c=Object.assign({},ctx);
      if(ctx.zone==="tree"){ c.theta=ctx.theta+Math.cos(a)*d/2.2; c.y=clamp(ctx.y+Math.sin(a)*d,TREE_Y[0],TREE_Y[1]); }
      else { c.x=ctx.x+Math.cos(a)*d; c.z=ctx.z+Math.sin(a)*d; }
      var r=checkPlace(design,c.zone,c.theta,c.y,c.x,c.z,c.scale,c.moveId);
      if(r.ok) return c;
    }
  }
  if(ctx.zone==="tree"){ // 附近全满时扫整棵树，找离点选最近的能挂处
    var best=null,bestD=1e9;
    for(var ti=0;ti<36;ti++)for(var yi=0;yi<14;yi++){
      var c2=Object.assign({},ctx);
      c2.theta=ti/36*Math.PI*2; c2.y=TREE_Y[0]+(TREE_Y[1]-TREE_Y[0])*yi/13;
      if(!checkPlace(design,c2.zone,c2.theta,c2.y,c2.x,c2.z,c2.scale,c2.moveId).ok) continue;
      var dd=Math.abs(Math.atan2(Math.sin(c2.theta-ctx.theta),Math.cos(c2.theta-ctx.theta)))*2.2+Math.abs(c2.y-ctx.y);
      if(dd<bestD){bestD=dd;best=c2;}
    }
    if(best) return best;
  }
  return null;
}
function startPlace(designId,moveId,preset){ // R-025 三步摆放：挂这个→点树定位→大按钮挂到树上
  var design=designById[designId]; if(!design) return;
  selDesignId=designId;
  placeCtx=preset||{zone:"tree",theta:0.68,y:4.6,x:0,z:5.6,scale:1,rotY:0,moveId:moveId||null};
  placeCtx.designId=designId; placeCtx.moveId=moveId||null;
  lockCamera(true);
  if(window.__xmas&&window.__xmas.setDist) window.__xmas.setDist(17); // 进摆放自动拉近看清树
  if(panel) panel.hidden=true; // R-025 面板收起，整棵树可见
  hidePop();
  var bar=$("cc-placebar"); if(!bar) return;
  bar.hidden=false;
  bar.innerHTML=
   '<div class="cc-ptitle">已选「'+esc(design.name)+'」 · 点任意位置，它就移到那里</div>'+
   '<div class="cc-pstatus" id="cc-pstatus"></div>'+
   (moveId?'':'<input type="text" id="cc-pbless" maxlength="30" placeholder="写句祝福（可选）">')+
   '<div class="cc-prow"><button class="cc-btn primary big" id="cc-pconfirm">挂到树上</button>'+
   '<button class="cc-btn big" id="cc-pmove">换位置</button>'+
   '<button class="cc-btn big" id="cc-pcancel">取消</button></div>'+
   '<div class="cc-prow"><button class="cc-btn big cc-zone on" id="cc-ztree">放树上</button>'+
   '<button class="cc-btn big cc-zone" id="cc-zground">放地上</button></div>';
  $("cc-pcancel").addEventListener("click",function(){stopPlace(); if(panel)panel.hidden=false;});
  $("cc-ztree").addEventListener("click",function(){ placeCtx.zone="tree"; syncPlaceBar(); updateGhost(); });
  $("cc-zground").addEventListener("click",function(){ placeCtx.zone="ground";
    placeCtx.x=5.6; placeCtx.z=3.2; syncPlaceBar(); updateGhost(); });
  $("cc-pmove").addEventListener("click",function(){ // 换个位置：无效时吸附最近合法，有效时换一处
    if(!placeCtx.valid){ var nv=nearestValid(design,placeCtx);
      if(nv){Object.assign(placeCtx,nv);updateGhost();} else msg("附近没有合法位置，点树上别处试试",true);
      return; }
    for(var i=0;i<24;i++){ var c=Object.assign({},placeCtx);
      if(c.zone==="tree"){c.theta+=0.9;c.y=2.4+((c.y-2.4+0.85)%4.2);}
      else{c.x=-c.x;c.z+=1.6;}
      var r=checkPlace(design,c.zone,c.theta,c.y,c.x,c.z,c.scale,c.moveId);
      if(r.ok){Object.assign(placeCtx,c);updateGhost();return;} }
    msg("没找到别的好位置，点树上任意位置自己选",true); });
  $("cc-pconfirm").addEventListener("click",confirmPlace);
  syncPlaceBar();
  updateGhost();
  if(!placeCtx.valid){ var nv0=nearestValid(design,placeCtx); // R-025 一进来就停在能挂的位置
    if(nv0){Object.assign(placeCtx,nv0);updateGhost();} }
}
function syncPlaceBar(){ // R-025 大按钮文案随区域变
  var c=$("cc-pconfirm"); if(!placeCtx) return;
  var zt=$("cc-ztree"), zg=$("cc-zground");
  if(zt) zt.classList.toggle("on",placeCtx.zone==="tree");
  if(zg) zg.classList.toggle("on",placeCtx.zone==="ground");
  if(c) c.textContent=placeCtx.moveId?"就放这里":(placeCtx.zone==="tree"?"挂到树上":"放到雪地");
}
function updateGhost(){
  if(!placeCtx||!ensureGroups()) return;
  var design=designById[placeCtx.designId]; if(!design) return;
  var r=checkPlace(design,placeCtx.zone,placeCtx.theta,placeCtx.y,placeCtx.x,placeCtx.z,
                   placeCtx.scale,placeCtx.moveId);
  placeCtx.valid=r.ok; placeCtx.reason=r.reason||"";
  var X=window.__xmas;
  if(ghostGroup) X.scene.remove(ghostGroup);
  if(ghost2Group) X.scene.remove(ghost2Group);
  var scheme=selSchemeId&&state?state.schemes.filter(function(s){return s.id===selSchemeId;})[0]:null;
  ghostGroup=buildRecipeGroup(design.recipe,scheme,r.ok?null:"#ff3b30"); // R-041 干涉变红
  var pos=r.pos;
  if(!pos){ // 区域外也画出红影提示
    if(placeCtx.zone==="tree"){var R=shellR(clamp(placeCtx.y,TREE_Y[0],TREE_Y[1]));
      pos=[Math.cos(placeCtx.theta)*R,placeCtx.y,Math.sin(placeCtx.theta)*R];}
    else pos=[placeCtx.x,0.4,placeCtx.z];
  }
  ghostGroup.position.set(pos[0],pos[1],pos[2]);
  ghostGroup.scale.setScalar(placeCtx.scale);
  ghostGroup.rotation.y=(placeCtx.zone==="tree"?Math.atan2(pos[0],pos[2]):0)+placeCtx.rotY;
  X.scene.add(ghostGroup);
  var btn=$("cc-pconfirm");
  if(btn) btn.disabled=false; // 直接允许挂：点确认自动挪到能挂处
  if(!r.ok){ // R-042 半透明最近合法预览
    var nv=nearestValid(design,placeCtx);
    if(nv){ var nr=checkPlace(design,nv.zone,nv.theta,nv.y,nv.x,nv.z,nv.scale,nv.moveId);
      ghost2Group=buildRecipeGroup(design.recipe,null,"#5ac878");
      ghost2Group.position.set(nr.pos[0],nr.pos[1],nr.pos[2]);
      ghost2Group.scale.setScalar(placeCtx.scale);
      ghost2Group.rotation.y=(nv.zone==="tree"?Math.atan2(nr.pos[0],nr.pos[2]):0)+placeCtx.rotY;
      X.scene.add(ghost2Group); }
    msg(r.reason+"。点「换个位置」或点树上别处。",true); // R-042/R-110
  } else msg("位置可以，点下面大按钮就挂上了。");
}
function confirmPlace(){
  if(!placeCtx) return;
  if(!placeCtx.valid){ var d0=designById[placeCtx.designId];
    var nv=d0&&nearestValid(d0,placeCtx);
    if(nv){Object.assign(placeCtx,nv); updateGhost();} } // 不拦人，自动挪好再挂
  var body={designId:placeCtx.designId,schemeId:selSchemeId,zone:placeCtx.zone,
    theta:placeCtx.theta,y:placeCtx.y,x:placeCtx.x,z:placeCtx.z,
    scale:placeCtx.scale,rotY:placeCtx.rotY,
    idem:"place-"+Date.now()+"-"+Math.random().toString(36).slice(2,7)}; // R-111 幂等键
  var moveId=placeCtx.moveId;
  if(!moveId){ body.blessing=($("cc-pbless")||{}).value||"";
    body.nick=($("cc-pnick")||{}).value||"";
    if(body.nick){myNick=body.nick;localStorage.setItem("cc_nick",myNick);} }
  var path=moveId?"/api/place/move":"/api/place";
  if(moveId) body.id=moveId;
  var _d=designById[placeCtx.designId];
  var _chk=_d?checkPlace(_d,placeCtx.zone,placeCtx.theta,placeCtx.y,placeCtx.x,placeCtx.z,placeCtx.scale,placeCtx.moveId):null;
  var hangPos=_chk&&_chk.pos?_chk.pos:[placeCtx.x,placeCtx.y,placeCtx.z];
  api(path,body).then(function(){
    stopPlace();
    return refreshAll(libQ,libSort,libPage);
  }).then(function(){
    var best=null,bd=1e9;
    (state?state.placements:[]).forEach(function(pp){
      if(pp.designId!==body.designId) return;
      var dd=Math.hypot(pp.pos[0]-hangPos[0],pp.pos[1]-hangPos[1],pp.pos[2]-hangPos[2]);
      if(dd<bd){bd=dd;best=pp;} });
    if(best&&placedObjs[best.id]){ placedObjs[best.id].flashUntil=performance.now()+3200;
      burstStars(new THREE.Vector3(best.pos[0],best.pos[1],best.pos[2])); }
    msg("挂好了！闪的那里就是。");
    if(best) showHangConfirm(best.id);
  }).then(function(){ var _q=$("cc-quota"); if(_q)_q.textContent=quotaText(); })
   .catch(function(e){ msg(e.message,true); }); // R-111 失败不丢选择，可重试
}
function showHangConfirm(pid){ // 挂好后确认：就这样保留 / 撤下重挂
  var bar=$("cc-placebar"); if(!bar) return;
  bar.hidden=false;
  bar.innerHTML='<div class="cc-ptitle">挂好了，闪的那里就是。这样可以吗？</div>'+
   '<div class="cc-prow"><button class="cc-btn primary big" id="cc-hangok">就这样，确认</button>'+
   '<button class="cc-btn big" id="cc-hangundo">撤下重挂</button></div>';
  $("cc-hangok").addEventListener("click",function(){ bar.hidden=true;
    msg("好，挂件留在树上了。点它能看祝福和点赞。"); });
  $("cc-hangundo").addEventListener("click",function(){
    api("/api/place/remove",{id:pid}).then(function(){ bar.hidden=true;
      msg("已撤下，重新选位置挂吧。"); return refreshAll(libQ,libSort,libPage);
    }).catch(function(e){msg(e.message,true);}); });
}
function stopPlace(){
  placeCtx=null; lockCamera(false);
  var bar=$("cc-placebar"); if(bar) bar.hidden=true; // R-025
  if(panel) panel.classList.remove("cc-compact");
  var X=window.__xmas; if(!X) return;
  if(ghostGroup){X.scene.remove(ghostGroup);ghostGroup=null;}
  if(ghost2Group){X.scene.remove(ghost2Group);ghost2Group=null;}
}
function lockCamera(on){ // R-024 编辑时锁定镜头旋转
  var X=window.__xmas; if(X&&X.controls) X.controls.autoRotate=false;
  document.body.dataset.ccLock=on?"1":"";
}

/* ===== 玩法二：搭建（R-050~R-055） ===== */
function newDraft(){
  var saved=null;
  try{ saved=JSON.parse(localStorage.getItem("cc_draft")||"null"); }catch(e){}
  if(saved&&saved.parts) return saved; // R-050/R-111 草稿恢复
  return {parts:[], // 白板开始，啥也不预留
          fx:{loop:"swing",click:"stars"},name:"",blessing:"",perm:"remix",forkOf:null};
}
function saveDraft(){ if(!build) return; try{localStorage.setItem("cc_draft",JSON.stringify(
  {parts:build.parts,fx:build.fx,name:build.name,blessing:build.blessing,perm:build.perm,forkOf:build.forkOf}));}catch(e){} }
function renderBuildTab(){
  if(panel) panel.classList.add("cc-buildmode");
  if(window.__xmas&&window.__xmas.setDist) window.__xmas.setDist(15);
  if(!build){ build=newDraft(); build.sel=0; build.undo=[]; build.redo=[]; }
  var b=$("cc-body");
  b.innerHTML=
   '<div class="cc-bwin"><div class="cc-bwin-title">在这里拼，拼好再去放置</div>'+
   '<canvas id="cc-bcanvas"></canvas>'+
   '<p class="cc-small">手指在上面拖，选中的零件跟着走。</p></div>'+
   '<div class="cc-parts">'+PART_DEFS.map(function(p){
     return '<button data-part="'+p[0]+'">+'+p[1]+'</button>'; }).join("")+'</div>'+
   '<div id="cc-build-ctl"></div>'+
   '<div class="cc-row"><label>名字</label><input type="text" id="cc-bname" maxlength="16" placeholder="可不填，随便玩" value="'+esc(build.name)+'"></div>'+
   '<div class="cc-row"><label>祝福</label><input type="text" id="cc-bbless" maxlength="30" placeholder="可选，30字内" value="'+esc(build.blessing)+'"></div>'+
   '<div class="cc-row"><button class="cc-btn primary" id="cc-bsubmit">拼好了，去放置</button>'+
   '<button class="cc-btn" id="cc-bnew">重新拼</button></div>';
  b.querySelectorAll("[data-part]").forEach(function(btn){
    btn.addEventListener("click",function(){ addPart(btn.dataset.part); }); });
  ["cc-bname","cc-bbless"].forEach(function(id){ $(id).addEventListener("input",function(){
    if(!build) return; build.name=$("cc-bname").value; build.blessing=$("cc-bbless").value; saveDraft(); }); });
  $("cc-bnew").addEventListener("click",function(){
    build={parts:[],
      fx:{loop:"swing",click:"stars"},name:"",blessing:"",perm:"remix",forkOf:null,sel:0,undo:[],redo:[]};
    saveDraft(); renderBuildTab(); });
  $("cc-bsubmit").addEventListener("click",submitBuild);
  renderBuildCtl(); showPreview(buildRecipe());
}
var bRenderer=null,bScene=null,bCam=null,bGroup=null;
function drawBuildWindow(){
  var cv=$("cc-bcanvas"); if(!cv||!build) return;
  if(!bRenderer||bRenderer.domElement!==cv){
    bRenderer=new THREE.WebGLRenderer({canvas:cv,alpha:true,antialias:true});
    bScene=new THREE.Scene();
    bCam=new THREE.PerspectiveCamera(40,2,0.1,50); bCam.position.set(0,0.4,5.2); bCam.lookAt(0,0,0);
    bScene.add(new THREE.AmbientLight(0xffffff,1.1));
    var dl=new THREE.DirectionalLight(0xffffff,1.6); dl.position.set(2,3,4); bScene.add(dl);
  }
  var w=cv.clientWidth||320,h=cv.clientHeight||220;
  bRenderer.setSize(w,h,false); bCam.aspect=w/h; bCam.updateProjectionMatrix();
  if(bGroup) bScene.remove(bGroup);
  bGroup=buildRecipeGroup(buildRecipe(),null); bScene.add(bGroup);
  bRenderer.render(bScene,bCam);
}
function buildRecipe(){ return {v:1,parts:build.parts,fx:build.fx}; }
function pushUndo(){ build.undo.push(JSON.stringify(build.parts));
  if(build.undo.length>40) build.undo.shift(); build.redo=[]; }
function addPart(t){
  if(build.parts.length>=12){ msg("零件最多 12 个，先删一个",true); return; } // R-052
  pushUndo();
  var p={t:t,x:0.25,y:0.25,z:0.1,s:0.9,c:PALETTE[build.parts.length%PALETTE.length],role:"main"};
  if(t==="plaque") p.text="平安";
  build.parts.push(p); build.sel=build.parts.length-1;
  saveDraft(); renderBuildCtl(); showPreview(buildRecipe());
}
function renderBuildCtl(){
  var ctl=$("cc-build-ctl"); if(!ctl) return;
  var p=build.parts[build.sel];
  if(!p){ ctl.innerHTML='<p class="cc-small">白板一张，点上面零件开始拼。</p>'; return; }
  ctl.innerHTML=
   '<div class="cc-row"><label>零件</label><select id="cc-bsel">'+
     build.parts.map(function(q,i){return '<option value="'+i+'">'+(i+1)+'. '+PART_NAME[q.t]+'</option>';}).join("")+
   '</select><button class="cc-btn danger" id="cc-bdel">删这个</button>'+
   '<button class="cc-btn" id="cc-bundo">撤销</button></div>'+
   (p?'<div class="cc-row"><label>左右</label><input type="range" id="cc-bx" min="-1.1" max="1.1" step="0.02" value="'+p.x+'"></div>'+
   '<div class="cc-row"><label>上下</label><input type="range" id="cc-by" min="-1.1" max="1.1" step="0.02" value="'+p.y+'"></div>'+
   '<div class="cc-row"><label>大小</label><input type="range" id="cc-bs" min="0.25" max="2.4" step="0.02" value="'+p.s+'"></div>'+
   '<div class="cc-row"><label>转角</label><input type="range" id="cc-bry" min="-3.14" max="3.14" step="0.05" value="'+(p.ry||0)+'"></div>'+
   '<div class="cc-row"><label>颜色</label><div class="cc-swatches">'+
     PALETTE.map(function(c){return '<button data-c="'+c+'" style="background:'+c+'" aria-label="'+c+'"></button>';}).join("")+
   '</div><input type="color" id="cc-bcolor" value="'+p.c+'"></div>'+
   '<div class="cc-row"><label>颜色角色</label><select id="cc-brole">'+
     [["main","主色"],["sub","辅色"],["accent","点缀"],["glow","发光"]].map(function(o){
       return '<option value="'+o[0]+'">'+o[1]+'</option>';}).join("")+'</select>'+
   (p.t==="plaque"?'<input type="text" id="cc-btext" maxlength="6" placeholder="牌上字≤6" value="'+esc(p.text||"")+'">':"")+'</div>':"");
  $("cc-bsel").value=String(build.sel);
  $("cc-bsel").addEventListener("change",function(){build.sel=+this.value;renderBuildCtl();showPreview(buildRecipe());});
  var _e_bdup=$("cc-bdup"); if(_e_bdup)_e_bdup.addEventListener("click",function(){
    if(build.parts.length>=12){msg("零件最多 12 个",true);return;}
    pushUndo(); var q=Object.assign({},build.parts[build.sel]); q.x+=0.15; q.y+=0.15;
    build.parts.push(q); build.sel=build.parts.length-1; saveDraft(); renderBuildCtl(); showPreview(buildRecipe()); });
  $("cc-bdel").addEventListener("click",function(){
    if(!build.parts.length) return;
    pushUndo(); build.parts.splice(build.sel,1); build.sel=0;
    saveDraft(); renderBuildCtl(); showPreview(buildRecipe()); });
  $("cc-bundo").addEventListener("click",function(){ // R-050 撤销/重做
    if(!build.undo.length) return; build.redo.push(JSON.stringify(build.parts));
    build.parts=JSON.parse(build.undo.pop()); build.sel=0; saveDraft(); renderBuildCtl(); showPreview(buildRecipe()); });
  var _e_bredo=$("cc-bredo"); if(_e_bredo)_e_bredo.addEventListener("click",function(){
    if(!build.redo.length) return; build.undo.push(JSON.stringify(build.parts));
    build.parts=JSON.parse(build.redo.pop()); build.sel=0; saveDraft(); renderBuildCtl(); showPreview(buildRecipe()); });
  if(!p) return;
  [["cc-bx","x"],["cc-by","y"],["cc-bs","s"],["cc-bry","ry"]].forEach(function(pair){
    $(pair[0]).addEventListener("input",function(){
      build.parts[build.sel][pair[1]]=+this.value; saveDraft(); showPreview(buildRecipe()); }); });
  ctl.querySelectorAll("[data-c]").forEach(function(btn){
    btn.addEventListener("click",function(){ build.parts[build.sel].c=btn.dataset.c;
      saveDraft(); renderBuildCtl(); showPreview(buildRecipe()); }); });
  $("cc-bcolor").addEventListener("input",function(){ build.parts[build.sel].c=this.value;
    saveDraft(); showPreview(buildRecipe()); });
  $("cc-brole").value=p.role||"main";
  $("cc-brole").addEventListener("change",function(){ build.parts[build.sel].role=this.value;
    saveDraft(); showPreview(buildRecipe()); });
  var bt=$("cc-btext"); if(bt) bt.addEventListener("input",function(){
    build.parts[build.sel].text=this.value; saveDraft(); showPreview(buildRecipe()); });
}
function showPreview(recipe,scheme){
  if(mode==="build"){ drawBuildWindow(); return; }
  if(!ensureGroups()) return;
  while(previewGroup.children.length) previewGroup.remove(previewGroup.children[0]);
  var g=buildRecipeGroup(recipe,scheme||null);
  previewGroup.add(g);
  previewGroup.position.set(0,5.2,4.2); previewGroup.scale.setScalar(1.6); // 上半屏居中真预览
  previewGroup.visible=true;
}
function stopPreview(){ if(previewGroup) previewGroup.visible=false; }
function submitBuild(){
  if(!build.parts.length){ msg("先点几个零件拼一下，再挂上去。",true); return; }
  build.name=$("cc-bname").value.trim(); build.blessing=$("cc-bbless").value.trim();
  var nick=myNick;
  if(!build.name) build.name="我的小挂件"; // 不强制起名
  api("/api/design",{name:build.name,nick:nick,blessing:build.blessing,perm:build.perm,
    forkOf:build.forkOf,recipe:buildRecipe(),
    idem:"design-"+Date.now()+"-"+Math.random().toString(36).slice(2,7)})
  .then(function(d){
    if(nick){myNick=nick;localStorage.setItem("cc_nick",nick);}
    var newId=d.design.id;
    localStorage.removeItem("cc_draft"); build=null;
    return refreshAll("","new",0).then(function(){
      msg("拼好了！选放树上还是放地上，点位置再确认。");
      startPlace(newId,null); });
  }).then(function(){ var _q=$("cc-quota"); if(_q)_q.textContent=quotaText(); })
   .catch(function(e){ msg(e.message+"（草稿已保存，改完再提交）",true); }); // R-111
}

/* ===== 玩法三：颜色搭配（R-060~R-062） ===== */
function renderColorTab(){
  var b=$("cc-body");
  var designs=state?state.designs:[];
  if(!colorCtx.designId&&designs.length) colorCtx.designId=designs[0].id;
  b.innerHTML=
   '<div class="cc-row"><label>装饰</label><select id="cc-cdesign">'+
     designs.map(function(d){return '<option value="'+d.id+'">'+esc(d.name)+'（'+esc(d.nick)+'）</option>';}).join("")+
   '</select></div>'+
   '<div class="cc-row"><label>预设主题</label><div class="cc-parts" id="cc-cthemes">'+
     (state?state.schemes.filter(function(s){return s.preset;}).map(function(s){
       return '<button data-theme="'+s.id+'">'+esc(s.name)+'</button>';}).join(""):"")+'</div></div>'+
   [["main","主色"],["sub","辅色"],["accent","点缀"],["glow","发光"]].map(function(r){
     return '<div class="cc-row"><label>'+r[1]+'</label><input type="color" id="cc-c-'+r[0]+
       '" value="'+colorCtx.scheme.colors[r[0]]+'"></div>';
   }).join("")+
   '<div class="cc-row"><label>方案名</label><input type="text" id="cc-cname" maxlength="16" placeholder="可不填"></div>'+
   '<div class="cc-row"><button class="cc-btn primary" id="cc-csave">保存这套配色</button>'+
   '<button class="cc-btn" id="cc-cplace">去挂件</button></div>'+
   '<h3 style="font-size:13px">共享配色</h3><ul class="cc-list" id="cc-clist">'+
     (state?state.schemes.map(function(s){
       return '<li><span>'+esc(s.name)+'（'+esc(s.nick)+'） '+
         ["main","sub","accent","glow"].map(function(r){
           return '<i style="display:inline-block;width:12px;height:12px;border-radius:50%;background:'+s.colors[r]+'"></i>';}).join(" ")+
         '</span><button class="cc-btn" data-apply="'+s.id+'">套用</button></li>';}).join(""):"")+'</ul>';
  $("cc-cdesign").value=colorCtx.designId||"";
  function previewColor(){
    var d=designById[colorCtx.designId]; if(d) showPreview(d.recipe,colorCtx.scheme); }
  $("cc-cdesign").addEventListener("change",function(){colorCtx.designId=this.value;previewColor();});
  b.querySelectorAll("[data-theme]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var s=state.schemes.filter(function(x){return x.id===btn.dataset.theme;})[0];
      if(s){ colorCtx.scheme={name:s.name,colors:Object.assign({},s.colors),material:s.material,pattern:s.pattern};
        renderColorTab(); } }); });
  ["main","sub","accent","glow"].forEach(function(r){
    $("cc-c-"+r).addEventListener("input",function(){ colorCtx.scheme.colors[r]=this.value; previewColor(); }); });
  $("cc-csave").addEventListener("click",function(){
    var name=$("cc-cname").value.trim();
    if(!name) name="我的配色";
    api("/api/scheme",{name:name,nick:myNick,colors:colorCtx.scheme.colors,
      material:colorCtx.scheme.material,pattern:colorCtx.scheme.pattern,
      idem:"scheme-"+Date.now()+"-"+Math.random().toString(36).slice(2,7)})
    .then(function(){ msg("配色已共享，摆放时可选它。"); return refreshAll(libQ,libSort,libPage); })
    .then(function(){ renderColorTab(); var _q=$("cc-quota"); if(_q)_q.textContent=quotaText(); })
    .catch(function(e){msg(e.message,true);});
  });
  $("cc-cplace").addEventListener("click",function(){
    msg("到挂件页选一件挂上。"); setMode("place"); });
  b.querySelectorAll("[data-apply]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var s=state.schemes.filter(function(x){return x.id===btn.dataset.apply;})[0];
      if(s){ colorCtx.scheme={name:s.name,colors:Object.assign({},s.colors),material:s.material,pattern:s.pattern};
        renderColorTab(); msg("已套用「"+s.name+"」（"+s.nick+" 的配色）"); } }); });
  previewColor();
}

/* ===== 我的（R-044/R-085/R-090） ===== */
function renderMineTab(){
  var b=$("cc-body"); if(!state){ b.innerHTML='<p class="cc-small">加载中…</p>'; return; }
  var my=state.my||{placementIds:[],designIds:[],schemeIds:[],messageIds:[]};
  var myP=state.placements.filter(function(p){return my.placementIds.indexOf(p.id)>=0;});
  var myD=state.designs.filter(function(d){return my.designIds.indexOf(d.id)>=0;});
  var myS=state.schemes.filter(function(s){return my.schemeIds.indexOf(s.id)>=0&&!s.preset;});
  var myM=state.messages.filter(function(m){return my.messageIds.indexOf(m.id)>=0;});
  b.innerHTML=
   '<p class="cc-small">'+quotaText()+'。删旧腾名额。</p>'+
   '<h3 style="font-size:13px">我的挂件</h3><ul class="cc-list">'+
     (myP.length?myP.map(function(p){var d=designById[p.designId];
       return '<li><span>'+esc(d?d.name:p.designId)+'（'+(p.zone==="tree"?"树上":"雪地")+'）</span>'+
       '<button class="cc-btn" data-move="'+p.id+'">移动</button>'+
       '<button class="cc-btn danger" data-unplace="'+p.id+'">撤下</button></li>';}).join("")
       :'<li><span>还没挂，去「挂件」选一件。</span></li>')+'</ul>'+
   '<h3 style="font-size:13px">我拼的挂件</h3><ul class="cc-list">'+
     (myD.length?myD.map(function(d){
       return '<li><span>'+esc(d.name)+' 👍'+d.up+' 👎'+d.down+'</span>'+
       '<button class="cc-btn danger" data-deldesign="'+d.id+'">删除</button></li>';}).join("")
       :'<li><span>还没拼，去「拼一个」做一件。</span></li>')+'</ul>'+
   '<h3 style="font-size:13px">我的配色</h3><ul class="cc-list">'+
     (myS.length?myS.map(function(s){
       return '<li><span>'+esc(s.name)+'</span><button class="cc-btn danger" data-delscheme="'+s.id+'">删除</button></li>';}).join("")
       :'<li><span>还没有配色方案。</span></li>')+'</ul>'+
   '<h3 style="font-size:13px">祝福留言</h3>'+
   '<div class="cc-row"><input type="text" id="cc-mtext" maxlength="30" placeholder="写句祝福，30字内">'+
   '<button class="cc-btn primary" id="cc-msend">发送</button></div>'+
   '<ul class="cc-list">'+state.messages.slice().reverse().map(function(m){
       return '<li><span>'+esc(m.text)+' —— '+esc(m.nick)+'</span>'+
       (my.messageIds.indexOf(m.id)>=0?'<button class="cc-btn danger" data-delmsg="'+m.id+'">删除</button>':"")+'</li>';}).join("")+'</ul>';
  b.querySelectorAll("[data-unplace]").forEach(function(btn){
    btn.addEventListener("click",function(){
      api("/api/place/remove",{id:btn.dataset.unplace}).then(function(){
        msg("已撤下，名额腾出来了。"); return refreshAll(libQ,libSort,libPage);
      }).then(renderMineTab).catch(function(e){msg(e.message,true);}); }); });
  b.querySelectorAll("[data-move]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var p=state.placements.filter(function(x){return x.id===btn.dataset.move;})[0];
      if(!p) return; setMode("place");
      setTimeout(function(){ startPlace(p.designId,p.id,
        {zone:p.zone,theta:p.theta||0.68,y:p.pos[1],x:p.pos[0],z:p.pos[2],scale:p.scale,rotY:p.rotY||0}); },350);
    }); });
  [["data-deldesign","design"],["data-delscheme","scheme"],["data-delmsg","message"]].forEach(function(pair){
    b.querySelectorAll("["+pair[0]+"]").forEach(function(btn){
      btn.addEventListener("click",function(){
        api("/api/delete-mine",{kind:pair[1],id:btn.getAttribute(pair[0])}).then(function(){
          msg("已删除。"); return refreshAll(libQ,libSort,libPage);
        }).then(renderMineTab).catch(function(e){msg(e.message,true);}); }); });
  });
  $("cc-msend").addEventListener("click",function(){
    var text=$("cc-mtext").value.trim(); if(!text){msg("写点祝福再发",true);return;}
    api("/api/message",{text:text,nick:myNick,idem:"msg-"+Date.now()+"-"+Math.random().toString(36).slice(2,7)})
    .then(function(){ msg("祝福已发。"); return refreshAll(libQ,libSort,libPage); })
    .then(renderMineTab).catch(function(e){msg(e.message,true);});
  });
}

/* ---------- 挂件小卡（R-021 隐藏式点赞/差评手势） ---------- */
var pop=null,popId=null;
var THUMB_UP='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 21h4V9H2v12zM23 10c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/></svg>';
var THUMB_DOWN='<svg viewBox="0 0 24 24" fill="currentColor" style="transform:rotate(180deg)"><path d="M2 21h4V9H2v12zM23 10c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/></svg>';
function showPop(p,sx,sy){
  if(!pop){ pop=document.createElement("div"); pop.id="cc-pop"; document.body.appendChild(pop); }
  popId=p.id;
  var d=designById[p.designId]||{name:"装饰",nick:""};
  var scheme=p.schemeId&&state?state.schemes.filter(function(s){return s.id===p.schemeId;})[0]:null;
  var myDir=state&&state.myVotes?state.myVotes[p.id]||0:0;
  var mine=state&&state.my&&state.my.placementIds.indexOf(p.id)>=0;
  pop.innerHTML=
   '<div class="nm">'+esc(d.name)+'</div>'+
   '<div class="by">作者 '+esc(d.nick)+(d.lineage&&d.lineage.length?" · 改自 "+esc(d.lineage.join("→")):"")+
   (scheme?" · 配色 "+esc(scheme.name)+"（"+esc(scheme.nick)+"）":"")+
   ' · 挂件 '+esc(p.nick||d.nick)+'</div>'+
   (p.blessing||d.blessing?'<div class="bl">💌 '+esc(p.blessing||d.blessing)+'</div>':"")+
   '<div class="cc-votes">'+
     '<button class="cc-vote'+(myDir===1?" on-up":"")+'" id="cc-up" aria-label="点赞">'+THUMB_UP+'<span>'+p.up+'</span></button>'+
     '<button class="cc-vote'+(myDir===-1?" on-down":"")+'" id="cc-down" aria-label="差评">'+THUMB_DOWN+'<span>'+p.down+'</span></button>'+
     '<select id="cc-report"><option value="">举报…</option><option>乱放</option><option>违规内容</option><option>刷屏</option></select>'+
   '</div>'+
   '<div class="cc-row" style="margin-top:8px">'+
     (d.perm==="remix"?'<button class="cc-btn" id="cc-fork">改一版</button>':"")+
     (mine?'<button class="cc-btn danger" id="cc-unplace2">撤下我的</button>':"")+
     (adminSession?'<button class="cc-btn danger" id="cc-admin-del">管理员删除</button>':"")+
   '</div><div class="cc-msg" id="cc-popmsg"></div>';
  pop.hidden=false;
  pop.style.left=clamp(sx,130,window.innerWidth-130)+"px";
  pop.style.top=Math.max(150,sy)+"px";
  function vote(dir){ // R-082
    api("/api/vote",{id:p.id,dir:dir}).then(function(r){
      if(r.deleted){ hidePop(); msg("差评太多，这件已被删除。"); } // R-083 v0.4
      return refreshAll(libQ,libSort,libPage);
    }).then(function(){
      if(popId===p.id){ var np=state.placements.filter(function(x){return x.id===p.id;})[0];
        if(np) showPop(np,sx,sy); }
    }).catch(function(e){ var m=$("cc-popmsg"); if(m){m.textContent=e.message;m.className="cc-msg bad";} });
  }
  $("cc-up").addEventListener("click",function(){vote(1);});
  $("cc-down").addEventListener("click",function(){vote(-1);});
  $("cc-report").addEventListener("change",function(){ // R-084
    if(!this.value) return;
    api("/api/report",{id:p.id,reason:this.value}).then(function(r){
      var m=$("cc-popmsg"); if(m)m.textContent=r.msg;
    }).catch(function(e){ var m=$("cc-popmsg"); if(m)m.textContent=e.message; });
    this.value="";
  });
  var fork=$("cc-fork");
  if(fork) fork.addEventListener("click",function(){ // R-054 改一版
    build={parts:JSON.parse(JSON.stringify(d.recipe.parts)),fx:Object.assign({},d.recipe.fx),
      name:d.name+"·改版",blessing:"",perm:"remix",forkOf:d.id,sel:0,undo:[],redo:[]};
    saveDraft(); hidePop(); panel.hidden=false; setMode("build");
    msg("在「"+d.name+"」基础上改，提交后保留原作者署名。");
  });
  var adel=$("cc-admin-del");
  if(adel) adel.addEventListener("click",function(){ // R-086 管理员删任何挂件
    adminApi("/api/admin/action",{action:"delete",kind:"placement",id:p.id})
    .then(function(){ hidePop(); return refreshAll(libQ,libSort,libPage); })
    .catch(function(e){msg(e.message,true);});
  });
  var un=$("cc-unplace2");
  if(un) un.addEventListener("click",function(){
    api("/api/place/remove",{id:p.id}).then(function(){ hidePop();
      return refreshAll(libQ,libSort,libPage); }).catch(function(e){msg(e.message,true);});
  });
}
function hidePop(){ if(pop) pop.hidden=true; popId=null; }

/* ---------- 画面点选/拖拽（R-021/R-024/R-040） ---------- */
function initPointer(){
  var X=window.__xmas; if(!X) return;
  var dom=X.renderer.domElement, ray=new THREE.Raycaster(), ndc=new THREE.Vector2();
  var downAt=null,downXY=null;
  function pick(e){
    ndc.set(e.clientX/window.innerWidth*2-1,-(e.clientY/window.innerHeight)*2+1);
    ray.setFromCamera(ndc,X.camera);
    if(!placementsGroup) return null;
    var hits=ray.intersectObjects(placementsGroup.children,true);
    return hits.length?hits[0].object.userData.placementId:null;
  }
  var activePtrs={};
  var dragPart=null;
  document.addEventListener("pointerdown",function(e){
    if(mode!=="build"||!build||placeCtx) return;
    if(e.target.id!=="cc-bcanvas") return;
    if(!build.parts[build.sel]) return; dragPart={x:e.clientX,y:e.clientY,px:build.parts[build.sel].x,py:build.parts[build.sel].y};
  });
  document.addEventListener("pointermove",function(e){
    if(!dragPart||!build) return;
    var part=build.parts[build.sel]; if(!part) return;
    part.x=Math.max(-1.1,Math.min(1.1,dragPart.px+(e.clientX-dragPart.x)/140));
    part.y=Math.max(-1.1,Math.min(1.1,dragPart.py-(e.clientY-dragPart.y)/140));
    showPreview(buildRecipe());
  });
  ["pointerup","pointercancel"].forEach(function(t){
    document.addEventListener(t,function(){ if(dragPart){dragPart=null; saveDraft(); renderBuildCtl();} }); });
  dom.addEventListener("pointerdown",function(e){ downAt=Date.now(); downXY=[e.clientX,e.clientY];
    activePtrs[e.pointerId]=1;
    if(placeCtx&&Object.keys(activePtrs).length===1) moveGhostTo(e); });
  dom.addEventListener("pointermove",function(e){
    if(!placeCtx||!downXY) return;
    if(Object.keys(activePtrs).length>1) return; // 双指缩放镜头，不挪挂件
    moveGhostTo(e);
  });
  ["pointerup","pointercancel"].forEach(function(t){
    dom.addEventListener(t,function(e){ delete activePtrs[e.pointerId]; }); });
  function moveGhostTo(e){
    // 摆放拖拽：射线交树壳圆柱/地面环带（R-040）
    ndc.set(e.clientX/window.innerWidth*2-1,-(e.clientY/window.innerHeight)*2+1);
    ray.setFromCamera(ndc,X.camera);
    var o=ray.ray.origin,dir=ray.ray.direction;
    if(placeCtx.zone==="tree"){
      // 迭代求射线与壳面交点
      var t=8;
      for(var i=0;i<8;i++){ var px=o.x+dir.x*t,py=o.y+dir.y*t,pz=o.z+dir.z*t;
        var R=shellR(clamp(py,TREE_Y[0],TREE_Y[1]));
        var cur=Math.hypot(px,pz); if(cur<0.01) break;
        t*=R/cur; }
      var fx=o.x+dir.x*t,fy=o.y+dir.y*t,fz=o.z+dir.z*t;
      placeCtx.theta=Math.atan2(fz,fx); placeCtx.y=clamp(fy,TREE_Y[0]-0.4,TREE_Y[1]+0.4);
    }else{
      if(Math.abs(dir.y)>0.001){ var tg=-o.y/dir.y;
        if(tg>0){ placeCtx.x=o.x+dir.x*tg; placeCtx.z=o.z+dir.z*tg; } }
    }
    updateGhost();
    if(placeCtx&&!placeCtx.valid){ var d2=designById[placeCtx.designId];
      var nv2=d2&&nearestValid(d2,placeCtx);
      if(nv2){Object.assign(placeCtx,nv2);updateGhost();
        msg("已自动避开已有挂件，点下面大按钮就挂上了。");} }
  }
  dom.addEventListener("pointerup",function(e){
    var moved=downXY?Math.hypot(e.clientX-downXY[0],e.clientY-downXY[1]):99;
    var quick=downAt&&Date.now()-downAt<450;
    downAt=null; downXY=null;
    if(placeCtx) return; // 摆放中点选不弹卡
    if(!quick||moved>8) return; // 拖镜头不算点选
    var id=pick(e);
    if(id&&state){
      var p=state.placements.filter(function(x){return x.id===id;})[0];
      if(p){ showPop(p,e.clientX,e.clientY);
        var o=placedObjs[id]; // R-070 点击事件
        if(o&&Date.now()>o.coolUntil){
          if(o.fx.click==="bounce"||o.fx.click==="spin1") o.clickT=performance.now();
          else if(o.fx.click==="stars"){ burstStars(o.basePos); o.coolUntil=Date.now()+2000; } // R-071 冷却2秒
        }
        return;
      }
    }
    hidePop(); // R-021 点空白小卡消失
  });
}

/* ===== 管理（R-086 仅绑定手机可见：举报清单/删任何/封令牌IP/重置） ===== */
function renderAdminTab(){
  var b=$("cc-body"); b.innerHTML='<p class="cc-small">加载管理清单…</p>';
  adminApi("/api/admin/list").then(function(d){
    function rows(list,kind){
      return list.length?list.map(function(x){
        return '<li><span>'+esc(x.name||x.id)+'（'+esc(x.nick)+'）👍'+x.up+' 👎'+x.down+
          (x.deleted?" [已删]":"")+'</span>'+
          '<button class="cc-btn danger" data-admdel="'+kind+':'+x.id+'">删除</button>'+
          (x.token?'<button class="cc-btn" data-ban="'+esc(x.token)+'">封令牌</button>':"")+'</li>';
      }).join(""):'<li><span>无</span></li>';
    }
    b.innerHTML=
     '<h3 style="font-size:13px">举报清单（'+d.reports.length+'）</h3><ul class="cc-list">'+
       (d.reports.length?d.reports.map(function(r){
         return '<li><span>'+esc(r.reason)+' · '+esc(r.targetId)+'</span>'+
         '<button class="cc-btn" data-banip="'+esc(r.ipHash)+'">封举报者IP</button></li>';}).join("")
         :'<li><span>无举报</span></li>')+'</ul>'+
     '<h3 style="font-size:13px">全部挂件</h3><ul class="cc-list">'+rows(d.placements,"placement")+'</ul>'+
     '<h3 style="font-size:13px">全部设计</h3><ul class="cc-list">'+rows(d.designs,"design")+'</ul>'+
     '<h3 style="font-size:13px">全部留言</h3><ul class="cc-list">'+rows(d.messages,"message")+'</ul>'+
     '<h3 style="font-size:13px">全部配色</h3><ul class="cc-list">'+rows(d.schemes,"scheme")+'</ul>'+
     '<div class="cc-row"><button class="cc-btn danger" id="cc-admin-reset">重置试点数据</button>'+
     '<button class="cc-btn" id="cc-admin-reactivate">换手机：放行重新激活</button></div>'+
     '<p class="cc-small">已封令牌 '+d.bannedTokens.length+' · 已封IP '+d.bannedIps.length+'</p>';
    b.querySelectorAll("[data-admdel]").forEach(function(btn){
      btn.addEventListener("click",function(){
        var kv=btn.dataset.admdel.split(":");
        adminApi("/api/admin/action",{action:"delete",kind:kv[0],id:kv[1]})
        .then(function(){ msg("已删除。"); return refreshAll(libQ,libSort,libPage); })
        .then(renderAdminTab).catch(function(e){msg(e.message,true);}); }); });
    b.querySelectorAll("[data-ban]").forEach(function(btn){
      btn.addEventListener("click",function(){
        adminApi("/api/admin/action",{action:"ban-token",value:btn.dataset.ban})
        .then(function(){msg("已封该令牌。");}).catch(function(e){msg(e.message,true);}); }); });
    b.querySelectorAll("[data-banip]").forEach(function(btn){
      btn.addEventListener("click",function(){
        adminApi("/api/admin/action",{action:"ban-ip",value:btn.dataset.banip})
        .then(function(){msg("已封该IP。");}).catch(function(e){msg(e.message,true);}); }); });
    $("cc-admin-reset").addEventListener("click",function(){
      if(!confirm("重置全部试点数据？挂件/设计/留言/配色全清，管理员绑定保留。")) return;
      adminApi("/api/admin/action",{action:"reset"}).then(function(r){
        msg(r.msg); return refreshAll(libQ,libSort,libPage);
      }).then(renderAdminTab).catch(function(e){msg(e.message,true);}); });
    $("cc-admin-reactivate").addEventListener("click",function(){
      if(!confirm("放行重新激活后，这台手机的管理员身份立即失效，需用激活链接在新手机重新激活。继续？")) return;
      adminApi("/api/admin/action",{action:"reset-activation"}).then(function(){
        localStorage.removeItem("cc_admin"); adminSession="";
        msg("已放行重新激活，本机管理员身份已失效。"); location.reload();
      }).catch(function(e){msg(e.message,true);}); });
  }).catch(function(e){ b.innerHTML='<p class="cc-small">'+esc(e.message)+'</p>'; });
}

/* ---------- 入口与音乐（R-020） ---------- */
function init(){
  buildPanel();
  var decorBtn=$("decor-btn");
  if(decorBtn) decorBtn.addEventListener("click",function(){
    panel.hidden=!panel.hidden;
    if(!panel.hidden){ refreshAll(libQ,libSort,libPage).then(function(){ setMode(mode); })
      .catch(function(e){ msg(e.message,true); }); }
    else { stopPlace(); stopPreview(); }
  });
  var musicBtn=$("music-btn"), bgm=$("bgm");
  if(musicBtn&&bgm) musicBtn.addEventListener("click",function(){
    if(bgm.paused){ bgm.play(); musicBtn.classList.remove("off"); }
    else { bgm.pause(); musicBtn.classList.add("off"); }
  });
  var tries=0;
  var iv=setInterval(function(){ tries++;
    if(window.__xmas&&window.__xmas.scene){ clearInterval(iv);
      ensureGroups(); initPointer();
      // R-122 性能试钩子：?perf=N 本地合成 N 件测帧率（不写后台；等状态加载完再加，免被刷新清掉）
      var perf=parseInt(new URLSearchParams(location.search).get("perf")||"0",10);
      refreshAll("","new",0).catch(function(){}).then(function(){ if(perf>0) window.__ccPerf(perf); });
    }
    if(tries>100) clearInterval(iv);
  },200);
}
/* R-122/R-093 性能试：本地合成挂件并测 fps */
window.__ccPerf=function(n){
  ensureGroups();
  var recipe={v:1,fx:{loop:"swing",click:"none"},parts:[
    {t:"ball",x:0,y:0,z:0,s:1,c:"#d42426",role:"main"},
    {t:"star",x:0,y:0.3,z:0,s:0.8,c:"#ffc21f",role:"glow"},
    {t:"bow",x:0,y:-0.25,z:0.1,s:0.8,c:"#1e6b34",role:"sub"}]};
  for(var i=0;i<n;i++){
    var y=1.9+(i%24)*0.21, th=i*2.39996, R=shellR(y);
    var g=buildRecipeGroup(recipe,null);
    g.position.set(Math.cos(th)*R,y,Math.sin(th)*R); g.rotation.y=Math.atan2(g.position.x,g.position.z);
    placementsGroup.add(g);
    placedObjs["perf"+i]={group:g,basePos:g.position.clone(),baseRotY:g.rotation.y,
      fx:recipe.fx,phase:i,clickT:0,coolUntil:0};
  }
  var frames=0,t0=performance.now();
  window.__ccPerfResult=null;
  (function count(){ frames++;
    if(performance.now()-t0<5000) requestAnimationFrame(count);
    else window.__ccPerfResult={n:n,fps:Math.round(frames/5*10)/10,
      meshes:(function(){var c=0;window.__xmas.scene.traverse(function(m){if(m.isMesh||m.isSprite)c++;});return c;})()};
  })();
};
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init);
else init();
})();
