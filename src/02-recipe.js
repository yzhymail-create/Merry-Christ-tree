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
