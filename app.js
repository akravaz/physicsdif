(() => {
  'use strict';
  const DATA = window.PHYSICS_DATA;
  const questions = DATA.questions;
  const sections = DATA.sections;
  const formulas = DATA.formulas;
  const quizBank = DATA.quiz;
  quizBank.forEach((item,index)=>{ if(!item.id) item.id = `quiz-${index+1}`; });
  // User-supplied short attention-reset clips, stored locally in the GitHub Pages project.
  const adhdClips = [
    { src: 'media/adhd/adhd-01.mp4', poster: 'media/adhd/adhd-01.jpg', title: 'Короткая игровая пауза' },
    { src: 'media/adhd/adhd-02.mp4', poster: 'media/adhd/adhd-02.jpg', title: 'Небольшая визуальная пауза' },
    { src: 'media/adhd/adhd-03.mp4', poster: 'media/adhd/adhd-03.jpg', title: 'Переключение внимания' }
  ];
  const STORE_KEY = 'physics-fel-first-semester-2026';
  const defaults = { completed: [], knownCards: [], repeatCards: [], quizRuns: 0, quizBest: 0, quizLast: 0, lastQuestion: 1, quizRecentIds: [] };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (_) { saved = {}; }
  const state = {
    ...defaults, ...saved,
    page: 'overview', questionId: Number(saved.lastQuestion) || 1, questionTab: 'short',
    adhdVideoVisible: false, adhdVideoIndex: -1, lastAdhdVideoIndex: -1, lectureVideoId: null, lectureVideoIndex: -1, hardModeOpen: false,
    summarySearch: '', summaryExtras: true,
    flashIndex: 0, flashFlipped: false, flashExtras: false,
    quizSession: [], quizIndex: 0, quizScore: 0, quizChoice: null, quizFinished: false, quizRecorded: false, quizCount: 20, quizTopic: 'all', quizExtras: false, quizRecentIds: Array.isArray(saved.quizRecentIds) ? saved.quizRecentIds : [],
    oralId: 1, oralRevealed: false, oralExtras: false,
    formulaSearch: '', searchQuery: ''
  };
  state.completed = Array.isArray(state.completed) ? state.completed : [];
  state.knownCards = Array.isArray(state.knownCards) ? state.knownCards : [];
  state.repeatCards = Array.isArray(state.repeatCards) ? state.repeatCards : [];

  const $ = (sel, root=document) => root.querySelector(sel);
  const mainView = $('#mainView');
  const sideNav = $('#sideNav');
  const searchOverlay = $('#searchOverlay');
  const globalSearch = $('#globalSearch');
  const searchResults = $('#searchResults');
  const navItems = [
    ['overview','⌂','Обзор'], ['summaries','▤','Конспекты'], ['lectures','⌬','Теория по разделам'], ['cards','▣','Карточки'],
    ['quiz','◈','Квизы'], ['oral','✎','Устная практика'], ['route','⇢','Маршрут'],
    ['formulas','∑','Справочник формул'], ['progress','◷','Прогресс']
  ];
  const pageLabels = {question:'ВОПРОС',overview:'ОБЗОР',summaries:'КОНСПЕКТЫ',lectures:'ТЕОРИЯ ПО РАЗДЕЛАМ',cards:'КАРТОЧКИ',quiz:'КВИЗЫ',oral:'УСТНАЯ ПРАКТИКА',route:'МАРШРУТ',formulas:'СПРАВОЧНИК ФОРМУЛ',progress:'ПРОГРЕСС'};
  const testable = questions.filter(q => !q.outsideTest);
  const extras = questions.filter(q => q.outsideTest);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  // Math rendering pipeline:
  // 1) normalize Unicode mathematical alphabets and script glyphs;
  // 2) convert mathematical fragments to real TeX;
  // 3) keep prose outside MathJax delimiters.
  const greekTeX = {
    'α':'\\alpha','β':'\\beta','γ':'\\gamma','δ':'\\delta','ε':'\\varepsilon','ζ':'\\zeta','η':'\\eta','θ':'\\theta',
    'ι':'\\iota','κ':'\\kappa','λ':'\\lambda','μ':'\\mu','ν':'\\nu','ξ':'\\xi','π':'\\pi','ρ':'\\rho','σ':'\\sigma',
    'τ':'\\tau','φ':'\\varphi','χ':'\\chi','ψ':'\\psi','ω':'\\omega',
    'Γ':'\\Gamma','Δ':'\\Delta','Θ':'\\Theta','Λ':'\\Lambda','Ξ':'\\Xi','Π':'\\Pi','Σ':'\\Sigma','Φ':'\\Phi','Ψ':'\\Psi','Ω':'\\Omega'
  };
  const supers = {'⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁺':'+','⁻':'-','⁼':'=','⁽':'(','⁾':')','ⁿ':'n','ᵃ':'a','ᵇ':'b','ᶜ':'c','ᵈ':'d','ᵉ':'e','ᶠ':'f','ᵍ':'g','ʰ':'h','ⁱ':'i','ʲ':'j','ᵏ':'k','ˡ':'l','ᵐ':'m','ᵒ':'o','ᵖ':'p','ʳ':'r','ˢ':'s','ᵗ':'t','ᵘ':'u','ᵛ':'v','ʷ':'w','ˣ':'x','ʸ':'y','ᶻ':'z'};
  const subs = {'₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5','₆':'6','₇':'7','₈':'8','₉':'9','₊':'+','₋':'-','₌':'=','ₐ':'a','ₑ':'e','ₕ':'h','ₖ':'k','ₗ':'l','ₘ':'m','ₙ':'n','ₒ':'o','ₚ':'p','ᵣ':'r','ₛ':'s','ₜ':'t','ᵤ':'u','ᵥ':'v','ₓ':'x','ᵢ':'i','ⱼ':'j'};
  const mathAlphabetNormalize = value => String(value ?? '').replace(/[\u{1D400}-\u{1D7FF}]/gu, ch => ch.normalize('NFKC'));
  function replaceUnicodeRoots(source) {
    let s = String(source ?? ''), guard = 0;
    while (s.includes('√(') && guard++ < 40) {
      const start = s.lastIndexOf('√('), open = start + 1;
      let depth = 0, end = -1;
      for (let i = open; i < s.length; i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')' && depth > 0) { depth--; if (depth === 0) { end = i; break; } }
      }
      if (end < 0) break;
      s = s.slice(0, start) + `\\sqrt{${s.slice(open + 1, end)}}` + s.slice(end + 1);
    }
    return s.replace(/√\s*([A-Za-z0-9]+)/g, '\\sqrt{$1}');
  }
  function legacyToLatex(value) {
    let s = String(value ?? '');
    // Handle unicode scripts before NFKC, which otherwise turns them into baseline digits.
    s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐᵒᵖʳˢᵗᵘᵛʷˣʸᶻ]+/g, m => `^{${[...m].map(c => supers[c] ?? c).join('')}}`);
    s = s.replace(/[₀₁₂₃₄₅₆₇₈₉₊₋₌ₐₑₕₖₗₘₙₒₚᵣₛₜᵤᵥₓᵢⱼ]+/g, m => `_{${[...m].map(c => subs[c] ?? c).join('')}}`);
    s = mathAlphabetNormalize(s).normalize('NFKC');

    // OCR/PDF extraction often loses typographic scripts and combines dot accents.
    // Restore time derivatives explicitly instead of leaving unsupported glyphs.
    s = s.replace(/[ẍẌ]/g, '\\ddot{x}').replace(/[ẋẊ]/g, '\\dot{x}')
         .replace(/([A-Za-zα-ωΑ-Ω])\u0308/g, (_, v) => `\\ddot{${greekTeX[v] || v}}`)
         .replace(/([A-Za-zα-ωΑ-Ω])\u0307/g, (_, v) => `\\dot{${greekTeX[v] || v}}`)
         .replace(/([A-Za-zα-ωΑ-Ω])\u20D7/g, (_, v) => `\\vec{${greekTeX[v] || v}}`);
    // Some slide extractions flatten omega_0^2 into omega02 and omega_0 into omega0.
    s = s.replace(/([A-Za-zα-ωΑ-Ω])0([2])/g, '$1_{0}^{2}')
         .replace(/([A-Za-zα-ωΑ-Ω])0(?=\s|[,;)}\]])/g, '$1_{0}')
         .replace(/φ0/g, 'φ_{0}')
         .replace(/ω0/g, 'ω_{0}')
         .replace(/aτ/g, 'a_{τ}');
    // Named Cyrillic subscripts occur in the lecture notation (Fцб, Fин, Mвнеш).
    s = s.replace(/([A-Za-z])([а-яёА-ЯЁ]{1,8})/g, (_, v, label) => `${v}_{\\text{${label}}}`);
    // Greek variables followed immediately by Cyrillic qualifiers are written as
    // explicit text subscripts: rho-ж -> \rho_{\text{ж}}. Bare Greek letters
    // remain separate variables/operators, e.g. mω² means m times omega squared.
    s = s.replace(/([α-ωΑ-Ω])([а-яёА-ЯЁ]{1,10})/gu, (_, g, label) => `${greekTeX[g] || g}_{\\text{${label}}}`);
    s = s.replace(/[α-ωΑ-Ω]/g, c => (greekTeX[c] || c) + '{}');

    // Common vector and calculus notation.
    const sym = {
      '∫':'\\int{}','∮':'\\oint{}','∑':'\\sum{}','∂':'\\partial{}','∇':'\\nabla{}','∞':'\\infty{}',
      '≤':'\\leq{}','≥':'\\geq{}','≠':'\\ne{}','≈':'\\approx{}','≪':'\\ll{}','≫':'\\gg{}','∝':'\\propto{}',
      '±':'\\pm{}','×':'\\times{}','·':'\\,\\cdot\\,','→':'\\to{}','↔':'\\leftrightarrow{}',
      '⟨':'\\langle{}','⟩':'\\rangle{}','−':'-','–':'-','°':'^{\\circ}','′':"'"
    };
    s = s.replace(/[∫∮∑∂∇∞≤≥≠≈≪≫∝±×·→↔⟨⟩−–°′]/g, c => sym[c] || c);
    s = s.replace(/(?<![\\{])\bconst\b/g, '\\mathrm{const}')
         .replace(/\ban\b/g, 'a_n');
    s = replaceUnicodeRoots(s);
    s = s.replace(/\\b(cos|sin|tan|ln|exp|lim|max|min)\\b/g, (_, fn) => `\\${fn}`);
    return s.replace(/[\t ]+/g, ' ').replace(/\s*([=+])\s*/g, ' $1 ').replace(/\s+/g, ' ').trim();
  }
  function formulaMarkup(value, alreadyTex=false) {
    const tex = alreadyTex ? String(value ?? '').trim() : legacyToLatex(value);
    return `<div class="formula-display">\\[${esc(tex)}\\]</div>`;
  }
  let mathTypesetQueue = Promise.resolve();
  function typesetMath(root=mainView) {
    if (!window.MathJax) return;
    mathTypesetQueue = mathTypesetQueue.then(async () => {
      const mj = window.MathJax;
      if (mj.startup?.promise) await mj.startup.promise;
      if (!root || !root.isConnected || typeof mj.typesetPromise !== 'function') return;
      try { mj.typesetClear?.([root]); } catch (_) {}
      await mj.typesetPromise([root]);
    }).catch(err => console.warn('MathJax typesetting error:', err));
    return mathTypesetQueue;
  }
  const completedSet = () => new Set(state.completed);
  const isDone = id => state.completed.includes(id);
  const pct = (n,d) => d ? Math.round(n/d*100) : 0;
  const shuffle = xs => { const out=[...xs]; for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]];} return out; };
  const save = () => {
    const out = {completed:state.completed,knownCards:state.knownCards,repeatCards:state.repeatCards,quizRuns:state.quizRuns,quizBest:state.quizBest,quizLast:state.quizLast,lastQuestion:state.questionId,quizRecentIds:state.quizRecentIds};
    try { localStorage.setItem(STORE_KEY, JSON.stringify(out)); } catch (_) {}
    updateShellStats();
  };
  const getQuestion = id => questions.find(q => q.id === Number(id));
  const sectionStats = s => {
    const qs = questions.filter(q => q.sectionId === s.id);
    const n = qs.filter(q => isDone(q.id)).length;
    return {done:n,total:qs.length,percent:pct(n,qs.length)};
  };
  function updateShellStats() {
    const done = state.completed.length;
    $('#sideProgressText').textContent = `${done} / 50`;
    $('#sideProgressBar').style.width = `${pct(done,50)}%`;
    $('#xpCount').textContent = `${done*10 + state.quizRuns*5} XP`;
    sideNav.querySelectorAll('[data-page="summaries"] .nav-count').forEach(el => el.textContent = `${done}/50`);
  }
  function renderNav() {
    sideNav.innerHTML = navItems.map(([id,icon,label]) => `<button class="nav-item ${state.page===id?'active':''}" data-action="navigate" data-page="${id}"><span class="nav-icon">${icon}</span><span>${label}</span>${id==='summaries'?`<small class="nav-count">${state.completed.length}/50</small>`:''}</button>`).join('');
    $('#pageCrumb').textContent = pageLabels[state.page] || 'ОБЗОР';
    updateShellStats();
  }
  function header(eyebrow,title,subtitle='') {
    return `<div class="eyebrow">${esc(eyebrow)}</div><h1 class="page-title">${esc(title)}</h1>${subtitle?`<p class="page-subtitle">${esc(subtitle)}</p>`:''}`;
  }
  function questionRow(q, extraMeta='') {
    const status = isDone(q.id) ? '<span class="row-status done">✓</span>' : '<span class="row-status">›</span>';
    return `<button class="question-row" data-action="openQuestion" data-id="${q.id}"><span class="question-number">${String(q.id).padStart(2,'0')}</span><span class="question-copy"><strong>${esc(q.title)}</strong><small>${esc(q.sectionTitle)}${extraMeta?` · ${esc(extraMeta)}`:''}</small></span>${q.outsideTest?'<span class="badge amber">ВНЕ ТЕСТА</span>':''}${status}</button>`;
  }
  function renderOverview() {
    const done = state.completed.length;
    const testDone = testable.filter(q=>isDone(q.id)).length;
    const next = testable.find(q=>!isDone(q.id)) || extras.find(q=>!isDone(q.id)) || questions[0];
    const recent = [...state.completed].slice(-4).reverse().map(getQuestion).filter(Boolean);
    mainView.innerHTML = `
      <section class="hero">
        <div class="hero-content">
          <div class="eyebrow">ФЭЛ · ПЕРВЫЙ СЕМЕСТР · 2026</div>
          <h1>Подготовка к зачёту<br>по физике</h1>
          <p>Все вопросы в одном месте: краткая теория, развёрнутые ответы, карточки, квизы и формулы. Начни с ближайшего незнакомого вопроса и постепенно закрой весь список.</p>
          <div class="hero-actions"><button class="btn primary" data-action="openQuestion" data-id="${next.id}">Продолжить подготовку <span>→</span></button><button class="btn" data-action="navigate" data-page="summaries">Открыть все вопросы</button></div>
        </div>
        <div class="hero-progress">
          <div class="hero-progress-top"><span>Общий прогресс</span><strong>${pct(done,50)}%</strong></div>
          <div class="progress-track"><span style="width:${pct(done,50)}%"></span></div>
          <div class="progress-details"><span>${done} из 50 отмечено</span><span>${50-done} осталось</span></div>
          <div class="progress-details" style="margin-top:16px"><span>Вопросы для теста</span><strong>${testDone} / 44</strong></div>
          <div class="progress-track"><span style="width:${pct(testDone,44)}%"></span></div>
        </div>
      </section>
      <div class="stat-grid">
        <div class="stat-card"><div class="stat-label">Всего вопросов</div><div class="stat-value">50</div><div class="stat-note">по официальному списку</div></div>
        <div class="stat-card"><div class="stat-label">Вопросы для теста</div><div class="stat-value">44</div><div class="stat-note">основная программа</div></div>
        <div class="stat-card"><div class="stat-label">Вне теста</div><div class="stat-value">6</div><div class="stat-note">могут спросить устно</div></div>
        <div class="stat-card"><div class="stat-label">Квизы пройдены</div><div class="stat-value">${state.quizRuns}</div><div class="stat-note">лучший результат: ${state.quizBest}%</div></div>
      </div>
      <div class="section-heading"><div><h2>Инструменты подготовки</h2><p>Выбери удобный способ повторения материала.</p></div></div>
      <div class="card-grid">
        <div class="feature-card" data-action="navigate" data-page="summaries"><div class="feature-icon">▤</div><h3>Конспекты</h3><p>Краткий ответ и подробная версия по каждому вопросу.</p><div class="card-meta"><span>50 вопросов</span><span>Открыть →</span></div></div>
        <div class="feature-card" data-action="navigate" data-page="lectures"><div class="feature-icon">⌬</div><h3>Теория по разделам</h3><p>Цельные лекционные блоки с пояснениями и главными формулами.</p><div class="card-meta"><span>8 тематических блоков</span><span>Открыть →</span></div></div>
        <div class="feature-card" data-action="navigate" data-page="cards"><div class="feature-icon">▣</div><h3>Карточки</h3><p>Проверь, можешь ли вспомнить определение и основные формулы.</p><div class="card-meta"><span>Повторение</span><span>Открыть →</span></div></div>
        <div class="feature-card" data-action="navigate" data-page="quiz"><div class="feature-icon">◈</div><h3>Квизы</h3><p>Случайные варианты из расширенного банка, с выбором темы и длины попытки.</p><div class="card-meta"><span>${quizBank.length} тренировочных вопросов</span><span>Открыть →</span></div></div>
        <div class="feature-card" data-action="navigate" data-page="oral"><div class="feature-icon">✎</div><h3>Устная практика</h3><p>Случайный вопрос, самостоятельный ответ и сверка с конспектом.</p><div class="card-meta"><span>Подготовка к ответу</span><span>Открыть →</span></div></div>
        <div class="feature-card" data-action="navigate" data-page="route"><div class="feature-icon">⇢</div><h3>Маршрут</h3><p>Последовательность тем по разделам курса.</p><div class="card-meta"><span>8 разделов</span><span>Открыть →</span></div></div>
        <div class="feature-card" data-action="navigate" data-page="formulas"><div class="feature-icon">∑</div><h3>Формулы</h3><p>Собранный справочник с поиском и переходом к вопросу.</p><div class="card-meta"><span>${formulas.length} формул и связей</span><span>Открыть →</span></div></div>
      </div>
      <div class="two-col" style="margin-top:20px">
        <section class="panel"><h3>Продолжить с этого места</h3><p class="panel-sub">Следующий неотмеченный вопрос основной программы.</p>${questionRow(next, 'следующий по маршруту')}</section>
        <section class="panel"><h3>Недавно отмечено</h3><p class="panel-sub">Вопросы, которые ты уже повторил.</p>${recent.length?`<div class="question-list">${recent.map(q=>questionRow(q,'повторено')).join('')}</div>`:'<div class="empty-state">Пока нет отмеченных вопросов. Открой конспект и нажми «Выучено» после повторения.</div>'}</section>
      </div>
      <div class="note-box" style="margin-top:15px">Вопросы 30–33 и 49–50 относятся к дополнительной подготовке: они не входят в основной тест, но могут быть заданы устно.</div>
    `;
  }
  function renderSummaries() {
    const term = state.summarySearch.trim().toLowerCase();
    const filtered = questions.filter(q => (state.summaryExtras || !q.outsideTest) && (!term || `${q.id} ${q.title} ${q.sectionTitle} ${q.short} ${q.long}`.toLowerCase().includes(term)));
    let body = sections.map(s => {
      const qs = filtered.filter(q=>q.sectionId===s.id);
      if (!qs.length) return '';
      const st = sectionStats(s);
      return `<section class="summary-section"><div class="summary-section-head"><div><h3>${esc(s.title)}</h3><p>${esc(s.subtitle)} · вопросы ${s.range[0]}–${s.range[1]}</p></div><div style="text-align:right"><span class="badge">${st.done}/${st.total}</span><div class="progress-track" style="width:84px;margin-top:7px"><span style="width:${st.percent}%"></span></div></div></div><div class="summary-section-body">${qs.map(q=>questionRow(q)).join('')}</div></section>`;
    }).join('');
    mainView.innerHTML = `${header('БАЗА ЗНАНИЙ','Конспекты','Все 50 вопросов из официального списка. Открой вопрос, чтобы переключаться между кратким ответом, развёрнутой версией и шпаргалкой.')}
      <div class="filter-row"><label class="section-search"><span class="search-glass">⌕</span><input id="summarySearch" type="search" value="${esc(state.summarySearch)}" placeholder="Поиск по вопросам и ответам…"></label><label class="filter-check"><input id="summaryExtras" type="checkbox" ${state.summaryExtras?'checked':''}> Показывать вопросы вне теста</label></div>
      <div class="note-box" style="margin-bottom:15px">44 вопроса относятся к основной тестовой программе. Вопросы 30–33 и 49–50 отмечены как дополнительные — их всё равно стоит повторить для устной части.</div>
      ${body || '<div class="empty-state">По этому запросу ничего не найдено.</div>'}`;
    $('#summarySearch').addEventListener('input', e => { const pos=e.target.selectionStart; state.summarySearch=e.target.value; renderSummaries(); const el=$('#summarySearch'); el.focus(); el.setSelectionRange(pos,pos); });
    $('#summaryExtras').addEventListener('change', e => { state.summaryExtras=e.target.checked; renderSummaries(); });
  }
  // Only actual mathematical relations are automatically highlighted inline.
  // The scanner stops at prose, so MathJax never receives whole Russian sentences.
  function renderInlineText(value) {
    const source = mathAlphabetNormalize(String(value ?? ''));
    const explicit = /\\\(([\s\S]+?)\\\)/g;
    const spans = [];
    let match;
    while ((match = explicit.exec(source)) !== null) spans.push({start:match.index,end:explicit.lastIndex,tex:match[1].trim(),explicit:true});

    const relation = /[=≈≤≥≠∝]/u;
    const baseMathChar = ch => /[A-Za-zα-ωΑ-ΩẍẋẏẌẊẎ0-9₀-₉⁰-⁹¹²³⁺⁻⁼⁽⁾⃗\u0307\u0308'′_{}\\()[\]+\-−*/=≈≤≥≠∝×·√∫∑∂∇|]/u.test(ch);
    const cyrillic = ch => /[А-Яа-яЁё]/u.test(ch);
    const canStartAfterSpace = ch => /[A-Za-zα-ωΑ-Ω0-9\\([{√+\-−]/u.test(ch);
    for (let i=0;i<source.length;i++) {
      if (!relation.test(source[i])) continue;
      // Do not process a relation inside an explicit TeX span.
      if (spans.some(x=>i>=x.start && i<x.end)) continue;
      let left=i-1;
      while (left>=0 && /\s/u.test(source[left])) left--;
      let start=left;
      while (start>=0) {
        const ch=source[start];
        if (baseMathChar(ch)) { start--; continue; }
        if (cyrillic(ch) && start>0 && !/\s/u.test(source[start-1]) && (cyrillic(source[start-1]) || /[A-Za-z]/u.test(source[start-1]))) { start--; continue; }
        if (/\s/u.test(ch)) {
          let j=start-1; while (j>=0 && /\s/u.test(source[j])) j--;
          if (j>=0 && baseMathChar(source[j])) { start--; continue; }
        }
        break;
      }
      start++;
      // A mathematical left-hand side must contain a Latin/Greek variable.
      const lhs=source.slice(start,i).trim();
      if (!lhs || !/[A-Za-zα-ωΑ-Ωẍẋẏ]/u.test(lhs)) continue;
      let end=i+1;
      while (end<source.length) {
        const ch=source[end], prev=source[end-1];
        if (baseMathChar(ch)) { end++; continue; }
        if (ch===',' && /[0-9]/u.test(source[end-1] || '') && /[0-9]/u.test(source[end+1] || '')) { end++; continue; }
        // Cyrillic identifiers such as Fцб are permitted only as an attached suffix,
        // never as the beginning of a Russian prose word after a space.
        if (cyrillic(ch) && end>i+1 && !/\s/u.test(prev) && /[A-Za-zА-Яа-яЁё]/u.test(prev)) { end++; continue; }
        if (/\s/u.test(ch)) {
          let j=end; while (j<source.length && /\s/u.test(source[j])) j++;
          if (j<source.length && /[)\]}]/u.test(source[j])) { end=j+1; continue; }
          if (j<source.length && canStartAfterSpace(source[j])) { end=j+1; continue; }
        }
        break;
      }
      // Remove unmatched parentheses captured from explanatory prose, for example
      // the parenthetical note after a formula: `ma = F (F — равнодействующая)`.
      let candidate = source.slice(start,end);
      const stack=[]; let unmatchedClose=-1;
      for (let k=0;k<candidate.length;k++) {
        if (candidate[k]==='(') stack.push(k);
        else if (candidate[k]===')') { if (stack.length) stack.pop(); else unmatchedClose=k; }
      }
      if (unmatchedClose>=0) { start += unmatchedClose+1; candidate = candidate.slice(unmatchedClose+1); }
      if (stack.length) { end = start + stack[0]; candidate = source.slice(start,end); }
      // Trim trailing separators and punctuation.
      while (end>i+1 && /[,;:.]/u.test(source[end-1])) end--;
      const raw=source.slice(start,end).trim();
      if (!raw || !/[A-Za-zα-ωΑ-Ωẍẋẏ]/u.test(raw)) continue;
      // Ignore accidental capture of a single normal word containing '=' in prose.
      if (spans.some(x=>start<x.end && end>x.start)) continue;
      spans.push({start,end,tex:legacyToLatex(raw),explicit:false});
      i=end-1;
    }
    spans.sort((a,b)=>a.start-b.start);
    let html='',last=0;
    for (const item of spans) {
      if (item.start<last) continue;
      html += esc(source.slice(last,item.start));
      html += `<span class="math-inline">\\(${esc(item.tex)}\\)</span>`;
      last=item.end;
    }
    html += esc(source.slice(last));
    return html;
  }

  function renderAnswerParagraph(block) {
    const lines = String(block).split('\n');
    const first = (lines[0] || '').trim();
    if (/^•\s*/.test(first)) {
      const items = []; let current = '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (/^•\s*/.test(line)) { if (current) items.push(current); current = line.replace(/^•\s*/, ''); }
        else if (line && current) current += ' ' + line;
        else if (line) current = line;
      }
      if (current) items.push(current);
      return `<ul>${items.map(item => `<li>${renderInlineText(item)}</li>`).join('')}</ul>`;
    }
    if (/^\d+[.)]\s/.test(first) && lines.length > 1) {
      const items = []; let current = '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (/^\d+[.)]\s/.test(line)) { if (current) items.push(current); current = line.replace(/^\d+[.)]\s*/, ''); }
        else if (line && current) current += ' ' + line;
        else if (line) current = line;
      }
      if (current) items.push(current);
      if (items.length > 1) return `<ol>${items.map(item => `<li>${renderInlineText(item)}</li>`).join('')}</ol>`;
    }
    const text = lines.map(line => line.trim()).filter(Boolean).join(' ');
    // Equation-only OCR lines become separate display equations, not tiny inline text.
    const cyrillicWords = (text.match(/[А-Яа-яЁё]{3,}/g) || []).length;
    const relationCount = (text.match(/[=≈≤≥≠∝]/g) || []).length;
    const mathChars = (text.match(/[=≈≤≥≠∝∑∫√∂∇×·^_₀-₉⁰-⁹]/g) || []).length;
    if (relationCount >= 1 && cyrillicWords === 0 && mathChars >= 1 && text.length < 220) {
      return formulaMarkup(text);
    }
    return `<p>${renderInlineText(text)}</p>`;
  }
  function formatAnswer(text) {
    // Split around explicit display-math fences first, so blank lines inside TeX
    // (for example aligned environments) are not mistaken for paragraph breaks.
    const source = String(text ?? '').trim();
    const parts = source.split(/(\$\$[\s\S]*?\$\$)/g).filter(Boolean);
    return parts.map(part => {
      if (part.startsWith('$$') && part.endsWith('$$')) {
        return formulaMarkup(part.slice(2, -2).trim(), true);
      }
      return part.split(/\n[\t ]*\n+/).map(b => b.trim()).filter(Boolean).map(renderAnswerParagraph).join('');
    }).join('');
  }
  function examDiagram(id) {
    const begin = '<figure class="exam-figure"><div class="exam-figure-title">Схема для ответа у доски</div>';
    const end = '</figure>';
    const diagrams = {
      4: `<svg viewBox="0 0 640 390" role="img" aria-label="Трёхмерная декартова система координат, радиус-вектор r от O к M(x,y,z), оси x, y и z и проекции координат"><defs><marker id="arr-r3d-axis" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="none" stroke="currentColor" stroke-width="1.2"/></marker><marker id="arr-r3d-main" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7" fill="none" stroke="#78aaff" stroke-width="1.4"/></marker></defs><g stroke="currentColor" stroke-width="2" fill="none" opacity=".8"><path d="M120 286 L550 350" marker-end="url(#arr-r3d-axis)"/><path d="M120 286 L475 86" marker-end="url(#arr-r3d-axis)"/><path d="M120 286 L120 24" marker-end="url(#arr-r3d-axis)"/></g><g stroke-dasharray="6 6" stroke="currentColor" stroke-width="1.7" fill="none" opacity=".52"><path d="M278 310 L409 236 L409 126"/><path d="M120 286 L278 310"/><path d="M120 286 L409 236"/></g><path d="M120 286 L278 319" stroke="#f1bc72" stroke-width="4" fill="none"/><path d="M278 310 L409 236" stroke="#65cda8" stroke-width="4" fill="none"/><path d="M409 236 L409 126" stroke="#b69bff" stroke-width="4" fill="none"/><path d="M120 286 L409 126" stroke="#78aaff" stroke-width="5" fill="none" marker-end="url(#arr-r3d-main)"/><circle cx="120" cy="286" r="5" fill="currentColor"/><circle cx="409" cy="126" r="6" fill="#78aaff"/><g fill="currentColor"><text x="96" y="309">O</text><text x="430" y="145">M(x,y,z)</text><text x="562" y="365">x</text><text x="485" y="82">y</text><text x="105" y="20">z</text></g><g font-size="15"><text x="258" y="297" fill="#f1bc72">x</text><text x="352" y="281" fill="#65cda8">y</text><text x="421" y="188" fill="#b69bff">z</text><text x="255" y="202" fill="#78aaff" font-size="22">r</text></g><text x="145" y="355" opacity=".72" font-size="13">Компоненты радиус-вектора вдоль трёх осей</text><path d="M278 310 L278 340 M409 236 L440 253" stroke="currentColor" stroke-dasharray="3 5" opacity=".25"/></svg><figcaption>Это пространственная (изометрическая) схема: показаны все три оси координат. Радиус-вектор направлен от начала O к точке M(x,y,z), а пунктиром показано разложение на координатные составляющие. Формула: \(\vec r=x\vec i+y\vec j+z\vec k\), где \(\vec i,\vec j,\vec k\) — единичные орты осей x, y и z.</figcaption>`,
      5: `<svg viewBox="0 0 540 250" role="img" aria-label="Движение по окружности по часовой стрелке и направление угловой скорости"><defs><marker id="arr-cw" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="none" stroke="#78aaff" stroke-width="1.3"/></marker></defs><circle cx="170" cy="120" r="72" stroke="currentColor" stroke-width="2" fill="none" opacity=".6"/><path d="M111 78 A72 72 0 0 1 232 105" stroke="#78aaff" stroke-width="4" fill="none" marker-end="url(#arr-cw)"/><path d="M170 120 L228 120" stroke="currentColor" stroke-dasharray="5 5" opacity=".5"/><circle cx="170" cy="120" r="4" fill="currentColor"/><text x="184" y="115">O</text><text x="250" y="119">вид со стороны листа</text><text x="330" y="78" font-size="28" fill="#78aaff">⊗ ω</text><text x="330" y="108">ω направлена в лист</text><text x="330" y="154" font-size="24">ε: зависит от</text><text x="330" y="180">разгона / торможения</text><text x="330" y="208" font-size="14" opacity=".7">разгон: ε в лист</text><text x="330" y="229" font-size="14" opacity=".7">торможение: ε из листа</text></svg><figcaption>При видимом вращении по часовой стрелке вектор угловой скорости направлен в плоскость листа. Угловое ускорение совпадает с ним при разгоне и противоположно при торможении.</figcaption>`,
      8: `<svg viewBox="0 0 540 235" role="img" aria-label="Сила трения качения, реакция опоры и вес катящегося колеса"><defs><marker id="arr-roll" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="none" stroke="currentColor" stroke-width="1.2"/></marker></defs><path d="M55 180 H470" stroke="currentColor" stroke-width="3"/><circle cx="220" cy="122" r="57" stroke="#78aaff" stroke-width="3" fill="none"/><path d="M220 122 V65" stroke="currentColor" stroke-dasharray="5 5"/><path d="M220 122 L220 32" stroke="#65cda8" stroke-width="3" marker-end="url(#arr-roll)"/><path d="M220 122 V213" stroke="#ff9b9b" stroke-width="3" marker-end="url(#arr-roll)"/><path d="M220 180 H135" stroke="#f1bc72" stroke-width="3" marker-end="url(#arr-roll)"/><path d="M220 122 H277" stroke="currentColor" stroke-dasharray="4 5"/><text x="235" y="40" fill="#65cda8">N</text><text x="236" y="210" fill="#ff9b9b">mg</text><text x="105" y="166" fill="#f1bc72">Fтр.к</text><text x="288" y="116">r</text><text x="315" y="74">движение →</text></svg><figcaption>Сила сопротивления качению направлена против движения. В формуле курса N — реакция опоры, r — радиус катящегося тела.</figcaption>`,
      11: `<svg viewBox="0 0 540 245" role="img" aria-label="Момент импульса как векторное произведение радиус-вектора и импульса"><defs><marker id="arr-ang" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="none" stroke="currentColor" stroke-width="1.2"/></marker></defs><path d="M85 190 L275 65" stroke="#78aaff" stroke-width="4" marker-end="url(#arr-ang)"/><path d="M275 65 L420 65" stroke="#65cda8" stroke-width="4" marker-end="url(#arr-ang)"/><circle cx="85" cy="190" r="4" fill="currentColor"/><circle cx="275" cy="65" r="5" fill="currentColor"/><text x="65" y="215">O</text><text x="292" y="55">M</text><text x="167" y="112" fill="#78aaff">r</text><text x="345" y="48" fill="#65cda8">p = mv</text><text x="85" y="38" font-size="24" fill="#f1bc72">⊗ L</text><text x="85" y="63">L = r × p</text><text x="315" y="130">L перпендикулярен</text><text x="315" y="153">плоскости (r, p)</text></svg><figcaption>Момент импульса — векторное произведение радиус-вектора на импульс. Направление определяется правилом правого винта.</figcaption>`,
      14: `<svg viewBox="0 0 540 245" role="img" aria-label="Теорема Штейнера: две параллельные оси, одна проходит через центр масс"><rect x="110" y="56" width="230" height="130" rx="45" fill="none" stroke="currentColor" stroke-width="2" opacity=".55"/><circle cx="225" cy="120" r="5" fill="#78aaff"/><path d="M225 26 V213 M365 26 V213" stroke-width="3" fill="none"/><path d="M225 26 V213" stroke="#65cda8" stroke-width="3"/><path d="M365 26 V213" stroke="#78aaff" stroke-width="3"/><path d="M225 205 H365" stroke="#f1bc72" stroke-width="3"/><path d="M225 205 l8 -5 v10 z M365 205 l-8 -5 v10 z" fill="#f1bc72"/><text x="197" y="18">ось через C</text><text x="348" y="18">параллельная ось</text><text x="238" y="117" fill="#78aaff">C</text><text x="283" y="193" fill="#f1bc72">d</text><text x="390" y="95">I = Iс + md²</text></svg><figcaption>Оси параллельны; d — кратчайшее расстояние между осью через центр масс C и новой осью.</figcaption>`,
      45: `<svg viewBox="0 0 540 250" role="img" aria-label="Температурно-энтропийная диаграмма с площадью обратимой теплоты"><defs><marker id="arr-ts" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="none" stroke="currentColor" stroke-width="1.2"/></marker></defs><path d="M76 205 V28 M76 205 H460" stroke="currentColor" stroke-width="2" fill="none" marker-end="url(#arr-ts)"/><path d="M160 205 V86 H360 V205 Z" fill="#78aaff" opacity=".19"/><path d="M160 86 H360" stroke="#78aaff" stroke-width="4"/><path d="M160 205 V86 M360 205 V86" stroke="#65cda8" stroke-width="3" stroke-dasharray="6 5"/><text x="42" y="30">T</text><text x="465" y="214">S</text><text x="112" y="82">T = const</text><text x="245" y="150" fill="#78aaff">Qобр = T ΔS</text><text x="153" y="226">S₁</text><text x="352" y="226">S₂</text></svg><figcaption>На T–S-диаграмме для обратимого процесса площадь под кривой равна теплоте: Qобр = ∫T dS. Для изотермы это прямоугольник.</figcaption>`,
      47: `<div class="exam-diagram-pair"><div><strong>p–V диаграмма</strong><svg viewBox="0 0 520 285" role="img" aria-label="Цикл Карно на p-V диаграмме"><path d="M60 238 V25 M60 238 H475" stroke="currentColor" stroke-width="2"/><text x="34" y="28">p</text><text x="482" y="248">V</text><path d="M120 72 C190 42 310 40 400 72" stroke="#78aaff" stroke-width="3" fill="none"/><path d="M400 72 C370 120 330 174 290 202" stroke="#65cda8" stroke-width="3" fill="none"/><path d="M290 202 C225 220 145 215 105 185" stroke="#78aaff" stroke-width="3" fill="none"/><path d="M105 185 C103 145 108 105 120 72" stroke="#65cda8" stroke-width="3" fill="none"/><g fill="currentColor"><text x="105" y="63">1</text><text x="408" y="66">2</text><text x="295" y="219">3</text><text x="88" y="196">4</text></g><text x="210" y="31" fill="#78aaff">T₁</text><text x="210" y="248" fill="#78aaff">T₂</text></svg></div><div><strong>T–S диаграмма</strong><svg viewBox="0 0 520 285" role="img" aria-label="Цикл Карно на T-S диаграмме"><path d="M60 238 V25 M60 238 H475" stroke="currentColor" stroke-width="2"/><text x="34" y="28">T</text><text x="482" y="248">S</text><rect x="145" y="75" width="240" height="125" fill="#78aaff" opacity=".12" stroke="#78aaff" stroke-width="3"/><path d="M145 75 H385 M145 200 H385" stroke="#78aaff" stroke-width="4"/><path d="M145 75 V200 M385 75 V200" stroke="#65cda8" stroke-width="4"/><g fill="currentColor"><text x="125" y="67">1</text><text x="390" y="67">2</text><text x="390" y="216">3</text><text x="125" y="216">4</text></g><text x="405" y="80" fill="#78aaff">T₁</text><text x="405" y="205" fill="#78aaff">T₂</text><text x="245" y="145" fill="#78aaff">цикл</text></svg></div></div><figcaption>В p–V: изотермы соединены адиабатами. В T–S: изотермы горизонтальны, обратимые адиабаты вертикальны — получается прямоугольник.</figcaption>`
    };
    return diagrams[id] ? begin + diagrams[id] + end : '';
  }

  function renderQuestion() {
    const q=getQuestion(state.questionId) || questions[0];
    const tab=state.questionTab;
    const content=tab==='short'?q.short:tab==='long'?q.long:q.cheat;
    const label=tab==='short'?'Краткий конспект':tab==='long'?'Развёрнутый ответ':'Шпаргалка';
    const previous=questions.find(x=>x.id===q.id-1), next=questions.find(x=>x.id===q.id+1);
    const video = state.adhdVideoVisible && adhdClips[state.adhdVideoIndex] ? adhdClips[state.adhdVideoIndex] : null;
    const modal = state.hardModeOpen ? `<div class="playful-modal-overlay" data-action="hardModeBackdrop" role="presentation"><section class="playful-modal" role="dialog" aria-modal="true" aria-labelledby="hardModeTitle"><button class="playful-modal-close" data-action="hardModeClose" aria-label="Закрыть">×</button><div class="eyebrow">УСЛОЖНЁННЫЙ РЕЖИМ</div><h2 id="hardModeTitle">перехочешь</h2><button class="btn primary" data-action="hardModeClose">Ладно</button></section></div>` : '';
    const examSupport = q.examPrompts?.length ? `<section class="exam-support"><div class="exam-support-title">Что могут спросить на зачёте</div><ul>${q.examPrompts.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>${examDiagram(q.id)}</section>` : '';
    mainView.innerHTML = `<div class="question-head"><div><div class="eyebrow">ВОПРОС ${String(q.id).padStart(2,'0')} · ${esc(q.sectionTitle)}</div><h1>${esc(q.title)}</h1><p>${q.outsideTest?'<span class="badge amber">ВНЕ ТЕСТА · ДОПОЛНИТЕЛЬНО УСТНО</span>':'<span class="badge blue">ОСНОВНАЯ ПРОГРАММА</span>'} ${isDone(q.id)?'<span class="badge green">ПОВТОРЕНО</span>':''}</p></div><div class="question-head-actions"><button class="btn small" data-action="navigate" data-page="summaries">← К списку</button></div></div>
      <div class="answer-tabs"><button class="answer-tab ${tab==='short'?'active':''}" data-action="setTab" data-tab="short">Кратко</button><button class="answer-tab ${tab==='long'?'active':''}" data-action="setTab" data-tab="long">Развёрнуто</button><button class="answer-tab ${tab==='cheat'?'active':''}" data-action="setTab" data-tab="cheat">Шпаргалка</button></div>
      <div class="study-workspace ${video?'has-video':''}">
        <section class="answer-panel"><div class="answer-label">${label}</div><div class="answer-content">${formatAnswer(content)}</div>${examSupport}<div class="answer-footer"><div class="answer-footer-actions"><button class="btn adhd-mode-btn small" data-action="adhdMode">${video?'СДВГ режим ↻':'СДВГ режим'}</button><button class="btn hard-mode-btn small" data-action="hardMode">Усложнённый режим</button></div><button class="btn ${isDone(q.id)?'quiet':'primary'} small" data-action="toggleDone" data-id="${q.id}">${isDone(q.id)?'✓ Выучено · снять отметку':'Отметить как выученное'}</button></div></section>
        ${video?`<aside class="adhd-video-panel"><div class="adhd-video-head"><div><div class="answer-label">СЛУЧАЙНАЯ ПАУЗА</div><p>${esc(video.title)}</p></div><button class="adhd-video-close" data-action="hideAdhdVideo" aria-label="Скрыть видео">×</button></div><div class="adhd-video-stage"><video controls playsinline preload="metadata" poster="${video.poster}" aria-label="Случайное видео для короткой паузы"><source src="${video.src}" type="video/mp4">Ваш браузер не поддерживает воспроизведение видео.</video></div><p class="adhd-video-hint">Можно включить звук, поставить на паузу или выбрать другой ролик.</p><button class="btn small adhd-another-btn" data-action="adhdMode">Другой ролик ↻</button></aside>`:''}
      </div>
      ${(() => { const module=DATA.lectures.find(x=>q.id>=x.range[0]&&q.id<=x.range[1]); return module?`<div class="lecture-shortcut"><div><strong>Теория по теме</strong><p>${esc(module.title)} · вопросы ${module.range[0]}–${module.range[1]}</p></div><button class="btn small" data-action="openLecture" data-id="${module.id}">Открыть раздел →</button></div>`:''; })()}
      <div class="prev-next">${previous?`<button class="btn small" data-action="openQuestion" data-id="${previous.id}">← ${String(previous.id).padStart(2,'0')} · ${esc(previous.title.slice(0,40))}${previous.title.length>40?'…':''}</button>`:'<span></span>'}${next?`<button class="btn small" data-action="openQuestion" data-id="${next.id}">${String(next.id).padStart(2,'0')} · ${esc(next.title.slice(0,40))}${next.title.length>40?'…':''} →</button>`:''}</div>${modal}`;
    typesetMath();
  }
  function renderLectures() {
    const modules = DATA.lectures || [];
    const modal = state.hardModeOpen ? `<div class="playful-modal-overlay" data-action="hardModeBackdrop" role="presentation"><section class="playful-modal" role="dialog" aria-modal="true" aria-labelledby="hardModeTitle"><button class="playful-modal-close" data-action="hardModeClose" aria-label="Закрыть">×</button><div class="eyebrow">УСЛОЖНЁННЫЙ РЕЖИМ</div><h2 id="hardModeTitle">перехочешь</h2><button class="btn primary" data-action="hardModeClose">Ладно</button></section></div>` : '';
    mainView.innerHTML = `${header('ТЕОРИЯ КУРСА','Теория по разделам','Собранные объяснения по основным темам курса. Используй их вместе с ответами на отдельные вопросы зачёта.')}
      <div class="lecture-intro"><strong>Как пользоваться этим разделом</strong><p>Сначала прочитай общий смысл темы, затем пройди ключевые пункты и формулы. В конце каждого блока можно открыть соответствующие вопросы зачёта.</p></div>
      <div class="lecture-grid">${modules.map((m,i)=>{
        const activeVideo = String(state.lectureVideoId) === String(m.id) && adhdClips[state.lectureVideoIndex] ? adhdClips[state.lectureVideoIndex] : null;
        return `<article class="lecture-card ${state.lectureFocus===m.id?'focused':''} ${activeVideo?'video-open':''}" id="lecture-${esc(m.id)}">
          <div class="lecture-card-layout ${activeVideo?'has-video':''}">
            <div class="lecture-main-content">
              <div class="lecture-card-top"><span class="lecture-index">${String(i+1).padStart(2,'0')}</span><span class="badge">ВОПРОСЫ ${m.range[0]}–${m.range[1]}</span></div>
              <h2>${esc(m.title)}</h2><p class="lecture-summary">${esc(m.summary)}</p>
              <div class="lecture-subtitle">Ключевые идеи</div><ul>${m.points.map(p=>`<li>${esc(p)}</li>`).join('')}</ul>
              <div class="lecture-subtitle">Основные формулы</div><div class="lecture-formulas">${m.formulas.map(f=>`<div class="lecture-formula"><strong>${esc(f.name)}</strong>${formulaMarkup(f.formula)}<p>${esc(f.meaning)}</p></div>`).join('')}</div>
              <div class="lecture-tip"><strong>На что обратить внимание</strong><p>${esc(m.tip)}</p></div>
              <div class="lecture-mode-controls"><button class="btn adhd-mode-btn small" data-action="lectureAdhdMode" data-id="${esc(m.id)}">${activeVideo?'СДВГ режим ↻':'СДВГ режим'}</button><button class="btn hard-mode-btn small" data-action="lectureHardMode" data-id="${esc(m.id)}">Усложнённый режим</button></div>
              <div class="lecture-questions"><span>Вопросы раздела</span><div>${Array.from({length:m.range[1]-m.range[0]+1},(_,j)=>m.range[0]+j).map(id=>`<button class="formula-link" data-action="openQuestion" data-id="${id}">${String(id).padStart(2,'0')}</button>`).join('')}</div></div>
            </div>
            ${activeVideo?`<aside class="adhd-video-panel lecture-video-panel"><div class="adhd-video-head"><div><div class="answer-label">СЛУЧАЙНАЯ ПАУЗА</div><p>${esc(activeVideo.title)}</p></div><button class="adhd-video-close" data-action="hideLectureVideo" aria-label="Скрыть видео">×</button></div><div class="adhd-video-stage"><video controls playsinline preload="metadata" poster="${activeVideo.poster}" aria-label="Случайное видео для короткой паузы"><source src="${activeVideo.src}" type="video/mp4">Ваш браузер не поддерживает воспроизведение видео.</video></div><p class="adhd-video-hint">Можно включить звук, поставить на паузу или выбрать другой ролик.</p><button class="btn small adhd-another-btn" data-action="lectureAdhdMode" data-id="${esc(m.id)}">Другой ролик ↻</button></aside>`:''}
          </div>
        </article>`;
      }).join('')}</div>${modal}`;
    if (state.lectureFocus) {
      const target = document.getElementById(`lecture-${state.lectureFocus}`);
      if (target) target.scrollIntoView({block:'start',behavior:'smooth'});
      state.lectureFocus = null;
    }
    typesetMath();
  }
    function activeCards() { return questions.filter(q=>state.flashExtras || !q.outsideTest); }
  function renderCards() {
    const list=activeCards();
    if(state.flashIndex>=list.length) state.flashIndex=0;
    const q=list[state.flashIndex];
    const known=state.knownCards.length;
    const showBack=state.flashFlipped;
    mainView.innerHTML = `${header('АКТИВНОЕ ПОВТОРЕНИЕ','Карточки','Сначала попробуй ответить без подсказки. Затем открой обратную сторону и оцени, насколько уверенно вспомнил материал.')}
      <div class="filter-row"><span class="badge blue">${list.length} карточек в колоде</span><label class="filter-check"><input id="flashExtras" type="checkbox" ${state.flashExtras?'checked':''}> Включить вопросы вне теста</label></div>
      <div class="flash-stage"><div class="flash-card"><div class="flash-top"><span>ВОПРОС ${String(q.id).padStart(2,'0')} / ${String(list.length).padStart(2,'0')}</span><span>${showBack?'ОТВЕТ':'ПОПРОБУЙ ВСПОМНИТЬ'}</span></div><div>${showBack?`<div class="eyebrow">${esc(q.sectionTitle)}</div><div class="flash-answer">${formatAnswer(q.short)}</div>`:`<h2 class="flash-question">${esc(q.title)}</h2><p class="page-subtitle">Сформулируй ответ вслух или запиши основные тезисы, а затем переверни карточку.</p>`}</div><div class="flash-bottom"><span class="badge ${showBack?'green':'blue'}">${state.knownCards.includes(q.id)?'УЖЕ ЗНАЮ':state.repeatCards.includes(q.id)?'НУЖНО ПОВТОРИТЬ':'В РАБОТЕ'}</span><div class="flash-controls">${showBack?`<button class="btn small" data-action="flashRepeat" data-id="${q.id}">Повторить</button><button class="btn primary small" data-action="flashKnow" data-id="${q.id}">Знаю ✓</button>`:`<button class="btn primary" data-action="flashFlip">Показать ответ</button>`}</div></div></div>
      <div class="flash-bottom" style="margin-top:12px"><button class="btn small" data-action="flashPrev">← Предыдущая</button><span class="page-subtitle" style="margin:0">Уверенно знаю: ${known}</span><button class="btn small" data-action="flashNext">Следующая →</button></div></div>`;
    $('#flashExtras').addEventListener('change',e=>{state.flashExtras=e.target.checked;state.flashIndex=0;state.flashFlipped=false;renderCards();});
    typesetMath();
  }
  function quizPool() {
    return quizBank.filter(item => {
      const related = getQuestion(item.topic);
      if (!state.quizExtras && related?.outsideTest) return false;
      if (state.quizTopic !== 'all' && related?.sectionId !== state.quizTopic) return false;
      return true;
    });
  }
  function renderQuizSetup() {
    const pool=quizPool();
    let requested=Math.max(1,Number(state.quizCount)||20);
    const countChoices=[10,15,20,30,40,50].filter(n=>n<=pool.length);
    if(pool.length>0 && !countChoices.includes(pool.length)) countChoices.push(pool.length);
    if(pool.length>0 && !countChoices.includes(requested)) state.quizCount=countChoices.filter(n=>n<=requested).pop() || countChoices[0];
    requested=Math.max(1,Number(state.quizCount)||20);
    const available=Math.min(requested,pool.length);
    const topicOptions=[['all','Все разделы'],...sections.map(section=>{const hasMain=quizBank.some(item=>item.topic>=section.range[0]&&item.topic<=section.range[1]&&!getQuestion(item.topic)?.outsideTest);return [section.id,section.title+(hasMain?'':' · вне теста')];})];
    const selectedTopic=state.quizTopic;
    const modeTitle=selectedTopic==='all'?'Смешанный квиз':sections.find(x=>x.id===selectedTopic)?.title || 'Выбранный раздел';
    mainView.innerHTML = `${header('ТРЕНИРОВКА И ПРОВЕРКА ЗНАНИЙ','Квиз по физике','Теперь попытки собираются из расширенного банка: темы и ответы перемешиваются независимо, а недавние вопросы временно исключаются из следующей попытки.')}\n      <section class="quiz-card quiz-setup"><div class="quiz-setup-heading"><div><div class="eyebrow">НАСТРОЙКА ПОПЫТКИ</div><h2>${esc(modeTitle)}</h2><p class="page-subtitle">В банке ${quizBank.length} заданий. В выбранной подборке доступно ${pool.length}.</p></div><span class="badge blue">СЛУЧАЙНАЯ СБОРКА</span></div>
      <div class="quiz-setup-grid"><label class="quiz-setting"><span>Тематика</span><select id="quizTopic">${topicOptions.map(([value,label])=>`<option value="${esc(value)}" ${selectedTopic===value?'selected':''}>${esc(label)}</option>`).join('')}</select><small>Можно охватить весь курс или тренировать один раздел.</small></label>
      <label class="quiz-setting"><span>Количество вопросов</span><select id="quizCount">${countChoices.sort((a,b)=>a-b).map(n=>`<option value="${n}" ${Number(state.quizCount)===n?'selected':''}>${n===pool.length&&![10,15,20,30,40,50].includes(n)?`Все доступные (${n})`:`${n} вопросов`}</option>`).join('')}</select><small>${pool.length ? `Максимум для этой подборки: ${pool.length}.` : 'В этой подборке пока нет заданий.'}</small></label></div>
      <label class="filter-check quiz-extra-toggle"><input id="quizExtras" type="checkbox" ${state.quizExtras?'checked':''}> Включать дополнительные вопросы вне теста (30–33, 49–50)</label>
      <div class="quiz-pool-stats"><div><strong>${pool.length}</strong><span>доступно в подборке</span></div><div><strong>${Math.min(available,pool.length)}</strong><span>в одной попытке</span></div><div><strong>${pool.filter(item=>state.quizRecentIds.includes(item.id)).length}</strong><span>недавно встречались</span></div></div>
      <p class="quiz-setup-note">Без повторов внутри одной попытки. Порядок вопросов и порядок четырёх вариантов ответа меняются каждый раз. Если банк по теме исчерпан, недавно встречавшиеся вопросы постепенно возвращаются.</p>
      <div class="quiz-actions"><button class="btn quiet" data-action="navigate" data-page="overview">На главную</button><button class="btn primary" data-action="quizStart" ${pool.length?'':'disabled'}>Собрать случайный вариант →</button></div></section>`;
    $('#quizTopic').addEventListener('change',e=>{state.quizTopic=e.target.value;renderQuizSetup();});
    $('#quizCount').addEventListener('change',e=>{state.quizCount=Number(e.target.value)||20;renderQuizSetup();});
    $('#quizExtras').addEventListener('change',e=>{state.quizExtras=e.target.checked;renderQuizSetup();});
  }
  function newQuiz() {
    const pool=quizPool();
    if(!pool.length){state.quizSession=[];state.quizFinished=false;renderQuizSetup();return;}
    const requested=Math.max(1,Number(state.quizCount)||20);
    const count=Math.min(requested,pool.length);
    const seen=new Set(state.quizRecentIds);
    let candidates=shuffle(pool.filter(item=>!seen.has(item.id)));
    if(candidates.length<count){
      const selected=new Set(candidates.map(item=>item.id));
      candidates=shuffle([...candidates,...pool.filter(item=>!selected.has(item.id))]);
    }
    const selected=candidates.slice(0,count);
    state.quizSession=selected.map(item=>{
      const answerOrder=shuffle(item.a.map((text,index)=>({text,correct:index===item.c})));
      return {...item,a:answerOrder.map(x=>x.text),c:answerOrder.findIndex(x=>x.correct)};
    });
    const usedIds=selected.map((item,index)=>item.id || `topic-${item.topic}-question-${quizBank.indexOf(item)}`);
    // Keep a rolling exclusion window across attempts and browser reloads.
    state.quizRecentIds=[...usedIds,...state.quizRecentIds.filter(id=>!usedIds.includes(id))].slice(0,Math.min(40,Math.max(20,count*2)));
    state.quizIndex=0; state.quizScore=0; state.quizChoice=null; state.quizFinished=false; state.quizRecorded=false;
    save();
    renderQuiz();
  }
  function renderQuiz() {
    if(!state.quizSession.length){renderQuizSetup();return;}
    if(state.quizFinished) {
      const score=state.quizScore; const total=state.quizSession.length; const percent=pct(score,total);
      if(!state.quizRecorded){state.quizRuns += 1; state.quizLast=percent; state.quizBest=Math.max(state.quizBest,percent); state.quizRecorded=true; save();}
      mainView.innerHTML = `${header('РЕЗУЛЬТАТ ТРЕНИРОВКИ','Квиз завершён', 'Это тренировочные вопросы по курсу, а не официальный тест преподавателя.')}\n        <section class="quiz-card"><div class="eyebrow">ТВОЙ РЕЗУЛЬТАТ</div><div class="result-score">${score}<small> / ${total}</small></div><div class="progress-track"><span style="width:${percent}%"></span></div><p class="page-subtitle">Правильных ответов: ${percent}%. ${percent>=80?'Хорошая база — переходи к устной практике.':percent>=60?'Неплохо. Повтори вопросы, где были ошибки.':'Посмотри краткие ответы по темам и попробуй ещё раз.'}</p><div class="quiz-actions"><button class="btn" data-action="quizSetup">Изменить параметры</button><button class="btn primary" data-action="quizRestart">Новый случайный вариант ↻</button></div></section>`;
      return;
    }
    const item=state.quizSession[state.quizIndex];
    const letters=['A','B','C','D'];
    const chosen=state.quizChoice;
    const section=sections.find(s=>item.topic>=s.range[0]&&item.topic<=s.range[1]);
    mainView.innerHTML = `${header('ПРОВЕРКА ЗНАНИЙ','Квиз по физике',`${state.quizSession.length} случайных вопросов · ${esc(section?.title || 'все темы')}. Пояснение появится после выбора ответа.`)}\n      <section class="quiz-card"><div class="quiz-top"><span>ВОПРОС ${state.quizIndex+1} ИЗ ${state.quizSession.length}</span><span>ПРАВИЛЬНО: ${state.quizScore}</span></div><div class="quiz-progress"><span style="width:${pct(state.quizIndex,state.quizSession.length)}%"></span></div><h2>${esc(item.q)}</h2><div class="quiz-options">${item.a.map((a,i)=>{let cl='';if(chosen!==null){if(i===item.c)cl='correct';else if(i===chosen)cl='wrong';}return `<button class="quiz-option ${cl}" data-action="quizChoose" data-choice="${i}" ${chosen!==null?'disabled':''}><span class="option-letter">${letters[i]}</span><span>${esc(a)}</span>${chosen!==null&&i===item.c?'<span style="margin-left:auto;color:var(--mint)">✓</span>':''}</button>`}).join('')}</div>
      ${chosen!==null?`<div class="quiz-feedback ${chosen===item.c?'good':'bad'}"><strong>${chosen===item.c?'Верно.':'Не совсем.'}</strong> ${esc(item.e)}</div>`:''}
      <div class="quiz-actions"><button class="btn quiet" data-action="quizSetup">Завершить попытку</button>${chosen!==null?`<button class="btn primary" data-action="quizNext">${state.quizIndex===state.quizSession.length-1?'Показать результат':'Следующий вопрос →'}</button>`:''}</div></section>`;
  }
  function renderOral() {
    const q=getQuestion(state.oralId) || testable[0];
    mainView.innerHTML = `${header('ПОДГОТОВКА К УСТНОМУ ОТВЕТУ','Устная практика','Случайный вопрос из списка зачёта. Попробуй дать связный ответ, а затем открой материал и проверь себя.')}
      <div class="filter-row"><span class="badge blue">Случайный вопрос</span><label class="filter-check"><input id="oralExtras" type="checkbox" ${state.oralExtras?'checked':''}> Включать вопросы вне теста</label><button class="btn small" data-action="oralNew">Другой вопрос ↻</button></div>
      <section class="quiz-card"><div class="eyebrow">ВОПРОС ${String(q.id).padStart(2,'0')} · ${esc(q.sectionTitle)}</div><h2 style="margin-top:10px">${esc(q.title)}</h2><p class="page-subtitle">Рекомендуемый порядок: определение → физический смысл → основные формулы → условия применимости → пример.</p>
      ${state.oralRevealed?`<div class="answer-panel" style="margin-top:20px"><div class="answer-label">Краткий ответ для сверки</div><div class="answer-content">${formatAnswer(q.short)}</div><div style="margin-top:14px"><button class="btn small" data-action="openQuestion" data-id="${q.id}">Открыть развёрнутый ответ →</button></div></div>`:''}
      <div class="quiz-actions"><button class="btn" data-action="oralReveal">${state.oralRevealed?'Скрыть ответ':'Показать ответ'}</button><div style="display:flex;gap:7px"><button class="btn small" data-action="oralRepeat" data-id="${q.id}">Повторить</button><button class="btn primary small" data-action="oralKnow" data-id="${q.id}">Знаю ✓</button></div></div></section>`;
    $('#oralExtras').addEventListener('change',e=>{state.oralExtras=e.target.checked;state.oralRevealed=false;pickOral();renderOral();});
    typesetMath();
  }
  function pickOral() {
    const pool=questions.filter(q=>state.oralExtras||!q.outsideTest);
    const candidates=pool.filter(q=>q.id!==state.oralId);
    state.oralId=(candidates[Math.floor(Math.random()*candidates.length)]||pool[0]).id;
  }
  function renderRoute() {
    const testDone=testable.filter(q=>isDone(q.id)).length;
    const extraDone=extras.filter(q=>isDone(q.id)).length;
    mainView.innerHTML = `${header('ПЛАН ПОДГОТОВКИ','Маршрут по курсу','Иди последовательно по разделам. Сначала основная программа из 44 вопросов, затем шесть дополнительных вопросов для устной части.')}
      <div class="stat-grid"><div class="stat-card"><div class="stat-label">Основная программа</div><div class="stat-value">${testDone}<small style="font-size:11px;color:var(--muted)">/ 44</small></div><div class="stat-note">отмечено как выученное</div></div><div class="stat-card"><div class="stat-label">Дополнительно</div><div class="stat-value">${extraDone}<small style="font-size:11px;color:var(--muted)">/ 6</small></div><div class="stat-note">устные вопросы вне теста</div></div><div class="stat-card"><div class="stat-label">Разделы</div><div class="stat-value">8</div><div class="stat-note">структура курса</div></div><div class="stat-card"><div class="stat-label">Общий прогресс</div><div class="stat-value">${pct(state.completed.length,50)}%</div><div class="stat-note">по всем вопросам</div></div></div>
      <div class="route-list">${sections.map((s,i)=>{const st=sectionStats(s);const outside=questions.filter(q=>q.sectionId===s.id&&q.outsideTest).length;return `<div class="route-section"><div class="route-num">${String(i+1).padStart(2,'0')}</div><div><h3>${esc(s.title)}</h3><p>${esc(s.subtitle)} · вопросы ${s.range[0]}–${s.range[1]}${outside?` · ${outside} вне теста`:''}</p></div><div class="route-progress">${st.done}/${st.total}<div class="progress-track"><span style="width:${st.percent}%"></span></div></div><button class="btn small" data-action="openQuestion" data-id="${questions.find(q=>q.sectionId===s.id&&!isDone(q.id))?.id || s.range[0]}">Начать →</button></div>`}).join('')}</div>
      <div class="note-box" style="margin-top:16px">Подсказка: после каждого вопроса отметь его как выученный только тогда, когда можешь самостоятельно объяснить определения и воспроизвести ключевые формулы.</div>`;
  }
  function renderFormulas() {
    const term=state.formulaSearch.trim().toLowerCase();
    const filtered=formulas.filter(f=>!term||`${f.group} ${f.name} ${f.formula} ${f.desc}`.toLowerCase().includes(term));
    const groups=[...new Set(filtered.map(f=>f.group))];
    mainView.innerHTML = `${header('СПРАВОЧНИК','Формулы','Подборка основных соотношений из ответов к зачёту. Нажми на номер вопроса, чтобы открыть соответствующий конспект.')}
      <div class="filter-row"><label class="section-search"><span class="search-glass">⌕</span><input id="formulaSearch" type="search" value="${esc(state.formulaSearch)}" placeholder="Поиск по формуле или названию…"></label><span class="badge">${filtered.length} записей</span></div>
      ${groups.map(g=>`<div class="section-heading"><div><h2>${esc(g)}</h2></div></div><div class="formula-grid">${filtered.filter(f=>f.group===g).map(f=>`<article class="formula-card"><span class="badge ${f.outsideTest?'amber':'blue'}">${f.outsideTest?'ВНЕ ТЕСТА':'ФОРМУЛА'}</span><h3>${esc(f.name)}</h3>${formulaMarkup(f.formula)}<p>${esc(f.desc)}</p><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:11px">${f.topics.map(id=>`<button class="formula-link" data-action="openQuestion" data-id="${id}">Вопрос ${id} →</button>`).join('')}</div></article>`).join('')}</div>`).join('') || '<div class="empty-state">Формул по этому запросу не найдено.</div>'}`;
    $('#formulaSearch').addEventListener('input',e=>{const pos=e.target.selectionStart;state.formulaSearch=e.target.value;renderFormulas();const el=$('#formulaSearch');el.focus();el.setSelectionRange(pos,pos);});
    typesetMath();
  }
  function renderProgress() {
    const testDone=testable.filter(q=>isDone(q.id)).length;
    mainView.innerHTML = `${header('СТАТИСТИКА','Прогресс подготовки','Отметки и результаты сохраняются локально в браузере на этом устройстве.')}
      <div class="stat-grid"><div class="stat-card"><div class="stat-label">Выучено</div><div class="stat-value">${state.completed.length}<small style="font-size:11px;color:var(--muted)">/ 50</small></div><div class="stat-note">все темы</div></div><div class="stat-card"><div class="stat-label">Основная часть</div><div class="stat-value">${testDone}<small style="font-size:11px;color:var(--muted)">/ 44</small></div><div class="stat-note">вопросы для теста</div></div><div class="stat-card"><div class="stat-label">Карточки «знаю»</div><div class="stat-value">${state.knownCards.length}</div><div class="stat-note">самооценка повторения</div></div><div class="stat-card"><div class="stat-label">Лучший квиз</div><div class="stat-value">${state.quizBest}%</div><div class="stat-note">${state.quizRuns} попыток</div></div></div>
      <div class="section-heading"><div><h2>Прогресс по разделам</h2><p>Отмечай вопрос как выученный после самостоятельного повторения.</p></div><button class="btn danger small" data-action="clearProgress">Сбросить прогресс</button></div>
      <div class="panel">${sections.map(s=>{const st=sectionStats(s);return `<div class="progress-section"><div class="progress-row"><span>${esc(s.title)}</span><small>${st.done} / ${st.total} · ${st.percent}%</small></div><div class="progress-track"><span style="width:${st.percent}%"></span></div></div>`}).join('')}</div>
      <div class="section-heading"><div><h2>Список вопросов</h2><p>Нажми на вопрос, чтобы открыть его.</p></div></div><div class="question-list">${questions.map(q=>questionRow(q)).join('')}</div>`;
  }
  function render() {
    renderNav();
    if(state.page==='overview') renderOverview();
    else if(state.page==='summaries') renderSummaries();
    else if(state.page==='lectures') renderLectures();
    else if(state.page==='question') renderQuestion();
    else if(state.page==='cards') renderCards();
    else if(state.page==='quiz') renderQuiz();
    else if(state.page==='oral') renderOral();
    else if(state.page==='route') renderRoute();
    else if(state.page==='formulas') renderFormulas();
    else if(state.page==='progress') renderProgress();
    $('#mainView').focus({preventScroll:true});
  }
  function navigate(page) { if(page==='quiz' && state.page!=='quiz'){state.quizSession=[];state.quizFinished=false;state.quizChoice=null;} state.page=page; if(page==='cards'){state.flashFlipped=false;} render(); closeMobileNav(); window.scrollTo({top:0,behavior:'smooth'}); }
  function openQuestion(id) { state.questionId=Number(id); state.lastQuestion=state.questionId; state.questionTab='short'; state.adhdVideoVisible=false; state.lectureVideoId=null; state.hardModeOpen=false; state.page='question'; save(); render(); closeMobileNav(); window.scrollTo({top:0,behavior:'smooth'}); }
  function toggleDone(id) { id=Number(id); if(isDone(id)) state.completed=state.completed.filter(x=>x!==id); else state.completed.push(id); state.completed=[...new Set(state.completed)].sort((a,b)=>a-b); save(); render(); }
  function openSearch() { searchOverlay.classList.add('open'); searchOverlay.setAttribute('aria-hidden','false'); globalSearch.value=''; state.searchQuery=''; renderSearchResults(); setTimeout(()=>globalSearch.focus(),0); }
  function closeSearch() { searchOverlay.classList.remove('open'); searchOverlay.setAttribute('aria-hidden','true'); }
  function renderSearchResults() {
    const t=state.searchQuery.trim().toLowerCase();
    if(!t){searchResults.innerHTML='<div class="search-empty">Начни вводить тему, название вопроса или формулу.</div>';return;}
    const qres=questions.filter(q=>`${q.id} ${q.title} ${q.sectionTitle} ${q.short} ${q.long}`.toLowerCase().includes(t)).slice(0,8);
    const fres=formulas.filter(f=>`${f.name} ${f.group} ${f.formula} ${f.desc}`.toLowerCase().includes(t)).slice(0,4);
    const lres=(DATA.lectures||[]).filter(m=>`${m.title} ${m.summary} ${m.points.join(' ')} ${m.formulas.map(x=>x.formula).join(' ')}`.toLowerCase().includes(t)).slice(0,3);
    searchResults.innerHTML=[...qres.map(q=>`<button class="search-result" data-action="searchOpenQuestion" data-id="${q.id}"><span class="question-number">${String(q.id).padStart(2,'0')}</span><span><strong>${esc(q.title)}</strong><small>${esc(q.sectionTitle)}${q.outsideTest?' · вне теста':''}</small></span></button>`),...fres.map(f=>`<button class="search-result" data-action="searchOpenFormula" data-id="${f.topics[0]}"><span class="feature-icon" style="margin:0">∑</span><span><strong>${esc(f.name)}</strong><small>${esc(f.formula)}</small></span></button>`),...lres.map(m=>`<button class="search-result" data-action="openLecture" data-id="${m.id}"><span class="feature-icon" style="margin:0">⌬</span><span><strong>${esc(m.title)}</strong><small>Теория по разделу · вопросы ${m.range[0]}–${m.range[1]}</small></span></button>`)].join('') || '<div class="search-empty">Совпадений нет.</div>';
  }
  function closeMobileNav(){ $('#sidebar').classList.remove('open'); $('#mobileScrim').classList.remove('open'); }

  document.addEventListener('click', e => {
    const el=e.target.closest('[data-action]'); if(!el)return;
    const action=el.dataset.action;
    if(action==='navigate'){navigate(el.dataset.page);}
    else if(action==='openQuestion'){openQuestion(el.dataset.id);}
    else if(action==='openLecture'){closeSearch();state.lectureFocus=el.dataset.id;state.page='lectures';render();closeMobileNav();}
    else if(action==='setTab'){state.questionTab=el.dataset.tab;renderQuestion();}
    else if(action==='adhdMode'){
      const candidates=adhdClips.map((_,i)=>i).filter(i=>i!==state.lastAdhdVideoIndex);
      const pool=candidates.length?candidates:adhdClips.map((_,i)=>i);
      const chosen=pool[Math.floor(Math.random()*pool.length)];
      state.lastAdhdVideoIndex=chosen; state.adhdVideoIndex=chosen; state.adhdVideoVisible=true; renderQuestion();
    }
    else if(action==='hideAdhdVideo'){state.adhdVideoVisible=false;renderQuestion();}
    else if(action==='lectureAdhdMode'){
      const candidates=adhdClips.map((_,i)=>i).filter(i=>i!==state.lastAdhdVideoIndex);
      const pool=candidates.length?candidates:adhdClips.map((_,i)=>i);
      const chosen=pool[Math.floor(Math.random()*pool.length)];
      state.lastAdhdVideoIndex=chosen; state.lectureVideoId=el.dataset.id; state.lectureVideoIndex=chosen; renderLectures();
    }
    else if(action==='hideLectureVideo'){state.lectureVideoId=null;state.lectureVideoIndex=-1;renderLectures();}
    else if(action==='lectureHardMode'){state.hardModeOpen=true;renderLectures();}
    else if(action==='hardMode'){state.hardModeOpen=true;renderQuestion();}
    else if(action==='hardModeClose'){state.hardModeOpen=false;state.page==='lectures'?renderLectures():renderQuestion();}
    else if(action==='hardModeBackdrop'){if(e.target===el){state.hardModeOpen=false;state.page==='lectures'?renderLectures():renderQuestion();}}
    else if(action==='toggleDone'){toggleDone(el.dataset.id);}
    else if(action==='openSearch'){openSearch();}
    else if(action==='closeSearch'){closeSearch();}
    else if(action==='searchOpenQuestion'){closeSearch();openQuestion(el.dataset.id);}
    else if(action==='searchOpenFormula'){closeSearch();openQuestion(el.dataset.id);}
    else if(action==='flashFlip'){state.flashFlipped=!state.flashFlipped;renderCards();}
    else if(action==='flashNext'){const list=activeCards();state.flashIndex=(state.flashIndex+1)%list.length;state.flashFlipped=false;renderCards();}
    else if(action==='flashPrev'){const list=activeCards();state.flashIndex=(state.flashIndex+list.length-1)%list.length;state.flashFlipped=false;renderCards();}
    else if(action==='flashKnow'){const id=Number(el.dataset.id);if(!state.knownCards.includes(id))state.knownCards.push(id);state.repeatCards=state.repeatCards.filter(x=>x!==id);if(!isDone(id))state.completed.push(id);save();state.flashIndex=(state.flashIndex+1)%activeCards().length;state.flashFlipped=false;renderCards();}
    else if(action==='flashRepeat'){const id=Number(el.dataset.id);if(!state.repeatCards.includes(id))state.repeatCards.push(id);state.knownCards=state.knownCards.filter(x=>x!==id);save();state.flashIndex=(state.flashIndex+1)%activeCards().length;state.flashFlipped=false;renderCards();}
    else if(action==='quizChoose'){if(state.quizChoice===null){state.quizChoice=Number(el.dataset.choice);if(state.quizChoice===state.quizSession[state.quizIndex].c)state.quizScore++;renderQuiz();}}
    else if(action==='quizNext'){if(state.quizIndex<state.quizSession.length-1){state.quizIndex++;state.quizChoice=null;renderQuiz();}else{state.quizFinished=true;renderQuiz();}}
    else if(action==='quizRestart'){newQuiz();}
    else if(action==='quizStart'){newQuiz();}
    else if(action==='quizSetup'){state.quizSession=[];state.quizFinished=false;state.quizChoice=null;renderQuizSetup();}
    else if(action==='oralNew'){pickOral();state.oralRevealed=false;renderOral();}
    else if(action==='oralReveal'){state.oralRevealed=!state.oralRevealed;renderOral();}
    else if(action==='oralKnow'){const id=Number(el.dataset.id);if(!isDone(id))state.completed.push(id);save();pickOral();state.oralRevealed=false;renderOral();}
    else if(action==='oralRepeat'){const id=Number(el.dataset.id);if(!state.repeatCards.includes(id))state.repeatCards.push(id);state.oralRevealed=true;save();renderOral();}
    else if(action==='clearProgress'){if(confirm('Сбросить все отметки, карточки и статистику квизов на этом устройстве?')){state.completed=[];state.knownCards=[];state.repeatCards=[];state.quizRuns=0;state.quizBest=0;state.quizLast=0;state.quizRecentIds=[];save();renderProgress();}}
  });
  globalSearch.addEventListener('input',e=>{state.searchQuery=e.target.value;renderSearchResults();});
  searchOverlay.addEventListener('click',e=>{if(e.target===searchOverlay)closeSearch();});
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openSearch();}
    if(e.key==='Escape'){closeSearch();if(state.hardModeOpen){state.hardModeOpen=false;state.page==='lectures'?renderLectures():renderQuestion();}}
    if(e.key==='Enter'&&document.activeElement===globalSearch){const first=searchResults.querySelector('[data-action]');if(first)first.click();}
  });
  $('#menuButton').addEventListener('click',()=>{$('#sidebar').classList.add('open');$('#mobileScrim').classList.add('open');});
  $('#mobileScrim').addEventListener('click',closeMobileNav);
  if(!state.oralId)state.oralId=testable[0].id;
  render();
  // If the user begins from the overview, prepare a random oral question for the practice tab.
  state.oralId=testable[Math.floor(Math.random()*testable.length)].id;
})();
