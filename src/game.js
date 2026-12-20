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
const cam=new THREE.PerspectiveCamera(50,1,.1,320);
const controls=new OrbitControls(cam,cv);controls.enabled=false;controls.maxPolarAngle=1.42;controls.minDistance=5;controls.maxDistance=190;controls.enableDamping=true;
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
const X0=-60,X1=60,Z0=-58,Z1=38,WALL_H=9,CELL=.5,GW=(X1-X0)/CELL,GH=(Z1-Z0)/CELL,AR=.38;
const boxes=[];const blocked=new Uint8Array(GW*GH);
function block(x0,z0,x1,z1,h=99){boxes.push({x0,z0,x1,z1,h})}
const _b3=new THREE.Box3();
function blockObj(o,pad=0){o.updateWorldMatrix(true,true);_b3.setFromObject(o);block(_b3.min.x-pad,_b3.min.z-pad,_b3.max.x+pad,_b3.max.z+pad,_b3.max.y)}
function freeAt(x,z,r=AR,minH=0){if(x<X0+.3+r||x>X1-.3-r||z<Z0+.3+r||z>Z1-.25-r)return false;for(const b of boxes)if(b.h>minH&&x>b.x0-r&&x<b.x1+r&&z>b.z0-r&&z<b.z1+r)return false;return true}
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
const ENT_X=0;
const rng=(()=>{let a=1234567;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})();
const rpick=a=>a[Math.floor(rng()*a.length)];
const floorTex=tex(512,512,(x,w,h)=>{const cols=['#f3eee4','#e4efe8','#e4efe8','#f3eee4'];for(let k=0;k<4;k++){const i=k%2,j=k>>1;const v=(Math.random()*8-4)|0;x.fillStyle=cols[k];x.fillRect(i*w/2,j*h/2,w/2,h/2);x.fillStyle=`rgba(${v>0?255:0},${v>0?255:0},${v>0?255:0},${Math.abs(v)/100})`;x.fillRect(i*w/2,j*h/2,w/2,h/2)}
  for(let n=0;n<2600;n++){const r=Math.random();x.fillStyle=r<.5?'rgba(120,110,95,.18)':r<.8?'rgba(255,255,255,.5)':'rgba(60,140,110,.16)';const sz=Math.random()*2.6+.6;x.fillRect(Math.random()*w,Math.random()*h,sz,sz)}
  x.strokeStyle='#c9c0b1';x.lineWidth=5;x.strokeRect(0,0,w,h);x.beginPath();x.moveTo(w/2,0);x.lineTo(w/2,h);x.moveTo(0,h/2);x.lineTo(w,h/2);x.stroke();
  x.strokeStyle='rgba(255,255,255,.6)';x.lineWidth=2;for(const [a,b] of [[0,0],[w/2,0],[0,h/2],[w/2,h/2]]){x.beginPath();x.moveTo(a+4,b+h/2-4);x.lineTo(a+4,b+4);x.lineTo(a+w/2-4,b+4);x.stroke()}});
const floorRough=tex(512,512,(x,w,h)=>{x.fillStyle='#4a4a4a';x.fillRect(0,0,w,h);for(let n=0;n<400;n++){const g=60+Math.random()*50|0;x.fillStyle=`rgba(${g},${g},${g},.35)`;x.beginPath();x.arc(Math.random()*w,Math.random()*h,8+Math.random()*30,0,6.3);x.fill()}x.strokeStyle='#e0e0e0';x.lineWidth=7;x.strokeRect(0,0,w,h);x.beginPath();x.moveTo(w/2,0);x.lineTo(w/2,h);x.moveTo(0,h/2);x.lineTo(w,h/2);x.stroke()});
floorRough.colorSpace=THREE.NoColorSpace;floorRough.wrapS=floorRough.wrapT=THREE.RepeatWrapping;floorRough.repeat.set((X1-X0)/2.4,(Z1-Z0)/2.4);
floorTex.wrapS=floorTex.wrapT=THREE.RepeatWrapping;floorTex.repeat.set((X1-X0)/2.4,(Z1-Z0)/2.4);
add(new THREE.PlaneGeometry(X1-X0,Z1-Z0),new THREE.MeshStandardMaterial({map:floorTex,roughness:1,roughnessMap:floorRough,envMapIntensity:1.2}),0,0,(Z0+Z1)/2,scene,false).rotation.x=-Math.PI/2;
// clothing department floor: warm herringbone-ish wood with a carpet runner
const CL_X0=X0,CL_X1=-24,CL_Z0=Z0+2,CL_Z1=Z1-8;
const woodTex=tex(512,512,(x,w,h)=>{for(let j=0;j<16;j++)for(let i=0;i<5;i++){const off=(j%2)*w/8;const c=['#d9b48a','#cfa77b','#d4ad82','#c99f72'][(i*3+j)%4];x.fillStyle=c;x.fillRect(i*w/4+off-w/8,j*h/16,w/4,h/16);x.fillStyle='rgba(0,0,0,.12)';x.fillRect(i*w/4+off-w/8,j*h/16,2,h/16);x.fillRect(0,j*h/16,w,1)}
  for(let n=0;n<500;n++){x.fillStyle='rgba(90,50,20,.06)';x.fillRect(Math.random()*w,Math.random()*h,Math.random()*30,1)}});
woodTex.wrapS=woodTex.wrapT=THREE.RepeatWrapping;woodTex.repeat.set((CL_X1-CL_X0)/4,(CL_Z1-CL_Z0)/4);
add(new THREE.PlaneGeometry(CL_X1-CL_X0,CL_Z1-CL_Z0),new THREE.MeshStandardMaterial({map:woodTex,roughness:.45}),(CL_X0+CL_X1)/2,.01,(CL_Z0+CL_Z1)/2,scene,false).rotation.x=-Math.PI/2;
add(new THREE.PlaneGeometry(3,CL_Z1-CL_Z0-4),new THREE.MeshStandardMaterial({color:'#8a3a4a',roughness:.95}),-44,.015,(CL_Z0+CL_Z1)/2,scene,false).rotation.x=-Math.PI/2;
const plaster=tex(256,256,(x,w,h)=>{x.fillStyle='#f6dccb';x.fillRect(0,0,w,h);for(let n=0;n<3000;n++){const a=Math.random()*.06;x.fillStyle=Math.random()<.5?`rgba(255,255,255,${a})`:`rgba(120,70,40,${a})`;x.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*4,2+Math.random()*4)}});plaster.wrapS=plaster.wrapT=THREE.RepeatWrapping;plaster.repeat.set(16,2);
const wallM=new THREE.MeshStandardMaterial({color:'#ffd9c2',map:plaster,roughness:.92});
add(B(X1-X0,WALL_H,.4),wallM,0,WALL_H/2,Z0);add(B(.4,WALL_H,Z1-Z0),wallM,X0,WALL_H/2,(Z0+Z1)/2);add(B(.4,WALL_H,Z1-Z0),wallM,X1,WALL_H/2,(Z0+Z1)/2);
for(const y of [3.2,WALL_H-.3]){add(B(X1-X0,y>4?.5:.25,.42),'#e8452c',0,y,Z0+.01);add(B(.42,y>4?.5:.25,Z1-Z0),'#e8452c',X0+.01,y,(Z0+Z1)/2);add(B(.42,y>4?.5:.25,Z1-Z0),'#e8452c',X1-.01,y,(Z0+Z1)/2)}
add(B(X1-X0,.25,.42),'#2f8f5b',0,.12,Z0+.01);add(B(.42,.25,Z1-Z0),'#2f8f5b',X0+.01,.12,(Z0+Z1)/2);add(B(.42,.25,Z1-Z0),'#2f8f5b',X1-.01,.12,(Z0+Z1)/2);
const glassM=new THREE.MeshPhysicalMaterial({color:'#cfeeff',transparent:true,opacity:.22,roughness:.05,depthWrite:false});
for(const [a,b] of [[X0,ENT_X-2.75],[ENT_X+2.75,X1]]){const w=b-a;add(B(w,.8,.3),'#e8452c',(a+b)/2,.4,Z1);add(B(w,1.6,.06),glassM,(a+b)/2,1.6,Z1,scene,false);block(a,Z1-.2,b,Z1+.2)}
const frontBits=[add(B(5.5,.12,.4),'#444',ENT_X,2.55,Z1,scene,false)];
const doorL=add(B(2.6,2.4,.06),glassM,ENT_X-1.25,1.25,Z1+.08,scene,false),doorR=add(B(2.6,2.4,.06),glassM,ENT_X+1.25,1.25,Z1-.08,scene,false);doorL.userData.keep=doorR.userData.keep=1;
add(B(5,.03,2.6),'#2f8f5b',ENT_X,.015,Z1-1.6,scene,false);
frontBits.push(sign('Welcome!','#e8452c','#fff',ENT_X,2.95,Z1,3));frontBits.forEach(b=>b.userData.keep=1);
const roofBits=[];
{const up=add(B(X1-X0,WALL_H-2.62,.4),wallM,0,(WALL_H+2.62)/2,Z1+.05,scene,false);up.userData.keep=1;roofBits.push(up);
 const ceilT=tex(256,256,(x,w,h)=>{x.fillStyle='#f3efe9';x.fillRect(0,0,w,h);x.strokeStyle='#d6cfc4';x.lineWidth=4;x.strokeRect(0,0,w,h);for(let n=0;n<900;n++){x.fillStyle='rgba(150,140,125,.15)';x.fillRect(Math.random()*w,Math.random()*h,2,2)}});ceilT.wrapS=ceilT.wrapT=THREE.RepeatWrapping;ceilT.repeat.set((X1-X0)/1.5,(Z1-Z0)/1.5);
 const ceil=add(new THREE.PlaneGeometry(X1-X0,Z1-Z0),new THREE.MeshStandardMaterial({map:ceilT,roughness:.95}),0,WALL_H,(Z0+Z1)/2,scene,false);ceil.rotation.x=Math.PI/2;ceil.userData.keep=1;roofBits.push(ceil);
 const lampM=new THREE.MeshStandardMaterial({color:'#ffffff',emissive:'#fff6e6',emissiveIntensity:3.2});const items=[];
 for(let x=X0+4;x<=X1-3;x+=5.5)for(let z=Z0+3;z<=Z1-2;z+=5)items.push({x,y:WALL_H-.4,z});
 roofBits.push(instanced(new THREE.BoxGeometry(2.6,.06,.7),lampM,items,false));
 roofBits.push(instanced(new THREE.BoxGeometry(2.8,.16,.9),mat('#d9d4cc',.6,.3),items.map(i=>({...i,y:WALL_H-.32})),false));
 roofBits.push(instanced(new THREE.CylinderGeometry(.012,.012,.3,4),mat('#555',.5),items.flatMap(i=>[{...i,x:i.x-1.2,y:WALL_H-.12},{...i,x:i.x+1.2,y:WALL_H-.12}]),false));
 const ductM=mat('#c9ced3',.35,.7);const ducts=[];for(let z=Z0+8;z<Z1;z+=24)ducts.push({x:0,y:WALL_H-.75,z,rz:Math.PI/2});
 roofBits.push(instanced(new THREE.CylinderGeometry(.5,.5,X1-X0-1,20),ductM,ducts,false));
 const beams=[];for(let x=X0+10;x<X1;x+=10)beams.push({x,y:WALL_H-.25,z:(Z0+Z1)/2});
 roofBits.push(instanced(new THREE.BoxGeometry(.35,.5,Z1-Z0),mat('#bdb6ab',.7),beams,false));}
sign('FRESHMART','#e8452c','#fff',0,6.8,Z0+.22,16);
sign('SALE -30%','#ffd23f','#e8452c',X1-.22,4.6,20,4,-Math.PI/2,1.6);
sign('Fresh daily','#30a46c','#fff',X1-.22,4.6,-8,5,-Math.PI/2,2.4);

// ---------- products: one texture atlas, hundreds of different packs ----------
const ATL=2048,CELLS=12,CS=Math.floor(ATL/CELLS);
const atlasCv=document.createElement('canvas');atlasCv.width=atlasCv.height=ATL;const actx=atlasCv.getContext('2d');actx.fillStyle='#fff';actx.fillRect(0,0,ATL,ATL);
let cellN=0;
function cell(draw){const i=cellN++;if(i>=CELLS*CELLS)return CELLS*CELLS-1;const cx0=(i%CELLS)*CS,cy0=Math.floor(i/CELLS)*CS;actx.save();actx.beginPath();actx.rect(cx0,cy0,CS,CS);actx.clip();actx.translate(cx0,cy0);draw(actx,CS,CS);actx.restore();return i}
const cellUV=i=>[(i%CELLS)*CS/ATL+.002,1-(Math.floor(i/CELLS)+1)*CS/ATL+.002,CS/ATL-.004,CS/ATL-.004];
const BRANDS=['Crunchos','Oat Moon','Choco Pop','Fiber Fox','Honey B','Nonna','Riso','Krisp!','Wavy','Hot Sam','Pretzo','Sunny','Bubbl','Fizzo','Lemonix','Brewly','Moo Moo','Yolko','Grainy','Puffs','Zesty','Tomatino','Beanz','Tuna Tom','Peachy','Mighty','Sparkle','Fluffy','Snuggle','Purrfect','Woofles','Choco Loco','Minty','Gummo','Tea Time','Kafe','Spicy Joe','Olivo','Jamjar','Nutty','Saucy','Mayo May','Ketchy','Aqua','Coco','Glow','Pip Pop','Biscotto','Velvet','Rustic','Bramble','Polar','Tango','Maple','Frosty','Golden','Nordic','Happy Hen','Bakehaus','Rolly'];
const LPAL=[['#e8452c','#ffd23f'],['#3e63dd','#ffffff'],['#8e4ec6','#f78fb3'],['#2f8f5b','#ffd23f'],['#f76b15','#fff1c2'],['#1b2a6b','#ffd23f'],['#12a594','#ffffff'],['#d6409f','#ffe3a3'],['#f5c400','#e8452c'],['#5a3a22','#f2d0a0'],['#2b2b2b','#ffd23f'],['#ffffff','#e8452c'],['#a3d9c9','#1b2a6b'],['#7a1f2b','#f2e6d8'],['#c9e86b','#2f5f3a'],['#ffb4a2','#7a1f2b']];
function txt(x,t,size,col,cx,cy,font='700'){x.fillStyle=col;x.font=font+' '+size+'px '+FONT;x.textAlign='center';x.textBaseline='middle';x.fillText(t,cx,cy)}
function fruitIcon(x,cx,cy,r,col){x.fillStyle=col;x.beginPath();x.arc(cx,cy,r,0,6.3);x.fill();x.fillStyle='rgba(255,255,255,.45)';x.beginPath();x.arc(cx-r*.35,cy-r*.35,r*.3,0,6.3);x.fill();x.fillStyle='#2f8f5b';x.beginPath();x.ellipse(cx+r*.3,cy-r*1.05,r*.35,r*.15,-.5,0,6.3);x.fill()}
const STYLE={
  box:(x,w,h,b,[bg,ac])=>{x.fillStyle=bg;x.fillRect(0,0,w,h);x.fillStyle=ac;x.fillRect(0,0,w,h*.3);txt(x,b,h*.17,bg,w/2,h*.15);const n=1+Math.floor(rng()*3);for(let i=0;i<n;i++)fruitIcon(x,w*(.3+i*.2+rng()*.1),h*(.58+rng()*.1),h*.11,rpick(['#e5484d','#f5c400','#f76b15','#8e4ec6','#ffffff']));x.fillStyle='rgba(255,255,255,.85)';x.beginPath();x.ellipse(w*.5,h*.88,w*.32,h*.06,0,0,6.3);x.fill();txt(x,rpick(['NEW','500g','FAMILY','BIO','-20%']),h*.07,bg,w*.5,h*.88)},
  can:(x,w,h,b,[bg,ac])=>{x.fillStyle=bg;x.fillRect(0,0,w,h);x.fillStyle=ac;x.fillRect(0,h*.58,w,h*.14);x.fillStyle='rgba(255,255,255,.25)';x.fillRect(0,h*.06,w,h*.05);for(let i=0;i<2;i++)txt(x,b,h*.2,ac===('#ffffff')?'#fff':'#fff',w*(.25+i*.5),h*.36);fruitIcon(x,w*.5,h*.82,h*.08,ac)},
  bag:(x,w,h,b,[bg,ac])=>{const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,ac);g.addColorStop(.35,bg);g.addColorStop(1,bg);x.fillStyle=g;x.fillRect(0,0,w,h);x.fillStyle='rgba(255,255,255,.18)';x.beginPath();x.moveTo(0,h*.6);x.quadraticCurveTo(w/2,h*.45,w,h*.62);x.lineTo(w,h*.7);x.quadraticCurveTo(w/2,h*.55,0,h*.7);x.fill();txt(x,b,h*.18,'#fff',w/2,h*.32);x.fillStyle='#f5d58a';for(let i=0;i<5;i++){x.beginPath();x.ellipse(w*(.25+i*.12),h*(.82+((i%2)*.04)),w*.07,h*.04,i,0,6.3);x.fill()}},
  bottle:(x,w,h,b,[bg,ac])=>{x.fillStyle=ac;x.fillRect(0,0,w,h);x.fillStyle=bg;x.fillRect(0,h*.15,w,h*.7);txt(x,b,h*.24,ac,w*.25,h*.5);txt(x,b,h*.24,ac,w*.75,h*.5)},
  jar:(x,w,h,b,[bg,ac])=>{x.fillStyle='#f6f0e2';x.fillRect(0,0,w,h);x.fillStyle=bg;x.fillRect(0,h*.2,w,h*.6);txt(x,b,h*.16,ac,w*.25,h*.45);txt(x,b,h*.16,ac,w*.75,h*.45);fruitIcon(x,w*.5,h*.62,h*.08,ac)},
  house:(x,w,h,b,[bg,ac])=>{x.fillStyle=bg;x.fillRect(0,0,w,h);x.fillStyle=ac;x.beginPath();x.moveTo(0,h*.7);x.lineTo(w,h*.45);x.lineTo(w,h*.6);x.lineTo(0,h*.85);x.fill();txt(x,b,h*.17,'#fff',w/2,h*.25);for(let i=0;i<6;i++){x.fillStyle='rgba(255,255,255,.6)';x.beginPath();x.arc(w*rng(),h*(.4+rng()*.2),h*.03+rng()*h*.03,0,6.3);x.fill()}},
  tp:(x,w,h,b,[bg,ac])=>{x.fillStyle='#ffffff';x.fillRect(0,0,w,h);for(let i=0;i<3;i++)for(let j=0;j<2;j++){x.fillStyle='#f3efe6';x.beginPath();x.arc(w*(.18+i*.32),h*(.32+j*.36),w*.14,0,6.3);x.fill();x.strokeStyle='#e0dbd0';x.stroke()}x.fillStyle=bg;x.fillRect(0,h*.8,w,h*.2);txt(x,b,h*.12,ac,w/2,h*.9)},
  pet:(x,w,h,b,[bg,ac])=>{x.fillStyle=bg;x.fillRect(0,0,w,h);x.fillStyle=ac;x.beginPath();x.arc(w*.5,h*.6,w*.25,0,6.3);x.fill();x.fillStyle=bg;for(const [dx,dy] of [[-.1,-.05],[.1,-.05],[0,.08]]){x.beginPath();x.arc(w*(.5+dx),h*(.6+dy),w*.05,0,6.3);x.fill()}txt(x,b,h*.15,ac,w/2,h*.18)},
  sack:(x,w,h,b,[bg,ac])=>{x.fillStyle='#f2e6cf';x.fillRect(0,0,w,h);x.fillStyle=bg;x.fillRect(w*.1,h*.25,w*.8,h*.45);txt(x,b,h*.15,ac,w/2,h*.4);x.fillStyle=ac;for(let i=0;i<8;i++)x.fillRect(w*(.15+i*.09),h*.6,w*.03,h*.05);txt(x,rpick(['1 kg','2 kg','5 kg']),h*.09,bg,w/2,h*.85)},
  carton:(x,w,h,b,[bg,ac])=>{x.fillStyle='#ffffff';x.fillRect(0,0,w,h);x.fillStyle=bg;x.beginPath();x.moveTo(0,h*.55);for(let i=0;i<=8;i++)x.lineTo(w*i/8,h*(.55+Math.sin(i)*.04));x.lineTo(w,h);x.lineTo(0,h);x.fill();txt(x,b,h*.16,bg,w/2,h*.28);txt(x,rpick(['1 L','FRESH','BIO','LIGHT']),h*.1,'#fff',w/2,h*.78)},
  tea:(x,w,h,b,[bg,ac])=>{x.fillStyle=bg;x.fillRect(0,0,w,h);x.strokeStyle=ac;x.lineWidth=6;x.strokeRect(10,10,w-20,h-20);txt(x,b,h*.16,ac,w/2,h*.4);x.fillStyle=ac;x.beginPath();x.ellipse(w/2,h*.7,w*.14,h*.07,0,0,6.3);x.fill()},
  choc:(x,w,h,b,[bg,ac])=>{x.fillStyle=bg;x.fillRect(0,0,w,h);x.fillStyle='#5a3a22';x.fillRect(0,h*.6,w,h*.4);x.fillStyle='#7a4f30';for(let i=0;i<4;i++)x.fillRect(w*(.05+i*.24),h*.64,w*.2,h*.14);txt(x,b,h*.18,ac,w/2,h*.3)},
  wine:(x,w,h,b,[bg,ac])=>{x.fillStyle='#f6f0e2';x.fillRect(0,0,w,h);x.strokeStyle='#7a1f2b';x.lineWidth=4;x.strokeRect(w*.08,h*.12,w*.38,h*.76);x.strokeRect(w*.54,h*.12,w*.38,h*.76);txt(x,b,h*.13,'#7a1f2b',w*.27,h*.4,'600');txt(x,b,h*.13,'#7a1f2b',w*.73,h*.4,'600');txt(x,'20'+(10+Math.floor(rng()*15)),h*.1,'#2b2b2b',w*.27,h*.65);txt(x,'20'+(10+Math.floor(rng()*15)),h*.1,'#2b2b2b',w*.73,h*.65)},
};
function brandCells(style,n){const out=[];for(let i=0;i<n;i++){const b=rpick(BRANDS),p=rpick(LPAL);out.push({cell:cell((x,w,h)=>STYLE[style](x,w,h,b,p)),col:p[0]})}return out}
// unit geometries, scaled per instance
const UG={box:B(1,1,1),can:CY(.5,.5,1,8),pillow:(()=>{const g=new THREE.BoxGeometry(1,1,1,4,6,2);const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i),z=p.getZ(i),x=p.getX(i);const e=1-Math.pow(Math.abs(y)*2,3);p.setZ(i,z*Math.max(.15,e)*(1-Math.abs(x)*.3));}g.computeVertexNormals();return g})(),
  bottle:new THREE.LatheGeometry([[0,0],[.5,.02],[.5,.56],[.4,.7],[.17,.86],[.17,1]].map(p=>new THREE.Vector2(p[0],p[1])),8),
  band:new THREE.CylinderGeometry(.5,.5,1,8,1,true),cap:CY(.5,.5,1,6),lid:CY(.5,.5,1,8),cup:CY(.5,.42,1,8)};
UG.bottle.translate(0,0,0);
const atlasBuckets=new Map();
const zoneOf=it=>Math.floor(it.x/14)+','+Math.floor(it.z/14);
function atlasPut(kind,mtl,it){const k=kind+'|'+mtl+'|'+zoneOf(it);if(!atlasBuckets.has(k))atlasBuckets.set(k,{kind,mtl,items:[]});atlasBuckets.get(k).items.push(it)}
const colorBuckets=new Map();
function colorPut(kind,mtl,it){const k=kind+'|'+mtl+'|'+zoneOf(it);if(!colorBuckets.has(k))colorBuckets.set(k,{kind,mtl,items:[]});colorBuckets.get(k).items.push(it)}
// a product: places the right meshes for its type
function product(P,x,y,z,ry){const [w,h,d]=P.size;
  if(P.kind==='bottle'||P.kind==='wine'){const r=w/2;colorPut('bottle',P.kind==='wine'?'glass':'plastic',{x,y,z,ry,sx:r*2,sy:h,sz:r*2,c:P.body});atlasPut('band','paper',{x,y:y+h*.38,z,ry,sx:r*2.04,sy:h*.3,sz:r*2.04,uv:cellUV(P.cell)});colorPut('cap','plastic',{x,y:y+h+.015,z,ry,sx:r*.75,sy:.03,sz:r*.75,c:P.capC});return}
  if(P.kind==='jar'){atlasPut('can','glossy',{x,y:y+h/2,z,ry,sx:w,sy:h,sz:w,uv:cellUV(P.cell)});colorPut('lid','metal',{x,y:y+h+.02,z,ry,sx:w*1.02,sy:.04,sz:w*1.02,c:P.capC});return}
  if(P.kind==='can'){atlasPut('can','metal',{x,y:y+h/2,z,ry,sx:w,sy:h,sz:w,uv:cellUV(P.cell)});return}
  if(P.kind==='cup'){atlasPut('cup','paper',{x,y:y+h/2,z,ry,sx:w,sy:h,sz:w,uv:cellUV(P.cell)});return}
  if(P.kind==='pillow'){atlasPut('pillow','glossy',{x,y:y+h/2,z,ry,sx:w,sy:h,sz:d,uv:cellUV(P.cell)});return}
  if(P.kind==='jug'){atlasPut('box','glossy',{x,y:y+h/2,z,ry,sx:w,sy:h,sz:d,uv:cellUV(P.cell)});colorPut('cap','plastic',{x:x,y:y+h+.03,z,ry,sx:.06,sy:.06,sz:.06,c:P.capC});return}
  atlasPut('box','paper',{x,y:y+h/2,z,ry,sx:w,sy:h,sz:d,uv:cellUV(P.cell)})}
// product families: shape, size, label style, and how many different brands
function family(kind,style,size,n,extra={}){return brandCells(style,n).map(b=>({kind,size:size.map(v=>v*(.92+rng()*.16)),cell:b.cell,body:extra.body?rpick(extra.body):b.col,capC:rpick(extra.caps||['#ffffff','#e8452c','#2b2b2b','#3e63dd','#ffd23f'])}))}
const FAM={
  cereal:family('box','box',[.32,.46,.1],8),tea:family('box','tea',[.2,.14,.12],5),coffee:family('pillow','bag',[.18,.28,.1],4),
  pasta:family('box','box',[.18,.28,.07],5),rice:family('pillow','sack',[.24,.32,.1],4),
  cans:family('can','can',[.19,.24,0],8),tuna:family('can','can',[.16,.08,0],4),
  jars:family('jar','jar',[.17,.2,0],6),sauce:family('bottle','bottle',[.13,.3,0],5,{body:['#d93a2b','#f5c400','#ffffff','#5a3a22']}),
  chips:family('pillow','bag',[.3,.4,.12],8),choc:family('box','choc',[.16,.22,.04],6),candy:family('pillow','bag',[.2,.26,.08],5),
  soda:family('bottle','bottle',[.2,.36,0],6,{body:['#cfeaff','#3a1f14','#ffffff','#b7f0c0','#ffd9a8']}),sodacan:family('can','can',[.13,.2,0],6),
  water:family('bottle','bottle',[.18,.38,0],3,{body:['#d6f0ff','#e6f7ff']}),juice:family('box','carton',[.14,.28,.14],6),
  wine:family('wine','wine',[.16,.42,0],8,{body:['#2a3d24','#3a1420','#1a2a1a','#d8e7c0'],caps:['#7a1f2b','#2b2b2b','#c9a24a']}),beer:family('can','can',[.13,.22,0],6),
  clean:family('jug','house',[.24,.32,.14],6),spray:family('bottle','bottle',[.14,.32,0],4,{body:['#5fd0ff','#ffe35f','#ff8ac8','#a8ff9e']}),
  paper:family('box','tp',[.46,.32,.3],4),towels:family('box','tp',[.3,.28,.28],3),
  pet:family('pillow','pet',[.36,.5,.16],5),petcan:family('can','can',[.14,.1,0],4),
  flour:family('pillow','sack',[.22,.3,.1],4),baking:family('box','tea',[.16,.2,.08],4),
  oil:family('bottle','bottle',[.12,.4,0],4,{body:['#e8d070','#c9e07a','#f0e2a0']}),spice:family('jar','jar',[.08,.12,0],5),
  milk:family('box','carton',[.12,.26,.12],5),yogurt:family('cup','carton',[.1,.12,0],5),eggs:family('box','tea',[.3,.08,.12],3),icecream:family('box','box',[.26,.16,.18],5),
};
// aisle categories: per shelf level, which families
const CAT={
  'Breakfast':[['cereal'],['cereal'],['cereal','tea'],['coffee','tea'],['cereal'],['coffee']],
  'Pasta & rice':[['rice'],['pasta'],['pasta'],['rice','pasta'],['pasta'],['flour']],
  'Canned food':[['cans'],['cans'],['tuna','cans'],['cans'],['tuna'],['cans']],
  'Sauces':[['jars'],['sauce'],['jars','sauce'],['oil'],['spice'],['jars']],
  'Snacks':[['chips'],['chips'],['chips'],['chips'],['candy'],['chips']],
  'Sweets':[['candy'],['choc'],['choc','candy'],['choc'],['candy'],['choc']],
  'Soft drinks':[['soda'],['soda'],['sodacan'],['soda'],['sodacan'],['soda']],
  'Water & juice':[['water'],['water'],['juice'],['juice'],['water'],['juice']],
  'Wine':[['wine'],['wine'],['wine'],['wine'],['wine'],['wine']],
  'Beer':[['beer'],['beer'],['beer'],['beer'],['beer'],['beer']],
  'Cleaning':[['clean'],['clean'],['spray'],['clean','spray'],['spray'],['clean']],
  'Paper':[['paper'],['paper'],['towels'],['towels'],['paper'],['towels']],
  'Pet food':[['pet'],['pet'],['petcan'],['pet'],['petcan'],['pet']],
  'Baking':[['flour'],['flour'],['baking'],['baking','spice'],['baking'],['flour']],
  'Oil & spices':[['oil'],['oil'],['spice'],['spice'],['oil'],['spice']],
};
const SH=[.14,.78,1.42,2.06,2.7,3.34];const GOND_H=4.1;
const PRICE=tex(256,32,(x,w,h)=>{x.fillStyle='#ffffff';x.fillRect(0,0,w,h);for(let i=0;i<8;i++){x.fillStyle='#ffd23f';x.fillRect(i*32+4,4,22,h-8);x.fillStyle='#1d1410';x.font='700 12px '+FONT;x.fillText((1+i*.37).toFixed(2),i*32+5,h-10)}});
PRICE.wrapS=THREE.RepeatWrapping;PRICE.repeat.set(40,1);const PRICE_M=new THREE.MeshStandardMaterial({map:PRICE,roughness:.5});
const shelfM=mat('#e9eef2',.4,.2),postM=mat('#9aa5ae',.35,.6),backM=mat('#e6e9ec',.7);
const buckets=new Map();const put=(key,geo,m,it)=>{if(!buckets.has(key))buckets.set(key,{geo,m,items:[]});buckets.get(key).items.push(it)};
const POI=[]; // {x,z,ry,act}
function fillShelf(x0,sx,z0,z1,h,fams,maxH){let z=z0+.12;
  while(z<z1-.15){const P=rpick(FAM[rpick(fams)]);const [w,ph,d]=P.size;const run=2+Math.floor(rng()*4);const step=(P.kind==='box'||P.kind==='pillow'||P.kind==='jug')?w+.02:w+.015;
    for(let k=0;k<run&&z+step/2<z1-.1;k++){const depth=(P.kind==='box'||P.kind==='pillow'||P.kind==='jug')?d:w;const rows=1;
      for(let r=0;r<rows;r++){const xx=x0+sx*(.58-depth/2-r*(depth+.02));const ry=sx>0?Math.PI/2:-Math.PI/2;
        if(P.kind==='box'||P.kind==='pillow'||P.kind==='jug'){product(P,xx,h+.02,z+step/2,ry)}else product(P,xx,h+.02,z+step/2,ry);
        if(ph<.16&&maxH>.4)product(P,xx,h+.02+ph+.01,z+step/2,ry)}
      z+=step}
    z+=.04}}
function gondola(x,z0,z1,catL,catR,col){
  const L=z1-z0,zc=(z0+z1)/2,g=grp(x,0,zc);
  add(B(1.3,.12,L),'#5c6770',0,.06,0,g);add(B(.08,GOND_H-.1,L),backM,0,GOND_H/2,0,g);
  for(const zz of [-L/2,L/2])add(B(1.3,GOND_H,.08),postM,0,GOND_H/2,zz,g);
  for(let zz=-L/2+3;zz<L/2-1;zz+=3)add(B(.12,GOND_H,.12),postM,0,GOND_H/2,zz,g);
  add(B(1.34,.18,L+.1),col,0,GOND_H+.05,0,g);
  for(const sx of [-1,1])add(B(.04,.1,L),col,sx*.66,.17,0,g,false);
  const pmat=PRICE_M;
  for(const sx of [-1,1])for(const h of SH){add(B(.6,.04,L),shelfM,sx*.33,h,0,g);add(B(.02,.06,L),pmat,sx*.64,h-.02,0,g,false)}
  for(const [sx,cat] of [[-1,catL],[1,catR]])SH.forEach((h,li)=>fillShelf(x,sx,z0,z1,h,CAT[cat][li],li<SH.length-1?SH[li+1]-h-.06:.6));
  blockObj(g);
  for(let zz=z0+1.5;zz<z1-.5;zz+=3)for(const sx of [-1,1])POI.push({x:x+sx*1.25,z:zz,ry:sx>0?-Math.PI/2:Math.PI/2,act:'reach'});
  return g;
}
const CATS=Object.keys(CAT);
const GX0=-18,GDX=5.2,NG=9;const BLOCKS=[[-46,-26],[-18,2]];
const AISLES=[];const GCOL=['#e8452c','#30a46c','#f5c400','#3e63dd','#8e4ec6','#f76b15','#12a594','#d6409f','#1b2a6b'];
let ci=0;
for(const [z0,z1] of BLOCKS)for(let k=0;k<NG;k++){const x=GX0+k*GDX;const cl=CATS[ci%CATS.length],cr=CATS[(ci+1)%CATS.length];ci+=2;gondola(x,z0,z1,cl,cr,GCOL[k%GCOL.length]);AISLES.push({x,z0,z1,cl,cr})}
// hanging aisle signs between gondolas (category of the shelves facing that aisle)
for(const [z0,z1] of BLOCKS)for(let k=0;k<NG-1;k++){const ax=GX0+k*GDX+GDX/2;const a=AISLES.find(A=>A.x===GX0+k*GDX&&A.z0===z0),b=AISLES.find(A=>A.x===GX0+(k+1)*GDX&&A.z0===z0);
  const name=(k+1+(z0<-30?0:8))+'  '+a.cr+(a.cr!==b.cl?' · '+b.cl:'');for(const z of [z1+1.2,z0-1.2]){sign(name,'#1b2a6b','#fff',ax,6.3,z,4.4,0,5.5);for(const d of [-1.9,1.9])add(CY(.01,.01,2.2,4),'#666',ax+d,7.9,z,scene,false)}}
function pyramid(cx0,cz0,P){for(let row=0;row<4;row++)for(let i=0;i<4-row;i++)for(let j=0;j<4-row;j++)product(P,cx0+(i-(3-row)/2)*.2,.24+row*.25,cz0+(j-(3-row)/2)*.2,0)}
for(const A of AISLES){const z=A.z1+.75;add(B(1.2,.24,1),'#e8452c',A.x,.12,z);block(A.x-.6,z-.55,A.x+.6,z+.55,1.3);pyramid(A.x,z,rpick(FAM.cans))}

// fridges along the back wall
function fridgeRow(xa,xb){const n=Math.floor((xb-xa)/1.6),z=Z0+.75;const glow=new THREE.MeshStandardMaterial({color:'#ffffff',emissive:'#dff4ff',emissiveIntensity:.9});
  for(let i=0;i<n;i++){const x=xa+.8+i*1.6;const g=grp(x,0,z);
    add(B(1.56,2.8,1.1),mat('#f4f6f8',.4),0,1.4,0,g);add(B(1.36,2.3,.05),glow,0,1.4,-.42,g,false);
    add(B(1.56,.35,1.12),'#12a594',0,2.95,0,g);
    for(const h of [.45,1.0,1.55,2.1]){add(B(1.36,.03,.8),mat('#dfe6ea',.3),0,h,0,g,false);
      const fam=FAM[['milk','yogurt','juice','eggs'][(i+Math.round(h*3))%4]];let xx=x-.6;while(xx<x+.6){const P=rpick(fam);product(P,xx+P.size[0]/2,h+.02,z+.12,Math.PI);xx+=P.size[0]+.02}}
    add(B(1.5,2.6,.04),glassM,0,1.4,.57,g,false);add(B(.04,2.6,.06),'#bfc7cf',.76,1.4,.57,g);add(B(.04,1,.05),'#bfc7cf',.6,1.4,.62,g);
    if(i%2===0)POI.push({x,z:z+1.6,ry:Math.PI,act:'reach'});
  }
  block(xa,Z0,xa+n*1.6,Z0+1.4);
}
fridgeRow(-20,28);
sign('Dairy & drinks','#12a594','#fff',4,4.2,Z0+.22,6);
function freezer(cx0,cz0,len){const g=grp(cx0,0,cz0);add(B(1.6,.9,len),mat('#f4f6f8',.4),0,.45,0,g);add(B(1.4,.02,len-.2),glassM,0,.92,0,g,false);add(B(1.64,.08,len+.04),'#3e63dd',0,.9,0,g);
  for(let i=0;i<Math.floor(len/.3)-1;i++)for(const sx of [-1,1])product(rpick(FAM.icecream),cx0+sx*.35,.7,cz0-len/2+.3+i*.3,0);
  blockObj(g);POI.push({x:cx0+1.35,z:cz0,ry:-Math.PI/2,act:'reach'},{x:cx0-1.35,z:cz0+1.5,ry:Math.PI/2,act:'reach'})}
freezer(31,-42,10);freezer(31,-28,10);sign('Frozen','#3e63dd','#fff',31,1.7,-22.9,1.6,0,3);

// bakery and deli on the back wall, right side
function counter(cx0,cz0,col,fill){const g=grp(cx0,0,cz0);
  add(B(5,1,1.1),col,0,.5,0,g);add(B(5,.06,1.15),'#7a4f30',0,1.03,0,g);
  add(B(4.8,.8,1),glassM,0,1.46,0,g,false);add(B(4.8,.04,1),mat('#dfe6ea',.2),0,1.4,0,g,false);
  fill(cx0,cz0,g);
  add(B(5,2.2,.5),col,0,1.1,-1.6,g);
  block(cx0-2.55,Z0,cx0+2.55,cz0+.6,2.3);
  for(const dx of [-1.5,0,1.5])POI.push({x:cx0+dx,z:cz0+1.5,ry:Math.PI,act:'reach'})}
const BAK_X=37,DELI_X=44;
counter(BAK_X,Z0+2.8,'#b07a4f',(cx0,cz0,g)=>{for(let i=0;i<10;i++){put('bread',CAP(.11,.28),mat('#c98a4b',.7),{x:cx0-2.1+i*.46,y:1.18,z:cz0-.15,rz:Math.PI/2});put('cake',CY(.16,.16,.14,18),mat('#ffffff',.5),{x:cx0-2+i*.46,y:1.5,z:cz0+.18,c:pick(['#f78fb3','#ffe3a3','#8a5a3c'],i)})}
  for(const h of [.7,1.3,1.9])for(let i=0;i<5;i++){add(B(.8,.25,.4),'#d9a866',-2+i*1,h,-1.3,g);for(let k=0;k<3;k++)put('loaf',S(.14,12,8),mat('#c98a4b',.7),{x:cx0-2.2+i+k*.2,y:h+.15,z:cz0-1.3,sx:1.4,sy:.8,sz:1})}});
counter(DELI_X,Z0+2.8,'#7a8a96',(cx0,cz0,g)=>{for(let i=0;i<9;i++){put('ham',CY(.14,.14,.3,14),mat('#e89a9a',.6),{x:cx0-2+i*.5,y:1.2,z:cz0-.1,rz:Math.PI/2});put('cheesew',CY(.2,.2,.12,16),mat('#ffd36b',.6),{x:cx0-2+i*.5,y:1.2,z:cz0+.25})}
  for(const h of [.8,1.5])for(let i=0;i<8;i++)put('salami',CAP(.06,.4),mat('#9a3a3a',.6),{x:cx0-2+i*.55,y:h,z:cz0-1.35,rz:Math.PI/2})});
sign('Bakery','#f76b15','#fff',BAK_X,4.2,Z0+.22,3.4);sign('Deli','#7a1f2b','#fff',DELI_X,4.2,Z0+.22,3);

// produce
function crateTable(cx0,cz0,fruits){const g=grp(cx0,0,cz0);add(B(3.4,.7,1.8),'#8a5a3c',0,.35,0,g);
  fruits.forEach((f,i)=>{const ox=-1.1+(i%3)*1.1,oz=i<3?-.45:.45;const cr=grp(ox,.85,oz,0,g);cr.rotation.x=i<3?-.18:.18;add(B(1,.3,.8),'#c99a63',0,0,0,cr);
    const geo=f.g||S(f.r,10,8);for(let a=0;a<5;a++)for(let b=0;b<4;b++)put('fruit'+f.k,geo,mat(f.c,.55),{x:cx0+ox-.4+a*.2,y:1.07+(i<3?-(b-1.5)*.04:(b-1.5)*.04),z:cz0+oz-.3+b*.2,s:1+((a*b)%3)*.08,ry:a+b,rz:f.rz||0})});
  add(B(3.4,.5,.05),new THREE.MeshStandardMaterial({map:signTex(rpick(['Fresh!','Local','2 for 1','Ripe','Organic']),'#30a46c','#fff'),roughness:.6}),0,1.75,0,g);
  blockObj(g);POI.push({x:cx0,z:cz0-1.6,ry:0,act:'reach'},{x:cx0-1,z:cz0+1.6,ry:Math.PI,act:'reach'},{x:cx0-2.4,z:cz0,ry:Math.PI/2,act:'reach'})}
const BAN=new THREE.TorusGeometry(.12,.035,6,10,2.2);
const FRUITS=[{k:'apple',c:'#e5484d',r:.09},{k:'gapple',c:'#8bc34a',r:.09},{k:'orange',c:'#f76b15',r:.1},{k:'lemon',c:'#f5c400',r:.08},{k:'banana',c:'#f5d02e',g:BAN,rz:1.2},{k:'lime',c:'#5fb34a',r:.07},{k:'tomato',c:'#d93a2b',r:.085},{k:'pepper',c:'#f5c400',r:.09},{k:'lettuce',c:'#7cc35a',r:.12},{k:'eggplant',c:'#6b3fa0',r:.1},{k:'carrot',c:'#f76b15',g:new THREE.ConeGeometry(.04,.22,8),rz:1.57},{k:'onion',c:'#d9b26a',r:.09},{k:'plum',c:'#5a2a6b',r:.07},{k:'peach',c:'#ffb07a',r:.09}];
for(let i=0;i<3;i++)for(let j=0;j<4;j++){const fr=[];for(let k=0;k<6;k++)fr.push(FRUITS[(i*7+j*5+k*3)%FRUITS.length]);crateTable(36+i*6,-16+j*7,fr)}
for(let i=0;i<8;i++)put('melon',S(.3,14,10),mat('#2f7a3d',.6),{x:X1-1,y:.32+(i>4?.5:0),z:-14+(i%5)*.62,sx:1.25,sz:.9});block(X1-1.5,-14.6,X1,-11,1.2);
sign('Fruit & veg','#30a46c','#fff',X1-.22,4.6,2,5,-Math.PI/2,2.4);

// checkouts
function checkout(cx0,cz0){const g=grp(cx0,0,cz0);add(B(.9,.9,3.2),mat('#dfe3e7',.4,.1),0,.45,0,g);add(B(.6,.04,2.4),mat('#222',.6),0,.92,-.3,g);
  add(B(.5,.5,.5),'#2b2b2b',-.1,1.15,1.1,g);add(B(.4,.28,.04),new THREE.MeshStandardMaterial({color:'#0f3',emissive:'#1f8f4f',emissiveIntensity:.8}),-.1,1.48,1.05,g);
  add(CY(.04,.04,2.3,8),postM,.4,1.15,1.5,g);add(CY(.2,.2,.18,16),new THREE.MeshStandardMaterial({color:'#fff',emissive:'#ffd23f',emissiveIntensity:.8}),.4,2.35,1.5,g);
  add(B(.4,1.2,.8),'#e8452c',.75,.6,1.9,g);for(let i=0;i<6;i++)product(rpick(FAM.choc),cx0+.97,.3+Math.floor(i/2)*.35,cz0+1.7+(i%2)*.35,Math.PI/2);
  for(let i=0;i<4;i++)product(rpick([...FAM.chips,...FAM.cereal,...FAM.juice]),cx0,.94,cz0-1.3+i*.45,rng()*3);
  blockObj(g);block(cx0-1.4,cz0-.2,cx0-.45,cz0+1.6)}
const TILLS=[];for(let x=8;x<=44;x+=4)TILLS.push(x);TILLS.forEach(x=>checkout(x,Z1-5));
sign('Checkout','#1b2a6b','#fff',26,4.2,Z1-5,6);
const cartGeo=B(.6,.45,.9),cartGlass=new THREE.MeshStandardMaterial({color:'#b8c2cc',transparent:true,opacity:.25,metalness:.6,roughness:.3}),wireM=new THREE.LineBasicMaterial({color:'#8c96a0'});
function cart(cx0,cz0,ry,p=scene){const g=grp(cx0,0,cz0,ry,p);
  add(cartGeo,cartGlass,0,.75,0,g,false);const e=new THREE.LineSegments(new THREE.EdgesGeometry(cartGeo),wireM);e.position.set(0,.75,0);g.add(e);
  for(let i=1;i<6;i++){add(B(.01,.45,.01),'#8c96a0',-.3,.75,-.45+i*.15,g,false);add(B(.01,.45,.01),'#8c96a0',.3,.75,-.45+i*.15,g,false)}
  add(B(.62,.04,.04),'#e8452c',0,1.05,.5,g);for(const [a,b] of [[-.25,-.35],[.25,-.35],[-.25,.35],[.25,.35]]){add(CY(.06,.06,.04,10),'#333',a,.08,b,g).rotation.z=Math.PI/2;add(B(.02,.45,.02),'#8c96a0',a,.32,b,g)}
  for(let i=0;i<3;i++)add(B(.2,.22,.16),pick(COLS,i*3+(cx0|0)),-.15+i*.15,.65,-.15+i*.12,g);return g}
for(let i=0;i<5;i++)cart(ENT_X-7+i*.25,Z1-1.6,0);block(ENT_X-7.4,Z1-2.1,ENT_X-5.6,Z1-1,1.2);
for(let i=0;i<5;i++)add(B(.5,.25,.35),'#e8452c',ENT_X+5,.13+i*.13,Z1-1.4);block(ENT_X+4.7,Z1-1.6,ENT_X+5.3,Z1-1.2,1);

// ---------- clothing department ----------
const RACKS=[]; // interaction spots {x,z,kind,r}
const KIND_NAME={dress:'a dress',jacket:'a jacket',tee:'a T-shirt',polo:'a polo shirt',long:'a long-sleeve top',hoodie:'a hoodie',sweater:'a sweater',jeans:'jeans',trousers:'trousers',shorts:'shorts',skirt:'a skirt',shoes:'shoes',hat:'a hat',glasses:'glasses',bag:'a bag',scarf:'a scarf'};
function shape(pts){const s=new THREE.Shape();pts.forEach((p,i)=>i?s.lineTo(p[0],p[1]):s.moveTo(p[0],p[1]));return s}
function garmentGeo(pts){const g=new THREE.ExtrudeGeometry(shape(pts),{depth:.05,bevelEnabled:true,bevelThickness:.015,bevelSize:.015,bevelSegments:2});g.translate(0,0,-.025);return g}
const GARM={
  tee:garmentGeo([[-.18,.32],[-.36,.22],[-.42,.08],[-.3,.02],[-.26,.1],[-.24,-.32],[.24,-.32],[.26,.1],[.3,.02],[.42,.08],[.36,.22],[.18,.32],[.08,.26],[-.08,.26]]),
  polo:garmentGeo([[-.18,.32],[-.36,.22],[-.42,.08],[-.3,.02],[-.26,.1],[-.24,-.34],[.24,-.34],[.26,.1],[.3,.02],[.42,.08],[.36,.22],[.18,.32],[.1,.36],[0,.2],[-.1,.36]]),
  long:garmentGeo([[-.18,.32],[-.34,.24],[-.46,-.3],[-.36,-.32],[-.27,.05],[-.24,-.34],[.24,-.34],[.27,.05],[.36,-.32],[.46,-.3],[.34,.24],[.18,.32],[.08,.26],[-.08,.26]]),
  sweater:garmentGeo([[-.2,.32],[-.38,.22],[-.5,-.3],[-.38,-.34],[-.29,.02],[-.27,-.38],[.27,-.38],[.29,.02],[.38,-.34],[.5,-.3],[.38,.22],[.2,.32],[.1,.28],[-.1,.28]]),
  hoodie:garmentGeo([[-.2,.3],[-.38,.2],[-.5,-.3],[-.38,-.34],[-.29,.02],[-.27,-.4],[.27,-.4],[.29,.02],[.38,-.34],[.5,-.3],[.38,.2],[.2,.3],[.16,.44],[0,.5],[-.16,.44]]),
  jacket:garmentGeo([[-.2,.34],[-.4,.24],[-.52,-.34],[-.4,-.36],[-.3,0],[-.3,-.46],[-.02,-.46],[0,-.1],[.02,-.46],[.3,-.46],[.3,0],[.4,-.36],[.52,-.34],[.4,.24],[.2,.34],[.06,.1],[-.06,.1]]),
  dress:garmentGeo([[-.14,.36],[-.2,.36],[-.24,.1],[-.2,-.05],[-.46,-.78],[.46,-.78],[.2,-.05],[.24,.1],[.2,.36],[.14,.36],[.08,.22],[-.08,.22]]),
  jeans:garmentGeo([[-.26,.34],[.26,.34],[.3,-.6],[.06,-.6],[0,-.04],[-.06,-.6],[-.3,-.6]]),
  trousers:garmentGeo([[-.26,.34],[.26,.34],[.3,-.62],[.06,-.62],[0,-.04],[-.06,-.62],[-.3,-.62]]),
  shorts:garmentGeo([[-.27,.3],[.27,.3],[.32,-.12],[.05,-.14],[0,.02],[-.05,-.14],[-.32,-.12]]),
  skirt:garmentGeo([[-.22,.3],[.22,.3],[.38,-.32],[-.38,-.32]]),
};
const TOP_COLS=['#e5484d','#f76b15','#f5c400','#30a46c','#12a594','#3e63dd','#8e4ec6','#d6409f','#f2f2f2','#2b2b2b','#f7c6d9','#a3d9c9','#ffe8a3','#c9b8ff','#8a5a3c','#1b2a6b','#7a1f2b','#556b2f','#ff9e80','#9ad0ff'];
const DENIM=['#2f4b7c','#3e5f9c','#5a7bb5','#1f2f4f','#6b86b8'];
const BOTTOM_COLS=['#33415c','#5a3a22','#2b2b2b','#7a6a55','#1f6f5b','#8a8a8a','#c2a477','#7a1f2b','#e8dcc4'];
const SKIRT_COLS=['#e5484d','#2b2b2b','#d6409f','#3e63dd','#f5c400','#8e4ec6','#c2a477','#1b2a6b','#30a46c'];
const SHOE_COLS={sneaker:['#ffffff','#e5484d','#3e63dd','#2b2b2b','#f5c400','#30a46c'],boot:['#3a2618','#2b2b2b','#7a4f30','#8a6a4a'],loafer:['#5a3a22','#2b2b2b','#7a1f2b'],heel:['#e5484d','#2b2b2b','#d6409f','#f2e6d8','#f5c400']};
const HAT_COLS=['#e5484d','#f5c400','#3e63dd','#2b2b2b','#30a46c','#f2f2f2','#d6409f','#c2a477','#8e4ec6','#12a594'];
const colsFor=k=>k==='jeans'?DENIM:(k==='trousers'||k==='shorts')?BOTTOM_COLS:k==='skirt'?SKIRT_COLS:TOP_COLS;
const hangerG=new THREE.TorusGeometry(.04,.008,6,10);
function rail(cx0,cz0,len,ry,kind){const g=grp(cx0,0,cz0,ry);for(const s of [-1,1]){add(CY(.03,.03,1.75,8),postM,s*len/2,.875,0,g);add(B(.08,.04,.6),postM,s*len/2,.02,0,g)}
  add(CY(.025,.025,len,8),postM,0,1.75,0,g).rotation.z=Math.PI/2;
  const geo=GARM[kind],cols=colsFor(kind),n=Math.floor(len/.17);const nx=Math.sin(ry),nz=Math.cos(ry),tx=Math.cos(ry),tz=-Math.sin(ry);
  const hang=1.36;
  for(let i=0;i<n;i++){const t=-len/2+.1+i*.17;put('g_'+kind,geo,mat('#fff',.85),{x:cx0+tx*t,y:hang,z:cz0+tz*t,ry:ry+Math.PI/2+(i%2?.06:-.06),c:cols[(i*7+Math.floor(cx0))%cols.length]});put('hanger',hangerG,mat('#ddd',.4),{x:cx0+tx*t,y:1.78,z:cz0+tz*t,ry:ry+Math.PI/2})}
  blockObj(g,.05);block(cx0-len/2,cz0-.5,cx0+len/2,cz0+.5,1.9);RACKS.push({x:cx0,z:cz0,kind,r:len/2+1.4});
  POI.push({x:cx0+nx*1,z:cz0+nz*1,ry:ry+Math.PI,act:'reach'},{x:cx0-nx*1,z:cz0-nz*1,ry,act:'reach'})}
function roundRack(cx0,cz0,kind){const g=grp(cx0,0,cz0);add(CY(.05,.05,1.6,8),postM,0,.8,0,g);add(new THREE.TorusGeometry(.65,.025,6,32),postM,0,1.6,0,g).rotation.x=Math.PI/2;add(CY(.3,.35,.05,16),postM,0,.03,0,g);
  const geo=GARM[kind],cols=colsFor(kind);for(let i=0;i<14;i++){const a=i/14*6.283;put('g_'+kind,geo,mat('#fff',.85),{x:cx0+Math.cos(a)*.65,y:kind==='dress'?1.2:1.22,z:cz0+Math.sin(a)*.65,ry:-a,c:cols[(i*5+3)%cols.length]})}
  block(cx0-1,cz0-1,cx0+1,cz0+1,1.9);RACKS.push({x:cx0,z:cz0,kind,r:1.75});POI.push({x:cx0+1.3,z:cz0,ry:-Math.PI/2,act:'reach'},{x:cx0-1.3,z:cz0,ry:Math.PI/2,act:'reach'})}
function foldTable(cx0,cz0,kind){const g=grp(cx0,0,cz0);add(B(2,.8,1.2),'#c99a63',0,.4,0,g);add(B(2.04,.05,1.24),'#b07a4f',0,.82,0,g);const cols=colsFor(kind);
  for(let i=0;i<4;i++)for(let j=0;j<2;j++)for(let k=0;k<5;k++)put('fold',B(.4,.07,.32),mat('#fff',.85),{x:cx0-.72+i*.48,y:.88+k*.075,z:cz0-.28+j*.56,ry:(k%2)*.05,c:cols[(i*3+j*5+k)%cols.length]});
  blockObj(g,.05);RACKS.push({x:cx0,z:cz0,kind,r:1.8});POI.push({x:cx0,z:cz0+1.3,ry:Math.PI,act:'reach'},{x:cx0,z:cz0-1.3,ry:0,act:'reach'})}
// shoes: wall shelves along the left wall plus a low island
const SHOE_G=(()=>{const a=new THREE.SphereGeometry(.13,14,10,0,Math.PI*2,0,Math.PI*.55);a.scale(1,.75,1.6);const b=new THREE.CylinderGeometry(.13,.13,.04,14);b.scale(1,1,1.6);b.translate(0,-.01,0);return mergeGeometries([toNI(a),toNI(b)])})();
const BOOT_G=(()=>{const a=SHOE_G.clone();const b=toNI(new THREE.CylinderGeometry(.1,.11,.26,12));b.translate(0,.14,-.05);return mergeGeometries([a,b])})();
function shoeWall(z0,z1){const g=grp(X0+.6,0,(z0+z1)/2);const L=z1-z0;add(B(.8,3,L),'#f2e6d8',0,1.5,0,g);
  for(let r=0;r<6;r++){add(B(.7,.03,L),'#ffffff',.06,.3+r*.45,0,g,false);for(let z=z0+.3;z<z1-.2;z+=.42){const kind=rpick(['sneaker','sneaker','boot','loafer','heel']);put(kind==='boot'?'boot':'shoe',kind==='boot'?BOOT_G:SHOE_G,mat('#fff',.45),{x:X0+.85,y:.36+r*.45,z,ry:Math.PI/2+.3,c:rpick(SHOE_COLS[kind])})}}
  blockObj(g);for(let z=z0+1.5;z<z1;z+=3){RACKS.push({x:X0+1.6,z,kind:'shoes',r:1.6});POI.push({x:X0+1.8,z,ry:-Math.PI/2,act:'reach'})}}
function shoeIsland(cx0,cz0){const g=grp(cx0,0,cz0);for(let t=0;t<3;t++)add(B(2.4-t*.5,.35,1.2-t*.25),'#f2e6d8',0,.175+t*.35,0,g);
  for(let i=0;i<10;i++){const t=Math.floor(i/4);const kind=rpick(['sneaker','heel','loafer','boot']);put(kind==='boot'?'boot':'shoe',kind==='boot'?BOOT_G:SHOE_G,mat('#fff',.45),{x:cx0-.8+(i%4)*.5+t*.25,y:.42+t*.35,z:cz0+(i%2?.15:-.15),ry:rng()*3,c:rpick(SHOE_COLS[kind])})}
  add(B(.9,.45,.12),'#c99a63',0,.22,1.2,g);blockObj(g,.05);RACKS.push({x:cx0,z:cz0,kind:'shoes',r:2})}
function hatWall(cx0,cz0,ry){const g=grp(cx0,0,cz0,ry);add(B(3.2,2.4,.1),mat('#f2e6d8',.8),0,1.5,0,g);const tx=Math.cos(ry),tz=-Math.sin(ry),nx=Math.sin(ry),nz=Math.cos(ry);
  for(let r=0;r<4;r++)for(let c=0;c<6;c++){const t=-1.3+c*.52,y=.7+r*.52;const hc=rpick(HAT_COLS);const k=(r+c)%3;
    if(k===0){put('capdome',new THREE.SphereGeometry(.16,14,10,0,6.283,0,Math.PI/2),mat('#fff',.6),{x:cx0+tx*t+nx*.18,y,z:cz0+tz*t+nz*.18,rx:1.3*nz,rz:-1.3*nx,c:hc})}
    else if(k===1){put('beanie',new THREE.SphereGeometry(.16,14,10,0,6.283,0,Math.PI*.55),mat('#fff',.9),{x:cx0+tx*t+nx*.18,y,z:cz0+tz*t+nz*.18,rx:1.3*nz,rz:-1.3*nx,c:hc})}
    else{put('sunhat',CY(.26,.26,.02,18),mat('#fff',.8),{x:cx0+tx*t+nx*.12,y,z:cz0+tz*t+nz*.12,rx:1.45*nz,rz:-1.45*nx,c:rpick(['#f2e6cf','#c2a477','#2b2b2b','#e5484d'])})}}
  blockObj(g,.35);RACKS.push({x:cx0+nx*1,z:cz0+nz*1,kind:'hat',r:1.9});POI.push({x:cx0+nx*1.4,z:cz0+nz*1.4,ry:ry+Math.PI,act:'reach'})}
function glassesSpinner(cx0,cz0){const g=grp(cx0,0,cz0);add(CY(.05,.05,1.7,8),postM,0,.85,0,g);add(CY(.3,.3,.05,16),postM,0,.03,0,g);
  for(let r=0;r<5;r++)for(let i=0;i<6;i++){const a=i/6*6.283+r*.5;const gg=grp(Math.cos(a)*.16,.8+r*.2,Math.sin(a)*.16,-a+Math.PI/2,g);const dark=(r+i)%2;for(const s of [-1,1]){add(new THREE.TorusGeometry(.045,.01,6,14),pick(['#1d1410','#e5484d','#3e63dd','#d6409f','#c9a24a'],r+i),s*.05,0,0,gg,false);if(dark)add(new THREE.CircleGeometry(.04,12),mat('#1a1a1a',.1),s*.05,0,.002,gg,false)}}
  blockObj(g,.1);RACKS.push({x:cx0,z:cz0,kind:'glasses',r:1.5})}
function bagTable(cx0,cz0){const g=grp(cx0,0,cz0);add(B(2.2,.8,1.2),'#2b2b2b',0,.4,0,g);
  for(let i=0;i<6;i++){const c=rpick(TOP_COLS);const b=add(B(.36,.32,.14),mat(c,.6),-.8+i*.32,1.0,(i%2?.2:-.2),g);add(new THREE.TorusGeometry(.12,.015,6,14,Math.PI),mat(c,.6),-.8+i*.32,1.16,(i%2?.2:-.2),g)}
  blockObj(g,.05);RACKS.push({x:cx0,z:cz0,kind:'bag',r:1.9});POI.push({x:cx0,z:cz0+1.3,ry:Math.PI,act:'reach'})}
function scarfTable(cx0,cz0){const g=grp(cx0,0,cz0);add(CY(.8,.8,.8,24),'#c99a63',0,.4,0,g);
  for(let i=0;i<10;i++){const a=i/10*6.283;put('scarf',new THREE.TorusGeometry(.12,.05,8,16),mat('#fff',.95),{x:cx0+Math.cos(a)*.5,y:.86,z:cz0+Math.sin(a)*.5,rx:Math.PI/2,c:rpick(TOP_COLS)})}
  blockObj(g,.05);RACKS.push({x:cx0,z:cz0,kind:'scarf',r:1.6})}
function deptSign(text,x,z,col){sign(text,col,'#fff',x,5.6,z,4.2,0,5);for(const d of [-1.7,1.7])add(CY(.01,.01,2.6,4),'#666',x+d,7.6,z,scene,false)}
// sections
deptSign('Dresses',-51,-49,'#d6409f');for(const [x,z] of [[-55,-44],[-51,-44],[-47,-44],[-55,-39],[-51,-39],[-47,-39]])roundRack(x,z,'dress');rail(-51,-35,3.2,0,'dress');
deptSign('Jackets & coats',-35,-49,'#1b2a6b');for(let i=0;i<4;i++)rail(-35,-46+i*3.2,3.6,0,'jacket');
deptSign('Tops & tees',-51,-30,'#f76b15');rail(-55,-27,3,0,'tee');rail(-55,-23,3,0,'polo');rail(-49,-27,3,0,'long');rail(-49,-23,3,0,'tee');foldTable(-52,-18,'tee');foldTable(-48,-18,'polo');
deptSign('Hoodies & sweaters',-35,-30,'#8e4ec6');rail(-38,-27,3,0,'hoodie');rail(-32,-27,3,0,'sweater');rail(-38,-23,3,0,'sweater');rail(-32,-23,3,0,'hoodie');foldTable(-35,-18,'sweater');
deptSign('Jeans & trousers',-51,-12,'#3e63dd');rail(-55,-9,3,0,'jeans');rail(-49,-9,3,0,'trousers');rail(-55,-5,3,0,'shorts');roundRack(-49,-4.5,'skirt');foldTable(-52,0,'jeans');roundRack(-47,1,'skirt');
deptSign('Shoes',-56,4,'#2b2b2b');shoeWall(6,26);shoeIsland(-52,12);shoeIsland(-52,19);
deptSign('Accessories',-35,-12,'#12a594');hatWall(-38,-8,0);hatWall(-32,-8,0);glassesSpinner(-38,-2);glassesSpinner(-34,-2);bagTable(-35,3);scarfTable(-30,2);
// fitting rooms on the back wall
{const g=grp(-42,0,Z0+2.4);add(B(6.9,2.6,.12),'#c99a63',0,1.3,-1.1,g);for(const x of [-3.45,-1.15,1.15,3.45])add(B(.12,2.6,2.2),'#c99a63',x,1.3,0,g);
  for(const x of [-2.3,0,2.3]){const cur=add(new THREE.CylinderGeometry(1,1,2.2,16,1,true,0,Math.PI),new THREE.MeshStandardMaterial({color:'#e8452c',roughness:.9,side:THREE.DoubleSide}),x,1.25,.5,g);cur.scale.set(1.05,1,.15);add(CY(.02,.02,2.2,6),postM,x,2.4,1.05,g).rotation.z=Math.PI/2}
  block(-45.6,Z0,-38.4,Z0+3.6)}
sign('Fitting rooms','#1d1410','#fff',-42,3,Z0+3.5,2.8);
for(const z of [-30,-12,-40])add(B(.04,1.8,.8),new THREE.MeshStandardMaterial({color:'#ffffff',metalness:1,roughness:.05}),X0+.27,1.2,z,scene,false);
sign('Clothing','#30a46c','#fff',-42,6.4,CL_Z1-.2,8,0);
sign('Clothing','#30a46c','#fff',X0+.24,5,-10,6,Math.PI/2);
// mannequin platforms along the main walkway (filled with people later)
const MANNEQUIN_SPOTS=[];for(let i=0;i<6;i++){const x=-55+i*5.5;add(CY(1.1,1.1,.3,32),'#f2e6d8',x,.15,24,scene);block(x-1.1,22.9,x+1.1,25.1);MANNEQUIN_SPOTS.push({x:x-.4,z:24},{x:x+.4,z:24.1})}

// manager's office (back right corner)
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
  STANDS.push({x,z,ry,label,v,front:{x:x+nx*1.05,z:z+nz*1.05},memory:null,server:true});
  POI.push({x:x+nx*1.1+nz*.5,z:z+nz*1.1-nx*.5,ry:ry+Math.PI,act:'eat'})}
stand(-4,26,{c:'#ffc53d',g:B(.1,.08,.1)},'Cheese +1',0,1);
stand(4,Z0+5.5,{c:'#ff7a59'},'Sushi +3',0,3);
stand(31,0,{c:'#e5484d'},'Fruit +1',Math.PI/2,1);
stand(2.8,-10.5+-11.5,{c:'#7a1f2b',g:CY(.05,.04,.1,8)},'Wine +2',0,2);
STANDS.push({x:BAK_X,z:Z0+2.8,ry:0,label:'Cake +2',v:2,front:{x:BAK_X,z:Z0+4.1},memory:null});
for(const x of TILLS)block(x-1.25,Z1-5.15,x-.55,Z1-4.45,1.5);

// ---------- detail pass ----------
{const pillarM=mat('#f1ebe3',.8);
  for(const x of [-21.5,26.5])for(const z of [-50,-30,-10,10])if(!(x>0&&z===-10)){add(B(.8,WALL_H,.8),pillarM,x,WALL_H/2,z);add(B(.84,.3,.84),'#e8452c',x,3.2,z);add(B(.84,.18,.84),'#2f8f5b',x,.09,z);block(x-.45,z-.45,x+.45,z+.45)}
  for(const x of [-12,12])for(const z of [16]){add(B(.8,WALL_H,.8),pillarM,x,WALL_H/2,z);add(B(.84,.3,.84),'#e8452c',x,3.2,z);block(x-.45,z-.45,x+.45,z+.45)}
  function pallet(cx0,cz0,P,label){const g=grp(cx0,0,cz0);add(B(1.3,.14,1.1),'#b88a55',0,.07,0,g);
    for(let l=0;l<3;l++)for(let i=0;i<3;i++)for(let j=0;j<3;j++)product(P,cx0-.4+i*.4,.14+l*(P.size[1]+.02),cz0-.36+j*.36,0);
    add(B(1.4,.5,.04),new THREE.MeshStandardMaterial({map:signTex(label,'#ffd23f','#e8452c'),roughness:.6}),0,1.95,.56,g);
    blockObj(g,.05);POI.push({x:cx0,z:cz0+1.3,ry:Math.PI,act:'reach'})}
  pallet(8,14,rpick(FAM.water),'-25%');pallet(11,14,rpick(FAM.soda),'2 for 1');pallet(14,14,rpick(FAM.juice),'-30%');pallet(-12,8,rpick(FAM.paper),'BIG PACK');pallet(20,8,rpick(FAM.beer),'-15%');
  function promo(cx0,cz0,fam){const g=grp(cx0,0,cz0);add(CY(1,1.05,.8,32),'#e8452c',0,.4,0,g);add(CY(1.08,1.08,.06,32),'#ffffff',0,.83,0,g);
    [[.86,.86],[.58,1.22],[.3,1.58]].forEach(([rr,y],t)=>{if(t)add(CY(rr+.1,rr+.1,.36,28),t%2?'#ffffff':'#e8452c',0,y-.18,0,g);const n=Math.max(4,Math.round(rr*2*Math.PI/.25));for(let i=0;i<n;i++){const a=i/n*Math.PI*2;product(rpick(FAM[fam]),cx0+Math.cos(a)*(rr-.06),y,cz0+Math.sin(a)*(rr-.06),-a+Math.PI/2)}});
    add(CY(.03,.03,1.4,8),postM,0,2.3,0,g);add(B(1.2,.5,.05),new THREE.MeshStandardMaterial({map:signTex('NEW!','#ffffff','#e8452c'),roughness:.6}),0,3.1,0,g);
    blockObj(g,.05);POI.push({x:cx0+1.6,z:cz0,ry:-Math.PI/2,act:'reach'},{x:cx0-1.6,z:cz0,ry:Math.PI/2,act:'reach'})}
  promo(4,20,'cereal');promo(-12,20,'chips');promo(18,20,'choc');promo(2,8,'coffee');
  {const g=grp(6,0,4,.6);for(const s2 of [-1,1]){const p2=add(B(.45,.8,.03),'#ffd23f',0,.4,s2*.12,g);p2.rotation.x=s2*.28}blockObj(g,.05)}
  const bandM=new THREE.MeshStandardMaterial({color:'#d8cbb8',roughness:.5});
  for(const [z,w] of [[-22,2.6],[5.5,2.6],[Z0+4.5,2.6],[17,3]]){add(new THREE.PlaneGeometry(48,w),bandM,3,.012,z,scene,false).rotation.x=-Math.PI/2}
  function poster(text,sub,bg,fg,x,y,z,w,ry){const t=tex(512,256,(c,W,H)=>{c.fillStyle=bg;c.fillRect(0,0,W,H);c.fillStyle='rgba(255,255,255,.18)';for(let i=0;i<6;i++){c.beginPath();c.arc(W*.8,H*.5,40+i*30,0,6.3);c.fill()}
      c.fillStyle=fg;c.font='700 92px '+FONT;c.textAlign='left';c.textBaseline='middle';c.fillText(text,30,H*.4);c.font='600 40px '+FONT;c.fillText(sub,34,H*.72)});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w/2),new THREE.MeshStandardMaterial({map:t,roughness:.7}));m.position.set(x,y,z);m.rotation.y=ry;scene.add(m)}
  poster('Fresh!','picked this morning','#30a46c','#fff',X1-.22,6.2,-30,6,-Math.PI/2);
  poster('Big Deals','every single day','#e8452c','#fff',X1-.22,6.2,14,6,-Math.PI/2);
  poster('New season','dresses & jackets','#d6409f','#fff',X0+.22,6.4,-40,7,Math.PI/2);
  poster('Step up','shoes for everyone','#2b2b2b','#fff',X0+.22,6.4,30,6,Math.PI/2);
  poster('Try me!','free samples today','#ffd23f','#1d1410',-14,6.4,Z0+.22,6,0);
  poster('Chill out','frozen & dairy','#3e63dd','#fff',16,6.4,Z0+.22,6,0);
}

// instanced products (atlas)
const FAR=[];
{const mats={};const patch=m=>{m.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aUv;').replace('#include <uv_vertex>','#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv=vMapUv*aUv.zw+aUv.xy;\n#endif')};m.customProgramCacheKey=()=>'atlas';return m};
  const atlasTex=new THREE.CanvasTexture(atlasCv);atlasTex.colorSpace=THREE.SRGBColorSpace;atlasTex.anisotropy=8;atlasTex.generateMipmaps=true;
  mats.paper=patch(new THREE.MeshStandardMaterial({map:atlasTex,roughness:.6}));mats.glossy=patch(new THREE.MeshStandardMaterial({map:atlasTex,roughness:.3}));mats.metal=patch(new THREE.MeshStandardMaterial({map:atlasTex,roughness:.3,metalness:.45}));
  for(const {kind,mtl,items} of atlasBuckets.values()){const geo=UG[kind].clone();const uv=new Float32Array(items.length*4);items.forEach((it,i)=>uv.set(it.uv,i*4));geo.setAttribute('aUv',new THREE.InstancedBufferAttribute(uv,4));const im=instanced(geo,mats[mtl],items,false);im.receiveShadow=true;FAR.push(im)}
  const cmats={plastic:new THREE.MeshPhysicalMaterial({color:'#fff',roughness:.25,clearcoat:.6}),glass:new THREE.MeshPhysicalMaterial({color:'#fff',roughness:.1,clearcoat:1,metalness:.1}),metal:new THREE.MeshStandardMaterial({color:'#fff',roughness:.3,metalness:.8})};
  for(const {kind,mtl,items} of colorBuckets.values())FAR.push(instanced(UG[kind],cmats[mtl],items,false));
  for(const im of FAR){im.computeBoundingSphere();im.userData.c=im.boundingSphere.center.clone();im.userData.r=im.boundingSphere.radius}
}
// other instanced props (fruit, garments, shoes, hats...)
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
// soft contact shadows under every fixture (the real shadow map only covers ~22 m around you)
const SOFT=tex(64,64,(x,w,h)=>{const g=x.createRadialGradient(w/2,h/2,4,w/2,h/2,w/2);g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(.55,'rgba(0,0,0,.7)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,w,h)});
const softM=new THREE.MeshBasicMaterial({map:SOFT,transparent:true,opacity:.32,depthWrite:false,color:'#3a2a1e'});
{const geo=new THREE.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);const items=[];for(const b of boxes){const w=b.x1-b.x0,d=b.z1-b.z0;if(w>30||d>30||b.h<.3)continue;items.push({x:(b.x0+b.x1)/2,y:.025,z:(b.z0+b.z1)/2,sx:w+.9,sy:1,sz:d+.9})}
 const im=instanced(geo,softM,items,false);im.receiveShadow=false;im.renderOrder=-1;im.userData.keep=1}
mergeStatic();
buildGrid();

// ---------- characters ----------
const SKIN=['#f3c9a8','#e3ad85','#c98c60','#8f5b3c','#f7dcc8','#5f3b25'];
const HAIRS=['#3a2618','#a0622d','#d9b26a','#8a8a8a','#1a1412','#b8442e'];
const weave=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');const id=x.createImageData(128,128);
  for(let j=0;j<128;j++)for(let i=0;i<128;i++){const k=(j*128+i)*4;const v=((i%4<2)^(j%4<2))?150:105;const n=v+(Math.random()*30-15);id.data[k]=128+(n-128)*.35;id.data[k+1]=128+(((j%4<2)?140:115)-128)*.35;id.data[k+2]=255;id.data[k+3]=255}
  x.putImageData(id,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(6,6);return t})();
const hairBump=(()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#808080';x.fillRect(0,0,256,256);
  for(let i=0;i<900;i++){const g=90+Math.random()*90|0;x.strokeStyle=`rgb(${g},${g},${g})`;x.lineWidth=1+Math.random()*2;const px=Math.random()*256,py=Math.random()*256;x.beginPath();x.moveTo(px,py);x.quadraticCurveTo(px+4,py+12,px+Math.random()*6-3,py+26);x.stroke()}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);return t})();
// Shared character materials. Colours live in the vertices, so a whole crowd uses only a handful of materials.
const GEAR=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.8,sheen:.7,sheenRoughness:.55,sheenColor:new THREE.Color('#9a9a9a'),clearcoat:1,clearcoatRoughness:.05,normalMap:weave,normalScale:new THREE.Vector2(.35,.35)});
GEAR.onBeforeCompile=sh0=>{sh0.vertexShader=sh0.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aPbr;varying vec4 vPbr;').replace('#include <begin_vertex>','#include <begin_vertex>\nvPbr=aPbr;');
  sh0.fragmentShader=sh0.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vPbr;')
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=vPbr.x;')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=vPbr.y;')
   .replace('#include <normal_fragment_maps>','vec3 _n0=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(_n0,normal,vPbr.z));')
   .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=vPbr.w;\n#endif\n#ifdef USE_SHEEN\nmaterial.sheenColor*=vPbr.z;\n#endif')};
GEAR.customProgramCacheKey=()=>'gear';
const PBR={cloth:[.86,0,1,0],leather:[.42,0,0,0],shiny:[.15,0,0,1],hair:[.7,0,.4,0],metal:[.3,.8,0,0]};
const CM={
  skin:new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.52,sheen:.6,sheenColor:new THREE.Color('#ff8a6a'),sheenRoughness:.45,clearcoat:.08,clearcoatRoughness:.6}),
  cloth:new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.86,sheen:.7,sheenRoughness:.55,sheenColor:new THREE.Color('#9a9a9a'),normalMap:weave,normalScale:new THREE.Vector2(.35,.35)}),
  leather:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.42}),
  shiny:new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.15,clearcoat:1,clearcoatRoughness:.05}),
  hair:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.7,bumpMap:hairBump,bumpScale:2.5}),
  metal:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.3,metalness:.8}),
};
const _tag=new Map();
function tag(cls,c){const k=cls+c;if(!_tag.has(k)){const m=new THREE.MeshBasicMaterial({color:c});m.userData={cls,col:new THREE.Color(c)};_tag.set(k,m)}return _tag.get(k)}
const sk=c=>tag('skin',c),cl=c=>tag('cloth',c),lt=c=>tag('leather',c),sh=c=>tag('shiny',c),hm=c=>tag('hair',c),mt=c=>tag('metal',c);
const EYEW=sh('#fbfbf6'),DARK=sh('#15100c');
const GLASS=new THREE.MeshPhysicalMaterial({color:'#dff2ff',roughness:.02,transparent:true,opacity:.25,depthWrite:false});
const SUNLENS=new THREE.MeshPhysicalMaterial({color:'#1a1a22',roughness:.05,clearcoat:1,transparent:true,opacity:.85});
const IRIS=['#5a3a1e','#3d6b8f','#4c6b33','#2b1a10'].map(sh);
function lathe(pts,seg=40,ps=0,pl=Math.PI*2){return new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),seg,ps,pl)}
// chubby torso with belly pushed forward
function belly(g){const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i),z=p.getZ(i),x=p.getX(i);const f=Math.max(0,Math.sin(Math.min(1,Math.max(0,(y-.02)/.7))*Math.PI));if(z>0)p.setZ(i,z*(1+.22*f));else p.setZ(i,z*.86);p.setX(i,x*(1+.03*f))}g.computeVertexNormals();return g}
const TPTS=[[0,0],[.46,0],[.53,.05],[.61,.24],[.64,.44],[.61,.64],[.54,.8],[.42,.92],[.26,.99],[.12,1.01],[0,1.01]];
const TORSO=belly(lathe(TPTS,30));
const JACKET=belly(lathe(TPTS.slice(1,9).map(([r,y])=>[r*1.07+.015,y*1.02-.04]),28,.42,Math.PI*2-.84));
const LAPEL=(()=>{const g=new THREE.BoxGeometry(.16,.5,.03);return g})();
const HEM=CY(.56,.56,.1,26);
const DRESS=lathe([[.5,.0],[.56,-.12],[.68,-.5],[.78,-.85],[.74,-.9],[0,-.9]],28);
const SKIRT=lathe([[.5,.0],[.56,-.1],[.64,-.36],[.7,-.58],[.66,-.62],[0,-.62]],28);
const HIPS=lathe([[0,0],[.47,0],[.52,.06],[.53,.2],[.49,.26],[0,.26]],24);
const HEAD=(()=>{const g=new THREE.SphereGeometry(.56,30,22);const p=g.attributes.position;
  for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i);const t=-y/.56;if(t>0){const s=1+.1*t*(1-t)*2.2;x*=s;z*=s}if(y>0){x*=1-.04*(y/.56);}
    p.setXYZ(i,x,y*1.04,z*.95)}g.computeVertexNormals();return g})();
const LEG=lathe([[0,-.62],[.13,-.62],[.15,-.55],[.16,-.2],[.175,0],[.15,.08],[0,.1]],14);
const LEG_UP=lathe([[0,-.3],[.175,-.3],[.18,-.2],[.19,0],[.16,.08],[0,.1]],14);
const LEG_LO=lathe([[0,-.62],[.13,-.62],[.15,-.55],[.16,-.28],[0,-.26]],14);
const CUFF=CY(.165,.165,.06,18);
const SHOE=(()=>{const g=new THREE.SphereGeometry(.17,14,8,0,Math.PI*2,0,Math.PI*.55);g.scale(1,.75,1.55);return g})();
const SOLE=(()=>{const g=new THREE.CylinderGeometry(.17,.17,.05,14);g.scale(1,1,1.55);return g})();
const SHAFT=CY(.165,.17,.3,12);
const SLEEVE=lathe([[0,-.3],[.15,-.3],[.16,-.24],[.17,0],[.15,.08],[0,.1]],12);
const LSLEEVE=CY(.135,.12,.52,12);
const ARM=new THREE.CapsuleGeometry(.105,.3,4,10);
const HAND=(()=>{const g=new THREE.SphereGeometry(.12,12,8);g.scale(.95,1.15,.8);return g})();
const THUMB=new THREE.CapsuleGeometry(.04,.06,4,8);
const SMILE=new THREE.TorusGeometry(.085,.018,5,12,Math.PI*.9);
const BROW=new THREE.TorusGeometry(.1,.026,5,10,Math.PI*.6);
const NOSE=(()=>{const g=new THREE.SphereGeometry(.13,14,10);g.scale(.95,.85,1.05);return g})();
const EAR=(()=>{const g=new THREE.SphereGeometry(.12,10,8);g.scale(.45,1,.75);return g})();
const SCLERA=(()=>{const g=new THREE.SphereGeometry(.125,14,10);g.scale(1,1.2,.55);return g})();
const LID=(()=>{const g=new THREE.SphereGeometry(.133,14,6,0,Math.PI*2,0,Math.PI*.42);g.scale(1,1.2,.62);return g})();
const COLLAR=(()=>{const g=new THREE.TorusGeometry(.2,.055,6,18);g.scale(1,1,.85);return g})();
const TURTLE=CY(.24,.27,.2,24);
const HOOD=(()=>{const g=new THREE.SphereGeometry(.4,16,10,0,Math.PI*2,0,Math.PI*.6);g.scale(1,.75,.9);return g})();
const SCARF=(()=>{const g=new THREE.TorusGeometry(.25,.075,6,20);g.scale(1,.85,1);return g})();
function hairCap(phi=.42,r=.585){return new THREE.SphereGeometry(r,24,14,0,Math.PI*2,0,Math.PI*phi)}
function mergeChildren(group){const by=new Map();for(const c of [...group.children]){if(!c.isMesh)continue;c.updateMatrix();const g=toNI(c.geometry);g.applyMatrix4(c.matrix);for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
    const m=c.material,cls=m.userData.cls;const target=cls==='skin'?CM.skin:cls?GEAR:m;
    if(cls){const n=g.attributes.position.count,a=new Float32Array(n*3),col=m.userData.col;for(let i=0;i<n;i++){a[i*3]=col.r;a[i*3+1]=col.g;a[i*3+2]=col.b}g.setAttribute('color',new THREE.BufferAttribute(a,3));
      if(cls!=='skin'){const pb=PBR[cls],b=new Float32Array(n*4);for(let i=0;i<n;i++)b.set(pb,i*4);g.setAttribute('aPbr',new THREE.BufferAttribute(b,4))}}
    if(!by.has(target))by.set(target,{geos:[],cast:false});const e=by.get(target);e.geos.push(g);e.cast=e.cast||c.castShadow;group.remove(c)}
  for(const [m,e] of by){const mm=new THREE.Mesh(mergeGeometries(e.geos,false),m);mm.castShadow=e.cast&&!m.transparent;mm.receiveShadow=true;group.add(mm)}}
// ---------- wardrobe (shared by shoppers, players, mannequins and the racks) ----------
const TOPS=['tee','polo','long','hoodie','sweater','jacket','dress'];
const BOTTOMS=['trousers','jeans','shorts','skirt'];
const SHOES=['sneaker','boot','loafer','heel'];
const HATS=['cap','beanie','bucket','sunhat'];
const GLASSES=['round','sun'];const BAGS=['tote','backpack'];
function makeOutfit(r=Math.random){const p=a=>a[Math.floor(r()*a.length)];
  const top=r()<.14?'dress':p(TOPS.slice(0,6));const bottom=p(BOTTOMS);const shoes=top==='dress'||bottom==='skirt'?p(['heel','sneaker','loafer','boot']):p(['sneaker','sneaker','boot','loafer']);
  return {top,topC:p(TOP_COLS),topC2:p(['#f2f2f2','#2b2b2b','#e5484d','#f5c400','#a3d9c9']),bottom,bottomC:p(colsFor(bottom)),shoes,shoesC:p(SHOE_COLS[shoes]),
    hat:r()<.38?p(HATS):null,hatC:p(HAT_COLS),glasses:r()<.3?p(GLASSES):null,bag:r()<.28?p(BAGS):null,bagC:p(TOP_COLS),scarf:r()<.18,scarfC:p(TOP_COLS),
    skin:p(SKIN),hair:p(HAIRS),style:p(['short','bob','bun','short','bald','long']),eye:Math.floor(r()*4)}}
const SLOTW={top:2,bottom:1.5,shoes:1,hat:1,glasses:1,bag:.5,scarf:1};
function lookScore(a,b){let d=0;
  if(a.top!==b.top||a.topC!==b.topC)d+=(a.top==='dress'||b.top==='dress')?3:SLOTW.top;
  if(!(a.top==='dress'&&b.top==='dress')&&(a.bottom!==b.bottom||a.bottomC!==b.bottomC))d+=SLOTW.bottom;
  if(a.shoes!==b.shoes||a.shoesC!==b.shoesC)d+=SLOTW.shoes;
  if(a.hat!==b.hat||(a.hat&&a.hatC!==b.hatC))d+=SLOTW.hat;
  if(a.glasses!==b.glasses)d+=SLOTW.glasses;
  if(a.bag!==b.bag||(a.bag&&a.bagC!==b.bagC))d+=SLOTW.bag;
  if(!!a.scarf!==!!b.scarf||(a.scarf&&a.scarfC!==b.scarfC))d+=SLOTW.scarf;
  return d}
function person(o){
  const g=new THREE.Group(),body=new THREE.Group();g.add(body);
  const mq=!!o.mannequin;const skin=mq?sh('#ece8e2'):sk(o.skin||SKIN[0]);
  const top=o.top||'tee',topM=cl(o.topC||'#30a46c'),dress=top==='dress';
  const bottom=dress?'none':(o.bottom||'trousers');const botM=cl(o.bottomC||'#33415c');
  const bareLegs=dress||bottom==='skirt';
  const shoeK=o.shoes||'sneaker',shoeM=lt(o.shoesC||'#2a2522');
  const legs=[],arms=[];
  for(const s of [-1,1]){const hip=new THREE.Group();hip.position.set(s*.22,.68,0);body.add(hip);
    if(bareLegs)add(LEG,skin,0,0,0,hip);
    else if(bottom==='shorts'){add(LEG_UP,botM,0,0,0,hip);add(LEG_LO,skin,0,0,0,hip)}
    else{add(LEG,botM,0,0,0,hip);if(bottom==='jeans')add(CUFF,botM,0,-.5,0,hip)}
    if(shoeK==='boot'){add(SHAFT,shoeM,0,-.47,0,hip);add(SHOE,shoeM,0,-.62,.08,hip);add(SOLE,lt('#2a1d14'),0,-.64,.08,hip)}
    else if(shoeK==='heel'){const sh2=add(SHOE,shoeM,0,-.6,.07,hip);sh2.scale.set(.82,.8,.85);add(CY(.025,.018,.12,8),lt('#1d1410'),0,-.62,-.1,hip)}
    else if(shoeK==='loafer'){const sh2=add(SHOE,shoeM,0,-.62,.08,hip);sh2.scale.y=.75;add(SOLE,lt('#3a2618'),0,-.64,.08,hip)}
    else{add(SHOE,shoeM,0,-.62,.08,hip);add(SOLE,lt('#f0ece4'),0,-.64,.08,hip);add(B(.05,.02,.2),lt('#ffffff'),0,-.52,.17,hip)}
    mergeChildren(hip);legs.push(hip)}
  const core=new THREE.Group();body.add(core);
  if(dress){add(DRESS,topM,0,.93,0,core).scale.z=.9}
  else if(bottom==='skirt'){add(SKIRT,botM,0,.88,0,core).scale.z=.9;add(HIPS,botM,0,.7,0,core).scale.z=.86}
  else add(HIPS,botM,0,.6,0,core).scale.z=.86;
  if(!dress&&(o.belt||(!o.apron&&top!=='sweater'&&top!=='hoodie'))){add(CY(.535,.535,.07,32),lt('#2a1d14'),0,.83,0,core).scale.z=.9;add(B(.13,.09,.03),mt('#d9b35a'),0,.83,.48,core)}
  const innerM=top==='jacket'?cl(o.topC2||'#f2f2f2'):topM;
  add(TORSO,innerM,0,.8,0,core);
  if(top==='jacket'){add(JACKET,topM,0,.8,0,core);for(const s of [-1,1]){const l=add(LAPEL,topM,s*.13,1.58,.5,core);l.rotation.set(-.35,0,s*.35)}for(let i=0;i<2;i++)add(S(.03,8,6),mt('#d9b35a'),.2,1.3-i*.25,.68,core,false)}
  if(top==='sweater'){add(HEM,topM,0,.86,0,core).scale.z=.93;add(TURTLE,topM,0,1.83,0,core)}
  else if(top==='hoodie'){add(HEM,topM,0,.86,0,core).scale.z=.93;const hd=add(HOOD,topM,0,1.72,-.3,core);hd.rotation.x=-.5;add(B(.56,.24,.05),topM,0,1.05,.68,core).rotation.x=-.25;for(const s of [-1,1])add(CY(.012,.012,.32,5),cl('#f2f2f2'),s*.1,1.6,.6,core,false);add(COLLAR,topM,0,1.8,0,core).rotation.x=Math.PI/2}
  else{add(COLLAR,innerM,0,1.78,0,core).rotation.x=Math.PI/2;
    if(top==='polo'||top==='jacket'){for(const s of [-1,1]){const f=add(B(.2,.03,.15),innerM,s*.1,1.76,.2,core);f.rotation.set(.5,s*.5,s*.35)}for(let i=0;i<2;i++)add(S(.025,8,6),sh('#f4efe6'),0,1.62-i*.14,.57,core,false)}
    if(dress){add(CY(.55,.55,.06,32),cl(o.topC2||'#f2f2f2'),0,1.05,0,core).scale.z=.95}}
  if(o.scarf){const sc=cl(o.scarfC||'#e5484d');const r=add(SCARF,sc,0,1.8,.02,core);r.rotation.x=Math.PI/2;r.scale.z=.9;const t1=add(B(.16,.5,.06),sc,.14,1.5,.63,core);t1.rotation.set(-.18,0,.06);add(B(.16,.06,.07),cl('#ffffff'),.14,1.27,.67,core,false)}
  if(o.bag==='tote'){const b=add(B(.42,.5,.2),lt(o.bagC||'#e5484d'),.5,1.05,-.34,core);b.rotation.y=.4;add(new THREE.TorusGeometry(.18,.025,8,14,Math.PI),lt(o.bagC||'#e5484d'),.5,1.3,-.34,core).rotation.y=.4}
  if(o.bag==='backpack'){const bc=lt(o.bagC||'#3e63dd');add(B(.62,.72,.3),bc,0,1.3,-.66,core);add(B(.46,.3,.12),bc,0,1.08,-.84,core);for(const s of [-1,1]){const st=add(B(.08,.62,.04),bc,s*.26,1.45,.6,core);st.rotation.x=-.12}}
  if(o.badge){add(CY(.08,.08,.03,6),mt('#ffd23f'),-.26,1.45,.5,core).rotation.x=Math.PI/2+.2;add(B(.14,.24,.08),lt('#1d1410'),.3,1.4,.46,core);for(const s of [-1,1])add(B(.07,.95,.02),cl('#d8e84a'),s*.2,1.3,.53,core,false)}
  if(o.apron){const a=add(new THREE.CylinderGeometry(.66,.7,.95,32,1,true,-0.9,1.8),cl('#ffffff'),0,1.15,0,core);a.scale.z=.92;add(B(.5,.07,.03),cl('#e8452c'),0,1.6,.52,core)}
  mergeChildren(core);
  const longS=top==='long'||top==='hoodie'||top==='sweater'||top==='jacket';
  for(const s of [-1,1]){const shg=new THREE.Group();shg.position.set(s*.56,1.6,0);body.add(shg);
    if(!dress){const sl=add(SLEEVE,topM,s*.08,-.02,0,shg);sl.rotation.z=s*.3}
    const ar=add(ARM,skin,s*.2,-.42,0,shg);ar.rotation.z=s*.22;
    if(longS){const ls=add(LSLEEVE,topM,s*.19,-.36,0,shg);ls.rotation.z=s*.22}
    add(HAND,skin,s*.27,-.68,.02,shg);const th=add(THUMB,skin,s*.2,-.62,.1,shg);th.rotation.set(.6,0,s*-.5);
    mergeChildren(shg);arms.push(shg)}
  const head=new THREE.Group();head.position.y=2.32;body.add(head);
  add(CY(.2,.23,.3,20),skin,0,-.5,0,head);
  add(HEAD,skin,0,0,0,head);
  const hc=hm(o.hair||'#3a2618');
  if(!mq){
    const iris=IRIS[(o.eye??0)%IRIS.length];
    for(const s of [-1,1]){add(EAR,skin,s*.56,-.02,-.02,head);
      add(SCLERA,EYEW,s*.19,.08,.47,head,false);const ir=add(S(.075,14,10),iris,s*.19,.06,.52,head,false);ir.scale.z=.45;
      const pu=add(S(.042,10,8),DARK,s*.19,.06,.548,head,false);pu.scale.z=.4;add(S(.02,6,5),EYEW,s*.19+.032,.1,.566,head,false);
      const lid=add(LID,skin,s*.19,.08,.47,head,false);lid.rotation.x=-.25;
      const br=add(BROW,hc,s*.2,.27,.5,head,false);br.rotation.set(-.25,0,Math.PI*.2);br.scale.x=s}
    add(NOSE,skin,0,-.08,.57,head);
    add(SMILE,lt('#6b2b25'),0,-.27,.49,head,false).rotation.z=Math.PI*1.05;
    if(!o.hat){
      if(o.style==='bob'){add(hairCap(.6,.605),hc,0,.03,-.05,head);}
      else if(o.style==='long'){add(hairCap(.55,.6),hc,0,.04,-.04,head);const bk=add(CY(.5,.44,.75,24,1,true,Math.PI*.6,Math.PI*.8),hc,0,-.25,-.04,head);bk.scale.z=.95}
      else if(o.style==='bun'){add(hairCap(.46,.59),hc,0,.04,-.02,head);add(S(.21,16,12),hc,0,.56,-.28,head)}
      else if(o.style==='bald'){}
      else{const h=add(hairCap(.42,.59),hc,0,.05,-.05,head);h.rotation.x=-.32;add(S(.2,14,10),hc,.12,.4,.3,head).scale.set(1.7,.55,.9);for(const s2 of [-1,1])add(S(.09,8,6),hc,s2*.5,.12,.14,head).scale.set(.5,1.3,.9)}
    }
  }
  const hatC=o.hatC||'#e5484d';
  if(o.hat==='cap'){const c=cl(hatC);add(hairCap(.36,.605),c,0,.1,0,head);const br=add(CY(.33,.33,.045,28),c,0,.33,.5,head);br.scale.z=1.15;br.rotation.x=.2;add(S(.05,8,6),c,0,.67,0,head)}
  if(o.hat==='beanie'){const c=cl(hatC);add(hairCap(.36,.615),c,0,.12,0,head);add(CY(.56,.6,.15,32),c,0,.33,0,head);add(S(.15,12,8),cl('#ffffff'),0,.76,0,head)}
  if(o.hat==='bucket'){const c=cl(hatC);add(hairCap(.38,.61),c,0,.14,0,head);add(CY(.62,.85,.1,32,1,true),c,0,.32,0,head);add(CY(.62,.62,.06,32),c,0,.37,0,head)}
  if(o.hat==='sunhat'){const c=cl(hatC);add(hairCap(.36,.615),c,0,.14,0,head);add(CY(1.05,1.05,.03,36),c,0,.33,0,head);add(CY(.6,.6,.07,32),cl('#e5484d'),0,.38,0,head)}
  if(o.glasses){const fm=lt(o.glasses==='sun'?'#2b2b2b':'#1d1410');for(const s of [-1,1]){add(new THREE.TorusGeometry(.13,.02,8,24),fm,s*.19,.07,.585,head,false);add(new THREE.CircleGeometry(.125,20),o.glasses==='sun'?SUNLENS:GLASS,s*.19,.07,.59,head,false)}add(B(.13,.025,.025),fm,0,.1,.6,head,false)}
  mergeChildren(head);
  scene.add(g);g.position.set(o.x||0,0,o.z||0);g.rotation.y=o.ry||0;g.scale.setScalar(.88);
  const meshes=[];g.traverse(m=>{if(m.isMesh&&m.castShadow)meshes.push(m)});
  g.userData={body,head,legs,arms,walk:0,phase:Math.random()*6,reach:0,eat:0,carry:!!o.carry,look:0,outfit:o,meshes,cs:true};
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
  if(u.carry){aR.rotation.x=-2.3;aR.rotation.z=-.35}
  else if(u.cart){aL.rotation.x=-1.25;aR.rotation.x=-1.25;aR.rotation.z=0}
  else{const r=u.reach,e=u.eat;aR.rotation.x=sw*.6*(1-Math.max(r,e))-1.9*r-2.2*e;aR.rotation.z=.25*e}
  if(u.cart){aL.rotation.x=-1.25}
  u.head.rotation.y=u.look*(1-u.walk);u.head.rotation.x=-.18*u.reach;
}
const angTo=(a,b)=>{let d=b-a;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return d};

// mannequins show off the wardrobe
const mannequins=MANNEQUIN_SPOTS.map(m=>{const q=person({x:m.x,z:m.z,ry:.2,...makeOutfit(rng),mannequin:true});q.position.y=.3;return q});
const statics=[];
const STAFF={top:'tee',topC:'#ffffff',bottom:'trousers',bottomC:'#2b2b2b',shoes:'loafer',shoesC:'#2b2b2b',apron:true,hat:'cap',hatC:'#e8452c'};
for(const s of STANDS.filter(s=>s.server))statics.push(person({...STAFF,x:s.x-Math.sin(s.ry)*.95,z:s.z-Math.cos(s.ry)*.95,ry:s.ry,skin:pick(SKIN,statics.length+1),hair:pick(HAIRS,statics.length)}));
for(const x of TILLS)statics.push(person({top:'polo',topC:'#30a46c',bottom:'trousers',bottomC:'#2b2b2b',shoes:'sneaker',shoesC:'#ffffff',x:x-.9,z:Z1-3.8,ry:Math.PI/2,skin:pick(SKIN,x),hair:pick(HAIRS,x>>2),style:pick(['bob','short','bun','long'],x>>2),hat:x%8===0?'cap':null,hatC:'#ffffff'}));
statics.push(person({...STAFF,hat:null,x:BAK_X,z:Z0+1.75,ry:0,skin:SKIN[3],style:'bun',hair:'#111'}));
statics.push(person({...STAFF,hat:'beanie',hatC:'#7a1f2b',x:DELI_X,z:Z0+1.75,ry:0,skin:SKIN[0]}));
statics.forEach(p=>p.userData.look=0);

// shoppers
function randFree(){for(;;){const x=rnd(X0+1,X1-1),z=rnd(Z0+1,Z1-1.5);const [i,j]=cellOf(x,z);if(!blocked[j*GW+i])return {x,z}}}
const npcs=[];const npcList=[];
const N=touch?44:58;
for(let i=0;i<N;i++){const p0=POI[(i*37)%POI.length];const st=freeAt(p0.x,p0.z)?p0:randFree();
  const p=person({x:st.x,z:st.z,ry:rnd(0,6),...makeOutfit()});
  const n={p,speed:rnd(1.05,1.45)*(i%9===4?.7:1),path:[],state:'act',timer:rnd(.5,4),act:'reach',face:p.rotation.y,stuck:0,lastX:st.x,lastZ:st.z};
  if(i%13===3){n.cart=cart(0,0,0,p);n.cart.position.set(0,0,.95);p.userData.cart=true;n.speed=1.1}
  npcs.push(n);npcList.push(p)}
function nextGoal(n){
  for(let tries=0;tries<6;tries++){
    // Mostly wander within ~35 m so shoppers spread over the whole store without crossing it all the time.
    let g=null;for(let k=0;k<8;k++){const c=Math.random()<.88?ri(POI):{...randFree(),ry:null,act:'look'};if(Math.hypot(c.x-n.p.position.x,c.z-n.p.position.z)<35||k===7){g=c;break}}
    if(n.cart&&g.act==='eat')continue;
    const path=findPath(n.p.position.x,n.p.position.z,g.x,g.z);if(path&&path.length){n.path=path;n.goal=g;n.state='walk';return}}
  n.state='act';n.timer=1;n.act='look';
}
// player
let youOutfit={...makeOutfit(),top:'hoodie',topC:'#30a46c',bottom:'jeans',bottomC:'#3e5f9c',shoes:'sneaker',shoesC:'#ffffff',hat:'beanie',hatC:'#f5c400',glasses:'round',bag:null,scarf:false,skin:SKIN[1],hair:'#3a2618',style:'short'};
const SPAWN={x:ENT_X,z:Z1-10};
let you=person({x:SPAWN.x,z:SPAWN.z,ry:Math.PI,...youOutfit});
const pl={vx:0,vz:0,face:Math.PI,changing:0,eating:0};
const WALK_SPEED=4.6,WALK_SNEAK=2;
// guard
const GUARD_SPOTS=[{x:6,z:22},{x:-10,z:-20},{x:20,z:10},{x:-30,z:-14}];
const guard=person({x:6,z:22,ry:Math.PI/2,top:'long',topC:'#1b2a6b',bottom:'trousers',bottomC:'#1b2a6b',shoes:'boot',shoesC:'#1d1410',skin:SKIN[2],hat:'cap',hatC:'#ffd23f',badge:true,belt:true,carry:true});
const sus=person({...makeOutfit(rng),top:'hoodie',topC:'#d6409f',bottom:'jeans',bottomC:'#3e5f9c',shoes:'sneaker',shoesC:'#ffffff',hat:'cap',hatC:'#12a594'});
// Fireman carry: hips on the guard's shoulder, face down, upper body hanging down his back, legs dangling in front.
const CARRY={x:.62,y:2.42,z:.3,rx:-Math.PI/2-.4,s:.8};
function attachSus(){guard.userData.body.add(sus);sus.position.set(CARRY.x,CARRY.y,CARRY.z);sus.rotation.set(CARRY.rx,Math.PI,0);sus.scale.setScalar(CARRY.s);sus.userData.carried=true;guard.userData.carry=true}
function poseCarried(t){const u=sus.userData;if(!u.carried)return;const k=Math.sin(t*7);
  u.body.position.set(0,0,0);u.body.rotation.set(0,0,0);
  u.legs[0].rotation.set(-1.45+k*.3,0,.1);u.legs[1].rotation.set(-1.45-k*.3,0,-.1);
  u.arms[0].rotation.set(-1.25+Math.sin(t*5)*.2,0,.15);u.arms[1].rotation.set(-1.25-Math.sin(t*5)*.2,0,-.15);
  u.head.rotation.set(-.5,Math.sin(t*2)*.3,0)}
function dropSus(){sus.userData.carried=false;scene.add(sus);sus.position.set(OFFICE_IN.x,0,OFFICE_IN.z);sus.rotation.set(0,-2.2,0);sus.scale.setScalar(.88);guard.userData.carry=false}
attachSus();
// soft blob shadow under every character
const BLOB_N=npcList.length+statics.length+mannequins.length+2;
const blobs=new THREE.InstancedMesh((()=>{const g=new THREE.PlaneGeometry(1.25,1.25);g.rotateX(-Math.PI/2);return g})(),new THREE.MeshBasicMaterial({map:SOFT,transparent:true,opacity:.42,depthWrite:false,color:'#2a1d14'}),BLOB_N);
blobs.frustumCulled=false;blobs.renderOrder=-1;scene.add(blobs);
const _bm=new THREE.Matrix4();
function updBlobs(){let i=0;for(const o of [you,guard,...npcList,...statics,...mannequins]){const v=o.visible!==false;_bm.makeScale(v?1:0,1,v?1:0);_bm.setPosition(o.position.x,.03+(o.position.y||0),o.position.z);blobs.setMatrixAt(i++,_bm)}blobs.count=i;blobs.instanceMatrix.needsUpdate=true}
const gd={phase:'toOffice',path:findPath(6,22,OFFICE_DOOR.x,OFFICE_DOOR.z)||[],timer:0,face:Math.PI/2,speed:1.6};

// ---------- labels ----------
const labels=[
 {o:new THREE.Vector3(-4,3.3,26),t:'Sample stand: one free sample per look'},
 {get:()=>guard.position,h:4.1,t:'Guard carrying a suspect to the office',play:1},
 {o:new THREE.Vector3(OCX,3.6,OCZ+2.3),t:"Manager's office"},
 {o:new THREE.Vector3(-42,3,-14),t:'Clothing department: anything you take counts as stolen'},
 {o:new THREE.Vector3(ENT_X,3.4,Z1),t:'Entrance: the freed guard walks back in here'},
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
const lookDiff=(a,b)=>{if(!b)return 3;const d=lookScore(a,b);return d===0?0:d<1.5?1:d<3?2:3};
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
  if(r){pl.changing=.9;const o={...youOutfit};const k=r.kind;const diff=(a,cur)=>{let v;let n=0;do{v=ri(a)}while(v===cur&&++n<20);return v};
    if(TOPS.includes(k)){o.top=k;o.topC=diff(colsFor(k),youOutfit.top===k?youOutfit.topC:null);if(k==='jacket')o.topC2=ri(['#f2f2f2','#2b2b2b','#e5484d','#f5c400']);if(k!=='dress'&&youOutfit.top==='dress'&&!o.bottom)o.bottom='jeans'}
    else if(BOTTOMS.includes(k)){o.bottom=k;o.bottomC=diff(colsFor(k),youOutfit.bottom===k?youOutfit.bottomC:null);if(o.top==='dress')o.top='tee'}
    else if(k==='shoes'){o.shoes=diff(SHOES,youOutfit.shoes);o.shoesC=ri(SHOE_COLS[o.shoes])}
    else if(k==='hat'){o.hat=diff(HATS,youOutfit.hat);o.hatC=ri(HAT_COLS)}
    else if(k==='glasses'){o.glasses=youOutfit.glasses?(Math.random()<.5?null:diff(GLASSES,youOutfit.glasses)):ri(GLASSES)}
    else if(k==='bag'){o.bag=diff(BAGS,youOutfit.bag);o.bagC=ri(TOP_COLS)}
    else if(k==='scarf'){o.scarf=true;o.scarfC=diff(TOP_COLS,youOutfit.scarf?youOutfit.scarfC:null)}
    const took=o.glasses===null&&k==='glasses'?'Glasses off.':'You took '+KIND_NAME[k]+'. That counts as stolen!';toast(took);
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
function setHQ(v){hq=v;$('bQ')?.setAttribute('aria-pressed',v);if(aoPass)aoPass.enabled=v;if(bloomPass)bloomPass.enabled=true;}
buildComposer();
let mode='game';const GAME_FOG=new THREE.Fog('#f3e6d8',38,120);
const camT=new THREE.Vector3(),camL=new THREE.Vector3();
// Third-person camera: rigid orbit around a smoothed follow point, pulled in when a shelf or wall is behind you.
const follow=new THREE.Vector3();let camDist=5,camReady=false;
const CAM_D=5.6,SHOULDER=0;
function camGoal(dt=1){const p=you.position;
  if(!camReady){follow.set(p.x,0,p.z);camReady=true}
  const k=1-Math.exp(-dt*18);follow.x+=(p.x-follow.x)*k;follow.z+=(p.z-follow.z)*k;
  const sy=Math.sin(camYaw),cy=Math.cos(camYaw),cp=Math.cos(camPitch),sp=Math.sin(camPitch);
  const ox=cy*SHOULDER,oz=-sy*SHOULDER;
  let d=CAM_D;for(let i=1;i<=14;i++){const t=i/14*CAM_D*cp;if(!freeAt(follow.x+ox+sy*t,follow.z+oz+cy*t,.15,1.55+sp*(t/cp)-.25)){d=Math.max(1.6,(t-.35)/cp);break}}
  camDist=d<camDist?d:camDist+(d-camDist)*(1-Math.exp(-dt*4));
  camT.set(follow.x+ox+sy*cp*camDist,1.55+sp*camDist,follow.z+oz+cy*cp*camDist);
  camL.set(follow.x-sy*.6,1.9,follow.z-cy*.6)}
function setMode(m){mode=m;$('bGame').setAttribute('aria-pressed',m==='game');$('bOrbit').setAttribute('aria-pressed',m==='orbit');controls.enabled=m==='orbit';roofBits.forEach(b=>b.visible=m==='game');lockHint.hidden=m!=='game'||!canLock||locked();if(m!=='game'&&locked())document.exitPointerLock();
  scene.fog=m==='game'?GAME_FOG:null;if(m==='orbit'){cam.position.set(0,95,92);controls.target.set(0,0,-10);controls.update()}else{camGoal();cam.position.copy(camT);cam.lookAt(camL)}}
$('bGame').addEventListener('click',()=>setMode('game'));$('bOrbit').addEventListener('click',()=>setMode('orbit'));
$('bPhone').addEventListener('click',()=>{const on=document.body.classList.toggle('phone');$('bPhone').setAttribute('aria-pressed',on)});
$('bPhone').setAttribute('aria-pressed',document.body.classList.contains('phone'));
$('bLabels').addEventListener('click',()=>{showLabels=!showLabels;$('bLabels').setAttribute('aria-pressed',showLabels);lroot.style.display=showLabels?'':'none'});
$('bQ').setAttribute('aria-pressed',hq);
$('bQ').addEventListener('click',()=>{hqManual=true;setHQ(!hq);$('bQ').setAttribute('aria-pressed',hq)});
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
  // keep shoppers from walking through each other
  for(let i=0;i<npcs.length;i++){const a=npcs[i].p.position;for(let j=i+1;j<npcs.length;j++){const b=npcs[j].p.position;const dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz;if(d2<.49&&d2>1e-6){const d=Math.sqrt(d2),push=(.7-d)*.25,ux=dx/d*push,uz=dz/d*push;
    if(freeAt(a.x-ux,a.z-uz,.3)){a.x-=ux;a.z-=uz}if(freeAt(b.x+ux,b.z+uz,.3)){b.x+=ux;b.z+=uz}}}}
  for(const s of statics){s.userData.look=Math.sin(T*.5+s.userData.phase)*.45;animate(s,dt,false,1,T)}
  animate(sus,dt,false,1,T);poseCarried(T);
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
        else if(gd.phase==='pick'){attachSus();gd.phase='toStart';const s=ri(GUARD_SPOTS);gd.path=findPath(g.position.x,g.position.z,s.x,s.z)||[];labels[1].el.textContent='Guard carrying a suspect to the office'}}}
    g.userData.body.position.y+=0;
  }
  // doors
  const near=[you,...npcs.map(n=>n.p)].some(p=>Math.abs(p.position.x-ENT_X)<3&&p.position.z>Z1-3.2);const open=near?1:0;
  doorL.position.x+=((ENT_X-1.25-1.6*open)-doorL.position.x)*Math.min(1,dt*5);doorR.position.x+=((ENT_X+1.25+1.6*open)-doorR.position.x)*Math.min(1,dt*5);
}
function hud(){
  $('timer').textContent=Math.floor(clockLeft/60)+':'+String(Math.floor(clockLeft%60)).padStart(2,'0');
  $('nSamples').textContent=samples;$('nStolen').textContent=stolen+' stolen item'+(stolen===1?'':'s');
  const s=nearStand(),r=s?null:nearRack(),pr=$('prompt');
  let txt='';if(pl.changing>0)txt='Changing...';else if(pl.eating>0)txt='Munching...';else if(s)txt='Grab a sample';else if(r)txt=(r.kind==='glasses'&&youOutfit.glasses?'Swap glasses':'Steal '+KIND_NAME[r.kind]);
  pr.hidden=!txt||mode!=='game';pr.innerHTML=(s||r)&&!(pl.changing>0||pl.eating>0)?'<kbd>E</kbd>'+txt:txt;
  const act=$('act');act.disabled=!(s||r)||pl.changing>0||pl.eating>0;act.textContent=s?'Eat':r?'Change':'Eat';
  const ref=s||STANDS.reduce((a,b)=>Math.hypot(b.x-you.position.x,b.z-you.position.z)<Math.hypot(a.x-you.position.x,a.z-you.position.z)?b:a);
  const d=lookDiff(youOutfit,ref.memory);const spans=$('meter').querySelectorAll('span');spans.forEach((e,i)=>e.classList.toggle('on',i<d));
  $('meterTxt').textContent=(['Same look','Slightly different','Different','New look'])[d]+' at '+ref.label.split(' ')[0];
}
const v3=new THREE.Vector3();
function drawLabels(){if(!showLabels)return;const w=innerWidth,h=innerHeight;for(const l of labels){if(l.get){const p=l.get();v3.set(p.x,l.h,p.z)}else v3.copy(l.o);v3.project(cam);const vis=(mode!=='game'||l.play)&&v3.z<1&&Math.abs(v3.x)<1.05&&Math.abs(v3.y)<1.05;l.el.style.display=vis?'':'none';if(vis){l.el.style.left=((v3.x+1)/2*w)+'px';l.el.style.top=((1-v3.y)/2*h)+'px'}}}
{const crt=new THREE.WebGLCubeRenderTarget(256,{type:THREE.HalfFloatType});const cc=new THREE.CubeCamera(.1,140,crt);cc.position.set(0,2.6,0);scene.add(cc);roofBits.forEach(b=>b.visible=true);cc.update(renderer,scene);
  const env=pmrem.fromCubemap(crt.texture);scene.environment=env.texture;scene.environmentIntensity=.75;scene.remove(cc);setMode(mode)}
const clock=new THREE.Clock();
// Auto quality: keep ~50+ fps by lowering or raising render resolution.
let fAcc=0,fN=0;
let hqManual=false,goodWin=0;
function adapt(dt){fAcc+=dt;fN++;if(fAcc<1.5)return;const avg=fAcc/fN;fAcc=0;fN=0;let n=pr;
  if(!touch&&!hqManual){if(!hq&&pr>=MAXPR*.97&&avg<1/57){if(++goodWin>=3){setHQ(true);goodWin=0}}else if(hq&&avg>1/42){setHQ(false);goodWin=-6}else if(!hq)goodWin=Math.min(goodWin,0)}
  if(avg>1/45)n=Math.max(.55,pr*.82);else if(avg<1/58)n=Math.min(MAXPR,pr*1.1);
  if(Math.abs(n-pr)>.02){pr=n;renderer.setPixelRatio(pr);composer?.setPixelRatio(pr);resize()}}
renderer.setAnimationLoop(()=>{
  const dt=Math.min(.25,clock.getDelta());let left=dt;while(left>1e-4){const st=Math.min(left,1/30);update(st);left-=st}
  if(mode==='game'){camGoal(dt);cam.position.copy(camT);cam.lookAt(camL)}else controls.update();
  for(const o of [...npcList,guard,...statics,...mannequins]){const dx=o.position.x-cam.position.x,dz=o.position.z-cam.position.z;const d2=dx*dx+dz*dz;o.visible=mode!=="game"||(d2>4&&d2<1600);const u=o.userData,px=o.position.x-you.position.x,pz=o.position.z-you.position.z,cs=px*px+pz*pz<256;if(u.meshes&&u.cs!==cs){u.cs=cs;for(const m of u.meshes)m.castShadow=cs}}
  for(const im of FAR){const c=im.userData.c,dx=c.x-cam.position.x,dz=c.z-cam.position.z,r=75+im.userData.r;im.visible=mode!=='game'||dx*dx+dz*dz<r*r}
  {const p=mode==='game'?you.position:controls.target,q=1.0;const sx=Math.round(p.x/q)*q,sz=Math.round(p.z/q)*q;sun.position.set(sx+9,26,sz+7);sun.target.position.set(sx,0,sz)}
  updBlobs();adapt(dt);
  if(composer)composer.render();else renderer.render(scene,cam);
  hud();drawLabels();
});
$('load').remove();
// QA hooks
window.__qa={update,get pr(){return pr},get camYaw(){return camYaw},set camYaw(v){camYaw=v},get you(){return you},npcs,guard,gd,boxes,freeAt,blocked,GW,cellOf,setMode,cam,controls,get T(){return T},renderer,scene,npcList,statics,OFFICE_DOOR,OFFICE_IN,sus,renderMain(){camGoal(1);cam.position.copy(camT);cam.lookAt(camL);renderer.render(scene,cam)}};
}
