/* Isometric shape kit. No dependencies. ES module, plain JS.
   World: x runs down-right, y runs down-left, z is up. One unit = one tile.
   Every maker returns a "thing": a list of solids around its own origin (z = 0 is the ground).
   bake(thing) -> [{pts:[[sx,sy]...], fill, alpha}] back to front, in units of one tile half-width.
   Multiply by your scale U. Bake each thing once and reuse it as a texture. */
export const PAL = {
  sea:'#12777F', seaDeep:'#0C5F68', stone:'#D9D5E3', stoneB:'#CBC6D9', stoneC:'#E6E3ED', ink:'#1D1A3B',
  shadow:'#2B2063', seed:'#FFC61A', gate:'#FF5A45', leaf:'#1FA971', leafB:'#5CC98B', water:'#63CDF2',
  blossom:'#FF9EC0', sand:'#FFE3A6', white:'#FFFFFF', ice:'#BFEAF7', cobalt:'#3D5BE0'
};
export const LIGHT = norm([.25,.6,.9]);          // from the upper left of the screen
export const VIEW = [.6124,.6124,.5];            // towards the camera, 2:1 isometric
const ZS = 1.2247;
export const project = ([x,y,z=0]) => [x-y, (x+y)/2 - z*ZS];
/* Road coordinates: u = across the screen, v = up the screen. */
export const road = (u,v,z=0) => [(u-v)/2, (-u-v)/2, z];

function norm(a){const l=Math.hypot(...a);return a.map(v=>v/l)}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
export const mix=(a,b,t)=>{a=hex(a);b=hex(b);return '#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('')};
/* Top faces keep the colour, left faces go 17% to indigo, right faces 33%. */
export const shade=(c,n)=>{const d=dot(n,LIGHT);return d>.86?mix(c,'#ffffff',(d-.86)*1.3):mix(c,PAL.shadow,Math.min(.5,(.86-d)*.52))};
export const rng=s=>()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0,((s^s>>>14)>>>0)/4294967296));

/* ---- solids ---- */
export function hull(P,c,o={}){
  const F=[],seen=new Set(),N=P.length;
  for(let i=0;i<N;i++)for(let j=i+1;j<N;j++)for(let k=j+1;k<N;k++){
    let n=cross(sub(P[j],P[i]),sub(P[k],P[i]));const l=Math.hypot(...n);if(l<1e-9)continue;n=n.map(v=>v/l);
    let d=dot(n,P[i]),a=0,b=0;for(const p of P){const e=dot(n,p)-d;if(e>1e-6)a=1;if(e<-1e-6)b=1;if(a&&b)break}
    if(a&&b)continue;if(a){n=n.map(v=>-v);d=-d}
    const key=[...n,d].map(v=>Math.round(v*1e4)+0).join();if(seen.has(key))continue;seen.add(key);
    const on=P.filter(p=>Math.abs(dot(n,p)-d)<1e-6),m=[0,1,2].map(q=>on.reduce((s,p)=>s+p[q],0)/on.length);
    const ux=norm(sub(on[0],m)),uy=cross(n,ux);
    on.sort((p,q)=>Math.atan2(dot(sub(p,m),uy),dot(sub(p,m),ux))-Math.atan2(dot(sub(q,m),uy),dot(sub(q,m),ux)));
    F.push({p:on,n});
  }
  return {F,c,...o};
}
export const box=(x0,y0,z0,x1,y1,z1,c,o)=>{const F=[
  {n:[0,0,1],p:[[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]]},
  {n:[0,1,0],p:[[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]]},
  {n:[1,0,0],p:[[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1]]},
  {n:[0,0,-1],p:[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]]},{n:[0,-1,0],p:[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]]},{n:[-1,0,0],p:[[x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1]]}];return {F,c,...o}};
export const ring=(n,r,z,a0=0,cx=0,cy=0)=>Array.from({length:n},(_,i)=>{const a=a0+i*2*Math.PI/n;return[cx+r*Math.cos(a),cy+r*Math.sin(a),z]});
export const prism=(n,r0,r1,z0,z1,c,o={})=>hull([...ring(n,r0,z0,o.rot||0,o.x,o.y),...(r1?ring(n,r1,z1,o.rot||0,o.x,o.y):[[o.x||0,o.y||0,z1]])],c,o);
export const roadBox=(u0,u1,v0,v1,z0,z1,c,o)=>hull([u0,u1].flatMap(u=>[v0,v1].flatMap(v=>[z0,z1].map(z=>road(u,v,z)))),c,o);
export const move=(s,x,y,z=0)=>Array.isArray(s)?s.map(q=>move(q,x,y,z)):({...s,bb:undefined,F:s.F.map(f=>({...f,p:f.p.map(p=>[p[0]+x,p[1]+y,p[2]+z])}))});
/* extrude a flat outline (list of [along,z]) along y (axis 'y') or x */
export function extrude(poly,d0,d1,c,o={}){
  const m=o.axis==='x'?(a,z,d)=>[d,a,z]:(a,z,d)=>[a,d,z],nn=o.axis==='x'?(a,z)=>[0,a,z]:(a,z)=>[a,0,z];
  let A=0;poly.forEach((p,i)=>{const q=poly[(i+1)%poly.length];A+=p[0]*q[1]-q[0]*p[1]});
  const s=A>0?1:-1,F=poly.map((p,i)=>{const q=poly[(i+1)%poly.length],l=Math.hypot(q[0]-p[0],q[1]-p[1]);
    return{n:nn(s*(q[1]-p[1])/l,-s*(q[0]-p[0])/l),p:[m(...p,d0),m(...q,d0),m(...q,d1),m(...p,d1)]}});
  F.push({n:o.axis==='x'?[1,0,0]:[0,1,0],p:poly.map(p=>m(...p,d1)),last:1});return{F,c,...o};
}
const G=(1+Math.sqrt(5))/2,pm=[-1,1];
const V={ // unit-radius Platonic solids
  tetra:[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]],
  cube:pm.flatMap(a=>pm.flatMap(b=>pm.map(c=>[a,b,c]))),
  octa:pm.flatMap(a=>[[a,0,0],[0,a,0],[0,0,a]]),
  icosa:pm.flatMap(a=>pm.flatMap(b=>[[0,a,b*G],[a,b*G,0],[b*G,0,a]])),
  dodeca:[...pm.flatMap(a=>pm.flatMap(b=>pm.map(c=>[a,b,c]))),...pm.flatMap(a=>pm.flatMap(b=>[[0,a/G,b*G],[a/G,b*G,0],[b*G,0,a/G]]))]
};
for(const k in V)V[k]=V[k].map(norm);
V.tetra=[[0,0,1],...ring(3,.943,-.333,Math.PI/4)];
const ball=(()=>{const s=[...V.icosa];for(let i=0;i<12;i++)for(let j=i+1;j<12;j++)if(Math.hypot(...sub(V.icosa[i],V.icosa[j]))<1.1)s.push(norm(V.icosa[i].map((v,q)=>v+V.icosa[j][q])));return s})();
const unit={};
export function solid(kind,r,c,z=r,o={}){ // tetra cube octa icosa dodeca ball dome
  unit[kind]??=hull(kind==='ball'?ball:kind==='dome'?[...ball.filter(p=>p[2]>.05),...ring(10,1,0)]:V[kind],c);
  const sz=o.tall||1;return{...o,c,F:unit[kind].F.map(f=>({n:sz===1?f.n:norm([f.n[0],f.n[1],f.n[2]/sz]),p:f.p.map(p=>[p[0]*r+(o.x||0),p[1]*r+(o.y||0),p[2]*r*sz+z])}))};
}

/* ---- baking: back to front, camera-facing faces only ---- */
const bb=s=>{if(s.bb)return s.bb;const b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];s.F.forEach(f=>f.p.forEach(p=>p.forEach((v,i)=>{b[i]=Math.min(b[i],v);b[i+3]=Math.max(b[i+3],v)})));return s.bb=b};
export function sortSolids(S){
  const n=S.length,B=S.map(bb),e=1e-6,out=[],done=new Uint8Array(n),key=B.map(b=>b[0]+b[1]+b[3]+b[4]+(b[2]+b[5])*.8);
  const behind=(a,b)=>(a[3]<=b[0]+e||a[4]<=b[1]+e||a[5]<=b[2]+e)&&!(b[3]<=a[0]+e||b[4]<=a[1]+e||b[5]<=a[2]+e);
  const pre=S.map((_,i)=>S.map((_,j)=>j).filter(j=>j!==i&&behind(B[j],B[i])));
  const visit=i=>{if(done[i])return;done[i]=1;pre[i].forEach(visit);out.push(S[i])};
  [...S.keys()].sort((a,b)=>key[a]-key[b]).forEach(visit);return out;
}
export function bake(thing,{ordered=false}={}){
  const S=ordered||thing.ordered?thing:sortSolids(thing),out=[];
  for(const s of S){
    const F=s.F.filter(f=>dot(f.n,VIEW)>1e-4).map(f=>({f,k:f.last?1e9:f.p.reduce((a,p)=>a+dot(p,VIEW),0)/f.p.length})).sort((a,b)=>a.k-b.k);
    for(const{f}of F)out.push({pts:f.p.map(project),fill:s.flat?s.c:shade(s.c,f.n),alpha:s.alpha??1});
  }
  return out;
}

/* ---- things on the road ---- */
export const seed=(c=PAL.seed,s=.17,z=.12)=>Object.assign([hull([[-s,-s,z],[s,-s,z],[s,s,z],[-s,s,z],[0,0,z+s*3]],c)],{op:.98}); // two visible faces
export const tile=(c=PAL.stone,h=.35)=>Object.assign([box(-.5,-.5,-h,.5,.5,0,c)],{op:1,tile:true});
export const MENTORS={tetra:'#FF5A45',cube:'#3D5BE0',octa:'#FF9EC0',dodeca:'#1FA971',icosa:'#FFFFFF'};
export const mentor=(k,r=.62)=>[solid(k,k==='tetra'?r*1.25:r,MENTORS[k],k==='cube'?r*.6+.1:r+.12)];
export const gate=(w=4.4,h=3.3,c=PAL.gate)=>Object.assign([
  roadBox(-w/2,-w/2+.35,-.3,.3,0,h+.3,PAL.white),roadBox(-w/2+.35,w/2-.35,-.12,.12,1.35,h,c,{alpha:.84}),roadBox(w/2-.35,w/2,-.3,.3,0,h+.3,PAL.white)],{ordered:true});
export function stone(size=1,sd=1,c=PAL.stoneC){ // size 1..3: a stack of cut blocks
  const r=rng(sd*97+size),n=size+1,s=.62,o=-n*s/2,S=[];
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){const edge=(i===n-1||j===n-1),h=(size*.55+.3)*(edge?.45+r()*.4:.85+r()*.3);
    S.push(box(o+i*s,o+j*s,0,o+i*s+s,o+j*s+s,h,[c,PAL.stone,PAL.stoneB][r()*3|0]))}
  return S;
}
export const stoneTop=size=>(size*.55+.3)*1.05;
export const lockStone=()=>[prism(6,1,1,0,.5,PAL.stone),prism(6,.86,.86,.5,.72,PAL.cobalt),prism(6,1,.8,.72,1.35,PAL.stoneC)];
export const iceWall=(w=5)=>Object.assign(Array.from({length:Math.round(w)},(_,i)=>{const u=i-w/2,h=1.5+((i*7)%4)*.28;
  return hull([[u,-.35,0],[u+1,-.35,0],[u+1,.35,0],[u,.35,0],[u+.1,-.35,h],[u+.9,-.35,h+.3],[u+.9,.35,h+.3],[u+.1,.35,h]].map(p=>road(...p)),PAL.ice,{alpha:.74})}),{ordered:true});
export const monolith=()=>[box(-1.7,-1.7,0,1.7,1.7,.5,PAL.stoneB),box(-1.35,-1.35,.5,1.35,1.35,1,PAL.stone),
  hull([[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],[-.62,-.62,5],[.62,-.62,5],[.62,.62,5],[-.62,.62,5]],PAL.shadow),hull([[-.62,-.62,5],[.62,-.62,5],[.62,.62,5],[-.62,.62,5],[0,0,5.9]],PAL.gate)];
export const chunk=(sd=1,c=PAL.stoneC,s=.22)=>{const r=rng(sd*31+7),q=()=>s*(.6+r()*.8);const a=[q(),q(),q()],t=r()*6,co=Math.cos(t),si=Math.sin(t),e=r()*2,ce=Math.cos(e),se=Math.sin(e);
  return[hull(V.cube.map(p=>{let[x,y,z]=[p[0]*a[0]*1.7,p[1]*a[1]*1.7,p[2]*a[2]*1.7];[x,y]=[x*co-y*si,x*si+y*co];[y,z]=[y*ce-z*se,y*se+z*ce];return[x,y,z]}),c)]};
export const crackedStone=(size=2,sd=1,gap=.14)=>stone(size,sd).map(s=>{const b=bb(s),m=(size+1)*.31;return move(s,(b[0]+.31)*gap/m*1.4,(b[1]+.31)*gap/m*1.4)});

/* ---- garden ---- */
export const flower=(c=PAL.blossom,h=.5)=>[box(-.03,-.03,0,.03,.03,h,PAL.leaf),solid('octa',.3,c,h+.2),solid('octa',.12,PAL.seed,h+.55)];
export const cone=(h=1.3,c=PAL.leaf)=>[box(-.07,-.07,0,.07,.07,.25,PAL.shadow),prism(6,.45,0,.2,h*.65,c),prism(6,.34,0,h*.45,h,PAL.leafB)];
export const tree=(r=.42,c=PAL.leafB)=>[box(-.06,-.06,0,.06,.06,.35,PAL.shadow),solid('icosa',r,c,.3+r)];
export const bird=(c=PAL.white)=>Object.assign([[-1,1]].flatMap(()=>[
  {F:[{n:LIGHT,p:[[0,0,0],[.12,.12,0],road(-.55,.1,.3)]}],c},{F:[{n:[.9,.1,.42],p:[[0,0,0],[.12,.12,0],road(.55,.1,.3)]}],c}]),{ordered:true});

/* ---- buildings: each one shows its idea ---- */
const wedge=(a0,a1,r0,z0,r1,z1,k,c,dx=0,dy=0,dz=0)=>{const P=[];for(let i=0;i<=k;i++){const a=a0+(a1-a0)*i/k;P.push([r0*Math.cos(a),r0*Math.sin(a),z0]);if(r1)P.push([r1*Math.cos(a),r1*Math.sin(a),z1])}
  P.push([0,0,z0],[0,0,z1]);return move(hull(P,c),dx,dy,dz)};
export const granary=()=>{const h=Math.PI/2,W=[2,1,3,0].map(q=>q===0?wedge(0,h,.95,0,.95,1.1,4,PAL.seed,.32,.32):wedge(q*h,q*h+h,.95,0,.95,1.1,4,PAL.sand));
  const R=[2,1,3].map(q=>wedge(q*h,q*h+h,1.12,1.1,0,2.1,4,PAL.gate));return Object.assign([W[0],W[1],W[2],...R,W[3],wedge(0,h,1.12,1.1,0,2.1,4,PAL.gate,.32,.32)],{ordered:true})};
export const aqueduct=(n=4,z0=1,dz=.28)=>{const S=[];for(let i=0;i<n;i++){const x=i-n/2,a=z0+(n-i)*dz,b=a-dz,arc=[];for(let k=0;k<=8;k++){const t=Math.PI*k/8;arc.push([x+.5-.32*Math.cos(t),b-.62+.32*Math.sin(t)])}
  S.push(extrude([[x,0],[x+.18,0],...arc,[x+.82,0],[x+1,0],[x+1,b],[x,a]],-.32,.32,PAL.sand));
  S.push(hull([[x,-.2,a],[x+1,-.2,b],[x+1,.2,b],[x,.2,a],[x,-.2,a+.12],[x+1,-.2,b+.12],[x+1,.2,b+.12],[x,.2,a+.12]],PAL.water))}
  S.push(box(n/2,-.5,0,n/2+1,.5,.35,PAL.stone),box(n/2+.12,-.38,.35,n/2+.88,.38,.42,PAL.water));return Object.assign(S,{ordered:true})};
export const orchard=()=>{const S=[box(-1.5,-1.5,0,1.5,1.5,.12,PAL.sand)];for(let i=0;i<4;i++)for(let j=0;j<3;j++){const r=.13*1.33**i;S.push(...move(tree(r,i===3?PAL.blossom:PAL.leafB),-1.2+i*.72,-1+j,.12))}return S};
export const lighthouse=(beam=true)=>{const S=[prism(8,1,.9,0,.4,PAL.stone)];for(let i=0;i<4;i++)S.push(prism(8,.7-i*.08,.62-i*.08,.4+i*.75,1.15+i*.75,i%2?PAL.gate:PAL.white));
  S.push(prism(8,.55,.55,3.4,3.52,PAL.ink),prism(8,.3,.3,3.52,3.95,PAL.seed),prism(8,.48,0,3.95,4.5,PAL.gate));
  if(beam){const k=10,a0=-.36*Math.PI,a1=-.12*Math.PI,P=[[0,0,3.74]];for(let i=0;i<=k;i++){const a=a0+(a1-a0)*i/k;P.push([4.2*Math.cos(a),4.2*Math.sin(a),3.74])}S.push({F:[{n:[0,0,1],p:P}],c:PAL.sand,flat:1,alpha:.7})}
  return Object.assign(S,{ordered:true})};
export const observatory=()=>Object.assign([prism(10,1.15,1.15,0,.3,PAL.stone),prism(10,.95,.95,.3,1.25,PAL.white),prism(10,1.05,1.05,1.25,1.4,PAL.cobalt),solid('dome',.98,PAL.cobalt,1.4),
  hull([[.1,-.15,2],[.1,.15,2],[.25,-.15,1.75],[.25,.15,1.75],[1.5,-.2,3.05],[1.5,.2,3.05],[1.7,-.2,2.7],[1.7,.2,2.7]],PAL.seed)],{ordered:true});
export const weatherTower=()=>{const S=[];let z=0;[[1.5,PAL.white,0],[1.2,PAL.water,.3],[1,PAL.white,.9],[.8,PAL.blossom,.2],[.6,PAL.white,.7]].forEach(([s,c,a])=>{S.push(hull([...ring(4,s*.7,z,a+Math.PI/4),...ring(4,s*.7,z+s*.7,a+Math.PI/4)],c));z+=s*.7});
  S.push(solid('ball',.42,PAL.white,z+.42),solid('ball',.3,PAL.white,z+.34,{x:.4,y:-.3}),solid('ball',.28,PAL.white,z+.3,{x:-.2,y:.45}));return Object.assign(S,{ordered:true})};
/* a sawtooth workshop with one of each solid on its yard */
export const workshop=()=>{const S=[box(-1.6,-1.3,0,1.6,1.3,.15,PAL.stone),box(-1.4,-1.1,.15,1,.35,1.15,PAL.white)];
  for(let i=0;i<3;i++){const x=-1.4+i*.8;S.push(extrude([[x,1.15],[x+.8,1.15],[x+.8,1.3],[x,1.85]],-1.1,.35,i===1?PAL.cobalt:PAL.gate))}
  S.push(box(-1.05,.35,.15,-.6,.4,.85,PAL.cobalt),box(-.3,.35,.5,.55,.4,.9,PAL.water),solid('cube',.42,PAL.seed,.4,{x:-1.05,y:.92}),prism(12,.27,.27,.15,.75,PAL.leafB,{x:-.2,y:.9}),prism(4,.36,0,.15,.85,PAL.blossom,{x:.55,y:.9,rot:Math.PI/4}),solid('icosa',.3,PAL.water,.45,{x:1.25,y:.7}));
  return Object.assign(S,{ordered:true})};
/* a tower with a clock on both faces you can see */
export const clockTower=()=>{const S=[box(-1.1,-1.1,0,1.1,1.1,.25,PAL.stone),box(-.75,-.75,.25,.75,.75,2.1,PAL.white),box(-.85,-.85,2.1,.85,.85,3.3,PAL.cobalt)];
  const disc=(q,c,d,k=16)=>[0,1].map(side=>({F:[{n:side?[1,0,0]:[0,1,0],p:Array.from({length:k},(_,i)=>{const a=i*2*Math.PI/k,u=q*Math.cos(a),z=2.7+q*Math.sin(a);return side?[d,u,z]:[u,d,z]})}],c,even:true}));
  const hand=(a,l,w,d)=>[0,1].map(side=>({F:[{n:side?[1,0,0]:[0,1,0],p:[[-w,0],[w,0],[w*.5,l],[-w*.5,l]].map(([u,v])=>{const s=side?-1:1,x=(u*Math.cos(a)+v*Math.sin(a))*s,z=2.7-u*Math.sin(a)+v*Math.cos(a);return side?[d,x,z]:[x,d,z]})}],c:PAL.ink,even:true}));
  S.push(...disc(.52,PAL.seed,.86),...disc(.42,PAL.white,.87),...hand(1.05,.24,.05,.88),...hand(-.3,.36,.04,.89));
  S.push(box(-.95,-.95,3.3,.95,.95,3.42,PAL.white),hull([...ring(4,1.2,3.42,Math.PI/4),[0,0,4.4]],PAL.gate));for(const z of[.8,1.4])S.push(box(-.2,.75,z,.2,.77,z+.35,PAL.water),box(.75,-.2,z,.77,.2,z+.35,PAL.water));
  return Object.assign(S,{ordered:true})};
/* 1 + 2 + 3 + ...: each layer is one block longer than the one above */
export const pyramid=(k=5)=>{const S=[],C=[PAL.sand,PAL.gate,PAL.sand,PAL.blossom,PAL.sand],s=.58,h=.46;
  for(let i=0;i<k;i++){const n=k-i,o=-n*s/2;for(let a=0;a<n;a++)for(let b=0;b<n;b++)if(a===n-1||b===n-1)S.push(box(o+a*s,o+b*s,i*h,o+a*s+s-.03,o+b*s+s-.03,i*h+h,(a+b)%2?C[i%5]:mix(C[i%5],'#ffffff',.35)))
    if(n>1)S.push(box(o,o,i*h,o+(n-1)*s,o+(n-1)*s,i*h+h,C[i%5]))}
  S.push(solid('octa',.26,PAL.seed,k*h+.3));return Object.assign(S.sort((a,b)=>{const p=bb(a),q=bb(b);return p[2]-q[2]||(p[3]+p[4])-(q[3]+q[4])}),{ordered:true})};
/* lamps lit and unlit up the wall spell a number in binary, under a dish */
export const signalHouse=()=>{const S=[box(-1.25,-1.25,0,1.25,1.25,.2,PAL.stone),box(-1,-1,.2,1,1,2.4,PAL.leaf)],on=[[1,0,1,1],[0,1,1,0],[1,1,0,1]];
  on.forEach((row,j)=>row.forEach((v,i)=>{const a=-.78+i*.42,z=.5+j*.6,c=v?PAL.seed:PAL.ink;S.push(box(a,1,z,a+.3,1.05,z+.38,c),box(1,-a-.3,z,1.05,-a,z+.38,c))}));
  S.push(box(-1.1,-1.1,2.4,1.1,1.1,2.55,PAL.white),prism(8,.2,.12,2.55,3.3,PAL.white),prism(12,.12,.72,3.3,3.62,PAL.water),solid('ball',.17,PAL.gate,3.85));return Object.assign(S,{ordered:true})};
/* a loom whose cloth weaves each row from the row above: a thread is coral where the two over it differ */
export const loom=()=>{const S=[box(-1.6,-1.15,0,1.6,1.35,.16,PAL.stone)],n=15,w=2.3/n,rows=[Array.from({length:n},(_,i)=>+(i===7))];
  for(let j=1;j<8;j++)rows.push(rows[j-1].map((_,i)=>(rows[j-1][i-1]||0)^(rows[j-1][i+1]||0)));
  const roll=(y,z,q,c)=>extrude(Array.from({length:10},(_,i)=>[y+q*Math.cos(i*Math.PI/5),z+q*Math.sin(i*Math.PI/5)]),-1.3,1.3,c,{axis:'x'});
  for(const x of[-1.45,1.3])S.push(box(x,-.95,.16,x+.15,-.75,2.5,PAL.cobalt));
  S.push(roll(-.85,2.45,.17,PAL.sand));
  for(const x of[-1.45,1.3])S.push(box(x,-.75,2.4,x+.15,.5,2.55,PAL.cobalt));
  S.push(hull([[-1.15,-.85,2.6],[1.15,-.85,2.6],[1.15,.55,3.02],[-1.15,.55,3.02],[-1.15,-.85,2.64],[1.15,-.85,2.64],[1.15,.55,3.06],[-1.15,.55,3.06]],PAL.white));
  S.push(box(-1.45,.45,.16,-1.3,.7,3.1,PAL.cobalt),box(-1.15,.52,.62,1.15,.58,2.95,PAL.white));
  rows.forEach((row,j)=>row.forEach((v,i)=>S.push(box(-1.15+i*w,.58,2.95-(j+1)*.28,-1.15+(i+1)*w,.62,2.95-j*.28,v?PAL.gate:(i+j)%2?PAL.sand:mix(PAL.sand,'#ffffff',.5)))));
  S.push(roll(.57,3.02,.17,PAL.sand),box(1.3,.45,.16,1.45,.7,3.1,PAL.cobalt),roll(.62,.5,.24,PAL.blossom));
  S.push(solid('ball',.27,PAL.water,.43,{x:-.85,y:1.05}),solid('ball',.21,PAL.seed,.37,{x:-.3,y:1.1}),solid('ball',.24,PAL.leafB,.4,{x:.95,y:1.05}));
  return Object.assign(S,{ordered:true})};
/* ---- levels: the same building, raised up and lit ---- */
export function atLevel(t,level=1){
  if(level<2)return t;
  const B=t.filter(s=>!s.flat).map(bb).filter(b=>b[2]<.5),lo=q=>Math.min(...B.map(b=>b[q])),hi=q=>Math.max(...B.map(b=>b[q+3])),gold=level>2,S=[];
  const x0=lo(0)-.22,y0=lo(1)-.22,x1=hi(0)+.22,y1=hi(1)+.22;let z=0;
  S.push(box(x0,y0,0,x1,y1,.2,PAL.white));z=.2;
  if(gold){S.push(box(x0+.1,y0+.1,.2,x1-.1,y1-.1,.4,PAL.seed));z=.4}
  const post=(x,y)=>[box(x-.06,y-.06,z,x+.06,y+.06,z+.5,PAL.ink),solid(gold?'octa':'ball',gold?.2:.15,gold?PAL.blossom:PAL.seed,z+.62)].map((s,i)=>i?move(s,x,y):s),e=gold?.26:.14;
  S.push(...post(x0+e,y0+e));
  const inner=(t.ordered?[...t]:sortSolids(t)).map(s=>move(s,0,0,z));
  return Object.assign([...S,...inner,...post(x1-e,y0+e),...post(x0+e,y1-e),...post(x1-e,y1-e)],{ordered:true,op:t.op});
}
/* ---- wonders ---- */
export const stepwell=(R=2,k=5)=>{const S=[],w=(R-.45)/k,C=[PAL.blossom,PAL.sand,PAL.gate,PAL.sand,PAL.blossom,PAL.gate];for(let i=0;i<k;i++){const a=R-i*w,b=a-w,z=.95-i*.17;
  S.push(box(-a,-a,0,a,-b,z,C[i]),box(-a,-b,0,-b,b,z,C[i]),box(b,-b,0,a,b,z,C[i]),box(-a,b,0,a,a,z,C[i]))}S.push(box(-.45,-.45,0,.45,.45,.1,PAL.water));return S};
export const library=()=>{const S=[box(-1.7,-1.4,0,1.7,1.4,.2,PAL.stone),box(-1.5,-1.2,.2,1.5,1.2,.4,PAL.white),box(-1.1,-.8,.4,1.1,.8,1.5,PAL.cobalt)];
  for(let i=0;i<5;i++)S.push(box(-1.35+i*.63,.92,.4,-1.17+i*.63,1.1,1.5,PAL.white));for(let i=0;i<4;i++)S.push(box(1.17,-1.1+i*.55,.4,1.35,-.92+i*.55,1.5,PAL.white));
  S.push(box(-1.5,-1.2,1.5,1.5,1.2,1.72,PAL.white));['gate','sand','cobalt','seed'].forEach((c,i)=>S.push(box(-1.05+i*.12,-.75+i*.1,1.72+i*.24,1.05-i*.12,.75-i*.1,1.96+i*.24,PAL[c])));return S};
export const garden=()=>Object.assign([prism(10,1.5,1.5,0,.3,PAL.white),...move(cone(1.5),-.4,-.3,.3),...move(tree(.38,PAL.blossom),.5,-.35,.3),...move(tree(.34),-.3,.55,.3),...move(flower(PAL.gate,.4),.55,.5,.3),solid('dome',1.35,PAL.water,.3,{alpha:.42})],{ordered:true});
export const planetarium=()=>{const k=28,R=(a,b)=>{const S=[];for(let i=0;i<k;i++){const t=(i+.5)/k*2*Math.PI,f=Math.cos(t)+Math.sin(t)>0;if(f!==b)continue;const q=[i,i+1].map(j=>j/k*2*Math.PI),T=(r,g,z)=>[r*Math.cos(g),r*Math.sin(g),2+.28*r*Math.sin(g-.6)+z];
  S.push(hull(q.flatMap(g=>[T(1.35,g,0),T(1.8,g,0),T(1.35,g,.07),T(1.8,g,.07)]),PAL.seed,{even:true}))}return S};
  return Object.assign([prism(8,1.3,1.1,0,.35,PAL.stone),prism(8,.6,.35,.35,1.1,PAL.white),...R(0,false),solid('ball',1.02,PAL.cobalt,2),...R(0,true)],{ordered:true})};
export const BUILDINGS={granary,aqueduct,orchard,lighthouse,observatory,weatherTower,workshop,clockTower,pyramid,signalHouse,loom},WONDERS={library,garden,stepwell,planetarium};

/* ---- output helpers ---- */
export const toSVG=(polys,U=26,ox=0,oy=0)=>polys.map(({pts,fill,alpha})=>{const f=alpha<1?` fill-opacity="${alpha}"`:` stroke="${fill}" stroke-width=".6" stroke-linejoin="round"`;
  return`<path d="M${pts.map(p=>(p[0]*U+ox).toFixed(1)+' '+(p[1]*U+oy).toFixed(1)).join('L')}Z" fill="${fill}"${f}/>`}).join('');
export function toCanvas(ctx,polys,U=26,ox=0,oy=0){for(const{pts,fill,alpha}of polys){ctx.globalAlpha=alpha;ctx.fillStyle=ctx.strokeStyle=fill;ctx.lineWidth=.6;ctx.beginPath();pts.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](p[0]*U+ox,p[1]*U+oy));ctx.closePath();ctx.fill();if(alpha===1)ctx.stroke()}ctx.globalAlpha=1}
