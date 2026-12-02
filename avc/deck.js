/* 새 장표 공통: data-b="n" 요소가 n단계에서 나타난다(키노트 빌드처럼).
   혼자 열면 → · 스페이스 · PageDown 다음, ← · PageUp 이전. 발표.html 안에서는 발표.html이 postMessage로 단계를 묻는다.
   ?still = 모두 보이기(캡처용) · ?end = 마지막 단계부터(뒤로 왔을 때) · ?step=n = n단계(확인용) */
(()=>{const Q=new URLSearchParams(location.search),B=[...document.querySelectorAll("[data-b]")],MAX=B.reduce((m,e)=>Math.max(m,+e.dataset.b),0);
let step=Q.has("still")||Q.has("end")?MAX:Math.min(+Q.get("step")||0,MAX);
/* 12/3 노아 "클리커 한 번에 하나씩, 소리도 그 순서에": 장표가 window.SND={단계:"audio/파일"}을 두면 그 단계에 들어올 때 자동 재생(다른 단계로 가면 멈춤) */
let SA=null;function snd(){if(SA){SA.pause();SA=null}const f=window.SND&&window.SND[step];if(f){SA=new Audio(f);SA.play().catch(()=>{})}}
function render(){B.forEach(e=>e.classList.toggle("in",step>=+e.dataset.b));document.body.dataset.step=step;if(window.onStep)window.onStep(step)}
function go(d){const n=step+d;if(n<0||n>MAX)return false;step=n;render();snd();return true}
window.deckGo=go;
addEventListener("message",e=>{const m=e.data;if(!m||m.tv!=="step")return;const ok=go(m.d);e.source&&e.source.postMessage({tv:"stepped",ok,d:m.d},"*")});
const inFrame=window.parent!==window;
/* 발표.html 안에서는 화면 아무 곳이나 마우스로 눌러도 다음(단추·링크·입력칸·data-click 은 제외) */
if(inFrame)addEventListener("click",e=>{if(e.target.closest("button,a,input,textarea,select,label,[data-click]"))return;parent.postMessage({tv:"key",key:"PageDown",code:"PageDown"},"*")});
const NAV=[" ","Enter","ArrowRight","ArrowLeft","ArrowUp","ArrowDown","PageUp","PageDown"];
addEventListener("keydown",e=>{if(inFrame){if(NAV.includes(e.key))e.preventDefault();parent.postMessage({tv:"key",key:e.key,code:e.code},"*");return}
 if(["ArrowRight","PageDown"," ","Enter"].includes(e.key)){e.preventDefault();go(1)}else if(["ArrowLeft","PageUp"].includes(e.key)){e.preventDefault();go(-1)}});
render()})();
