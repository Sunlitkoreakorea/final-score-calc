// 계산·검색 로직 (화면과 분리해서 node 테스트로도 돌린다)
(function (root) {
  'use strict';

  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const EPS = 1e-9;

  function chosung(s) {
    let out = '';
    for (const ch of s) {
      const k = ch.charCodeAt(0) - 0xac00;
      out += k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : ch;
    }
    return out;
  }

  const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
  const isCho = (s) => /^[ㄱ-ㅎ]+$/.test(s);

  function courseId(c) {
    return [c.n, c.t, c.b].join('|');
  }

  function hay(c) {
    if (!c._hay) {
      c._hay = norm([c.n, c.e, c.t, c.co, c.c, c.s, c.b].join(' '));
      c._cho = chosung(norm(c.n + c.t));
    }
    return c._hay;
  }

  // 공백으로 나눈 낱말이 모두 들어 있어야 한다. 이름이 그 낱말로 시작하면 위로.
  function search(courses, q) {
    const terms = String(q || '').trim().split(/\s+/).filter(Boolean).map(norm);
    if (!terms.length) return [];
    const hits = [];
    for (const c of courses) {
      const h = hay(c);
      let ok = true;
      for (const t of terms) {
        if (!(h.includes(t) || (isCho(t) && c._cho.includes(t)))) { ok = false; break; }
      }
      if (!ok) continue;
      const name = norm(c.n);
      const t0 = terms[0];
      const rank = name.startsWith(t0) || chosung(name).startsWith(t0) ? 0
        : name.includes(t0) ? 1 : norm(c.t).includes(t0) ? 2 : 3;
      hits.push([rank, c]);
    }
    hits.sort((a, b) => a[0] - b[0] || a[1].n.localeCompare(b[1].n, 'ko') || a[1].t.localeCompare(b[1].t, 'ko'));
    return hits.map((h) => h[1]);
  }

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const ceil1 = (x) => Math.ceil(x * 10 - 1e-6) / 10;

  // 소수 둘째 자리까지, 끝의 0은 지운다 (27.75 → "27.75", 16.0 → "16")
  function fmt(x) {
    return String(Math.round(x * 100) / 100);
  }

  function itemScores(c, st) {
    return c.p.map((it, i) => {
      if (st.full) return it[1];
      const v = st.items && st.items[i];
      return typeof v === 'number' && isFinite(v) ? clamp(v, 0, it[1]) : it[1];
    });
  }

  // st = { mid: 중간고사 점수(100점 만점) | null, full: 수행평가 만점, items: [항목 점수], target: 목표 원점수 }
  function calc(c, st) {
    const [mw, fw] = c.w;
    const target = typeof st.target === 'number' ? st.target : 80;
    const perf = itemScores(c, st).reduce((a, b) => a + b, 0);
    const base = { target, perf, mw, fw, pw: c.w[2] };
    if (mw > 0 && (st.mid == null || !isFinite(st.mid))) return { ...base, state: 'nomid' };
    const midPts = mw > 0 ? (mw * clamp(st.mid, 0, 100)) / 100 : 0;
    const have = midPts + perf;
    const out = { ...base, midPts, have, max: have + fw };
    if (fw === 0) return { ...out, state: 'nofinal', raw: have, ok: have >= target - EPS };
    const need = ((target - have) * 100) / fw;
    if (need <= EPS) return { ...out, state: 'done', need: 0 };
    if (need > 100 + EPS) return { ...out, state: 'impossible', need: ceil1(need) };
    return { ...out, state: 'need', need: ceil1(need) };
  }

  // ── 다른 KMLA 도구와 연동 (같은 출처라 localStorage를 같이 읽는다) ──
  // 과목 이름 맞추기: 전각/로마 숫자(Ⅰ→i)를 풀고 공백, 기호를 지운다. (2015), (2022) 표시는 없이도 한 번 더.
  const nkey = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
  const bare = (k) => k.replace(/2015|2022/g, '');

  function index(courses) {
    const byKey = new Map();
    const byBare = new Map();
    const put = (m, k, c) => { if (!m.has(k)) m.set(k, []); m.get(k).push(c); };
    for (const c of courses) {
      const k = nkey(c.n);
      put(byKey, k, c);
      put(byBare, bare(k), c);
    }
    return (name) => {
      const k = nkey(name);
      return byKey.get(k) || byBare.get(bare(k)) || [];
    };
  }

  // src = { grad: 'grad-credits/v1', tt: 'timetable_app_state_v1', exam: 'exam-timetable/v1' } (없으면 null)
  // term = { y, s }. 돌려주는 값: { ids: [courseId], from: 'grad' | 'tt' | 'exam' | '' }
  // 졸업 학점의 이번 학기 수강신청 현황이 있으면 그것만 쓰고(시간표는 같은 이름의 반을 고를 때만),
  // 없으면 시간표 생성기에 넣은 과목, 그것도 없으면 기말고사 시간표에서 고른 과목.
  function gather(courses, src, term) {
    const find = index(courses);
    const tt = (src.tt && Array.isArray(src.tt.addedCourses) ? src.tt.addedCourses : [])
      .map((x) => (x && (x.label || x.subject) ? { name: x.label || x.subject, t: nkey(x.teacher) } : null)) // 과목명은 label(subject는 교과 분류)
      .filter(Boolean)
      .map((x) => Object.assign(x, { k: bare(nkey(x.name)) }));
    const pick = (name, block) => {
      const list = find(name);
      if (list.length <= 1) return list[0];
      const k = bare(nkey(name));
      const ts = tt.filter((x) => x.k === k).map((x) => x.t);
      let l = list.filter((c) => ts.includes(nkey(c.t)));
      if (!l.length) l = list;
      const bs = String(block || '').toUpperCase().split(/[\s,]+/).filter(Boolean);
      return l.find((c) => c.b.split(',').some((b) => bs.includes(b))) || l[0];
    };
    const ids = [];
    const add = (c) => { if (c && !ids.includes(courseId(c))) ids.push(courseId(c)); };

    const rows = (src.grad && Array.isArray(src.grad.rows) ? src.grad.rows : [])
      .filter((r) => +r.y === term.y && +r.s === term.s && r.grp && r.grp !== 'CA');
    if (rows.length) {
      rows.forEach((r) => add(pick(r.n, r.b)));
      return { ids, from: 'grad' };
    }
    if (tt.length) {
      tt.forEach((x) => add(pick(x.name)));
      if (ids.length) return { ids, from: 'tt' };
    }
    const ex = src.exam;
    const keys = ex && ex.picks ? ex.picks[ex.grade] || [] : [];
    if (keys.length) {
      const names = new Map(courses.map((c) => [nkey(c.n), c.n]));
      keys.forEach((k) => {
        const name = names.get(k) || [...names.entries()].find(([kk]) => bare(kk) === bare(k))?.[1];
        if (name) add(pick(name));
      });
      if (ids.length) return { ids, from: 'exam' };
    }
    return { ids: [], from: '' };
  }

  // 기말고사 시간표 데이터(EXAM_DATA)에서 이 수업의 시험. 학년이 주어지면 그 학년 것을 먼저.
  function examFor(exams, c, grade) {
    if (!exams || !c) return null;
    const k = nkey(c.n);
    const list = exams.filter((e) => e.k === k);
    const hit = list.length ? list : exams.filter((e) => bare(e.k) === bare(k));
    return hit.find((e) => e.g === grade) || hit[0] || null;
  }

  const api = { chosung, search, courseId, calc, itemScores, fmt, clamp, nkey, gather, examFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);
