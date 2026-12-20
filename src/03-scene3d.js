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
