/* 터칭보이스 학교·기관 구매: 금액 계산, 견적 링크, 한글(.hwpx) 서류 만들기
 * 필요: inst_assets/jszip.min.js, inst_assets/org-config.js, lesson_assets/pay-config.js
 */
(function () {
  'use strict';
  var ORG = window.TV_ORG;
  var BIZ = {
    no: '649-36-01593', name: '터칭보이스', ceo: '천우경',
    tel: '010-9947-3682', mail: 'lubere12@naver.com'
  };

  function won(n) { return Number(n).toLocaleString('ko-KR'); }

  /* 부가세 포함 금액 → 공급가액·세액 (세액 = 합계/11 원 미만 버림) */
  function splitVat(total) { var tax = Math.floor(total / 11); return { sup: total - tax, tax: tax }; }

  /* 990000 → '구십구만', 1470000 → '일백사십칠만' (견적서 '일금 …원정' 표기) */
  function korean(n) {
    n = Math.floor(Number(n));
    if (!n) return '영';
    var d = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
    var small = ['', '십', '백', '천'], big = ['', '만', '억', '조'];
    var out = '', g = 0;
    while (n > 0) {
      var chunk = n % 10000, s = '';
      for (var i = 0; i < 4; i++) {
        var digit = Math.floor(chunk / Math.pow(10, i)) % 10;
        if (digit) s = d[digit] + small[i] + s;
      }
      if (s) out = s + big[g] + out;
      n = Math.floor(n / 10000); g++;
    }
    return out;
  }

  /* 받침에 맞는 조사: josa('관리', '을', '를') → '를' */
  function josa(word, withFinal, noFinal) {
    var ch = String(word).trim().slice(-1), code = ch.charCodeAt(0);
    if (code < 0xac00 || code > 0xd7a3) return withFinal + '(' + noFinal + ')';
    return (code - 0xac00) % 28 ? withFinal : noFinal;
  }

  /* 시·도 코드 → { id, name, zone, fee } */
  function region(rg) {
    var r = ORG.travel.regions.filter(function (x) { return x.id === rg; })[0];
    if (!r) return null;
    var z = ORG.travel.zones[r.zone];
    return { id: r.id, name: r.name, zone: z.label, fee: z.fee };
  }

  /* 선택한 품목(+ 기관 소재지) → 견적 줄과 합계 */
  function calc(sel, rg) {
    var lines = [], total = 0, sup = 0, tax = 0, consult = null;
    sel = sel || {};
    ORG.paidOrder.forEach(function (code) {
      var q = Number(sel[code] || 0);
      if (!q) return;
      var it = ORG.items[code], t = it.price * q, v = splitVat(t);
      lines.push({ code: code, name: it.name, spec: it.spec, qty: q, unitLabel: it.unitLabel, unit: it.price, listUnit: it.listPrice || 0, listLabel: it.listLabel || '', total: t, sup: v.sup, tax: v.tax });
      total += t; sup += v.sup; tax += v.tax;
    });
    // 강사 방문 품목이 있으면 지역 출장비 (같은 날 함께 하면 1회)
    var visits = 0, reg = region(rg);
    ORG.paidOrder.forEach(function (code) {
      var it = ORG.items[code], q = Number(sel[code] || 0);
      if (it.onsite && q > 0) visits = Math.max(visits, it.perVisit ? Math.ceil(q / it.perVisit) : q);
    });
    if (visits && reg && reg.fee) {
      var tt = reg.fee * visits, vv = splitVat(tt);
      lines.push({ code: 'trip', name: '출장비 (' + reg.zone + ')', spec: '기관 소재지 ' + reg.name + ' · 방문 ' + visits + '회', qty: visits, unitLabel: '회', unit: reg.fee, listUnit: 0, listLabel: '', total: tt, sup: vv.sup, tax: vv.tax });
      total += tt; sup += vv.sup; tax += vv.tax;
    }
    if (sel.glesson && (sel.glesson.p || sel.glesson.t)) {
      consult = { code: 'glesson', name: ORG.items.glesson.name, spec: (sel.glesson.p ? sel.glesson.p + '명' : '인원 협의') + ' · ' + (sel.glesson.t ? sel.glesson.t + '회' : '횟수 협의') };
    }
    return { lines: lines, consult: consult, total: total, sup: sup, tax: tax, over: sup > ORG.oneQuoteLimit, visits: visits, region: reg, needRegion: visits > 0 && !reg };
  }

  /* 안내 문구 (화면과 품의 초안이 같은 문장을 씁니다) */
  var NOTES = {
    over: '공급가액(부가세 제외)이 2천만원을 넘어 1인 견적 수의계약이 어렵습니다. 2인 이상 견적이나 입찰 등 계약 방법을 행정실과 먼저 확인하세요.',
    student: '학생이 앱을 직접 쓰면 학습지원 소프트웨어에 해당해, 개인정보 보호 기준 확인과 학교운영위원회 심의를 거쳐야 합니다. 교사·직원만 쓰면 해당하지 않습니다.'
  };
  function studentUse(q) { return !!(q.it && q.it.app1y) && q.pu === 'class'; }
  function contractText(q, c) {
    var ctr = q.ctr || ORG.contractDefault;
    return c.over && ctr === ORG.contractDefault ? ORG.contractOver : ctr;
  }

  /* 견적 → 행정실에 보낼 링크 (#q=…, 서버에 아무것도 보내지 않음) */
  function encode(q) {
    var bytes = new TextEncoder().encode(JSON.stringify(q)), bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(s) {
    try {
      s = s.replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      var bin = atob(s), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var q = JSON.parse(new TextDecoder().decode(bytes));
      return q && q.v === 1 ? q : null;
    } catch (e) { return null; }
  }

  function today(d) {
    d = d || new Date();
    return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.';
  }
  function quoteNo() {
    var d = new Date(), z = function (n) { return String(n).padStart(2, '0'); };
    var rnd = Array.from(crypto.getRandomValues(new Uint8Array(2)), function (b) { return b.toString(16).padStart(2, '0'); }).join('').toUpperCase();
    return 'TVQ-' + String(d.getFullYear()).slice(2) + z(d.getMonth() + 1) + z(d.getDate()) + '-' + rnd;
  }
  function addDays(dateStr, n) {
    var m = /^(\d{4})\. (\d{1,2})\. (\d{1,2})\.$/.exec(dateStr || '');
    var d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
    d.setDate(d.getDate() + n);
    return today(d);
  }

  function purposeLabel(q) {
    if (q.pu === 'etc') return q.puT || '기관 연수';
    var p = ORG.purposes.filter(function (x) { return x.id === q.pu; })[0];
    return p ? p.label : (q.puT || '기관 연수');
  }
  function contactLine(q) { return [q.dept, q.cn].filter(Boolean).join(' '); }
  function itemSummary(c) {
    var names = c.lines.filter(function (l) { return l.code !== 'trip'; }).map(function (l) { return l.name.replace('터칭보이스 ', ''); });
    if (c.consult) names.push(c.consult.name);
    if (!names.length) return '교육 프로그램';
    return names.length === 1 ? names[0] : names[0] + ' 외 ' + (names.length - 1) + '건';
  }

  function itemRows(map, c) {
    var rows = c.lines.slice();
    if (c.consult) rows.push({ consultRow: true, name: c.consult.name, spec: c.consult.spec });
    for (var i = 1; i <= 5; i++) {
      var r = rows[i - 1], k = 'I' + i + '_';
      if (!r) { ['NO', 'NAME', 'SPEC', 'QTY', 'UNIT', 'SUP', 'TAX', 'NOTE'].forEach(function (f) { map[k + f] = ''; }); continue; }
      map[k + 'NO'] = String(i);
      map[k + 'NAME'] = r.name;
      map[k + 'SPEC'] = r.spec;
      if (r.consultRow) {
        map[k + 'QTY'] = '-'; map[k + 'UNIT'] = '-'; map[k + 'SUP'] = '-'; map[k + 'TAX'] = '-'; map[k + 'NOTE'] = '별도 견적';
      } else {
        map[k + 'QTY'] = r.qty + (r.unitLabel || '');
        map[k + 'UNIT'] = won(r.unit);
        map[k + 'SUP'] = won(r.sup);
        map[k + 'TAX'] = won(r.tax);
        map[k + 'NOTE'] = r.listUnit > r.unit ? (r.listLabel || '정가 ' + won(r.listUnit) + '원') : '';
      }
    }
  }

  function quoteMap(q) {
    var c = calc(q.it, q.rg), m = {};
    m.ORG = q.org; m.CONTACT = contactLine(q) || '-'; m.QDATE = q.qd; m.QNO = q.qn;
    m.AMT = won(c.total); m.AMT_KR = korean(c.total);
    m.SUP_SUM = won(c.sup); m.TAX_SUM = won(c.tax);
    itemRows(m, c);
    m.EXTRA_NOTE = c.consult
      ? '기관 단체 레슨은 인원과 횟수를 확인한 뒤 따로 견적을 드립니다. (문의 ' + BIZ.tel + ')'
      : '견적 유효기간 마지막 날: ' + addDays(q.qd, ORG.quoteValidDays - 1) + ' · 문의 ' + BIZ.tel;
    m.TRIP_NOTE = c.lines.some(function (l) { return l.code === 'trip'; }) ? ORG.travel.basis : '';
    return m;
  }

  function draftMap(q) {
    var c = calc(q.it, q.rg), m = {}, pl = purposeLabel(q);
    var lines = c.lines.map(function (l) { return l.name + ' ' + l.qty + (l.unitLabel || '') + ': ' + won(l.total) + '원'; });
    if (c.consult) lines.push(c.consult.name + ' ' + c.consult.spec + ': 별도 견적');
    m.ORG = q.org;
    m.TITLE = pl + josa(pl, '을', '를') + ' 위한 ' + itemSummary(c) + ' 구입 품의';
    m.RELATED = q.rel || '(관련 계획·공문이 있으면 적습니다)';
    m.PURPOSE = pl + josa(pl, '을', '를') + ' 위하여';
    var yr = /(20\d\d)/.exec(q.sch || '');
    m.PROJECT = (yr ? yr[1] : new Date().getFullYear()) + '년 ' + pl + ' 프로그램';
    for (var i = 1; i <= 5; i++) m['ITEM_L' + i] = lines[i - 1] || '';
    m.AMT = won(c.total); m.AMT_KR = korean(c.total);
    m.BUDGET = q.bud || '(행정실과 확인)';
    m.CONTRACT = contractText(q, c);
    m.NOTE_A = c.over ? NOTES.over : '';
    m.NOTE_B = studentUse(q) ? NOTES.student : '';
    m.PAYMETHOD = ORG.payMethodText;
    m.SCHEDULE = q.sch || '(일정 협의 후 확정)';
    m.CONTACT = contactLine(q) || '-';
    return m;
  }

  function receiptMap(q, pay) {
    var c = calc(q.it, q.rg), m = {};
    m.ORG = q.org; m.CONTACT = contactLine(q) || '-';
    m.PAYDATE = pay.date || today(); m.ORDERNO = pay.orderId || '-';
    m.AMT = won(c.total); m.SUP_SUM = won(c.sup); m.TAX_SUM = won(c.tax);
    itemRows(m, { lines: c.lines, consult: null });
    m.PAYMETHOD = pay.method || '-';
    m.PAYSTATUS = pay.status || '-';
    m.EVIDENCE = pay.evidence || '-';
    m.ORGCODE = pay.orgCode || '해당 없음';
    m.ISSUED_NOTE = (pay.note ? pay.note + ' · ' : '') + '발급: 터칭보이스 (' + BIZ.tel + ', ' + BIZ.mail + ')';
    return m;
  }

  function xmlEscape(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[ch];
    }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  }

  /* 빈 값이면 그 토큰이 든 문단을 통째로 지운다 (본문 문단만) */
  function dropParagraph(xml, token) {
    var at = xml.indexOf(token);
    if (at < 0) return xml;
    var start = xml.lastIndexOf('<hp:p ', at), end = xml.indexOf('</hp:p>', at);
    if (start < 0 || end < 0) return xml;
    var inner = xml.slice(start + 6, at);
    if (inner.indexOf('<hp:p ') >= 0 || inner.indexOf('<hp:tbl') >= 0) return xml; // 표 안 문단은 건드리지 않음
    return xml.slice(0, start) + xml.slice(end + 7);
  }

  async function fillHwpx(url, map, opts) {
    opts = opts || {};
    var res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error('서류 틀을 불러오지 못했습니다 (' + res.status + ')');
    var zip = await JSZip.loadAsync(await res.arrayBuffer());
    var secPath = 'Contents/section0.xml';
    var xml = await zip.file(secPath).async('string');
    (opts.dropIfEmpty || []).forEach(function (k) { if (!map[k]) xml = dropParagraph(xml, '[[' + k + ']]'); });
    xml = xml.replace(/\[\[([A-Z0-9_]+)\]\]/g, function (_, k) { return xmlEscape(map[k]); });
    zip.file(secPath, xml);
    var prv = zip.file('Preview/PrvText.txt');
    if (prv) {
      var t = await prv.async('string');
      zip.file('Preview/PrvText.txt', t.replace(/\[\[([A-Z0-9_]+)\]\]/g, function (_, k) { return String(map[k] == null ? '' : map[k]); }));
    }
    var mime = zip.file('mimetype') ? await zip.file('mimetype').async('string') : 'application/hwp+zip';
    zip.file('mimetype', mime, { compression: 'STORE' });
    return zip.generateAsync({ type: 'blob', mimeType: 'application/hwp+zip', compression: 'DEFLATE' });
  }

  function safeName(s) { return String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || '기관'; }

  function save(blob, filename) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  var base = (function () { var s = document.currentScript && document.currentScript.src; return s ? s.replace(/[^/]*$/, '') : 'inst_assets/'; })();

  window.TVOrg = {
    BIZ: BIZ, NOTES: NOTES, region: region, studentUse: studentUse, contractText: contractText, won: won, korean: korean, josa: josa, splitVat: splitVat, calc: calc,
    encode: encode, decode: decode, today: today, quoteNo: quoteNo, addDays: addDays,
    purposeLabel: purposeLabel, contactLine: contactLine, itemSummary: itemSummary,
    safeName: safeName, save: save,
    quoteFile: function (q) { return fillHwpx(base + 'quote.hwpx', quoteMap(q), { dropIfEmpty: ['TRIP_NOTE'] }); },
    draftFile: function (q) { return fillHwpx(base + 'draft.hwpx', draftMap(q), { dropIfEmpty: ['ITEM_L2', 'ITEM_L3', 'ITEM_L4', 'ITEM_L5', 'NOTE_A', 'NOTE_B'] }); },
    receiptFile: function (q, pay) { return fillHwpx(base + 'receipt.hwpx', receiptMap(q, pay)); },
    maps: { quote: quoteMap, draft: draftMap, receipt: receiptMap }
  };
})();
