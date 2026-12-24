// Only explicit registration data is eligible. Never guess from a name or pitch.
export function studentPreset(student){
  const raw=student?.gender ?? student?.sex ?? student?.['성별'];
  const key=typeof raw==='string'?raw.trim().toLowerCase():'';
  if(['female','f','여성','여자','여'].includes(key))return 'female';
  if(['male','m','남성','남자','남'].includes(key))return 'male';
  return '';
}

const key=(uid,s)=>'tv:studio:preset:'+JSON.stringify([uid,s.branchId,s.id]);
export function storedPreset(uid,s){
 if(!uid||!s?.branchId||!s.id)return '';
 try{return studentPreset({gender:localStorage.getItem(key(uid,s))})}catch{return ''}
}
export function savePreset(uid,s,v){
 if(!uid||!s?.branchId||!s.id)return;
 if(['male','female'].includes(v))localStorage.setItem(key(uid,s),v);else localStorage.removeItem(key(uid,s))
}
