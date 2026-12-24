import {run} from './coupled.js';
self.onmessage=({data:{m,p,id}})=>{
 try{
  const a=run(m,p).map(({t,modes,ports,low,q,sub,n1,ramp})=>({t,modes,x:ports[0],low,q,sub,n1,ramp}));
  self.postMessage({id,a});
 }catch(e){self.postMessage({id,error:e.message})}
};
