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
