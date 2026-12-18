/* Встроенная библиотека процедурных 3D-моделей (из примитивов Three.js).
   Каждая функция(W,D,H,color) возвращает THREE.Group с началом в центре основания
   (пол = y:0, центр по X/Z). Размеры в МЕТРАХ. Цвет — основной материал. */
(function(){
function mat(col,r){ return new THREE.MeshStandardMaterial({color:new THREE.Color(col), roughness:r==null?0.85:r}); }
function box(W,H,D,col,x,y,z,r){ var m=new THREE.Mesh(new THREE.BoxGeometry(W,H,D), mat(col,r)); m.position.set(x,y,z); return m; }
function cyl(rad,H,col,x,y,z,r){ var m=new THREE.Mesh(new THREE.CylinderGeometry(rad,rad,H,16), mat(col,r)); m.position.set(x,y,z); return m; }
function sh(col,f){ var c=new THREE.Color(col); c.multiplyScalar(f); return "#"+c.getHexString(); }
function legs(g,W,D,H,legH,col,inset){ inset=inset||0.04; var lr=Math.min(0.02,W*0.05); [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(function(s){ g.add(cyl(lr,legH,col,s[0]*(W/2-inset),legH/2,s[1]*(D/2-inset),0.6)); }); }

var PROC={
  sofa:function(W,D,H,c){ var g=new THREE.Group();
    g.add(box(W,H*0.42,D,sh(c,0.98),0,H*0.21,0,0.9));
    g.add(box(W,H*0.55,D*0.2,sh(c,0.9),0,H*0.5,-D/2+D*0.1,0.9));
    g.add(box(W*0.1,H*0.6,D,sh(c,0.95),-(W/2-W*0.05),H*0.3,0,0.9));
    g.add(box(W*0.1,H*0.6,D, sh(c,0.95), (W/2-W*0.05),H*0.3,0,0.9));
    var n=W>1.6?3:2, inner=W-W*0.2; for(var i=0;i<n;i++){ g.add(box(inner/n*0.9,H*0.14,D*0.78,sh(c,1.08), -inner/2+(i+0.5)*inner/n, H*0.49, D*0.02, 0.95)); }
    legs(g,W,D,H,H*0.08,"#3a3a3a",0.06); return g; },
  armchair:function(W,D,H,c){ var g=new THREE.Group();
    g.add(box(W,H*0.42,D,sh(c,0.98),0,H*0.21,0,0.9));
    g.add(box(W,H*0.55,D*0.22,sh(c,0.9),0,H*0.5,-D/2+D*0.11,0.9));
    g.add(box(W*0.14,H*0.55,D,sh(c,0.95),-(W/2-W*0.07),H*0.3,0,0.9));
    g.add(box(W*0.14,H*0.55,D, sh(c,0.95), (W/2-W*0.07),H*0.3,0,0.9));
    g.add(box(W*0.7,H*0.14,D*0.78,sh(c,1.08),0,H*0.49,D*0.02,0.95));
    legs(g,W,D,H,H*0.08,"#3a3a3a",0.05); return g; },
  bed:function(W,D,H,c){ var g=new THREE.Group();
    g.add(box(W,H*0.5,D,sh(c,0.85),0,H*0.25,0,0.8));
    g.add(box(W,H*0.7,D*0.08,sh(c,0.8),0,H*0.45,-D/2+D*0.04,0.8));
    g.add(box(W*0.94,H*0.22,D*0.9,"#eef0f3",0,H*0.58,D*0.02,0.95));
    g.add(box(W*0.42,H*0.1,D*0.22,"#f7f9fb",-W*0.24,H*0.7,-D*0.28,0.95));
    g.add(box(W*0.42,H*0.1,D*0.22,"#f7f9fb", W*0.24,H*0.7,-D*0.28,0.95));
    g.add(box(W*0.96,H*0.06,D*0.62,sh(c,1.05),0,H*0.69,D*0.12,0.9)); return g; },
  table:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H*0.06,D,c,0,H-H*0.03,0,0.5)); legs(g,W,D,H,H-H*0.06,sh(c,0.7),0.05); return g; },
  desk:function(W,D,H,c){ var g=PROC.table(W,D,H,c); g.add(box(W*0.36,H*0.55,D*0.9,sh(c,0.85),W/2-W*0.18,H*0.28,0,0.6)); return g; },
  chair:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H*0.06,D,c,0,H*0.5,0,0.6)); g.add(box(W,H*0.42,D*0.08,sh(c,0.9),0,H*0.72,-D/2+D*0.04,0.6)); legs(g,W,D,H,H*0.5,sh(c,0.7),0.04); return g; },
  wardrobe:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H,D,c,0,H/2,0,0.7));
    g.add(box(W*0.47,H*0.95,0.006,sh(c,0.88),-W*0.25,H/2,D/2+0.004,0.6));
    g.add(box(W*0.47,H*0.95,0.006,sh(c,0.88), W*0.25,H/2,D/2+0.004,0.6));
    g.add(cyl(0.01,H*0.18,"#8a9099",-0.012,H*0.5,D/2+0.02,0.4)); g.add(cyl(0.01,H*0.18,"#8a9099",0.012,H*0.5,D/2+0.02,0.4)); return g; },
  fridge:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H,D,c,0,H/2,0,0.35));
    g.add(box(W*0.92,0.012,D*0.04,sh(c,0.65),0,H*0.62,D/2,0.4));
    g.add(box(0.018,H*0.24,0.03,"#aeb6bf",W*0.38,H*0.8,D/2+0.01,0.4));
    g.add(box(0.018,H*0.3,0.03,"#aeb6bf",W*0.38,H*0.38,D/2+0.01,0.4)); return g; },
  stove:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H,D,c,0,H/2,0,0.5));
    [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(s){ g.add(cyl(W*0.15,0.012,"#2b2b2b",s[0]*W*0.22,H+0.006,s[1]*D*0.2,0.4)); });
    g.add(box(W*0.9,H*0.28,0.012,"#3d4248",0,H*0.4,D/2+0.006,0.3)); return g; },
  sinkk:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H,D,c,0,H/2,0,0.5)); g.add(box(W*0.78,0.03,D*0.72,"#cfd8dc",0,H+0.015,0,0.25)); g.add(cyl(0.013,H*0.2,"#9aa6b2",0,H+0.1,-D*0.28,0.3)); return g; },
  island:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H,D,c,0,H/2,0,0.6)); g.add(box(W*1.04,0.04,D*1.04,sh(c,1.1),0,H+0.02,0,0.3)); return g; },
  kitchen:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H,D,c,0,H/2,0,0.6)); g.add(box(W,0.04,D,sh(c,0.75),0,H+0.02,0,0.3)); g.add(box(W*0.9,H*0.9,0.006,sh(c,0.9),0,H/2,D/2+0.004,0.5)); return g; },
  tv:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H,D,c,0,H/2,0,0.5)); return g; },
  toilet:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W*0.92,H*0.45,D*0.22,c,0,H*0.62,-D/2+D*0.11,0.5)); g.add(cyl(W*0.42,H*0.42,c,0,H*0.21,D*0.08,0.5)); g.add(box(W*0.78,H*0.07,D*0.52,"#ffffff",0,H*0.44,D*0.12,0.4)); return g; },
  sink:function(W,D,H,c){ var g=new THREE.Group(); g.add(cyl(W*0.12,H*0.82,sh(c,0.9),0,H*0.41,0,0.5)); g.add(box(W,H*0.16,D,c,0,H*0.9,0,0.4)); g.add(cyl(0.012,H*0.16,"#9aa6b2",0,H*0.98,-D*0.3,0.3)); return g; },
  bath:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H,D,c,0,H/2,0,0.3)); g.add(box(W*0.86,H*0.5,D*0.72,"#cdd6da",0,H*0.72,0,0.3)); return g; },
  shower:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,0.04,D,"#cfd8dc",0,0.02,0,0.3)); g.add(box(W,H,0.012,"#bfe3f0",0,H/2,-D/2,0.1)); g.add(box(0.012,H,D,"#bfe3f0",-W/2,H/2,0,0.1)); g.add(cyl(0.012,0.1,"#9aa6b2",0,H-0.1,-D/2+0.05,0.3)); return g; },
  washer:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H,D,c,0,H/2,0,0.4)); var door=new THREE.Mesh(new THREE.CylinderGeometry(W*0.3,W*0.3,0.03,20), mat("#9fb4c4",0.2)); door.rotation.x=Math.PI/2; door.position.set(0,H*0.5,D/2); g.add(door); g.add(box(W*0.9,H*0.12,0.012,sh(c,0.8),0,H*0.9,D/2+0.006,0.4)); return g; },
  boiler:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H,D,c,0,H/2,0,0.5)); g.add(cyl(0.01,0.12,"#9aa6b2",-W*0.2,0.06,D/2,0.4)); g.add(cyl(0.01,0.12,"#c0392b",W*0.2,0.06,D/2,0.4)); return g; },
  bench:function(W,D,H,c){ var g=new THREE.Group(); g.add(box(W,H*0.12,D,c,0,H*0.5,0,0.8)); g.add(box(W,H*0.4,D*0.12,sh(c,0.9),0,H*0.72,-D/2+D*0.06,0.8)); legs(g,W,D,H,H*0.5,sh(c,0.6),0.05); return g; }
};
PROC.bed1=PROC.bed; PROC.bed2=PROC.bed;
window.PROC=PROC;
})();
