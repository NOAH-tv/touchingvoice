// SI units. Positive translation is outward on each side.
// Lumped parameters for each side. Input forces are prescribed tensile loads.
export const base={supply:800,pca:12,lca:52,ia:20,stiff:1,damp:1,couple:1,right:1,contact:1,rest:.75,outlet:120,lever:1};
export const ranges={supply:[0,1600,10],pca:[0,180,1],lca:[0,180,1],ia:[0,120,1],stiff:[.6,2,.05],damp:[.5,2,.05],couple:[0,2,.05],right:[.6,1.5,.05],contact:[.5,3,.05],rest:[.2,1.6,.05],outlet:[0,600,10],lever:[.5,1.5,.05]};
export const presets={
 touch:{...base,supply:600,lca:77,damp:.75},phonate:base,open:{...base,supply:300,pca:125,lca:5,ia:0},
 closed:{...base,supply:320,lca:135,ia:45,pca:0},
 free:{...base,supply:0,pca:0,lca:0,ia:0},
 asym:{...base,right:1.4}
};
export const phys={L:.014,rho:1.2,Rin:180000,m:[.000125,.000025],k:[80,8],c:[.02,.02],kc:25,d:[.0025,.0005],supportMass:.001,supportK:65,supportD:.29,arm:[.005,.004,.003],lever:.010};
export function validate(p){
 for(const [k,[min,max]] of Object.entries(ranges))if(!Number.isFinite(p[k])||p[k]<min-1e-9||p[k]>max+1e-9)throw Error('입력 범위 확인 · '+k);
}
export function axial(p){
 const [a,b,c]=phys.arm;
 const torque=(p.pca*a-p.lca*b-p.ia*c)*.001;
 return torque/(phys.lever*p.lever);
}
export function flow(ps,lo,hi,Rout){
 const {L,rho,Rin}=phys;
 const gap=Math.max(0,Math.min(lo,hi)),area=gap*L;
 const r=Rin+Rout;
 const q=area>0&&ps>0?2*ps/(r+Math.sqrt(r*r+2*rho*ps/(area*area))):0;
 const sub=ps-Rin*q,above=Rout*q;
 const inner=lo>0?sub-(sub-above)*(gap/lo)**2:above;
 return {q,sub,above,inner};
}
// State [left lower, left upper, left base, right lower, right upper,
// right base, corresponding six velocities]. Each base receives the
// equal and opposite tissue reactions as well as its external torque.
export function system(p){
 validate(p);
 const h=p.rest*.001;
 const {L,m,d,k,c,kc,supportK,supportMass,supportD}=phys;
 const kk=k.map(x=>x*p.stiff),cc=c.map(x=>x*p.damp);
 const active=axial(p),outlet=p.outlet*1000;
 const sine=t=>t>=.025?1:.5-.5*Math.cos(Math.PI*t/.025);
 function evalAt(t,y,out,s){
  const low=h+y[0]+y[3],high=h+y[1]+y[4],ramp=sine(t),load=ramp*active;
  const ps=p.supply*sine(Math.max(0,t-.032));
  const {q,sub,above,inner}=flow(ps,low,high,outlet);
  // Separate projected inferior inlet strip remains exposed during closure.
  const edge=.00042;
  const lower=L*(edge*sub+(d[0]-edge)*inner),upper=L*d[1]*above;
  const K=3*p.contact*p.right/(1+p.right);
  const n1=K*kk[0]*Math.max(0,-low),n2=K*kk[1]*Math.max(0,-high);
  for(let j=0;j<6;j++)out[j]=y[j+6];
  for(let j=0;j<=3;j+=3){
   const a=j?p.right:1;
   const f1=-a*kk[0]*(y[j]-y[j+2])-cc[0]*(y[j+6]-y[j+8]);
   const f2=-a*kk[1]*(y[j+1]-y[j+2])-cc[1]*(y[j+7]-y[j+8]);
   const link=kc*p.couple*(y[j+1]-y[j]);
   out[j+6]=(lower+f1+link+n1)/m[0];
   out[j+7]=(upper+f2-link+n2)/m[1];
   out[j+8]=(load-supportK*y[j+2]-supportD*y[j+8]-f1-f2)/supportMass;
   if(s){
    const side=j?'R':'L';
    Object.assign(s,{['elastic'+side]:-a*kk[0]*(y[j]-y[j+2]),['loss'+side]:-cc[0]*(y[j+6]-y[j+8]),['link'+side]:link,['transfer'+side]:f1+f2});
   }
  }
  if(s)Object.assign(s,{t,ramp,ps,low,high,q,sub,above,inner,lower,upper,n1,n2,load,x:Array.from(y)});
 }
 return evalAt;
}
export function run(p,seconds=.24,rate=80000,output=10000){
 if(!Number.isInteger(rate/output)||rate<40000||seconds<=0||seconds>1)throw Error('계산 간격 확인');
 const evalAt=system(p),n=Math.round(rate*seconds),stride=rate/output,dt=1/rate;
 const [y,a,b,c,d,z]=Array.from({length:6},()=>new Float64Array(12)),series=[];
 for(let i=0;i<=n;i++){
  const t=i*dt,s=i%stride===0?{}:null;
  evalAt(t,y,a,s);
  if(s){if(!Object.values(s).flat().every(Number.isFinite)||s.x.slice(0,6).some(x=>Math.abs(x)>.02))throw Error('모형의 수치 범위를 벗어났습니다. 입력을 줄여 주세요.');series.push(s)}
  if(i===n)break;
  for(let j=0;j<12;j++)z[j]=y[j]+dt/2*a[j];
  evalAt(t+dt/2,z,b);
  for(let j=0;j<12;j++)z[j]=y[j]+dt/2*b[j];
  evalAt(t+dt/2,z,c);
  for(let j=0;j<12;j++)z[j]=y[j]+dt*c[j];
  evalAt(t+dt,z,d);
  for(let j=0;j<12;j++)y[j]+=dt*(a[j]+2*b[j]+2*c[j]+d[j])/6;
 }
 return series;
}
export function summary(series){
 const a=series.slice(-Math.round(series.length/3));
 const max=k=>Math.max(...a.map(o=>o[k])),min=k=>Math.min(...a.map(o=>o[k]));
 return {low:min('low'),high:max('low'),peak:max('n1'),upper:max('n2'),q:a.reduce((s,f)=>s+f.q,0)/a.length,frac:a.filter(o=>o.n1>0).length/a.length,events:a.slice(1).filter((s,i)=>s.n1>0&&!a[i].n1).length};
}
