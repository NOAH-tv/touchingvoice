/* 터칭보이스 수강 결제 설정 (lesson.html · pay-success.html · pay-fail.html 공통)
 *
 * clientKey  토스페이먼츠 '결제위젯 연동 키'의 클라이언트 키.
 *            지금 값은 토스 문서용 공개 테스트 키라서 실제 돈이 나가지 않습니다.
 *            가맹 계약 후 개발자센터 > API 키 > 결제위젯 연동 키에서
 *            test_gck_… 또는 live_gck_… 값으로 바꿔 주세요. (API 개별 연동 키 test_ck_… 는 쓰지 않습니다)
 * confirmUrl 결제 승인용 Google Apps Script 웹 앱 주소(…/exec). 비어 있으면 승인 단계를 건너뛰고
 *            '테스트 화면'으로 안내합니다. 시크릿 키는 여기에 절대 넣지 마세요(Apps Script에만 보관).
 * products   가격을 바꾸면 Apps Script(toss_confirm.gs)의 PRICES도 똑같이 바꿔야 결제 승인이 됩니다.
 */
window.TV_PAY = {
  clientKey: 'test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm',
  confirmUrl: '',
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
