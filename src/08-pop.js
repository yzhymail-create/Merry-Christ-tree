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
     /* 删除不在小卡出现：撤下在「我的」，管理员删在「管理」 */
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
    });
  /* 拖动转镜头/双指缩放走场景自带控制，点一下挪挂件 */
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
