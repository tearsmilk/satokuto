/* ДомДизайн — конструктор плана дома и 3D.
   Чистый JS + Three.js (r128) + jsPDF. Без сборки, работает как статический сайт.
   Единицы измерения — сантиметры. */
(function(){
"use strict";

/* ===================== Состояние ===================== */
var S = {
  project: null,          // весь проект (этажи)
  floorId: null,          // активный этаж
  tool: "select",
  placingId: null,        // id элемента каталога при размещении
  activeTexId: null,      // выбранная текстура для применения
  selection: null,        // {type,id} выбранный объект
  view: {scale:0.45, ox:0, oy:0}, // 2D-камера: px на см + смещение
  grid: {snap:true, step:10},
  wall: {height:270, thickness:12},
  // временные состояния рисования
  draft: null,            // {type:'wall'|'room', pts:[...], last:{x,y}}
  measure: null,          // {a:{x,y}, b:{x,y}}
  drag: null,             // текущее перетаскивание
  mouse: {x:0,y:0, wx:0, wy:0},
  three: null             // объект 3D-сцены
};

function uid(){ return Math.random().toString(36).slice(2,9); }

/* Инженерные сети: цвет, пунктир, высота в 3D (см), единица, порядок */
var NETS={
  power:{name:"Розетки (сил.)", color:"#ff9800", dash:[],    h:30,  kind:"кабель"},
  light:{name:"Освещение",      color:"#ffd54f", dash:[9,6], h:255, kind:"кабель"},
  cold: {name:"Вода ХВС",       color:"#2196f3", dash:[],    h:15,  kind:"труба"},
  hot:  {name:"Вода ГВС",       color:"#e5392f", dash:[],    h:22,  kind:"труба"},
  drain:{name:"Канализация",    color:"#8d6e63", dash:[3,4], h:8,   kind:"труба", wide:true}
};
var NET_ORDER=["power","light","cold","hot","drain"];
function routesOf(ctx){ if(!ctx.routes) ctx.routes=[]; return ctx.routes; }
function routeLen(rt){ var L=0; for(var i=0;i<rt.pts.length-1;i++) L+=dist(rt.pts[i].x,rt.pts[i].y,rt.pts[i+1].x,rt.pts[i+1].y); return L; }

/* ===================== Модель проекта ===================== */
function emptyFloor(name){
  return {id:uid(), name:name||"Этаж 1", walls:[], rooms:[], openings:[], items:[], routes:[]};
}
function newProject(withSample){
  var p = {name:"Мой дом", units:"см", textures:{}, models:{}, floors:[emptyFloor("Этаж 1")]};
  S.project = p; S.floorId = p.floors[0].id;
  ensureSite();
  if(withSample){ addSampleRoom(); addSampleFurniture(); addSampleEngineering(); addSampleSite(); }
  S.selection=null; S.draft=null; S.measure=null;
  centerView();
}
var SITE_ID="__site__";
function ensureSite(){
  if(!S.project.site) S.project.site={id:SITE_ID, name:"Участок", isSite:true, walls:[], rooms:[], openings:[], items:[], routes:[]};
}
function floor(){ // активный контекст редактирования: участок или этаж дома
  if(S.floorId===SITE_ID){ ensureSite(); return S.project.site; }
  var f = S.project.floors.filter(function(x){return x.id===S.floorId;})[0];
  return f || S.project.floors[0];
}
function floorHeight(f){ var h=0; f.walls.forEach(function(w){ if(w.height>h)h=w.height; }); return h||270; }
function addSampleRoom(){
  var f=floor(), H=S.wall.height, T=S.wall.thickness;
  var pts=[{x:0,y:0},{x:500,y:0},{x:500,y:400},{x:0,y:400}];
  for(var i=0;i<4;i++){
    var a=pts[i], b=pts[(i+1)%4];
    f.walls.push({id:uid(), x1:a.x,y1:a.y, x2:b.x,y2:b.y, thickness:T, height:H, texId:null, color:"#d7dce3"});
  }
  f.rooms.push({id:uid(), name:"Комната", pts:pts.map(function(p){return {x:p.x,y:p.y};}), floorTexId:null, floorColor:"#3a4150", texSize:60, texMode:"tile"});
  // дверь в первой стене
  f.openings.push({id:uid(), wallId:f.walls[0].id, t:0.5, width:90, height:200, sill:0, type:"door", swing:1});
  // окно во второй
  f.openings.push({id:uid(), wallId:f.walls[1].id, t:0.5, width:140, height:120, sill:90, type:"window"});
}
function addSampleFurniture(){
  var f=S.project.floors[0];
  function put(id,x,y,rot){ var d=CATALOG_INDEX[id]; f.items.push({id:uid(),type:id,x:x,y:y,rot:rot||0,color:d.color,w:d.w,d:d.d,h:d.h,texId:null,texSize:40}); }
  put("sofa",160,350,0); put("table",250,210,0); put("chair",205,150,180); put("chair",295,150,180);
  put("tv",250,32,0); put("wardrobe",440,75,0);
}
function addSampleEngineering(){
  var f=S.project.floors[0];
  function put(id,x,y){ var d=CATALOG_INDEX[id]; var it={id:uid(),type:id,x:x,y:y,rot:0,color:d.color}; if(d.kind==="furniture"){it.w=d.w;it.d=d.d;it.h=d.h;it.texId=null;it.texSize=40;} f.items.push(it); return it; }
  put("panel",40,45); put("outlet",150,12); put("outlet",488,150); put("switch",60,120); put("lightC",250,200);
  f.routes=[
    {id:uid(), net:"power", label:"Розетки", pts:[{x:40,y:45},{x:150,y:45},{x:150,y:12}]},
    {id:uid(), net:"power", label:"Розетки", pts:[{x:40,y:45},{x:488,y:45},{x:488,y:150}]},
    {id:uid(), net:"light", label:"Свет", pts:[{x:60,y:120},{x:60,y:200},{x:250,y:200}]}
  ];
}
function addSampleSite(){
  ensureSite(); var s=S.project.site;
  var P=[{x:-500,y:-400},{x:1100,y:-400},{x:1100,y:800},{x:-500,y:800}];
  s.rooms.push({id:uid(), name:"Газон", pts:P.map(function(p){return {x:p.x,y:p.y};}), floorTexId:null, floorColor:"#6f9e54", texSize:100, texMode:"tile"});
  for(var i=0;i<4;i++){ var a=P[i], b=P[(i+1)%4];
    s.walls.push({id:uid(), x1:a.x,y1:a.y,x2:b.x,y2:b.y, thickness:6, height:150, texId:null, color:"#7a6a55"}); }
  function put(id,x,y){ var d=CATALOG_INDEX[id]; s.items.push({id:uid(),type:id,x:x,y:y,rot:0,color:d.color,w:d.w,d:d.d,h:d.h,texId:null,texSize:40}); }
  put("tree",-300,-200); put("conifer",900,-220); put("tree_sm",-320,650); put("bush",700,650);
  put("bench",250,620); put("lamp",-300,500);
}

/* ===================== Хранение ===================== */
var LS_KEY="domdesign.project.v1";
function save(){ try{ localStorage.setItem(LS_KEY, JSON.stringify(S.project)); }catch(e){} }
function load(){
  try{ var s=localStorage.getItem(LS_KEY); if(s){ S.project=JSON.parse(s); S.floorId=S.project.floors[0].id; return true; } }catch(e){}
  return false;
}
function downloadJSON(){
  var blob=new Blob([JSON.stringify(S.project,null,2)],{type:"application/json"});
  var a=document.createElement("a"); a.href=URL.createObjectURL(blob);
  a.download=(S.project.name||"dom")+".json"; a.click(); setTimeout(function(){URL.revokeObjectURL(a.href);},2000);
}

/* ===================== Геометрия ===================== */
function dist(x1,y1,x2,y2){ var dx=x2-x1, dy=y2-y1; return Math.sqrt(dx*dx+dy*dy); }
function segInfo(px,py,x1,y1,x2,y2){
  var dx=x2-x1, dy=y2-y1, L2=dx*dx+dy*dy;
  var t = L2? ((px-x1)*dx+(py-y1)*dy)/L2 : 0;
  t=Math.max(0,Math.min(1,t));
  var cx=x1+t*dx, cy=y1+t*dy;
  return {t:t, cx:cx, cy:cy, dist:dist(px,py,cx,cy)};
}
function rot(px,py,cx,cy,deg){
  var r=deg*Math.PI/180, c=Math.cos(r), s=Math.sin(r);
  var x=px-cx, y=py-cy;
  return {x:cx+x*c-y*s, y:cy+x*s+y*c};
}
function pointInPoly(px,py,pts){
  var inside=false;
  for(var i=0,j=pts.length-1;i<pts.length;j=i++){
    var xi=pts[i].x, yi=pts[i].y, xj=pts[j].x, yj=pts[j].y;
    if(((yi>py)!=(yj>py)) && (px < (xj-xi)*(py-yi)/(yj-yi)+xi)) inside=!inside;
  }
  return inside;
}
function polyArea(pts){ var a=0; for(var i=0,j=pts.length-1;i<pts.length;j=i++){ a+=(pts[j].x+pts[i].x)*(pts[j].y-pts[i].y);} return Math.abs(a/2); }
function polyCentroid(pts){ var x=0,y=0; pts.forEach(function(p){x+=p.x;y+=p.y;}); return {x:x/pts.length,y:y/pts.length}; }
function bounds(){
  var f=floor(), minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9, any=false;
  function ext(x,y){ any=true; if(x<minx)minx=x; if(y<miny)miny=y; if(x>maxx)maxx=x; if(y>maxy)maxy=y; }
  f.walls.forEach(function(w){ ext(w.x1,w.y1); ext(w.x2,w.y2); });
  f.rooms.forEach(function(r){ r.pts.forEach(function(p){ext(p.x,p.y);}); });
  f.items.forEach(function(it){ ext(it.x,it.y); });
  if(!any){ return {minx:-100,miny:-100,maxx:600,maxy:500}; }
  return {minx:minx,miny:miny,maxx:maxx,maxy:maxy};
}
function boundsAll(){
  var minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9, any=false;
  function ext(x,y){ any=true; if(x<minx)minx=x; if(y<miny)miny=y; if(x>maxx)maxx=x; if(y>maxy)maxy=y; }
  var ctxs=S.project.floors.slice(); if(S.project.site) ctxs.push(S.project.site);
  ctxs.forEach(function(f){
    f.walls.forEach(function(w){ ext(w.x1,w.y1); ext(w.x2,w.y2); });
    f.rooms.forEach(function(r){ r.pts.forEach(function(p){ext(p.x,p.y);}); });
    f.items.forEach(function(it){ ext(it.x,it.y); });
  });
  if(!any){ return {minx:-100,miny:-100,maxx:600,maxy:500}; }
  return {minx:minx,miny:miny,maxx:maxx,maxy:maxy};
}

/* ===================== 2D камера ===================== */
var c2 = document.getElementById("canvas2d");
var ctx = c2.getContext("2d");
function S2X(wx){ return wx*S.view.scale + S.view.ox; }
function S2Y(wy){ return wy*S.view.scale + S.view.oy; }
function W2X(sx){ return (sx - S.view.ox)/S.view.scale; }
function W2Y(sy){ return (sy - S.view.oy)/S.view.scale; }
function centerView(){
  var b=bounds(), w=c2.clientWidth||800, h=c2.clientHeight||600;
  var bw=(b.maxx-b.minx)||800, bh=(b.maxy-b.miny)||600;
  var sc=Math.min(w/(bw*1.3), h/(bh*1.3));
  S.view.scale=Math.max(0.08, Math.min(3, sc));
  var cx=(b.minx+b.maxx)/2, cy=(b.miny+b.maxy)/2;
  S.view.ox=w/2 - cx*S.view.scale;
  S.view.oy=h/2 - cy*S.view.scale;
}
function snap(p){
  var out={x:p.x,y:p.y};
  // привязка к существующим узлам стен
  var f=floor(), best=14/S.view.scale, bp=null;
  f.walls.forEach(function(w){
    [[w.x1,w.y1],[w.x2,w.y2]].forEach(function(e){
      var d=dist(p.x,p.y,e[0],e[1]); if(d<best){best=d; bp={x:e[0],y:e[1]};}
    });
  });
  // привязка к точкам устройств (щиток, розетки, символы) — удобно для трасс
  f.items.forEach(function(it){ var def=CATALOG_INDEX[it.type]||{}; if(def.kind==="symbol"){ var d=dist(p.x,p.y,it.x,it.y); if(d<best){best=d; bp={x:it.x,y:it.y};} } });
  if(bp) return bp;
  if(S.grid.snap){ var g=S.grid.step; out.x=Math.round(p.x/g)*g; out.y=Math.round(p.y/g)*g; }
  return out;
}

/* ===================== Отрисовка 2D ===================== */
var THEME_SCREEN={bg:"#171a1f",grid:"#232832",gridHi:"#2c333f",wall:"#cdd3db",wallLine:"#8b95a3",
  room:"#2a313c",roomLine:"#3a414b",text:"#e6e9ee",dim:"#6fb0ff",sel:"#ffd54f",open:"#171a1f",symbol:"#ffb300"};
var THEME_PRINT={bg:"#ffffff",grid:"#eef1f4",gridHi:"#e2e7ec",wall:"#333333",wallLine:"#000000",
  room:"#f7f9fb",roomLine:"#c3ccd4",text:"#111111",dim:"#1455c0",sel:"#1455c0",open:"#ffffff",symbol:"#b26a00"};

function resize2D(){
  var dpr=Math.min(window.devicePixelRatio||1,2);
  var w=c2.clientWidth, h=c2.clientHeight;
  c2.width=Math.max(1,Math.round(w*dpr)); c2.height=Math.max(1,Math.round(h*dpr));
  ctx.setTransform(dpr,0,0,dpr,0,0);
}
function fmtLen(cm){
  if(cm>=100){ return (cm/100).toFixed(cm%100?2:0).replace(/\.00$/,"")+" м"; }
  return Math.round(cm)+" см";
}

function render2D(targetCtx, theme, sx2, sy2){
  var th=theme||THEME_SCREEN;
  var X = sx2 || S2X, Y = sy2 || S2Y;
  var g=targetCtx, f=floor();
  var w=c2.clientWidth, h=c2.clientHeight;
  g.save();
  g.fillStyle=th.bg; g.fillRect(0,0,c2.width,c2.height);
  g.fillStyle=th.bg; g.fillRect(0,0,w+5,h+5);

  // сетка
  if(theme!==THEME_PRINT || true){
    var step=S.grid.step; var sStep=step*S.view.scale;
    if(sStep>6){
      var b=bounds();
      g.lineWidth=1;
      var x0=Math.floor(W2X(0)/step)*step, x1=W2X(w)+step;
      var y0=Math.floor(W2Y(0)/step)*step, y1=W2Y(h)+step;
      for(var gx=x0; gx<x1; gx+=step){ g.strokeStyle=(Math.round(gx/step)%10===0)?th.gridHi:th.grid; g.beginPath(); g.moveTo(X(gx),0); g.lineTo(X(gx),h); g.stroke(); }
      for(var gy=y0; gy<y1; gy+=step){ g.strokeStyle=(Math.round(gy/step)%10===0)?th.gridHi:th.grid; g.beginPath(); g.moveTo(0,Y(gy)); g.lineTo(w,Y(gy)); g.stroke(); }
    }
  }

  // комнаты (пол)
  f.rooms.forEach(function(r){
    g.beginPath();
    r.pts.forEach(function(p,i){ var px=X(p.x),py=Y(p.y); if(i===0)g.moveTo(px,py); else g.lineTo(px,py); });
    g.closePath();
    var pat=null;
    if(r.tile && r.tile.on){ pat=makeTilePattern(g, r.tile); }
    else if(r.floorTexId && S.project.textures[r.floorTexId] && S.project.textures[r.floorTexId]._img){
      pat=makePattern(g, S.project.textures[r.floorTexId]._img, r.texSize||60);
    }
    g.fillStyle=pat||r.floorColor||th.room; g.fill();
    g.lineWidth=1; g.strokeStyle=th.roomLine; g.stroke();
    // имя + площадь
    var c=polyCentroid(r.pts);
    g.fillStyle=th.text; g.textAlign="center"; g.textBaseline="middle";
    g.font="13px -apple-system,Arial"; g.fillText(r.name||"Комната", X(c.x), Y(c.y)-8);
    g.fillStyle=th.dim; g.font="11px -apple-system,Arial";
    g.fillText((polyArea(r.pts)/10000).toFixed(1)+" м²", X(c.x), Y(c.y)+9);
  });

  // стены
  f.walls.forEach(function(wll){
    drawWall(g, th, wll, X, Y);
  });
  // проёмы (двери/окна)
  f.openings.forEach(function(op){ drawOpening(g, th, op, X, Y); });

  // размеры стен
  f.walls.forEach(function(wll){ drawWallDim(g, th, wll, X, Y); });

  // инженерные трассы (кабели/трубы)
  routesOf(f).forEach(function(rt){ drawRoute(g, th, rt, X, Y, !!(S.selection&&S.selection.type==="route"&&S.selection.id===rt.id)); });

  // мебель и символы
  f.items.forEach(function(it){ drawItem(g, th, it, X, Y); });

  // черновик рисования
  if(S.draft){ drawDraft(g, th, X, Y); }
  // линейка
  if(S.measure && S.measure.a){
    var a=S.measure.a, bb=S.measure.b||{x:S.mouse.wx,y:S.mouse.wy};
    g.strokeStyle="#ff7043"; g.lineWidth=2; g.setLineDash([6,4]);
    g.beginPath(); g.moveTo(X(a.x),Y(a.y)); g.lineTo(X(bb.x),Y(bb.y)); g.stroke(); g.setLineDash([]);
    label(g,th,"#ff7043",fmtLen(dist(a.x,a.y,bb.x,bb.y)),(X(a.x)+X(bb.x))/2,(Y(a.y)+Y(bb.y))/2);
  }

  // выделение
  if(S.selection) drawSelection(g, th, X, Y);

  g.restore();
}

function drawWall(g, th, w, X, Y){
  g.lineCap="round";
  g.strokeStyle=th.wall; g.lineWidth=Math.max(2, w.thickness*S.view.scale);
  g.beginPath(); g.moveTo(X(w.x1),Y(w.y1)); g.lineTo(X(w.x2),Y(w.y2)); g.stroke();
  // контур
  g.strokeStyle=th.wallLine; g.lineWidth=1; g.stroke();
  // узлы
  g.fillStyle=th.wallLine;
  [[w.x1,w.y1],[w.x2,w.y2]].forEach(function(e){ g.beginPath(); g.arc(X(e[0]),Y(e[1]),2.5,0,7); g.fill(); });
}
function drawWallDim(g, th, w, X, Y){
  var L=dist(w.x1,w.y1,w.x2,w.y2); if(L<1) return;
  var mx=(w.x1+w.x2)/2, my=(w.y1+w.y2)/2;
  var ang=Math.atan2(w.y2-w.y1,w.x2-w.x1);
  // смещение подписи перпендикулярно стене
  var off=(w.thickness/2+16)/S.view.scale;
  var nx=Math.sin(ang), ny=-Math.cos(ang);
  var sx=X(mx+nx*off), sy=Y(my+ny*off);
  g.save(); g.translate(sx,sy); var a=ang; if(a>Math.PI/2||a<-Math.PI/2)a+=Math.PI; g.rotate(a);
  g.fillStyle=th.dim; g.font="11px -apple-system,Arial"; g.textAlign="center"; g.textBaseline="middle";
  g.fillText(fmtLen(L),0,0); g.restore();
}
function drawOpening(g, th, op, X, Y){
  var w=wallById(op.wallId); if(!w) return;
  var L=dist(w.x1,w.y1,w.x2,w.y2); if(L<1) return;
  var ang=Math.atan2(w.y2-w.y1,w.x2-w.x1);
  var cxw=w.x1+(w.x2-w.x1)*op.t, cyw=w.y1+(w.y2-w.y1)*op.t;
  var half=op.width/2;
  var ax=cxw-Math.cos(ang)*half, ay=cyw-Math.sin(ang)*half;
  var bx=cxw+Math.cos(ang)*half, by=cyw+Math.sin(ang)*half;
  // вырез в стене
  g.strokeStyle=th.open; g.lineCap="butt";
  g.lineWidth=Math.max(2,(w.thickness+2)*S.view.scale);
  g.beginPath(); g.moveTo(X(ax),Y(ay)); g.lineTo(X(bx),Y(by)); g.stroke();
  if(op.type==="window"){
    // окно: две параллельные линии стекла поперёк проёма
    var nx=Math.sin(ang), ny=-Math.cos(ang), o=(w.thickness/5)/S.view.scale;
    g.strokeStyle="#6fb8ff"; g.lineWidth=2;
    g.beginPath(); g.moveTo(X(ax+nx*o),Y(ay+ny*o)); g.lineTo(X(bx+nx*o),Y(by+ny*o));
    g.moveTo(X(ax-nx*o),Y(ay-ny*o)); g.lineTo(X(bx-nx*o),Y(by-ny*o)); g.stroke();
  }else{
    // дверь: полотно + дуга
    g.strokeStyle="#9fd0ff"; g.lineWidth=2;
    var sw=(op.swing||1);
    var hx=ax, hy=ay; // петли с одного края
    var leafX=hx+Math.cos(ang+sw*Math.PI/2)*op.width;
    var leafY=hy+Math.sin(ang+sw*Math.PI/2)*op.width;
    g.beginPath(); g.moveTo(X(hx),Y(hy)); g.lineTo(X(leafX),Y(leafY)); g.stroke();
    g.beginPath(); g.arc(X(hx),Y(hy), op.width*S.view.scale, ang, ang+sw*Math.PI/2, sw<0); g.stroke();
  }
}
function drawRoute(g, th, rt, X, Y, sel){
  var net=NETS[rt.net]||NETS.power; if(!rt.pts||rt.pts.length<1) return;
  g.strokeStyle=net.color; g.lineWidth=(net.wide?4:2.5)*(sel?1.4:1); g.lineCap="round"; g.lineJoin="round";
  g.setLineDash((net.dash||[]).map(function(d){return d*(sel?1:1);}));
  g.beginPath(); rt.pts.forEach(function(p,i){ i?g.lineTo(X(p.x),Y(p.y)):g.moveTo(X(p.x),Y(p.y)); }); g.stroke();
  g.setLineDash([]);
  // узлы трассы
  rt.pts.forEach(function(p,i){ g.fillStyle=net.color; g.strokeStyle="rgba(0,0,0,.35)"; g.lineWidth=1; g.beginPath(); g.arc(X(p.x),Y(p.y),sel?4.5:3,0,7); g.fill(); g.stroke(); });
  if(sel){ var L=routeLen(rt); if(rt.pts.length>=2){ var a=rt.pts[Math.floor((rt.pts.length-1)/2)], b=rt.pts[Math.floor((rt.pts.length-1)/2)+1]||a; label(g,th,net.color,fmtLen(L),(X(a.x)+X(b.x))/2,(Y(a.y)+Y(b.y))/2); } }
}
function drawItem(g, th, it, X, Y){
  var def=CATALOG_INDEX[it.type]||{};
  if(def.o3d==="tree"||def.o3d==="conifer"||def.o3d==="bush"||def.o3d==="flowerbed"){
    var R=Math.max(3,(it.w||def.w||100)/2*S.view.scale);
    g.globalAlpha=0.85; g.fillStyle=it.color||def.color||"#4c8a3a";
    g.beginPath(); g.arc(X(it.x),Y(it.y),R,0,7); g.fill(); g.globalAlpha=1;
    g.strokeStyle="rgba(0,40,0,.55)"; g.lineWidth=1.5; g.stroke();
    g.fillStyle="rgba(0,35,0,.55)"; g.beginPath(); g.arc(X(it.x),Y(it.y),Math.max(2,R*0.14),0,7); g.fill();
    return;
  }
  if(def.o3d==="lamp"){
    g.fillStyle=it.color||def.color||"#ffd54f"; g.strokeStyle="rgba(0,0,0,.45)"; g.lineWidth=1;
    g.beginPath(); g.arc(X(it.x),Y(it.y),8,0,7); g.fill(); g.stroke();
    g.fillStyle="#333"; g.font="11px -apple-system,Arial"; g.textAlign="center"; g.textBaseline="middle"; g.fillText("☀", X(it.x), Y(it.y)+1);
    return;
  }
  if(def.kind==="symbol"){
    var r=12;
    g.fillStyle=it.color||def.color||th.symbol; g.strokeStyle="rgba(0,0,0,.4)"; g.lineWidth=1;
    g.beginPath(); g.arc(X(it.x),Y(it.y),r,0,7); g.fill(); g.stroke();
    g.fillStyle="#1a1a1a"; g.font="13px -apple-system,Arial"; g.textAlign="center"; g.textBaseline="middle";
    g.fillText(def.ico||"•", X(it.x), Y(it.y)+1);
    return;
  }
  var w=(it.w||def.w||50), d=(it.d||def.d||50);
  g.save(); g.translate(X(it.x),Y(it.y)); g.rotate((it.rot||0)*Math.PI/180);
  var pw=w*S.view.scale, pd=d*S.view.scale;
  var pat=null;
  if(it.texId && S.project.textures[it.texId] && S.project.textures[it.texId]._img){ pat=makePattern(g,S.project.textures[it.texId]._img, it.texSize||40, true); }
  g.fillStyle=pat||it.color||def.color||"#90a4ae"; g.strokeStyle="rgba(0,0,0,.45)"; g.lineWidth=1;
  roundRect(g,-pw/2,-pd/2,pw,pd,Math.min(6,pw/6)); g.fill(); g.stroke();
  // метка «перёд»
  g.strokeStyle="rgba(255,255,255,.4)"; g.beginPath(); g.moveTo(-pw/2,pd/2); g.lineTo(0,pd/2-Math.min(10,pd/3)); g.lineTo(pw/2,pd/2); g.stroke();
  g.restore();
  g.fillStyle=th.text; g.font="10px -apple-system,Arial"; g.textAlign="center"; g.textBaseline="middle";
  if(Math.min(pw,pd)>26) g.fillText(def.name||it.type, X(it.x), Y(it.y));
}
function drawDraft(g, th, X, Y){
  var d=S.draft; var dc=(d.type==="route" && NETS[d.net])?NETS[d.net].color:th.sel;
  g.strokeStyle=dc; g.lineWidth=2; g.setLineDash([5,4]);
  g.beginPath();
  d.pts.forEach(function(p,i){ if(i===0)g.moveTo(X(p.x),Y(p.y)); else g.lineTo(X(p.x),Y(p.y)); });
  var cur=snap({x:S.mouse.wx,y:S.mouse.wy});
  g.lineTo(X(cur.x),Y(cur.y)); g.stroke(); g.setLineDash([]);
  d.pts.forEach(function(p){ g.fillStyle=th.sel; g.beginPath(); g.arc(X(p.x),Y(p.y),3.5,0,7); g.fill(); });
  if(d.pts.length){
    var last=d.pts[d.pts.length-1];
    label(g,th,th.sel,fmtLen(dist(last.x,last.y,cur.x,cur.y)),(X(last.x)+X(cur.x))/2,(Y(last.y)+Y(cur.y))/2);
  }
}
function drawSelection(g, th, X, Y){
  var sel=S.selection, f=floor();
  g.strokeStyle=th.sel; g.lineWidth=2;
  if(sel.type==="wall"){ var w=wallById(sel.id); if(w){ g.beginPath(); g.moveTo(X(w.x1),Y(w.y1)); g.lineTo(X(w.x2),Y(w.y2)); g.stroke(); } }
  else if(sel.type==="item"){ var it=itemById(sel.id); if(it){ var def=CATALOG_INDEX[it.type]||{};
    if(def.kind==="symbol"){ g.beginPath(); g.arc(X(it.x),Y(it.y),15,0,7); g.stroke(); }
    else { var pw=(it.w||def.w||50)*S.view.scale, pd=(it.d||def.d||50)*S.view.scale;
      g.save(); g.translate(X(it.x),Y(it.y)); g.rotate((it.rot||0)*Math.PI/180); g.strokeRect(-pw/2-3,-pd/2-3,pw+6,pd+6); g.restore(); } } }
  else if(sel.type==="room"){ var r=roomById(sel.id); if(r){ g.beginPath(); r.pts.forEach(function(p,i){ if(i===0)g.moveTo(X(p.x),Y(p.y)); else g.lineTo(X(p.x),Y(p.y)); }); g.closePath(); g.stroke(); r.pts.forEach(function(p){ g.fillStyle=th.sel; g.fillRect(X(p.x)-3,Y(p.y)-3,6,6); }); } }
  else if(sel.type==="opening"){ var op=openingById(sel.id), w2=op&&wallById(op.wallId); if(op&&w2){ var cx=w2.x1+(w2.x2-w2.x1)*op.t, cy=w2.y1+(w2.y2-w2.y1)*op.t; g.beginPath(); g.arc(X(cx),Y(cy),10,0,7); g.stroke(); } }
}
function label(g,th,color,text,x,y){
  g.font="12px -apple-system,Arial"; g.textAlign="center"; g.textBaseline="middle";
  var wpx=g.measureText(text).width+8;
  g.fillStyle="rgba(10,12,16,.75)"; roundRect(g,x-wpx/2,y-9,wpx,18,5); g.fill();
  g.fillStyle=color; g.fillText(text,x,y);
}
function roundRect(g,x,y,w,h,r){ g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r); g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath(); }
var _patCache={};
function makePattern(g,img,sizeCm,isItem){
  // плитка текстуры с учётом реального размера
  var key=(img.src?img.src.slice(-20):"")+"_"+sizeCm+"_"+S.view.scale.toFixed(3);
  if(_patCache[key]) return _patCache[key];
  var px=Math.max(4, sizeCm*S.view.scale);
  var c=document.createElement("canvas"); c.width=px; c.height=px;
  c.getContext("2d").drawImage(img,0,0,px,px);
  var p=g.createPattern(c,"repeat"); _patCache[key]=p; return p;
}

/* ===== Плитка: генерация узора раскладки ===== */
function resolveTile(tile){
  var t={w:tile.w||30,h:tile.h||60,gap:(tile.gap!=null?tile.gap:0.3),gapColor:tile.gapColor||"#cfcfcf",color:tile.color||"#e8e4dc",pattern:tile.pattern||"straight",_img:null};
  if(tile.texId && S.project.textures[tile.texId]) t._img=S.project.textures[tile.texId]._img||null;
  return t;
}
function makeTileCanvas(tile, pxPerCm){
  var w=tile.w, h=tile.h, g=tile.gap;
  var cellW=w+g, cellH=h+g;
  var offs = tile.pattern==="brick"? [0,0.5] : tile.pattern==="brick3"? [0,1/3,2/3] : [0];
  var ux=cellW, uy=cellH*offs.length;
  var W=Math.max(2,Math.round(ux*pxPerCm)), H=Math.max(2,Math.round(uy*pxPerCm));
  var c=document.createElement("canvas"); c.width=W; c.height=H; var x=c.getContext("2d");
  x.fillStyle=tile.gapColor; x.fillRect(0,0,W,H);
  var tw=w*pxPerCm, th=h*pxPerCm, gp=g*pxPerCm;
  for(var r=0;r<offs.length;r++){
    var py=r*cellH*pxPerCm + gp/2;
    var baseX=offs[r]*cellW*pxPerCm + gp/2;
    for(var dx=-1;dx<=1;dx++){
      var X=baseX+dx*ux*pxPerCm;
      if(tile._img) x.drawImage(tile._img, X, py, tw, th);
      else { x.fillStyle=tile.color; x.fillRect(X,py,tw,th); }
    }
  }
  return {canvas:c, unitX:ux, unitY:uy};
}
var _tilePatCache={};
function makeTilePattern(g, tileRaw){
  var pxpc=Math.max(0.5, Math.min(6, S.view.scale));
  var tile=resolveTile(tileRaw);
  var key=JSON.stringify([tile.w,tile.h,tile.gap,tile.gapColor,tile.color,tile.pattern,tileRaw.texId,pxpc.toFixed(2),tile._img?1:0]);
  if(_tilePatCache[key]) return _tilePatCache[key];
  var tc=makeTileCanvas(tile, pxpc);
  var pat=g.createPattern(tc.canvas,"repeat");
  if(tile.pattern==="diagonal" && pat && pat.setTransform){ try{ pat.setTransform(new DOMMatrix().rotate(45)); }catch(e){} }
  _tilePatCache[key]=pat; return pat;
}
function tileThreeTex(tileRaw, kind, L, H){
  var tile=resolveTile(tileRaw);
  var tc=makeTileCanvas(tile, 8);
  var t=new THREE.CanvasTexture(tc.canvas); t.wrapS=t.wrapT=THREE.RepeatWrapping;
  if(kind==="floor") t.repeat.set(100/tc.unitX, 100/tc.unitY);
  else t.repeat.set(L/tc.unitX, H/tc.unitY);
  if(tile.pattern==="diagonal"){ t.center.set(0.5,0.5); t.rotation=Math.PI/4; }
  t.needsUpdate=true; return t;
}
/* ===== Точный раскрой плитки ===== */
function rotp(x,y,a){ var c=Math.cos(a),s=Math.sin(a); return {x:x*c-y*s, y:x*s+y*c}; }
function tileSurfaceGeom(obj,kind){
  var tile=obj.tile;
  var w=tile.w||30, h=tile.h||60, gap=(tile.gap!=null?tile.gap:0.3);
  var ang=(kind==="room" && tile.pattern==="diagonal")? -Math.PI/4 : 0;
  var poly, holes=[], areaCm2;
  if(kind==="room"){
    poly=obj.pts.map(function(p){ return ang? rotp(p.x,p.y,ang) : {x:p.x,y:p.y}; });
    areaCm2=polyArea(obj.pts);
  } else {
    var L=dist(obj.x1,obj.y1,obj.x2,obj.y2), H=obj.height;
    poly=[{x:0,y:0},{x:L,y:0},{x:L,y:H},{x:0,y:H}];
    var opArea=0;
    floor().openings.filter(function(o){return o.wallId===obj.id;}).forEach(function(o){
      var a=Math.max(0,o.t*L-o.width/2), b=Math.min(L,o.t*L+o.width/2);
      var y0=Math.max(0,o.sill), y1=Math.min(H,o.sill+o.height);
      if(b>a && y1>y0){ holes.push([{x:a,y:y0},{x:b,y:y0},{x:b,y:y1},{x:a,y:y1}]); opArea+=(b-a)*(y1-y0); }
    });
    areaCm2=L*H-opArea;
  }
  var mnx=1e9,mny=1e9,mxx=-1e9,mxy=-1e9; poly.forEach(function(p){mnx=Math.min(mnx,p.x);mny=Math.min(mny,p.y);mxx=Math.max(mxx,p.x);mxy=Math.max(mxy,p.y);});
  var offs=tile.pattern==="brick"?[0,0.5]:tile.pattern==="brick3"?[0,1/3,2/3]:[0];
  function inside(gx,gy){ if(!pointInPoly(gx,gy,poly))return false; for(var i=0;i<holes.length;i++){ if(pointInPoly(gx,gy,holes[i]))return false; } return true; }
  return {w:w,h:h,gap:gap,cellW:w+gap,cellH:h+gap,offs:offs,poly:poly,holes:holes,inside:inside,
    bbox:{minx:mnx,miny:mny,maxx:mxx,maxy:mxy},areaCm2:areaCm2,color:tile.color||"#e8e4dc",gapColor:tile.gapColor||"#cfcfcf"};
}
function tileTakeoff(G){
  var area=G.areaCm2, ta=G.w*G.h;
  if(G.cellW<1||G.cellH<1||ta<=0) return {cells:[],whole:0,cut:0,reuse:0,areaM2:area/10000,tooBig:false};
  var cellsEst=((G.bbox.maxx-G.bbox.minx)/G.cellW+2)*((G.bbox.maxy-G.bbox.miny)/G.cellH+2);
  if(cellsEst>120000){ var est=Math.ceil(area/ta); return {cells:[],whole:est,cut:0,reuse:est,areaM2:area/10000,tooBig:true}; }
  var N=cellsEst>40000?2:cellsEst>8000?3:6;
  var cells=[],whole=0,cut=0,cutFrac=0;
  var r0=Math.floor(G.bbox.miny/G.cellH)-1, r1=Math.ceil(G.bbox.maxy/G.cellH)+1;
  for(var r=r0;r<=r1;r++){
    var off=G.offs[((r%G.offs.length)+G.offs.length)%G.offs.length]*G.cellW;
    var c0=Math.floor((G.bbox.minx-off)/G.cellW)-1, c1=Math.ceil((G.bbox.maxx-off)/G.cellW)+1;
    for(var c=c0;c<=c1;c++){
      var x0=c*G.cellW+off+G.gap/2, y0=r*G.cellH+G.gap/2, x1=x0+G.w, y1=y0+G.h;
      var inc=0;
      for(var i=0;i<N;i++) for(var j=0;j<N;j++){ if(G.inside(x0+(i+0.5)/N*G.w, y0+(j+0.5)/N*G.h)) inc++; }
      if(inc===0) continue;
      var frac=inc/(N*N);
      var corners=G.inside(x0,y0)&&G.inside(x1,y0)&&G.inside(x1,y1)&&G.inside(x0,y1);
      var st=(frac>=0.999&&corners)?"whole":"cut";
      if(st==="whole") whole++; else { cut++; cutFrac+=frac; }
      cells.push({x0:x0,y0:y0,state:st});
    }
  }
  return {cells:cells,whole:whole,cut:cut,reuse:whole+Math.ceil(cutFrac),areaM2:area/10000,tooBig:false};
}
function tileQty(obj,kind){
  if(!obj.tile) return "";
  var G=tileSurfaceGeom(obj,kind), t=tileTakeoff(G);
  if(t.tooBig) return "Площадь "+t.areaM2.toFixed(2)+" м² · ~"+t.whole+" шт (слишком мелкая плитка для точного раскроя)";
  return "Площадь "+t.areaM2.toFixed(2)+" м² · целых "+t.whole+" · резаных "+t.cut+" · итого "+(t.whole+t.cut)+" шт";
}
function openTilePreview(){
  var sel=S.selection; if(!sel||(sel.type!=="room"&&sel.type!=="wall"))return;
  var obj=sel.type==="room"?roomById(sel.id):wallById(sel.id);
  if(!obj||!obj.tile||!obj.tile.on){ setStatus("Включи плитку, чтобы увидеть развёртку"); return; }
  var G=tileSurfaceGeom(obj,sel.type), T=tileTakeoff(G);
  var ov=document.getElementById("tilePrev");
  if(!ov){ ov=document.createElement("div"); ov.id="tilePrev";
    ov.innerHTML='<div class="tp-box"><div class="tp-head"></div><canvas class="tp-canvas"></canvas><div class="tp-foot"><button class="tp-close">Закрыть</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener("click",function(e){ if(e.target===ov||e.target.className==="tp-close") ov.style.display="none"; });
  }
  ov.style.display="flex";
  var legend='<span class="tp-legend"><span><i style="background:'+G.color+'"></i>целая</span><span><i style="background:#e8894a"></i>подрез</span></span>';
  ov.querySelector(".tp-head").innerHTML='<b>Развёртка плитки — '+(sel.type==="room"?(obj.name||"пол"):"стена")+'</b>'+legend
    +'<br><span class="st">Площадь '+T.areaM2.toFixed(2)+' м² · целых '+T.whole+' · резаных '+T.cut+' · итого к покупке '+(T.whole+T.cut)+' шт · мин. с повторным раскроем ≈ '+T.reuse+' шт</span>';
  drawTilePreview(ov.querySelector(".tp-canvas"),G,T);
}
function drawTilePreview(cv,G,T){
  var maxW=Math.min(900, window.innerWidth-80), maxH=Math.min(560, window.innerHeight-200);
  var bw=(G.bbox.maxx-G.bbox.minx)||100, bh=(G.bbox.maxy-G.bbox.miny)||100, pad=26;
  var sc=Math.min((maxW-2*pad)/bw,(maxH-2*pad)/bh);
  var W=Math.round(bw*sc+2*pad), H=Math.round(bh*sc+2*pad);
  cv.width=W; cv.height=H; var g=cv.getContext("2d");
  var ox=pad-G.bbox.minx*sc, oy=pad-G.bbox.miny*sc;
  function X(x){return x*sc+ox;} function Y(y){return y*sc+oy;}
  g.fillStyle="#20252c"; g.fillRect(0,0,W,H);
  g.save();
  g.beginPath(); G.poly.forEach(function(p,i){ i?g.lineTo(X(p.x),Y(p.y)):g.moveTo(X(p.x),Y(p.y)); }); g.closePath();
  G.holes.forEach(function(h){ h.forEach(function(p,i){ i?g.lineTo(X(p.x),Y(p.y)):g.moveTo(X(p.x),Y(p.y)); }); g.closePath(); });
  g.clip("evenodd");
  g.fillStyle=G.gapColor; g.fillRect(X(G.bbox.minx)-10,Y(G.bbox.miny)-10,bw*sc+20,bh*sc+20);
  T.cells.forEach(function(cell){ g.fillStyle=cell.state==="whole"?G.color:"#e8894a"; g.fillRect(X(cell.x0),Y(cell.y0),G.w*sc,G.h*sc); });
  g.restore();
  g.strokeStyle="#cfd6df"; g.lineWidth=2; g.beginPath(); G.poly.forEach(function(p,i){ i?g.lineTo(X(p.x),Y(p.y)):g.moveTo(X(p.x),Y(p.y)); }); g.closePath(); g.stroke();
  g.strokeStyle="#9fb3c8"; g.lineWidth=1.5; G.holes.forEach(function(h){ g.beginPath(); h.forEach(function(p,i){ i?g.lineTo(X(p.x),Y(p.y)):g.moveTo(X(p.x),Y(p.y)); }); g.closePath(); g.stroke(); });
}

/* ===================== Поиск объектов ===================== */
function wallById(id){ return floor().walls.filter(function(w){return w.id===id;})[0]; }
function roomById(id){ return floor().rooms.filter(function(r){return r.id===id;})[0]; }
function itemById(id){ return floor().items.filter(function(i){return i.id===id;})[0]; }
function openingById(id){ return floor().openings.filter(function(o){return o.id===id;})[0]; }
function routeById(id){ return routesOf(floor()).filter(function(r){return r.id===id;})[0]; }

function hitTest(wx,wy){
  var f=floor(), tolP=8/S.view.scale;
  // символы и мебель (сверху)
  for(var i=f.items.length-1;i>=0;i--){ var it=f.items[i], def=CATALOG_INDEX[it.type]||{};
    if(def.kind==="symbol"){ if(dist(wx,wy,it.x,it.y) < 16/S.view.scale) return {type:"item",id:it.id}; }
    else { var p=rot(wx,wy,it.x,it.y,-(it.rot||0)); var w=(it.w||def.w||50)/2, d=(it.d||def.d||50)/2;
      if(Math.abs(p.x-it.x)<=w && Math.abs(p.y-it.y)<=d) return {type:"item",id:it.id}; } }
  // проёмы
  for(var o=f.openings.length-1;o>=0;o--){ var op=f.openings[o], wl=wallById(op.wallId); if(!wl)continue;
    var cx=wl.x1+(wl.x2-wl.x1)*op.t, cy=wl.y1+(wl.y2-wl.y1)*op.t; if(dist(wx,wy,cx,cy)<Math.max(op.width/2, 12/S.view.scale)) return {type:"opening",id:op.id}; }
  // трассы сетей
  var rr=routesOf(f);
  for(var q=rr.length-1;q>=0;q--){ var rt=rr[q]; for(var s=0;s<rt.pts.length-1;s++){ var si2=segInfo(wx,wy,rt.pts[s].x,rt.pts[s].y,rt.pts[s+1].x,rt.pts[s+1].y); if(si2.dist<=tolP+2/S.view.scale) return {type:"route",id:rt.id}; } }
  // стены
  for(var k=f.walls.length-1;k>=0;k--){ var w2=f.walls[k]; var si=segInfo(wx,wy,w2.x1,w2.y1,w2.x2,w2.y2);
    if(si.dist <= w2.thickness/2 + tolP) return {type:"wall",id:w2.id, seg:si}; }
  // комнаты
  for(var r=f.rooms.length-1;r>=0;r--){ if(pointInPoly(wx,wy,f.rooms[r].pts)) return {type:"room",id:f.rooms[r].id}; }
  return null;
}
function findEndpoint(wx,wy){
  var f=floor(), tol=10/S.view.scale, best=tol, hit=null;
  f.walls.forEach(function(w){
    [["1",w.x1,w.y1],["2",w.x2,w.y2]].forEach(function(e){ var d=dist(wx,wy,e[1],e[2]); if(d<best){best=d; hit={wall:w,which:e[0],x:e[1],y:e[2]};} });
  });
  return hit;
}
function findRouteVertex(wx,wy){
  var tol=11/S.view.scale, best=tol, hit=null;
  routesOf(floor()).forEach(function(rt){ rt.pts.forEach(function(p,idx){ var d=dist(wx,wy,p.x,p.y); if(d<best){best=d; hit={route:rt, idx:idx};} }); });
  return hit;
}

/* ===================== Мышь / инструменты 2D ===================== */
function evWorld(e){
  var r=c2.getBoundingClientRect();
  var sx=e.clientX-r.left, sy=e.clientY-r.top;
  return {sx:sx, sy:sy, wx:W2X(sx), wy:W2Y(sy)};
}
c2.addEventListener("mousedown", onDown);
c2.addEventListener("mousemove", onMove);
window.addEventListener("mouseup", onUp);
c2.addEventListener("contextmenu", function(e){ e.preventDefault(); if(S.draft) finishDraft(); });
c2.addEventListener("wheel", function(e){
  e.preventDefault();
  var r=c2.getBoundingClientRect(), mx=e.clientX-r.left, my=e.clientY-r.top;
  var wx=W2X(mx), wy=W2Y(my);
  var f=Math.pow(1.0015, -e.deltaY);
  S.view.scale=Math.max(0.05, Math.min(5, S.view.scale*f));
  S.view.ox=mx - wx*S.view.scale; S.view.oy=my - wy*S.view.scale;
  _patCache={}; _tilePatCache={}; requestDraw();
},{passive:false});

var panning=null;
function onDown(e){
  var p=evWorld(e);
  // панорамирование: средняя кнопка или пробел-зажат или ПКМ без черновика
  if(e.button===1 || (e.button===2 && !S.draft) || (e.button===0 && S.spaceDown)){
    panning={sx:e.clientX, sy:e.clientY, ox:S.view.ox, oy:S.view.oy}; return;
  }
  if(e.button!==0) return;
  var sp=snap({x:p.wx,y:p.wy});

  if(S.tool==="wall" || S.tool==="room"){
    if(!S.draft) S.draft={type:S.tool, pts:[sp]};
    else {
      // замыкание у первой точки
      if(S.draft.pts.length>=2 && dist(sp.x,sp.y,S.draft.pts[0].x,S.draft.pts[0].y) < 12/S.view.scale){ finishDraft(true); return; }
      S.draft.pts.push(sp);
    }
    requestDraw(); return;
  }
  if(S.tool==="route"){
    if(!S.draft) S.draft={type:"route", net:S.routeNet, pts:[sp]};
    else S.draft.pts.push(sp);
    requestDraw(); return;
  }
  if(S.tool==="measure"){
    if(!S.measure || S.measure.b){ S.measure={a:sp, b:null}; } else { S.measure.b=sp; }
    requestDraw(); return;
  }
  if(S.tool==="door" || S.tool==="window"){
    var hit=hitTest(p.wx,p.wy);
    if(hit && hit.type==="wall"){ addOpening(hit.id, hit.seg.t, S.tool); }
    else setStatus("Кликни по стене, чтобы поставить "+(S.tool==="door"?"дверь":"окно"));
    return;
  }
  if(S.tool==="place" && S.placingId){
    placeItem(S.placingId, sp.x, sp.y); return;
  }
  if(S.tool==="erase"){
    var h=hitTest(p.wx,p.wy); if(h){ deleteObject(h); } return;
  }
  // SELECT
  var ep=findEndpoint(p.wx,p.wy);
  if(ep){ // тянем узел стены (и все совпадающие)
    S.drag={kind:"node", x0:p.wx,y0:p.wy, node:ep, group:collectNodes(ep.x,ep.y)};
    select({type:"wall", id:ep.wall.id}); return;
  }
  var rvx=findRouteVertex(p.wx,p.wy);
  if(rvx){ S.drag={kind:"routenode", route:rvx.route, idx:rvx.idx}; select({type:"route", id:rvx.route.id}); return; }
  var hh=hitTest(p.wx,p.wy);
  if(hh){ select(hh);
    S.drag={kind:"move", type:hh.type, id:hh.id, x0:p.wx, y0:p.wy, orig:snapshot(hh)};
  } else { select(null); }
  requestDraw();
}
function onMove(e){
  var p=evWorld(e);
  S.mouse.x=p.sx; S.mouse.y=p.sy; S.mouse.wx=p.wx; S.mouse.wy=p.wy;
  document.getElementById("statusCoord").textContent="X "+Math.round(p.wx)+" · Y "+Math.round(p.wy)+" см";
  if(panning){ S.view.ox=panning.ox+(e.clientX-panning.sx); S.view.oy=panning.oy+(e.clientY-panning.sy); requestDraw(); return; }
  if(S.drag){ doDrag(p); requestDraw(); return; }
  if(S.draft || S.measure) requestDraw();
}
function onUp(e){ if(panning){panning=null;} if(S.drag){ S.drag=null; save(); } }

function collectNodes(x,y){
  var list=[]; floor().walls.forEach(function(w){
    if(dist(w.x1,w.y1,x,y)<0.5) list.push({w:w,which:"1"});
    if(dist(w.x2,w.y2,x,y)<0.5) list.push({w:w,which:"2"});
  }); return list;
}
function doDrag(p){
  var d=S.drag;
  if(d.kind==="node"){
    var sp=snap({x:p.wx,y:p.wy});
    d.group.forEach(function(n){ if(n.which==="1"){n.w.x1=sp.x;n.w.y1=sp.y;} else {n.w.x2=sp.x;n.w.y2=sp.y;} });
    return;
  }
  if(d.kind==="routenode"){
    var sp2=snap({x:p.wx,y:p.wy}); d.route.pts[d.idx].x=sp2.x; d.route.pts[d.idx].y=sp2.y; return;
  }
  if(d.kind==="move"){
    var dx=p.wx-d.x0, dy=p.wy-d.y0;
    if(d.type==="item"){ var it=itemById(d.id); var np=snap({x:d.orig.x+dx,y:d.orig.y+dy}); it.x=np.x; it.y=np.y; }
    else if(d.type==="wall"){ var w=wallById(d.id); w.x1=d.orig.x1+dx; w.y1=d.orig.y1+dy; w.x2=d.orig.x2+dx; w.y2=d.orig.y2+dy; }
    else if(d.type==="room"){ var r=roomById(d.id); r.pts.forEach(function(pt,i){ pt.x=d.orig.pts[i].x+dx; pt.y=d.orig.pts[i].y+dy; }); }
    else if(d.type==="route"){ var rt=routeById(d.id); rt.pts.forEach(function(pt,i){ pt.x=d.orig.pts[i].x+dx; pt.y=d.orig.pts[i].y+dy; }); }
    else if(d.type==="opening"){ var op=openingById(d.id), wl=wallById(op.wallId); var si=segInfo(p.wx,p.wy,wl.x1,wl.y1,wl.x2,wl.y2); op.t=si.t; }
  }
}
function snapshot(hit){
  if(hit.type==="item"){ var it=itemById(hit.id); return {x:it.x,y:it.y}; }
  if(hit.type==="wall"){ var w=wallById(hit.id); return {x1:w.x1,y1:w.y1,x2:w.x2,y2:w.y2}; }
  if(hit.type==="room"){ var r=roomById(hit.id); return {pts:r.pts.map(function(p){return {x:p.x,y:p.y};})}; }
  if(hit.type==="route"){ var rt=routeById(hit.id); return {pts:rt.pts.map(function(p){return {x:p.x,y:p.y};})}; }
  return {};
}
function finishDraft(closed){
  var d=S.draft; if(!d){return;}
  var isSite=floor().isSite;
  if(d.type==="wall"){
    var pts=d.pts.slice(); if(closed) pts.push(d.pts[0]);
    var th=isSite?6:S.wall.thickness, ht=isSite?150:S.wall.height, col=isSite?"#7a6a55":"#d7dce3";
    for(var i=0;i<pts.length-1;i++){ var a=pts[i],b=pts[i+1]; if(dist(a.x,a.y,b.x,b.y)>1)
      floor().walls.push({id:uid(),x1:a.x,y1:a.y,x2:b.x,y2:b.y,thickness:th,height:ht,texId:null,color:col}); }
  } else if(d.type==="room"){
    if(d.pts.length>=3) floor().rooms.push({id:uid(), name:isSite?"Зона":"Комната", pts:d.pts.map(function(p){return {x:p.x,y:p.y};}), floorTexId:null, floorColor:isSite?"#6f9e54":"#3a4150", texSize:isSite?100:60, texMode:"tile"});
  } else if(d.type==="route"){
    if(d.pts.length>=2){ var rt={id:uid(), net:d.net||"power", label:(NETS[d.net]||NETS.power).name, pts:d.pts.map(function(p){return {x:p.x,y:p.y};})}; routesOf(floor()).push(rt); select({type:"route",id:rt.id}); }
  }
  S.draft=null; save(); requestDraw(); refreshInspector();
}

/* ===================== Действия ===================== */
function addOpening(wallId,t,type){
  var w=wallById(wallId); var op={id:uid(),wallId:wallId,t:t,type:type,
    width:type==="door"?90:140, height:type==="door"?200:120, sill:type==="door"?0:90, swing:1};
  floor().openings.push(op); select({type:"opening",id:op.id}); save(); requestDraw();
  setStatus((type==="door"?"Дверь":"Окно")+" добавлено");
}
function placeItem(typeId,x,y){
  var def=CATALOG_INDEX[typeId]; if(!def) return;
  var it={id:uid(), type:typeId, x:x, y:y, rot:0, color:def.color};
  if(def.kind==="furniture"){ it.w=def.w; it.d=def.d; it.h=def.h; it.texId=null; it.texSize=40; }
  floor().items.push(it); select({type:"item",id:it.id}); save(); requestDraw();
}
function deleteObject(sel){
  var f=floor();
  if(sel.type==="wall"){ f.walls=f.walls.filter(function(w){return w.id!==sel.id;}); f.openings=f.openings.filter(function(o){return o.wallId!==sel.id;}); }
  else if(sel.type==="room"){ f.rooms=f.rooms.filter(function(r){return r.id!==sel.id;}); }
  else if(sel.type==="item"){ f.items=f.items.filter(function(i){return i.id!==sel.id;}); }
  else if(sel.type==="opening"){ f.openings=f.openings.filter(function(o){return o.id!==sel.id;}); }
  else if(sel.type==="route"){ f.routes=routesOf(f).filter(function(r){return r.id!==sel.id;}); }
  if(S.selection && S.selection.id===sel.id) S.selection=null;
  save(); requestDraw(); refreshInspector();
}

/* ===================== Выбор + инспектор ===================== */
function select(sel){ S.selection=sel; refreshInspector(); requestDraw(); }
function refreshInspector(){
  var body=document.getElementById("inspBody");
  var sel=S.selection;
  if(!sel){ body.innerHTML='<p class="muted">Выбери объект на плане, чтобы менять его параметры.</p>'; return; }
  var html="";
  if(sel.type==="wall"){ var w=wallById(sel.id); if(!w){select(null);return;}
    html+=title("Стена")
      +numRow("Длина (см)", Math.round(dist(w.x1,w.y1,w.x2,w.y2)), "wallLen", true)
      +numRow("Толщина (см)", w.thickness, "wallTh")
      +numRow("Высота (см)", w.height, "wallH")
      +texRow("Текстура стены","wallTex", w.texId, w.color)
      +tileBlock(w,"wall")
      +delBtn();
  } else if(sel.type==="room"){ var r=roomById(sel.id);
    html+=title(floor().isSite?"Зона участка":"Комната")
      +textRow("Название", r.name||"", "roomName")
      +'<div class="row"><label>Площадь</label><b>'+(polyArea(r.pts)/10000).toFixed(2)+' м²</b></div>'
      +texRow(floor().isSite?"Покрытие":"Текстура пола","roomTex", r.floorTexId, r.floorColor)
      +numRow("Размер плитки (см)", r.texSize||60, "roomTexSize")
      +'<div class="row"><label>Быстрое покрытие</label></div>'
      +'<div class="row" style="flex-wrap:wrap;gap:5px;justify-content:flex-start">'
        +zoneBtn("Газон","#6f9e54")+zoneBtn("Плитка","#9aa0a6")+zoneBtn("Вода","#3f93c7")
        +zoneBtn("Песок","#d9c08a")+zoneBtn("Терраса","#9c7a4e")+zoneBtn("Асфальт","#4a4f55")
      +'</div>'
      +tileBlock(r,"room")
      +delBtn();
  } else if(sel.type==="item"){ var it=itemById(sel.id), def=CATALOG_INDEX[it.type]||{};
    html+=title(def.name||it.type);
    if(def.kind==="furniture"){
      html+=numRow("Ширина (см)", it.w, "itW")+numRow("Глубина (см)", it.d, "itD")+numRow("Высота (см)", it.h, "itH");
    }
    html+=numRow("Поворот (°)", it.rot||0, "itRot")
      +'<div class="row"><label>Быстрый поворот</label><span><button data-rot="-90">⟲</button> <button data-rot="90">⟳</button></span></div>';
    if(def.kind==="furniture") html+=texRow("Текстура/цвет","itTex", it.texId, it.color);
    if(def.kind==="furniture") html+=modelRow(it);
    html+=delBtn();
  } else if(sel.type==="opening"){ var op=openingById(sel.id);
    html+=title(op.type==="door"?"Дверь":"Окно")
      +numRow("Ширина (см)", op.width, "opW")+numRow("Высота (см)", op.height, "opH")
      +numRow("Низ от пола (см)", op.sill, "opSill");
    if(op.type==="door") html+='<div class="row"><label>Сторона</label><button data-swing="1">сменить</button></div>';
    html+=delBtn();
  } else if(sel.type==="route"){ var rt=routeById(sel.id); if(!rt){select(null);return;} var net=NETS[rt.net]||NETS.power;
    html+=title("Трасса — "+net.kind)
      +'<div class="row"><label>Сеть</label><select data-k="routeNet">'+NET_ORDER.map(function(k){return opt(k,NETS[k].name,rt.net);}).join("")+'</select></div>'
      +textRow("Подпись", rt.label||"", "routeLabel")
      +'<div class="row"><label>Длина</label><b style="color:'+net.color+'">'+fmtLen(routeLen(rt))+'</b></div>'
      +'<div class="row"><label>Точек</label><b>'+rt.pts.length+'</b></div>'
      +'<p class="muted" style="margin:4px 0">Тяни точки трассы, чтобы менять путь. Новая трасса: инструмент «Трасса», сеть — в панели слева.</p>'
      +delBtn();
  }
  body.innerHTML=html;
  bindInspector();
}
function title(t){ return '<div class="row"><b>'+t+'</b></div>'; }
function numRow(lbl,val,id,ro){ return '<div class="row"><label>'+lbl+'</label><input type="number" data-k="'+id+'" value="'+val+'"'+(ro?' disabled':'')+'></div>'; }
function textRow(lbl,val,id){ return '<div class="row"><label>'+lbl+'</label></div><div class="row"><input type="text" class="full" data-k="'+id+'" value="'+(val||"").replace(/"/g,'&quot;')+'"></div>'; }
function delBtn(){ return '<button class="danger wide" data-del="1" style="margin-top:8px">Удалить объект</button>'; }
function zoneBtn(name,color){ return '<button data-zone="'+color+'" style="padding:4px 8px;font-size:12px"><span class="swatch" style="width:13px;height:13px;margin-right:4px;background:'+color+'"></span>'+name+'</button>'; }
function modelRow(it){
  var models=S.project.models||{}, keys=Object.keys(models), cur=it.modelId||"";
  var opts='<option value="">— коробка —</option>'+keys.map(function(k){ return '<option value="'+k+'"'+(cur===k?" selected":"")+'>'+((models[k].name||k).replace(/</g,"&lt;"))+'</option>'; }).join("");
  var html='<div class="row" style="margin-top:4px"><label><b>Вид в 3D</b></label><label class="chk" style="margin:0"><input type="checkbox" data-detailed="1"'+(it.box?"":" checked")+'> детальная</label></div>'
    +'<div class="row"><label>Своя модель</label></div>'
    +'<div class="row"><select class="full" data-modelsel="1">'+opts+'</select></div>'
    +'<div class="row"><button class="full" data-modelload="1">Загрузить .glb / .gltf</button></div>';
  if(cur) html+='<div class="row"><button class="full" data-modelclear="1">Убрать модель (вернуть коробку)</button></div>';
  html+='<p class="muted" style="margin:2px 0">«Детальная» — встроенная модель из библиотеки. Или загрузи свой .glb (авто-масштаб под габариты).</p>';
  return html;
}
function opt(v,label,cur){ return '<option value="'+v+'"'+(cur===v?' selected':'')+'>'+label+'</option>'; }
function tileBlock(obj, kind){
  var t=obj.tile||{}; var on=!!t.on;
  var html='<div class="row" style="margin-top:4px"><label><b>Плитка (раскладка)</b></label>'
    +'<label class="chk" style="margin:0"><input type="checkbox" data-tilek="on"'+(on?' checked':'')+'> вкл</label></div>';
  if(on){
    html+='<div class="row"><label>Размер, см</label><span><input type="number" data-tilek="w" value="'+(t.w||30)+'" style="width:50px">×<input type="number" data-tilek="h" value="'+(t.h||60)+'" style="width:50px"></span></div>'
      +'<div class="row"><label>Шов, см</label><input type="number" step="0.1" min="0" data-tilek="gap" value="'+(t.gap!=null?t.gap:0.3)+'"></div>'
      +'<div class="row"><label>Раскладка</label><select data-tilek="pattern">'
        +opt("straight","Прямая",t.pattern)+opt("brick","Вразбежку ½",t.pattern)+opt("brick3","Вразбежку ⅓",t.pattern)+opt("diagonal","Диагональ",t.pattern)
      +'</select></div>'
      +'<div class="row"><label>Плитка / шов</label><span><input type="color" data-tilek="color" value="'+(t.color||"#e8e4dc")+'"> <input type="color" data-tilek="gapColor" value="'+(t.gapColor||"#cfcfcf")+'"></span></div>'
      +'<div class="row"><button class="full" data-tiletex="1">Текстура плитки = выбранная</button></div>'
      +'<div class="row"><small style="color:var(--accent2)">'+tileQty(obj,kind)+'</small></div>'
      +'<div class="row"><button class="full" data-tilepreview="1">📐 Развёртка / подрезка</button></div>';
  }
  return html;
}
function texRow(lbl,id,texId,color){
  var sw='<span class="swatch" style="background:'+(color||"#888")+'"></span>';
  var thumb = texId&&S.project.textures[texId] ? '<img src="'+S.project.textures[texId].data+'" style="width:22px;height:22px;border-radius:5px;object-fit:cover;vertical-align:middle">' : sw;
  return '<div class="row"><label>'+lbl+'</label>'+thumb+'</div>'
    +'<div class="row"><button class="full" data-applytex="'+id+'">Применить выбранную текстуру</button></div>'
    +'<div class="row"><button class="full" data-cleartex="'+id+'">Убрать текстуру</button><input type="color" data-color="'+id+'" value="'+(color||"#888888")+'"></div>';
}
function bindInspector(){
  var body=document.getElementById("inspBody");
  body.querySelectorAll("input[data-k]").forEach(function(inp){
    inp.addEventListener("change", function(){ applyField(inp.getAttribute("data-k"), inp.value); });
  });
  body.querySelectorAll("button[data-rot]").forEach(function(b){ b.addEventListener("click", function(){ var it=itemById(S.selection.id); it.rot=((it.rot||0)+parseInt(b.getAttribute("data-rot"),10)+360)%360; save(); requestDraw(); refreshInspector(); }); });
  var msel=body.querySelector("[data-modelsel]"); if(msel) msel.addEventListener("change", function(){ var it=itemById(S.selection.id); it.modelId=msel.value||null; if(it.modelId)parseModel(it.modelId); save(); requestDraw(); refreshInspector(); if(!document.getElementById("canvas3d").hidden)rebuild3D(false); });
  var mload=body.querySelector("button[data-modelload]"); if(mload) mload.addEventListener("click", function(){ S.modelTargetId=S.selection.id; document.getElementById("modelInput").click(); });
  var mclr=body.querySelector("button[data-modelclear]"); if(mclr) mclr.addEventListener("click", function(){ var it=itemById(S.selection.id); it.modelId=null; save(); requestDraw(); refreshInspector(); if(!document.getElementById("canvas3d").hidden)rebuild3D(false); });
  var mdet=body.querySelector("[data-detailed]"); if(mdet) mdet.addEventListener("change", function(){ var it=itemById(S.selection.id); it.box=!mdet.checked; save(); if(!document.getElementById("canvas3d").hidden)rebuild3D(false); });
  body.querySelectorAll("button[data-swing]").forEach(function(b){ b.addEventListener("click", function(){ var op=openingById(S.selection.id); op.swing=(op.swing||1)*-1; save(); requestDraw(); }); });
  var del=body.querySelector("button[data-del]"); if(del) del.addEventListener("click", function(){ deleteObject(S.selection); });
  body.querySelectorAll("button[data-zone]").forEach(function(b){ b.addEventListener("click", function(){ var r=roomById(S.selection.id); r.floorColor=b.getAttribute("data-zone"); r.floorTexId=null; _patCache={}; save(); requestDraw(); refreshInspector(); }); });
  body.querySelectorAll("[data-tilek]").forEach(function(inp){ inp.addEventListener("change", function(){ applyTileField(inp.getAttribute("data-tilek"), inp.type==="checkbox"?inp.checked:inp.value); }); });
  var tt=body.querySelector("button[data-tiletex]"); if(tt) tt.addEventListener("click", function(){ var o=tileObj(); if(!o)return; if(!o.tile)o.tile={on:true,w:30,h:60,gap:0.3,gapColor:"#cfcfcf",color:"#e8e4dc",texId:null,pattern:"straight"}; o.tile.texId=S.activeTexId; _tilePatCache={}; save(); requestDraw(); setStatus(S.activeTexId?"Текстура плитки задана":"Сначала выбери текстуру в списке"); });
  var tp=body.querySelector("button[data-tilepreview]"); if(tp) tp.addEventListener("click", openTilePreview);
  body.querySelectorAll("button[data-applytex]").forEach(function(b){ b.addEventListener("click", function(){ applyTex(b.getAttribute("data-applytex"), S.activeTexId); }); });
  body.querySelectorAll("button[data-cleartex]").forEach(function(b){ b.addEventListener("click", function(){ applyTex(b.getAttribute("data-cleartex"), null); }); });
  body.querySelectorAll("input[data-color]").forEach(function(inp){ inp.addEventListener("input", function(){ applyColor(inp.getAttribute("data-color"), inp.value); }); });
}
function applyField(k,v){
  var num=parseFloat(v); var sel=S.selection;
  if(k==="wallTh"){ wallById(sel.id).thickness=num; }
  else if(k==="wallH"){ wallById(sel.id).height=num; }
  else if(k==="roomName"){ roomById(sel.id).name=v; }
  else if(k==="roomTexSize"){ roomById(sel.id).texSize=num; _patCache={}; }
  else if(k==="itW"){ itemById(sel.id).w=num; }
  else if(k==="itD"){ itemById(sel.id).d=num; }
  else if(k==="itH"){ itemById(sel.id).h=num; }
  else if(k==="itRot"){ itemById(sel.id).rot=num; }
  else if(k==="opW"){ openingById(sel.id).width=num; }
  else if(k==="opH"){ openingById(sel.id).height=num; }
  else if(k==="opSill"){ openingById(sel.id).sill=num; }
  else if(k==="routeNet"){ routeById(sel.id).net=v; refreshInspector(); }
  else if(k==="routeLabel"){ routeById(sel.id).label=v; }
  save(); requestDraw();
}
function applyColor(target,color){
  var sel=S.selection;
  if(target==="wallTex") wallById(sel.id).color=color;
  else if(target==="roomTex") roomById(sel.id).floorColor=color;
  else if(target==="itTex") itemById(sel.id).color=color;
  save(); requestDraw();
}
function applyTex(target,texId){
  var sel=S.selection; if(!sel) return;
  if(target==="wallTex") wallById(sel.id).texId=texId;
  else if(target==="roomTex") roomById(sel.id).floorTexId=texId;
  else if(target==="itTex") itemById(sel.id).texId=texId;
  _patCache={}; save(); requestDraw(); refreshInspector();
  setStatus(texId?"Текстура применена":"Текстура убрана");
}
function tileObj(){ var sel=S.selection; if(!sel)return null; if(sel.type==="room")return roomById(sel.id); if(sel.type==="wall")return wallById(sel.id); return null; }
function applyTileField(k,v){
  var o=tileObj(); if(!o) return;
  if(!o.tile) o.tile={on:false,w:30,h:60,gap:0.3,gapColor:"#cfcfcf",color:"#e8e4dc",texId:null,pattern:"straight"};
  if(k==="on"){ o.tile.on=!!v; }
  else if(k==="pattern"||k==="color"||k==="gapColor"){ o.tile[k]=v; }
  else { o.tile[k]=parseFloat(v)||0; }
  _tilePatCache={}; save(); requestDraw();
  if(k==="on") refreshInspector(); else updateTileQty();
}
function updateTileQty(){
  var o=tileObj(); if(!o||!o.tile) return;
  var el=document.querySelector("#inspBody small"); if(el) el.textContent=tileQty(o, S.selection.type);
}

/* ===================== Текстуры ===================== */
function addTexture(file){
  var reader=new FileReader();
  reader.onload=function(){
    var id=uid(); var img=new Image();
    img.onload=function(){ S.project.textures[id]._img=img; _patCache={}; requestDraw(); };
    S.project.textures[id]={name:file.name, data:reader.result, _img:null};
    img.src=reader.result;
    S.activeTexId=id; save(); renderTextureList();
  };
  reader.readAsDataURL(file);
}
function renderTextureList(){
  var el=document.getElementById("textureList"); el.innerHTML="";
  Object.keys(S.project.textures).forEach(function(id){
    var t=S.project.textures[id];
    if(!t._img){ var im=new Image(); im.onload=(function(ii){return function(){S.project.textures[ii]._img=im;_patCache={};requestDraw();};})(id); im.src=t.data; }
    var d=document.createElement("div"); d.className="tex"+(S.activeTexId===id?" active":"");
    d.innerHTML='<img src="'+t.data+'"><div class="nm">'+t.name+'</div>';
    d.addEventListener("click", function(){ S.activeTexId=id; renderTextureList(); setStatus("Текстура выбрана — жми «Применить» в свойствах объекта"); });
    el.appendChild(d);
  });
}

/* ===== Готовые 3D-модели (.glb/.gltf) ===== */
var _modelCache={}, _gltf=null;
function dataURLtoAB(dataURL){ var b=atob(dataURL.split(",")[1]); var n=b.length, u=new Uint8Array(n); for(var i=0;i<n;i++)u[i]=b.charCodeAt(i); return u.buffer; }
function parseModel(id){
  if(_modelCache[id]) return;
  var md=S.project.models&&S.project.models[id]; if(!md){ return; }
  _modelCache[id]="loading";
  try{
    if(!_gltf) _gltf=new THREE.GLTFLoader();
    _gltf.parse(dataURLtoAB(md.data), "", function(gltf){
      _modelCache[id]={scene: gltf.scene || (gltf.scenes&&gltf.scenes[0])};
      if(S.three && !document.getElementById("canvas3d").hidden) rebuild3D(false);
    }, function(){ _modelCache[id]="error"; setStatus("Не удалось прочитать модель (нужен .glb)"); });
  }catch(e){ _modelCache[id]="error"; }
}
function addModel(file, targetItemId){
  var reader=new FileReader();
  reader.onload=function(){
    var id=uid();
    if(!S.project.models) S.project.models={};
    S.project.models[id]={name:file.name, data:reader.result};
    delete _modelCache[id];
    if(targetItemId){ var it=itemById(targetItemId); if(it) it.modelId=id; }
    parseModel(id); save(); requestDraw(); refreshInspector();
    setStatus("Модель загружена: "+file.name);
  };
  reader.readAsDataURL(file);
}

/* ===================== 3D ===================== */
function build3D(){
  var host=document.getElementById("canvas3d");
  if(!S.three){
    var renderer=new THREE.WebGLRenderer({canvas:host, antialias:true, preserveDrawingBuffer:true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    if(THREE.sRGBEncoding!==undefined) renderer.outputEncoding=THREE.sRGBEncoding;
    var scene=new THREE.Scene(); scene.background=new THREE.Color(0xaccbe6);
    var camera=new THREE.PerspectiveCamera(55,1,0.05,2000);
    var controls=new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping=true; controls.dampingFactor=0.12; controls.screenSpacePanning=false;
    scene.add(new THREE.HemisphereLight(0xffffff,0x4b5566,0.95));
    var sun=new THREE.DirectionalLight(0xffffff,0.75); sun.position.set(8,14,6); scene.add(sun);
    scene.add(new THREE.AmbientLight(0xffffff,0.25));
    S.three={renderer:renderer,scene:scene,camera:camera,controls:controls,group:null,running:false, texCache:{}};
  }
}
function texFor(id, repX, repY){
  if(!id || !S.project.textures[id]) return null;
  var t3=S.three.texCache[id];
  if(!t3){ t3=new THREE.TextureLoader().load(S.project.textures[id].data); t3.wrapS=t3.wrapT=THREE.RepeatWrapping; S.three.texCache[id]=t3; }
  var tex=t3.clone(); tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.needsUpdate=true;
  tex.repeat.set(repX||1, repY||1); return tex;
}
function rebuild3D(fit){
  var T=S.three;
  if(T.group){ T.scene.remove(T.group); disposeGroup(T.group); }
  var G=new THREE.Group(); T.group=G; T.scene.add(G);
  function m(cm){ return cm/100; }

  // террейн (земля участка)
  var b=boundsAll();
  var gcx=m((b.minx+b.maxx)/2), gcz=m((b.miny+b.maxy)/2);
  var span=Math.max((b.maxx-b.minx),(b.maxy-b.miny))/100 || 10;
  var terr=Math.max(30, span*1.8);
  var ground=new THREE.Mesh(new THREE.PlaneGeometry(terr,terr), new THREE.MeshStandardMaterial({color:0x7fa05a, roughness:1}));
  ground.rotation.x=-Math.PI/2; ground.position.set(gcx,-0.02,gcz); G.add(ground);
  var grid=new THREE.GridHelper(terr, Math.max(10,Math.round(terr)), 0x6b8f52,0x6b8f52);
  grid.material.opacity=0.18; grid.material.transparent=true; grid.position.set(gcx,0,gcz); G.add(grid);

  // участок на уровне земли, затем этажи дома стопкой
  if(S.project.site) buildContext(G, S.project.site, 0, true, m);
  var base=0;
  S.project.floors.forEach(function(f){ buildContext(G, f, base, false, m); base+=floorHeight(f); });

  if(fit) fitCamera(b);
}

function buildContext(G, ctx, baseYcm, isSite, m){
  var by=m(baseYcm);

  // полы / зоны участка
  ctx.rooms.forEach(function(r){
    var shape=new THREE.Shape();
    r.pts.forEach(function(p,i){ if(i===0)shape.moveTo(m(p.x),m(p.y)); else shape.lineTo(m(p.x),m(p.y)); });
    var geo=new THREE.ShapeGeometry(shape);
    var size=r.texSize||60;
    var mat=new THREE.MeshStandardMaterial({color:new THREE.Color(r.floorColor||"#8a929e"), roughness:0.92, side:THREE.DoubleSide});
    if(r.tile && r.tile.on){ mat.map=tileThreeTex(r.tile,"floor"); mat.color=new THREE.Color(0xffffff); }
    else { var tex=texFor(r.floorTexId, 1,1);
      if(tex){ mat.map=tex; mat.color=new THREE.Color(0xffffff); tex.repeat.set(100/size,100/size); } }
    var mesh=new THREE.Mesh(geo,mat); mesh.rotation.x=Math.PI/2; mesh.position.y=by+(isSite?0.01:0.006); G.add(mesh);
  });

  // стены / заборы с проёмами
  ctx.walls.forEach(function(w){
    var L=dist(w.x1,w.y1,w.x2,w.y2); if(L<1) return;
    var ang=Math.atan2(w.y2-w.y1, w.x2-w.x1);
    var ops=ctx.openings.filter(function(o){return o.wallId===w.id;}).map(function(o){
      return {a:o.t*L - o.width/2, b:o.t*L + o.width/2, sill:o.sill, top:o.sill+o.height};
    }).sort(function(p,q){return p.a-q.a;});
    var mat=new THREE.MeshStandardMaterial({color:new THREE.Color(w.color||(isSite?"#7a6a55":"#d7dce3")), roughness:0.95});
    if(w.tile && w.tile.on){ mat.map=tileThreeTex(w.tile,"wall", L, w.height); mat.color=new THREE.Color(0xffffff); }
    else { var tex=texFor(w.texId, L/60, w.height/60);
      if(tex){ mat.map=tex; mat.color=new THREE.Color(0xffffff); } }
    var pieces=[]; var cursor=0;
    ops.forEach(function(o){
      var oa=Math.max(0,o.a), ob=Math.min(L,o.b);
      if(oa>cursor) pieces.push({a:cursor,b:oa,y0:0,y1:w.height});
      if(o.sill>0) pieces.push({a:oa,b:ob,y0:0,y1:o.sill});
      if(o.top<w.height) pieces.push({a:oa,b:ob,y0:o.top,y1:w.height});
      cursor=Math.max(cursor,ob);
    });
    if(cursor<L) pieces.push({a:cursor,b:L,y0:0,y1:w.height});
    pieces.forEach(function(pc){
      var segL=pc.b-pc.a, segH=pc.y1-pc.y0; if(segL<=0||segH<=0) return;
      var geo=new THREE.BoxGeometry(m(segL), m(segH), m(w.thickness));
      var mesh=new THREE.Mesh(geo, mat);
      var midAlong=(pc.a+pc.b)/2;
      var cx=w.x1+Math.cos(ang)*midAlong, cy=w.y1+Math.sin(ang)*midAlong;
      mesh.position.set(m(cx), by+m((pc.y0+pc.y1)/2), m(cy));
      mesh.rotation.y=-ang; G.add(mesh);
    });
  });

  // предметы: деревья, фонари, символы, мебель
  ctx.items.forEach(function(it){
    var def=CATALOG_INDEX[it.type]||{};
    var ox=m(it.x), oz=m(it.y);
    if(def.o3d==="tree"||def.o3d==="conifer"||def.o3d==="bush"||def.o3d==="flowerbed"){
      var crownD=m(it.w||def.w||300), H=m(it.h||def.h||400);
      var cmat=new THREE.MeshStandardMaterial({color:new THREE.Color(it.color||def.color||"#4c8a3a"), roughness:1});
      if(def.o3d==="bush"||def.o3d==="flowerbed"){
        var sp=new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.05,crownD/2),10,8), cmat);
        sp.scale.y=0.7; sp.position.set(ox, by+crownD*0.34, oz); G.add(sp); return;
      }
      var trunkH=H*0.42, tr=Math.max(0.02,crownD*0.05);
      var trunk=new THREE.Mesh(new THREE.CylinderGeometry(tr,tr*1.25,trunkH,8), new THREE.MeshStandardMaterial({color:0x6b4f2a,roughness:1}));
      trunk.position.set(ox, by+trunkH/2, oz); G.add(trunk);
      var crown;
      if(def.o3d==="conifer"){ crown=new THREE.Mesh(new THREE.ConeGeometry(crownD/2, Math.max(0.1,H-trunkH), 10), cmat); crown.position.set(ox, by+trunkH+(H-trunkH)/2, oz); }
      else { crown=new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.05,crownD/2),12,10), cmat); crown.position.set(ox, by+trunkH+crownD/2*0.9, oz); }
      G.add(crown); return;
    }
    if(def.o3d==="lamp"){
      var H2=m(it.h||def.h||300), pr=m(4);
      var pole=new THREE.Mesh(new THREE.CylinderGeometry(pr,pr,H2,8), new THREE.MeshStandardMaterial({color:0x333333,roughness:0.6}));
      pole.position.set(ox, by+H2/2, oz); G.add(pole);
      var bulb=new THREE.Mesh(new THREE.SphereGeometry(m(9),10,10), new THREE.MeshStandardMaterial({color:0xfff2b0, emissive:0xffe066, emissiveIntensity:0.8}));
      bulb.position.set(ox, by+H2, oz); G.add(bulb); return;
    }
    if(def.kind==="symbol"){
      var col=new THREE.Color(it.color||def.color||"#ffb300");
      var yy = (it.type==="light"||it.type==="lightC")? m(S.wall.height-5) : (def.scat==="wt"? m(10): m(it.type==="switch"?90:30));
      var mk=new THREE.Mesh(new THREE.SphereGeometry(0.06,12,12), new THREE.MeshStandardMaterial({color:col, emissive:col.clone().multiplyScalar(0.3)}));
      mk.position.set(ox, by+yy, oz); G.add(mk); return;
    }
    // готовая 3D-модель вместо коробки
    if(it.modelId && S.project.models && S.project.models[it.modelId]){
      var cached=_modelCache[it.modelId];
      if(cached && cached.scene){
        var obj3=cached.scene.clone(true);
        var bb=new THREE.Box3().setFromObject(obj3), size=new THREE.Vector3(), ctr=new THREE.Vector3();
        bb.getSize(size); bb.getCenter(ctr);
        var tw=m(it.w||def.w||50), td=m(it.d||def.d||50), th2=m(it.h||def.h||50);
        var sc=Math.min(tw/(size.x||1), td/(size.z||1), th2/(size.y||1)); if(!isFinite(sc)||sc<=0) sc=1;
        obj3.scale.setScalar(sc);
        obj3.position.set(-ctr.x*sc, -bb.min.y*sc, -ctr.z*sc);
        var grp=new THREE.Group(); grp.add(obj3); grp.position.set(ox, by, oz); grp.rotation.y=-(it.rot||0)*Math.PI/180; G.add(grp);
        return;
      } else { parseModel(it.modelId); } // пока грузится — покажем коробку
    }
    // встроенная детальная модель (если не задана текстура и не отключено)
    if(!it.texId && !it.box && window.PROC && PROC[it.type]){
      var pm=PROC[it.type](m(it.w||def.w||50), m(it.d||def.d||50), m(it.h||def.h||50), it.color||def.color||"#b0bec5");
      pm.position.set(ox, by, oz); pm.rotation.y=-(it.rot||0)*Math.PI/180; G.add(pm); return;
    }
    var geo=new THREE.BoxGeometry(m(it.w||def.w||50), m(it.h||def.h||50), m(it.d||def.d||50));
    var mat=new THREE.MeshStandardMaterial({color:new THREE.Color(it.color||def.color||"#90a4ae"), roughness:0.8});
    var tex=texFor(it.texId, (it.w||50)/(it.texSize||40), (it.h||50)/(it.texSize||40));
    if(tex){ mat.map=tex; mat.color=new THREE.Color(0xffffff); }
    var mesh=new THREE.Mesh(geo,mat);
    mesh.position.set(ox, by+m((it.h||def.h||50)/2), oz);
    mesh.rotation.y=-(it.rot||0)*Math.PI/180; G.add(mesh);
  });

  // инженерные трассы — линии на высоте по типу сети
  routesOf(ctx).forEach(function(rt){
    if(!rt.pts||rt.pts.length<2) return;
    var net=NETS[rt.net]||NETS.power;
    var pts3=rt.pts.map(function(p){ return new THREE.Vector3(m(p.x), by+m(net.h), m(p.y)); });
    var geo=new THREE.BufferGeometry().setFromPoints(pts3);
    var line=new THREE.Line(geo, new THREE.LineBasicMaterial({color:new THREE.Color(net.color)}));
    G.add(line);
    // узлы трассы — маленькие шарики
    rt.pts.forEach(function(p){ var s=new THREE.Mesh(new THREE.SphereGeometry(0.04,8,6), new THREE.MeshStandardMaterial({color:new THREE.Color(net.color)})); s.position.set(m(p.x), by+m(net.h), m(p.y)); G.add(s); });
  });
}
function polyBounds(pts){ var a=bounds2(pts); return {w:(a.maxx-a.minx),h:(a.maxy-a.miny)}; }
function bounds2(pts){ var mnx=1e9,mny=1e9,mxx=-1e9,mxy=-1e9; pts.forEach(function(p){mnx=Math.min(mnx,p.x);mny=Math.min(mny,p.y);mxx=Math.max(mxx,p.x);mxy=Math.max(mxy,p.y);}); return {minx:mnx,miny:mny,maxx:mxx,maxy:mxy}; }
function fitCamera(b){
  var T=S.three, cx=(b.minx+b.maxx)/200, cz=(b.miny+b.maxy)/200;
  var r=Math.max((b.maxx-b.minx),(b.maxy-b.miny))/100 || 8;
  T.camera.position.set(cx+r*0.9, r*0.9+2, cz+r*1.2);
  T.controls.target.set(cx,1,cz); T.controls.update();
}
function disposeGroup(G){ G.traverse(function(o){ if(o.geometry)o.geometry.dispose(); if(o.material){ if(o.material.map)o.material.map.dispose(); o.material.dispose(); } }); }
function start3DLoop(){ var T=S.three; if(T.running)return; T.running=true; (function loop(){ if(!T.running)return; T.controls.update(); T.renderer.render(T.scene,T.camera); requestAnimationFrame(loop); })(); }
function stop3DLoop(){ if(S.three)S.three.running=false; }
function resize3D(){ if(!S.three)return; var host=document.getElementById("canvas3d"); var w=host.clientWidth,h=host.clientHeight; S.three.renderer.setSize(w,h,false); S.three.camera.aspect=w/h; S.three.camera.updateProjectionMatrix(); }

/* ===================== Экспорт ===================== */
function exportPNG(){
  // в 3D-режиме сохраняем скриншот сцены, иначе — чистый план
  if(S.three && !document.getElementById("canvas3d").hidden){
    S.three.renderer.render(S.three.scene, S.three.camera);
    var url=S.three.renderer.domElement.toDataURL("image/png");
    var a3=document.createElement("a"); a3.href=url; a3.download=(S.project.name||"dom")+"_3d.png"; a3.click();
    setStatus("Скриншот 3D сохранён"); return;
  }
  var cv=renderPrintCanvas(1600);
  var a=document.createElement("a"); a.href=cv.toDataURL("image/png"); a.download=(S.project.name||"plan")+"_план.png"; a.click();
  setStatus("План сохранён в PNG");
}
function renderPrintCanvas(targetW){
  var b=bounds(); var pad=120;
  var bw=(b.maxx-b.minx)||800, bh=(b.maxy-b.miny)||600;
  var sc=(targetW-pad*2)/bw;
  var W=targetW, H=Math.round(bh*sc+pad*2);
  var cv=document.createElement("canvas"); cv.width=W; cv.height=H;
  var g=cv.getContext("2d");
  g.fillStyle="#ffffff"; g.fillRect(0,0,W,H);
  var ox=pad - b.minx*sc, oy=pad - b.miny*sc;
  var sX=function(x){return x*sc+ox;}, sY=function(y){return y*sc+oy;};
  var savedScale=S.view.scale, savedOx=S.view.ox, savedOy=S.view.oy;
  S.view.scale=sc; S.view.ox=ox; S.view.oy=oy; _patCache={}; _tilePatCache={};
  // временно рисуем на print-canvas напрямую
  renderPrintPlan(g, sX, sY, W, H, sc);
  S.view.scale=savedScale; S.view.ox=savedOx; S.view.oy=savedOy; _patCache={}; _tilePatCache={};
  return cv;
}
function renderPrintPlan(g,sX,sY,W,H,sc){
  var th=THEME_PRINT, f=floor();
  // комнаты
  f.rooms.forEach(function(r){ g.beginPath(); r.pts.forEach(function(p,i){ i?g.lineTo(sX(p.x),sY(p.y)):g.moveTo(sX(p.x),sY(p.y)); }); g.closePath(); g.fillStyle=(r.tile&&r.tile.on)?(makeTilePattern(g,r.tile)||"#f7f9fb"):(r.floorColor&&r.floorColor!=="#3a4150"?lighten(r.floorColor):"#f7f9fb"); g.fill(); g.strokeStyle=th.roomLine; g.lineWidth=1; g.stroke();
    var c=polyCentroid(r.pts); g.fillStyle="#111"; g.textAlign="center"; g.textBaseline="middle"; g.font="14px Arial"; g.fillText(r.name||"Комната", sX(c.x), sY(c.y)-9); g.fillStyle="#1455c0"; g.font="12px Arial"; g.fillText((polyArea(r.pts)/10000).toFixed(1)+" м²", sX(c.x), sY(c.y)+9); });
  // стены
  f.walls.forEach(function(w){ g.lineCap="round"; g.strokeStyle="#222"; g.lineWidth=Math.max(2,w.thickness*sc); g.beginPath(); g.moveTo(sX(w.x1),sY(w.y1)); g.lineTo(sX(w.x2),sY(w.y2)); g.stroke(); });
  // проёмы (вырез белым)
  f.openings.forEach(function(op){ var w=wallById(op.wallId); if(!w)return; var ang=Math.atan2(w.y2-w.y1,w.x2-w.x1); var cx=w.x1+(w.x2-w.x1)*op.t, cy=w.y1+(w.y2-w.y1)*op.t; var hx=Math.cos(ang)*op.width/2, hy=Math.sin(ang)*op.width/2; g.strokeStyle="#fff"; g.lineCap="butt"; g.lineWidth=Math.max(2,(w.thickness+2)*sc); g.beginPath(); g.moveTo(sX(cx-hx),sY(cy-hy)); g.lineTo(sX(cx+hx),sY(cy+hy)); g.stroke(); g.strokeStyle="#1455c0"; g.lineWidth=1.5; g.beginPath(); g.moveTo(sX(cx-hx),sY(cy-hy)); g.lineTo(sX(cx+hx),sY(cy+hy)); g.stroke(); });
  // размеры
  f.walls.forEach(function(w){ var L=dist(w.x1,w.y1,w.x2,w.y2); if(L<1)return; var mx=(w.x1+w.x2)/2,my=(w.y1+w.y2)/2; var ang=Math.atan2(w.y2-w.y1,w.x2-w.x1); var off=(w.thickness/2+18)/sc; var nx=Math.sin(ang), ny=-Math.cos(ang); g.save(); g.translate(sX(mx+nx*off),sY(my+ny*off)); var a=ang; if(a>Math.PI/2||a<-Math.PI/2)a+=Math.PI; g.rotate(a); g.fillStyle="#1455c0"; g.font="12px Arial"; g.textAlign="center"; g.textBaseline="middle"; g.fillText(fmtLen(L),0,0); g.restore(); });
  // инженерные трассы
  routesOf(f).forEach(function(rt){ var net=NETS[rt.net]||NETS.power; if(!rt.pts||rt.pts.length<2)return; g.strokeStyle=net.color; g.lineWidth=net.wide?3:2; g.lineCap="round"; g.lineJoin="round"; g.setLineDash((net.dash||[]).map(function(d){return d;})); g.beginPath(); rt.pts.forEach(function(p,i){ i?g.lineTo(sX(p.x),sY(p.y)):g.moveTo(sX(p.x),sY(p.y)); }); g.stroke(); g.setLineDash([]); });
  // мебель/символы
  f.items.forEach(function(it){ var def=CATALOG_INDEX[it.type]||{};
    if(def.o3d==="tree"||def.o3d==="conifer"||def.o3d==="bush"||def.o3d==="flowerbed"){ var R=Math.max(3,(it.w||def.w||100)/2*sc); g.globalAlpha=0.85; g.fillStyle=it.color||def.color||"#4c8a3a"; g.beginPath(); g.arc(sX(it.x),sY(it.y),R,0,7); g.fill(); g.globalAlpha=1; g.strokeStyle="#2b5a24"; g.lineWidth=1.3; g.stroke(); return; }
    if(def.o3d==="lamp"){ g.fillStyle=it.color||def.color||"#e0a800"; g.strokeStyle="#333"; g.lineWidth=1; g.beginPath(); g.arc(sX(it.x),sY(it.y),7,0,7); g.fill(); g.stroke(); return; }
    if(def.kind==="symbol"){ g.fillStyle=it.color||def.color||"#b26a00"; g.strokeStyle="#333"; g.lineWidth=1; g.beginPath(); g.arc(sX(it.x),sY(it.y),12,0,7); g.fill(); g.stroke(); g.fillStyle="#111"; g.font="12px Arial"; g.textAlign="center"; g.textBaseline="middle"; g.fillText(def.ico||"•",sX(it.x),sY(it.y)); return; } var w=(it.w||def.w||50),d=(it.d||def.d||50); g.save(); g.translate(sX(it.x),sY(it.y)); g.rotate((it.rot||0)*Math.PI/180); var pw=w*sc,pd=d*sc; g.fillStyle="#e9edf1"; g.strokeStyle="#5a6672"; g.lineWidth=1.2; g.fillRect(-pw/2,-pd/2,pw,pd); g.strokeRect(-pw/2,-pd/2,pw,pd); g.restore(); g.fillStyle="#333"; g.font="11px Arial"; g.textAlign="center"; g.textBaseline="middle"; if(Math.min(pw,pd)>24)g.fillText(def.name||it.type,sX(it.x),sY(it.y)); });
  // рамка + штамп
  g.strokeStyle="#333"; g.lineWidth=2; g.strokeRect(20,20,W-40,H-40);
  g.fillStyle="#111"; g.textAlign="left"; g.font="bold 18px Arial"; g.fillText(S.project.name||"План", 34, 46);
  g.font="12px Arial"; g.fillStyle="#555"; g.textAlign="right";
  g.fillText("Этаж: "+floor().name+"   ·   "+new Date().toLocaleDateString()+"   ·   ДомДизайн", W-34, H-30);
}
function lighten(hex){ try{ var c=parseInt(hex.slice(1),16); var r=(c>>16)&255,gg=(c>>8)&255,b=c&255; r=Math.round(r+(255-r)*0.55); gg=Math.round(gg+(255-gg)*0.55); b=Math.round(b+(255-b)*0.55); return "rgb("+r+","+gg+","+b+")"; }catch(e){return "#f0f3f6";} }
function exportPDF(){
  var cv=renderPrintCanvas(2000);
  var jsPDF=window.jspdf.jsPDF;
  var landscape=cv.width>=cv.height;
  var pdf=new jsPDF({orientation:landscape?"landscape":"portrait", unit:"mm", format:"a4"});
  var pw=pdf.internal.pageSize.getWidth(), ph=pdf.internal.pageSize.getHeight();
  var margin=8; var availW=pw-margin*2, availH=ph-margin*2;
  var ratio=Math.min(availW/cv.width, availH/cv.height);
  var iw=cv.width*ratio, ih=cv.height*ratio;
  pdf.addImage(cv.toDataURL("image/jpeg",0.92),"JPEG",(pw-iw)/2,(ph-ih)/2,iw,ih);
  pdf.save((S.project.name||"plan")+"_план.pdf");
}

/* ===================== Рендер-петля 2D ===================== */
var needDraw=true;
function requestDraw(){ needDraw=true; }
function tick(){ if(needDraw && !document.getElementById("canvas2d").hidden){ render2D(ctx, THEME_SCREEN); needDraw=false; } requestAnimationFrame(tick); }

/* ===================== UI ===================== */
function setStatus(t){ document.getElementById("statusInfo").textContent=t; }
function setTool(t){
  S.tool=t; if(t!=="place") S.placingId=null; if(t!=="wall"&&t!=="room")S.draft=null;
  document.querySelectorAll("#toolbar .tool").forEach(function(b){ b.classList.toggle("active", b.getAttribute("data-tool")===t); });
  document.querySelectorAll(".cat-item").forEach(function(b){ b.classList.remove("active"); });
  var hints={select:"Клик — выбрать · тяни узлы/объекты · колесо — зум · пробел+тащи — панорама",
    wall:"Клик — точки стены · клик по старту или ПКМ — завершить",
    room:"Обведи комнату кликами · клик по старту — замкнуть пол",
    door:"Клик по стене — поставить дверь", window:"Клик по стене — поставить окно",
    measure:"Два клика — измерить расстояние", erase:"Клик по объекту — удалить",
    route:"Трасса: клики — путь кабеля/трубы · ПКМ/Enter — завершить · сеть выбери слева",
    place:"Клик на плане — поставить элемент каталога"};
  document.getElementById("hint2d").textContent=hints[t]||"";
  requestDraw();
}
function buildNetUI(){
  var sel=document.getElementById("netSelect"); if(!sel)return; sel.innerHTML="";
  NET_ORDER.forEach(function(k){ var o=document.createElement("option"); o.value=k; o.textContent=NETS[k].name; sel.appendChild(o); });
  if(!S.routeNet) S.routeNet="power"; sel.value=S.routeNet;
  sel.onchange=function(){ S.routeNet=sel.value; setTool("route"); setStatus("Трасса: "+NETS[S.routeNet].name+" — рисуй путь кликами"); };
}
function ensureOverlay(id){
  var ov=document.getElementById(id);
  if(!ov){ ov=document.createElement("div"); ov.id=id; ov.className="tp-overlay"; ov.innerHTML='<div class="tp-box"></div>'; document.body.appendChild(ov);
    ov.addEventListener("click",function(e){ if(e.target===ov||(e.target.className&&e.target.className.indexOf("tp-close")>=0)) ov.style.display="none"; }); }
  return ov;
}
function openSpec(){
  var f=floor();
  var byNet={}; NET_ORDER.forEach(function(k){byNet[k]={len:0,n:0};});
  routesOf(f).forEach(function(rt){ var k=NETS[rt.net]?rt.net:"power"; byNet[k].len+=routeLen(rt); byNet[k].n++; });
  var dev={}; f.items.forEach(function(it){ var d=CATALOG_INDEX[it.type]||{}; if(d.kind==="symbol"||it.type==="radiator"||it.type==="boiler"){ var nm=d.name||it.type; dev[nm]=(dev[nm]||0)+1; } });
  var rows=NET_ORDER.filter(function(k){return byNet[k].n>0;}).map(function(k){ var n=NETS[k]; return '<tr><td><i style="background:'+n.color+'"></i>'+n.name+'</td><td>'+byNet[k].n+'</td><td>'+(byNet[k].len/100).toFixed(1)+' м</td></tr>'; }).join("");
  if(!rows) rows='<tr><td colspan="3" class="muted">Трасс пока нет — нарисуй инструментом «Трасса».</td></tr>';
  var devKeys=Object.keys(dev);
  var devRows=devKeys.length? devKeys.map(function(nm){ return '<tr><td>'+nm+'</td><td>'+dev[nm]+' шт</td></tr>'; }).join("") : '<tr><td colspan="2" class="muted">Устройств нет</td></tr>';
  var ov=ensureOverlay("specPrev");
  ov.querySelector(".tp-box").innerHTML='<div class="tp-head"><b>Спецификация сетей — '+f.name+'</b></div>'
    +'<div class="spec-wrap"><div><h4>Трассы (метраж)</h4><table class="spec"><tr><th>Сеть</th><th>Линий</th><th>Длина</th></tr>'+rows+'</table></div>'
    +'<div><h4>Устройства</h4><table class="spec"><tr><th>Тип</th><th>Кол-во</th></tr>'+devRows+'</table></div></div>'
    +'<div class="tp-foot"><button class="tp-close">Закрыть</button></div>';
  ov.style.display="flex";
}
function buildCatalogUI(){
  var catSel=document.getElementById("catalogCategory"); catSel.innerHTML="";
  Object.keys(CATALOG).forEach(function(cat){ var o=document.createElement("option"); o.value=cat; o.textContent=cat; catSel.appendChild(o); });
  catSel.addEventListener("change", function(){ renderCatalogItems(catSel.value); });
  renderCatalogItems(catSel.value);
}
function renderCatalogItems(cat){
  var box=document.getElementById("catalogItems"); box.innerHTML="";
  CATALOG[cat].forEach(function(it){
    var d=document.createElement("div"); d.className="cat-item"; d.innerHTML='<span class="ico">'+it.ico+'</span>'+it.name;
    d.addEventListener("click", function(){ S.placingId=it.id; setTool("place"); d.classList.add("active"); setStatus("Поставь «"+it.name+"» кликом на плане"); });
    box.appendChild(d);
  });
}
function buildFloorUI(){
  ensureSite();
  var sel=document.getElementById("floorSelect"); sel.innerHTML="";
  S.project.floors.forEach(function(f){ var o=document.createElement("option"); o.value=f.id; o.textContent=f.name; sel.appendChild(o); });
  var os=document.createElement("option"); os.value=SITE_ID; os.textContent="🌳 Участок"; sel.appendChild(os);
  sel.value=S.floorId;
  sel.onchange=function(){
    S.floorId=sel.value; S.selection=null; centerView(); requestDraw(); refreshInspector();
    if(S.floorId===SITE_ID){
      var cc=document.getElementById("catalogCategory"); if(cc){ cc.value="Озеленение"; renderCatalogItems("Озеленение"); }
      setStatus("Участок: обведи границу (Комната=зона), поставь забор (Стена) и деревья из каталога");
    } else setStatus("Этаж: "+floor().name);
    if(!document.getElementById("canvas3d").hidden) rebuild3D(true);
  };
}

function setupUI(){
  document.querySelectorAll("#toolbar .tool").forEach(function(b){ b.addEventListener("click", function(){ setTool(b.getAttribute("data-tool")); }); });
  document.getElementById("mode2d").addEventListener("click", function(){ showMode("2d"); });
  document.getElementById("mode3d").addEventListener("click", function(){ showMode("3d"); });
  document.getElementById("snapGrid").addEventListener("change", function(e){ S.grid.snap=e.target.checked; });
  document.getElementById("gridStep").addEventListener("change", function(e){ S.grid.step=Math.max(1,parseInt(e.target.value,10)||10); requestDraw(); });
  document.getElementById("wallHeight").addEventListener("change", function(e){ S.wall.height=parseInt(e.target.value,10)||270; });
  document.getElementById("wallThickness").addEventListener("change", function(e){ S.wall.thickness=parseInt(e.target.value,10)||12; });
  document.getElementById("btnNew").addEventListener("click", function(){ if(confirm("Начать новый проект? Текущий будет очищен (сделай «Сохранить», если нужно).")){ newProject(true); buildFloorUI(); renderTextureList(); refreshInspector(); requestDraw(); } });
  document.getElementById("btnSave").addEventListener("click", downloadJSON);
  document.getElementById("btnLoad").addEventListener("click", function(){ document.getElementById("fileInput").click(); });
  document.getElementById("fileInput").addEventListener("change", function(e){ var fl=e.target.files[0]; if(!fl)return; var rd=new FileReader(); rd.onload=function(){ try{ S.project=JSON.parse(rd.result); S.floorId=S.project.floors[0].id; if(!S.project.textures)S.project.textures={}; if(!S.project.models)S.project.models={}; S.selection=null; _modelCache={}; if(S.three){S.three.texCache={};} buildFloorUI(); renderTextureList(); centerView(); requestDraw(); refreshInspector(); setStatus("Проект загружен"); }catch(err){ alert("Не удалось открыть файл"); } }; rd.readAsText(fl); e.target.value=""; });
  document.getElementById("addFloor").addEventListener("click", function(){ var f=emptyFloor("Этаж "+(S.project.floors.length+1)); S.project.floors.push(f); S.floorId=f.id; buildFloorUI(); centerView(); requestDraw(); refreshInspector(); });
  document.getElementById("btnPng").addEventListener("click", exportPNG);
  document.getElementById("btnPdf").addEventListener("click", exportPDF);
  var bs=document.getElementById("btnSpec"); if(bs) bs.addEventListener("click", openSpec);
  document.getElementById("btnAddTexture").addEventListener("click", function(){ document.getElementById("texInput").click(); });
  document.getElementById("texInput").addEventListener("change", function(e){ var fl=e.target.files[0]; if(fl) addTexture(fl); e.target.value=""; });
  document.getElementById("modelInput").addEventListener("change", function(e){ var fl=e.target.files[0]; if(fl) addModel(fl, S.modelTargetId); S.modelTargetId=null; e.target.value=""; });

  // клавиатура
  window.addEventListener("keydown", function(e){
    if(e.target.tagName==="INPUT"||e.target.tagName==="SELECT") return;
    if(e.code==="Space"){ S.spaceDown=true; }
    var map={KeyV:"select",KeyW:"wall",KeyR:"room",KeyD:"door",KeyO:"window",KeyM:"measure",KeyT:"route"};
    if(map[e.code]) setTool(map[e.code]);
    if(e.code==="Escape"){ S.draft=null; S.measure=null; setTool("select"); }
    if((e.code==="Delete"||e.code==="Backspace") && S.selection){ deleteObject(S.selection); }
    if(e.code==="Enter" && S.draft){ finishDraft(false); }
  });
  window.addEventListener("keyup", function(e){ if(e.code==="Space")S.spaceDown=false; });
}

function showMode(mode){
  var c2d=document.getElementById("canvas2d"), c3d=document.getElementById("canvas3d");
  var h2=document.getElementById("hint2d"), h3=document.getElementById("hint3d");
  document.getElementById("mode2d").classList.toggle("active", mode==="2d");
  document.getElementById("mode3d").classList.toggle("active", mode==="3d");
  if(mode==="3d"){
    c2d.hidden=true; c3d.hidden=false; h2.hidden=true; h3.hidden=false;
    build3D(); resize3D(); rebuild3D(true); start3DLoop();
    setStatus("3D построено");
  }else{
    stop3DLoop(); c3d.hidden=true; c2d.hidden=false; h2.hidden=false; h3.hidden=true;
    resize2D(); requestDraw();
  }
}

/* ===================== Старт ===================== */
function init(){
  if(!load()) newProject(true);
  if(!S.project.textures) S.project.textures={};
  if(!S.project.models) S.project.models={};
  buildCatalogUI(); buildNetUI(); buildFloorUI(); setupUI();
  renderTextureList(); refreshInspector();
  var stage=document.getElementById("stage");
  if(window.ResizeObserver){ new ResizeObserver(function(){ resize2D(); resize3D(); centerViewIfEmptyOnce(); requestDraw(); }).observe(stage); }
  window.addEventListener("resize", function(){ resize2D(); resize3D(); requestDraw(); });
  resize2D(); centerView(); setTool("select"); requestDraw(); tick();
  setStatus("Готово. Рисуй стены (W) или открой 3D.");
}
var _centeredOnce=false;
function centerViewIfEmptyOnce(){ if(!_centeredOnce){ _centeredOnce=true; centerView(); } }
document.addEventListener("DOMContentLoaded", init);

})();
