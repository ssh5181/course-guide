/*
 * 입력값을 서식별 hwpx 템플릿(templates/form-*.hwpx)에 채워 내려받기
 *
 * 템플릿 규칙 (/mnt/project-files/hwpx-templates/README.md)
 * - 글 칸: section*.xml 안의 {{key}} 를 값으로 바꾼다(XML 이스케이프). 줄바꿈은 <hp:t> 안의 <hp:lineBreak/>
 *   (</hp:t> 밖에 두면 한글이 무시해 줄이 붙어 버린다)
 * - 선택 칸: <hp:checkBtn name="key" value="CHECKED|UNCHECKED"> 의 value 를 바꾼다
 * - 진단 체크리스트: {{c1y}}/{{c1n}} … 에 "V"
 * - 값이 없는 {{key}} 는 빈 문자열로 지운다
 */
(function () {
  const TEMPLATE_FILE = { PBL: 'PBL', PJBL: 'PjBL', FL: 'FL', IC_PBL: 'IC-PBL', IC_PJBL: 'IC-PjBL' };

  // 칸 수
  // - applicants: 템플릿 칸이 하나라 여러 명이면 줄을 바꿔 적는다
  // - interactions: 템플릿에는 2칸, 입력 개수만큼 열을 늘린다(최대 max). 그보다 많으면 마지막 칸에 이어 적는다
  // - modules: 템플릿에 들어 있는 모듈 표 개수. 그보다 많으면 모듈 1 표를 복제해 늘린다
  const SLOTS = {
    applicants: 1,
    interactions: { base: 2, max: 4 },
    modules: { PBL: 2, PJBL: 1, FL: 1, IC_PBL: 1, IC_PJBL: 1 },
  };

  // 원문 서식의 IC 유형 모듈 제목 (템플릿은 옛 서식 문구)
  const HEADING_FIX = {
    IC_PBL: [' 2. PBL모듈 작성(PBL 문제·시나리오)', ' 2. IC-PBL모듈 작성(PBL 문제·시나리오)'],
    IC_PJBL: [' 2. PjBL모듈 작성(PjBL 조별활동 내용)', ' 2. IC-PjBL모듈 작성(PjBL 조별활동 내용)'],
  };


  // FL 단계별 활동 요소 체크박스 이름 (FL_STAGES 순서와 같음)
  // (앞에 모듈 번호 mN_ 을 붙여 쓴다)
  const FL_ELEMENT_KEYS = {
    pre: ['o_pre_study', 'o_pre_quiz', 'o_pre_note'],
    intro: ['o_in_ready', 'o_in_mini'],
    dev: ['o_in_deep', 'o_in_indiv', 'o_in_team'],
    close: ['o_in_feedback', 'o_in_review'],
    post: ['o_post_task', 'o_post_reflect', 'o_post_portfolio'],
  };
  const FL_STAGE_TEXT_KEYS = { pre: 'pre_eval', intro: 'in_intro', dev: 'in_main', close: 'in_wrap', post: 'post' };

  const s = v => (v == null ? '' : String(v));
  const joinLines = list => list.map(s).filter(x => x.trim()).join('\n');

  // 템플릿 칸 수보다 많이 입력한 행은 마지막 칸에 줄바꿈으로 이어 붙인다
  function foldRows(rows, slots, fields) {
    const out = rows.slice(0, slots).map(r => ({ ...r }));
    while (out.length < slots) out.push({});
    for (const extra of rows.slice(slots)) {
      const last = out[slots - 1];
      for (const f of fields) last[f] = joinLines([last[f], extra[f]]);
    }
    return out;
  }

  // 상호작용 표에 쓸 칸 수: 입력 행 수만큼(최소 2, 최대 4)
  const interactionCols = rows => Math.min(SLOTS.interactions.max, Math.max(SLOTS.interactions.base, rows.length));

  function buildValues(typeKey, data) {
    const t = FORM_TYPES[typeKey];
    const ov = data.overview;
    const v = {};
    const pick = (cur, map) => { for (const [label, key] of Object.entries(map)) v[key] = cur === label; };

    // Ⅰ. 개요
    pick(ov.courseType, { '전공필수': 'o_type_major_req', '전공선택': 'o_type_major_elec', '교양': 'o_type_general' });
    // 수강학년: 여러 개 선택 가능 (예전 저장본은 문자열 하나)
    const grades = Array.isArray(ov.grade) ? ov.grade : (ov.grade ? [ov.grade] : []);
    for (let g = 1; g <= 6; g++) v[`o_grade_${g}`] = grades.includes(`${g}학년`);
    pick(ov.size, { '10명~20명': 'o_size_10_20', '21명~30명': 'o_size_21_30', '30명 초과': 'o_size_over30' });
    v.size_over30_n = ov.size === '30명 초과' ? s(ov.sizeOver) : '';
    pick(ov.mode, { '단독': 'o_op_single', '코티칭': 'o_op_co', '팀티칭': 'o_op_team' });
    v.op_co_n = ov.mode === '코티칭' ? s(ov.modeCount) : '';
    v.op_team_n = ov.mode === '팀티칭' ? s(ov.modeCount) : '';
    pick(ov.split, { '예': 'o_split_yes', '아니오': 'o_split_no' });
    v.split_n = ov.split === '예' ? s(ov.splitCount) : '';
    v.dept = s(ov.dept);
    v.course_code = s(ov.courseNo);
    v.course_name_ko = s(ov.nameKo);
    v.course_name_en = s(ov.nameEn);
    v.credit = s(ov.credit);
    v.hours_lecture = s(ov.lecture);
    v.hours_practice = s(ov.practice);
    pick(ov.exempt, { '예': 'o_exempt_yes', '아니오': 'o_exempt_no' });
    v.exempt_year = ov.exempt === '예' ? s(ov.exemptYear) : '';
    v.exempt_term = ov.exempt === '예' ? s(ov.exemptTerm) : '';
    v.o_kind = true;
    // 서식 제목의 신청 학기와 개설심의 제외 인정 기준 학기 (내려받는 날 기준)
    const at = applicationTerm();
    v.apply_year = String(at.year);
    v.apply_term = String(at.term);
    v.exempt_from_year = String(at.exemptFrom.year);
    v.exempt_from_term = String(at.exemptFrom.term);
    pick(ov.room, { '예': 'o_room_yes', '아니오': 'o_room_no' });
    v.objective = s(ov.objective);
    v.need_feature = s(ov.need1);
    v.need_major = s(ov.need2);
    v.need_learner = s(ov.need3);
    v.need_effect = s(ov.need4);

    // 신청자: 칸이 하나라 여러 명이면 각 칸에 줄을 바꿔 차례로 적는다
    const ap = data.applicants.filter(a => Object.values(a).some(x => s(x).trim()));
    v.applicant_name = joinLines(ap.map(a => a.name));
    v.applicant_affil = joinLines(ap.map(a => a.affil));
    v.tel_office = joinLines(ap.map(a => a.office));
    v.tel_mobile = joinLines(ap.map(a => a.mobile));
    v.email = joinLines(ap.map(a => a.email));
    pick(data.consent, { '동의함': 'o_consent_yes', '동의하지 않음': 'o_consent_no' });

    // Ⅱ. 가. 기본정보
    const b = data.basic;
    v.intro_need = s(b.purpose);
    if (t.ic) v.ic_plan = s(b.ic);
    v.method = s(b.method);
    v.participation = s(b.participation);
    v.team_building = s(b.team);

    // 나. 평가
    const eo = data.evalOverall;
    Object.assign(v, { eval_mid: s(eo.mid), eval_final: s(eo.final), eval_attend: s(eo.attend), eval_quiz: s(eo.quiz), eval_etc: s(eo.etc) });
    // 유형별 평가표: 템플릿 줄 번호 = 웹 평가표 순서 + 1. 세부항목·평가자는 고쳐 쓴 값, 없으면 원본 값
    const detail = data.evalDetail[typeKey] || [];
    t.evalRows.forEach((r, i) => {
      const d = detail[i] || {};
      const n = i + 1;
      v[`eval_r${n}_pct`] = s(d.pct);
      if (t.moduleKind === 'fl') {
        if (r.editable) v[`eval_r${n}_item`] = s(d.item);
        if (r.editable || r.whoEditable) v[`eval_r${n}_rater`] = s(d.who);
      } else {
        v[`eval_r${n}_item`] = d.item !== undefined ? s(d.item) : r.item;
        v[`eval_r${n}_rater`] = d.who !== undefined ? s(d.who) : r.who;
      }
    });

    // 다. 상호작용 (입력 개수만큼 열을 늘린 표)
    for (const [key, prefix] of [['tl', 'ti'], ['ll', 'll']]) {
      const rows = data.interactions[key];
      foldRows(rows, interactionCols(rows), ['session', 'method', 'media']).forEach((r, i) => {
        v[`${prefix}_session_${i + 1}`] = s(r.session);
        v[`${prefix}_method_${i + 1}`] = s(r.method);
        v[`${prefix}_media_${i + 1}`] = s(r.media);
      });
    }

    // 라. 15주 진행표
    data.weeks.forEach((w, i) => {
      v[`w${i + 1}_content`] = s(w.content);
      v[`w${i + 1}_mode`] = s(w.method);
      v[`w${i + 1}_detail`] = s(w.detail);
    });

    // 2. 모듈 (입력한 개수만큼. 템플릿보다 많으면 expandModules 가 표를 복제한다)
    const mods = data.modules[t.moduleKind];
    mods.forEach((m, i) => {
      const p = `m${i + 1}_`;
      if (t.moduleKind === 'pbl') {
        Object.assign(v, { [p + 'content']: s(m.content), [p + 'objective']: s(m.goal), [p + 'scenario_title']: s(m.title), [p + 'learner_role']: s(m.role), [p + 'scenario']: s(m.scenario) });
      } else if (t.moduleKind === 'pjbl') {
        Object.assign(v, { [p + 'topic']: s(m.topic), [p + 'goal']: s(m.goal), [p + 'weeks']: s(m.weeks), [p + 'team_activity']: s(m.activity) });
      } else {
        const pre = m.pre || {};
        Object.assign(v, {
          [p + 'content']: s(m.content), [p + 'objective']: s(m.goal),
          [p + 'pre_session']: s(pre.session), [p + 'pre_mode']: s(pre.mode), [p + 'pre_topic']: s(pre.topic),
          [p + 'pre_goal']: s(pre.objective), [p + 'pre_extra']: s(pre.extra), [p + 'pre_body']: s(pre.body),
        });
        for (const [stage, keys] of Object.entries(FL_ELEMENT_KEYS)) keys.forEach((k, ei) => { v[p + k] = !!(m.elements && m.elements[`${stage}_${ei}`]); });
        for (const [stage, k] of Object.entries(FL_STAGE_TEXT_KEYS)) v[p + k] = s(m.stages && m.stages[stage]);
      }
    });

    // 진단 체크리스트
    const ck = data.checklist[typeKey] || [];
    t.checklist.forEach((_, i) => {
      v[`c${i + 1}y`] = ck[i] === '예' ? 'V' : '';
      v[`c${i + 1}n`] = ck[i] === '아니오' ? 'V' : '';
    });

    // 서명란: 작성일은 내려받는 날, 이름은 첫 번째 신청자
    const now = new Date();
    v.sign_year = String(now.getFullYear());
    v.sign_month = String(now.getMonth() + 1);
    v.sign_day = String(now.getDate());
    v.sign_name = s(ap[0] && ap[0].name);
    return v;
  }

  const xmlEscape = str => str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // 값을 넣는 문단의 줄 배치 캐시(linesegarray)를 지워 한글이 열 때 다시 계산하게 한다.
  // 캐시를 그대로 두면 원래 빈 칸 기준의 줄 배치가 남아 여러 줄 값이 겹쳐 보일 수 있다.
  const STALE_LAYOUT = /(\{\{[A-Za-z0-9_]+\}\}(?:(?!\{\{|<hp:linesegarray)[\s\S])*)<hp:linesegarray>[\s\S]*?<\/hp:linesegarray>/g;

  function fillSection(xml, values) {
    xml = xml.replace(STALE_LAYOUT, '$1');
    xml = xml.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (_, key) => {
      let val = values[key];
      if (typeof val === 'boolean') val = val ? 'V' : '';
      return s(val).replace(/\r\n?/g, '\n').split('\n').map(xmlEscape).join('<hp:lineBreak/>');
    });
    xml = xml.replace(/<hp:checkBtn [^>]*>/g, tag => {
      const m = tag.match(/name="([^"]*)"/);
      if (!m || !(m[1] in values)) return tag;
      return tag.replace(/value="[A-Z]+"/, `value="${values[m[1]] ? 'CHECKED' : 'UNCHECKED'}"`);
    });
    return xml;
  }

  // ---- 표 늘리기 (템플릿 XML 을 값 채우기 전에 고친다) ----

  // 상호작용 표(prefix: ti | ll)의 입력 열을 2개에서 n개로 늘린다.
  // 첫 입력 칸(가운데 테두리)을 2~n-1번째로, 마지막 칸(오른쪽 테두리)을 n번째로 복제하고 폭을 똑같이 나눈다.
  function expandInteractionTable(xml, prefix, n) {
    const base = SLOTS.interactions.base;
    if (n <= base) return xml;
    const key = `{{${prefix}_session_1}}`;
    const at = xml.indexOf(key);
    if (at < 0) return xml;
    const start = xml.lastIndexOf('<hp:tbl ', at);
    const end = xml.indexOf('</hp:tbl>', at) + '</hp:tbl>'.length;
    let tbl = xml.slice(start, end);
    const widthOf = tc => +tc.match(/<hp:cellSz width="(\d+)"/)[1];
    tbl = tbl.replace(/(<hp:tbl [^>]*?)colCnt="\d+"/, `$1colCnt="${n + 1}"`);
    tbl = tbl.replace(/<hp:tr>([\s\S]*?)<\/hp:tr>/g, (whole, inner) => {
      const tcs = inner.match(/<hp:tc [\s\S]*?<\/hp:tc>/g) || [];
      if (tcs.length === 1) return whole.replace(/colSpan="\d+"/, `colSpan="${n + 1}"`); // 제목 줄
      if (tcs.length !== base + 1) return whole;
      const [label, mid, last] = tcs;
      const total = widthOf(mid) + widthOf(last);
      const w = Math.floor(total / n);
      const cells = [];
      for (let j = 1; j <= n; j++) {
        const src = j < n ? mid : last;
        const from = j < n ? 1 : base;
        const width = j < n ? w : total - w * (n - 1);
        cells.push(src
          .replace(new RegExp(`\\{\\{${prefix}_(session|method|media)_${from}\\}\\}`, 'g'), `{{${prefix}_$1_${j}}}`)
          .replace(/colAddr="\d+"/, `colAddr="${j}"`)
          .replace(/<hp:cellSz width="\d+"/, `<hp:cellSz width="${width}"`));
      }
      return `<hp:tr>${label}${cells.join('')}</hp:tr>`;
    });
    return xml.slice(0, start) + tbl + xml.slice(end);
  }

  // 구역(section) 맨 바깥 문단들의 [시작, 끝] 위치
  function topParagraphs(xml) {
    const out = [];
    const re = /<(\/?)hp:(p|tbl)\b[^>]*?(\/?)>/g;
    const open = xml.indexOf('>', xml.indexOf('<hs:sec')) + 1;
    re.lastIndex = open;
    let depth = 0, st = -1, m;
    while ((m = re.exec(xml))) {
      if (m[3]) continue;
      if (!m[1]) { if (depth === 0 && m[2] === 'p') st = m.index; depth++; }
      else { depth--; if (depth === 0 && m[2] === 'p') out.push([st, re.lastIndex]); }
    }
    return out;
  }
  const paraText = seg => (seg.match(/<hp:t>[^<]*/g) || []).map(x => x.slice(6)).join('');

  // 모듈 표(제목 문단 + 안내 문단 + 표 문단)를 입력 개수만큼 복제한다.
  // 새 모듈은 모듈 1 묶음을 복사해 제목 번호·칸 이름(m1_ → mN_)을 바꾸고, 새 쪽에서 시작한다.
  let tblSeq = 0;
  function expandModules(xml, slots, n) {
    if (n <= slots) return xml;
    const HEAD = /(\d+)\) (PBL 모듈|PjBL 모듈|FL 수업구성) (\d+)/;
    const paras = topParagraphs(xml);
    const first = paras.findIndex(([a, b]) => /^\s*1\) (PBL 모듈|PjBL 모듈|FL 수업구성) 1\s*$/.test(paraText(xml.slice(a, b))));
    if (first < 0 || !paras[first + 2] || !xml.slice(...paras[first + 2]).includes('<hp:tbl')) return xml;
    const block = xml.slice(paras[first][0], paras[first + 2][1]);
    const insertAt = paras[first + 3 * slots - 1][1];
    const dropLayout = seg => seg.replace(/<hp:linesegarray>[\s\S]*?<\/hp:linesegarray>/g, '');
    let added = '';
    for (let k = slots + 1; k <= n; k++) {
      const headEnd = paras[first][1] - paras[first][0];
      const guideEnd = paras[first + 1][1] - paras[first][0];
      let head = dropLayout(block.slice(0, headEnd))
        .replace(/pageBreak="0"/, 'pageBreak="1"')
        .replace(HEAD, `${k}) $2 ${k}`);
      const guide = dropLayout(block.slice(headEnd, guideEnd));
      const table = block.slice(guideEnd)
        .replace(/\{\{m1_/g, `{{m${k}_`)
        .replace(/name="m1_/g, `name="m${k}_`)
        .replace(/(<hp:tbl id=")(\d+)"/g, (_, a, id) => `${a}${(+id + 7919 * k + (++tblSeq)) % 2000000000}"`);
      added += head + guide + table;
    }
    return xml.slice(0, insertAt) + added + xml.slice(insertAt);
  }

  function prepareSection(xml, typeKey, data) {
    const t = FORM_TYPES[typeKey];
    xml = expandInteractionTable(xml, 'ti', interactionCols(data.interactions.tl));
    xml = expandInteractionTable(xml, 'll', interactionCols(data.interactions.ll));
    xml = expandModules(xml, SLOTS.modules[typeKey], data.modules[t.moduleKind].length);
    const fix = HEADING_FIX[typeKey];
    if (fix) xml = xml.split(`<hp:t>${fix[0]}</hp:t>`).join(`<hp:t>${fix[1]}</hp:t>`);
    return xml;
  }

  async function buildHwpx(typeKey, data) {
    if (typeof JSZip === 'undefined') throw new Error('압축 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
    const res = await fetch(`./templates/form-${TEMPLATE_FILE[typeKey]}.hwpx`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`서식 파일을 불러오지 못했습니다 (${res.status}).`);
    const src = await JSZip.loadAsync(await res.arrayBuffer());
    const values = buildValues(typeKey, data);
    const out = new JSZip();
    // 원래 순서를 지키고 mimetype 은 압축하지 않는다(hwpx 규칙)
    for (const name of Object.keys(src.files)) {
      const entry = src.files[name];
      if (entry.dir) continue;
      if (/^Contents\/section\d+\.xml$/.test(name)) {
        out.file(name, fillSection(prepareSection(await entry.async('string'), typeKey, data), values), { compression: 'DEFLATE' });
      } else {
        out.file(name, await entry.async('uint8array'), { compression: name === 'mimetype' ? 'STORE' : 'DEFLATE' });
      }
    }
    return out.generateAsync({ type: 'blob', mimeType: 'application/hwp+zip' });
  }

  // 템플릿 칸보다 많이 입력해 일부가 합쳐지는 부분 안내
  function overflowNotes(typeKey, data) {
    const notes = [];
    const apN = data.applicants.filter(a => Object.values(a).some(x => s(x).trim())).length;
    if (apN > SLOTS.applicants) notes.push(`신청자 ${apN}명은 한 칸에 줄을 바꿔 적었습니다.`);
    for (const [key, label] of [['tl', '교수자·학습자 상호작용'], ['ll', '학습자·학습자 상호작용']]) {
      const max = SLOTS.interactions.max;
      if (data.interactions[key].length > max) notes.push(`${label} ${max + 1}행부터는 ${max}번째 칸에 이어 적었습니다.`);
    }
    return notes;
  }

  async function download(typeKey, data) {
    const blob = await buildHwpx(typeKey, data);
    const t = FORM_TYPES[typeKey];
    const name = (s(data.overview.nameKo).trim() || '교과목명').replace(/[\\/:*?"<>|]/g, '');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `[서식${t.formNo}] 학습자중심수업 개발 및 운영계획서(${t.code})_${name}.hwpx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return overflowNotes(typeKey, data);
  }

  window.HwpxExport = { buildValues, fillSection, prepareSection, buildHwpx, download, overflowNotes, SLOTS };
})();
