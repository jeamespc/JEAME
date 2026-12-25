/* JEAME sketch person: a rig made of Cem's own strokes, not a skeleton with a skin.
   Line 1: head loop > nape > back > back leg > loops back up through the crotch. Line 2: shoulder curl > chest cup > back shoulder > arm > back over itself.
   Line 3: front leg, down and back up. Line 4: front arm, only when it reaches. Gaps are left open on purpose.
   Arms are noodles: a fixed length and one soft curve that can bend anywhere; slack sags like a relaxed arm.
   Legs are straight by default, with a thigh, a knee that only bends forward and a shin. nd (0..1) turns them into noodles too: for dancing, or a touch of it on a lively move.
   Every point hangs on a soft spring, so lines drag, overshoot and tangle. Same time in = same drawing out.
   Pose (f = forward, u = up): x, hip, lean, hs hip shift, hx/hy/ha head, sw shoulder width, cup chest depth, fa front arm 0..1, fh/bh hands from the shoulder, ff/fb feet, kf/kb leg ripple, wf/wb arm ripple, grip 1 = the front hand holds on to something, leg = length of the noodle leg (hip is 292 high, so more = floppier), arc = spine curl (1 normal, 0 straight, for lying down). paint option floor = lowest point a line may reach, for sloping ground */
(function(g){
const H=(a,b)=>{let n=Math.sin(a*127.1+b*311.7)*43758.5453;return n-Math.floor(n)};
const N=(x,s)=>{const i=Math.floor(x),f=x-i,k=f*f*(3-2*f);return (H(i,s)*(1-k)+H(i+1,s)*k)*2-1};
const REST={x:0,hip:292,lean:0,hs:0,hx:0,hy:0,ha:0,sw:98,cup:112,fa:0,fh:[30,-60],bh:[6,-196],ff:[40,0],fb:[-34,0],kf:0,kb:0,wf:0,wb:0,grip:0,leg:344,arc:1,nd:0};
const L=(a,b,k)=>Array.isArray(a)?a.map((v,i)=>v+(b[i]-v)*k):a+(b-a)*k;
/* noodle from a to b with length len. side 1 = bows back/down (arms), -1 = bows forward (legs). sag = pull of gravity on the slack, wave = extra ripple.
   Returns at(k): the point k (0..1) along the limb */
const noodle=(a,b,len,side,sag,wave)=>{const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.max(1,Math.hypot(dx,dy)),sl=Math.max(0,1-d/len);
 let px=dy/d*side,py=-dx/d*side-sag*sl;const m=Math.hypot(px,py)||1;px/=m;py/=m;
 const pt=(k,h)=>{const w=h*Math.sin(Math.PI*k)+wave*Math.sin(6.2832*k);return[a[0]+dx*k+px*w,a[1]+dy*k+py*w]};
 let lo=0,hi=len*.6;for(let i=0;i<9;i++){const h=(lo+hi)/2;let q=a,l=0;for(let j=1;j<=8;j++){const c=pt(j/8,h);l+=Math.hypot(c[0]-q[0],c[1]-q[1]);q=c}l<len?lo=h:hi=h}
 return k=>pt(k,lo)};
/* a real leg from hip a to foot b: thigh, knee, shin. Nearly at full length it simply stands straight */
const BONE=296,bone=(a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.max(1,Math.hypot(dx,dy)),s=Math.max(0,Math.min(1,(BONE-d)/22)),h=d<BONE?Math.sqrt(BONE*BONE-d*d)/2*s*s*(3-2*s):0,K=[a[0]+dx*.5-dy/d*h,a[1]+dy*.5+dx/d*h];
 return k=>k<.5?[a[0]+(K[0]-a[0])*k*2,a[1]+(K[1]-a[1])*k*2]:[K[0]+(b[0]-K[0])*(k*2-1),K[1]+(b[1]-K[1])*(k*2-1)]};
const legOf=(a,b,p,w)=>{const m=p.nd,s=bone(a,b);if(m<.001)return s;const n=noodle(a,b,p.leg,-1,0,w);return k=>{const u=s(k),v=n(k);return[u[0]+(v[0]-u[0])*m,u[1]+(v[1]-u[1])*m]}};
const E={io:k=>k*k*(3-2*k),out:k=>1-Math.pow(1-k,3),in:k=>k*k,lin:k=>k};
function mix(p,q,k){const o={};for(const n in REST)o[n]=L(p[n]??REST[n],q[n]??REST[n],k);return o}
function at(K,t){if(t<=K[0].t)return mix(K[0],K[0],0);for(let i=1;i<K.length;i++)if(t<K[i].t){const a=K[i-1],b=K[i];return mix(a,b,E[b.e||'io']((t-a.t)/(b.t-a.t)))}const z=K[K.length-1];return mix(z,z,0)}
/* front shoulder: where the reaching arm hangs from, on the curl itself */
function shoulder(p){const a=p.lean,s=p.sw/2-6,u=184;return[p.hs+Math.cos(a)*s+Math.sin(a)*u+a*u*u/520*(p.arc??1),p.hip-Math.sin(a)*s+Math.cos(a)*u]}
/* control points: [f, u, thickness, looseness 0..1] with x already added, forward still positive */
function lines(p,dir){
 const a=p.lean,up=[Math.sin(a),Math.cos(a)],fw=[Math.cos(a),-Math.sin(a)],s=p.sw/2,X=p.x*dir;
 const T=(f,u)=>{const b=a*u*u/520*(p.arc??1);return[p.hs+fw[0]*f+up[0]*u+b,p.hip+fw[1]*f+up[1]*u]},P=(q,w,l,df,du)=>[q[0]+(df||0)+X,q[1]+(du||0),w,l];
 const G=(...q)=>{const r=P(...q);r[4]=p.nd;return r};
 const c=T(-16+p.hx,254+p.hy),q=a*.6+p.ha,R=(f,u,w,l)=>P([c[0]+Math.cos(q)*f+Math.sin(q)*u,c[1]-Math.sin(q)*f+Math.cos(q)*u],w,l);
 const hb=T(-22,-4),hf=T(22,0),lb=legOf(hb,p.fb,p,p.kb),lf=legOf(hf,p.ff,p,p.kf),o=[];
 const B=T(-s,200),h2=[B[0]+p.bh[0],B[1]+p.bh[1]],ab=noodle(B,h2,214,1,1.1,p.wb);
 o.push([R(12,2,1.7,.5),R(25,14,1.1,.5),R(14,35,.95,.55),R(-10,39,1,.55),R(-27,20,1.05,.5),R(-26,-10,1.05,.45),P(T(-s+16,212),1,.4),P(T(-s-2,176),1.15,.4),P(T(-s-8,110),1.2,.5),P(T(-s+10,44),.95,.45),P(hb,1.05,.35,-7),
   G(lb(.17),1.3,.55,-7),G(lb(.34),1.4,.8,-6),G(lb(.5),1.25,1,-5),G(lb(.67),1.15,1,-4),G(lb(.84),1,.7,-4),P(p.fb,1.4,0,-2),G(lb(.8),.8,.8,10),G(lb(.58),.75,1,15,3),G(lb(.36),.8,.9,16,5),G(lb(.16),.8,.6,15),P(T(3,-12),.85,.45),P(T(28,46),.8,.5)]);
 o.push([P(T(s-22,184),1.65,.6),P(T(s-6,186),1.2,.6),P(T(s+3,156),1,.55),P(T(s-2,204-p.cup*.9),1.05,.5),P(T(s-34,203-p.cup),1,.5),P(T(-4,204-p.cup*.82),.95,.45),P(T(-s+18,178),1,.35),P(B,1.25,.35),
   P(ab(.18),1.1,.45),P(ab(.36),1.1,.6),P(ab(.54),1.05,.75),P(ab(.72),.95,.9),P(ab(.88),.95,1),P(h2,1.35,1),P(ab(.8),.75,1,10,3),P(ab(.56),.7,.85,11,1),P(ab(.32),.7,.7,9)]);
 o.push([P(T(46,72),1.45,.5),P(T(43,32),1.15,.45),G(lf(.14),1,.55,8),G(lf(.3),1.2,.8,7),G(lf(.46),1.35,1,5),G(lf(.64),1.15,1,4),G(lf(.82),1,.7,3),P(p.ff,1.45,0),G(lf(.79),.8,.8,-10),G(lf(.58),.75,1,-14,3),G(lf(.36),.8,.9,-14,2),G(lf(.17),.85,.6,-10),P(T(-6,6),.75,.45)]);
 if(p.fa>.02){const k=p.fa,g=1-p.grip,S=shoulder(p),h=[S[0]+p.fh[0]*k,S[1]+p.fh[1]*k],q=noodle(S,h,206*k,1,1.1,p.wf*k);
  o.push([P(S,1.2,.45),P(q(.16),1.05,.5),P(q(.34),1.1,.62),P(q(.52),1.1,.5+.3*g),P(q(.7),1,.4+.5*g),P(q(.86),.95,.35+.6*g),P(h,1.5,g<.5?0:1),P(q(.8),.75,.35+.6*g,-9*k,-4*k),P(q(.56),.7,.5+.3*g,-9*k,6*k),P(q(.3),.7,.6,-6*k,8*k)])}
 return o}
const K=[0,.34,.62,1].map(l=>{if(!l)return[1];const f=5.2-3.3*l,z=.52-.2*l,w=6.283*f,wd=w*Math.sqrt(1-z*z),a=[];let s=0;for(let i=0;i<22;i++){const t=(i+.5)/30,v=Math.exp(-z*w*t)*Math.sin(wd*t);a.push(v);s+=v}return a.map(v=>v/s)});
const kern=l=>l<=0?0:l<.42?1:l<.7?2:3;
/* pose may be a pose or a function of time */
function dabs(pose,t,o){o=o||{};const dir=o.dir||-1,sc=o.scale||1,gy=o.ground||0,dr=Math.floor(t*(o.redraw||8)),D=[],pen=o.pen||14;
 const get=typeof pose==='function'?pose:()=>({...REST,...pose}),now=lines(get(t),dir),past=[];for(let i=0;i<22;i++)past.push(lines(get(t-(i)/30),dir));
 now.forEach((P,li)=>{const Q=P.map((p,j)=>{let k=K[kern(p[3])];if(p[4]<1)k=K[1].map((w,i)=>w*(1-p[4])+(k[i]||0)*p[4]);let f=0,u=0;k.forEach((w,i)=>{const z=past[i][li]&&past[i][li][j]||p;f+=w*z[0];u+=w*z[1]});
   const lo=p[3]*(.3+.7*(p[4]??1));return [f+N(t*1.1+j*.7,li*7+1)*7*lo,Math.max(o.floor??2,u+N(t*.95+j*.6,li*7+4)*6*lo),p[2]]});
  const n=Q.length,pts=[];for(let i=0;i<n-1;i++){const a=Q[Math.max(0,i-1)],b=Q[i],c=Q[i+1],d=Q[Math.min(n-1,i+2)],m=Math.max(2,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/2));
   for(let j=0;j<m;j++){const s=j/m,s2=s*s,s3=s2*s;pts.push([0,1,2].map(k=>.18*(b[k]+(c[k]-b[k])*s)+.82*.5*(2*b[k]+(c[k]-a[k])*s+(2*a[k]-5*b[k]+4*c[k]-d[k])*s2+(3*b[k]-a[k]-3*c[k]+d[k])*s3)))}}pts.push(Q[n-1]);
  const sd=li*17+dr*5.3;pts.forEach(([f,u,w],i)=>{const r=pen*Math.max(.55,w)*(1+.16*N(i/28,li*9+1)+.08*N(i/22,sd+7)+.13*N(i/2.2,sd+11))/2;
   D.push([dir*(f+N(i/20,sd)*1.7)*sc,gy-(u+N(i/23,sd+3)*1.7)*sc,Math.max(1.5,r*sc)])})});
 return D}
function paint(ctx,pose,t,o){ctx.fillStyle=(o&&o.color)||'#1D1D1B';ctx.beginPath();for(const [x,y,r] of dabs(pose,t,o)){ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,6.2832)}ctx.fill()}
/* loose stroll: feet lock to the ground, everything else swings. d = distance walked, S = half a stride, k = 0..1 how much walking */
function stroll(d,S,k){const ph=d/(4*S),foot=q=>{q-=Math.floor(q);if(q<.5)return[S-4*S*q,0];const w=(q-.5)*2;return[-S+2*S*(w*w*(3-2*w)),Math.min(58,16+S*.45)*Math.sin(Math.PI*w)]},a=foot(ph),b=foot(ph+.5),c=Math.cos(ph*6.283),z=Math.sin(ph*6.283),R=REST;
 return{hip:R.hip-k*(3+S*S/580*(1+Math.cos(ph*12.566))*.5+6*Math.abs(z)*Math.abs(c)),nd:.16*k,lean:k*(.06+.035*z),hs:k*6*z,hx:k*7*z,ha:k*.12*c,sw:R.sw-k*16*c,ff:L(R.ff,a,k),fb:L(R.fb,b,k),bh:L(R.bh,[88*c,-172+16*z],k),cup:R.cup+k*12*z,kf:k*30*Math.sin(ph*6.283-.6),kb:-k*30*Math.sin(ph*6.283-.6),wb:k*20*c,leg:R.leg+k*6}}
g.JeamePerson={REST,shoulder,noodle,mix,at,lines,dabs,paint,stroll,E,N};
})(typeof window!=='undefined'?window:globalThis);
