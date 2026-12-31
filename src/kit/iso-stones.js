/* Polyhedron swarm and six stone types. Paint with glassSprite() from iso-glass.js, like everything in iso-kit.js. */
import {hull,ring,prism,solid,mentor,rng,PAL} from './iso-kit.js';
import {RAMP} from './iso-glass-ramp.js';
export const STONE={basalt:'#4A5278',basaltB:'#6D78A8',basaltC:'#383F63',sand1:'#F0B27A',sand2:'#D97F56',sand3:'#F7D49C',sand4:'#B9604F',marble:'#FBEDEF',shell:'#8D7C86',crystal:'#A263F2',pyrite:'#D8B03A',obsidian:'#241C38',halite:'#F6B8CC',amber:'#F08A1E'};
Object.assign(RAMP,{[STONE.basalt]:['#A3AEDC','#252A4C'],[STONE.basaltB]:['#CBD4F7','#3D4676'],[STONE.basaltC]:['#8590C2','#191D38'],[STONE.sand1]:['#FFD9A8','#DB7F55'],[STONE.sand2]:['#F7AE84','#A94A48'],[STONE.sand3]:['#FFF0CC','#E9A673'],[STONE.sand4]:['#E39478','#7E3547'],
  [STONE.marble]:['#FFFFFF','#DDB9D2'],[STONE.shell]:['#C9B8BC','#57485E'],[STONE.crystal]:['#F0D6FF','#5A22C9'],[STONE.pyrite]:['#FFF7B0','#8A6412'],[STONE.obsidian]:['#7F6BC4','#0B0716'],[STONE.halite]:['#FFF4F8','#C9688F'],[STONE.amber]:['#FFE08A','#9C2F0B']});
/* ---- the swarm: polyhedra that gain faces as the count grows tenfold ---- */
export const SWARM={tetra:{faces:4,from:1,c:PAL.seed},cube:{faces:6,from:100,c:'#FF8F3F'},octa:{faces:8,from:1e3,c:PAL.blossom},deca:{faces:10,from:1e4,c:PAL.cobalt},dodeca:{faces:12,from:1e5,c:PAL.water},icosa:{faces:20,from:1e6,c:PAL.leafB}};
RAMP[SWARM.cube.c]=['#FFD3A0','#F2573F'];
export const swarmKind=count=>Object.keys(SWARM).filter(k=>count>=SWARM[k].from).pop()||'tetra';
const DECA=(()=>{const h=Math.tan(Math.PI/10)**2*1.15;return[[0,0,1.15],[0,0,-1.15],...Array.from({length:10},(_,i)=>[Math.cos(i*Math.PI/5+.25),Math.sin(i*Math.PI/5+.25),i%2?-h:h])]})();
const FIT={tetra:1.2,cube:1.02,octa:1.12,deca:1,dodeca:.98,icosa:1.02},LOW={tetra:.333,cube:.577,octa:1,deca:1.15,dodeca:.93,icosa:.93};
/* r is about half its width in tiles; it rests just above the ground */
export function polyhedron(kind='tetra',r=.26,c=SWARM[kind].c,z=.06){
  const q=r*FIT[kind],up=z+q*LOW[kind],s=kind==='deca'?hull(DECA.map(p=>[p[0]*q,p[1]*q,p[2]*q+up]),c):solid(kind,q,c,up);
  return Object.assign([s],{op:.98});
}
/* a mentor is one big solid inside a tilted gold ring, so it never reads as part of the swarm */
export function ringedMentor(kind,r=.62){
  const M=mentor(kind,r),n=30,z0=r*(kind==='cube'?.7:.95)+.1,half=front=>Array.from({length:n},(_,i)=>i).filter(i=>{const t=(i+.5)/n*2*Math.PI;return(Math.cos(t)+Math.sin(t)>0)===front}).map(i=>{
    const T=(q,g,dz)=>[q*Math.cos(g),q*Math.sin(g),z0+.3*q*Math.sin(g-.7)+dz],a=i/n*2*Math.PI,b=(i+1)/n*2*Math.PI;return hull([a,b].flatMap(g=>[T(r*1.5,g,0),T(r*1.72,g,0),T(r*1.5,g,.05),T(r*1.72,g,.05)]),PAL.seed,{even:true})});
  return Object.assign([...half(false),...M,...half(true)],{ordered:true,op:.96});
}
/* ---- stones, about two tiles wide at size 1 ---- */
const scale=(S,k,o)=>Object.assign(S.map(s=>({...s,F:s.F.map(f=>({...f,p:f.p.map(p=>p.map(v=>v*k))}))})),{ordered:true,op:.94,...o});
const byDepth=S=>S.sort((a,b)=>a.d-b.d);
export const basalt=(k=1,sd=1)=>{const r=rng(sd*71+3),S=[],q=.36;for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){if(Math.abs(i+j)>2)continue;const x=(i+j/2)*q*1.732,y=j*q*1.5,d=Math.hypot(x,y);
  if(d>1.15&&r()<.35)continue;S.push({...prism(6,q*.93,q*.93,0,Math.max(.25,1.75-d*.95+r()*.45),[STONE.basalt,STONE.basaltB,STONE.basaltC][(i*2+j*3+20)%3],{rot:Math.PI/6,x,y,tex:'grit'}),d:x+y})}return scale(byDepth(S),k)};
export const sandstone=(k=1,sd=1)=>{const r=rng(sd*53+9),C=[STONE.sand2,STONE.sand1,STONE.sand4,STONE.sand3,STONE.sand2,STONE.sand1],S=[];let z=0;
  [1.2,1.3,1.05,1.12,.8,.6].forEach((R,i)=>{const h=.16+r()*.17,x=(r()-.5)*.16,y=(r()-.5)*.16,n=9,a=r(),pts=[0,1].flatMap(t=>Array.from({length:n},(_,j)=>{const g=a+j*2*Math.PI/n,q=R*(.9+.16*Math.sin(j*2.4+i));return[x+q*Math.cos(g),y+q*Math.sin(g),z+t*h]}));S.push(hull(pts,C[i],{tex:'grit'}));z+=h});return scale(S,k,{})};
export const marble=(k=1)=>{const cut=(x0,y0,x1,y1,z0,z1,c)=>[z0,z1].flatMap(z=>[[x0+c,y0],[x1-c,y0],[x1,y0+c],[x1,y1-c],[x1-c,y1],[x0+c,y1],[x0,y1-c],[x0,y0+c]].map(([x,y])=>[x,y,z]));
  return scale([hull(cut(-1.1,-1.1,.6,.6,0,1.6,.26),STONE.marble,{tex:'veins'}),hull(cut(.2,.62,1.05,1.3,0,.7,.16),STONE.marble,{tex:'veins'})],k,{op:.97})};
export const geode=(k=1)=>{const n=[.62,.62,.48],R=1.25,c=[0,0,1.02],u=[.707,-.707,0],w=[-.339,-.339,.877],d0=.3,at=(a,b,d)=>[0,1,2].map(i=>c[i]+u[i]*a+w[i]*b+n[i]*d),P=[],S=[],r=rng(12);
  for(let i=0;i<60;i++){const z=1-2*(i+.5)/60,a=i*2.4,q=Math.sqrt(1-z*z),p=[q*Math.cos(a),q*Math.sin(a),z],D=p[0]*n[0]+p[1]*n[1]+p[2]*n[2];if(D<.16&&i%2)P.push(p.map((v,j)=>Math.max(0,c[j]+v*R*(.94+r()*.1)*(j===2?.95:1))).map((v,j)=>j===2?v:c[j]+p[j]*R*(.95+(i%5)*.02)))}
  const rim=(q,d,wob=0)=>Array.from({length:12},(_,i)=>{const a=i*Math.PI/6,z=q*(1+wob*Math.sin(i*2.7));return at(z*Math.cos(a),z*Math.sin(a)*.93,d)});
  S.push(hull([...P,...rim(R*.95,d0,.04)],STONE.shell,{tex:'speck'}));
  const face=(q,d,c,o)=>({F:[{n,p:rim(q,d,.05)}],c,...o});S.push(face(R*.8,d0,PAL.white),face(R*.72,d0,STONE.crystal,{tex:'grit'}));
  const T=[];for(let i=0;i<26;i++){const a=i*2.4,q=Math.sqrt((i+.5)/26)*R*.62,x=q*Math.cos(a),y=q*Math.sin(a)*.93,h=.28+r()*.38,s=.13+r()*.05,lx=-x*.25+(r()-.5)*.2,ly=.16-y*.2;
    T.push({...hull([...Array.from({length:5},(_,j)=>at(x+s*Math.cos(j*1.2566),y+s*Math.sin(j*1.2566),d0)),at(x+lx,y+ly,d0+h)],i%5===2?PAL.blossom:STONE.crystal),d:-y})}
  return scale([...S,...byDepth(T)],k,{op:.97})};
export const pyrite=(k=1)=>{const C=(x,y,z,s,a)=>hull([...ring(4,s*.707,z,a+Math.PI/4,x,y),...ring(4,s*.707,z+s,a+Math.PI/4,x,y)],STONE.pyrite,{});
  return scale([C(-.35,-.35,0,1.35,0),C(-.45,-.5,1.35,.62,.5),C(.75,-.55,0,.8,.35),C(-.6,.75,0,.72,-.3),C(.62,.5,0,.95,.12),C(.78,.38,.95,.42,.6),C(.15,1.2,0,.4,.5)],k,{})};
export const obsidian=(k=1)=>{const S=[],A=[[-.5,-.45,.62,2.1,-.1,-.15],[.35,-.6,.5,1.45,.35,-.25],[-.65,.4,.5,1.3,-.3,.3],[.3,.25,.6,1.75,.15,.1],[.95,.1,.34,.75,.35,0],[.05,.95,.36,.85,0,.35]];
  A.forEach(([x,y,q,h,tx,ty],i)=>{const n=5,a=i*1.1+.3,B=Array.from({length:n},(_,j)=>[x+q*Math.cos(a+j*1.2566),y+q*Math.sin(a+j*1.2566),0]),M=Array.from({length:n},(_,j)=>[x+tx*.6+q*.82*Math.cos(a+j*1.2566),y+ty*.6+q*.82*Math.sin(a+j*1.2566),h*(.5+(j%2)*.16)]);
    S.push({...hull([...B,...M,[x+tx,y+ty,h]],STONE.obsidian,{tex:'gloss'}),d:x+y})});return scale(byDepth(S),k,{op:.97})};
/* rock salt: clear pink cubes growing out of one another, all square to the ground */
export const halite=(k=1)=>{const B=(x,y,z,s)=>hull([x,x+s].flatMap(a=>[y,y+s].flatMap(b=>[z,z+s].map(c=>[a,b,c]))),STONE.halite,{});
  return scale([B(-1.15,-1.05,0,1.3),B(-1.05,-.85,1.3,.62),B(.15,-1.1,0,.8),B(-.95,.25,0,.85),B(.15,.05,0,1),B(.35,.2,1,.45),B(1.15,.35,0,.42),B(.3,1.05,0,.5)],k,{op:.9})};
/* amber: one smooth faceted drop, standing up, with smaller beads around it */
export const amber=(k=1)=>{const drop=(x,y,R,h)=>hull([[.55,0],[1,.22],[.92,.5],[.5,.82]].flatMap(([q,t],i)=>ring(9,R*q,h*t,i*.35,x,y)).concat([[x,y,h]]),STONE.amber,{tex:'gloss'});
  return scale([drop(-.7,-.75,.5,.8),drop(-.05,-.05,1.02,2.1),drop(.95,-.45,.4,.6),drop(-.6,.95,.42,.65),drop(.75,.75,.34,.5)],k,{op:.93})};
export const STONES={basalt,sandstone,marble,geode,pyrite,obsidian,halite,amber};
export const stoneHeight={basalt:2.1,sandstone:1.45,marble:1.55,geode:2.3,pyrite:2,obsidian:2.1,halite:1.95,amber:2.1};
