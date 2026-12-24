/* 터칭보이스 학교·기관 구매 설정 (institution.html · pay-success.html · pay-fail.html 공통)
 *
 * 가격은 모두 부가가치세 포함 금액입니다.
 * 가격을 바꾸면 결제 승인 서버(Apps Script '토스 수강 결제 승인')의 ORG_ITEMS도 같이 바꿔야 결제가 승인됩니다.
 *
 * s2b.status   'pending' = 등록 진행 중 / 'quote' = 등록 완료, 견적요청으로 주문(S2B 2.0 이관 기간) / 'ready' = 아래 물품번호를 행정실 화면에 표시
 * docs         사업자등록증·통장 사본 파일 주소(같은 저장소 안 경로). 비어 있으면 '이메일로 요청' 버튼이 대신 나옵니다.
 *              사업자등록증은 대표자 생년월일 등 개인정보를 가린 사본을 올려 주세요.
 */
window.TV_ORG = {
  items: {
    app1y: {
      name: '터칭보이스 앱 기관 이용권',
      spec: '1인 1년 이용 (결제일부터 1년)',
      unitLabel: '명',
      price: 66000,               // 교사·기관 할인가, 1인 1년 (공급가액 60,000원 + 부가세 6,000원)
      listPrice: 118800,          // 정가 월 9,900원 × 12개월. 실제로 이 가격에 팔고 있어야 할인 표시를 할 수 있습니다.
      listLabel: '정가 월 9,900원',
      min: 1, max: 3000, step: 1, defaultQty: 30
    },
    teacher: {
      name: '선생님 목소리 연수 (4시간 대면 실습)',
      spec: '호흡·공명·발음 실습과 개인별 발성 점검 · 1회 최대 20명',
      unitLabel: '명',
      price: 50000,               // 1인 (부가세 포함)
      min: 10, max: 200, step: 1, defaultQty: 20,
      onsite: true,
      perVisit: 20                // 20명마다 1회 방문 (출장비 계산용)
    },
    train99: {                    // 추가 구성 (코드 이름은 서버와 맞추려고 그대로 둡니다)
      name: '발성훈련 집중 연수',
      spec: '소그룹 발성 실습 3시간 · 코치 동행 · 참가자별 발성 점검 (최대 20명)',
      unitLabel: '회',
      price: 990000,
      min: 1, max: 10, step: 1, defaultQty: 1,
      onsite: true
    },
    glesson: {
      name: '기관 단체 레슨',
      spec: '인원·횟수 확인 후 별도 견적',
      unitLabel: '',
      price: 0,
      consult: true
    }
  },
  /* 카드 결제 승인 서버 (수강 결제 lesson.html과 같은 Apps Script '토스 수강 결제 승인').
   * 서버의 ORG_ITEMS · ORG_REGIONS 표가 위 가격·인원·아래 출장비와 같아야 결제가 승인됩니다.
   * 결제 공개 키는 서버가 알려 줍니다. 비워 두면 행정실 화면에서 카드 결제를 숨깁니다.
   * 계좌이체·세금계산서 신청은 서버와 상관없이 메일로 받습니다. */
  serviceUrl: 'https://script.google.com/macros/s/AKfycbw38Dp_xJK98u-fcvYX9l0Ezi7mqf-YQ2WlagWVg3fHtCmLgWsudSjaAz4xMIgDRSzC/exec',
  contact: { phone: '010-9947-3682', email: 'lubere12@naver.com' },

  /* 결제 금액에 들어가는 품목 순서 (견적서 줄 순서) */
  paidOrder: ['app1y', 'teacher', 'train99'],

  /* 지역 출장비: 강사가 찾아가는 품목(onsite)에만, 방문 1회마다 붙습니다(강사 1명 기준).
   * 특강과 집중 연수를 같은 날 하면 방문 1회로 셉니다(둘 중 많은 횟수 기준). 금액은 부가세 포함.
   * 산정 근거: 공무원 여비 규정 별표 2 제2호 — 왕복 운임(KTX 일반실·항공 실비) + 일비 25,000 + 식비 25,000(1일),
   * 1박 지역은 숙박비 상한(광역시 80,000, 그 밖 70,000)과 둘째 날 일비·식비를 더함. 출발지는 진부(오대산)역.
   *   B 대전   : 진부↔청량리 20,300×2 + 서울↔대전 21,400×2 + 50,000            = 133,400 → 132,000
   *   C 동대구 : 진부↔청량리 20,300×2 + 서울↔동대구 39,000×2 + 50,000          = 168,600 → 165,000
   *   D 부산   : 진부↔청량리 20,300×2 + 서울↔부산 54,400×2 + 100,000 + 80,000  = 329,400 → 330,000 (1박)
   *   E 제주   : 진부↔청량리 20,300×2 + 김포↔제주 약 98,200×2 + 100,000 + 70,000 = 407,000 → 407,000 (1박)
   * (부가세가 딱 떨어지게 11,000원 단위로 맞춤. 2026년 12월 운임 기준) */
  travel: {
    basis: '출장비는 공무원 여비 규정(별표 2 제2호)에 따라 왕복 교통비(KTX 일반실·항공 실비)에 일비·식비를 더하고, 1박이 필요한 지역은 숙박비를 더해 산정했습니다(강사 1명 기준).',
    zones: {
      A: { label: '강원·수도권', fee: 0 },
      B: { label: '충청권', fee: 132000 },
      C: { label: '대구·경북·전북', fee: 165000 },
      D: { label: '부산·울산·경남·광주·전남', fee: 330000 },
      E: { label: '제주', fee: 407000 }
    },
    regions: [
      { id: 'gw', name: '강원', zone: 'A' }, { id: 'se', name: '서울', zone: 'A' }, { id: 'gg', name: '경기', zone: 'A' }, { id: 'ic', name: '인천', zone: 'A' },
      { id: 'cb', name: '충북', zone: 'B' }, { id: 'cn', name: '충남', zone: 'B' }, { id: 'dj', name: '대전', zone: 'B' }, { id: 'sj', name: '세종', zone: 'B' },
      { id: 'gb', name: '경북', zone: 'C' }, { id: 'dg', name: '대구', zone: 'C' }, { id: 'jb', name: '전북', zone: 'C' },
      { id: 'gn', name: '경남', zone: 'D' }, { id: 'bs', name: '부산', zone: 'D' }, { id: 'us', name: '울산', zone: 'D' }, { id: 'gj', name: '광주', zone: 'D' }, { id: 'jn', name: '전남', zone: 'D' },
      { id: 'jj', name: '제주', zone: 'E' }
    ]
  },

  orgTypes: [
    { id: 'school', label: '초·중·고등학교' },
    { id: 'edu', label: '교육청·교육지원청' },
    { id: 'gov', label: '지자체·공공기관' },
    { id: 'safety', label: '소방·경찰' },
    { id: 'etc', label: '기타 기관' }
  ],
  purposes: [
    { id: 'voice', label: '교원·직원 목소리 건강 관리' },
    { id: 'stress', label: '감정노동·직무 스트레스 예방' },
    { id: 'speech', label: '말하기·전달력 역량 강화' },
    { id: 'class', label: '수업 교구(발성·음성 분석 앱) 활용' }
  ],
  /* 품의 초안의 '예산 과목' 후보. 기관마다 이름이 달라 예시로만 보여 줍니다. */
  budgets: {
    school: ['교직원 연수비(교원 역량 강화)', '교원학습공동체 운영비', '교육활동 보호 관련 사업비', '수업 운영·교수학습 지원비'],
    edu: ['교원 직무연수 운영비', '교육활동 보호(교권 보호) 사업비', '교직원 복지·건강 관리 사업비'],
    gov: ['직원 교육훈련비', '감정노동 직원 보호(직무 스트레스 예방) 사업비', '직원 복지·건강 관리 사업비'],
    safety: ['직원 교육훈련비', '심리 안정·직무 스트레스 관리 사업비', '직원 복지·건강 관리 사업비'],
    etc: ['직원 교육훈련비', '직원 복지·건강 관리 사업비']
  },
  contractDefault: '수의계약(1인 견적)',
  /* 1인 견적 수의계약 한도: 추정가격(부가세 제외 공급가액) 2천만원 이하 (지방계약법 시행령 제30조) */
  oneQuoteLimit: 20000000,
  contractOver: '행정실 확인 필요 (공급가액 2천만원 초과로 1인 견적 수의계약 불가)',
  payMethodText: '카드(법인·구매카드) 결제, 계좌이체(전자세금계산서 발행) 또는 S2B 학교장터 견적요청',
  s2b: {
    status: 'quote',            // 2026-12-24 등록 승인. 물품번호가 나오면 'ready'
    vendor: '터칭보이스', bizNo: '649-36-01593',
    items: { app1y: '', teacher: '', train99: '', trip: '' }  // S2B 물품번호
  },
  docs: {
    bizCert: 'inst_assets/docs/biz-cert.pdf',   // 생년월일·원본 확인 바코드를 가린 그림 PDF (2026-07-27 발급본)
    bankbook: 'inst_assets/docs/bankbook.pdf'   // 통장 첫 장, 인감·서명란 가림
  },
  bank: { name: '기업은행', number: '274-103965-04-014', holder: '터칭보이스 천우경' },
  quoteValidDays: 30
};
