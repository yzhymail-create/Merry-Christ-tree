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
   '<div class="cc-row"><label>祝福语</label><input type="text" id="cc-bbless" maxlength="30" placeholder="自己写，30字内，可不写" value="'+esc(build.blessing)+'"></div>'+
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
  if(!build){ build=newDraft(); build.sel=0; build.undo=[]; build.redo=[]; }
  if(build.parts.length>=12){ msg("零件最多 12 个，先删一个",true); return; } // R-052
  pushUndo();
  var p={t:t,x:0.25,y:0.25,z:0.1,s:0.9,c:PALETTE[build.parts.length%PALETTE.length],role:"main"};
  if(t==="plaque") p.text="平安";
  build.parts.push(p); build.sel=build.parts.length-1;
  saveDraft(); renderBuildCtl(); showPreview(buildRecipe());
}
function renderBuildCtl(){
  if(!build) return;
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
    localStorage.removeItem("cc_draft"); build={parts:[],fx:{loop:"swing",click:"stars"},name:"",blessing:"",perm:"remix",forkOf:null,sel:0,undo:[],redo:[]};
    return refreshAll("","new",0).then(function(){
      msg("拼好了！选放树上还是放地上，点位置再确认。");
      startPlace(newId,null); });
  }).then(function(){ var _q=$("cc-quota"); if(_q)_q.textContent=quotaText(); })
   .catch(function(e){ msg(e.message+"（草稿已保存，改完再提交）",true); }); // R-111
}

