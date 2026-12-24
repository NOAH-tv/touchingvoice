const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Pitch estimate using a downsampled YIN difference function.
 * Intended as a stable visual driver for a single voice, not clinical analysis.
 */
function detectPitch(waveform, sampleRate, { pitchFloor = 55, pitchCeiling = 1200 } = {}) {
  if (!waveform?.length || !Number.isFinite(sampleRate) || sampleRate < 8000) return { f0: 0, clarity: 0, rms: 0 };
  let sum = 0, mean = 0;
  for (let i = 0; i < waveform.length; i++) {
    if (!Number.isFinite(waveform[i])) return { f0: 0, clarity: 0, rms: 0 };
    mean += waveform[i];
  }
  mean /= waveform.length;
  for (let i = 0; i < waveform.length; i++) sum += (waveform[i] - mean) ** 2;
  const rms = Math.sqrt(sum / waveform.length);
  if (rms < 0.0005) return { f0: 0, clarity: 0, rms };
  const stride = Math.max(1, Math.floor(sampleRate / 12000));
  const sr = sampleRate / stride;
  const samples = new Float32Array(Math.floor(waveform.length / stride));
  for (let i = 0; i < samples.length; i++) {
    let avg = 0;
    for (let j = 0; j < stride; j++) avg += waveform[i * stride + j] - mean;
    samples[i] = avg / stride;
  }
  const minLag = Math.max(2, Math.floor(sr / pitchCeiling));
  const maxLag = Math.min(Math.ceil(sr / pitchFloor), Math.floor(samples.length / 2));
  if (maxLag <= minLag) return { f0: 0, clarity: 0, rms };
  const window = samples.length - maxLag;
  const diff = new Float32Array(maxLag + 1);
  let running = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let d = 0;
    for (let i = 0; i < window; i++) d += (samples[i] - samples[i + lag]) ** 2;
    running += d;
    diff[lag] = running > 0 ? d * lag / running : 1;
  }
  let chosen = -1;
  for (let lag = minLag; lag < maxLag; lag++) {
    if (diff[lag] < 0.15) {
      while (lag + 1 <= maxLag && diff[lag + 1] < diff[lag]) lag++;
      chosen = lag;
      break;
    }
  }
  if (chosen < 0) {
    let best = 1;
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (diff[lag] < best) { best = diff[lag]; chosen = lag; }
    }
    if (best > 0.3) return { f0: 0, clarity: clamp(1 - best, 0, 1), rms };
  }
  if (chosen < 0) return { f0: 0, clarity: 0, rms };
  let adjusted = chosen;
  if (chosen > 1 && chosen < maxLag) {
    const left = diff[chosen - 1], center = diff[chosen], right = diff[chosen + 1];
    const divisor = 2 * (2 * center - left - right);
    if (Math.abs(divisor) > 1e-12) adjusted += clamp((right - left) / divisor, -0.5, 0.5);
  }
  return { f0: sr / adjusted, clarity: clamp(1 - diff[chosen], 0, 1), rms };
}


// SI units internally. Fant (1960) via Fitch (1994), Table 3, cm², 5 mm per section.
const vowels={
 a:[2.6,1.6,1.3,1,4,2.6,1.6,1,.7,.7,.7,1,1.3,1.6,2,2.6,2.6,1.6,3.2,4,5,6.5,8,8,8,8,8,8,8,8,6.5,5,5,5,5],
 i:[3.2,2.6,2,2,8,8,10.5,10.5,10.5,10.5,10.5,10.5,10.5,10.5,10.5,8,8,6.5,4,2.6,1.3,.7,.7,.7,.7,.7,.7,.7,1,1.3,1.6,3.2,4,4],
 u:[2.6,2.6,2,2,10.5,10.5,10.5,8,8,5,3.2,1.6,1.3,1,1,1,1.6,2,1.3,1.6,2,2,2,2.6,3.2,5,6.5,8,10.5,13,13,13,13,10.5,5,2,.3,.3,.7,.7]
};
const FS=70000, SR=FS/2, rho=1.16, c=350, Z0=rho*c;
const initial={tp:50,tvp:70,p:800,f:145,port:0,vowel:'a',gain:1,flex:true};
function geometry(o){
 // 8.9512% is the full change in paired TP vertex-centroid spacing in this rig.
 // This single-width proxy and axial weighting have no subject-specific calibration.
 const g=vowels[o.vowel].map((a,i)=>a*(1-.08951184*o.gain*o.tp/100*Math.exp(-.5*((i-7)/3)**2)));
 if(o.region){
   const [x,w,delta]=o.region;
   return g.map((a,i)=>a*(1+delta*Math.exp(-.5*((i-x)/w)**2)))
 }
 return g;
}
function tube(areas,loss){
 const Y=areas.map(a=>a*1e-4/Z0), n=Y.length, r=new Float64Array(n), l=new Float64Array(n);
 const k=Y.map((y,i)=>i?(Y[i-1]-y)/(Y[i-1]+y):0);
 let radiation=0;
 return {Y,r,l,step(input,split=-1,pressure=0){
   const out=r[n-1];
   // One-pole, passive, inverting end reflection. U = Y(p+ - p-).
   radiation=.62*radiation-.37*out;
   let incident=input;
   for(let j=1;j<n;j++){
     const a=r[j-1],b=l[j],delta=k[j]*(a-b);
     r[j-1]=loss*incident;
     l[j-1]=loss*(j===split?pressure-a:b+delta);
     incident=j===split?pressure-b:a+delta;
   }
   r[n-1]=loss*incident;l[n-1]=loss*radiation;
   return Y[n-1]*(out-radiation);
 }};
}
function simulate(o,seconds,impulse=false){
 const area=geometry(o),oral=tube(area,.998),nose=tube([2,2.2,2.5,3,3.6,4.1,4.4,4.8,5,5.2,5,4.8,4.7,4.4,4,3.7,3.5,3.2,3,2.7,2.5,2.2,1.8,1.5,1.4],.995);
 // Oral node, nasal node and parallel acoustic paths between them.
 const j=17, ya=oral.Y[j-1],yb=oral.Y[j],zo=1/(ya+yb),zn=1/nose.Y[0],zg=1/oral.Y[0];
 // One effective diaphragm based on Dang et al., Tables I-II. Backward Euler.
 const S=8.77e-4,M=.00295/(S*S),R=.06196/(S*S),K=23.8*(1+(o.flex?o.tvp/100:0))/(S*S);
 const ym=1/(M*FS+R+K/FS),ap=o.port*1e-4;
 const mp=ap?rho*.012/ap:0,yp=ap?1/(mp*FS+8*Math.PI*1.85e-5*.012/(ap*ap)):0;
 const count=Math.round(seconds*FS),samples=new Float32Array(count);
 const from=Math.floor(count*.2),to=from+Math.round(Math.floor(count*.7*o.f/FS)*FS/o.f);
 let membrane=0,displaced=0,port=0,last=0,mean=0,points=0,phase=0;
 for(let t=0;t<count;t++){
   const back=oral.l[0];
   const flow=t===0?.0001:0;
   const po=2*zo*(ya*oral.r[j-1]+yb*oral.l[j]),pn=2*nose.l[0];
   const h=ym*(M*FS*membrane-K*displaced),q=yp*mp*FS*port;
   const dp=(po-pn-(zo+zn)*(h+q))/(1+(zo+zn)*(ym+yp));
   membrane=h+ym*dp;displaced+=membrane/FS;port=q+yp*dp;
   const u=membrane+port;
   const x=oral.step(back+zg*flow,j,po-zo*u)+nose.step(nose.l[0]+zn*u);
   samples[t]=(x-last)*FS*rho/(4*Math.PI);last=x;
 }
 // Low pass before 2:1 decimation, with a short fade at each end.
 const signal=new Float32Array(count>>1);
 for(let i=2;i<signal.length-2;i++){
   const t=2*i;
   const y=(samples[t-3]+6*samples[t-2]+15*samples[t-1]+20*samples[t]+15*samples[t+1]+6*samples[t+2]+samples[t+3])/64;
   signal[i]=y*(impulse?1:Math.sin(Math.PI/2*Math.min(1,i/(SR*.045),(signal.length-i)/(SR*.08)))**2);
 }
 return {signal,mean:points?mean*1e6/points:0,area};
}

const muscles=Array.from({length:15},(_,i)=>i);
const RATE=48000,HOP=960,M=muscles.length,CH=2*M;
const bound=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
function snapshot(frames,time,edits){
 let depth=0,air=0;
 const j=bound(Math.floor(time*50),0,frames.length-1),f=frames[j],values=new Float32Array(f.pose);
 for(const e of edits)if(time>=e.lo&&time<e.hi){
  if(e.id===M){depth=e.val;continue}
  if(e.id===M+1){air=e.val;continue}
  if(e.side!=='R')values[2*e.id]=e.val??f.pose[2*e.id];
  if(e.side!=='L')values[2*e.id+1]=e.val??f.pose[2*e.id+1];
 }
 return {f,values,depth,air}
}
// Illustrative coronal model. Neither the pose coefficients nor this
// dimensionless gap law are human measurements. No tracheal-wall contact.
function contact(v,depth=0,grid=false){
 const m=k=>(v[2*k]+v[2*k+1])*.005;
 const ct=.62*m(0)+.38*m(1),ta=.82*m(2)+.18*m(3),lca=m(4),ia=.6*m(6)+.4*m(7),pca=m(5);
 const closure=.47*ta+.33*lca+.2*ia;
 // Direction only. Canine TA stimulation vs elongation (PMID 7598853).
 const boundary=bound(.5+.43*ta-.39*ct);
 const carry=(depth/100)*closure*(.55+.55*boundary);
 const thick=.32+.36*ta-.14*ct;
 const nx=grid?48:12,nz=grid?24:8,phases=grid?24:12;
 let total=0,lower=0,peak=0;
 const cells=grid?new Float32Array(nx*nz):null;
 for(let k=0;k<phases;k++){
  let sum=0;
  for(let z=0;z<nz;z++){
   const y=(z+.5)/nz,delayed=Math.cos(2*Math.PI*k/phases-(1-y)*1.05);
   const contour=Math.abs(y-.38)**2/(thick**2)*.41;
   const extra=carry*Math.max(0,(y-.33)*1.55);
   for(let j=0;j<nx;j++){
    const x=(j+.5)/nx,belly=4*x*(1-x);
    const apposition=.64*ta*belly+.27*lca+.27*ia*x*x+.12*lca*x+.065*m(7)*x;
    const gap=.49+.06*ct+.24*pca+contour+.085*x-apposition-.24*delayed-extra*(.4+.46*belly);
    if(gap<=0){sum++;if(y>.5)lower++;if(cells)cells[z*nx+j]+=1/phases}
   }
  }
  total+=sum;peak=Math.max(sum,peak)
 }
 return {area:total/(nx*nz*phases),lower:lower/(nx*nz*phases),peak:peak/(nx*nz),boundary,carry,cells,nx,nz}
}
function gesture(h,v,s,q){return [.06+.69*h+.12*v,.08+.55*h+.18*s,.15+.49*v+.21*(1-h),.11+.38*v+.22*h,
   .09+.40*q+.19*v,.08+.33*(1-q)+.08*(1-v),.10+.32*q+.16*v,.08+.22*v+.16*s,
   .12+.27*s+.09*h,.11+.27*v+.09*(1-s),.11+.23*v+.13*s,.12+.16*v+.16*s,.09+.22*v+.11*(1-h),.28+.36*q+.09*v,.10+.19*v+.08*s]}

// Input audio, acoustic track and the audition buffer stay in a dedicated local worker.
function analyse(x,progress=()=>{}){
 const frames=[],window=2400;
 for(let off=0;off<x.length;off+=HOP){
  const left=Math.max(0,Math.min(off+HOP/2-window/2,x.length-window));
  const data=x.subarray(left,left+window);
  const res=detectPitch(data,RATE,{pitchFloor:65,pitchCeiling:1050});
  let power=0,edge=0,peak=0;
  for(let i=off;i<Math.min(off+HOP,x.length);i++){
   const v=x[i];power+=v*v;peak=Math.max(peak,Math.abs(v));edge+=(v-(x[i-1]||0))**2;
  }
  const db=Math.max(-120,10*Math.log10(power/Math.min(HOP,x.length-off)));
  const f0=res.clarity>=.72&&db>-66&&res.f0>=65&&res.f0<=1050?res.f0:0;
  frames.push({f0,db,clarity:res.clarity,bright:bound(Math.sqrt(edge/(power+1e-12))*5),peak});
  if(frames.length%250===0)progress(off/x.length)
 }
 // Relative cues drive illustrative gestures. No inversion to EMG is attempted.
 const voiced=frames.filter(f=>f.f0),median=voiced.map(f=>f.f0).sort((a,b)=>a-b)[voiced.length>>1]||160;
 const top=voiced.map(f=>f.db).sort((a,b)=>b-a)[Math.floor(voiced.length*.05)]||-12;
 const prev=new Float32Array(M);
 for(const f of frames){
  const h=bound(.47+Math.log2((f.f0||median)/median)*.65),v=bound((f.db-top+34)/35),s=f.bright,q=f.clarity;
  const targets=gesture(h,v,s,q);
  f.pose=new Float32Array(CH);
  for(let i=0;i<M;i++){
   prev[i]+=.4*((f.f0?targets[i]*100:0)-prev[i]);
   f.pose[2*i]=f.pose[2*i+1]=prev[i]<.1?0:prev[i];
  }
 }
 return frames;
}
function fft(r,im,inv=false){
 const n=r.length;
 for(let i=1,j=0;i<n;i++){
  let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;
  if(i<j){let a=r[j];r[j]=r[i];r[i]=a;a=im[j];im[j]=im[i];im[i]=a}
 }
 for(let len=2;len<=n;len*=2){
  const theta=(inv?2:-2)*Math.PI/len,c=Math.cos(theta),s=Math.sin(theta);
  for(let i=0;i<n;i+=len){
   let a=1,b=0;
   for(let j=i;j<i+len/2;j++){
    const k=j+len/2,t=r[k]*a-im[k]*b,u=r[k]*b+im[k]*a;
    r[k]=r[j]-t;im[k]=im[j]-u;r[j]+=t;im[j]+=u;
    const aa=a*c-b*s;b=a*s+b*c;a=aa
   }
  }
 }
 if(inv)for(let i=0;i<n;i++){r[i]/=n;im[i]/=n}
}
const N=2048,WIN=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(i*2*Math.PI/N)),banks={};
function bank(vowel){
 if(banks[vowel])return banks[vowel];
 // A fixed pair of transfer functions per tract control. Weight their dB
 // differences by the signed movement rather than imprinting a synthetic vowel.
 const options={...initial,vowel,port:.12,tp:0,tvp:0};
 function response(id){
  const o={...options};
  if(id===9)o.tp=100;
  if(id===13)o.port=0;
  if(id===14)o.tvp=100;
  const region={8:[3,1.7,.17],10:[12,2.6,-.20],11:[17,2.2,-.19],12:[19,3,-.14]}[id];
  if(region)o.region=region;
  const x=simulate(o,.057,true).signal,r=new Float64Array(N),im=new Float64Array(N);
  r.set(x);fft(r,im);
  return Float64Array.from({length:N/2+1},(_,i)=>{
   const k=Math.min(N/2,Math.round(i*RATE/SR));
   return 10*Math.log10(1e-13+r[k]**2+im[k]**2)
  })
 }
 const base=response(-1);
 const curves=muscles.map((_,id)=>{
  const resp=id>=8?response(id):null;
  return Float64Array.from(base,(_,k)=>{
   const f=k*RATE/N,tilt=f/(f+1600),band=(fc,w)=>Math.exp(-.5*((f-fc)/w)**2);
   if(resp)return bound(resp[k]-base[k],-10,10)*bound((6500-f)/1600);
   return [1.5*tilt,.8*tilt,4*band(380,360)-1.3*tilt,4.8*tilt,8*tilt,-10*tilt-1.6,1.5+4*tilt,5*band(2450,1150)][id]
  })
 });
 return banks[vowel]=curves
}
function difference(frame,values){
 const d=new Float32Array(M);
 for(let i=0;i<M;i++)d[i]=(values[i*2]+values[i*2+1]-frame.pose[2*i]-frame.pose[2*i+1])/200;
 return d
}
function pitchShift(x,frames,changes){
 // TD-PSOLA. Source epochs follow the original periodicity. Unvoiced spans
 // are left alone. A short fade on each side prevents phase discontinuities.
 const out=x.slice();
 let i=0;
 while(i<frames.length){
  if(!frames[i].f0||Math.abs(changes[i].semi)<.008){i++;continue}
  const start=i;
  while(i<frames.length&&frames[i].f0&&Math.abs(changes[i].semi)>=.008)i++;
  const lo=start*HOP,hi=Math.min(x.length,i*HOP);
  if(hi-lo<3*HOP)continue;
  const marks=[],sum=new Float32Array(hi-lo),weight=new Float32Array(hi-lo);
  let p=lo,period=RATE/frames[start].f0;
  for(let a=lo;a<Math.min(hi,lo+period);a++)if(Math.abs(x[a])>Math.abs(x[p]))p=a;
  while(p<hi){
   const f=frames[Math.floor(p/HOP)].f0;period=RATE/f;marks.push(p);
   const guess=p+period;
   let best=Math.round(guess),score=-Infinity;
   for(let k=Math.max(p+1,Math.ceil(guess-period*.12));k<Math.min(hi,guess+period*.12);k++){
    const s=x[k]*Math.sign(x[p])-.35*Math.abs(x[p])*Math.abs(k-guess)/period;
    if(s>score){score=s;best=k}
   }
   p=best;
  }
  let mi=0;
  for(let pos=marks[0];pos<hi;){
   while(mi+1<marks.length&&marks[mi+1]-pos<pos-marks[mi])mi++;
   const center=marks[mi],frame=Math.floor(pos/HOP),width=Math.round(RATE/frames[frame].f0);
   for(let k=-width;k<=width;k++){
    const t=Math.round(pos)+k;if(t<lo||t>=hi||center+k<lo||center+k>=hi)continue;
    const w=.5+.5*Math.cos(Math.PI*k/width);
    sum[t-lo]+=w*x[center+k];weight[t-lo]+=w
   }
   pos+=RATE/(frames[frame].f0*2**(changes[frame].semi/12))
  }
  for(let j=lo;j<hi;j++)if(weight[j-lo]>.1){
   const w=bound(Math.min(j-lo,hi-j)/(RATE*.014));
   out[j]+=w*(sum[j-lo]/weight[j-lo]-x[j])
  }
 }
 return out
}
function render(x,frames,edits,vowel,progress=()=>{}){
 if(!edits.length)return x.slice();
 const curves=bank(vowel);
 const changes=frames.map((f,i)=>{
  const {values,depth,air}=snapshot(frames,Math.min((i+.5)/50,(x.length-1)/RATE),edits);
  const d=difference(f,values);
  const semi=bound(4.2*d[0]+2.6*d[1]-2.2*d[2]+.85*d[3],-5,5);
  const core=d.subarray(0,8).some(v=>Math.abs(v)>1e-6);
  const delta=f.f0&&(core||depth)?contact(values,depth).area-contact(f.pose).area:0;
  return {d,semi,delta,air:air/100,active:f.f0&&(depth||air||d.some(v=>Math.abs(v)>1e-6))}
 });
 const pitched=pitchShift(x,frames,changes),out=new Float32Array(x.length);
 const r=new Float64Array(N),im=new Float64Array(N);let seed=8172;
 for(let center=0;center<x.length+N/2;center+=N/4){
  const off=center-N/2,idx=Math.min(frames.length-1,Math.floor(center/HOP)),f=frames[idx],{active,d,delta,air}=changes[idx];
  if(active){
   im.fill(0);
   const breath=(Math.max(0,d[5])*.16+air*.18)*Math.pow(10,f.db/20);
   for(let j=0;j<N;j++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    r[j]=((pitched[off+j]||0)+breath*(seed/2147483648-1))*WIN[j]
   }
   fft(r,im);
   for(let k=0;k<=N/2;k++){
    let db=bound(32*delta,-6,6)*k/(k+75);for(let j=0;j<M;j++)db+=curves[j][k]*d[j];
    const amp=Math.pow(10,bound(db,-12,10)/20);
    r[k]*=amp;im[k]*=amp;
    if(k&&k<N/2){r[N-k]*=amp;im[N-k]*=amp}
   }
   fft(r,im,true)
  }
  for(let j=Math.max(0,-off);j<Math.min(N,x.length-off);j++)out[off+j]+=(active?r[j]:x[off+j]*WIN[j])*WIN[j]/1.5;
  if(center%(N*80)===0)progress(Math.min(.99,center/x.length))
 }
 // Hard protection of unedited samples, fade at region/voicing boundaries.
 for(let i=0;i<changes.length;){
  if(!changes[i].active){out.set(x.subarray(i*HOP,(i+1)*HOP),i*HOP);i++;continue}
  const lo=i*HOP;while(i<changes.length&&changes[i].active)i++;
  const hi=Math.min(x.length,i*HOP);
  for(let j=lo;j<hi;j++){
   const a=bound(Math.min(j-lo,hi-1-j)/384);
   const y=out[j],ab=Math.abs(y);
   const safe=ab<.94?y:Math.sign(y)*(.94+.06*Math.tanh((ab-.94)/.06));
   out[j]=x[j]+(safe-x[j])*a
  }
 }
 return out
}


let x,frames;
self.onmessage=({data:{id,pcm,edits,vowel}})=>{
 try{
  const progress=value=>self.postMessage({id,value});
  if(pcm){x=pcm;frames=analyse(x,progress);self.postMessage({id,frames});return}
  const out=render(x,frames,edits,vowel,t=>progress(t*.6));
  const after=analyse(out,t=>progress(.6+t*.4));
  self.postMessage({id,out,after},[out.buffer]);
 }catch{self.postMessage({id,error:true})}
};
