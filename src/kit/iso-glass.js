/* Frosted-glass finish for iso-kit.js. Browser only (uses canvas 2D).
   glassSprite(thing, {U, dpr}) -> {canvas, x, y, w, h}: draw the canvas at (screenX + x, screenY + y), size w * h CSS px.
   Bake each shape once, then reuse it (Pixi: Texture.from(sprite.canvas)). Never call it per frame. */
import {PAL,VIEW,LIGHT,project,shade,mix,sortSolids} from './iso-kit.js';
import {RAMP} from './iso-glass-ramp.js';
export {RAMP};
const ramp=c=>RAMP[c]||[mix(c,'#ffffff',.5),mix(c,'#3C9CC8',.38)];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const rgba=(h,a)=>`rgba(${parseInt(h.slice(1,3),16)},${parseInt(h.slice(3,5),16)},${parseInt(h.slice(5,7),16)},${a})`;
const area=P=>P.reduce((s,p,i)=>{const q=P[(i+1)%P.length];return s+p[0]*q[1]-q[0]*p[1]},0)/2;
let grain;const noise=()=>{if(grain)return grain;const c=document.createElement('canvas');c.width=c.height=160;const x=c.getContext('2d'),d=x.createImageData(160,160);let s=7;
  for(let i=0;i<d.data.length;i+=4){s=(s*16807)%2147483647;const v=s%2?255:20;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=(s>>8)%24}x.putImageData(d,0,0);return grain=c};
const path=(x,P)=>{x.beginPath();P.forEach((p,i)=>x[i?'lineTo':'moveTo'](p[0],p[1]));x.closePath()};

/* surface textures, painted inside a clipped face */
function texture(x,t,P,x0,y0,x1,y1,U,lit,hi,lo){
  const w=x1-x0,h=y1-y0;let s=(Math.abs(Math.round(x0*31+y0*17+w*7))%9973)+11;const r=()=>(s=(s*16807)%2147483647)/2147483647;
  if(t==='speck'||t==='grit'){const n=Math.min(90,w*h/(U*U)*(t==='grit'?70:34));for(let i=0;i<n;i++){x.fillStyle=rgba(r()<.5?hi:lo,.5);const q=U*(t==='grit'?.018:.03)*(.6+r());x.beginPath();x.ellipse(x0+r()*w,y0+r()*h,q*1.3,q,0,0,7);x.fill()}}
  if(t==='veins'){[['#E0588F',.2],['#5F74DC',.09],['#F0A04E',.06],['#E0588F',.05],['#3FB0AA',.12]].forEach(([c,q],k)=>{x.strokeStyle=rgba(c,.6);x.lineWidth=U*q;x.lineCap='round';x.beginPath();
    for(let i=-4;i<=34;i++){const X=i/14*U-U*1.2,Y=(lit?.35:.62)*X+(k*.46-1.75)*U+Math.sin(X/U*3.1+k*1.7)*U*.11;x[i>-4?'lineTo':'moveTo'](X,Y)}x.stroke()})}
  if(t==='gloss'){let g=x.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,'rgba(120,225,255,.5)');g.addColorStop(.22,'rgba(190,120,255,.28)');g.addColorStop(.5,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(255,110,170,.28)');x.fillStyle=g;x.fillRect(x0,y0,w,h);
    x.fillStyle='rgba(255,255,255,.62)';x.beginPath();x.moveTo(x0+w*.2,y0+h*.2);x.quadraticCurveTo(x0+w*.3,y0+h*.5,x0+w*.22,y0+h*.78);x.quadraticCurveTo(x0+w*.42,y0+h*.5,x0+w*.34,y0+h*.12);x.fill()}
}

function drawSolid(x,s,U,tile){
  const [hi,lo]=ramp(s.c),front=s.F.map(f=>({f,P:f.p.map(p=>project(p).map(v=>v*U)),k:f.last?1e9:f.p.reduce((a,p)=>a+dot(p,VIEW),0)/f.p.length})).filter(q=>dot(q.f.n,VIEW)>1e-4).sort((a,b)=>a.k-b.k);
  x.lineJoin='round';
  for(const{f,P}of front){
    const A=Math.sqrt(Math.abs(area(P))),ys=P.map(p=>p[1]),y0=Math.min(...ys),y1=Math.max(...ys),xs=P.map(p=>p[0]),x0=Math.min(...xs),x1=Math.max(...xs),lit=dot(f.n,LIGHT)>.75,S=c=>mix(c,shade(c,f.n),.9);let g;
    if(s.even)g=mix(s.c,lit?hi:lo,lit?.25:.45); else if(tile&&lit)g=s.c; /* ground: one even colour, so neighbours run together */
    else{
      if(tile){ /* ground edge: the gradient runs square to the edge, so it continues into the next tile */
        const[a,,b,t]=P,l=Math.hypot(b[0]-t[0],b[1]-t[1]),n=[-(b[1]-t[1])/l,(b[0]-t[0])/l],d=(a[0]-t[0])*n[0]+(a[1]-t[1])*n[1];g=x.createLinearGradient(t[0],t[1],t[0]+n[0]*d,t[1]+n[1]*d)}
      else g=lit?x.createLinearGradient(x0,y0,x1,y1):x.createLinearGradient(0,y0,0,y1);
      g.addColorStop(0,S(mix(s.c,hi,lit?.95:.6)));g.addColorStop(lit?.6:.5,S(mix(s.c,lo,lit?.1:.35)));g.addColorStop(1,S(mix(s.c,lo,lit?.6:1)))}
    /* the stroke has the face's own fill: it only closes hairline gaps and softens the outer corners */
    path(x,P);x.fillStyle=x.strokeStyle=g;x.lineWidth=tile?.7:Math.min(U*.05,A*.06)+.35;x.fill();x.stroke();
    x.save();path(x,P);x.clip();
    if(s.tex)texture(x,s.tex,P,x0,y0,x1,y1,U,lit,hi,lo);
    if(A>U*1.1&&!lit&&!tile){const w=x1-x0,h=y1-y0;g=x.createLinearGradient(x0,y0,x0+w*.8,y0+h*.6);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.28,'rgba(255,255,255,.2)');g.addColorStop(.62,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(x0,y0,w,h)}
    x.restore();
  }
}
const cache=new WeakMap();
export function glassSprite(thing,{U=26,dpr=3,alpha=thing.op??.88}={}){
  const key=U+'/'+dpr+'/'+alpha,m=cache.get(thing)||cache.set(thing,{}).get(thing);if(m[key])return m[key];
  const S=thing.ordered?thing:sortSolids(thing),P=S.flatMap(s=>s.F.flatMap(f=>f.p.map(project))),pad=3,
    x=Math.floor(Math.min(...P.map(p=>p[0]))*U-pad),y=Math.floor(Math.min(...P.map(p=>p[1]))*U-pad),w=Math.ceil(Math.max(...P.map(p=>p[0]))*U+pad)-x,h=Math.ceil(Math.max(...P.map(p=>p[1]))*U+pad)-y;
  const mk=()=>{const c=document.createElement('canvas');c.width=w*dpr;c.height=h*dpr;return c},canvas=mk(),o=canvas.getContext('2d'),layer=mk(),l=layer.getContext('2d');
  for(const s of S){l.setTransform(1,0,0,1,0,0);l.clearRect(0,0,layer.width,layer.height);
    if(s.flat){l.setTransform(dpr,0,0,dpr,-x*dpr,-y*dpr);const Q=s.F[0].p.map(p=>project(p).map(v=>v*U)),e=Q[Q.length>>1],g=l.createLinearGradient(...Q[0],...e);g.addColorStop(0,'rgba(255,244,190,.95)');g.addColorStop(1,'rgba(255,227,166,.12)');path(l,Q);l.fillStyle=g;l.fill();o.globalAlpha=1}
    else{l.setTransform(dpr,0,0,dpr,-x*dpr,-y*dpr);drawSolid(l,s,U,thing.tile);o.globalAlpha=s.alpha??1}
    o.drawImage(layer,0,0)}
  o.globalAlpha=1;o.globalCompositeOperation='source-atop';o.fillStyle=o.createPattern(noise(),'repeat');o.fillRect(0,0,canvas.width,canvas.height);
  /* the whole shape turns see-through at once, so no inner joins show */
  if(alpha<1){o.globalCompositeOperation='destination-in';o.fillStyle=`rgba(0,0,0,${alpha})`;o.fillRect(0,0,canvas.width,canvas.height)}
  return m[key]={canvas,x,y,w,h};
}
/* soft ellipse on the ground: indigo for shadow, the shape's colour for light passing through it */
export function pool(ctx,sx,sy,r,color,a=.35){const R=r*1.414;ctx.save();ctx.translate(sx,sy);ctx.scale(1,.5);const g=ctx.createRadialGradient(0,0,0,0,0,R);g.addColorStop(0,rgba(color,a));g.addColorStop(.55,rgba(color,a*.6));g.addColorStop(1,rgba(color,0));ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,R,0,7);ctx.fill();ctx.restore()}
export function sea(ctx,w,h){let g=ctx.createLinearGradient(0,0,w*.4,h);g.addColorStop(0,'#0B4A6B');g.addColorStop(.5,'#12777F');g.addColorStop(1,'#14807F');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  [[.1,.15,.6,'#3E6FD6',.4],[.95,.4,.55,'#2FB8AC',.16],[.3,.95,.6,'#0B4A6B',.4]].forEach(([x,y,r,c,a])=>{const R=r*Math.max(w,h);g=ctx.createRadialGradient(x*w,y*h,0,x*w,y*h,R);g.addColorStop(0,rgba(c,a));g.addColorStop(1,rgba(c,0));ctx.fillStyle=g;ctx.fillRect(0,0,w,h)})}
