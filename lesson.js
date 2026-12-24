let detectPitch;
const $=id=>document.getElementById(id);
const panel=$('lessonPanel'),toggle=$('lessonToggle'),status=$('lessonStatus'),video=$('lessonVideo');
let selected=null,stream,ctx,source,timer,epoch=0,take,opening=false,ready=false;
function show(open){
  panel.hidden=!open;
  toggle.setAttribute('aria-expanded',String(open));
  if(!open)toggle.focus();
}
function note(s){status.textContent=s;}
function update(){
  const active=!!stream,busy=!!take;
  const rtc=!!document.body.dataset.call;
  toggle.disabled=rtc||(!ready&&!active&&!busy);
  document.body.toggleAttribute('data-meet',active||busy||opening);
  if(rtc)show(false);
  toggle.classList.toggle('live',active);
  toggle.classList.toggle('recording',busy);
  toggle.textContent=busy?(take.stopping?'저장 중':'● 녹화 중'):active?'● Meet 연결됨':'Meet 레슨';
  $('lessonConnect').hidden=active;$('lessonConnect').disabled=opening||!$('lessonAnalyze').checked||busy;
  $('lessonAnalyze').disabled=active||opening;
  $('lessonLive').hidden=!active;
  $('lessonConsent').disabled=busy||!selected?.student;
  $('lessonMic').disabled=busy||!selected?.student;
  $('lessonRecord').disabled=!selected?.student||!$('lessonConsent').checked||busy;
  $('lessonRecord').hidden=busy;$('lessonSave').hidden=!busy;
  $('lessonSave').disabled=!!take?.stopping||!take?.recorder;
  $('lessonDisconnect').disabled=busy;
  $('studioStudent').disabled=busy||rtc;$('studioBack').disabled=busy||rtc;
  if($('studioNewStudent'))$('studioNewStudent').disabled=busy||rtc;
  $('lessonWho').textContent=selected?.student?'저장 대상 · '+selected.student.name:'자유 사용에서는 모니터링만 가능합니다. 녹화하려면 먼저 학생을 선택해 주세요.';
}
window.addEventListener('tv:call-change',update);
toggle.onclick=()=>{if(panel.hidden)window.dispatchEvent(new Event('tv:close-live'));show(panel.hidden);};
$('lessonClose').onclick=()=>show(false);
$('lessonAnalyze').onchange=$('lessonConsent').onchange=update;
$('lessonJoin').onsubmit=e=>{
  e.preventDefault();
  const match=$('lessonCode').value.trim().match(/^(?:https:\/\/meet\.google\.com\/)?([a-z]{3}-[a-z]{4}-[a-z]{3})(?:\?[^#\s]*)?$/i);
  if(!match){note('Meet 회의 코드 또는 meet.google.com 링크를 확인해 주세요.');return;}
  window.open('https://meet.google.com/'+match[1].toLowerCase(),'_blank','noopener,noreferrer');
};
const tracksOff=s=>s?.getTracks().forEach(t=>t.stop());
function disconnect(){
  epoch++;opening=false;
  if(take)stopTake();
  clearInterval(timer);tracksOff(stream);stream=null;video.srcObject=null;
  ctx?.close().catch(()=>{});ctx=source=null;
  $('lessonAnalyze').checked=$('lessonConsent').checked=$('lessonMic').checked=false;
  $('lessonPitch').textContent=$('lessonDb').textContent='—';
  update();
}
function meter(){
  const analyser=ctx.createAnalyser();analyser.fftSize=4096;analyser.smoothingTimeConstant=0;
  source.connect(analyser);
  const wave=new Float32Array(4096),spectrum=new Float32Array(2048);
  const canvas=$('lessonWave'),g=canvas.getContext('2d');
  timer=setInterval(()=>{
    if(!stream||document.hidden)return;
    analyser.getFloatTimeDomainData(wave);
    const {f0,clarity,rms}=detectPitch(wave,ctx.sampleRate,{pitchCeiling:1600});
    const db=20*Math.log10(Math.max(rms,1e-6));
    $('lessonPitch').textContent=f0&&clarity>=.7&&db>=-48?Math.round(f0)+' Hz':'—';
    $('lessonDb').textContent=db>-90?db.toFixed(1)+' dBFS':'—';
    g.clearRect(0,0,640,100);g.strokeStyle='#c6a3ff';g.lineWidth=2;g.beginPath();
    for(let x=0;x<640;x++)g.lineTo(x,50-47*wave[Math.floor(x*6.4)]);
    g.stroke();
    const frame=document.querySelector('#studioMount iframe');
    if(['studio','training'].includes(frame?.contentDocument?.body?.dataset.tab)){
      analyser.getFloatFrequencyData(spectrum);
      frame.contentWindow.postMessage({type:'tv:lesson-wave',wave,spectrum,rate:ctx.sampleRate},location.origin);
    }
  },50);
}
$('lessonConnect').onclick=async()=>{
  if(document.body.dataset.call||!ready||opening||stream||!$('lessonAnalyze').checked)return;
  if(!navigator.mediaDevices?.getDisplayMedia){note('데스크톱 Chrome에서 열어 주세요.');return;}
  opening=true;update();const ticket=++epoch;
  try{
    const result=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',frameRate:{ideal:24,max:30}},audio:{suppressLocalAudioPlayback:false},selfBrowserSurface:'exclude',surfaceSwitching:'exclude',systemAudio:'exclude',monitorTypeSurfaces:'exclude'});
    if(ticket!==epoch){tracksOff(result);return;}
    stream=result;
    if(stream.getVideoTracks()[0]?.getSettings().displaySurface!=='browser'||!stream.getAudioTracks().length)throw Error('Chrome 탭에서 Meet을 선택하고 탭 오디오 공유를 켜 주세요.');
    for(const t of stream.getTracks())t.addEventListener('ended',()=>{if(ticket===epoch){disconnect();note('탭 공유가 종료되었습니다.');}},{once:true});
    ({detectPitch}=await import('./studio/src/audio.js?v=response-20261117'));
    if(ticket!==epoch)return;
    ctx=new AudioContext({sampleRate:48000});await ctx.resume();
    if(ticket!==epoch)return;
    source=ctx.createMediaStreamSource(stream);video.srcObject=stream;meter();
    note('공유 중입니다. 미리보기에서 Meet 탭이 맞는지 확인해 주세요.');
  }catch(e){if(ticket===epoch){disconnect();note(e.name==='NotAllowedError'?'공유하지 않았습니다. Chrome의 화면 공유 권한을 확인해 주세요.':e.message);}}
  finally{if(ticket===epoch){opening=false;update();}}
};
$('lessonDisconnect').onclick=()=>{disconnect();note('모니터링을 마쳤습니다.');};
function release(r){
  tracksOff(r.mic);r.micSource?.disconnect();r.mix?.disconnect();tracksOff(r.mix?.stream);
  if(r.mix)try{r.source.disconnect(r.mix);}catch{}
  if(take===r){take=null;$('lessonConsent').checked=false;update();}
}
function stopTake(){
  const r=take;if(!r||r.stopping)return;
  r.stopping=true;update();note('녹화 파일을 저장하고 있습니다. 이 창을 닫지 마세요.');
  if(r.recorder?.state==='recording')r.recorder.stop();
  tracksOff(r.mic);
}
$('lessonSave').onclick=stopTake;
$('lessonRecord').onclick=async()=>{
  if(!ready||!stream||take||!selected?.student||!$('lessonConsent').checked)return;
  if(!globalThis.MediaRecorder?.isTypeSupported('video/webm;codecs=vp8,opus'))return note('Chrome에서 WebM 녹화를 사용할 수 있는지 확인해 주세요.');
  const r=take={ticket:epoch,source,queue:Promise.resolve(),size:0,pending:0,chunks:[]};
  const mic=$('lessonMic').checked;
  const filename='TouchingVoice-'+new Date().toISOString().replace(/[:.]/g,'-')+'.webm';
  update();
  try{
    if(window.showSaveFilePicker){
      const dest=await window.showSaveFilePicker({suggestedName:filename,types:[{description:'WebM',accept:{'video/webm':['.webm']}}]});
      if(r.ticket!==epoch||r.stopping){release(r);return;}
      r.writer=await dest.createWritable();
    }
    if(r.ticket!==epoch||r.stopping){await r.writer?.abort();release(r);return;}
    if(mic)r.mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true},video:false});
    if(r.ticket!==epoch||r.stopping){await r.writer?.abort();release(r);return;}
    r.mix=ctx.createMediaStreamDestination();source.connect(r.mix);
    if(r.mic){r.micSource=ctx.createMediaStreamSource(r.mic);r.micSource.connect(r.mix);}
    const input=new MediaStream([...stream.getVideoTracks(),...r.mix.stream.getAudioTracks()]);
    const rec=r.recorder=new MediaRecorder(input,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:900000,audioBitsPerSecond:96000});
    rec.ondataavailable=({data})=>{
      if(!data.size||r.failure)return;
      r.pending+=data.size;r.size+=data.size;
      if(r.pending>32*1024*1024||r.size>=(r.writer?2048:256)*1024*1024)stopTake();
      r.queue=r.queue.then(async()=>{
        if(r.failure)return;
        if(r.writer)await r.writer.write(data);else r.chunks.push(data);
        r.pending-=data.size;
        if(!r.stopping)note('● 녹화 중 · '+(r.size/1048576).toFixed(1)+' MB');
      }).catch(err=>{r.failure=err;stopTake()});
    };
    rec.onerror=()=>{r.failure=Error('브라우저 녹화가 중단되었습니다.');stopTake()};
    rec.onstop=async()=>{
      try{
        await r.queue;
        if(r.failure)throw r.failure;
        if(!r.size)throw Error('녹화된 데이터가 없습니다.');
        if(r.writer){await r.writer.close();note('기기에 저장했습니다.')}
        else {
          const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(r.chunks,{type:'video/webm'}));
          a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
          note('WebM 다운로드를 요청했습니다. 다운로드 목록에서 확인해 주세요.');
        }
      }catch(e){await r.writer?.abort().catch(()=>{});note('저장 미완료 · '+e.message)}
      finally{release(r)}
    };
    rec.start(2000);note('● 녹화 중 · 종료할 때까지 창을 닫지 마세요.');update();
  }catch(e){await r.writer?.abort().catch(()=>{});release(r);note(e.name==='AbortError'?'녹화를 취소했습니다.':'녹화 시작 실패 · '+e.message);}
};
function reset(){
  ready=false;selected=null;disconnect();show(false);$('lessonCode').value='';note('');
}
window.addEventListener('tv:open-studio',e=>{if(selected?.branchId!==e.detail.branchId||selected?.student?.id!==e.detail.student?.id||e.detail.reload)reset();selected=e.detail;update();});
window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==document.querySelector('#studioMount iframe')?.contentWindow)return;
  if(e.data?.type==='tv:studio-ready'&&e.data.branchId===selected?.branchId&&e.data.studentId===(selected?.student?.id||'')){ready=true;update();}
  if(e.data?.type==='tv:studio-error')reset();
});
window.addEventListener('tv:navigate',e=>{if(e.detail?.page!=='studio')reset();});
window.addEventListener('tv:session',e=>{if(!e.detail)reset();});
for(const event of ['tv:logout','tv:branch-change','pagehide'])window.addEventListener(event,reset);
window.addEventListener('beforeunload',e=>{if(take){e.preventDefault();e.returnValue='';}});
update();
