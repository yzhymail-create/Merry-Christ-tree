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
    if(placeCtx){ if(quick&&moved<=10) moveGhostTo(e); return; } // 点一下挪挂件，拖动转镜头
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
