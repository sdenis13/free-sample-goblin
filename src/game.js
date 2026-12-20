// Free Sample Goblin: 3D store, characters, movement and the bot guard loop.
// Ported from the approved look sketch. Online play is wired in step by step.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
{
const $=i=>document.getElementById(i);
const cv=$('cv');
const touch=matchMedia('(pointer:coarse)').matches;
if(touch)document.body.classList.add('phone');
const renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true});
const MAXPR=Math.min(devicePixelRatio,touch?1.25:1.5);let pr=Math.min(MAXPR,touch?1:1.25);renderer.setPixelRatio(pr);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.88;
const scene=new THREE.Scene();scene.background=new THREE.Color('#f6e3cf');
const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;scene.environmentIntensity=.55;
const cam=new THREE.PerspectiveCamera(50,1,.1,200);
const controls=new OrbitControls(cam,cv);controls.enabled=false;controls.maxPolarAngle=1.42;controls.minDistance=5;controls.maxDistance=90;controls.enableDamping=true;
scene.add(new THREE.HemisphereLight('#fff6ea','#a89480',.7));
const sun=new THREE.DirectionalLight('#fff0da',2.4);sun.position.set(9,26,7);sun.castShadow=true;sun.shadow.mapSize.set(touch?1024:2048,touch?1024:2048);sun.shadow.radius=3;
Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:1,far:80});scene.add(sun.target);sun.shadow.bias=-.0004;sun.shadow.normalBias=.02;scene.add(sun);

// ---------- helpers ----------
const M=new Map();
const mat=(c,r=.55,m=0)=>{const k=c+'|'+r+'|'+m;if(!M.has(k))M.set(k,new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m}));return M.get(k)};
const add=(g,m,x=0,y=0,z=0,p=scene,cast=true)=>{const o=new THREE.Mesh(g,typeof m==='string'?mat(m):m);o.position.set(x,y,z);o.castShadow=cast;o.receiveShadow=true;p.add(o);return o};
const B=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
const S=(r,a=20,b=14)=>new THREE.SphereGeometry(r,a,b);
const CY=(r1,r2,h,s=18)=>new THREE.CylinderGeometry(r1,r2,h,s);
const CAP=(r,l)=>new THREE.CapsuleGeometry(r,l,6,14);
const grp=(x=0,y=0,z=0,ry=0,p=scene)=>{const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=ry;p.add(g);return g};
const dummy=new THREE.Object3D();
function instanced(geo,material,items,cast=true){
  const im=new THREE.InstancedMesh(geo,material,items.length);im.castShadow=cast;im.receiveShadow=true;
  const col=new THREE.Color();let hasC=false;
  items.forEach((it,i)=>{dummy.position.set(it.x,it.y,it.z);dummy.rotation.set(it.rx||0,it.ry||0,it.rz||0);const s=it.s||1;dummy.scale.set(it.sx||s,it.sy||s,it.sz||s);dummy.updateMatrix();im.setMatrixAt(i,dummy.matrix);if(it.c){col.set(it.c);im.setColorAt(i,col);hasC=true}});
  if(hasC)im.instanceColor.needsUpdate=true;im.userData.inst=true;scene.add(im);return im;
}
function tex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
const FONT='Fredoka, system-ui, sans-serif';
function signTex(text,bg,fg,w=512,h=128,r=24){return tex(w,h,(x)=>{x.fillStyle=bg;x.beginPath();x.roundRect(0,0,w,h,r);x.fill();x.fillStyle=fg;x.font='700 '+(h*.52)+'px '+FONT;x.textAlign='center';x.textBaseline='middle';x.fillText(text,w/2,h/2+3)})}
function sign(text,bg,fg,x,y,z,w=3,ry=0,aspect=4){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w/aspect),new THREE.MeshStandardMaterial({map:signTex(text,bg,fg,512,Math.round(512/aspect)),roughness:.6}));m.position.set(x,y,z);m.rotation.y=ry;scene.add(m);return m}
const PAL={red:'#e5484d',orange:'#f76b15',yellow:'#f5c400',green:'#30a46c',teal:'#12a594',blue:'#3e63dd',purple:'#8e4ec6',pink:'#d6409f',white:'#f2f2f2',black:'#2b2b2b'};
const COLS=Object.values(PAL);
const pick=(a,i)=>a[((i%a.length)+a.length)%a.length];
const rnd=(a,b)=>a+Math.random()*(b-a);
const ri=a=>a[Math.random()*a.length|0];

// ---------- collision map ----------
const X0=-30,X1=30,Z0=-30,Z1=18,WALL_H=9,CELL=.5,GW=(X1-X0)/CELL,GH=(Z1-Z0)/CELL,AR=.38;
const boxes=[];const blocked=new Uint8Array(GW*GH);
function block(x0,z0,x1,z1){boxes.push({x0,z0,x1,z1})}
const _b3=new THREE.Box3();
function blockObj(o,pad=0){o.updateWorldMatrix(true,true);_b3.setFromObject(o);block(_b3.min.x-pad,_b3.min.z-pad,_b3.max.x+pad,_b3.max.z+pad)}
function freeAt(x,z,r=AR){if(x<X0+.3+r||x>X1-.3-r||z<Z0+.3+r||z>Z1-.25-r)return false;for(const b of boxes)if(x>b.x0-r&&x<b.x1+r&&z>b.z0-r&&z<b.z1+r)return false;return true}
function buildGrid(){for(let j=0;j<GH;j++)for(let i=0;i<GW;i++)blocked[j*GW+i]=freeAt(X0+(i+.5)*CELL,Z0+(j+.5)*CELL,AR+.08)?0:1}
const cellOf=(x,z)=>[Math.max(0,Math.min(GW-1,Math.floor((x-X0)/CELL))),Math.max(0,Math.min(GH-1,Math.floor((z-Z0)/CELL)))];
const cx=i=>X0+(i+.5)*CELL,cz=j=>Z0+(j+.5)*CELL;
function nearFree(i,j){if(!blocked[j*GW+i])return [i,j];for(let d=1;d<10;d++)for(let a=-d;a<=d;a++)for(const [x,y] of [[i+a,j-d],[i+a,j+d],[i-d,j+a],[i+d,j+a]])if(x>=0&&y>=0&&x<GW&&y<GH&&!blocked[y*GW+x])return [x,y];return [i,j]}
const prev=new Int32Array(GW*GH);
function losGrid(ax,az,bx,bz){const d=Math.hypot(bx-ax,bz-az),n=Math.ceil(d/.2);for(let k=1;k<n;k++){const t=k/n;const [i,j]=cellOf(ax+(bx-ax)*t,az+(bz-az)*t);if(blocked[j*GW+i])return false}return true}
function findPath(sx,sz,tx,tz){
  const [si,sj]=nearFree(...cellOf(sx,sz)),[ti,tj]=nearFree(...cellOf(tx,tz));
  const s=sj*GW+si,t=tj*GW+ti;prev.fill(-1);prev[s]=s;const q=[s];let h=0;
  while(h<q.length){const c=q[h++];if(c===t)break;const ci=c%GW,cj=(c/GW)|0;
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const ni=ci+di,nj=cj+dj;if(ni<0||nj<0||ni>=GW||nj>=GH)continue;const n=nj*GW+ni;
      if(blocked[n]||prev[n]>=0)continue;if(di&&dj&&(blocked[cj*GW+ni]||blocked[nj*GW+ci]))continue;prev[n]=c;q.push(n)}}
  if(prev[t]<0)return null;
  const raw=[];let c=t;while(c!==s){raw.push({x:cx(c%GW),z:cz((c/GW)|0)});c=prev[c]}raw.reverse();
  if(freeAt(tx,tz,AR)&&raw.length)raw[raw.length-1]={x:tx,z:tz};
  const out=[];let ax=sx,az=sz,k=0;while(k<raw.length){let f=k;for(let m=raw.length-1;m>k;m--)if(losGrid(ax,az,raw[m].x,raw[m].z)){f=m;break}out.push(raw[f]);ax=raw[f].x;az=raw[f].z;k=f+1}
  return out;
}

// ---------- store shell ----------
const floorTex=tex(512,512,(x,w,h)=>{const cols=['#f3eee4','#e4efe8','#e4efe8','#f3eee4'];for(let k=0;k<4;k++){const i=k%2,j=k>>1;const v=(Math.random()*8-4)|0;x.fillStyle=cols[k];x.fillRect(i*w/2,j*h/2,w/2,h/2);x.fillStyle=`rgba(${v>0?255:0},${v>0?255:0},${v>0?255:0},${Math.abs(v)/100})`;x.fillRect(i*w/2,j*h/2,w/2,h/2)}
  for(let n=0;n<2600;n++){const r=Math.random();x.fillStyle=r<.5?'rgba(120,110,95,.18)':r<.8?'rgba(255,255,255,.5)':'rgba(60,140,110,.16)';const sz=Math.random()*2.6+.6;x.fillRect(Math.random()*w,Math.random()*h,sz,sz)}
  x.strokeStyle='#c9c0b1';x.lineWidth=5;x.strokeRect(0,0,w,h);x.beginPath();x.moveTo(w/2,0);x.lineTo(w/2,h);x.moveTo(0,h/2);x.lineTo(w,h/2);x.stroke();
  x.strokeStyle='rgba(255,255,255,.6)';x.lineWidth=2;for(const [a,b] of [[0,0],[w/2,0],[0,h/2],[w/2,h/2]]){x.beginPath();x.moveTo(a+4,b+h/2-4);x.lineTo(a+4,b+4);x.lineTo(a+w/2-4,b+4);x.stroke()}});
const floorRough=tex(512,512,(x,w,h)=>{x.fillStyle='#4a4a4a';x.fillRect(0,0,w,h);for(let n=0;n<400;n++){const g=60+Math.random()*50|0;x.fillStyle=`rgba(${g},${g},${g},.35)`;x.beginPath();x.arc(Math.random()*w,Math.random()*h,8+Math.random()*30,0,6.3);x.fill()}x.strokeStyle='#e0e0e0';x.lineWidth=7;x.strokeRect(0,0,w,h);x.beginPath();x.moveTo(w/2,0);x.lineTo(w/2,h);x.moveTo(0,h/2);x.lineTo(w,h/2);x.stroke()});
floorRough.colorSpace=THREE.NoColorSpace;floorRough.wrapS=floorRough.wrapT=THREE.RepeatWrapping;floorRough.repeat.set((X1-X0)/2.4,(Z1-Z0)/2.4);
floorTex.wrapS=floorTex.wrapT=THREE.RepeatWrapping;floorTex.repeat.set((X1-X0)/2.4,(Z1-Z0)/2.4);
add(new THREE.PlaneGeometry(X1-X0,Z1-Z0),new THREE.MeshStandardMaterial({map:floorTex,roughness:1,roughnessMap:floorRough,envMapIntensity:1.2}),0,0,(Z0+Z1)/2,scene,false).rotation.x=-Math.PI/2;
const woodTex=tex(256,256,(x,w,h)=>{for(let i=0;i<8;i++){x.fillStyle=i%2?'#d9b48a':'#cfa77b';x.fillRect(0,i*h/8,w,h/8);x.fillStyle='rgba(0,0,0,.06)';x.fillRect((i*53)%w,i*h/8,3,h/8)}});
woodTex.wrapS=woodTex.wrapT=THREE.RepeatWrapping;woodTex.repeat.set(5,11);
add(new THREE.PlaneGeometry(16,Z1-Z0-2),new THREE.MeshStandardMaterial({map:woodTex,roughness:.5}),X0+8,.01,(Z0+Z1)/2-1,scene,false).rotation.x=-Math.PI/2;
const plaster=tex(256,256,(x,w,h)=>{x.fillStyle='#f6dccb';x.fillRect(0,0,w,h);for(let n=0;n<3000;n++){const a=Math.random()*.06;x.fillStyle=Math.random()<.5?`rgba(255,255,255,${a})`:`rgba(120,70,40,${a})`;x.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*4,2+Math.random()*4)}});plaster.wrapS=plaster.wrapT=THREE.RepeatWrapping;plaster.repeat.set(8,2);
const wallM=new THREE.MeshStandardMaterial({color:'#ffd9c2',map:plaster,roughness:.92});
add(B(X1-X0,WALL_H,.4),wallM,0,WALL_H/2,Z0);add(B(.4,WALL_H,Z1-Z0),wallM,X0,WALL_H/2,(Z0+Z1)/2);add(B(.4,WALL_H,Z1-Z0),wallM,X1,WALL_H/2,(Z0+Z1)/2);
for(const y of [3.2,WALL_H-.3]){add(B(X1-X0,y>4?.5:.25,.42),'#e8452c',0,y,Z0+.01);add(B(.42,y>4?.5:.25,Z1-Z0),'#e8452c',X0+.01,y,(Z0+Z1)/2);add(B(.42,y>4?.5:.25,Z1-Z0),'#e8452c',X1-.01,y,(Z0+Z1)/2)}
add(B(X1-X0,.25,.42),'#2f8f5b',0,.12,Z0+.01);add(B(.42,.25,Z1-Z0),'#2f8f5b',X0+.01,.12,(Z0+Z1)/2);add(B(.42,.25,Z1-Z0),'#2f8f5b',X1-.01,.12,(Z0+Z1)/2);
const glassM=new THREE.MeshPhysicalMaterial({color:'#cfeeff',transparent:true,opacity:.22,roughness:.05,depthWrite:false});
for(const [a,b] of [[X0,-7],[-1.5,X1]]){const w=b-a;add(B(w,.8,.3),'#e8452c',(a+b)/2,.4,Z1);add(B(w,1.6,.06),glassM,(a+b)/2,1.6,Z1,scene,false);block(a,Z1-.2,b,Z1+.2)}
const frontBits=[add(B(5.5,.12,.4),'#444',-4.25,2.55,Z1,scene,false)];
const doorL=add(B(2.6,2.4,.06),glassM,-5.5,1.25,Z1+.08,scene,false),doorR=add(B(2.6,2.4,.06),glassM,-3,1.25,Z1-.08,scene,false);
add(B(5,.03,2.6),'#2f8f5b',-4.25,.015,Z1-1.6,scene,false);
frontBits.push(sign('Welcome!','#e8452c','#fff',-4.25,2.95,Z1,3));frontBits.forEach(b=>b.userData.keep=1);
const roofBits=[];
{const up=add(B(X1-X0,WALL_H-2.62,.4),wallM,0,(WALL_H+2.62)/2,Z1+.05,scene,false);up.userData.keep=1;roofBits.push(up);
 const ceilT=tex(256,256,(x,w,h)=>{x.fillStyle='#f3efe9';x.fillRect(0,0,w,h);x.strokeStyle='#d6cfc4';x.lineWidth=4;x.strokeRect(0,0,w,h);for(let n=0;n<900;n++){x.fillStyle='rgba(150,140,125,.15)';x.fillRect(Math.random()*w,Math.random()*h,2,2)}});ceilT.wrapS=ceilT.wrapT=THREE.RepeatWrapping;ceilT.repeat.set((X1-X0)/1.5,(Z1-Z0)/1.5);
 const ceil=add(new THREE.PlaneGeometry(X1-X0,Z1-Z0),new THREE.MeshStandardMaterial({map:ceilT,roughness:.95}),0,WALL_H,(Z0+Z1)/2,scene,false);ceil.rotation.x=Math.PI/2;ceil.userData.keep=1;roofBits.push(ceil);
 const lampM=new THREE.MeshStandardMaterial({color:'#ffffff',emissive:'#fff6e6',emissiveIntensity:3.2});const items=[];
 for(let x=X0+4;x<=X1-3;x+=5)for(let z=Z0+3;z<=Z1-2;z+=4.5)items.push({x,y:WALL_H-.4,z});
 const lamps=instanced(new THREE.BoxGeometry(2.6,.06,.7),lampM,items,false);roofBits.push(lamps);
 const housing=instanced(new THREE.BoxGeometry(2.8,.16,.9),mat('#d9d4cc',.6,.3),items.map(i=>({...i,y:WALL_H-.32})),false);roofBits.push(housing);
 const cords=instanced(new THREE.CylinderGeometry(.012,.012,.3,4),mat('#555',.5),items.flatMap(i=>[{...i,x:i.x-1.2,y:WALL_H-.12},{...i,x:i.x+1.2,y:WALL_H-.12}]),false);roofBits.push(cords);
 // ducts and beams under the ceiling
 const ductM=mat('#c9ced3',.35,.7);const ducts=[];for(const z of [Z0+8,(Z0+Z1)/2+2,Z1-6])ducts.push({x:0,y:WALL_H-.75,z,rz:Math.PI/2});
 roofBits.push(instanced(new THREE.CylinderGeometry(.45,.45,X1-X0-1,20),ductM,ducts,false));
 roofBits.push(instanced(new THREE.BoxGeometry(.35,.5,Z1-Z0),mat('#bdb6ab',.7),[-20,-10,0,10,20].map(x=>({x,y:WALL_H-.25,z:(Z0+Z1)/2})),false));}
sign('FRESHMART','#e8452c','#fff',0,6.6,Z0+.22,12);
sign('SALE -30%','#ffd23f','#e8452c',X1-.22,4.6,10,3.4,-Math.PI/2,1.6);
sign('Fresh daily','#30a46c','#fff',X1-.22,4.6,-2,4,-Math.PI/2,2.4);

// ---------- products ----------
function boxLabel(bg,acc,name,sub){return tex(256,256,(x,w,h)=>{x.fillStyle=bg;x.fillRect(0,0,w,h);x.fillStyle=acc;x.beginPath();x.arc(w*.5,h*.62,w*.3,0,6.28);x.fill();x.fillStyle='#fff';x.fillRect(0,0,w,h*.28);x.fillStyle=bg;x.font='700 46px '+FONT;x.textAlign='center';x.textBaseline='middle';x.fillText(name,w/2,h*.15);x.fillStyle='#fff';x.font='600 26px '+FONT;x.fillText(sub,w/2,h*.92)})}
function canLabel(bg,acc,name){return tex(256,128,(x,w,h)=>{x.fillStyle=bg;x.fillRect(0,0,w,h);x.fillStyle=acc;x.fillRect(0,h*.62,w,h*.2);x.fillStyle='#fff';x.font='700 40px '+FONT;x.textBaseline='middle';x.textAlign='center';for(let i=0;i<2;i++)x.fillText(name,w*(.25+i*.5),h*.38)})}
const cereal=[['#e8452c','#ffd23f','Crunchos','corn flakes'],['#3e63dd','#ffffff','Oat Moon','oat rings'],['#8e4ec6','#f78fb3','Choco Pop','cocoa puffs'],['#2f8f5b','#ffd23f','Fiber Fox','bran'],['#f76b15','#fff1c2','Honey B','honey loops']].map(a=>new THREE.MeshStandardMaterial({map:boxLabel(...a),roughness:.6}));
const chips=[['#ffd23f','#e8452c','Krisp!','salted'],['#12a594','#ffd23f','Wavy','sour cream'],['#e5484d','#ffffff','Hot Sam','chili'],['#3e63dd','#ffd23f','Pretzo','pretzels']].map(a=>new THREE.MeshStandardMaterial({map:boxLabel(...a),roughness:.35}));
const pasta=[['#fff1c2','#e8452c','Nonna','penne'],['#1b2a6b','#ffd23f','Nonna','fusilli'],['#2f8f5b','#ffffff','Riso','rice']].map(a=>new THREE.MeshStandardMaterial({map:boxLabel(...a),roughness:.6}));
const cans=[['#e8452c','#ffffff','SOUP'],['#30a46c','#ffd23f','PEAS'],['#f5c400','#e8452c','CORN'],['#d6409f','#ffffff','BEANS'],['#3e63dd','#ffffff','TUNA']].map(a=>new THREE.MeshStandardMaterial({map:canLabel(...a),roughness:.3,metalness:.3}));
const lidM=mat('#c8c8c8',.3,.8);
const PRICE=tex(256,32,(x,w,h)=>{x.fillStyle='#ffffff';x.fillRect(0,0,w,h);for(let i=0;i<8;i++){x.fillStyle='#ffd23f';x.fillRect(i*32+4,4,22,h-8);x.fillStyle='#1d1410';x.font='700 12px '+FONT;x.fillText('1.99',i*32+5,h-10)}});
PRICE.wrapS=THREE.RepeatWrapping;
const shelfM=mat('#e9eef2',.4,.2),postM=mat('#9aa5ae',.35,.6);
const SH=[.12,.66,1.2,1.74,2.28,2.82,3.36];const GOND_H=4.1;
const buckets=new Map();const put=(key,geo,m,it)=>{if(!buckets.has(key))buckets.set(key,{geo,m,items:[]});buckets.get(key).items.push(it)};
const G={cereal:B(.34,.5,.12),chip:B(.3,.4,.12),pasta:B(.2,.32,.1),can:CY(.095,.095,.24,16),bottle:new THREE.LatheGeometry([[0,0],[.09,0],[.1,.04],[.1,.22],[.07,.3],[.035,.36],[.035,.42],[0,.42]].map(p=>new THREE.Vector2(p[0],p[1])),14),jar:CY(.085,.085,.18,14),lid:CY(.08,.08,.04,14),carton:B(.16,.3,.16)};
const POI=[]; // {x,z,ry,act}
function gondola(x,z0,z1,theme){
  const L=z1-z0,zc=(z0+z1)/2,g=grp(x,0,zc);
  add(B(1.3,.12,L),'#5c6770',0,.06,0,g);add(B(.08,GOND_H-.1,L),mat('#f2f4f6',.7),0,GOND_H/2,0,g);
  for(const zz of [-L/2,L/2])add(B(1.3,GOND_H,.08),postM,0,GOND_H/2,zz,g);
  for(let zz=-L/2+3;zz<L/2-1;zz+=3)add(B(.12,GOND_H,.12),postM,0,GOND_H/2,zz,g);
  add(B(1.34,.18,L+.1),theme.col||'#e8452c',0,GOND_H+.05,0,g);
  for(const sx of [-1,1])add(B(.04,.1,L),theme.col||'#e8452c',sx*.66,.17,0,g,false);
  const pmat=new THREE.MeshStandardMaterial({map:PRICE.clone(),roughness:.5});pmat.map.repeat.set(L*2,1);pmat.map.needsUpdate=true;
  for(const sx of [-1,1])for(const h of SH){add(B(.6,.04,L),shelfM,sx*.33,h,0,g);add(B(.02,.06,L),pmat,sx*.64,h-.02,0,g,false)}
  for(const sx of [-1,1])SH.forEach((h,li)=>{
    const kinds=theme(li,sx);let z=z0+.25,k=0;
    while(z<z1-.2){
      const kind=kinds[Math.floor(k/6)%kinds.length];k++;
      const it={x:x+sx*.42,z,ry:sx>0?Math.PI/2:-Math.PI/2};
      if(kind[0]==='cereal'){put('cereal'+kind[1],G.cereal,cereal[kind[1]],{...it,y:h+.27});put('cereal'+kind[1],G.cereal,cereal[kind[1]],{...it,x:x+sx*.26,y:h+.27});z+=.38}
      else if(kind[0]==='chip'){put('chip'+kind[1],G.chip,chips[kind[1]],{...it,y:h+.22,rz:(k%3-1)*.04});z+=.34}
      else if(kind[0]==='pasta'){put('pasta'+kind[1],G.pasta,pasta[kind[1]],{...it,y:h+.18});put('pasta'+kind[1],G.pasta,pasta[kind[1]],{...it,x:x+sx*.26,y:h+.18});z+=.24}
      else if(kind[0]==='can'){for(const d of [.46,.26]){put('can'+kind[1],G.can,cans[kind[1]],{...it,x:x+sx*d,y:h+.14});put('can'+kind[1],G.can,cans[kind[1]],{...it,x:x+sx*d,y:h+.38})}z+=.21}
      else if(kind[0]==='bottle'){for(const d of [.46,.24])put('bottle',G.bottle,mat('#ffffff',.15),{...it,x:x+sx*d,y:h+.02,c:kind[1]});z+=.22}
      else if(kind[0]==='jar'){for(const d of [.46,.26]){put('jar',G.jar,mat('#ffffff',.2),{...it,x:x+sx*d,y:h+.11,c:kind[1]});put('lid',G.lid,lidM,{...it,x:x+sx*d,y:h+.22})}z+=.2}
    }
  });
  blockObj(g);
  for(let zz=z0+1;zz<z1-.5;zz+=2.2)for(const sx of [-1,1])POI.push({x:x+sx*1.25,z:zz,ry:sx>0?-Math.PI/2:Math.PI/2,act:'reach'});
  return g;
}
const T1=(li)=>li>=5?[['pasta',0],['pasta',1],['pasta',2]]:li===0?[['pasta',2],['pasta',0]]:[['cereal',li%5],['cereal',(li+1)%5],['cereal',(li+3)%5]];
const T2=(li)=>li%2?[['can',li],['can',(li+1)%5],['can',(li+2)%5]]:[['jar','#e5484d'],['jar','#f5c400'],['jar','#8a5a3c'],['can',li]];
const T3=(li)=>[['chip',li%4],['chip',(li+1)%4],['chip',(li+2)%4]];
const T4=(li)=>[['bottle','#f76b15'],['bottle','#30a46c'],['bottle','#3e63dd'],['bottle','#e5484d'],['bottle','#ffd23f']].slice(li%2,li%2+3);
T1.col='#e8452c';T2.col='#30a46c';T3.col='#f5c400';T4.col='#3e63dd';
const T5=(li)=>[['cereal',(li+2)%5],['chip',li%4],['cereal',(li+4)%5]];T5.col='#8e4ec6';
const T6=(li)=>li%2?[['bottle','#8a2a3a'],['bottle','#2f5f3a'],['bottle','#c9a24a']]:[['jar','#e5484d'],['can',(li+1)%5],['jar','#30a46c']];T6.col='#f76b15';
const GZ0=-21,GZ1=-4;
const AISLES=[[-11,T1,'1  Breakfast'],[-6,T2,'2  Cans & jars'],[-1,T3,'3  Snacks'],[4,T4,'4  Soft drinks'],[9,T5,'5  Cereal & chips'],[14,T6,'6  Wine & sauces']];
AISLES.forEach(([x,t])=>gondola(x,GZ0,GZ1,t));
AISLES.forEach(([x,,n],i)=>{const ax=x+2.5;for(const z of [GZ1+1.5,GZ0-1.5]){sign(n,'#1b2a6b','#fff',ax,6.3,z,3.4);for(const d of [-1.4,1.4])add(CY(.01,.01,2.2,4),'#666',ax+d,7.9,z,scene,false)}});
function pyramid(cx0,cz0,m,key){for(let row=0;row<4;row++)for(let i=0;i<4-row;i++)for(let j=0;j<4-row;j++)put(key,G.can,m,{x:cx0+(i-(3-row)/2)*.2,y:.36+row*.25,z:cz0+(j-(3-row)/2)*.2})}
AISLES.forEach(([x],i)=>{const z=GZ1+.75;add(B(1.2,.24,1),'#e8452c',x,.12,z);block(x-.6,z-.55,x+.6,z+.55);pyramid(x,z,cans[i%5],'can'+(i%5))});

// fridges
function fridgeRow(xa,xb){const n=Math.floor((xb-xa)/1.6),z=Z0+.75;
  for(let i=0;i<n;i++){const x=xa+.8+i*1.6;const g=grp(x,0,z);
    add(B(1.56,2.8,1.1),mat('#f4f6f8',.4),0,1.4,0,g);
    add(B(1.36,2.3,.05),new THREE.MeshStandardMaterial({color:'#ffffff',emissive:'#dff4ff',emissiveIntensity:.9}),0,1.4,-.42,g,false);
    for(const h of [.45,1.0,1.55,2.1]){add(B(1.36,.03,.8),mat('#dfe6ea',.3),0,h,0,g,false);
      for(let k=0;k<6;k++){const kind=(i+Math.round(h*3))%3;const xx=x-.55+k*.22,yy=h+.02;
        if(kind===0)put('carton',G.carton,mat('#ffffff',.5),{x:xx,y:yy+.15,z:z+.1,c:pick(['#ffffff','#bfe6ff','#ffe3a3'],k)});
        else put('bottle',G.bottle,mat('#ffffff',.15),{x:xx,y:yy,z:z+.1,c:pick(['#ffffff','#f76b15','#30a46c','#e5484d'],k+i)});}}
    add(B(1.5,2.6,.04),glassM,0,1.4,.57,g,false);add(B(.04,2.6,.06),'#bfc7cf',.76,1.4,.57,g);add(B(.04,1,.05),'#bfc7cf',.6,1.4,.62,g);
    if(i%2===0)POI.push({x,z:z+1.6,ry:Math.PI,act:'reach'});
  }
  block(xa,Z0,xa+n*1.6,Z0+1.4);
}
fridgeRow(-12,22);
sign('Dairy & drinks','#12a594','#fff',6,4.2,Z0+.22,5);
function freezer(cx0,cz0,len){const g=grp(cx0,0,cz0);add(B(1.6,.9,len),mat('#f4f6f8',.4),0,.45,0,g);add(B(1.4,.02,len-.2),glassM,0,.92,0,g,false);
  for(let i=0;i<Math.floor(len/.3)-1;i++)for(const sx of [-1,1])put('tub',B(.26,.16,.2),mat('#ffffff',.4),{x:cx0+sx*.35,y:.86,z:cz0-len/2+.3+i*.3,c:pick(['#f78fb3','#ffe3a3','#bfe6ff','#8a5a3c','#bfe8d4'],i*2+sx)});
  blockObj(g);POI.push({x:cx0+1.35,z:cz0,ry:-Math.PI/2,act:'reach'},{x:cx0-1.35,z:cz0+1.5,ry:Math.PI/2,act:'reach'})}
freezer(19.6,-13,8);freezer(19.6,-1,6);sign('Frozen','#3e63dd','#fff',19.6,1.6,-17.05,1.6,0,3);

// bakery
{const cx0=-17.5+3,cz0=Z0+2.8,g=grp(cx0,0,cz0);
  add(B(5,1,1.1),'#b07a4f',0,.5,0,g);add(B(5,.06,1.15),'#7a4f30',0,1.03,0,g);
  add(B(4.8,.8,1),glassM,0,1.46,0,g,false);add(B(4.8,.04,1),mat('#dfe6ea',.2),0,1.4,0,g,false);
  for(let i=0;i<10;i++){put('bread',CAP(.11,.28),mat('#c98a4b',.7),{x:cx0-2.1+i*.46,y:1.18,z:cz0-.15,rz:Math.PI/2});put('cake',CY(.16,.16,.14,18),mat('#ffffff',.5),{x:cx0-2+i*.46,y:1.5,z:cz0+.18,c:pick(['#f78fb3','#ffe3a3','#8a5a3c'],i)})}
  add(B(5,2.2,.5),'#b07a4f',0,1.1,-1.6,g);
  for(const h of [.7,1.3,1.9])for(let i=0;i<5;i++){add(B(.8,.25,.4),'#d9a866',-2+i*1,h,-1.3,g);for(let k=0;k<3;k++)put('loaf',S(.14,12,8),mat('#c98a4b',.7),{x:cx0-2.2+i+k*.2,y:h+.15,z:cz0-1.3,sx:1.4,sy:.8,sz:1})}
  block(cx0-2.55,Z0,cx0+2.55,cz0+.6);
  for(const dx of [-1.5,0,1.5])POI.push({x:cx0+dx,z:cz0+1.5,ry:Math.PI,act:'reach'});
}
sign('Bakery','#f76b15','#fff',-14.5,4.2,Z0+.22,3.4);

// produce
function crateTable(cx0,cz0,fruits){const g=grp(cx0,0,cz0);add(B(3.4,.7,1.8),'#8a5a3c',0,.35,0,g);
  fruits.forEach((f,i)=>{const ox=-1.1+(i%3)*1.1,oz=i<3?-.45:.45;const cr=grp(ox,.85,oz,0,g);cr.rotation.x=i<3?-.18:.18;add(B(1,.3,.8),'#c99a63',0,0,0,cr);
    const geo=f.g||S(f.r,12,9);for(let a=0;a<5;a++)for(let b=0;b<4;b++)put('fruit'+f.k,geo,mat(f.c,.55),{x:cx0+ox-.4+a*.2,y:1.07+(i<3?-(b-1.5)*.04:(b-1.5)*.04),z:cz0+oz-.3+b*.2,s:1+((a*b)%3)*.08,ry:a+b,rz:f.rz||0})});
  blockObj(g);POI.push({x:cx0,z:cz0-1.6,ry:0,act:'reach'},{x:cx0-1,z:cz0+1.6,ry:Math.PI,act:'reach'},{x:cx0-2.4,z:cz0,ry:Math.PI/2,act:'reach'});
}
const BAN=new THREE.TorusGeometry(.12,.035,6,10,2.2);
crateTable(25.5,-6,[{k:'apple',c:'#e5484d',r:.09},{k:'gapple',c:'#8bc34a',r:.09},{k:'orange',c:'#f76b15',r:.1},{k:'lemon',c:'#f5c400',r:.08},{k:'banana',c:'#f5d02e',g:BAN,rz:1.2},{k:'lime',c:'#5fb34a',r:.07}]);
crateTable(25.5,0,[{k:'tomato',c:'#d93a2b',r:.085},{k:'pepper',c:'#f5c400',r:.09},{k:'lettuce',c:'#7cc35a',r:.12},{k:'eggplant',c:'#6b3fa0',r:.1},{k:'carrot',c:'#f76b15',g:new THREE.ConeGeometry(.04,.22,8),rz:1.57},{k:'onion',c:'#d9b26a',r:.09}]);
for(let i=0;i<5;i++)put('melon',S(.3,16,12),mat('#2f7a3d',.6),{x:X1-1,y:.32+(i>2?.5:0),z:4.4+(i%3)*.62,sx:1.25,sz:.9});block(X1-1.5,3.9,X1,6.2);crateTable(25.5,6,[{k:'apple',c:'#e5484d',r:.09},{k:'orange',c:'#f76b15',r:.1},{k:'lime',c:'#5fb34a',r:.07},{k:'tomato',c:'#d93a2b',r:.085},{k:'lemon',c:'#f5c400',r:.08},{k:'onion',c:'#d9b26a',r:.09}]);
sign('Fruit & veg','#30a46c','#fff',X1-.22,4.6,3,4,-Math.PI/2,2.4);

// checkouts
function checkout(cx0,cz0){const g=grp(cx0,0,cz0);add(B(.9,.9,3.2),mat('#dfe3e7',.4,.1),0,.45,0,g);add(B(.6,.04,2.4),mat('#222',.6),0,.92,-.3,g);
  add(B(.5,.5,.5),'#2b2b2b',-.1,1.15,1.1,g);add(B(.4,.28,.04),new THREE.MeshStandardMaterial({color:'#0f3',emissive:'#1f8f4f',emissiveIntensity:.8}),-.1,1.48,1.05,g);
  add(CY(.04,.04,2.3,8),postM,.4,1.15,1.5,g);add(CY(.2,.2,.18,16),new THREE.MeshStandardMaterial({color:'#fff',emissive:'#ffd23f',emissiveIntensity:.8}),.4,2.35,1.5,g);
  add(B(.4,1.2,.8),'#e8452c',.75,.6,1.9,g);for(let i=0;i<6;i++)put('candy',B(.1,.14,.04),mat('#fff',.4),{x:cx0+.97,y:.3+Math.floor(i/2)*.35,z:cz0+1.7+(i%2)*.35,ry:Math.PI/2,c:pick(COLS,i*3)});
  blockObj(g);block(cx0-1.4,cz0-.2,cx0-.45,cz0+1.6)}
const TILLS=[4,8,12,16,20];TILLS.forEach(x=>checkout(x,Z1-4));
const cartGeo=B(.6,.45,.9),cartGlass=new THREE.MeshStandardMaterial({color:'#b8c2cc',transparent:true,opacity:.25,metalness:.6,roughness:.3}),wireM=new THREE.LineBasicMaterial({color:'#8c96a0'});
function cart(cx0,cz0,ry,p=scene){const g=grp(cx0,0,cz0,ry,p);
  add(cartGeo,cartGlass,0,.75,0,g,false);const e=new THREE.LineSegments(new THREE.EdgesGeometry(cartGeo),wireM);e.position.set(0,.75,0);g.add(e);
  for(let i=1;i<6;i++){add(B(.01,.45,.01),'#8c96a0',-.3,.75,-.45+i*.15,g,false);add(B(.01,.45,.01),'#8c96a0',.3,.75,-.45+i*.15,g,false)}
  add(B(.62,.04,.04),'#e8452c',0,1.05,.5,g);for(const [a,b] of [[-.25,-.35],[.25,-.35],[-.25,.35],[.25,.35]]){add(CY(.06,.06,.04,10),'#333',a,.08,b,g).rotation.z=Math.PI/2;add(B(.02,.45,.02),'#8c96a0',a,.32,b,g)}
  for(let i=0;i<3;i++)add(B(.2,.22,.16),pick(COLS,i*3+(cx0|0)),-.15+i*.15,.65,-.15+i*.12,g);return g}
for(let i=0;i<4;i++)cart(-11+i*.25,Z1-1.6,0);block(-11.4,Z1-2.1,-9.9,Z1-1);
for(let i=0;i<5;i++)add(B(.5,.25,.35),'#e8452c',-8.8,.13+i*.13,Z1-1.4);block(-9.1,Z1-1.6,-8.5,Z1-1.2);

// clothing department
const shirtShape=new THREE.Shape();[[-.18,.32],[-.36,.22],[-.42,.08],[-.3,.02],[-.26,.1],[-.24,-.32],[.24,-.32],[.26,.1],[.3,.02],[.42,.08],[.36,.22],[.18,.32],[.08,.26],[-.08,.26]].forEach((p,i)=>i?shirtShape.lineTo(p[0],p[1]):shirtShape.moveTo(p[0],p[1]));
const SHIRT=new THREE.ExtrudeGeometry(shirtShape,{depth:.05,bevelEnabled:true,bevelThickness:.015,bevelSize:.015,bevelSegments:2});SHIRT.translate(0,0,-.025);
const hangerG=new THREE.TorusGeometry(.04,.008,6,10);
const RACKS=[]; // interaction spots {x,z,kind}
function rail(cx0,cz0,len,ry,seed){const g=grp(cx0,0,cz0,ry);for(const s of [-1,1]){add(CY(.03,.03,1.6,8),postM,s*len/2,.8,0,g);add(B(.08,.04,.6),postM,s*len/2,.02,0,g)}
  add(CY(.025,.025,len,8),postM,0,1.6,0,g).rotation.z=Math.PI/2;
  const n=Math.floor(len/.16);for(let i=0;i<n;i++){const sh=add(SHIRT,pick(COLS,i*3+seed),-len/2+.1+i*.16,1.22,0,g);sh.rotation.y=Math.PI/2+(i%2?.06:-.06);add(hangerG,'#ddd',-len/2+.1+i*.16,1.62,0,g,false)}
  blockObj(g,.05);RACKS.push({x:cx0,z:cz0,kind:'top',r:len/2+1.4});
  const nx=Math.sin(ry),nz=Math.cos(ry);POI.push({x:cx0+nx*1,z:cz0+nz*1,ry:ry+Math.PI,act:'reach'},{x:cx0-nx*1,z:cz0-nz*1,ry,act:'reach'})}
rail(-22,4,2.6,0,1);rail(-22,7.2,2.6,0,4);rail(-19.5,-3.5,2.2,Math.PI/2,7);rail(-24,-8,2.6,0,9);rail(-24,12,2.6,0,12);
{const g=grp(-18.6,0,1.8);add(CY(.05,.05,1.5,8),postM,0,.75,0,g);add(new THREE.TorusGeometry(.6,.025,6,32),postM,0,1.5,0,g).rotation.x=Math.PI/2;add(CY(.3,.35,.05,16),postM,0,.03,0,g);
  for(let i=0;i<14;i++){const a=i/14*6.283;const sh=add(SHIRT,pick(COLS,i*2+3),Math.cos(a)*.6,1.12,Math.sin(a)*.6,g);sh.rotation.y=-a}
  blockObj(g);RACKS.push({x:-18.6,z:1.8,kind:'top',r:1.6});POI.push({x:-17.4,z:1.8,ry:-Math.PI/2,act:'reach'})}
{const g=grp(X0+.55,0,-1);add(B(.7,2.6,7),'#c99a63',0,1.3,0,g);
  for(let r=0;r<4;r++)for(let c=0;c<6;c++){add(B(.66,.03,1.1),'#b07a4f',.02,.25+r*.62,-2.9+c*1.16,g,false);for(let k=0;k<4;k++)put('fold',B(.5,.08,.42),mat('#fff',.8),{x:X0+.6,y:.31+r*.62+k*.085,z:-1-2.9+c*1.16,c:pick(COLS,c*4+r)})}
  blockObj(g);RACKS.push({x:X0+1,z:-1,kind:'top',r:2.4});POI.push({x:X0+1.6,z:-2.5,ry:-Math.PI/2,act:'reach'},{x:X0+1.6,z:1,ry:-Math.PI/2,act:'reach'})}
{const g=grp(X0+.3,0,7.5);add(B(.1,2,3),mat('#f2e6d8',.8),0,1.6,0,g);blockObj(g,.35);
  for(let r=0;r<3;r++)for(let c=0;c<5;c++){const y=1+r*.55,z=7.5-1.1+c*.55;const hc=pick(COLS,r*5+c*2);
    if((r+c)%2){put('capdome',new THREE.SphereGeometry(.16,14,10,0,6.283,0,Math.PI/2),mat('#fff',.6),{x:X0+.5,y,z,rz:-1.3,c:hc});put('capbrim',CY(.12,.12,.02,14),mat('#fff',.6),{x:X0+.64,y:y-.06,z,rz:-1.3,c:hc})}
    else{put('beanie',new THREE.SphereGeometry(.16,14,10,0,6.283,0,Math.PI*.55),mat('#fff',.85),{x:X0+.5,y,z,rz:-1.3,c:hc});put('pom',S(.05,8,6),mat('#fff',.9),{x:X0+.62,y:y+.08,z})}}
  RACKS.push({x:X0+1,z:7.5,kind:'hat',r:1.8});POI.push({x:X0+1.6,z:7.5,ry:-Math.PI/2,act:'reach'})}
sign('Hats','#1d1410','#ffd23f',X0+.38,2.95,7.5,1.4,Math.PI/2,2.5);
{const g=grp(-17,0,13.5);add(CY(.05,.05,1.6,8),postM,0,.8,0,g);add(CY(.3,.3,.05,16),postM,0,.03,0,g);
  for(let r=0;r<4;r++)for(let i=0;i<6;i++){const a=i/6*6.283+r*.5;const gg=grp(Math.cos(a)*.16,.9+r*.22,Math.sin(a)*.16,-a+Math.PI/2,g);for(const s of [-1,1])add(new THREE.TorusGeometry(.045,.01,6,14),pick(['#1d1410','#e5484d','#3e63dd','#d6409f'],r+i),s*.05,0,0,gg,false)}
  blockObj(g,.1);RACKS.push({x:-17,z:13.5,kind:'glasses',r:1.4})}
{const g=grp(-25,0,Z0+2.4);add(B(4.6,2.6,.12),'#c99a63',0,1.3,-1.1,g);for(const x of [-2.3,0,2.3])add(B(.12,2.6,2.2),'#c99a63',x,1.3,0,g);
  for(const x of [-1.15,1.15]){const cur=add(new THREE.CylinderGeometry(1,1,2.2,16,1,true,0,Math.PI),new THREE.MeshStandardMaterial({color:'#e8452c',roughness:.9,side:THREE.DoubleSide}),x,1.25,.5,g);cur.scale.set(1.05,1,.15);add(CY(.02,.02,2.2,6),postM,x,2.4,1.05,g).rotation.z=Math.PI/2}
  block(-27.4,Z0,-22.6,Z0+3.6)}
sign('Fitting rooms','#1d1410','#fff',-25,3,Z0+3.5,2.8);
add(B(.04,1.8,.8),new THREE.MeshStandardMaterial({color:'#ffffff',metalness:1,roughness:.05}),X0+.27,1.2,-7,scene,false);add(B(.06,1.9,.9),'#c99a63',X0+.22,1.2,-7);
sign('Clothing','#30a46c','#fff',X0+.24,4.6,1,5,Math.PI/2);

// manager's office
const OCX=X1-3.5,OCZ=Z0+2.8;const OFFICE_DOOR={x:OCX-1.6,z:OCZ+3.1},OFFICE_IN={x:OCX+1.1,z:OCZ-.2};
{const g=grp(OCX,0,OCZ);for(const [w,d,x,z] of [[5,.08,0,2.2],[.08,4.4,-2.5,0]]){add(B(w,2.8,d),glassM,x,1.4,z,g,false);add(B(w,.12,d+.04),'#1b2a6b',x,2.85,z,g)}
  add(B(1,2.4,.1),'#6b4b3a',-1.6,1.2,2.22,g);add(S(.05),'#ffd23f',-1.25,1.2,2.3,g);add(B(1.8,.8,.9),'#6b4b3a',.6,.4,-.6,g);add(B(.6,.4,.05),'#2b2b2b',.6,1.05,-.8,g);add(CY(.25,.2,.5,12),'#b07a4f',1.9,.25,1.6,g);add(S(.45,12,10),'#2f8f5b',1.9,.85,1.6,g);
  add(S(.16),new THREE.MeshStandardMaterial({color:'#e5484d',emissive:'#e5484d',emissiveIntensity:1.2}),-1.6,2.6,2.3,g);
  block(OCX-2.6,Z0,X1,OCZ+2.25)}
sign('MANAGER','#1b2a6b','#ffd23f',OCX-.6,3.25,OCZ+2.25,2.6);

// sample stands (servers added later)
const STANDS=[];
function stand(x,z,food,label,ry,v){const g=grp(x,0,z,ry);
  add(B(1.8,.95,.8),'#ffffff',0,.48,0,g);add(B(1.9,.08,.9),'#e8452c',0,.98,0,g);
  for(let i=0;i<6;i++)add(B(.32,.07,1),i%2?'#ffffff':'#e8452c',-.8+i*.32,2.2,-.05,g);
  for(const s of [-1,1])add(CY(.04,.04,1.25,8),'#999',s*.88,1.6,-.4,g);
  add(CY(.38,.38,.04,24),mat('#e8e8e8',.2,.5),0,1.04,.1,g);
  for(let i=0;i<9;i++){add(food.g||S(.07,10,8),food.c,-.22+(i%3)*.22,1.1,.1+(Math.floor(i/3)-1)*.18,g);add(CY(.006,.006,.12,4),'#e8d5b0',-.22+(i%3)*.22,1.18,.1+(Math.floor(i/3)-1)*.18,g,false)}
  const sg=new THREE.Mesh(new THREE.PlaneGeometry(1.7,.42),new THREE.MeshStandardMaterial({map:signTex(label,'#ffffff','#1d1410'),roughness:.6}));sg.position.set(0,2.62,0);g.add(sg);
  const nx=Math.sin(ry),nz=Math.cos(ry);
  blockObj(g);block(x-nx*.95-.35,z-nz*.95-.35,x-nx*.95+.35,z-nz*.95+.35);
  STANDS.push({x,z,ry,label,v,front:{x:x+nx*1.05,z:z+nz*1.05},memory:null});
  POI.push({x:x+nx*1.1+nz*.5,z:z+nz*1.1-nx*.5,ry:ry+Math.PI,act:'eat'})}
stand(-4.5,7.6,{c:'#ffc53d',g:B(.1,.08,.1)},'Cheese +1',0,1);
stand(1.5,Z0+4.6,{c:'#ff7a59'},'Sushi +3',0,3);
stand(21.8,4,{c:'#e5484d'},'Fruit +1',Math.PI/2,1);
STANDS.push({x:-14.5,z:Z0+2.8,ry:0,label:'Cake +2',v:2,front:{x:-14.5,z:Z0+4.1},memory:null});

// static people blocks (servers, cashiers, mannequins)
for(const x of TILLS)block(x-1.25,Z1-4.15,x-.55,Z1-3.45);
block(-19,10.2,-16.8,11.6);

// ---------- detail pass: pillars, promo displays, pallets, posters, floor bands ----------
{const pillarM=mat('#f1ebe3',.8);
  for(const [x,z] of [[-13,1.5],[1.5,1.5],[16.5,1.5],[-8.5,-25.5],[11.5,-25.5]]){add(B(.7,WALL_H,.7),pillarM,x,WALL_H/2,z);add(B(.74,.3,.74),'#e8452c',x,3.2,z);add(B(.74,.18,.74),'#2f8f5b',x,.09,z);block(x-.4,z-.4,x+.4,z+.4)}
  // pallets with drink packs and boxes
  function pallet(cx0,cz0,col,label){const g=grp(cx0,0,cz0);add(B(1.3,.14,1.1),'#b88a55',0,.07,0,g);
    const lt=tex(256,128,(x,w,h)=>{x.fillStyle=col;x.fillRect(0,0,w,h);x.fillStyle='#fff';x.font='700 54px '+FONT;x.textAlign='center';x.textBaseline='middle';x.fillText(label,w/2,h/2)});
    const bm=new THREE.MeshStandardMaterial({map:lt,roughness:.75});
    for(let l=0;l<4;l++)for(let i=0;i<2;i++)for(let j=0;j<2;j++){const b=add(B(.6,.36,.52),bm,-.31+i*.62,.33+l*.37,-.27+j*.54,g);b.rotation.y=(l+i+j)%2?.03:-.03}
    add(B(1.4,.5,.04),new THREE.MeshStandardMaterial({map:signTex('-25%','#ffd23f','#e8452c'),roughness:.6}),0,1.95,.56,g);
    blockObj(g,.05);POI.push({x:cx0,z:cz0+1.3,ry:Math.PI,act:'reach'})}
  pallet(8,4.5,'#3e63dd','AQUA');pallet(11,4.5,'#e8452c','COLA');pallet(14,8.5,'#2f8f5b','JUICE');
  // round promo tables with stacked boxes
  function promo(cx0,cz0,ci){const g=grp(cx0,0,cz0);add(CY(1,1.05,.8,32),'#e8452c',0,.4,0,g);add(CY(1.08,1.08,.06,32),'#ffffff',0,.83,0,g);
    for(let r=0;r<3;r++)for(let i=0;i<8-r*2;i++){const a=i/(8-r*2)*Math.PI*2+r;const rr=.75-r*.25;put('cereal'+((ci+r)%5),G.cereal,cereal[(ci+r)%5],{x:cx0+Math.cos(a)*rr,y:1.12+r*.5,z:cz0+Math.sin(a)*rr,ry:-a+Math.PI/2})}
    add(CY(.03,.03,1.4,8),postM,0,2.3,0,g);add(B(1.2,.5,.05),new THREE.MeshStandardMaterial({map:signTex('NEW!','#ffffff','#e8452c'),roughness:.6}),0,3.1,0,g);
    blockObj(g,.05);POI.push({x:cx0+1.6,z:cz0,ry:-Math.PI/2,act:'reach'},{x:cx0-1.6,z:cz0,ry:Math.PI/2,act:'reach'})}
  promo(2,6,0);promo(-11,7,2);
  // wet floor sign and basket stacks
  {const g=grp(6,0,-1.5,.6);for(const s2 of [-1,1]){const p2=add(B(.45,.8,.03),'#ffd23f',0,.4,s2*.12,g);p2.rotation.x=s2*.28}blockObj(g,.05)}
  // floor walkway bands
  const bandM=new THREE.MeshStandardMaterial({color:'#d8cbb8',roughness:.5});
  for(const [z,w] of [[-1.2,2.2],[Z0+3.1,2.4]]){add(new THREE.PlaneGeometry(X1-X0-18,w),bandM,4,.012,z,scene,false).rotation.x=-Math.PI/2}
  // wall posters
  function poster(text,sub,bg,fg,x,y,z,w,ry){const t=tex(512,256,(c,W,H)=>{c.fillStyle=bg;c.fillRect(0,0,W,H);c.fillStyle='rgba(255,255,255,.18)';for(let i=0;i<6;i++){c.beginPath();c.arc(W*.8,H*.5,40+i*30,0,6.3);c.fill()}
      c.fillStyle=fg;c.font='700 92px '+FONT;c.textAlign='left';c.textBaseline='middle';c.fillText(text,30,H*.4);c.font='600 40px '+FONT;c.fillText(sub,34,H*.72)});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w/2),new THREE.MeshStandardMaterial({map:t,roughness:.7}));m.position.set(x,y,z);m.rotation.y=ry;scene.add(m)}
  poster('Fresh!','picked this morning','#30a46c','#fff',X1-.22,6.2,-12,5,-Math.PI/2);
  poster('Big Deals','every single day','#e8452c','#fff',X0+.22,6.2,-14,5,Math.PI/2);
  poster('Try me!','free samples today','#ffd23f','#1d1410',-20,6.4,Z0+.22,5,0);
  poster('Chill out','frozen & dairy','#3e63dd','#fff',16,6.4,Z0+.22,5,0);
}

// instanced products
for(const {geo,m,items} of buckets.values())instanced(geo,m,items,items.length<400);

// ---------- merge static meshes ----------
function toNI(g){return g.index?g.toNonIndexed():g.clone()}
function mergeStatic(){
  const groups=new Map(),dead=[];scene.updateMatrixWorld(true);
  scene.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||o.userData.keep)return;const m=o.material;if(!groups.has(m))groups.set(m,{cast:false,geos:[]});const e=groups.get(m);
    const g=toNI(o.geometry);for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
    g.applyMatrix4(o.matrixWorld);e.geos.push(g);e.cast=e.cast||o.castShadow;dead.push(o)});
  for(const o of dead)o.parent.remove(o);
  for(const [m,e] of groups){const g=mergeGeometries(e.geos,false);if(!g)continue;const mesh=new THREE.Mesh(g,m);mesh.castShadow=e.cast&&!m.transparent;mesh.receiveShadow=true;scene.add(mesh)}
}
mergeStatic();
buildGrid();

// ---------- characters ----------
const SKIN=['#f3c9a8','#e3ad85','#c98c60','#8f5b3c','#f7dcc8','#5f3b25'];
const HAIRS=['#3a2618','#a0622d','#d9b26a','#8a8a8a','#1a1412','#b8442e'];
const _sk=new Map(),_cl=new Map();
const weave=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');const id=x.createImageData(128,128);
  for(let j=0;j<128;j++)for(let i=0;i<128;i++){const k=(j*128+i)*4;const v=((i%4<2)^(j%4<2))?150:105;const n=v+(Math.random()*30-15);id.data[k]=128+(n-128)*.35;id.data[k+1]=128+(((j%4<2)?140:115)-128)*.35;id.data[k+2]=255;id.data[k+3]=255}
  x.putImageData(id,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(6,6);return t})();
const hairBump=(()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#808080';x.fillRect(0,0,256,256);
  for(let i=0;i<900;i++){const g=90+Math.random()*90|0;x.strokeStyle=`rgb(${g},${g},${g})`;x.lineWidth=1+Math.random()*2;const px=Math.random()*256,py=Math.random()*256;x.beginPath();x.moveTo(px,py);x.quadraticCurveTo(px+4,py+12,px+Math.random()*6-3,py+26);x.stroke()}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);return t})();
function sk(c){if(!_sk.has(c))_sk.set(c,new THREE.MeshPhysicalMaterial({color:c,roughness:.52,sheen:.6,sheenColor:new THREE.Color('#ff8a6a'),sheenRoughness:.45,clearcoat:.08,clearcoatRoughness:.6}));return _sk.get(c)}
function cl(c,rough=.88){const k=c+rough;if(!_cl.has(k)){const col=new THREE.Color(c);_cl.set(k,new THREE.MeshPhysicalMaterial({color:col,roughness:rough,sheen:1,sheenRoughness:.55,sheenColor:col.clone().lerp(new THREE.Color('#ffffff'),.45),normalMap:weave,normalScale:new THREE.Vector2(.35,.35)}))}return _cl.get(k)}
const _hm=new Map();function hm(c){if(!_hm.has(c))_hm.set(c,new THREE.MeshStandardMaterial({color:c,roughness:.7,bumpMap:hairBump,bumpScale:2.5}));return _hm.get(c)}
const EYEW=new THREE.MeshPhysicalMaterial({color:'#fbfbf6',roughness:.15,clearcoat:1,clearcoatRoughness:.05});
const DARK=new THREE.MeshPhysicalMaterial({color:'#15100c',roughness:.1,clearcoat:1});
const GLASS=new THREE.MeshPhysicalMaterial({color:'#dff2ff',roughness:.02,transparent:true,opacity:.25,depthWrite:false});
const IRIS=['#5a3a1e','#3d6b8f','#4c6b33','#2b1a10'].map(c=>new THREE.MeshPhysicalMaterial({color:c,roughness:.15,clearcoat:1}));
function lathe(pts,seg=40){return new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),seg)}
// chubby torso with belly pushed forward
const TORSO=(()=>{const g=lathe([[0,0],[.46,0],[.53,.05],[.61,.24],[.64,.44],[.61,.64],[.54,.8],[.42,.92],[.26,.99],[.12,1.01],[0,1.01]],44);
  const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i),z=p.getZ(i),x=p.getX(i);const f=Math.max(0,Math.sin(Math.min(1,Math.max(0,(y-.02)/.7))*Math.PI));if(z>0)p.setZ(i,z*(1+.22*f));else p.setZ(i,z*.86);p.setX(i,x*(1+.03*f))}
  g.computeVertexNormals();return g})();
const HIPS=lathe([[0,0],[.47,0],[.52,.06],[.53,.2],[.49,.26],[0,.26]],36);
const HEAD=(()=>{const g=new THREE.SphereGeometry(.56,48,36);const p=g.attributes.position;
  for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i);const t=-y/.56;if(t>0){const s=1+.1*t*(1-t)*2.2;x*=s;z*=s}if(y>0){x*=1-.04*(y/.56);}
    p.setXYZ(i,x,y*1.04,z*.95)}g.computeVertexNormals();return g})();
const LEG=lathe([[0,-.62],[.13,-.62],[.15,-.55],[.16,-.2],[.175,0],[.15,.08],[0,.1]],24);
const SHOE=(()=>{const g=new THREE.SphereGeometry(.17,24,16,0,Math.PI*2,0,Math.PI*.55);g.scale(1,.75,1.55);return g})();
const SOLE=(()=>{const g=new THREE.CylinderGeometry(.17,.17,.05,24);g.scale(1,1,1.55);return g})();
const SLEEVE=lathe([[0,-.3],[.15,-.3],[.16,-.24],[.17,0],[.15,.08],[0,.1]],20);
const ARM=new THREE.CapsuleGeometry(.105,.3,6,16);
const HAND=(()=>{const g=new THREE.SphereGeometry(.12,20,14);g.scale(.95,1.15,.8);return g})();
const THUMB=new THREE.CapsuleGeometry(.04,.06,4,8);
const SMILE=new THREE.TorusGeometry(.085,.018,8,20,Math.PI*.9);
const BROW=new THREE.TorusGeometry(.1,.026,8,16,Math.PI*.6);
const NOSE=(()=>{const g=new THREE.SphereGeometry(.13,24,18);g.scale(.95,.85,1.05);return g})();
const EAR=(()=>{const g=new THREE.SphereGeometry(.12,16,12);g.scale(.45,1,.75);return g})();
const SCLERA=(()=>{const g=new THREE.SphereGeometry(.125,24,18);g.scale(1,1.2,.55);return g})();
const LID=(()=>{const g=new THREE.SphereGeometry(.133,24,12,0,Math.PI*2,0,Math.PI*.42);g.scale(1,1.2,.62);return g})();
const COLLAR=(()=>{const g=new THREE.TorusGeometry(.2,.055,10,28);g.scale(1,1,.85);return g})();
function hairCap(phi=.42,r=.585){return new THREE.SphereGeometry(r,40,24,0,Math.PI*2,0,Math.PI*phi)}
const BALDRING=(()=>{const g=new THREE.SphereGeometry(.575,40,16,Math.PI*.15,Math.PI*1.7,Math.PI*.42,Math.PI*.2);return g})();
function mergeChildren(group){const by=new Map();for(const c of [...group.children]){if(!c.isMesh)continue;c.updateMatrix();const g=toNI(c.geometry);g.applyMatrix4(c.matrix);for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));if(!by.has(c.material))by.set(c.material,{geos:[],cast:false});const e=by.get(c.material);e.geos.push(g);e.cast=e.cast||c.castShadow;group.remove(c)}
  for(const [m,e] of by){const mm=new THREE.Mesh(mergeGeometries(e.geos,false),m);mm.castShadow=e.cast;mm.receiveShadow=true;group.add(mm)}}
function person(o){
  const g=new THREE.Group(),body=new THREE.Group();g.add(body);
  const skin=o.mannequin?new THREE.MeshPhysicalMaterial({color:'#ece8e2',roughness:.35,clearcoat:.5}):sk(o.skin||SKIN[0]);
  const shirt=cl(o.shirt),pants=cl(o.pants||'#33415c',.92),shoeM=mat(o.shoe||'#2a2522',.45),soleM=mat('#f0ece4',.7);
  const legs=[],arms=[];
  for(const s of [-1,1]){const hip=new THREE.Group();hip.position.set(s*.22,.68,0);body.add(hip);
    add(LEG,pants,0,0,0,hip);add(SHOE,shoeM,0,-.62,.08,hip);add(SOLE,soleM,0,-.64,.08,hip);mergeChildren(hip);legs.push(hip)}
  const core=new THREE.Group();body.add(core);
  add(HIPS,pants,0,.6,0,core).scale.z=.86;
  if(o.belt||!o.apron){add(CY(.535,.535,.07,36),mat('#2a1d14',.5),0,.83,0,core).scale.z=.9;add(B(.13,.09,.03),mat('#d9b35a',.3,.8),0,.83,.48,core)}
  const tor=add(TORSO,shirt,0,.8,0,core);
  add(COLLAR,shirt,0,1.78,0,core).rotation.x=Math.PI/2;
  for(const s of [-1,1]){const f=add(B(.2,.03,.15),shirt,s*.1,1.76,.2,core);f.rotation.set(.5,s*.5,s*.35)}
  for(let i=0;i<3;i++)add(S(.025,8,6),mat('#f4efe6',.3),0,1.6-i*.22,.555+(i===2?.07:i===1?.05:0),core,false);
  if(o.bag){const b=add(B(.42,.5,.2),cl(o.bag,.6),.5,1.05,-.34,core);b.rotation.y=.4;add(new THREE.TorusGeometry(.18,.025,8,16,Math.PI),cl(o.bag,.6),.5,1.3,-.34,core).rotation.y=.4}
  if(o.badge){add(CY(.08,.08,.03,6),mat('#ffd23f',.25,.8),-.26,1.45,.5,core).rotation.x=Math.PI/2+.2;add(B(.14,.24,.08),mat('#1d1410',.4),.3,1.4,.46,core);for(const s of [-1,1])add(B(.07,.95,.02),mat('#d8e84a',.6),s*.2,1.3,.53,core,false)}
  if(o.apron){const a=add(new THREE.CylinderGeometry(.66,.7,.95,36,1,true,-0.9,1.8),cl('#ffffff',.8),0,1.15,0,core);a.scale.z=.92;add(B(.5,.07,.03),cl('#e8452c'),0,1.6,.52,core)}
  mergeChildren(core);
  for(const s of [-1,1]){const sh=new THREE.Group();sh.position.set(s*.56,1.6,0);body.add(sh);
    const sl=add(SLEEVE,shirt,s*.08,-.02,0,sh);sl.rotation.z=s*.3;
    const ar=add(ARM,skin,s*.2,-.42,0,sh);ar.rotation.z=s*.22;
    add(HAND,skin,s*.27,-.68,.02,sh);const th=add(THUMB,skin,s*.2,-.62,.1,sh);th.rotation.set(.6,0,s*-.5);
    mergeChildren(sh);arms.push(sh)}
  const head=new THREE.Group();head.position.y=2.32;body.add(head);
  add(CY(.2,.23,.3,24),skin,0,-.5,0,head);
  add(HEAD,skin,0,0,0,head);
  if(!o.mannequin){
    const iris=IRIS[(o.eye??(o.skin?o.skin.charCodeAt(2):0))%IRIS.length];
    for(const s of [-1,1]){add(EAR,skin,s*.56,-.02,-.02,head);
      add(SCLERA,EYEW,s*.19,.08,.47,head,false);const ir=add(S(.075,18,14),iris,s*.19,.06,.52,head,false);ir.scale.z=.45;
      const pu=add(S(.042,14,10),DARK,s*.19,.06,.548,head,false);pu.scale.z=.4;add(S(.02,8,6),EYEW,s*.19+.032,.1,.566,head,false);
      const lid=add(LID,skin,s*.19,.08,.47,head,false);lid.rotation.x=-.25;
      const br=add(BROW,hm(o.hair||'#3a2618'),s*.2,.27,.5,head,false);br.rotation.set(-.25,0,Math.PI*.2+(s<0?0:0));br.rotation.z=Math.PI*.2;br.scale.x=s
    }
    const ns=add(NOSE,sk(o.skin||SKIN[0]),0,-.08,.57,head);
    add(SMILE,mat('#6b2b25',.5),0,-.27,.49,head,false).rotation.z=Math.PI*1.05;
    const hc=hm(o.hair||'#3a2618');
    if(!o.hat){
      if(o.style==='bob'){add(hairCap(.6,.605),hc,0,.03,-.05,head);}
      else if(o.style==='bun'){add(hairCap(.46,.59),hc,0,.04,-.02,head);add(S(.21,20,16),hc,0,.56,-.28,head)}
      else if(o.style==='bald'){}
      else{const h=add(hairCap(.42,.59),hc,0,.05,-.05,head);h.rotation.x=-.32;add(S(.2,16,12),hc,.12,.4,.3,head).scale.set(1.7,.55,.9);for(const s2 of [-1,1])add(S(.09,10,8),hc,s2*.5,.12,.14,head).scale.set(.5,1.3,.9)}
    }
  }
  if(o.hat==='cap'){const hc=cl(o.hatC,.75);add(hairCap(.36,.605),hc,0,.1,0,head);const br=add(CY(.33,.33,.045,32),hc,0,.33,.5,head);br.scale.z=1.15;br.rotation.x=.2;add(S(.05,10,8),hc,0,.67,0,head)}
  if(o.hat==='beanie'){const hc=cl(o.hatC,.95);add(hairCap(.36,.615),hc,0,.12,0,head);const cf=add(CY(.56,.6,.15,40),hc,0,.33,0,head);add(S(.15,14,10),cl('#ffffff',.95),0,.76,0,head)}
  if(o.glasses){const fm=mat('#1d1410',.3);for(const s of [-1,1]){add(new THREE.TorusGeometry(.13,.02,10,28),fm,s*.19,.07,.585,head,false);add(new THREE.CircleGeometry(.125,24),GLASS,s*.19,.07,.585,head,false)}add(B(.13,.025,.025),fm,0,.1,.6,head,false)}
  mergeChildren(head);
  scene.add(g);g.position.set(o.x||0,0,o.z||0);g.rotation.y=o.ry||0;g.scale.setScalar(.88);
  g.userData={body,head,legs,arms,walk:0,phase:Math.random()*6,reach:0,eat:0,carry:!!o.carry,look:0,outfit:o};
  return g;
}
function animate(p,dt,moving,speedFac,t){const u=p.userData;
  u.walk+=((moving?1:0)-u.walk)*Math.min(1,dt*8);u.phase+=dt*(5.2*speedFac+.01);
  const sw=Math.sin(u.phase)*u.walk;
  u.legs[0].rotation.x=sw*.7;u.legs[1].rotation.x=-sw*.7;
  u.body.position.y=Math.abs(Math.cos(u.phase))*.07*u.walk+Math.sin(t*2+u.phase)*.008*(1-u.walk);
  u.body.rotation.z=Math.sin(u.phase)*.04*u.walk;u.body.rotation.x=.06*u.walk;
  const aL=u.arms[0],aR=u.arms[1];
  aL.rotation.x=-sw*.6;aL.rotation.z=0;
  if(u.carry){aR.rotation.x=0;aR.rotation.z=-2.55}
  else if(u.cart){aL.rotation.x=-1.25;aR.rotation.x=-1.25;aR.rotation.z=0}
  else{const r=u.reach,e=u.eat;aR.rotation.x=sw*.6*(1-Math.max(r,e))-1.9*r-2.2*e;aR.rotation.z=.25*e}
  if(u.cart){aL.rotation.x=-1.25}
  u.head.rotation.y=u.look*(1-u.walk);u.head.rotation.x=-.18*u.reach;
}
const angTo=(a,b)=>{let d=b-a;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return d};

// static people
person({x:-18.4,z:10.6,ry:.5,shirt:PAL.purple,pants:'#2b2b2b',skin:'#e6e6e6',mannequin:true,hat:'cap',hatC:PAL.yellow,glasses:true});
person({x:-17.3,z:11.1,ry:.3,shirt:PAL.teal,pants:'#3e63dd',skin:'#e6e6e6',mannequin:true,hat:'beanie',hatC:PAL.red,bag:PAL.orange});
const statics=[];
for(const s of STANDS.slice(0,3))statics.push(person({x:s.x-Math.sin(s.ry)*.95,z:s.z-Math.cos(s.ry)*.95,ry:s.ry,shirt:'#ffffff',apron:true,skin:'#e0ac83',hat:'cap',hatC:'#e8452c'}));
for(const x of TILLS)statics.push(person({x:x-.9,z:Z1-3.8,ry:Math.PI/2,shirt:'#30a46c',skin:pick(SKIN,x),hat:'cap',hatC:'#ffffff'}));
statics.push(person({x:-14.5,z:Z0+1.75,ry:0,shirt:'#ffffff',apron:true,skin:SKIN[3],style:'bun',hair:'#111'}));
statics.forEach((p,i)=>p.userData.look=0);

// shoppers
const outfitOf=(i)=>({shirt:pick(COLS,i*3+1),pants:pick(['#33415c','#5a3a22','#2b2b2b','#3e63dd','#7a6a55','#1f6f5b'],i),skin:pick(SKIN,i*2+1),hair:pick(HAIRS,i),style:pick(['short','bob','bun','short','bald'],i),hat:i%3===0?'cap':i%4===1?'beanie':null,hatC:pick(COLS,i*5+2),glasses:i%4===2,bag:i%5===0?pick(COLS,i+4):null});
function randFree(){for(;;){const x=rnd(X0+1,X1-1),z=rnd(Z0+1,Z1-1.5);const [i,j]=cellOf(x,z);if(!blocked[j*GW+i])return {x,z}}}
const npcs=[];const npcList=[];
const N=34;
for(let i=0;i<N;i++){const p0=i<POI.length?POI[(i*7)%POI.length]:randFree();const st=freeAt(p0.x,p0.z)?p0:randFree();
  const p=person({x:st.x,z:st.z,ry:rnd(0,6),...outfitOf(i)});
  const n={p,speed:rnd(1.05,1.45)*(i%9===4?.7:1),path:[],state:'act',timer:rnd(.5,4),act:'reach',face:p.rotation.y,stuck:0,lastX:st.x,lastZ:st.z};
  if(i===3||i===11){n.cart=cart(0,0,0,p);n.cart.position.set(0,0,.95);p.userData.cart=true;n.speed=1.1}
  npcs.push(n);npcList.push(p)}
function nextGoal(n){
  for(let tries=0;tries<6;tries++){const g=Math.random()<.85?ri(POI):{...randFree(),ry:null,act:'look'};
    if(n.cart&&g.act==='eat')continue;
    const path=findPath(n.p.position.x,n.p.position.z,g.x,g.z);if(path&&path.length){n.path=path;n.goal=g;n.state='walk';return}}
  n.state='act';n.timer=1;n.act='look';
}
// player
let youOutfit={shirt:PAL.green,pants:'#3e63dd',skin:SKIN[1],hat:'beanie',hatC:PAL.yellow,glasses:true,hair:'#3a2618',style:'short',bag:null};
let you=person({x:-4.5,z:10.2,ry:Math.PI,...youOutfit});
const pl={vx:0,vz:0,face:Math.PI,changing:0,eating:0};
const WALK_SPEED=4.3,WALK_SNEAK=2;
// guard
const guard=person({x:2,z:8.6,ry:Math.PI/2,shirt:'#1b2a6b',pants:'#1b2a6b',skin:SKIN[2],hat:'cap',hatC:'#ffd23f',badge:true,belt:true,carry:true});
const sus=person({shirt:PAL.pink,pants:'#2b2b2b',skin:SKIN[4],hat:'cap',hatC:PAL.teal,style:'bob'});
function attachSus(){guard.userData.body.add(sus);sus.position.set(.5,2.5,-.1);sus.rotation.set(0,Math.PI/2,Math.PI/2);sus.scale.setScalar(.9);guard.userData.carry=true}
function dropSus(){scene.add(sus);sus.position.set(OFFICE_IN.x,0,OFFICE_IN.z);sus.rotation.set(0,-2.2,0);sus.scale.setScalar(.88);guard.userData.carry=false}
attachSus();
const gd={phase:'toOffice',path:findPath(2,8.6,OFFICE_DOOR.x,OFFICE_DOOR.z)||[],timer:0,face:Math.PI/2,speed:1.35};

// ---------- labels ----------
const labels=[
 {o:new THREE.Vector3(-4.5,3.3,7.6),t:'Sample stand: one free sample per look'},
 {get:()=>guard.position,h:4.1,t:'Guard carrying a suspect to the office',play:1},
 {o:new THREE.Vector3(OCX,3.6,OCZ+2.3),t:"Manager's office"},
 {o:new THREE.Vector3(-22,2.6,5.6),t:'Clothing: anything you take counts as stolen'},
 {o:new THREE.Vector3(-4.25,3.4,Z1),t:'Entrance: the freed guard walks back in here'},
 {get:()=>you.position,h:2.95,t:'You'}];
const lroot=$('labels');labels.forEach(l=>{l.el=document.createElement('div');l.el.className='label';l.el.textContent=l.t;lroot.appendChild(l.el)});
let showLabels=true;

// ---------- input ----------
const keys={};let joy={x:0,y:0,id:null,ox:0,oy:0};
addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();keys[k]=true;if(k==='e'&&!e.repeat)interact()});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false});
const stickEl=$('stick'),knob=$('knob');
// Camera look: pointer lock on PC (click the game, move the mouse), drag on the right side of a phone screen.
let camYaw=0,camPitch=.42,look=null;
const LOOK_MOUSE=.0024,LOOK_TOUCH=.0075;
const lockHint=$('lockHint');
const canLock=!touch&&'requestPointerLock' in cv;
const locked=()=>document.pointerLockElement===cv;
function addLook(dx,dy,k){camYaw-=dx*k;camPitch=Math.max(.12,Math.min(1.05,camPitch+dy*k))}
document.addEventListener('pointerlockchange',()=>{lockHint.hidden=locked()||mode!=='game'||!canLock});
document.addEventListener('mousemove',e=>{if(locked())addLook(e.movementX,e.movementY,LOOK_MOUSE)});
cv.addEventListener('pointerdown',e=>{if(mode!=='game')return;
  if(e.pointerType==='mouse'){if(canLock&&!locked()){const p=cv.requestPointerLock();if(p&&p.catch)p.catch(()=>{})}if(!locked()){look={id:e.pointerId,x:e.clientX,y:e.clientY};try{cv.setPointerCapture(e.pointerId)}catch{}}return}
  if(e.clientX>innerWidth*.45){look={id:e.pointerId,x:e.clientX,y:e.clientY};cv.setPointerCapture(e.pointerId);return}
  joy.id=e.pointerId;joy.ox=e.clientX;joy.oy=e.clientY;cv.setPointerCapture(e.pointerId);document.body.classList.add('phone');stickEl.style.left=(e.clientX-65)+'px';stickEl.style.top=(e.clientY-65)+'px';stickEl.style.bottom='auto'});
cv.addEventListener('pointermove',e=>{
  if(look&&e.pointerId===look.id){addLook(e.clientX-look.x,e.clientY-look.y,e.pointerType==='mouse'?LOOK_MOUSE*1.6:LOOK_TOUCH);look.x=e.clientX;look.y=e.clientY;return}
  if(e.pointerId!==joy.id)return;let dx=e.clientX-joy.ox,dy=e.clientY-joy.oy;const d=Math.hypot(dx,dy),mx=55;if(d>mx){dx*=mx/d;dy*=mx/d}joy.x=dx/mx;joy.y=dy/mx;knob.style.transform=`translate(${dx}px,${dy}px)`});
const endPtr=e=>{if(look&&e.pointerId===look.id)look=null;if(e.pointerId!==joy.id)return;joy={x:0,y:0,id:null,ox:0,oy:0};knob.style.transform='';stickEl.style.left='';stickEl.style.top='';stickEl.style.bottom=''};
cv.addEventListener('pointerup',endPtr);cv.addEventListener('pointercancel',endPtr);
cv.addEventListener('contextmenu',e=>e.preventDefault());
$('act').addEventListener('click',()=>interact());
$('chat').addEventListener('click',()=>toast('"Not me, I just love cheese."'));

// ---------- gameplay ----------
let samples=0,stolen=0;
function toast(m){const d=document.createElement('div');d.textContent=m;$('toast').appendChild(d);setTimeout(()=>d.remove(),2600);while($('toast').children.length>2)$('toast').firstChild.remove()}
const lookDiff=(a,b)=>{if(!b)return 3;if(a.shirt!==b.shirt)return 3;let n=0;for(const k of ['pants','hat','hatC','glasses','bag'])if(a[k]!==b[k])n++;return n===0?0:n===1?1:2};
const CHANCE=[0,.5,.75,1];
function nearStand(){const p=you.position;let best=null,bd=1.7;for(const s of STANDS){const d=Math.hypot(p.x-s.front.x,p.z-s.front.z);if(d<bd){bd=d;best=s}}return best}
function nearRack(){const p=you.position;let best=null,bd=1e9;for(const r of RACKS){const d=Math.hypot(p.x-r.x,p.z-r.z);if(d<r.r&&d<bd){bd=d;best=r}}return best}
function rebuildYou(){const pos=you.position.clone(),ry=you.rotation.y;scene.remove(you);you=person({x:pos.x,z:pos.z,ry,...youOutfit})}
function interact(){
  if(mode!=='game'||pl.changing>0||pl.eating>0)return;
  const s=nearStand();
  if(s){const d=lookDiff(youOutfit,s.memory);pl.eating=.7;
    if(Math.random()<CHANCE[d]){samples+=s.v;s.memory={...youOutfit};toast('Yum! +'+s.v+' ('+s.label.split(' ')[0]+')')}else toast('"Hey, you again!" The server remembers you.');return}
  const r=nearRack();
  if(r){pl.changing=.9;const o={...youOutfit};
    if(r.kind==='top'){let c;do{c=ri(COLS)}while(c===o.shirt);o.shirt=c;toast('New top. That counts as stolen goods.')}
    else if(r.kind==='hat'){const opts=[['cap',ri(COLS)],['beanie',ri(COLS)]];const [h,hc]=ri(opts);o.hat=h;o.hatC=hc;toast('New hat. Stolen!')}
    else{o.glasses=!o.glasses;toast(o.glasses?'Glasses on. Stolen!':'Glasses off.')}
    stolen++;youOutfit=o;setTimeout(rebuildYou,350)}
}

// ---------- quality / camera ----------
let composer=null,hq=false;
const GradeShader={uniforms:{tDiffuse:{value:null}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);vec3 col=c.rgb;float l=dot(col,vec3(.299,.587,.114));col=mix(vec3(l),col,1.14);col=mix(col,col*col*(3.-2.*col),.18);col*=vec3(1.025,1.0,.965);vec2 d=vUv-.5;col*=1.-dot(d,d)*.6;gl_FragColor=vec4(col,c.a);}'};
let aoPass=null,bloomPass=null;
function buildComposer(){try{const rt=new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,samples:touch?2:4});composer=new EffectComposer(renderer,rt);composer.addPass(new RenderPass(scene,cam));
  aoPass=new GTAOPass(scene,cam,innerWidth,innerHeight);aoPass.updateGtaoMaterial({radius:.5,distanceExponent:1.6,thickness:1,scale:1.15,samples:12});composer.addPass(aoPass);
  bloomPass=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.32,.5,2.2);composer.addPass(bloomPass);
  composer.addPass(new OutputPass());composer.addPass(new ShaderPass(GradeShader));composer.setSize(innerWidth,innerHeight);setHQ(hq)}catch(e){console.warn(e);composer=null}}
function setHQ(v){hq=v;if(aoPass)aoPass.enabled=v;if(bloomPass)bloomPass.enabled=true;}
buildComposer();
let mode='game';
const camT=new THREE.Vector3(),camL=new THREE.Vector3();
// Third-person camera: rigid orbit around a smoothed follow point, pulled in when a shelf or wall is behind you.
const follow=new THREE.Vector3();let camDist=5,camReady=false;
const CAM_D=5.6,SHOULDER=0;
function camGoal(dt=1){const p=you.position;
  if(!camReady){follow.set(p.x,0,p.z);camReady=true}
  const k=1-Math.exp(-dt*18);follow.x+=(p.x-follow.x)*k;follow.z+=(p.z-follow.z)*k;
  const sy=Math.sin(camYaw),cy=Math.cos(camYaw),cp=Math.cos(camPitch),sp=Math.sin(camPitch);
  const ox=cy*SHOULDER,oz=-sy*SHOULDER;
  let d=CAM_D;for(let i=1;i<=14;i++){const t=i/14*CAM_D*cp;if(!freeAt(follow.x+ox+sy*t,follow.z+oz+cy*t,.15)){d=Math.max(1.6,(t-.35)/cp);break}}
  camDist=d<camDist?d:camDist+(d-camDist)*(1-Math.exp(-dt*4));
  camT.set(follow.x+ox+sy*cp*camDist,1.55+sp*camDist,follow.z+oz+cy*cp*camDist);
  camL.set(follow.x-sy*.6,1.9,follow.z-cy*.6)}
function setMode(m){mode=m;$('bGame').setAttribute('aria-pressed',m==='game');$('bOrbit').setAttribute('aria-pressed',m==='orbit');controls.enabled=m==='orbit';roofBits.forEach(b=>b.visible=m==='game');lockHint.hidden=m!=='game'||!canLock||locked();if(m!=='game'&&locked())document.exitPointerLock();
  if(m==='orbit'){cam.position.set(2,46,44);controls.target.set(0,0,-5);controls.update()}else{camGoal();cam.position.copy(camT);cam.lookAt(camL)}}
$('bGame').addEventListener('click',()=>setMode('game'));$('bOrbit').addEventListener('click',()=>setMode('orbit'));
$('bPhone').addEventListener('click',()=>{const on=document.body.classList.toggle('phone');$('bPhone').setAttribute('aria-pressed',on)});
$('bPhone').setAttribute('aria-pressed',document.body.classList.contains('phone'));
$('bLabels').addEventListener('click',()=>{showLabels=!showLabels;$('bLabels').setAttribute('aria-pressed',showLabels);lroot.style.display=showLabels?'':'none'});
$('bQ').setAttribute('aria-pressed',hq);
$('bQ').addEventListener('click',()=>{setHQ(!hq);$('bQ').setAttribute('aria-pressed',hq)});
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?72:50;cam.updateProjectionMatrix();composer?.setSize(w,h)}
addEventListener('resize',resize);resize();setMode('game');

// ---------- update ----------
let T=0,clockLeft=462;
function followPath(ent,path,speed,dt){
  if(!path.length)return false;const p=ent.position,tg=path[0],dx=tg.x-p.x,dz=tg.z-p.z,d=Math.hypot(dx,dz);
  if(d<.12){path.shift();return path.length>0}
  const st=Math.min(d,speed*dt);p.x+=dx/d*st;p.z+=dz/d*st;return Math.atan2(dx,dz);
}
function turn(ent,target,dt,rate=8){ent.rotation.y+=angTo(ent.rotation.y,target)*Math.min(1,dt*rate)}
function update(dt){
  T+=dt;clockLeft=Math.max(0,clockLeft-dt);
  // player
  if(mode==='game'){
    // Arrow left/right turn the camera (for trackpads); WASD / arrow up-down / joystick move relative to the camera.
    if(keys.arrowleft)camYaw+=dt*2.6;if(keys.arrowright)camYaw-=dt*2.6;
    let ix=(keys.d?1:0)-(keys.a?1:0)+joy.x,iz=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0)+joy.y;
    let il=Math.hypot(ix,iz);if(il<.12&&joy.id!==null){ix=iz=0;il=0}if(il>1){ix/=il;iz/=il;il=1}
    {const sy=Math.sin(camYaw),cy=Math.cos(camYaw),wx=ix*cy+iz*sy,wz=-ix*sy+iz*cy;ix=wx;iz=wz}
    const joyMode=joy.id!==null,sneak=keys.shift;
    let sp=sneak?WALK_SNEAK:WALK_SPEED;if(joyMode)sp=il<.6?WALK_SNEAK:WALK_SPEED;if(pl.changing>0||pl.eating>0)sp*=.35;
    const acc=1-Math.exp(-dt*(il>0?14:18));
    pl.vx+=(ix*sp-pl.vx)*acc;pl.vz+=(iz*sp-pl.vz)*acc;
    const p=you.position;const nx=p.x+pl.vx*dt,nz=p.z+pl.vz*dt;
    if(freeAt(nx,nz)||!freeAt(p.x,p.z)){p.x=nx;p.z=nz}else{if(freeAt(nx,p.z))p.x=nx;else pl.vx*=.2;if(freeAt(p.x,nz))p.z=nz;else pl.vz*=.2}
    // Bump softly off other shoppers instead of walking through them.
    for(const o of [...npcs.map(n=>n.p),guard,...statics]){const dx=p.x-o.position.x,dz=p.z-o.position.z,d=Math.hypot(dx,dz);if(d<.72&&d>1e-3){const push=(.72-d);const qx=p.x+dx/d*push,qz=p.z+dz/d*push;if(freeAt(qx,qz)){p.x=qx;p.z=qz}}}
    const v=Math.hypot(pl.vx,pl.vz);if(il>.05)pl.face=Math.atan2(ix,iz);turn(you,pl.face,dt,16);
    you.userData.body.rotation.x=0;
    animate(you,dt,v>.3,v/1.9,T);
  }else animate(you,dt,false,1,T);
  pl.changing=Math.max(0,pl.changing-dt);pl.eating=Math.max(0,pl.eating-dt);
  you.userData.eat+=((pl.eating>.2?1:0)-you.userData.eat)*Math.min(1,dt*10);
  you.userData.body.rotation.y=pl.changing>0?Math.sin(T*25)*.25:0;
  // npcs
  for(const n of npcs){const p=n.p,u=p.userData;
    if(n.state==='walk'){
      let blockedAhead=false;const fx=Math.sin(p.rotation.y),fz=Math.cos(p.rotation.y);
      for(const o of npcs){if(o===n)continue;const dx=o.p.position.x-p.position.x,dz=o.p.position.z-p.position.z,d=Math.hypot(dx,dz);if(d<.85&&(dx*fx+dz*fz)/d>.55){blockedAhead=true;break}}
      {const dx=you.position.x-p.position.x,dz=you.position.z-p.position.z,d=Math.hypot(dx,dz);if(d<.85&&(dx*fx+dz*fz)/d>.55)blockedAhead=true}
      const spd=blockedAhead?n.speed*.15:n.speed;
      const r=followPath(p,n.path,spd,dt);
      if(typeof r==='number')turn(p,r,dt,7);
      if(!n.path.length){n.state='act';n.act=n.goal.act||'look';n.timer=n.act==='eat'?rnd(2.5,4):rnd(1.8,5);if(n.goal.ry!=null)n.face=n.goal.ry;else n.face=p.rotation.y}
      // stuck guard
      if(Math.hypot(p.position.x-n.lastX,p.position.z-n.lastZ)<.01)n.stuck+=dt;else n.stuck=0;n.lastX=p.position.x;n.lastZ=p.position.z;
      if(n.stuck>3){n.stuck=0;nextGoal(n)}
      u.reach+=(0-u.reach)*Math.min(1,dt*8);u.eat+=(0-u.eat)*Math.min(1,dt*8);
      animate(p,dt,!blockedAhead,spd/1.3,T);
    }else{
      turn(p,n.face,dt,5);n.timer-=dt;
      const tr=n.act==='reach'&&n.timer%2.2<1.1?1:0,te=n.act==='eat'&&n.timer%1.6<.9?1:0;
      u.reach+=(tr-u.reach)*Math.min(1,dt*6);u.eat+=(te-u.eat)*Math.min(1,dt*6);u.look=Math.sin(T*.7+u.phase)*.5;
      animate(p,dt,false,1,T);
      if(n.timer<=0)nextGoal(n);
    }
  }
  for(const s of statics){s.userData.look=Math.sin(T*.5+s.userData.phase)*.45;animate(s,dt,false,1,T)}
  animate(sus,dt,false,1,T);
  // guard
  {const g=guard;
    if(gd.phase==='toOffice'||gd.phase==='toPick'||gd.phase==='patrol'||gd.phase==='toStart'){
      const r=followPath(g,gd.path,gd.speed,dt);if(typeof r==='number')turn(g,r,dt,7);
      animate(g,dt,gd.path.length>0,gd.speed/1.3,T);
      if(!gd.path.length){
        if(gd.phase==='toOffice'){gd.phase='drop';gd.timer=1.6;gd.face=Math.atan2(OFFICE_IN.x-g.position.x,OFFICE_IN.z-g.position.z)}
        else if(gd.phase==='patrol'){gd.left-=1;if(gd.left<=0){gd.phase='toPick';gd.path=findPath(g.position.x,g.position.z,OFFICE_DOOR.x,OFFICE_DOOR.z)||[]}else{const s=ri(STANDS);gd.path=findPath(g.position.x,g.position.z,s.front.x+rnd(-1.5,1.5),s.front.z+rnd(.5,2))||[];gd.timer=0}}
        else if(gd.phase==='toPick'){gd.phase='pick';gd.timer=1.4}
        else if(gd.phase==='toStart'){gd.phase='toOffice';gd.path=findPath(g.position.x,g.position.z,OFFICE_DOOR.x,OFFICE_DOOR.z)||[]}
      }
    }else{animate(g,dt,false,1,T);gd.timer-=dt;turn(g,gd.face,dt,6);
      if(gd.timer<=0){if(gd.phase==='drop'){dropSus();gd.phase='patrol';gd.left=3;gd.path=[];labels[1].el.textContent='Guard on patrol'}
        else if(gd.phase==='pick'){attachSus();gd.phase='toStart';const s=ri([{x:2,z:8.6},{x:-8.5,z:0},{x:11,z:7.8}]);gd.path=findPath(g.position.x,g.position.z,s.x,s.z)||[];labels[1].el.textContent='Guard carrying a suspect to the office'}}}
    g.userData.body.position.y+=0;
  }
  // doors
  const near=[you,...npcs.map(n=>n.p)].some(p=>Math.abs(p.position.x+4.25)<3&&p.position.z>Z1-3.2);const open=near?1:0;
  doorL.position.x+=((-5.5-1.6*open)-doorL.position.x)*Math.min(1,dt*5);doorR.position.x+=((-3+1.6*open)-doorR.position.x)*Math.min(1,dt*5);
}
function hud(){
  $('timer').textContent=Math.floor(clockLeft/60)+':'+String(Math.floor(clockLeft%60)).padStart(2,'0');
  $('nSamples').textContent=samples;$('nStolen').textContent=stolen+' stolen item'+(stolen===1?'':'s');
  const s=nearStand(),r=s?null:nearRack(),pr=$('prompt');
  let txt='';if(pl.changing>0)txt='Changing...';else if(pl.eating>0)txt='Munching...';else if(s)txt='Grab a sample';else if(r)txt=r.kind==='top'?'Steal a new top':r.kind==='hat'?'Steal a hat':'Try on glasses';
  pr.hidden=!txt||mode!=='game';pr.innerHTML=(s||r)&&!(pl.changing>0||pl.eating>0)?'<kbd>E</kbd>'+txt:txt;
  const act=$('act');act.disabled=!(s||r)||pl.changing>0||pl.eating>0;act.textContent=s?'Eat':r?'Change':'Eat';
  const ref=s||STANDS.reduce((a,b)=>Math.hypot(b.x-you.position.x,b.z-you.position.z)<Math.hypot(a.x-you.position.x,a.z-you.position.z)?b:a);
  const d=lookDiff(youOutfit,ref.memory);const spans=$('meter').querySelectorAll('span');spans.forEach((e,i)=>e.classList.toggle('on',i<d));
  $('meterTxt').textContent=(['Same look','Slightly different','Different','New look'])[d]+' at '+ref.label.split(' ')[0];
}
const v3=new THREE.Vector3();
function drawLabels(){if(!showLabels)return;const w=innerWidth,h=innerHeight;for(const l of labels){if(l.get){const p=l.get();v3.set(p.x,l.h,p.z)}else v3.copy(l.o);v3.project(cam);const vis=(mode!=='game'||l.play)&&v3.z<1&&Math.abs(v3.x)<1.05&&Math.abs(v3.y)<1.05;l.el.style.display=vis?'':'none';if(vis){l.el.style.left=((v3.x+1)/2*w)+'px';l.el.style.top=((1-v3.y)/2*h)+'px'}}}
{const crt=new THREE.WebGLCubeRenderTarget(256,{type:THREE.HalfFloatType});const cc=new THREE.CubeCamera(.1,80,crt);cc.position.set(0,2.6,-1);scene.add(cc);roofBits.forEach(b=>b.visible=true);cc.update(renderer,scene);
  const env=pmrem.fromCubemap(crt.texture);scene.environment=env.texture;scene.environmentIntensity=.75;scene.remove(cc);setMode(mode)}
const clock=new THREE.Clock();
// Auto quality: keep ~50+ fps by lowering or raising render resolution.
let fAcc=0,fN=0;
function adapt(dt){fAcc+=dt;fN++;if(fAcc<1.5)return;const avg=fAcc/fN;fAcc=0;fN=0;let n=pr;
  if(avg>1/45)n=Math.max(.55,pr*.82);else if(avg<1/58)n=Math.min(MAXPR,pr*1.1);
  if(Math.abs(n-pr)>.02){pr=n;renderer.setPixelRatio(pr);composer?.setPixelRatio(pr);resize()}}
renderer.setAnimationLoop(()=>{
  const dt=Math.min(.25,clock.getDelta());let left=dt;while(left>1e-4){const st=Math.min(left,1/30);update(st);left-=st}
  if(mode==='game'){camGoal(dt);cam.position.copy(camT);cam.lookAt(camL)}else controls.update();
  for(const o of [...npcList,guard,...statics]){const dx=o.position.x-cam.position.x,dz=o.position.z-cam.position.z;o.visible=mode!=="game"||dx*dx+dz*dz>4}
  {const p=mode==='game'?you.position:controls.target,q=1.0;const sx=Math.round(p.x/q)*q,sz=Math.round(p.z/q)*q;sun.position.set(sx+9,26,sz+7);sun.target.position.set(sx,0,sz)}
  adapt(dt);
  if(composer)composer.render();else renderer.render(scene,cam);
  hud();drawLabels();
});
$('load').remove();
// QA hooks
window.__qa={update,get pr(){return pr},get camYaw(){return camYaw},set camYaw(v){camYaw=v},get you(){return you},npcs,guard,gd,boxes,freeAt,blocked,GW,cellOf,setMode,cam,controls,get T(){return T},renderer};
}
