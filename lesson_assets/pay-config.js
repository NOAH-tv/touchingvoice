// Only the public widget key is returned by the private approval service.
window.TV_PAY = {
  confirmUrl: 'https://script.google.com/macros/s/AKfycbw38Dp_xJK98u-fcvYX9l0Ezi7mqf-YQ2WlagWVg3fHtCmLgWsudSjaAz4xMIgDRSzC/exec',
  contact: { phone: '010-9947-3682', email: 'lubere12@naver.com' },
  coaches: ['김수종', '방건주', '최전설'],
  products: {
    lead4: {
      name: '대표 1:1 레슨',
      teacher: '천우경 대표',
      detail: '1:1 레슨 4회 · 회당 50분 · 결제일부터 3개월',
      price: 550000
    },
    coach4: {
      name: '코치 1:1 레슨',
      teacher: '김수종·방건주·최전설 코치 중 선택',
      detail: '1:1 레슨 4회 · 회당 50분 · 결제일부터 3개월',
      price: 330000
    },
    teach1: {                   // open: false면 '선생님 연수' 탭에서 개인 결제를 숨기고 문의만 받음 (모집 마감 때도 사용)
      open: false,
      name: '선생님 목소리 연수 (개인 참여)',
      teacher: '터칭보이스 교원 연수',
      detail: '4시간 대면 실습 · 비학점 자율연수 · 이수확인서 발급',
      price: 50000
    },
    cert2: {
      name: '발성심리지도사 2급 과정',
      teacher: '터칭보이스 발성심리지도사 과정',
      detail: '16주(4개월) · 온라인 강의 + 실습 과제',
      price: 2000000
    }
  }
};

window.TV_PAY.orderName = function (pid, coach) {
  var p = window.TV_PAY.products[pid];
  if (!p) return '';
  if (pid === 'lead4') return '대표 1:1 레슨 4회 (천우경)';
  if (pid === 'coach4') return '코치 1:1 레슨 4회 (' + (coach || '코치') + ')';
  return p.name;
};

window.TV_PAY.won = function (n) {
  return Number(n).toLocaleString('ko-KR') + '원';
};

window.TV_PAY.service = async function(body) {
  const url=window.TV_PAY.confirmUrl;
  if(!url)throw Error('수강 결제 연결을 준비하고 있습니다.');
  const resp=await fetch(url,{method:body?'POST':'GET',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
    headers:body?{'Content-Type':'text/plain;charset=utf-8'}:{},body:body?JSON.stringify(body):undefined,
    signal:AbortSignal.timeout(body?.action==='confirm'?60000:20000)});
  if(!resp.ok)throw Error('승인 서버 응답을 확인할 수 없습니다.');
  return resp.json();
};
