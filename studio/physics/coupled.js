import {system,phys,presets} from './mechanics.js';
const K=[8,3,14],C=[.002,.001,.005],M=[...phys.m,phys.supportMass];
// Preserve the rig indices. No load may be applied at the three excluded slots.
export const limits=Array.from({length:20},(_,i)=>[15,16,19].includes(i)?0:[4,5,6].includes(i)?120:12);
export const examples={
 shared:{supply:1200,forces:[3,3,4,3,110,12,32,2,0,6,5,6,10,4,3,0,0,3,2,0]},
 palate:{supply:0,forces:limits.map((_,k)=>k===12?12:0)},
 open:{supply:300,forces:limits.map((_,k)=>k===5?100:0)},
 zero:{supply:0,forces:limits.map(()=>0)},
};
export const dot=(v,q)=>{let x=0;for(let i=0;i<23;i++)x+=v[i]*q[i];return x};
export function solver({F,eig},{forces,supply,elastic=1},link=1){
 if(forces.length!==20||!limits.every((v,k)=>Number.isFinite(forces[k])&&forces[k]>=0&&forces[k]<=v)||!(elastic>=.75&&elastic<=2))throw Error('장력 또는 탄성 범위 초과');
 // Split three inputs once between the local lever and distributed paths.
 const local=system({...presets.touch,supply,lca:.9*forces[4],pca:.9*forces[5],ia:.9*forces[6]});
 const G=eig.map((_,j)=>forces.reduce((s,f,k)=>s+F[k][j]*f*.001*([4,5,6].includes(k)?.1:1),0));
 const A=new Float64Array(3),V=A.slice(),R=A.slice();
 return (t,y,out,s)=>{
  const clock=t;t=Math.max(0,Math.min(t,.30-t));local(t,y.subarray(0,12),out,s);
  const q=y.subarray(12,35),v=y.subarray(35);
  for(let i=0;i<3;i++){
   A[i]=dot(F[20+i],q); V[i]=dot(F[20+i],v); R[i]=0;
   for(let r=i;r<=i+3;r+=3){
    const f=link*(K[i]*(y[r]-A[i])+C[i]*(y[r+6]-V[i]));
    out[6+r]-=f/M[i];R[i]+=f*.5;
   }
  }
  const ramp=t>=.025?1:.5-.5*Math.cos(Math.PI*t/.025);
  for(let j=0;j<23;j++){
   out[12+j]=v[j];
   out[35+j]=ramp*G[j]+F[20][j]*R[0]+F[21][j]*R[1]+F[22][j]*R[2]-elastic*eig[j]*q[j]-(55+.0003*eig[j])*v[j];
  }
  if(s)Object.assign(s,{t:clock,modes:Array.from(q),ports:Array.from(A),reaction:Array.from(R)});
 };
}
export function run(data,p,rate=80000,link=1){
 const f=solver(data,p,link),series=[],dt=1/rate;
 const [y,a,b,c,d,z]=Array.from({length:6},()=>new Float64Array(58));
 for(let i=0;i<=rate*.40;i++){
  const t=i*dt,s=i%(rate/10000)===0?{}:null;
  f(t,y,a,s);
  if(s){
   if(!y.every(Number.isFinite)||s.x.slice(0,6).some(x=>Math.abs(x)>.02))throw Error('계산 범위 초과');
   series.push(s);
  }
  for(let j=0;j<58;j++)z[j]=y[j]+dt/2*a[j];
  f(t+dt/2,z,b);
  // midpoint c uses the second midpoint state
  for(let j=0;j<58;j++)z[j]=y[j]+dt/2*b[j];
  f(t+dt/2,z,c);
  for(let j=0;j<58;j++)z[j]=y[j]+dt*c[j];
  f(t+dt,z,d);
  for(let j=0;j<58;j++)y[j]+=dt*(a[j]+2*b[j]+2*c[j]+d[j])/6;
 }
 return series;
}
export function point(o,i,q){return o.v[i].map((x,k)=>x+dot(o.m[i][k],q))}
export function nodes(data,q){
 const a=data.phi,d=new Float64Array(a.length/23);
 for(let i=0,l=0;i<d.length;i++){
  let t=0;for(let j=0;j<23;j++)t+=a[l++]*q[j];
  d[i]=t/data.scale;
 }
 return d;
}
export function deform(o,d,xyz){
 const {nodes:n,w,xyz:v}=o;
 for(let i=0,j=0;i<v.length;i+=3,j+=4){
  const a=n[j]*3,b=n[j+1]*3,c=n[j+2]*3,e=n[j+3]*3;
  for(let k=0;k<3;k++)xyz[i+k]=v[i+k]+(k?1:Math.sign(v[i]))*(d[a+k]*w[j]+d[b+k]*w[j+1]+d[c+k]*w[j+2]+d[e+k]*w[j+3]);
 }
}
