(() => {
  'use strict';
  const data = window.CATALOG;
  if (!data) { document.querySelector('#main').textContent = '资料未加载，请检查 public/catalog.js。'; return; }
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const topics = Object.keys(data.topicColors);
  const issueLabel = row => row.issueLabel || (row.issue ? `第${row.issue}期` : '期次未载明');
  const darkTopicColors={'安全与可信':'#ff9989','系统与算力':'#91baff','视觉与生成':'#c6a4ff','大模型与语言':'#73d6c3','智能体与决策':'#ffc176','科学与生命':'#70dcad','理论计算':'#b5c5dc'};
  const color = t => (document.documentElement.dataset.theme==='dark'?darkTopicColors[t]:data.topicColors[t]) || '#718097';
  const termNumber = t => Number(t.slice(0,4)) * 2 + (t.endsWith('秋') ? 1 : 0);
  const terms = [...new Set(data.events.map(e => e.term))].sort((a,b) => termNumber(a)-termNumber(b));
  const events = data.events.slice().sort((a,b) => termNumber(b.term)-termNumber(a.term) || b.issue-a.issue);
  const byId = new Map(events.map(e => [e.id,e]));
  const atlasUnits = new Map((window.ATLAS_LOCATIONS?.institutions || []).map(unit => [unit.id, unit]));
  const atlasUnitLectureIds = new Map((window.ATLAS_LOCATIONS?.institutions || []).map(unit => [unit.id, new Set(unit.lectureIds || [])]));
  const activeUnit = () => (state.unit ? atlasUnits.get(state.unit) : null);
  const state = {view:'intro',query:'',term:'',topics:[],scope:'linked',videoOnly:false,unit:'',limit:24,heat:'count',spotlight:0,tour:false,media:'portrait',atlas:'network'};
  const labels = {intro:['认识全球午餐会','午餐会简介'],overview:['交大全球午餐会','研究总览'],catalog:['查找一场讲座','讲座目录']};
  let hoverTimer, statusTimer, searchTimer, spotlightHover = false, playerTimer;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  // 同一件事常有好几种说法。先给常见换说法，再按字段权重做相关度排序。
  const SEARCH_ALIASES = {
    '午餐会':[''], '午餐':[''], '午间':[''], '讲座':[''], '报告':[''], '讲者':[''],
    '音乐':['语音','音频','声音','声学','语音编辑','music','audio','sound'],
    '声音':['语音','音频','声学','sound','audio','voice'],
    '语音':['speech','voice','audio','语音识别','speech recognition','ASR','语音合成','speech synthesis','TTS','语音处理','speech processing'],
    '视频':['回放','视觉','生成','video','videos','movie','film','影片','录像'],
    '电影':['视觉','生成','movie','film','video'],
    '机器人':['具身','具身智能','操作','3D感知','自动驾驶','机械臂','robot','robots','robotics','embodied ai','embodied intelligence','embodied artificial intelligence','eai'],
    '具身智能':['embodied AI','embodied intelligence','embodied artificial intelligence','EAI','physical AI','物理智能','具身'],
    '医疗':['医学','影像','健康','生物','medical','healthcare','health','medicine','clinical','临床'],
    '医学影像':['medical imaging','medical image','medical images','医学成像','影像医学','影像学','radiology','放射学'],
    '农业':['智慧农业','强化学习','agriculture','agricultural','farming'],
    '芯片':['算力','硬件','FPGA','GPU','chip','chips','semiconductor','semiconductors','integrated circuit','ic','集成电路','半导体','微芯片'],
    '隐私':['安全','可信','对抗','privacy','data privacy','data protection','information privacy','个人信息保护','数据隐私','隐私保护','隐私计算','privacy-preserving computation','privacy preserving computation','privacy computing','pets','privacy-enhancing technologies','privacy enhancing technologies','隐私增强技术'],
    '自动驾驶':['驾驶','BEV','感知','智能体','autonomous driving','self-driving','self driving','driverless','automated driving','autonomous vehicle','autonomous vehicles','无人驾驶','智能驾驶','自动驾驶汽车','辅助驾驶','adas'],
    '推荐':['推荐系统','个性化','recommendation','recommender system','recommender systems','recommendation system','recommendation systems','personalization','个性化推荐'],
    '大模型':['大语言模型','LLM','LLMs','语言模型','foundation model','foundation models','large language model','large language models','large model','large models','基础模型','基座模型','预训练大模型'],
    '人工智能':['AI','大模型','机器学习','machine learning','artificial intelligence','machine intelligence'],
    '机器学习':['ML','machine learning','统计学习','统计机器学习'],
    '深度学习':['DL','deep learning','深度神经网络','DNN','神经网络','neural network','neural networks'],
    '计算机视觉':['CV','computer vision','机器视觉','machine vision','视觉','vision'],
    '自然语言处理':['NLP','natural language processing','自然语言理解','natural language understanding','NLU','语言理解'],
    '强化学习':['RL','reinforcement learning','深度强化学习','deep reinforcement learning','DRL'],
    '图神经网络':['GNN','GNNs','graph neural network','graph neural networks'],
    '多模态':['multimodal','multi-modal','multi modal','多模态大模型','MLLM','LMM','VLM','vision-language model','vision language model','视觉语言模型','跨模态'],
    '生成式人工智能':['生成式AI','AIGC','generative AI','GenAI','generative artificial intelligence'],
    '智能体':['agent','agents','AI agent','AI agents','多智能体','multi-agent','multi agent'],
    '检索增强生成':['RAG','retrieval-augmented generation','retrieval augmented generation'],
    '安全':['可信','隐私','对抗','security','safety','cybersecurity','cyber security','information security','data security','network security','信息安全','网络安全','数据安全','可信计算'],
    '可信':['trust','trustworthy','trusted','trusted computing','可信计算'],
    '密码学':['cryptography','crypto','加密','密码'],
    '联邦学习':['联邦','联邦机器学习','联合学习','federated learning','federated','federated machine learning','FL'],
    '量子':['量子计算','量子性质','量子信息','量子技术','quantum','quantum computing','quantum information','quantum technology'],
    '图':['图神经网络','图论','图表示','graph','graph theory','graph neural network','graph neural networks','GNN','GNNs'],
    '算法':['algorithm','algorithms','算法设计','algorithm design'],
    '系统':['system','systems','计算机系统','computer system','computer systems'],
    '算力':['计算力','computing power','computing','compute','HPC','high performance computing','高性能计算'],
    '操作系统':['OS','operating system','operating systems','系统软件','system software'],
    '软件工程':['SE','software engineering','软件开发','software development'],
    '数据库':['DB','database','databases','DBMS','数据库系统'],
    '计算机网络':['computer network','computer networks','networking','网络'],
    '计算机体系结构':['computer architecture','体系结构','computer organization'],
    '人机交互':['HCI','human-computer interaction','human computer interaction','人机协同','human-ai collaboration','human ai collaboration'],
    '计算机图形学':['computer graphics','graphics','图形学','CG'],
    '机器翻译':['machine translation','MT','翻译'],
    '理论计算':['theoretical computer science','TCS','计算理论','理论计算机科学','theory'],
  };
  const SEARCH_FIELD_WEIGHTS = {
    title: 140,
    speaker: 120,
    categories: 72,
    summary: 42,
    videoTitle: 36,
    speakerBio: 8,
    speakerRole: 6,
  };
  const FUZZY_FIELD_TYPES = new Set(['title', 'speaker', 'categories', 'videoTitle', 'speakerRole']);
  const LOW_PINYIN_FIELD_TYPES = new Set(['speakerBio', 'speakerRole']);
  const LOW_FUZZY_FIELD_TYPES = new Set(['speakerRole']);
  const LOW_MATCH_FIELD_TYPES = new Set(['summary', 'videoTitle', 'speakerBio']);
  const LOW_MATCH_MIN_CJK = 5;
  const LOW_MATCH_MIN_WORDS = 4;
  const PINYIN_WEIGHT = 0.6;
  const PINYIN_INNER_WEIGHT = 0.4;
  const PINYIN_LOW_FIELD_FACTOR = 0.5;
  const FUZZY_WEIGHT = 0.15;
  const FUZZY_LOW_FIELD_FACTOR = 0.5;
  const CJK_RE = /[\u4e00-\u9fff]/;
  const pinyinFn = window.pinyinPro && window.pinyinPro.pinyin ? window.pinyinPro.pinyin : null;
  const pinyinCache = new Map();
  const EMPTY_PINYIN = { text: '', syllables: [] };
  function compactForMatch(value) {
    return String(value || '').toLocaleLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
  }
  function toPinyinData(value) {
    if (!pinyinFn) return EMPTY_PINYIN;
    const key = String(value || '');
    if (!key) return EMPTY_PINYIN;
    if (pinyinCache.has(key)) return pinyinCache.get(key);
    try {
      const syllables = [];
      for (const chunk of key.match(/[\u4e00-\u9fff]+/g) || []) {
        for (const piece of pinyinFn(chunk, { toneType: 'none', type: 'array' })) {
          const syllable = String(piece || '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, '');
          if (syllable) syllables.push(syllable);
        }
      }
      const result = { text: compactForMatch(syllables.join('')), syllables };
      pinyinCache.set(key, result);
      return result;
    } catch {
      pinyinCache.set(key, EMPTY_PINYIN);
      return EMPTY_PINYIN;
    }
  }
  function editDistance(left, right) {
    const a = Array.from(left);
    const b = Array.from(right);
    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 0; i < a.length; i++) {
      const current = [i + 1];
      for (let j = 0; j < b.length; j++) {
        current[j + 1] = Math.min(
          previous[j + 1] + 1,
          current[j] + 1,
          previous[j] + (a[i] === b[j] ? 0 : 1),
        );
      }
      previous = current;
    }
    return previous[b.length];
  }
  function fuzzyMinLength(token) {
    return CJK_RE.test(token) ? 3 : 5;
  }
  function fuzzyMatch(token, candidate) {
    if (!token || !candidate) return false;
    const minLength = fuzzyMinLength(token);
    if (token.length < minLength) return false;
    const maxDistance = token.length <= 4 ? 1 : 2;
    const words = candidate.split(' ').filter(word => word.length >= minLength);
    return words.some(word => {
      if (word[0] !== token[0]) return false;
      if (Math.abs(word.length - token.length) > maxDistance) return false;
      const distance = editDistance(token, word);
      if (distance <= 1) return true;
      return distance === 2 && token.slice(0, 3) === word.slice(0, 3);
    });
  }
  function fieldPinyin(field) {
    if (field.pyData === undefined) {
      field.pyData = field.hasCjk ? toPinyinData(field.raw) : EMPTY_PINYIN;
    }
    return field.pyData;
  }
  function pinyinMatchedSyllables(py, compactTerm) {
    if (!py || !py.text || !py.syllables || !compactTerm) return 0;
    let start;
    if (py.text === compactTerm || py.text.startsWith(compactTerm)) start = 0;
    else {
      start = py.text.indexOf(compactTerm);
      if (start < 0) return 0;
    }
    const end = start + compactTerm.length;
    let offset = 0;
    let count = 0;
    for (const syllable of py.syllables) {
      const next = offset + syllable.length;
      if (offset < end && next > start) count += 1;
      if (next >= end) break;
      offset = next;
    }
    return count;
  }
  function lowFieldTermAllowed(term) {
    const cjkRuns = String(term || '').match(/[\u4e00-\u9fff]+/g) || [];
    if (cjkRuns.some(run => [...run].length >= LOW_MATCH_MIN_CJK)) return true;
    const words = String(term || '').match(/[a-z0-9]+/gi) || [];
    return words.length >= LOW_MATCH_MIN_WORDS;
  }
  function pinyinFieldScore(field, compactTerm) {
    if (!field.hasCjk || !compactTerm || CJK_RE.test(compactTerm)) return 0;
    const py = fieldPinyin(field);
    if (!py.text && !py.syllables.length) return 0;
    const lowField = LOW_MATCH_FIELD_TYPES.has(field.type);
    const factor = LOW_PINYIN_FIELD_TYPES.has(field.type) ? PINYIN_LOW_FIELD_FACTOR : 1;
    if (py.text === compactTerm || py.text.startsWith(compactTerm)) {
      if (lowField && pinyinMatchedSyllables(py, compactTerm) < LOW_MATCH_MIN_CJK) return 0;
      return field.weight * PINYIN_WEIGHT * factor;
    }
    if (compactTerm.length >= 3 && py.syllables.some(syllable =>
      syllable === compactTerm || syllable.startsWith(compactTerm))) {
      if (lowField) return 0;
      return field.weight * PINYIN_INNER_WEIGHT * factor;
    }
    if (compactTerm.length < 4) return 0;
    if (py.text.includes(compactTerm)) {
      if (lowField && pinyinMatchedSyllables(py, compactTerm) < LOW_MATCH_MIN_CJK) return 0;
      return field.weight * PINYIN_INNER_WEIGHT * factor;
    }
    return 0;
  }
  const makeSearchField = (type, raw) => {
    const text = String(raw || '');
    const lower = text.toLocaleLowerCase();
    return {
      type,
      weight: SEARCH_FIELD_WEIGHTS[type],
      raw: text,
      text: lower,
      compact: compactForMatch(text),
      fuzzyText: lower.replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').trim(),
      hasCjk: CJK_RE.test(text),
      fuzzy: FUZZY_FIELD_TYPES.has(type),
      pyData: undefined,
    };
  };
  const searchFields = new Map(events.map(e => [e.id, [
    makeSearchField('title', e.title),
    makeSearchField('speaker', e.speaker),
    makeSearchField('categories', (e.categories || []).join(' ')),
    makeSearchField('summary', e.summary),
    makeSearchField('videoTitle', e.videoTitle),
    makeSearchField('speakerBio', e.speakerBio),
    makeSearchField('speakerRole', e.speakerRole),
  ].filter(field => field.text)]));
  const normalizeAliasText = value => String(value || '').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
  const ALIAS_GROUPS = new Map(Object.entries(SEARCH_ALIASES).map(([key, aliases]) => [
    normalizeAliasText(key),
    [...new Set((aliases || []).map(normalizeAliasText).filter(Boolean))],
  ]));
  const ALIAS_REVERSE = new Map();
  for (const [key, aliases] of ALIAS_GROUPS) {
    for (const alias of aliases) {
      if (alias === key) continue;
      if (!ALIAS_REVERSE.has(alias)) ALIAS_REVERSE.set(alias, new Set());
      ALIAS_REVERSE.get(alias).add(key);
    }
  }
  const MULTI_WORD_ALIASES = [...new Set([
    ...ALIAS_GROUPS.keys(),
    ...[...ALIAS_GROUPS.values()].flat(),
  ])].filter(alias => /\s/.test(alias)).sort((a, b) => b.length - a.length);
  const ALIAS_KEYS = [...ALIAS_GROUPS.keys()]
    .filter(key => key.length > 1 && CJK_RE.test(key))
    .sort((a, b) => b.length - a.length);
  const latinTermRegex = new Map();
  const regexEscape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function protectAliasPhrases(text) {
    let working = text;
    const placeholders = new Map();
    for (const phrase of MULTI_WORD_ALIASES) {
      if (!working.includes(phrase.split(' ')[0])) continue;
      const pattern = new RegExp(`(^|[^a-z0-9])(${regexEscape(phrase).replace(/\s+/g, '\\s+')})(?=$|[^a-z0-9])`, 'gi');
      working = working.replace(pattern, (match, prefix) => {
        const token = `\uE000${placeholders.size}\uE001`;
        placeholders.set(token, phrase);
        return `${prefix} ${token} `;
      });
    }
    return { text: working, placeholders };
  }
  function termMatches(text, term) {
    if (!text || !term) return false;
    if (!CJK_RE.test(term) && /[a-z0-9]/.test(term)) {
      let pattern = latinTermRegex.get(term);
      if (!pattern) {
        pattern = new RegExp(`(^|[^a-z0-9])${regexEscape(term)}(?=$|[^a-z0-9])`, 'i');
        latinTermRegex.set(term, pattern);
      }
      return pattern.test(text);
    }
    return text.includes(term);
  }
  function segmentChineseToken(token) {
    if (!CJK_RE.test(token) || ALIAS_GROUPS.has(token)) return [token];
    let rest = token;
    const parts = [];
    while (rest) {
      const key = ALIAS_KEYS.find(candidate => rest.startsWith(candidate));
      if (!key) return [token];
      parts.push(key);
      rest = rest.slice(key.length);
    }
    return parts.length > 1 ? parts : [token];
  }
  function buildQueryGroups(query) {
    const normalized = String(query || '').toLocaleLowerCase().trim()
      .replace(/([\u4e00-\u9fff])[与和及或](?=[\u4e00-\u9fff])/g, '$1 ')
      .replace(/([\u4e00-\u9fff])的(?=[\u4e00-\u9fff])/g, '$1 ')
      .replace(/\s*[与和及或]\s+/g, ' ')
      .replace(/[_\-—–/|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const protectedQuery = protectAliasPhrases(normalized);
    const tokens = [...new Set(
      protectedQuery.text.split(/[\s,，、/|_\-—–]+/).filter(Boolean)
        .map(token => protectedQuery.placeholders.get(token) || token)
        .flatMap(segmentChineseToken),
    )].filter(token => !['与', '和', '及', '或', '的'].includes(token));
    if (!tokens.length) return [];
    const directTokens = new Set(tokens);
    const groups = tokens.map(term => {
      const canonicalKeys = new Set();
      if (ALIAS_GROUPS.has(term)) canonicalKeys.add(term);
      else (ALIAS_REVERSE.get(term) || []).forEach(key => canonicalKeys.add(key));
      const aliases = [];
      canonicalKeys.forEach(key => {
        if (key !== term) aliases.push(key);
        for (const alias of ALIAS_GROUPS.get(key) || []) if (alias !== term) aliases.push(alias);
      });
      return [term, ...new Set(aliases.filter(alias => alias && !directTokens.has(alias)))];
    });
    let resolvedGroups = groups;
    if (groups.length > 1) {
      const aliasCount = new Map();
      groups.forEach(group => group.slice(1).forEach(alias => aliasCount.set(alias, (aliasCount.get(alias) || 0) + 1)));
      resolvedGroups = groups.map(group => [group[0], ...group.slice(1).filter(alias => aliasCount.get(alias) === 1)]);
    }
    if (resolvedGroups.length > 1) {
      const lowFieldPhrase = tokens.join(' ');
      if (!tokens.includes(lowFieldPhrase) && lowFieldTermAllowed(lowFieldPhrase)) {
        resolvedGroups = resolvedGroups.map(group => group.includes(lowFieldPhrase) ? group : [...group, lowFieldPhrase]);
      }
    }
    return resolvedGroups;
  }
  const queryGroupCache = new Map();
  function queryGroups(query) {
    const key = String(query || '').trim().toLocaleLowerCase();
    if (!queryGroupCache.has(key)) queryGroupCache.set(key, key ? buildQueryGroups(key) : []);
    return queryGroupCache.get(key);
  }
  function fieldScore(field, term, direct) {
    const compactTerm = compactForMatch(term);
    const lowField = LOW_MATCH_FIELD_TYPES.has(field.type);
    if (termMatches(field.text, term)) {
      if (lowField && !lowFieldTermAllowed(term)) return 0;
      let score = field.weight * (direct ? 1 : 0.45);
      if (direct && field.text === term) score += field.type === 'title' ? 60 : field.type === 'speaker' ? 50 : 10;
      return score;
    }
    if (!direct) return 0;
    const shortLatin = compactTerm.length <= 2 && !CJK_RE.test(compactTerm);
    if (shortLatin) return 0;
    const pyScore = pinyinFieldScore(field, compactTerm);
    if (pyScore) return pyScore;
    if (field.fuzzy && fuzzyMatch(compactTerm, field.fuzzyText)) {
      if (lowField && !lowFieldTermAllowed(term)) return 0;
      const factor = LOW_FUZZY_FIELD_TYPES.has(field.type) ? FUZZY_LOW_FIELD_FACTOR : 1;
      return field.weight * FUZZY_WEIGHT * factor;
    }
    return 0;
  }
  function scoreRow(row, groups) {
    const fields = searchFields.get(row.id) || [];
    let total = 0;
    for (const group of groups) {
      let best = 0;
      let directHit = false;
      for (let index = 0; index < group.length; index++) {
        const term = group[index];
        const direct = index === 0;
        for (const field of fields) {
          const score = fieldScore(field, term, direct);
          if (!score) continue;
          if (direct) directHit = true;
          if (score > best) best = score;
        }
      }
      if (!best) return null;
      total += best + (directHit ? 20 : 0);
    }
    return total;
  }
  function rowMatchesQuery(row, query) {
    if (!String(query || '').trim()) return true;
    const groups = queryGroups(query);
    if (!groups.length) return false;
    return scoreRow(row, groups) !== null;
  }
  const SEARCH_SUGGESTIONS = ['讲座', '语音', '联邦学习', '自动驾驶', '医学影像', '量子', '大模型'];
  function renderSearchEmpty() {
    const box = $('#searchEmpty');
    if (!box) return;
    const query = state.query.trim();
    if (!query || state.view !== 'overview' || filteredRows().length) {
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    box.hidden = false;
    box.innerHTML = `<span>没有找到“${esc(query)}”。</span><strong>可以试：</strong>` +
      SEARCH_SUGGESTIONS.map(word => `<button type="button" data-search-suggest="${esc(word)}">${esc(word)}</button>`).join('');
    box.querySelectorAll('[data-search-suggest]').forEach(button => button.onclick = () => {
      update({query: button.dataset.searchSuggest, term: '', topics: [], scope: 'linked', videoOnly: false}, `搜索“${button.dataset.searchSuggest}”`);
    });
  }
  function baseRows() {
    const unitLectureIds = state.unit ? atlasUnitLectureIds.get(state.unit) : null;
    return events.filter(e => (!unitLectureIds || unitLectureIds.has(e.id)) && (state.scope === 'all' || (state.scope === 'pending' ? e.status !== 'linked' : e.status === 'linked')) && rowMatchesQuery(e, state.query));
  }
  function filteredRows() { return baseRows().filter(e => (!state.term || e.term === state.term) && state.topics.every(t=>e.categories.includes(t)) && (!state.videoOnly || e.bvid)); }
  function chartRows() { return baseRows().filter(e=>e.status==='linked'); }
  const countTopic = (rows,t) => rows.filter(e=>e.categories.includes(t)).length;
  const tags = e => e.categories.map(t=>`<span class="tag" style="--tag-color:${color(t)}">${esc(t)}</span>`).join('');
  function initials(name) {
    if (!name) return '?';
    const cleaned = name.trim();
    if (/^[A-Za-z]/.test(cleaned)) return cleaned.split(/\s+/).filter(Boolean).slice(0,2).map(p=>p[0]).join('').toUpperCase();
    return [...cleaned][0];
  }
  function announce(message) { const el=$('#liveStatus');el.textContent=message;el.classList.add('visible');clearTimeout(statusTimer);statusTimer=setTimeout(()=>el.classList.remove('visible'),2200); }
  function setView(view) {
    const legacy = view==='distribution';
    if (legacy) view='overview';
    if (view==='intro' && !$('#introBody')) view='overview';
    state.view=view;
    const main=$('#main');if(main)main.dataset.view=view;
    $$('.view').forEach(el=>el.classList.toggle('active',el.id==='view-'+view));
    $$('.nav-item[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    $('#viewEyebrow').textContent=labels[view][0];$('#viewTitle').textContent=labels[view][1];
    hideHover();render();
    if(legacy)$('#atlasPanel').scrollIntoView({block:'start',behavior:'instant'});
    else window.scrollTo({top:0,behavior:'instant'});
  }
  function update(patch, message) { Object.assign(state,patch,{limit:24,spotlight:0}); hideHover();syncControls();render();if(message)announce(message); }
  function toggleTopic(topic) { const next=state.topics.includes(topic)?state.topics.filter(t=>t!==topic):[...state.topics,topic];update({topics:next},next.length?'已筛选同时包含所选主题的讲座':'已取消主题筛选'); }
  function setPair(a,b) { update({topics:[a,b]},'已筛选两个主题的交叉讲座'); }
  function clearUnitUrl() {
    try {
      const url = new URL(location.href);
      if (url.searchParams.has('unit')) {
        url.searchParams.delete('unit');
        history.replaceState(null, '', url);
      }
    } catch {}
  }
  function reset() {update({query:'',term:'',topics:[],scope:'linked',videoOnly:false,unit:''},'已恢复默认筛选');clearUnitUrl();}
  function syncControls(){ $('#search').value=state.query;$('#term').value=state.term;$('#scope').value=state.scope;$('#videoOnly').checked=state.videoOnly; }
  function renderSelection() {
    const unit=activeUnit();
    const chips=state.topics.map(t=>`<span class="selection-chip" style="--chip-color:${color(t)}">${esc(t)}<button data-remove-topic="${esc(t)}" aria-label="取消${esc(t)}筛选">×</button></span>`);
    if(unit)chips.unshift(`<span class="selection-chip">单位：${esc(unit.name)}<button id="removeUnit" aria-label="取消单位筛选">×</button></span>`);
    if(state.term)chips.unshift(`<span class="selection-chip">${esc(state.term)}<button id="removeTerm" aria-label="取消学期筛选">×</button></span>`);
    if(state.query.trim())chips.push(`<span class="selection-chip">${esc(state.query.trim())}<button id="removeQuery" aria-label="清除搜索">×</button></span>`);
    if(state.videoOnly)chips.push('<span class="selection-chip">已收录回放<button id="removeVideo" aria-label="取消回放筛选">×</button></span>');
    $('#selectionChips').innerHTML=chips.length?chips.join('')+(state.topics.length>1?'<span class="scope-note">同时包含所选主题</span>':''):`<span class="scope-note">${state.scope==='linked'?'只统计有公告或回放的讲座':state.scope==='all'?'全部记录 · 图表仅统计已核实讲座':'出处不足的旧记录 · 不纳入图表'}</span>`;
    $$('[data-remove-topic]').forEach(b=>b.onclick=()=>toggleTopic(b.dataset.removeTopic));
    if($('#removeUnit'))$('#removeUnit').onclick=()=>{update({unit:''});clearUnitUrl();};
    if($('#removeTerm'))$('#removeTerm').onclick=()=>update({term:''});
    if($('#removeQuery'))$('#removeQuery').onclick=()=>update({query:''});
    if($('#removeVideo'))$('#removeVideo').onclick=()=>update({videoOnly:false});
  }
  let guideTopic = topics[0];
  let guideFiltered = false, guideFilterTopic = null;

  function renderTopicGuide() {
    const guide = $('.topic-guide');
    if(state.topics.length===1 && state.topics[0]!==guideFilterTopic) guideTopic=state.topics[0];
    guideFilterTopic=state.topics.length===1?state.topics[0]:null;
    const filtering = Boolean(state.query || state.term || state.topics.length || state.videoOnly || state.scope !== 'linked');
    if (filtering !== guideFiltered) {
      guide.open = !filtering;
      guideFiltered = filtering;
    }
    const menu = $('#topicGuide');
    if (!menu.children.length) {
      menu.innerHTML = topics.map(t => `
        <button type="button" data-guide-topic="${esc(t)}" aria-controls="topicExample">
          <strong><i></i>${esc(t)}</strong>
          <span>${esc(notes[t].intro)}</span><b aria-hidden="true">›</b>
        </button>`).join('');
      menu.querySelectorAll('button').forEach(button => {
        button.onclick = () => {
          guideTopic = button.dataset.guideTopic;
          renderTopicGuide();
        };
      });
    }
    menu.querySelectorAll('button').forEach(button => {
      const t = button.dataset.guideTopic;
      button.style.setProperty('--topic',color(t));
      button.setAttribute('aria-pressed',String(t === guideTopic));
    });
    const note = notes[guideTopic];
    const sample = byId.get(note.event);
    const panel = $('#topicExample');
    panel.style.setProperty('--topic',color(guideTopic));
    panel.innerHTML = `
      <div class="tg-header">
        <h3>${esc(guideTopic)}</h3>
        <button class="text-button" id="guideCatalog">查看全部 ${countTopic(verified,guideTopic)} 场 →</button>
      </div>
      <p>${esc(note.definition)}</p>
      <h4>${esc(note.question)}</h4>
      <p>${esc(note.example)}</p>
      <button type="button" class="tg-sample" data-guide-event="${sample.id}">
        <span class="tg-face">${speakerMarkup(sample,true)}</span>
        <span class="tg-talk">
          <small>${esc(sample.speaker)} · ${esc(sample.term)} · ${esc(issueLabel(sample))}</small>
          <strong>${esc(sample.title)}</strong>
          <span>${esc(note.reading)}</span>
        </span>
        <span class="tg-open">${sample.bvid?'看回放':'看介绍'} ↗</span>
      </button>
      <a class="tg-reading" href="${esc(note.url)}" target="_blank" rel="noopener noreferrer">延伸阅读 · ${esc(note.source)} ↗</a>
      ${note.related ? `<button class="text-button tg-related" data-guide-event="${note.related}">${esc(note.relatedText)} ↗</button>` : ''}`;
    panel.querySelectorAll('[data-guide-event]').forEach(button => {
      button.onclick = () => openLecture(button.dataset.guideEvent);
    });
    $('#guideCatalog').onclick = () => {
      update({topics:[guideTopic],query:'',term:'',scope:'linked',videoOnly:false});
      setView('catalog');
    };
  }
  function renderMetrics(){
    const rows=filteredRows().filter(e=>e.status==='linked'), known=new Set(rows.flatMap(e=>e.speakers)).size;
    const multi=rows.filter(e=>e.categories.length>1).length, video=rows.filter(e=>e.bvid).length;
    const items=[['已收录讲座',rows.length,'场',state.scope==='linked'?'查看讲座目录':'仅统计可核实讲座','#536bec'],['涉及多个主题',multi,'场',rows.length?`${Math.round(multi/rows.length*100)}% 的讲座涉及多个主题`:'当前条件暂无记录','#9872cd'],['可看回放',video,'场','只看有回放的讲座','#4c9b86'],['讲者署名',known,'个',rows.some(e=>!e.speaker)?'未证实记录的缺项见核对报告':'同名只算一次，合讲分开算','#c69a5e']];
    $('#metrics').innerHTML=items.map(([label,value,unit,description,c],i)=>`<button class="metric glass" data-metric="${i}" style="--metric-color:${c}" aria-label="${label}${value}${unit}，点击查看"><span class="label">${label}</span><span class="value">${value}<small>${unit}</small></span><span class="description">${description}</span></button>`).join('');
    $$('[data-metric]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.metric);if(i===0)setView('catalog');else if(i===1){state.atlas='network';renderAtlas();$('#atlasPanel').scrollIntoView({block:'start',behavior:reducedMotion.matches?'instant':'smooth'});announce('已定位到七个主题的交叉图表');}else if(i===2){update({videoOnly:true});setView('catalog');}else{$('#speakerRibbon').scrollIntoView({block:'center',behavior:reducedMotion.matches?'instant':'smooth'});announce('可从讲者画像进入对应讲座');}});
  }
  function pairs(rows){ const list=[];topics.forEach((a,i)=>topics.slice(i+1).forEach(b=>{const count=rows.filter(e=>e.categories.includes(a)&&e.categories.includes(b)).length;if(count)list.push({a,b,count});}));return list.sort((a,b)=>b.count-a.count||a.a.localeCompare(b.a)); }
  function hash(text){let h=2166136261;for(const c of text){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
  // ——— 主题与时间：整合图表（交叉网络 / 时间表 / 变化曲线） ———
  const atlasModes = ['network','heat','line'];
  function atlasRows(){ return chartRows().filter(e=>!state.videoOnly||e.bvid); }
  function jumpToLectures(patch, message){
    update({query:state.query||'',scope:'linked',videoOnly:false,...patch}, message);
    setView('catalog');
  }
  let atlasJump = null;
  function atlasFocusHtml({label,sub,value,unit,sample,sampleLabel='代表讲座',sampleHint='',jumpLabel=''}){
    const hint = sample && sampleHint ? ` · ${sampleHint}` : '';
    return `<div class="heat-focus-label">${esc(label)}<small>${esc(sub)}</small></div><div class="heat-focus-value">${esc(value)}<small>${esc(unit)}</small></div><div class="heat-focus-example"><small>${esc(sampleLabel)}${esc(hint)}</small>${sample?`<button data-focus-event="${sample.id}">${esc(sample.title)}</button>`:'<span>当前条件下还没有收录这个组合的讲座。</span>'}${jumpLabel?'<button class="text-button atlas-jump" data-atlas-jump="1"></button>':''}</div>`;
  }
  function setAtlasFocus(data, jump=null){
    atlasJump = jump;
    const panel = $('#atlasFocus');
    if(!panel) return;
    panel.innerHTML = atlasFocusHtml(data);
    const jumpButton = panel.querySelector('[data-atlas-jump]');
    if(jumpButton){
      jumpButton.textContent = data.jumpLabel;
      jumpButton.onclick = () => { if(atlasJump) jumpToLectures(atlasJump); };
    }
    const sampleButton = panel.querySelector('[data-focus-event]');
    if(sampleButton) sampleButton.onclick = () => openLecture(sampleButton.dataset.focusEvent);
  }
  function atlasShell(mode){
    $$('#atlasTabs [data-atlas]').forEach(b=>{const on=b.dataset.atlas===mode;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;});
    const sub=$('#atlasSub'); if(sub) sub.hidden = mode!=='heat';
    const stage=$('#atlasStage');
    stage.className='atlas-stage mode-'+mode;
    if(mode==='network') stage.innerHTML='<div class="topic-map" id="topicMap" role="group" aria-label="主题交叉与讲座关系图"></div><div id="topicLegend" class="topic-legend"></div>';
    else if(mode==='heat') stage.innerHTML='<div class="heat-reading"><p class="chart-intro" id="heatDescription"></p><div id="heatScale" class="heat-scale" aria-label="时间表统一色阶"></div></div><div id="heatmap" class="heatmap"></div>';
    else stage.innerHTML='<div id="lineChart" class="ridge-chart"></div>';
  }
  function renderAtlas(){
    const mode = atlasModes.includes(state.atlas) ? state.atlas : 'network';
    state.atlas = mode;
    atlasShell(mode);
    if(mode==='network') paintNetwork();
    else if(mode==='heat') paintHeatmap();
    else paintLine();
  }
  function paintNetwork(){
    const rows=atlasRows().filter(e=>(!state.term||e.term===state.term));
    const positions=[{x:190,y:80},{x:470,y:56},{x:742,y:113},{x:720,y:293},{x:485,y:350},{x:215,y:326},{x:112,y:205}];
    const points=new Map(topics.map((t,i)=>[t,positions[i]]));
    const links=pairs(rows), max=Math.max(1,...links.map(l=>l.count));
    const currentRows=spotlightRows(), activeRow=currentRows.length?currentRows[state.spotlight%currentRows.length]:null;
    let svg='<svg viewBox="0 0 900 420" role="img" aria-label="七个编辑主题与讲座的交叉关系"><defs>';
    topics.forEach((t,i)=>{svg+=`<radialGradient id="cloud-${i}"><stop offset="0" stop-color="${color(t)}" stop-opacity=".15"/><stop offset="1" stop-color="${color(t)}" stop-opacity="0"/></radialGradient>`;});
    svg+='</defs>';
    topics.forEach((t,i)=>{const p=points.get(t);svg+=`<ellipse cx="${p.x}" cy="${p.y}" rx="148" ry="99" fill="url(#cloud-${i})"/><ellipse cx="${p.x}" cy="${p.y}" rx="109" ry="68" fill="none" stroke="${color(t)}" stroke-opacity=".1" stroke-width=".8" transform="rotate(${i%2?18:-16} ${p.x} ${p.y})"/>`;});
    links.forEach(l=>{const a=points.get(l.a),b=points.get(l.b),active=!state.topics.length||state.topics.every(t=>t===l.a||t===l.b);svg+=`<path class="network-link" data-pair-a="${esc(l.a)}" data-pair-b="${esc(l.b)}" d="M${a.x},${a.y} Q450,205 ${b.x},${b.y}" fill="none" stroke="${color(l.a)}" stroke-width="${1+l.count/max*4}" opacity="${active?.25:.055}" tabindex="0" role="button" aria-label="${l.a}与${l.b}共现${l.count}场"><title>${l.a} × ${l.b} · ${l.count} 场</title></path>`;});
    rows.forEach(e=>{
      const pp=e.categories.map(t=>points.get(t)).filter(Boolean);if(!pp.length)return;
      const center=pp.reduce((a,p)=>({x:a.x+p.x/pp.length,y:a.y+p.y/pp.length}),{x:0,y:0});
      const seed=hash(e.id),angle=(seed%360)*Math.PI/180,r=30+(seed%71),x=Math.max(26,Math.min(866,center.x+Math.cos(angle)*r)),y=Math.max(25,Math.min(395,center.y+Math.sin(angle)*r*.7));
      const selected=state.topics.every(t=>e.categories.includes(t));
      svg+=`<circle class="map-lecture${activeRow&&activeRow.id===e.id?' is-focus':''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${e.categories.length>1?3.7:2.8}" fill="${color(e.categories[0])}" opacity="${selected?.68:.12}" data-event="${e.id}" tabindex="0" role="button" aria-label="查看${esc(e.title)}"/>`;
    });
    topics.forEach(t=>{const p=points.get(t),n=countTopic(rows,t),active=state.topics.includes(t);svg+=`<g class="map-topic" data-topic="${esc(t)}" tabindex="0" role="button" aria-pressed="${active}" aria-label="筛选${t}，${n}场"><rect x="${p.x-66}" y="${p.y-16}" width="132" height="32" rx="16" fill="var(--solid)" stroke="${color(t)}" stroke-width="${active?2:1}" stroke-opacity="${active?1:.3}"/><circle cx="${p.x-52}" cy="${p.y}" r="3" fill="${color(t)}"/><text x="${p.x-42}" y="${p.y+4.3}" fill="${color(t)}" font-size="12.5" font-weight="600">${t}</text><text x="${p.x+52}" y="${p.y+4.3}" text-anchor="end" fill="var(--muted)" font-size="11">${n}</text></g>`;});
    if(!rows.length)svg+='<text x="450" y="210" text-anchor="middle" fill="var(--muted)" font-size="16">当前条件暂无讲座</text>';
    svg+='</svg>';
    const map=$('#topicMap');map.innerHTML=svg;
    const cross=rows.filter(e=>e.categories.length>1).length;
    $('#networkCount').textContent=`${rows.length} 场 · ${cross} 场交叉`;
    $('#topicLegend').innerHTML=topics.map(t=>`<button class="topic-button ${state.topics.includes(t)?'active':''}" style="--topic:${color(t)}" data-topic="${esc(t)}" aria-pressed="${state.topics.includes(t)}"><i></i>${esc(t)}<strong>${countTopic(rows,t)}</strong></button>`).join('');
    $('#atlasIntro').textContent='每一场讲座是一个小圆点，落在它所属的主题之间；连线越粗，两个主题共同出现的讲座越多。点圆点看讲座，点连线筛选同时涉及两个主题的讲座。';
    $('#atlasFootnote').textContent=`${rows.length} 场${state.term?`（${state.term}）`:''} · ${cross} 场跨主题 · 节点位置为关系示意，连线粗细表示共享讲座数`;
    $('#atlasJumpAll').textContent=state.topics.length?'查看匹配讲座 →':'进入讲座目录 →';
    const defaultItem=()=>{
      if(state.topics.length){
        const list=rows.filter(e=>state.topics.every(t=>e.categories.includes(t)));
        return {data:{label:state.topics.join(' × '),sub:'当前选中的主题组合',value:list.length,unit:'场讲座同时带有所选标签',sample:list[0],jumpLabel:`查看这 ${list.length} 场讲座 →`},jump:{term:state.term||'',topics:state.topics}};
      }
      const list=rows.filter(e=>e.categories.length>1);
      return {data:{label:'七个主题 · 交叉总览',sub:'带两个及以上主题标签的讲座',value:cross,unit:`场跨主题 · 共 ${rows.length} 场`,sample:list[0]||rows[0],jumpLabel:`查看全部 ${rows.length} 场讲座 →`},jump:{term:state.term||'',topics:[]}};
    };
    const showDefault=()=>{const item=defaultItem();setAtlasFocus(item.data,item.jump);};
    showDefault();
    bindTopics(map);bindTopics($('#topicLegend'));bindEvents(map);bindPairs(map);bindNetworkFeedback();
    map.querySelectorAll('.network-link').forEach(el=>{
      const a=el.dataset.pairA,b=el.dataset.pairB,list=rows.filter(e=>e.categories.includes(a)&&e.categories.includes(b));
      const enter=()=>setAtlasFocus({label:`${a} × ${b}`,sub:'两个主题共同出现的讲座',value:list.length,unit:'场共现 · 点击连线筛选',sample:list[0],jumpLabel:`查看这 ${list.length} 场讲座 →`},{term:state.term||'',topics:[a,b]});
      const leave=()=>showDefault();
      el.addEventListener('mouseenter',enter);el.addEventListener('focus',enter);el.addEventListener('mouseleave',leave);el.addEventListener('blur',leave);
    });
    const topicHover=(el)=>{
      const t=el.dataset.topic,list=rows.filter(e=>e.categories.includes(t));
      const enter=()=>setAtlasFocus({label:t,sub:'单个主题的全部讲座',value:list.length,unit:'场关联讲座 · 点击主题筛选',sample:list[0],jumpLabel:`查看该主题 ${list.length} 场讲座 →`},{term:state.term||'',topics:[t]});
      const leave=()=>showDefault();
      el.addEventListener('mouseenter',enter);el.addEventListener('focus',enter);el.addEventListener('mouseleave',leave);el.addEventListener('blur',leave);
    };
    map.querySelectorAll('.map-topic').forEach(topicHover);
    $('#topicLegend').querySelectorAll('[data-topic]').forEach(topicHover);
    map.querySelectorAll('.map-lecture').forEach(el=>{
      const row=byId.get(el.dataset.event);if(!row)return;
      const enter=()=>setAtlasFocus({label:row.speaker||'旧记录未提供姓名',sub:`${row.term} · ${issueLabel(row)} · ${row.categories.join(' / ')}`,value:row.categories.length,unit:'个主题标签 · 点击圆点看讲座',sample:row,sampleLabel:'这场讲座',sampleHint:'点击标题打开介绍'});
      const leave=()=>showDefault();
      el.addEventListener('mouseenter',enter);el.addEventListener('focus',enter);el.addEventListener('mouseleave',leave);el.addEventListener('blur',leave);
    });
  }
  function bindNetworkFeedback(){
    const root=$('#topicMap');
    function clear(){root.classList.remove('network-focusing');root.querySelectorAll('.network-muted,.network-emphasis').forEach(el=>el.classList.remove('network-muted','network-emphasis'));highlightRidges([]);}
    function focus(selected,id){
      root.classList.add('network-focusing');
      highlightRidges(selected);
      root.querySelectorAll('.map-lecture').forEach(el=>{const e=byId.get(el.dataset.event),active=id?e.id===id:selected.every(t=>e.categories.includes(t));el.classList.toggle('network-muted',!active);el.classList.toggle('network-emphasis',active);});
      root.querySelectorAll('.network-link').forEach(el=>{const active=selected.length===1?[el.dataset.pairA,el.dataset.pairB].includes(selected[0]):selected.includes(el.dataset.pairA)&&selected.includes(el.dataset.pairB);el.classList.toggle('network-muted',!active);el.classList.toggle('network-emphasis',active);});
      root.querySelectorAll('.map-topic').forEach(el=>{const active=selected.includes(el.dataset.topic);el.classList.toggle('network-muted',!active);el.classList.toggle('network-emphasis',active);});
    }
    const targets=[...root.querySelectorAll('[data-topic],[data-event],[data-pair-a]'),...$('#topicLegend').querySelectorAll('[data-topic]')];
    targets.forEach(el=>{
      const enter=()=>{if(el.dataset.event){const row=byId.get(el.dataset.event);focus(row.categories,row.id);}else if(el.dataset.pairA)focus([el.dataset.pairA,el.dataset.pairB]);else focus([el.dataset.topic]);};
      el.addEventListener('mouseenter',enter);el.addEventListener('focus',enter);el.addEventListener('mouseleave',clear);el.addEventListener('blur',clear);
    });
  }
  function highlightRidges(selected,term=''){
    $$('.ridge-band').forEach(el=>{const active=!selected.length||selected.includes(el.dataset.bandTopic);el.classList.toggle('ridge-hover-muted',!active);el.classList.toggle('ridge-hover-focus',selected.length>0&&active);});
    $$('[data-ridge-term]').forEach(el=>el.classList.toggle('ridge-point-focus',Boolean(term)&&el.dataset.ridgeTerm===term&&selected.includes(el.dataset.ridgeTopic)));
  }
  function bindTopics(root){root.querySelectorAll('[data-topic]').forEach(el=>{el.onclick=()=>toggleTopic(el.dataset.topic);if(el.tagName.toLowerCase()!=='button')el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleTopic(el.dataset.topic);}};});}
  function bindPairs(root){root.querySelectorAll('[data-pair-a]').forEach(el=>{const fn=()=>{if(state.atlas!=='network')state.atlas='network';setPair(el.dataset.pairA,el.dataset.pairB);};el.onclick=fn;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fn();}};});}
  function bindEvents(root){root.querySelectorAll('[data-event]').forEach(el=>{const row=byId.get(el.dataset.event);if(!row)return;el.onclick=()=>openLecture(row.id);if(!['button','article'].includes(el.tagName.toLowerCase()))el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openLecture(row.id);}};el.onmouseenter=e=>{hoverTimer=setTimeout(()=>showEventHover(row,e.clientX,e.clientY),120);};el.onmousemove=e=>positionHover(e.clientX,e.clientY);el.onmouseleave=hideHover;el.onfocus=()=>{const r=el.getBoundingClientRect();showEventHover(row,r.right,r.top);};el.onblur=hideHover;});}
  function positionHover(x,y){const tip=$('#hoverCard');if(tip.hidden)return;const box=tip.getBoundingClientRect();tip.style.left=Math.max(12,Math.min(x+18,innerWidth-box.width-12))+'px';tip.style.top=Math.max(12,Math.min(y+16,innerHeight-box.height-12))+'px';}
  function showHover(markup,x,y){const tip=$('#hoverCard');tip.innerHTML=markup;tip.hidden=false;positionHover(x,y);}
  function showEventHover(row,x,y){if($('dialog[open]'))return;showHover(`<div class="hover-header">${speakerImage(row)?speakerMarkup(row):''}<div><strong>${esc(row.speaker||'旧记录未提供姓名')}</strong><small>${esc(row.term)} · ${issueLabel(row)}</small></div></div><h3>${esc(row.title)}</h3><p>${esc(row.summary?row.summary.slice(0,110)+(row.summary.length>110?'…':''):'旧记录缺少本场出处，点击查看具体核对情况。')}</p><div class="tags">${tags(row)}</div><div class="tip-hint">点击阅读介绍${row.bvid?' · 可加载站内回放':''}</div>`,x,y);}
  function hideHover(){clearTimeout(hoverTimer);$('#hoverCard').hidden=true;}
  function selectTermTopic(term,topic) { update({term,topics:[topic]},`已筛选 ${term} · ${topic}`); }
  function paintHeatmap(){
    const rows=atlasRows();
    const left=146,top=64,cw=69,ch=47,width=left+terms.length*cw+10,height=top+topics.length*ch+7;
    const counts=topics.map(t=>terms.map(term=>rows.filter(e=>e.term===term&&e.categories.includes(t)).length));
    const totals=terms.map(term=>rows.filter(e=>e.term===term).length);
    const peak=Math.max(1,...counts.flat()),dark=document.documentElement.dataset.theme==='dark';
    const palette=dark?['#25394a','#294757','#30586a','#3d6b80','#56869b','#7aa1b5','#b2cbdc']:['#f3f6f8','#e6eef2','#d3e3e9','#b4cedb','#91b2c8','#698da9','#426683'];
    const shade=ratio=>palette[Math.min(6,Math.max(0,Math.ceil(ratio*6)))];
    $('#atlasIntro').textContent=state.heat==='count'
      ?'横向读学期，纵向看主题。每一格是该主题在该学期收录的场次，可切换「场次 / 学期内占比」，所有格子共用同一套色阶；悬停看示例，点击格子筛选讲座。'
      :'横向读学期，纵向看主题。每一格是该主题在该学期收录讲座中的占比，可切换「场次 / 学期内占比」；悬停看示例，点击格子筛选讲座。';
    $('#heatScale').innerHTML='<span>少</span>'+palette.map(c=>`<i style="background:${c}"></i>`).join('')+`<span>${state.heat==='count'?peak+' 场':'100%'}</span>`;
    let svg=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="七个主题与${terms.length}个学期的热力矩阵，统一${state.heat==='count'?'场次':'占比'}色阶"><rect id="crossRow" class="cross-line" x="0" y="0" width="${width}" height="${ch}" rx="7"/><rect id="crossCol" class="cross-line" x="0" y="0" width="${cw}" height="${height}" rx="7"/>`;
    svg+='<text x="7" y="23" fill="var(--muted)" font-size="10">主题</text><text x="7" y="43" fill="var(--soft)" font-size="9">一场可有多个主题</text>';
    terms.forEach((term,j)=>{
      const x=left+j*cw+cw/2,selected=state.term===term;
      svg+=`<text class="heat-axis" data-axis-col="${j}" x="${x}" y="20" text-anchor="middle" fill="${selected?'var(--blue)':'var(--text)'}" font-size="12" font-weight="${selected?650:500}">${term}</text><text x="${x}" y="40" text-anchor="middle" fill="var(--muted)" font-size="9">共 ${totals[j]} 场</text>`;
      if(j>0&&term.slice(0,4)!==terms[j-1].slice(0,4))svg+=`<line x1="${left+j*cw-1}" y1="49" x2="${left+j*cw-1}" y2="${height-3}" stroke="var(--line)" stroke-width=".6" stroke-dasharray="2 5"/>`;
    });
    topics.forEach((topic,i)=>{
      const y=top+i*ch;
      svg+=`<circle cx="10" cy="${y+20}" r="3" fill="${color(topic)}"/><text class="heat-axis" data-axis-row="${i}" x="21" y="${y+24}" fill="${state.topics.includes(topic)?'var(--blue)':'var(--text)'}" font-size="12" font-weight="500">${topic}</text>`;
      terms.forEach((term,j)=>{
        const n=counts[i][j],share=totals[j]?n/totals[j]:0,ratio=state.heat==='count'?n/peak:share,selected=state.term===term&&state.topics.includes(topic),x=left+j*cw+4;
        svg+=`<g class="heat-cell" data-heat-term="${term}" data-heat-topic="${topic}" data-row="${i}" data-col="${j}" data-count="${n}" data-share="${Math.round(share*100)}" tabindex="0" role="button" aria-label="${term}，${topic}，${n}场，占${Math.round(share*100)}%"><rect x="${x}" y="${y+4}" width="${cw-9}" height="${ch-8}" rx="6" fill="${shade(ratio)}" stroke="${selected?'var(--blue)':n?'transparent':'var(--line)'}" stroke-width="${selected?2:.5}"/><text x="${x+(cw-9)/2}" y="${y+ch/2+4}" text-anchor="middle" fill="${!n?'var(--soft)':dark?(ratio>.65?'#172e42':'#dcebf5'):(ratio>.65?'#fff':'#304d63')}" font-weight="${n?550:400}">${state.heat==='count'?n:Math.round(share*100)+'%'}</text></g>`;
      });
    });
    $('#heatmap').innerHTML=svg+'</svg>';
    $('#heatDescription').textContent=state.heat==='count'
      ?`一列是一个学期。颜色越${dark?'亮':'深'}，这个主题的讲座越多。点击格子筛选讲座。`
      :'每格显示这个主题占当学期收录讲座的百分比。点击格子筛选讲座。';
    $('#atlasFootnote').textContent=(state.heat==='count'?`统一尺度 0—${peak} 场 · 0 表示当前资料未收录对应讲座`:'一场讲座可以计入多个主题，同一学期各主题占比之和可能超过 100%')+' · 悬停看示例 · 点击格子筛选';
    $('#atlasJumpAll').textContent='进入讲座目录 →';
    $$('#atlasSub [data-heat]').forEach(b=>{b.classList.toggle('active',b.dataset.heat===state.heat);b.setAttribute('aria-pressed',String(b.dataset.heat===state.heat));});
    const cells=[...$('#heatmap').querySelectorAll('.heat-cell')];
    const cellItem=el=>{
      const term=el.dataset.heatTerm,topic=el.dataset.heatTopic,list=rows.filter(r=>r.term===term&&r.categories.includes(topic));
      return {data:{label:`${topic} · ${term}`,sub:'时间表单元格 · 点击格子筛选',value:Number(el.dataset.count),unit:`场 · 占该学期 ${el.dataset.share}%`,sample:list[0],jumpLabel:`查看这 ${list.length} 场讲座 →`},jump:{term,topics:[topic]}};
    };
    const selected=cells.find(el=>el.dataset.heatTerm===state.term&&state.topics.includes(el.dataset.heatTopic));
    const example=cells.slice().sort((a,b)=>Number(b.dataset.count)-Number(a.dataset.count)||termNumber(b.dataset.heatTerm)-termNumber(a.dataset.heatTerm))[0];
    const fallback=selected||example;
    const showDefault=()=>{if(fallback){const item=cellItem(fallback);setAtlasFocus(item.data,item.jump);}};
    cells.forEach(el=>{
      const apply=()=>selectTermTopic(el.dataset.heatTerm,el.dataset.heatTopic);
      const focus=()=>{const rr=$('#crossRow'),cc=$('#crossCol');rr.setAttribute('y',top+Number(el.dataset.row)*ch);cc.setAttribute('x',left+Number(el.dataset.col)*cw);rr.classList.add('visible');cc.classList.add('visible');$$('.heat-axis').forEach(a=>a.classList.toggle('focused',a.dataset.axisRow===el.dataset.row||a.dataset.axisCol===el.dataset.col));const item=cellItem(el);setAtlasFocus(item.data,item.jump);};
      const blur=()=>{$('#crossRow')?.classList.remove('visible');$('#crossCol')?.classList.remove('visible');$$('.heat-axis').forEach(a=>a.classList.remove('focused'));hideHover();showDefault();};
      el.onclick=apply;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();apply();}};
      el.onmouseenter=e=>{focus();const {heatTerm,heatTopic,count,share,col}=el.dataset;const value=totals[col]?`共 ${totals[col]} 场，其中 ${count} 场涉及这个主题，占 ${share}%`:'没有符合条件的讲座';showHover(`<h3>${esc(heatTerm)} · ${esc(heatTopic)}</h3><p>${value}</p>`,e.clientX,e.clientY);};
      el.onfocus=focus;el.onmouseleave=blur;el.onblur=blur;
    });
    showDefault();
  }
  function paintLine(){
    const rows=atlasRows();
    const width=850,height=396,left=113,right=815,step=(right-left)/Math.max(1,terms.length-1),gap=49,first=58,amp=36;
    const values=topics.map(t=>terms.map(term=>rows.filter(e=>e.term===term&&e.categories.includes(t)).length));
    const peak=Math.max(1,...values.flat());
    const baseLast=first+gap*(topics.length-1);
    let svg=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="七个主题逐学期场次变化曲线，每个主题一条平滑曲线并共用刻度，峰值${peak}场"><defs>`;
    topics.forEach((t,i)=>svg+=`<linearGradient id="line-fill-${i}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${color(t)}" stop-opacity=".36"/><stop offset="1" stop-color="${color(t)}" stop-opacity=".03"/></linearGradient>`);
    svg+='</defs>';
    svg+=`<text x="${right}" y="14" text-anchor="end" fill="var(--muted)" font-size="10">各行刻度相同 · 最高 ${Math.max(...values.flat())} 场</text>`;
    terms.forEach((term,j)=>{
      const x=left+j*step,on=state.term===term;
      svg+=`<line x1="${x}" y1="24" x2="${x}" y2="${baseLast+8}" stroke="${on?'var(--blue)':'var(--grid)'}" stroke-width="${on?1.3:.7}" stroke-dasharray="${on?'0':'2 5'}" opacity="${on?.6:.8}"/><text x="${x}" y="${baseLast+28}" text-anchor="middle" fill="${on?'var(--blue)':'var(--muted)'}" font-size="10.5" font-weight="${on?650:400}">${term}</text>`;
    });
    topics.forEach((t,i)=>{
      const y=first+i*gap,dim=state.topics.length>0&&!state.topics.includes(t),on=state.topics.includes(t),v=values[i];
      let line=`M${left},${(y-v[0]/peak*amp).toFixed(1)}`;
      for(let j=1;j<terms.length;j++){
        const x=left+j*step,prev=x-step,py=y-v[j-1]/peak*amp,ny=y-v[j]/peak*amp;
        line+=` C${(prev+step/3).toFixed(1)},${py.toFixed(1)} ${(x-step/3).toFixed(1)},${ny.toFixed(1)} ${x.toFixed(1)},${ny.toFixed(1)}`;
      }
      svg+=`<g class="ridge-band${dim?' is-dim':''}${on?' is-on':''}" data-band-topic="${esc(t)}" opacity="${dim?.26:1}">`;
      svg+=`<text x="0" y="${y+4}" fill="${color(t)}" font-size="12" font-weight="550" data-topic="${esc(t)}" tabindex="0" role="button" style="cursor:pointer">${esc(t)}</text>`;
      svg+=`<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" stroke="${color(t)}" stroke-opacity=".32" stroke-width=".8"/>`;
      svg+=`<path class="ridge-fill" d="${line} L${right},${y} L${left},${y} Z" fill="url(#line-fill-${i})"/>`;
      svg+=`<path d="${line}" fill="none" stroke="${color(t)}" stroke-width="${on?2.6:2}" stroke-linecap="round" stroke-linejoin="round"/>`;
      v.forEach((n,j)=>{
        const x=left+j*step,py=y-n/peak*amp,focusDot=state.term===terms[j]&&on&&n>0;
        svg+=`<circle class="line-point${n?'':' is-zero'}${focusDot?' is-focus':''}" cx="${x.toFixed(1)}" cy="${py.toFixed(1)}" r="${focusDot?5:(n?3.2:2.4)}" fill="${n?color(t):'var(--solid)'}" stroke="${n?'var(--solid)':color(t)}" stroke-width="${n?1.1:1}" data-line-topic="${esc(t)}" data-line-term="${terms[j]}" data-value="${n}" tabindex="${n?0:-1}" role="button" aria-label="${terms[j]}，${t}，${n}场"><title>${terms[j]} · ${t} · ${n} 场</title></circle>`;
      });
      svg+='</g>';
    });
    svg+='</svg>';
    const chart=$('#lineChart');chart.innerHTML=svg;
    $('#atlasIntro').textContent='七个主题各占一条横向基线，每一行是一条平滑的场次曲线：山峰越高，说明这个主题在该学期收录的讲座越多。点击数据点筛选讲座，再用下方按钮进入讲座目录。';
    $('#atlasFootnote').textContent=`各行刻度相同 · 最高 ${peak} 场 · ${terms.length} 个已收录学期 · 0 表示该学期未收录此主题 · 多标签讲座会在多条线上各计一次`;
    $('#atlasJumpAll').textContent='进入讲座目录 →';
    const pointItem=(topic,term)=>{
      const list=rows.filter(e=>e.term===term&&e.categories.includes(topic));
      const total=rows.filter(e=>e.term===term).length,share=total?Math.round(list.length/total*100):0;
      return {data:{label:`${topic} · ${term}`,sub:'变化曲线数据点 · 点击数据点筛选',value:list.length,unit:`场 · 占该学期 ${share}%`,sample:list[0],jumpLabel:list.length?`查看这 ${list.length} 场讲座 →`:''},jump:list.length?{term,topics:[topic]}:null};
    };
    let peakTopic=topics[0],peakTerm=terms[terms.length-1],peakN=-1;
    values.forEach((arr,i)=>arr.forEach((n,j)=>{if(n>peakN||(n===peakN&&termNumber(terms[j])>termNumber(peakTerm))){peakN=n;peakTopic=topics[i];peakTerm=terms[j];}}));
    const selected=state.term&&terms.includes(state.term)&&state.topics.length===1&&topics.includes(state.topics[0])?{topic:state.topics[0],term:state.term}:null;
    const showDefault=()=>{const p=selected||{topic:peakTopic,term:peakTerm};const item=pointItem(p.topic,p.term);setAtlasFocus(item.data,item.jump);};
    showDefault();
    bindTopics(chart);
    chart.querySelectorAll('.line-point').forEach(el=>{
      if(el.classList.contains('is-zero'))return;
      const topic=el.dataset.lineTopic,term=el.dataset.lineTerm,item=pointItem(topic,term);
      const group=el.closest('.ridge-band');
      const apply=()=>selectTermTopic(term,topic);
      const enter=e=>{setAtlasFocus(item.data,item.jump);group?.classList.add('is-hover');if(e.clientX||e.clientY)showHover(`<h3>${esc(term)} · ${esc(topic)}</h3><p>收录 ${el.dataset.value} 场 · 点击筛选</p>`,e.clientX,e.clientY);};
      const leave=()=>{showDefault();group?.classList.remove('is-hover');hideHover();};
      el.onclick=e=>{e.stopPropagation();apply();};el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();apply();}};el.onmouseenter=enter;el.onfocus=enter;el.onmouseleave=leave;el.onblur=leave;
    });
  }

  function orderedRows() {
    const priority = row => row.bvid ? 0 : row.status === 'linked' ? 1 : 2;
    const rows = filteredRows();
    const groups = queryGroups(state.query);
    if (!groups.length) return rows.sort((a, b) => priority(a) - priority(b));
    return rows
      .map((row, index) => ({ row, index, score: scoreRow(row, groups) || 0 }))
      .sort((a, b) => b.score - a.score || priority(a.row) - priority(b.row) || a.index - b.index)
      .map(item => item.row);
  }
  function spotlightRows(){return orderedRows().filter(e=>e.status==='linked');}
  // Keep the speaker card in sync on selection without redrawing the graph on hover.
  function syncSpotlight(id) {
    const row=byId.get(id),speaker=row?.speaker;
    $$('#speakerRibbon .ribbon-person').forEach(el=>{const r=byId.get(el.dataset.event),on=Boolean(speaker)&&r?.speaker===speaker;el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));});
    const map=$('#topicMap');if(map)map.querySelectorAll('.map-lecture').forEach(el=>el.classList.toggle('is-focus',el.dataset.event===id));
    if (state.view!=='overview' || $('#spotlightContent [data-open]')?.dataset.open===id) return;
    const index=spotlightRows().findIndex(item=>item.id===id);
    if (index<0) return;
    state.spotlight=index;
    state.media='portrait';
    if(state.tour){state.tour=false;const toggle=$('#tourToggle');if(toggle){toggle.textContent='▷';toggle.setAttribute('aria-label','开始轮播讲者');}}
    renderSpotlight();
    const panel=$('#spotlight');
    if(panel){panel.classList.remove('syncing');void panel.offsetWidth;panel.classList.add('syncing');}
  }
  function ribbonOverflow(){
    const ribbon=$('#speakerRibbon'),clone=ribbon.querySelector('.ribbon-clone');
    const last=clone?clone.previousElementSibling:ribbon.lastElementChild;
    if(!last||!last.classList.contains('ribbon-person'))return false;
    const right=last.getBoundingClientRect().right-ribbon.getBoundingClientRect().left+ribbon.scrollLeft;
    return right>ribbon.clientWidth+1;
  }
  // 仅当单份头像超出可视宽度时才追加克隆区用于无缝循环；放得下就只保留单份，避免重复讲者。
  // 克隆区只复制铺满可视宽度所需的开头几张头像：轨道总长只比一个循环周期略长，
  // 滑完一轮时滚动条会走到最右端再回到最左端，而不是在半程（中间）回绕。
  function syncRibbonLoop(){
    const ribbon=$('#speakerRibbon'),cards=ribbon._ribbonCards;
    const setArrows=on=>{
      ['#ribbonPrev','#ribbonNext'].forEach(s=>{const el=$(s);if(el)el.hidden=!on;});
    };
    if(!cards){
      ribbon.querySelector('.ribbon-clone')?.remove();
      ribbon.classList.remove('can-slide');
      setArrows(false);
      return;
    }
    if(!ribbon.querySelector('.ribbon-person'))ribbon.innerHTML=cards;
    const overflow=ribbonOverflow();
    let clone=ribbon.querySelector('.ribbon-clone');
    if(overflow){
      const source=[...ribbon.children].filter(el=>el.classList.contains('ribbon-person'));
      const base=source[0].offsetLeft,need=ribbon.clientWidth+2;
      let count=0;
      for(let i=0;i<source.length;i++){
        if(source[i].offsetLeft+source[i].offsetWidth-base>=need){count=i+1;break;}
      }
      if(!count)count=source.length;
      if(!clone||clone.children.length!==count){
        clone?.remove();
        clone=document.createElement('div');
        clone.className='ribbon-clone';clone.setAttribute('aria-hidden','true');
        for(let i=0;i<count;i++){
          const copy=source[i].cloneNode(true);
          copy.tabIndex=-1;
          clone.appendChild(copy);
        }
        ribbon.appendChild(clone);
        ribbon._ribbonMotion?.cancel();
        bindEvents(clone);
      }
    }else if(clone){
      clone.remove();ribbon.scrollLeft=0;
      ribbon._ribbonMotion?.reset();
    }
    ribbon.classList.toggle('can-slide',overflow);
    setArrows(overflow);
  }
  function renderSpeakerRibbon(){
    const seen=new Set();
    const rows=spotlightRows().filter(e=>{if(!speakerImage(e)||seen.has(e.speaker))return false;seen.add(e.speaker);return true;});
    const current=spotlightRows(),active=current.length?current[state.spotlight%current.length]:null;
    $('#ribbonCount').textContent=rows.length?'点击头像看讲座，右侧同步讲者卡':'暂无讲者照片';
    const cards=rows.map((r,i)=>{const on=Boolean(active)&&r.speaker===active.speaker;return `<button class="ribbon-person${on?' active':''}" data-event="${r.id}" style="--portrait-tone:${color(r.categories[0])}" aria-pressed="${on}" aria-label="查看${esc(r.speaker)}的讲座：${esc(r.title)}"><span class="ribbon-image">${speakerMarkup(r,i>=8)}</span><span>${esc(r.speaker)}</span></button>`;}).join('');
    const ribbon=$('#speakerRibbon');
    ribbon._ribbonCards=cards;
    ribbon.innerHTML=rows.length?cards:'<p class="ribbon-empty">该组合暂无讲者照片，可在目录中继续查看讲座资料。</p>';
    ribbon.scrollLeft=0;
    syncRibbonLoop();
    ribbon._ribbonMotion?.reset();
    bindEvents(ribbon);
  }
  function renderSpotlight(){
    const rows=spotlightRows();if(!rows.length){$('#spotlightContent').innerHTML='<div class="empty-state"><h3>暂无匹配讲座</h3><p>减少一个主题筛选即可。</p></div>';$('#spotlightIndex').textContent='0 / 0';return;}
    state.spotlight%=rows.length;const row=rows[state.spotlight],c=color(row.categories[0]);
    const sourceImage=row.poster||row.videoCover;const usePoster=Boolean(sourceImage&&(state.media==='poster'||!speakerImage(row)));
    $$('.media-switch button').forEach(b=>{const active=b.dataset.media===(usePoster?'poster':'portrait');b.classList.toggle('active',active);b.setAttribute('aria-pressed',active);b.disabled=b.dataset.media==='poster'?!sourceImage:!speakerImage(row);});
    $('#spotlightContent').innerHTML=`<div class="speaker-art ${usePoster?'poster-mode':''}" style="--speaker-color:${c}">${usePoster?`<img src="public/${sourceImage}" alt="${esc(row.title)}的官方来源图片">`:speakerMarkup(row)}</div><div class="spotlight-name"><h3>${esc(row.speaker||'旧记录未提供姓名')}</h3><span>${usePoster?(row.poster?'官方原始海报':'官方视频封面'):speakerImage(row)?.label||'文字署名'}</span></div><div class="spotlight-title">${esc(row.title)}</div><div class="spotlight-meta">${esc(row.term)} · ${issueLabel(row)}${row.date?' · '+row.date:''}</div><p class="spotlight-summary">${esc(row.summary||'旧记录缺少可核实摘要，详情中列明原因。')}</p><button class="primary-button" data-open="${row.id}">${row.bvid?'观看回放与介绍':'阅读讲座介绍'}</button>`;
    $('#spotlightContent [data-open]').onclick=()=>openLecture(row.id);
    $('#spotlightIndex').textContent=`${String(state.spotlight+1).padStart(2,'0')} / ${rows.length} · ${state.tour?'轮播中':'手动浏览'}`;
  }
  function renderPairs(){
    const rows=chartRows().filter(e=>(!state.term||e.term===state.term)&&(!state.videoOnly||e.bvid)),pp=pairs(rows),max=pp[0]?.count||1;
    $('#pairList').innerHTML=pp.length?pp.map(p=>`<button class="pair-row" data-pair-a="${p.a}" data-pair-b="${p.b}" style="--pair-a:${color(p.a)};--pair-b:${color(p.b)}"><div class="pair-label"><span><i></i>${p.a}<span>×</span><i></i>${p.b}</span><strong>${p.count}</strong></div><div class="pair-track"><span style="width:${p.count/max*100}%"></span></div></button>`).join(''):'<p class="chart-intro">没有同时涉及两个主题的讲座。</p>';
    bindPairs($('#pairList'));
  }
  function renderMatched(){const rows=orderedRows().filter(e=>e.status==='linked');const hasQuery=Boolean(state.query.trim());$('#matchedTitle').textContent=hasQuery?`搜索结果 · ${rows.length} 场讲座`:(state.term||state.topics.length)?`筛选结果 · ${rows.length} 场讲座`:'最近收录的讲座';$('#matchedTalks').innerHTML=rows.slice(0,3).map(r=>`<button class="match-card" data-event="${r.id}"><small>${r.term} · ${issueLabel(r)}</small><h3>${esc(r.title)}</h3><span>${esc(r.speaker||'旧记录未提供姓名')} ${r.bvid?'· 回放已收录':''}</span></button>`).join('')||'<div class="empty-state"><h3>没有符合这些条件的讲座</h3><p>可以换个学期或取消一个主题。</p></div>';bindEvents($('#matchedTalks'));}
  function renderCatalog(){
    const rows=orderedRows();
    const facetRows=baseRows().filter(e=>(!state.term||e.term===state.term)&&(!state.videoOnly||e.bvid));
    const unit=activeUnit();
    const unitBanner=$('#unitBanner');
    if(unit){
      unitBanner.hidden=false;
      unitBanner.innerHTML=`<div><span class="eyebrow">讲者单位</span><h2>${esc(unit.name)}</h2><p>${esc(unit.region||unit.country||'')}${unit.city?' · '+esc(unit.city):''} · 共 ${unit.lectureIds.length} 场讲座</p></div><a class="primary-button atlas-entry-button" href="public/atlas/index.html?unit=${encodeURIComponent(unit.id)}">进入 3D 地球 ↗</a>`;
    }else{
      unitBanner.hidden=true;
      unitBanner.replaceChildren();
    }
    const sortLabel=state.query.trim()?'按相关度排序，同分按回放与学期倒序':'回放优先，同组按学期倒序';
    $('#catalogCount').textContent=`${rows.length} 条记录 · ${rows.filter(e=>e.bvid).length} 条附回放 · ${sortLabel}`;
    $('#catalogTopics').innerHTML=topics.map(t=>{const n=countTopic(facetRows,t);return `<button class="topic-button ${state.topics.includes(t)?'active':''}" data-topic="${esc(t)}" style="--topic:${color(t)}" aria-pressed="${state.topics.includes(t)}" title="共 ${n} 场"><i></i>${esc(t)}<strong>${n}</strong></button>`;}).join('');bindTopics($('#catalogTopics'));
    const empty = `<div class="empty-state"><h3>没有找到匹配讲座</h3><p>换一个更短的关键词，或从这些词开始。</p><div class="empty-suggestions">${['语音','联邦学习','自动驾驶','医学影像','量子','大模型'].map(word=>`<button type="button" data-suggest="${esc(word)}">${esc(word)}</button>`).join('')}</div></div>`;
    $('#talkList').innerHTML=rows.slice(0,state.limit).map(r=>`<article class="talk-row glass" data-event="${r.id}"><span class="talk-avatar">${speakerMarkup(r,true)}</span><div><button class="talk-title talk-title-button">${esc(r.title==='待补'?'仅有期号的旧占位':r.title)}</button><div class="talk-meta"><span>${r.term} · ${issueLabel(r)}</span><span>${esc(r.speaker||'旧记录未提供姓名')}</span>${r.date?`<span>${r.date}</span>`:''}</div><p class="talk-summary">${esc(r.summary||r.notes[0]||'旧记录没有可核实的摘要，详情内列明原因。')}</p><div class="tags" style="margin-top:9px">${tags(r)}</div></div><div class="talk-tail">${r.status!=='linked'?'<span class="pending-badge">'+(r.status==='placeholder'?'未证实期号占位':'出处不足')+'</span>':''}${r.bvid?'<button class="watch-button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7Z"/></svg>站内观看</button>':'<span>查阅范围内未找到回放</span>'}<span>介绍与原始出处</span></div></article>`).join('')||empty;
    $$('#talkList [data-suggest]').forEach(button=>button.onclick=()=>{update({query:button.dataset.suggest,term:'',topics:[],scope:'linked',videoOnly:false},`搜索“${button.dataset.suggest}”`);});
    $('#loadMore').hidden=rows.length<=state.limit;if(!$('#loadMore').hidden)$('#loadMore').textContent=`继续加载 · 还有 ${rows.length-state.limit} 条`;bindEvents($('#talkList'));
  }
  function openLecture(id){
    const row=byId.get(id);if(!row)return;hideHover();clearTimeout(playerTimer);
    syncSpotlight(id);
    $('#lectureDetail').dataset.id=id;
    const pending=row.status!=='linked';
    const summary=row.summary||row.notes[0]||'旧记录没有可核实的摘要。';
    const bio=row.speakerBio||row.speakerRole||`讲者署名：${row.speaker||'旧记录未提供姓名'}。${row.availability?.speakerBio||'姓名来源见下方出处。'}`;
    $('#dialogLabel').textContent=`${row.term} · ${issueLabel(row)}${pending?' · 出处不足':''}`;
    const related=events.filter(e=>e.bvid&&e.id!==id&&e.categories.some(t=>row.categories.includes(t))).map(e=>({row:e,overlap:e.categories.filter(t=>row.categories.includes(t))})).sort((a,b)=>b.overlap.length-a.overlap.length).slice(0,3);
    const video=row.bvid?`<section class="watch-section"><div class="watch-heading"><h3>午餐会 · 站内回放</h3><span>官方 B 站播放器</span></div><div id="playerArea" class="player-stage"></div><div class="player-status"><span id="playerStatus" role="status">正在连接 B 站播放器…</span><div class="player-actions"><a class="mobile-bili-link" href="${esc(row.video)}" target="_blank" rel="noopener noreferrer">B 站打开 ↗</a><button class="text-button" id="retryPlayer">重新加载</button></div></div></section>`:`<section class="watch-unavailable watch-apology"><div class="apology-stage">${window.MascotKit?window.MascotKit.mascotVideo('bow'):''}</div><div><h3>这一期还没找到回放</h3><p>介绍和官方海报还在，右侧也列了同主题的已收录回放。没有回放不等于没有录制，只是公开检索范围内还没找到。</p></div></section>`;
    const alternative=row.bvid?`<section class="replay-alternative"><span class="eyebrow">ALTERNATIVE ACCESS</span><h3>备用观看入口</h3><a class="bili-link" href="${esc(row.video)}" target="_blank" rel="noopener noreferrer">在哔哩哔哩打开</a><p>播放器无法加载或需要登录时，可使用此入口。播放清晰度与可用性由 B 站提供。</p></section>`:'';
    const next=related.length?`<section class="related-replays"><h3>继续探索相关回放</h3><p class="small-note">按共同主题标签关联</p>${related.map(({row:r,overlap})=>`<button data-related="${r.id}"><span>${esc(r.title)}</span><small>${esc(overlap.join(' · '))}</small></button>`).join('')}</section>`:'';
    $('#lectureDetail').innerHTML=`<div class="dialog-layout"><div><div class="tags">${tags(row)}</div><h2 class="dialog-title">${esc(row.title==='待补'?'仅有期号的旧占位':row.title)}</h2><p class="detail-metadata">${esc(row.speaker||'旧记录未提供姓名')}${row.date?' · '+row.date:''}${row.timeText?'<br>'+esc(row.timeText):''}${row.venue?' · '+esc(row.venue):''}${row.language?' · '+esc(row.language):''}</p>${video}${row.notes.map(n=>`<p class="detail-notice">${esc(n)}</p>`).join('')}<section class="detail-section"><h3>这场讲座讨论什么</h3><p>${esc(summary)}</p><p class="small-note">${esc(row.summaryNote)}</p></section><section class="detail-section"><h3>讲者介绍</h3><p>${esc(bio)}</p><p class="small-note">讲者背景取自活动资料或下列公开来源，履历中的年份按原文标注。</p></section><section class="detail-section"><h3>原始来源</h3><div class="source-links">${row.sources.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a>`).join('')||'<p class="small-note">旧记录未保存可核实的出处，原因见上方说明。</p>'}</div><p class="small-note">${esc(row.registrationNote)}</p></section></div><aside class="detail-sidebar">${pending?'':'<button class="outline-button save-button" id="saveLecture"></button>'}${alternative}${speakerImage(row)?speakerMarkup(row):row.videoCover?`<img class="poster" src="public/${row.videoCover}" alt="官方视频封面">`:''}<h3>${esc(row.speaker||'旧记录未提供姓名')}</h3><small>${imageCredit(row)}</small>${next}${row.poster?`<div class="detail-section"><h3>官方海报</h3><a href="public/${row.poster}" target="_blank" rel="noopener"><img class="poster" src="public/${row.poster}" alt="${esc(row.title)}官方海报"></a><small>点击查看大图与原始信息</small></div>`:''}<div class="detail-section"><h3>资料状态</h3><p class="small-note">${Object.entries(row.availability||{}).map(([field,note])=>esc(note)).join('<br><br>')||'基本信息已收录。'}${row.videoPublishedAt?'<br><br>视频上传：'+esc(row.videoPublishedAt.slice(0,10))+'（非讲座日期）':''}<br><br><a href="public/data-audit.html" target="_blank" rel="noopener">完整核对报告 ↗</a></p></div></aside></div>`;
    const dialog=$('#lectureDialog');if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
    if(!pending) {
      bindSave(row);
      const units = (window.ATLAS_LOCATIONS?.institutions || []).filter(unit=>unit.lectureIds.includes(row.id));
      if (units.length) {
        const links = units.map(unit=>
          `<a class="primary-button atlas-entry-button" href="public/atlas/index.html?unit=${encodeURIComponent(unit.id)}" title="在 3D 地球上定位${esc(unit.name)}">进入 3D 地球${units.length>1?` · ${esc(unit.name)}`:''} ↗</a>`
        ).join('');
        $('.detail-sidebar small').insertAdjacentHTML('afterend', `<div class="map-links">${links}</div>`);
      }
    }
    if(row.bvid){mountPlayer(row);$('#retryPlayer').onclick=()=>mountPlayer(row);}
    $$('[data-related]').forEach(button=>button.onclick=()=>openLecture(button.dataset.related));
  }
  function mountPlayer(row){
    clearTimeout(playerTimer);const area=$('#playerArea');if(!area)return;
    const status=$('#playerStatus');status.textContent='正在连接 B 站播放器…';
    const frame=document.createElement('iframe');frame.className='video-frame';frame.title=row.title+' · 官方回放播放器';
    frame.allowFullscreen=true;frame.allow='autoplay; fullscreen; picture-in-picture';frame.referrerPolicy='strict-origin-when-cross-origin';
    // sandbox 刻意不含 allow-popups / allow-top-navigation：禁止播放器内双击、点击图标跳转或弹出 B 站新页
    frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');
    frame.src='https://player.bilibili.com/player.html?'+new URLSearchParams({bvid:row.bvid,autoplay:'0',poster:'1',danmaku:'0',p:'1',high_quality:'1'});
    frame.addEventListener('load',()=>{clearTimeout(playerTimer);if(frame.isConnected)status.textContent='在播放器中点击播放';});
    frame.addEventListener('error',()=>{clearTimeout(playerTimer);if(frame.isConnected)status.textContent='连接未成功，可重新加载或使用 B 站入口';});
    area.replaceChildren(frame);
    playerTimer=setTimeout(()=>{if(frame.isConnected)status.textContent='连接较慢；若播放器未显示，可重新加载或使用备用入口';},18000);
  }
  function render() {
    renderSelection();
    if (state.view==='intro') buildIntro();
    if (state.view==='overview') {
      renderMetrics();
      renderSpeakerRibbon();
      renderAtlas();
      renderSpotlight();
      renderPairs();
      renderTopicGuide();
      renderMatched();
    }
    if (state.view==='catalog') renderCatalog();
    renderSearchEmpty();
  }
  terms.slice().reverse().forEach(t=>$('#term').add(new Option(t,t)));
  $$('.nav-item[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
  $('#search').oninput=e=>{clearTimeout(searchTimer);const q=e.target.value;searchTimer=setTimeout(()=>update({query:q.trim()?q:''}),180);};
  $('#term').onchange=e=>update({term:e.target.value});$('#scope').onchange=e=>update({scope:e.target.value});$('#videoOnly').onchange=e=>update({videoOnly:e.target.checked});
  $('#resetFilters').onclick=reset;
  $('#allRecords').onclick=()=>{update({scope:'all',term:'',topics:[],query:'',videoOnly:false,unit:''});clearUnitUrl();setView('catalog');};
  $('#showPending').onclick=()=>{update({scope:'pending',term:'',topics:[],query:'',videoOnly:false,unit:''});clearUnitUrl();setView('catalog');};
  ['#atlasJumpAll','#seeAllMatches'].forEach(s=>$(s).onclick=()=>setView('catalog'));
  const runDashboardSearch=()=>{
    clearTimeout(searchTimer);
    update({query:$('#search').value.trim()});
    setView('catalog');
    $('#search').focus();
  };
  const searchSubmit=$('#searchSubmit');
  if(searchSubmit)searchSubmit.onclick=e=>{e.preventDefault();runDashboardSearch();};
  $('#search').onkeydown=e=>{
    if(e.key!=='Enter'||e.isComposing)return;
    runDashboardSearch();
  };
  $('#loadMore').onclick=()=>{state.limit+=24;renderCatalog();};
  $$('#atlasSub [data-heat]').forEach(b=>b.onclick=()=>{if(state.heat===b.dataset.heat)return;state.heat=b.dataset.heat;hideHover();renderAtlas();});
  $$('#atlasTabs [data-atlas]').forEach(b=>b.onclick=()=>{if(state.atlas===b.dataset.atlas)return;state.atlas=b.dataset.atlas;hideHover();renderAtlas();});
  $('#atlasTabs').addEventListener('keydown',e=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight'&&e.key!=='Home'&&e.key!=='End')return;
    const tabs=$$('#atlasTabs [data-atlas]'),i=tabs.indexOf(document.activeElement);if(i<0)return;
    e.preventDefault();
    const next=e.key==='Home'?tabs[0]:e.key==='End'?tabs[tabs.length-1]:tabs[(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];
    next.click();next.focus();
  });
  function applyTheme(mode,persist=false){
    const dark=mode==='dark';document.documentElement.dataset.theme=dark?'dark':'light';
    const label=dark?'切换浅色主题':'切换深色主题';
    const icon=dark?'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>':'<path d="M20 14a8.5 8.5 0 0 1-10-10 8.5 8.5 0 1 0 10 10Z"/>';
    ['#themeToggle','#topThemeToggle'].forEach(selector=>{const button=$(selector);button.setAttribute('aria-label',label);button.title=label;button.querySelector('svg').innerHTML=icon;});
    $('#topThemeToggle span').textContent=dark?'浅色':'深色';
    if(persist)try{localStorage.setItem('lunch-theme-v3',dark?'dark':'light');}catch{}
  }
  ['#themeToggle','#topThemeToggle'].forEach(selector=>$(selector).onclick=switchTheme);
  let savedTheme='light';try{savedTheme=localStorage.getItem('lunch-theme-v3')||'light';}catch{}applyTheme(savedTheme);
  ['#dataNotes','#methodology'].forEach(s=>$(s).onclick=()=>$('#notesDialog').showModal());
  function releasePlayer(){clearTimeout(playerTimer);$('#lectureDetail').replaceChildren();}
  function closeDialog(dialog){if(dialog.id==='lectureDialog')releasePlayer();dialog.close();}
  $$('.close-dialog').forEach(b=>b.onclick=()=>closeDialog(b.closest('dialog')));
  $$('dialog').forEach(d=>{
    d.addEventListener('cancel',e=>{e.preventDefault();closeDialog(d);});
    d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog(d);}});
  });
  $('#lectureDialog').addEventListener('close',()=>{if(!$('#lectureDialog').open)releasePlayer();});
  function watchAvailable(){const selected=filteredRows().find(e=>e.bvid),row=selected||events.find(e=>e.bvid);if(row){openLecture(row.id);if(!selected)announce('当前筛选没有回放，已打开最近收录的回放');}}
  $('#topWatch').onclick=watchAvailable;
  $('#nextSpeaker').onclick=()=>{state.spotlight++;renderSpotlight();};$('#previousSpeaker').onclick=()=>{const n=spotlightRows().length;state.spotlight=(state.spotlight-1+n)%Math.max(n,1);renderSpotlight();};
  $('#tourToggle').onclick=()=>{state.tour=!state.tour;$('#tourToggle').textContent=state.tour?'Ⅱ':'▷';$('#tourToggle').setAttribute('aria-label',state.tour?'暂停轮播讲者':'开始轮播讲者');renderSpotlight();};
  $$('.media-switch button').forEach(b=>b.onclick=()=>{state.media=b.dataset.media;renderSpotlight();});
  document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement){const replacement=document.createElement('span');replacement.className='image-fallback';replacement.textContent='图片加载失败，请查看讲座中的官方来源';e.target.replaceWith(replacement);}},true);
  $('#spotlight').onmouseenter=()=>{spotlightHover=true;};$('#spotlight').onmouseleave=()=>{spotlightHover=false;};
  setInterval(()=>{if(state.tour&&state.view==='overview'&&!document.hidden&&!spotlightHover&&!$('#spotlight').contains(document.activeElement)&&!$('dialog[open]')){state.spotlight++;renderSpotlight();}},7000);
  document.addEventListener('keydown',e=>{if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&!$('dialog[open]')){e.preventDefault();if(state.view==='intro')setView('overview');$('#search').focus();}});
  window.addEventListener('scroll',hideHover,{passive:true});window.addEventListener('resize',hideHover);
  let lightCard=null,pointerFrame=0;
  document.addEventListener('pointermove',event=>{
    if(reducedMotion.matches||event.pointerType==='touch')return;
    const card=event.target.closest?.('.panel.glass,.metric,.ribbon-person');
    if(lightCard!==card){lightCard?.classList.remove('pointer-active');lightCard=card;card?.classList.add('pointer-active');}
    cancelAnimationFrame(pointerFrame);
    if(card)pointerFrame=requestAnimationFrame(()=>{const bounds=card.getBoundingClientRect();card.style.setProperty('--pointer-x',(event.clientX-bounds.left)+'px');card.style.setProperty('--pointer-y',(event.clientY-bounds.top)+'px');if(card.classList.contains('ribbon-person')){card.style.setProperty('--portrait-tilt',((event.clientX-bounds.left)/bounds.width-.5)*7+'deg');}});
  },{passive:true});
  document.addEventListener('pointerdown',event=>{
    if(reducedMotion.matches)return;const button=event.target.closest?.('.primary-button,.outline-button,.watch-button,.nav-item,.topic-button');if(!button)return;
    const bounds=button.getBoundingClientRect(),ripple=document.createElement('span');ripple.className='click-ripple';ripple.style.left=(event.clientX-bounds.left)+'px';ripple.style.top=(event.clientY-bounds.top)+'px';button.append(ripple);ripple.addEventListener('animationend',()=>ripple.remove(),{once:true});
  },{passive:true});
  function resetPointer(){
    cancelAnimationFrame(pointerFrame);lightCard?.classList.remove('pointer-active');lightCard=null;hideHover();
    $('#topicMap')?.classList.remove('network-focusing');
    highlightRidges([]);
    $$('.network-muted,.network-emphasis').forEach(el=>el.classList.remove('network-muted','network-emphasis'));
  }
  window.addEventListener('blur',resetPointer);
  document.documentElement.addEventListener('pointerleave',resetPointer);
  window.LUNCH_DASHBOARD={state,filteredRows,chartRows,openLecture,setView,update};
  $('#catalogDate').textContent='资料核对 '+data.checkedAt;
  $('#sourceCounts').innerHTML=`<strong>${data.counts.linked}</strong> 场可核实讲座 <span>/ ${data.counts.video} 场官方回放</span>`;
  $('#sourceExceptions').textContent=`${data.counts.sourcePending} 条出处不足的旧记录 · ${data.counts.placeholders} 条期号占位`;
  $('#notesDialog .notes-body').innerHTML=`<h2>收录数量与官方历史数量</h2><p>本次核实 ${data.counts.linked} 场：${data.counts.video} 条官方回放与 ${data.counts.official} 条学院公告去重后统计。${data.counts.sourcePending} 条旧记录缺乏出处、${data.counts.placeholders} 条仅有期号，均不计入图表。</p><p>校学术新闻网 2025-08-20 报道累计 108 场，自 2019 年开展。这是历史口径，不能当作当前总数。${esc(data.scopeNote)}</p><h3>每场信息如何核实</h3><p>已核实记录均有主讲人和内容介绍；简介分别依据官方视频说明、回放内容页、活动海报或已保存的官方公告。${data.counts.date} 场有可核实的讲座日期；上传时间单独记录。${data.counts.titleOverviews} 场仍为标题页概述，详情中明确注明。</p><h3>更正与限制</h3><p>2021 春第 9、12、13 期已恢复回放原题。2024 秋第 2 期的平台文字与视频冲突，现按实际回放显示充电安全报告。两场新收回放未标期号，不猜填旧占位。</p><h3>怎样理解图表</h3><p>一场讲座可以涉及多个主题。比如刘广达既讲大模型怎样处理长文，也讲怎样节省显存。这场讲座在「大模型与语言」和「系统与算力」各算一次，讲座总数只算一次。不同学期留存的资料有多有少，不能用场次数判断研究方向的热度。</p><h3>图像与出处</h3><p>艺术转绘画像与官方照片、封面分开标明。每场详情保留视频及公告链接。</p><p><a href="public/data-audit.html" target="_blank" rel="noopener">查看逐项核对报告与不能确认的具体原因 ↗</a></p>`;
  const verified = events.filter(row => row.status === 'linked');
  const photos = window.SPEAKER_PHOTOS;
  const notes = window.LECTURE_NOTES;
  const shelfKey = 'sjtu-lunch-saved';
  let saved = [];
  let persistent = true;
  let lastRandom;
  let transition;
  let requestedTheme = savedTheme;

  function speakerImage(row) {
    return row.portrait ? {src:row.portrait, label:'艺术转绘画像'} : photos[row.id];
  }

  function speakerMarkup(row,lazy=false) {
    const photo = speakerImage(row);
    if (!photo) return '<span class="speaker-initial">'+esc(initials(row.speaker))+'</span>';
    return `<img class="portrait ${row.portrait?'art':'photo'}" src="public/${esc(photo.src)}" loading="${lazy?'lazy':'eager'}" alt="${esc(row.speaker)} · ${esc(photo.label)}">`;
  }

  function imageCredit(row) {
    const photo = photos[row.id];
    if (!photo) return row.portrait ? '艺术转绘画像' : row.videoCover ? '官方视频封面 · 讲者以文字署名为准' : '以活动资料署名为准';
    const label = row.portrait
      ? `艺术转绘 · <a href="public/${esc(photo.src)}" target="_blank" rel="noopener noreferrer">${esc(photo.label)}</a>`
      : esc(photo.label);
    return `${label} · <a href="${esc(photo.url)}" target="_blank" rel="noopener noreferrer">出处 ↗</a>`;
  }

  function switchTheme(event) {
    requestedTheme = requestedTheme === 'dark' ? 'light' : 'dark';
    const commit = () => { applyTheme(requestedTheme,true); render(); };
    if (transition) {
      transition.skipTransition();
      transition = null;
      return commit();
    }
    if (reducedMotion.matches || !document.startViewTransition || !event.isTrusted) return commit();
    transition = document.startViewTransition(commit);
    const active = transition;
    active.ready.catch(()=>{});
    active.finished.finally(()=>{ if(transition===active)transition=null; });
  }

  function openInfo(kind) {
    const unavailable = verified.filter(row=>!row.bvid);
    const uncertain = events.filter(row=>row.status==='source_pending');
    const count = data.counts;
    const list = rows=>rows.map(row=>`<button data-jump="${row.id}">${row.term} · ${issueLabel(row)}　${esc(row.speaker)} ↗</button>`).join('');
    const linkedCount=verified.length;
    const replaySeconds=verified.reduce((sum,row)=>sum+(Number(row.videoDurationSeconds)||0),0);
    const replayHours=Math.round(replaySeconds/3600);
    const speakerCount=new Set(verified.flatMap(row=>(row.speakers&&row.speakers.length?row.speakers:[row.speaker]).filter(Boolean))).size;
    const termCount=new Set(verified.map(row=>row.term)).size;
    const firstTerm=terms[0]||'',lastTerm=terms[terms.length-1]||'';
    const firstYear=firstTerm.slice(0,4),lastYear=lastTerm.slice(0,4);
    const official=data.officialHistoricalTotal||{};
    const officialCount=official.count||108,startYear=official.startYear||2019;
    const officialDate=official.publishedAt||'2025-08-20';
    const officialMonth=officialDate.slice(0,7).replace('-','.');
    const sections = {
      series:['学校怎样介绍午餐会',`<h2>2019 年起的午间报告</h2>
      <p>上海交通大学计算机系从 2019 年开始办全球午餐会。受邀的专家、校友和博士生在线上或线下讲自己的研究，每场约一小时。</p>
      <p>校学术新闻网 2025 年 8 月 20 日的报道写到，活动已累计 108 场，线下平均每场约 50 人。这个数字对应报道时的统计。导航按可追溯的讲座逐场整理，不与 108 场相加。</p>
      <p><a href="${esc(data.officialHistoricalTotal.source)}" target="_blank" rel="noopener noreferrer">阅读学校报道 · 全球午餐会段落 ↗</a></p>
      <h3>为什么做这份导航</h3><p>初次接触一个方向，常连搜索词都想不到。先读一段讲座介绍，记下一两个词，再点开同主题的回放。已有研究问题的同学，也可以同时选两个主题，看交叉处有哪些报告，再回原始出处。</p>
      <p><button type="button" class="text-button" data-intro-open>查看午餐会简介 →</button></p>`],
      gaps:['哪些资料没找到',`<h2>${unavailable.length} 场有公告，未找到公开回放</h2>
      <p>核对了学院 B 站学期合集和已有回放清单。往期直播间不能用作回放链接，以下场次可直接读介绍与海报。</p><div class="gap-list">${list(unavailable)}</div>
      <h3>${count.linked-count.date} 场没有确切举办日期</h3><p>这些资料能够确认学期。视频上传有时晚于活动，时间图统一按学期统计。</p>
      <h3>${uncertain.length} 条旧记录缺少本场出处</h3><p>官网与回放未能相互印证。点选署名可以看到每条的查找情况。</p><div class="gap-list">${list(uncertain)}</div>
      <h3>另有 ${count.placeholders} 个期号</h3><p>2021 秋第 2、9、10 期只留下编号。另两场回放没有期号，无法对应。旧记录和空编号均从统计中排除。</p>
      <p><a href="public/data-audit.html" target="_blank" rel="noopener">查看逐项核对报告 ↗</a></p>`],
      what:['What & Why · 午餐会是什么',`<div class="about-detail">
        <p class="about-detail-lead">「全球午餐会」是上海交通大学计算机学院自 ${esc(String(startYear))} 年起举办的学术育人系列活动。它把一场约一小时的前沿报告放进周五午间，让同学们在一顿饭的时间里认识一个研究方向。</p>
        <div class="about-detail-highlights"><span>${esc(String(startYear))} 年创办</span><span>周五午间 12:00</span><span>每场约 1 小时</span><span>电院 3 号楼 414</span><span>线上线下分享</span></div>
        <div class="about-detail-grid">
          <section class="about-detail-block">
            <span class="eyebrow">WHAT</span>
            <h3>什么是全球午餐会</h3>
            <p>「全球午餐会」（SJTU Global Lunch Seminar）由上海交通大学计算机学院创办，邀请知名专家、校友、博士研究生以及校内各院系与研究团队的研究者，在线上或线下分享计算机前沿方向的工作。</p>
            <p>每场通常在周五午间 12:00 开始，约一小时；常设场地为电院 3 号楼 414（SEIEE 3-414），部分场次在线上进行。报告以中文为主，也有英文或双语场次。学院官方 B 站账号发布回放，这份看板把可追溯的讲座按七个研究主题整理，方便按方向、讲者或学期查找。</p>
          </section>
          <section class="about-detail-block">
            <span class="eyebrow">WHY</span>
            <h3>为什么把报告放在午间</h3>
            <p>计算机学科前沿方向多、学生升学深造需求大。把学术报告放进周五午间，同学们在一顿饭的时间里就能听完一场完整的前沿分享，参与门槛更低。</p>
            <p>对刚开始接触一个方向的同学，一场一小时报告往往就是认识这个领域最快的入口：先听懂问题从哪里来，再记下一两个关键词，顺着主题和回放继续看。对已经有研究问题的同学，这里也是寻找同好与灵感的窗口。</p>
          </section>
        </div>
        <p class="about-detail-note">看板不只按题目罗列：每场讲座都保留讲者、学期、七个研究主题的分类、导读与官方来源链接；一场讲座可以同时涉及多个主题，讲座总数只算一次。</p>
        <div class="about-detail-actions"><button type="button" class="text-button about-detail-link" data-detail-view="catalog">打开讲座目录，挑一场看看 →</button></div>
      </div>`],
      how:['一场午餐会怎样进行',`<div class="about-detail">
        <p class="about-detail-lead">从午间开场到回放上线，一场午餐会通常按下面的节奏进行。这里整理的是常见安排，具体时间、地点与形式以每期官方公告为准。</p>
        <div class="about-detail-steps">
          <div class="about-detail-step"><span>01</span><div><strong>午间开场</strong><p>一般在周五 12:00 开始，每场约一小时。常设场地为电院 3 号楼 414（SEIEE 3-414），部分场次在线上进行。</p></div></div>
          <div class="about-detail-step"><span>02</span><div><strong>主题分享</strong><p>受邀讲者围绕一个计算机前沿方向做报告：知名专家、校友、博士研究生，也有交大各院系与研究团队的研究者；以中文为主，也有英文或双语场次。</p></div></div>
          <div class="about-detail-step"><span>03</span><div><strong>现场交流</strong><p>报告之后通常留有提问与交流时间，同学们可以在现场或线上向讲者请教研究问题；具体互动形式以当期安排为准。</p></div></div>
          <div class="about-detail-step"><span>04</span><div><strong>回放与资料留存</strong><p>学院官方 B 站账号发布回放，本看板已收录 ${count.video} 场；每场保留题目、讲者、学期、主题、导读与官方来源链接。</p></div></div>
        </div>
        <div class="about-detail-highlights"><span>时间：周五午间</span><span>地点：电院 3 号楼 414</span><span>讲者：专家 / 校友 / 博士生</span><span>语言：中文为主</span><span>回放：学院官方 B 站</span></div>
        <p class="about-detail-note">第一次参加？可以先在讲座目录按主题或关键词找一场感兴趣的讲座，读一段导读再决定是否看回放；有回放的场次可以直接站内观看，也可以回到官方出处查看原文。</p>
        <div class="about-detail-actions"><button type="button" class="text-button about-detail-link" data-detail-view="catalog">去讲座目录按主题找一场 →</button></div>
      </div>`],
      milestones:['从 2019 到现在 · 里程碑',`<div class="about-detail">
        <p class="about-detail-lead">从 ${esc(String(startYear))} 年创办，到这份看板逐场核对 ${linkedCount} 场讲座，下面五个节点把活动的发展与资料整理放在同一条时间线上。</p>
        <div class="about-detail-figures">
          <div class="about-detail-figure"><strong>${linkedCount}</strong><span>可核实讲座</span></div>
          <div class="about-detail-figure"><strong>${count.video}</strong><span>官方回放</span></div>
          <div class="about-detail-figure"><strong>${termCount}</strong><span>收录学期</span></div>
          <div class="about-detail-figure"><strong>${speakerCount}</strong><span>讲者署名</span></div>
        </div>
        <ol class="about-timeline about-detail-timeline">
          <li><time>${esc(String(startYear))}</time><div><strong>全球午餐会开始举办</strong><p>计算机学院结合学科前沿方向多、学生升学深造需求大的特点，发起「全球午餐会」学术育人系列活动。</p></div></li>
          <li><time>${esc(firstYear)}–${esc(lastYear)}</time><div><strong>看板逐场收录 ${termCount} 个学期、${linkedCount} 场讲座</strong><p>覆盖 ${esc(firstTerm)} 至 ${esc(lastTerm)} 的可核实资料，另有 ${count.sourcePending} 条出处不足的旧记录与 ${count.placeholders} 条期号占位不计入统计。2019–2020 年与 2022 秋等缺档学期未计入，缺档不能解释为停办。</p></div></li>
          <li><time>2024</time><div><strong>电院 3 号楼文化阵地</strong><p>学院在电院 3 号楼西侧圆弧区域规划文化阵地，2 楼以「全球午餐会」和校友企业为主题。</p></div></li>
          <li><time>${esc(officialMonth)}</time><div><strong>学校报道：累计 ${officialCount} 场</strong><p>校学术新闻网报道写到，经过 5 年积累共举办 ${officialCount} 场学术活动，线下每场平均约 50 人；B 站粉丝 3.4 万、播放量 30 万，单场最高线上参与人数超一万人。</p></div></li>
          <li><time>${esc(String(data.checkedAt||'').replaceAll('-','.'))}</time><div><strong>完成逐场核对：${linkedCount} 场讲座、${count.video} 场官方回放</strong><p>看板将学院公告与官方回放相互印证，核对结果与不能确认的原因都保留在数据核对报告中，可随时查阅逐项记录。</p></div></li>
        </ol>
        <p class="about-detail-note">两个数字怎样理解：${officialCount} 场是学校 ${esc(officialDate)} 报道中的历史累计口径；${linkedCount} 场是本看板截至 ${esc(data.checkedAt)} 按可核实资料逐场整理的数量。两者统计时点与范围不同，不能相加，也不应当作同一总数。</p>
      </div>`],
      'stat-linked':['可核实讲座 · 统计口径',`<div class="about-detail">
        <p class="about-detail-lead">${linkedCount} 场可核实讲座，覆盖 ${esc(firstYear)}–${esc(lastYear)} 的 ${termCount} 个学期（${esc(firstTerm)} 至 ${esc(lastTerm)}）。</p>
        <div class="about-detail-block">
          <span class="eyebrow">HOW WE COUNT</span>
          <h3>哪些讲座会被计入</h3>
          <p>每场都需要有可追溯的学院公告或官方回放，并能核对题目、讲者、学期、主题与导读；同一场讲座的公告与回放去重后只算一次。</p>
          <p>${count.date} 场有可核实的讲座日期；其余仅确认学期，时间图统一按学期统计，不用视频上传时间代替举办日期。${count.sourcePending} 条出处不足的旧记录与 ${count.placeholders} 条期号占位不计入统计。</p>
        </div>
        <p class="about-detail-note">学校报道中的 ${officialCount} 场是 ${esc(officialDate)} 的历史累计口径；本看板截至 ${esc(data.checkedAt)} 逐场整理出 ${linkedCount} 场。两者统计时点与范围不同，不能相加，也不应当作同一总数。</p>
        <div class="about-detail-actions"><button type="button" class="text-button about-detail-link" data-detail-view="catalog">去讲座目录查看全部 →</button></div>
      </div>`],
      'stat-video':['官方回放 · 收录情况',`<div class="about-detail">
        <p class="about-detail-lead">${count.video} 场官方回放，约 ${replayHours} 小时视频，均来自学院官方 B 站账号。</p>
        <div class="about-detail-block">
          <span class="eyebrow">REPLAYS</span>
          <h3>回放与未找到回放的讲座</h3>
          <p>有回放的场次可以在讲座详情中直接站内观看，也可以回到官方来源链接；看板会随官方更新继续核对和补录。</p>
          <p>${linkedCount-count.video} 场讲座有公告或资料，但在核对范围内未找到公开回放，仍可阅读简介、海报与出处；往期直播间不当作回放链接使用。</p>
        </div>
        <div class="about-detail-actions"><button type="button" class="text-button about-detail-link" data-detail-view="catalog">去讲座目录筛选回放 →</button></div>
      </div>`],
      'stat-speakers':['讲者署名 · 如何统计',`<div class="about-detail">
        <p class="about-detail-lead">${speakerCount} 位讲者署名：同名只算一次，多人合讲分别保留署名。</p>
        <div class="about-detail-block">
          <span class="eyebrow">SPEAKERS</span>
          <h3>讲者怎样出现</h3>
          <p>研究总览的讲者横栏按署名去重展示，每位讲者只出现一次；点击画像可以进入对应讲座，并在右侧查看讲者卡。</p>
          <p>${verified.filter(e=>e.portrait).length} 场讲座配有手绘风格的讲者画像，照片与出处分开标明；旧记录缺少姓名时会明确标注为「旧记录未提供姓名」，不猜填。</p>
        </div>
        <div class="about-detail-actions"><button type="button" class="text-button about-detail-link" data-detail-view="overview">去研究总览看讲者 →</button></div>
      </div>`],
      'stat-topics':['七个研究主题 · 交叉归类',`<div class="about-detail">
        <p class="about-detail-lead">${topics.length} 个研究主题，一场讲座可以同时涉及多个主题。</p>
        <div class="about-detail-pills">${topics.map(t=>`<span style="--topic:${color(t)}"><i></i>${esc(t)}<strong>${countTopic(verified,t)}</strong> 场</span>`).join('')}</div>
        <div class="about-detail-block" style="margin-top:14px">
          <span class="eyebrow">TOPICS</span>
          <h3>怎样理解主题计数</h3>
          <p>同一场讲座如果涉及多个主题，会在多个主题标签里各计一次；讲座总数只算一次，所以主题场次之和会大于讲座总数。</p>
          <p>在研究总览里可以用交叉网络、时间表和变化曲线看主题之间的组合与学期走势；在讲座目录里可以单选或同时选择多个主题，查看交叉处的讲座。</p>
        </div>
        <div class="about-detail-actions"><button type="button" class="text-button about-detail-link" data-detail-view="overview">去研究总览看主题图表 →</button></div>
      </div>`],
    };
    const [title,body] = sections[kind];
    const dialog=$('#infoDialog');
    dialog.classList.toggle('about-detail-dialog',['what','how','milestones','stat-linked','stat-video','stat-speakers','stat-topics'].includes(kind));
    $('#infoTitle').textContent=title;
    $('#infoBody').innerHTML=body;
    $$('#infoBody [data-jump]').forEach(b=>b.onclick=()=>{ $('#infoDialog').close(); openLecture(b.dataset.jump); });
    $$('#infoBody [data-intro-open]').forEach(b=>b.onclick=()=>{ closeDialog($('#infoDialog')); setView('intro'); });
    $$('#infoBody [data-detail-view]').forEach(b=>b.onclick=()=>{ closeDialog(dialog); setView(b.dataset.detailView); });
    dialog.showModal();
    dialog.scrollTop=0;
  }

  function buildIntro() {
    const host=$('#introBody');
    if (!host) return;
    const linked=verified;
    const replaySeconds=linked.reduce((sum,row)=>sum+(Number(row.videoDurationSeconds)||0),0);
    const replayHours=Math.round(replaySeconds/3600);
    const speakerCount=new Set(linked.flatMap(row=>(row.speakers&&row.speakers.length?row.speakers:[row.speaker]).filter(Boolean))).size;
    const termCount=new Set(linked.map(row=>row.term)).size;
    const firstTerm=terms[0]||'',lastTerm=terms[terms.length-1]||'';
    const firstYear=firstTerm.slice(0,4),lastYear=lastTerm.slice(0,4);
    const official=data.officialHistoricalTotal||{};
    const officialCount=official.count||108,startYear=official.startYear||2019;
    const officialDate=official.publishedAt||'2025-08-20';
    const officialMonth=officialDate.slice(0,7).replace('-','.');
    host.innerHTML=`
      <div class="about-hero">
        <div class="about-hero-grid">
          <div class="about-hero-main">
            <div class="about-hero-badge"><span class="brand-mark about-mark" aria-hidden="true">午</span><span><strong>上海交通大学 · 全球午餐会</strong><small>SJTU GLOBAL LUNCH SEMINAR</small></span></div>
            <h2 id="introTitle">周五午间，一场关于计算机前沿的一小时</h2>
            <p class="about-lead">「全球午餐会」是上海交通大学计算机学院自 ${esc(String(startYear))} 年起举办的学术育人系列活动。我们把可追溯的讲座按七个主题整理，方便你按方向、讲者或学期找到想听的那一场。</p>
            <div class="about-chips" aria-label="活动关键词"><span>${esc(String(startYear))} 年创办</span><span>周五午间 12:00</span><span>每场约 1 小时</span><span>电院 3 号楼 414</span><span>线上线下分享</span></div>
          </div>
          <div class="about-ticket" aria-hidden="true">
            <span class="about-ticket-day">FRI · NOON</span>
            <strong>12:00</strong>
            <span>周五午间 · 约 1 小时</span>
            <div class="about-ticket-rule"></div>
            <b>SEIEE 3-414</b>
            <span>线上线下分享 · B 站回放</span>
          </div>
        </div>
      </div>
      <div class="about-stats" aria-label="看板收录数据">
        <button type="button" class="about-stat about-stat-button" data-about-detail="stat-linked" aria-haspopup="dialog" aria-label="可核实讲座 ${linked.length} 场，点击查看统计口径"><strong>${linked.length}</strong><span>可核实讲座</span><small>${esc(firstYear)}–${esc(lastYear)} · ${termCount} 个学期</small><i class="about-stat-more" aria-hidden="true">↗</i></button>
        <button type="button" class="about-stat about-stat-button" data-about-detail="stat-video" aria-haspopup="dialog" aria-label="官方回放 ${data.counts.video} 场，点击查看收录情况"><strong>${data.counts.video}</strong><span>官方回放</span><small>约 ${replayHours} 小时视频</small><i class="about-stat-more" aria-hidden="true">↗</i></button>
        <button type="button" class="about-stat about-stat-button" data-about-detail="stat-speakers" aria-haspopup="dialog" aria-label="讲者署名 ${speakerCount} 位，点击查看统计方式"><strong>${speakerCount}</strong><span>讲者署名</span><small>同名只算一次</small><i class="about-stat-more" aria-hidden="true">↗</i></button>
        <button type="button" class="about-stat about-stat-button" data-about-detail="stat-topics" aria-haspopup="dialog" aria-label="研究主题 ${topics.length} 个，点击查看主题归类"><strong>${topics.length}</strong><span>研究主题</span><small>一场可涉及多个主题</small><i class="about-stat-more" aria-hidden="true">↗</i></button>
      </div>
      <div class="about-content">
        <div class="about-page-grid">
        <div class="about-columns">
          <section class="about-card about-card-interactive" data-about-detail="what" aria-haspopup="dialog">
            <span class="eyebrow">WHAT &amp; WHY</span>
            <h3>午间一小时，把前沿研究讲给同学听</h3>
            <p>「全球午餐会」结合计算机学科前沿方向多、学生升学深造需求大的特点，把学术报告放进周五午间：同学们在一顿饭的时间里，就能听一场完整的前沿分享。</p>
            <p>受邀讲者包括知名专家、校友和博士研究生，线上线下分享学术心得。对刚开始接触一个方向的同学来说，一场一小时报告往往就是认识这个领域最快的入口；对已有研究问题的同学，它也是寻找同好与灵感的窗口。</p>
            <button type="button" class="about-more" data-about-detail="what" aria-haspopup="dialog">展开 What &amp; Why 详解 <span aria-hidden="true">↗</span></button>
          </section>
          <section class="about-card about-card-interactive" data-about-detail="how" aria-haspopup="dialog">
            <span class="eyebrow">HOW IT WORKS</span>
            <h3>一场午餐会怎样进行</h3>
            <ul class="about-facts">
              <li><b>时间</b><span>一般在周五午间，12:00 开始，每场约一小时</span></li>
              <li><b>地点</b><span>常设场地为电院 3 号楼 414（SEIEE 3-414），部分场次在线上进行</span></li>
              <li><b>讲者</b><span>知名专家、校友、博士研究生，也有交大各院系与研究团队的研究者</span></li>
              <li><b>语言</b><span>以中文为主，也有英文或双语场次</span></li>
              <li><b>回放</b><span>学院官方 B 站账号发布回放，本看板收录 ${data.counts.video} 场</span></li>
              <li><b>资料</b><span>每场保留题目、讲者、学期、主题、导读与官方来源链接</span></li>
            </ul>
            <button type="button" class="about-more" data-about-detail="how" aria-haspopup="dialog">展开进行方式详解 <span aria-hidden="true">↗</span></button>
          </section>
        </div>
        <section class="about-card about-card-interactive" data-about-detail="milestones" aria-haspopup="dialog">
          <span class="eyebrow">MILESTONES</span>
          <h3>从 ${esc(String(startYear))} 到现在</h3>
          <ol class="about-timeline">
            <li><time>${esc(String(startYear))}</time><div><strong>全球午餐会开始举办</strong><p>计算机学院结合学科前沿方向多、学生升学深造需求大的特点，发起「全球午餐会」学术育人系列活动。</p></div></li>
            <li><time>${esc(firstYear)}–${esc(lastYear)}</time><div><strong>看板逐场收录 ${termCount} 个学期、${linked.length} 场讲座</strong><p>覆盖 ${esc(firstTerm)} 至 ${esc(lastTerm)} 的可核实资料；2019–2020 年与 2022 秋等缺档学期未计入，缺档不能解释为停办。</p></div></li>
            <li><time>2024</time><div><strong>电院 3 号楼文化阵地</strong><p>学院在电院 3 号楼西侧圆弧区域规划文化阵地，2 楼以「全球午餐会」和校友企业为主题。</p></div></li>
            <li><time>${esc(officialMonth)}</time><div><strong>学校报道：累计 ${officialCount} 场</strong><p>校学术新闻网报道写到，经过 5 年积累共举办 ${officialCount} 场学术活动，线下每场平均约 50 人；B 站粉丝 3.4 万、播放量 30 万，单场最高线上参与人数超一万人。</p></div></li>
            <li><time>${esc(String(data.checkedAt||'').replaceAll('-','.'))}</time><div><strong>完成逐场核对：${linked.length} 场讲座、${data.counts.video} 场官方回放</strong><p>看板将学院公告与官方回放相互印证，核对结果与不能确认的原因都保留在数据核对报告中。</p></div></li>
          </ol>
          <p class="about-note">两个数字怎样理解：${officialCount} 场是学校 ${esc(officialDate)} 报道中的历史累计口径；${linked.length} 场是本看板截至 ${esc(data.checkedAt)} 按可核实资料逐场整理的数量。两者统计时点与范围不同，不能相加，也不应当作同一总数。</p>
          <button type="button" class="about-more" data-about-detail="milestones" aria-haspopup="dialog">展开里程碑详解 <span aria-hidden="true">↗</span></button>
        </section>
        </div>
      </div>`;
    $$('#introBody [data-about-detail]').forEach(el=>{
      if(el.tagName==='BUTTON') el.onclick=()=>openInfo(el.dataset.aboutDetail);
      else el.onclick=event=>{ if(event.target.closest('button,a')) return; openInfo(el.dataset.aboutDetail); };
    });
  }

  function loadShelf() {
    try {
      const ids = JSON.parse(localStorage.getItem(shelfKey)||'[]');
      saved = Array.isArray(ids) ? [...new Set(ids.filter(id=>byId.get(id)?.status==='linked'))] : [];
    } catch { persistent=false; }
    $('#savedCount').hidden=!saved.length;
    $('#savedCount').textContent=saved.length;
  }
  function changeSaved(id) {
    if (persistent) loadShelf();
    saved = saved.includes(id) ? saved.filter(item=>item!==id) : [id,...saved];
    try { localStorage.setItem(shelfKey,JSON.stringify(saved)); } catch { persistent=false; }
    $('#savedCount').textContent=saved.length;
    $('#savedCount').hidden=!saved.length;
  }
  function bindSave(row) {
    const button=$('#saveLecture');
    const refresh=()=>{
      const active=saved.includes(row.id);
      button.setAttribute('aria-pressed',String(active));
      button.textContent=active?'✓ 已加入稍后看':'＋ 加入稍后看';
      if(!persistent) button.textContent+='（仅本次）';
    };
    button.onclick=()=>{changeSaved(row.id);refresh();};
    refresh();
  }
  function renderShelf() {
    const root=$('#shelfBody');
    root.innerHTML=`<p>${persistent?'保存在这台设备的当前浏览器里。':'浏览器存储不可用，本次打开期间可用。'}</p>`+
      (saved.length?saved.map(id=>{
        const row=byId.get(id);
        return `<div class="shelf-row"><button data-show="${id}"><small>${row.term} · ${esc(row.speaker)} · ${row.bvid?'有回放':'图文'}</small><strong>${esc(row.title)}</strong></button><button data-remove="${id}" aria-label="移除${esc(row.title)}">移除</button></div>`;
      }).join(''):'<h3>还没有收藏的讲座</h3><p>打开任一讲座，点击「加入稍后看」。</p><button id="shelfBrowse" class="outline-button">去讲座目录</button>');
    if($('#shelfBrowse'))$('#shelfBrowse').onclick=()=>{$('#shelf').close();setView('catalog');};
    root.querySelectorAll('[data-show]').forEach(b=>b.onclick=()=>{$('#shelf').close();openLecture(b.dataset.show);});
    root.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{changeSaved(b.dataset.remove);renderShelf();});
  }
  function randomTalk() {
    const pool=filteredRows().filter(row=>row.bvid&&row.status==='linked');
    if (!pool.length) return announce('当前筛选没有回放，可重置筛选后再试');
    const choices=pool.length>1?pool.filter(row=>row.id!==lastRandom):pool;
    lastRandom=choices[Math.floor(Math.random()*choices.length)].id;
    openLecture(lastRandom);
  }
  function setupGuide() {
    const kit=window.MascotKit.config({assetsDir:'public/guide/assets'});
    const guide=$('#guideDialog');
    const searchInput=$('#guideSearch');
    const submitButton=$('#guideSearchForm button');
    let searching=false;
    let searchTimer;
    const resetSearchButton=()=>{
      searching=false;
      clearTimeout(searchTimer);
      submitButton.disabled=false;
      submitButton.textContent='搜索';
    };
    const baseHint=()=>{
      const n=filteredRows().filter(row=>row.bvid).length;
      return n
        ? `当前有 ${n} 场可以看回放。记得讲者或题目就直接搜，也可以选下面的主题介绍。`
        : '当前没有可看的回放。换个关键词试试，或先看看七个主题都在研究什么。';
    };
    const countSearch=query=>{
      if(!query.trim())return 0;
      return events.filter(row=>row.status==='linked'&&rowMatchesQuery(row,query)).length;
    };
    const applySearch=()=>{
      if(searching)return;
      const query=searchInput.value.trim();
      if(!query){searchInput.focus();return;}
      const n=countSearch(query);
      searching=true;
      submitButton.disabled=true;
      submitButton.textContent='检索中…';
      $('#guideHint').textContent=`正在检索“${query}”…`;
      setMotion('search');
      const clip=$('#guideMotion video');
      if(clip){clip.currentTime=0;clip.play().catch(()=>{});}
      if(!n){
        searchTimer=setTimeout(()=>{
          searching=false;
          submitButton.disabled=false;
          submitButton.textContent='搜索';
          const hint=$('#guideHint');
          hint.textContent='没有相关记录。换个词，或点下面的词。';
          hint.classList.remove('pop');void hint.offsetWidth;hint.classList.add('pop');
          searchInput.select();
        },820);
        return;
      }
      searchTimer=setTimeout(()=>{
        searching=false;
        submitButton.disabled=false;
        submitButton.textContent='搜索';
        guide.close();
        update({query,term:'',topics:[],scope:'linked',videoOnly:false},`搜索“${query}”：${n} 场`);
        setView('catalog');
      },480);
    };
    /* 随机推荐：一次三场午餐会，「换一批」换一组，累计第六次放看板娘彩蛋 */
    const REC_SIZE=3;
    const SWAP_LIMIT=6;
    const recsBox=$('#guideRecs');
    const swapButton=$('#guideSwap');
    const swapCountLabel=$('#guideSwapCount');
    let recIds=[];
    let swapTimes=0;
    let motionMode='';
    const setMotion=mode=>{
      const target=mode==='search'?'search':'bow';
      const holder=$('#guideMotion');
      if(motionMode===target&&holder.firstElementChild) return;
      motionMode=target;
      holder.innerHTML=reducedMotion.matches
        ?'<img src="public/guide/assets/cover_mascot.png" alt="午餐会向导">'
        :kit.mascotVideo(target);
      const clip=holder.querySelector('video');
      if(clip){clip.muted=true;clip.play().catch(()=>{});}
      holder.dataset.mode=target;
      holder.setAttribute('aria-label',target==='search'?'看板娘正在检索':'看板娘在推荐');
    };
    const pickRecs=()=>{
      const pool=filteredRows().filter(row=>row.status==='linked');
      const fresh=pool.filter(row=>!recIds.includes(row.id));
      const source=fresh.length>=REC_SIZE?fresh:pool;
      const shuffled=source.slice();
      for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
      return shuffled.slice(0,REC_SIZE);
    };
    const renderRecs=rows=>{
      recIds=rows.map(row=>row.id);
      recsBox.innerHTML=rows.map(row=>`<button type="button" class="guide-rec" data-guide-rec="${row.id}">
        <span class="guide-rec-face">${speakerMarkup(row,true)}</span>
        <span class="guide-rec-text"><b>${esc(row.title)}</b><small>${esc(row.speaker||'旧记录未提供姓名')} · ${esc(row.term)}${row.bvid?' · 有回放':''}</small></span>
        <span class="guide-rec-go" aria-hidden="true">↗</span></button>`).join('');
      $$('#guideRecs [data-guide-rec]').forEach(button=>{
        button.onclick=()=>{guide.close();openLecture(button.dataset.guideRec);};
      });
    };
    const rollRecs=()=>{
      const rows=pickRecs();
      if(!rows.length){
        recsBox.innerHTML='<p class="guide-rec-empty">当前筛选里没有可推荐的场次。</p>';
        return;
      }
      renderRecs(rows);
    };
    const launch=()=>{
      resetSearchButton();
      $('#guideHint').textContent=baseHint();
      searchInput.value=state.query||'';
      $('#guidePick').disabled=!filteredRows().some(row=>row.bvid);
      // 随机推荐也用搜索动画（推荐者鞠躬动画在小尺寸下不好看）
      setMotion('search');
      rollRecs();
      guide.showModal();
      if(innerWidth>800)setTimeout(()=>{if(guide.open)searchInput.focus({preventScroll:true});},60);
    };
    // 提前缓存检索与鞠躬动画，避免点开向导时先闪一张封面。
    ['anim_search.mp4','anim_bow.mp4'].forEach(name=>{
      const v=document.createElement('video');
      v.muted=true;v.preload='auto';v.playsInline=true;
      v.src='public/guide/assets/'+name;
      v.style.display='none';
      document.body.appendChild(v);
    });
    const avatar=kit.mountButton('#guideAvatar');
    // 单击打开向导，连点六下触发飞行彩蛋。
    kit.bindRepeatTrigger(avatar,{times:6,onSingle:launch});
    avatar.setAttribute('aria-label','打开午餐会向导');
    // 向导里的看板娘：单击重放当前动画（推荐 / 检索），不再承担六连击。
    $('#guideMotion').addEventListener('click',()=>{
      const clip=$('#guideMotion video');
      if(clip){clip.currentTime=0;clip.play().catch(()=>{});}
    });
    // 换一批：每组三场，累计第六次触发飞行彩蛋并从头计数
    let warmedFrames=false;
    swapButton.addEventListener('click',()=>{
      // 第一次点就把飞行帧和爆字丢进缓存，第六次触发时不用现下载
      if(!warmedFrames){
        warmedFrames=true;
        for(let n=1;n<=15;n++){
          const im=new Image();
          im.src='public/guide/assets/fly_'+n+'.png';
          if(im.decode) im.decode().catch(()=>{});
        }
        const bt=new Image();
        bt.src='public/guide/assets/burst_text.png?v=20261215e';
        if(bt.decode) bt.decode().catch(()=>{});
      }
      swapTimes+=1;
      swapCountLabel.textContent=String((swapTimes%SWAP_LIMIT)||SWAP_LIMIT);
      rollRecs();
      recsBox.classList.remove('pop');void recsBox.offsetWidth;recsBox.classList.add('pop');
      if(swapTimes>=SWAP_LIMIT){
        swapTimes=0;
        swapCountLabel.textContent='1';
        // 彩蛋层在 <dialog> 的 top layer 之下，先收掉向导再放飞行彩蛋，避免被遮住
        guide.close();
        setTimeout(()=>kit.flyMascot(),260);
      }
    });
    const video=avatar.querySelector('video');
    const motion=()=>{
      if(reducedMotion.matches || document.hidden || $('dialog[open]') || innerWidth<=800) video.pause();
      else video.play().catch(()=>{});
    };
    video.poster='public/guide/assets/cover_mascot.png';
    video.muted=true;
    video.autoplay=false;
    video.addEventListener('error',()=>{
      const cover=new Image();
      cover.src=video.poster;
      cover.alt='午餐会向导';
      video.replaceWith(cover);
    });
    video.addEventListener('loadeddata',motion);
    reducedMotion.addEventListener('change',motion);
    document.addEventListener('visibilitychange',motion);
    window.addEventListener('resize',motion);
    new MutationObserver(motion).observe(document.body,{attributes:true,subtree:true,attributeFilter:['open']});
    $('#guideOpen').onclick=launch;
    $('#guideMobile').onclick=launch;
    $('#guideSuggestions').innerHTML=['联邦学习','语音编辑','自动驾驶','医学影像','量子','大模型']
      .map(word=>`<button type="button" data-guide-word="${esc(word)}">${esc(word)}</button>`).join('');
    $$('#guideSuggestions [data-guide-word]').forEach(button=>button.onclick=()=>{
      searchInput.value=button.dataset.guideWord;
      applySearch();
    });
    $('#guideSearchForm').onsubmit=event=>{event.preventDefault();applySearch();};
    searchInput.addEventListener('input',()=>{
      const query=searchInput.value.trim();
      if(!query){$('#guideHint').textContent=baseHint();setMotion('search');return;}
      setMotion('search');
      const n=countSearch(query);
      $('#guideHint').textContent=n?`找到 ${n} 场。按「搜索」进入目录。`:'没有相关记录。换个词试试。';
    });
    searchInput.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.stopPropagation();guide.close();}
    });
    $('#guidePick').onclick=()=>{guide.close();randomTalk();};
    function showTopics(){
      if (state.view!=='overview') setView('overview');
      $('.topic-guide').open = true;
      $('.topic-guide summary').focus({preventScroll:true});
      $('.topic-guide').scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth',block:'start'});
    }
    $('#readTopics').onclick=showTopics;
    $('#guideNotes').onclick=()=>{guide.close();showTopics();};
    $('#guideSeries').onclick=()=>{guide.close();openInfo('series');};
    guide.addEventListener('close',()=>{$('#guideMotion').replaceChildren();motionMode='';$('#guideSearch').value='';resetSearchButton();});
  }

  // Share public routes only. Personal search text and saved lectures stay on this device.
  const publicBoard = '';
  if (!publicBoard) {
    $('#sharePage').hidden=true;
    $('#shareTalk').hidden=true;
  }
  function sharePage(row) {
    if (!publicBoard) return;
    const url = new URL(publicBoard);
    const p = url.searchParams;
    if (row) p.set('talk',row.id);
    else {
      if (state.view !== 'intro') p.set('view',state.view);
      if (state.term) p.set('term',state.term);
      if (state.scope !== 'linked') p.set('scope',state.scope);
      if (state.videoOnly) p.set('video','1');
      if (state.view==='overview' && state.atlas && state.atlas!=='network') p.set('atlas',state.atlas);
      if (state.view==='overview' && state.atlas==='heat' && state.heat!=='count') p.set('heat',state.heat);
      state.topics.forEach(t=>p.append('topic',t));
    }
    $('#shareSubject').textContent=row?row.title:'交大全球午餐会 · '+labels[state.view][1];
    const note=$('#shareNote');
    note.textContent=row?'扫码打开这场讲座的介绍和资料。':'扫码打开当前页面，保留学期和主题筛选。';
    if (!row && state.query) note.textContent+=' 搜索文字仅留在本机。';
    $('#shareURL').value=url.href;
    $('#shareStatus').textContent='';
    const box=$('#shareQR');
    box.replaceChildren();
    try {
      const code=window.qrcode(0,'M');
      code.addData(url.href);
      code.make();
      box.innerHTML=code.createSvgTag({cellSize:5,margin:20,scalable:true});
      box.hidden=false;
    } catch {
      box.hidden=true;
      note.textContent='将下面的链接复制到其他设备打开。';
    }
    $('#shareDialog').showModal();
  }

  function setupShare() {
    $('#sharePage').onclick=()=>sharePage();
    $('#shareTalk').onclick=()=>sharePage(byId.get($('#lectureDetail').dataset.id));
    $('#shareURL').onclick=e=>e.target.select();
    $('#copyURL').onclick=async ()=>{
      const input=$('#shareURL');
      try {
        await navigator.clipboard.writeText(input.value);
        $('#shareStatus').textContent='已复制公开链接';
      } catch {
        input.focus();
        input.select();
        $('#shareStatus').textContent='已选中链接，请长按或按 Ctrl/Cmd + C 复制';
      }
    };
  }

  function openSharedPage() {
    const params=new URLSearchParams(location.search);
    const view=params.get('view');
    if(terms.includes(params.get('term')))state.term=params.get('term');
    if(['all','pending'].includes(params.get('scope')))state.scope=params.get('scope');
    state.topics=topics.filter(t=>params.getAll('topic').includes(t));
    state.videoOnly=params.get('video')==='1';
    const requestedUnit=params.get('unit');
    if(requestedUnit&&atlasUnits.has(requestedUnit)){
      state.unit=requestedUnit;
      state.scope='linked';
      state.query='';state.term='';state.topics=[];state.videoOnly=false;
    }
    // Accept links from the former separate page, the old heat toggle and the merged chart tabs.
    const heatParam=params.get('heat'),atlasParam=params.get('atlas');
    if(heatParam==='share')state.heat='share';
    if(atlasParam==='table'||atlasParam==='heat')state.atlas='heat';
    else if(['network','line'].includes(atlasParam))state.atlas=atlasParam;
    else if(heatParam==='trend')state.atlas='line';
    else if(heatParam==='share')state.atlas='heat';
    else if(view==='distribution')state.atlas='heat';
    syncControls();
    const semesterLink = view==='distribution' || ((!view || view==='overview') && (params.has('atlas')||heatParam==='trend'||heatParam==='share'));
    const hasBoardParams = params.has('atlas')||params.has('talk')||params.has('term')||params.has('scope')||params.has('topic')||params.has('video')||params.has('unit')||Boolean(heatParam);
    const targetView = state.unit ? 'catalog' : semesterLink ? 'distribution' : Object.hasOwn(labels,view) ? view : hasBoardParams ? 'overview' : 'intro';
    setView(targetView);
    const talk=params.get('talk');
    const firstYear=terms[0].slice(0,4), lastYear=terms[terms.length-1].slice(0,4);
    window.MascotKit.config({intro:{text:`交大全球午餐会。
内容都在这里，随时可以开始。`}});
    window.MascotKit.initIntro(()=>{if(byId.has(talk))openLecture(talk);});
  }

  function setupMusic() {
    const button=$('#musicToggle');
    if(!button||!window.BgmKit) return;
    window.BgmKit.init({src:'public/audio/bgm.mp3?v=20261213b',volume:0.22,fx:false,bars:false,mount:false});
    const audio=$('#bgmAudio');
    if(!audio) return;
    audio.preload='none';
    const sync=()=>{
      const on=!audio.paused && !audio.ended && !audio.error;
      button.textContent=on?'音乐 开':'音乐 关';
      button.classList.toggle('on',on);
      button.setAttribute('aria-pressed',String(on));
      button.title=on?'关闭背景音乐':'开启背景音乐';
    };
    for(const event of ['playing','pause','ended','error']) audio.addEventListener(event,sync);
    button.addEventListener('click',()=>window.BgmKit.toggle());
    sync();
  }

  function setupTools() {
    loadShelf();
    setupMusic();
    $('#randomTalk').onclick=randomTalk;
    $('#savedTalks').onclick=()=>{renderShelf();$('#shelf').showModal();};
    window.addEventListener('storage',event=>{
      if(event.key!==shelfKey&&event.key!==null)return;
      loadShelf();
      if($('#shelf').open)renderShelf();
      if($('#saveLecture'))bindSave(byId.get($('#lectureDetail').dataset.id));
    });
    $$('[data-info]').forEach(button=>button.onclick=()=>openInfo(button.dataset.info));
    $('#replayCoverage').style.width=(100*data.counts.video/data.counts.linked)+'%';
    $('#sourceExceptions').textContent=`${data.counts.linked-data.counts.video} 场未找到回放 · ${data.counts.linked-data.counts.date} 场仅确认学期`;
    $('#showPending').textContent=`查看 ${data.counts.sourcePending+data.counts.placeholders} 条未计入记录`;
    $('#notesDialog .notes-body').insertAdjacentHTML('beforeend',`<h3>讲者卡从哪里来</h3><p>${verified.filter(e=>e.portrait).length} 场讲座配有手绘风格的讲者画像。在讲座详情里，点击画像下方的链接就能查看照片和出处。多人合讲时保留所有署名，同一位讲者在横栏中只出现一次。</p>`);
    setupGuide();
    const ribbon=$('#speakerRibbon');
    if(window.ResizeObserver)new ResizeObserver(()=>syncRibbonLoop()).observe(ribbon);
    window.addEventListener('resize',syncRibbonLoop);
    let resumeAt=0;
    const pause=()=>{resumeAt=Date.now()+6500;};
    ['pointerdown','wheel','keydown'].forEach(name=>ribbon.addEventListener(name,pause,{passive:true}));
    // 克隆区与第一份同序号卡片的间距即循环周期；滚动位置按周期取模即无缝循环。
    const periodWidth=()=>{
      const first=ribbon.querySelector('.ribbon-person'),clone=ribbon.querySelector('.ribbon-clone');
      if(!first||!clone)return 0;
      const wrap=clone.offsetLeft-first.offsetLeft;
      return wrap>1?wrap:0;
    };
    let renderedPos=0;   // 浮点滚动位置，避免逐帧取整造成漂移卡顿
    let lastWrite=0;     // 脚本写入 scrollLeft 的时间
    let lastSent=0;      // 脚本期望写入的位置，用于和实际滚动位置比对、识别用户手动滚动
    let tween=null;      // 箭头单击缓动：{from,delta,start,dur}
    let glide=null;      // 箭头按住快滑：{dir,speed,held}
    let drag=null;       // 按住讲者拖动：{id,startX,startPos,moved}
    const maxPos=()=>Math.max(0,ribbon.scrollWidth-ribbon.clientWidth);
    const settlePos=pos=>{
      const wrap=periodWidth();
      if(wrap)return ((pos%wrap)+wrap)%wrap;
      return Math.max(0,Math.min(maxPos(),pos));
    };
    const writePos=pos=>{
      const next=settlePos(pos);
      lastWrite=performance.now();
      lastSent=next;
      if(Math.abs(ribbon.scrollLeft-next)>0.02)ribbon.scrollLeft=next;
      renderedPos=next;
    };
    ribbon._ribbonMotion={
      cancel(){tween=null;glide=null;},
      reset(){tween=null;glide=null;drag=null;ribbon.classList.remove('is-dragging');renderedPos=0;lastWrite=performance.now();lastSent=0;}
    };
    // 用户手动滚动（拖动滚动条、触摸、滚轮、键盘）时保留原位置，不回弹，可一直拉到最右端；
    // 暂停 6.5 秒后自动滚动从当前周期无缝接回，位置落在最左端。
    ribbon.addEventListener('scroll',()=>{
      const cur=ribbon.scrollLeft;
      if(performance.now()-lastWrite<140&&Math.abs(cur-lastSent)<=1)return;
      renderedPos=cur;
      pause();
    },{passive:true});
    const RIBBON_SPEED=22;          // 自动漂移速度 px/s
    const RIBBON_STEP=340;          // 点击箭头滑动距离（与原交互一致）
    const RIBBON_TWEEN=460;         // 点击箭头缓动时长 ms
    const RIBBON_HOLD_DELAY=240;    // 按住箭头多久后进入持续快滑
    const RIBBON_FAST=1200;         // 按住箭头持续快滑速度 px/s
    const RIBBON_FAST_RAMP=180;     // 快滑加速时间 ms
    const RIBBON_GLIDE_DECAY=110;   // 松开箭头后的减速时间常数 ms
    const RIBBON_DRAG_THRESHOLD=5;  // 超过该位移才视为拖动讲者而非点击
    let lastFrame=0;
    function ribbonTick(now){
      requestAnimationFrame(ribbonTick);
      const dt=Math.min(64,Math.max(0,now-(lastFrame||now)));
      lastFrame=now;
      if(state.view!=='overview'){tween=null;glide=null;if(drag){drag=null;ribbon.classList.remove('is-dragging');}return;}
      if(drag?.moved)return;
      if(glide){
        if(glide.held){
          const ramp=Math.min(1,(now-glide.start)/RIBBON_FAST_RAMP);
          const target=RIBBON_FAST*(0.35+0.65*ramp);
          glide.speed+=(target-glide.speed)*Math.min(1,dt/120);
        }else{
          glide.speed*=Math.exp(-dt/RIBBON_GLIDE_DECAY);
          if(glide.speed<18){glide=null;pause();return;}
        }
        if(Math.abs(ribbon.scrollLeft-renderedPos)>1.5)renderedPos=ribbon.scrollLeft;
        writePos(renderedPos+glide.dir*glide.speed*dt/1000);
        return;
      }
      if(tween){
        const p=Math.min(1,Math.max(0,(now-tween.start)/tween.dur));
        const eased=1-Math.pow(1-p,3);
        writePos(tween.from+tween.delta*eased);
        if(p>=1){tween=null;pause();}
        return;
      }
      if(reducedMotion.matches||document.hidden||$('dialog[open]')||ribbon.matches(':hover,:focus-within')||Date.now()<resumeAt)return;
      const box=ribbon.getBoundingClientRect();
      if(box.bottom<0||box.top>innerHeight)return;
      if(!periodWidth())return;
      if(Math.abs(ribbon.scrollLeft-renderedPos)>1.5)renderedPos=ribbon.scrollLeft;
      writePos(renderedPos+RIBBON_SPEED*dt/1000);
    }
    requestAnimationFrame(ribbonTick);
    // 单击箭头：向对应方向缓动 340px（循环周期内回绕）
    const slideBy=dir=>{
      if(!periodWidth())return;
      glide=null;
      if(reducedMotion.matches){writePos(settlePos(ribbon.scrollLeft+dir*RIBBON_STEP));pause();return;}
      const from=settlePos(ribbon.scrollLeft);
      renderedPos=from;
      tween={from,delta:dir*RIBBON_STEP,start:performance.now(),dur:RIBBON_TWEEN};
      pause();
    };
    // 按住箭头：短暂停留后自动沿该方向快速持续滑动，松开后平滑减速
    function bindArrow(button,dir){
      if(!button)return;
      let timer=0,holding=false,holdFired=false,released=false;
      const release=()=>{
        released=true;
        clearTimeout(timer);timer=0;
        if(holding){
          holding=false;
          if(glide&&glide.held)glide.held=false;
          pause();
        }
        if(holdFired)setTimeout(()=>{holdFired=false;},0);
      };
      button.addEventListener('pointerdown',e=>{
        if(e.button!==undefined&&e.button!==0)return;
        if(!periodWidth())return;
        released=false;holdFired=false;
        tween=null;
        pause();
        try{button.setPointerCapture(e.pointerId);}catch{}
        clearTimeout(timer);
        timer=setTimeout(()=>{
          if(released||!periodWidth())return;
          holding=true;holdFired=true;
          glide={dir,held:true,speed:RIBBON_FAST*0.2,start:performance.now()};
        },RIBBON_HOLD_DELAY);
      });
      button.addEventListener('pointerup',release);
      button.addEventListener('pointercancel',release);
      button.addEventListener('lostpointercapture',release);
      button.addEventListener('click',()=>{
        if(holdFired){holdFired=false;return;}
        slideBy(dir);
      });
    }
    bindArrow($('#ribbonPrev'),-1);
    bindArrow($('#ribbonNext'),1);
    // 按住讲者直接向左/向右拖动（鼠标、触摸、触控笔），松手后暂停 6.5 秒再自动接回
    let dragClickGuard=false;
    ribbon.addEventListener('dragstart',e=>e.preventDefault());
    ribbon.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse'&&e.button!==0)return;
      if(!periodWidth())return;
      drag={id:e.pointerId,startX:e.clientX,startPos:settlePos(ribbon.scrollLeft),moved:false};
      pause();
    });
    ribbon.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const dx=e.clientX-drag.startX;
      if(!drag.moved){
        if(Math.abs(dx)<RIBBON_DRAG_THRESHOLD)return;
        drag.moved=true;tween=null;glide=null;
        ribbon.classList.add('is-dragging');
        try{ribbon.setPointerCapture(e.pointerId);}catch{}
      }
      writePos(drag.startPos-dx);
      if(e.cancelable)e.preventDefault();
    });
    const endDrag=e=>{
      if(!drag||(e&&e.pointerId!==undefined&&e.pointerId!==drag.id))return;
      const moved=drag.moved;
      drag=null;
      ribbon.classList.remove('is-dragging');
      if(moved){
        pause();
        dragClickGuard=true;
        setTimeout(()=>{dragClickGuard=false;},0);
      }
    };
    window.addEventListener('pointerup',endDrag);
    window.addEventListener('pointercancel',endDrag);
    ribbon.addEventListener('lostpointercapture',endDrag);
    ribbon.addEventListener('click',e=>{
      if(!dragClickGuard)return;
      dragClickGuard=false;
      e.preventDefault();e.stopPropagation();
    },true);
  }

  setupTools();
  setupShare();
  openSharedPage();
})();
