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
   '<div class="cc-ptitle">已选「'+esc(design.name)+'」 · 点位置挪挂件，拖动转镜头，双指缩放</div>'+
   '<div class="cc-pstatus" id="cc-pstatus"></div>'+
   (moveId?'':'<label class="cc-blabel">写你的祝福语（可不写，挂上去点它能看到）</label>'+
   '<input type="text" id="cc-pbless" maxlength="30" placeholder="比如：圣诞快乐，天天开心">')+
   '<div class="cc-prow"><button class="cc-btn big cc-zone on" id="cc-ztree">放树上</button>'+
   '<button class="cc-btn big cc-zone" id="cc-zground">放地上</button></div>'+
   '<div class="cc-prow"><button class="cc-btn primary big" id="cc-pconfirm" style="flex:2">确定保存</button>'+
   '<button class="cc-btn big" id="cc-pcancel">取消</button></div>';
  $("cc-pcancel").addEventListener("click",function(){stopPlace(); if(panel)panel.hidden=false;});
  $("cc-ztree").addEventListener("click",function(){ placeCtx.zone="tree"; syncPlaceBar(); updateGhost(); });
  $("cc-zground").addEventListener("click",function(){ placeCtx.zone="ground";
    placeCtx.x=5.6; placeCtx.z=3.2; syncPlaceBar(); updateGhost(); });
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
  if(c) c.textContent="确定保存";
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
  } else msg("位置可以，点「确定保存」就存进场景。");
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
  bar.innerHTML='<div class="cc-ptitle">已保存到场景，闪的那里就是。退出也不会丢。</div>'+
   '<div class="cc-prow"><button class="cc-btn primary big" id="cc-hangok">完成</button>'+
   '<button class="cc-btn big" id="cc-hangundo">撤下重挂</button></div>';
  $("cc-hangok").addEventListener("click",function(){ bar.hidden=true;
    msg("已保存，挂件留在场景里。点它能看祝福和点赞。"); });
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
  var X=window.__xmas; if(X&&X.controls) X.controls.autoRotate=!on; /* 摆放停转，退出恢复 */
  document.body.dataset.ccLock=on?"1":"";
}

/* ===== 玩法二：搭建（R-050~R-055） ===== */
