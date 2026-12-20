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
