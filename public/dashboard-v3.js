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
  const state = {view:'overview',query:'',term:'',topics:[],scope:'linked',videoOnly:false,limit:24,heat:'count',spotlight:0,tour:false,media:'portrait',atlas:'network'};
  const labels = {overview:['一眼看懂午餐会','研究总览'],catalog:['查找一场讲座','讲座目录']};
  let hoverTimer, statusTimer, searchTimer, spotlightHover = false, playerTimer;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  // 同一件事常有好几种说法。先给常见换说法，再按字段权重做相关度排序。
  const SEARCH_ALIASES = {
    '午餐会':[''], '午餐':[''], '午间':[''], '讲座':[''], '报告':[''], '讲者':[''],
    '音乐':['语音','音频','声音','声学','语音编辑'],
    '声音':['语音','音频','声学'],
    '视频':['回放','视觉','生成','video'],
    '电影':['视觉','生成'],
    '机器人':['具身','操作','3D感知','自动驾驶','机械臂','robot'],
    '医疗':['医学','影像','健康','生物','medical'],
    '农业':['智慧农业','强化学习'],
    '芯片':['算力','硬件','FPGA','GPU','chip'],
    '隐私':['安全','可信','对抗','privacy'],
    '自动驾驶':['驾驶','BEV','感知','智能体','autonomous driving'],
    '推荐':['推荐系统','个性化'],
    '大模型':['大语言模型','LLM','语言模型','foundation model','large language model'],
    '人工智能':['AI','大模型','机器学习','artificial intelligence'],
    '安全':['可信','隐私','对抗','security'],
    '联邦学习':['联邦','federated learning','federated'],
    '量子':['量子计算','量子性质','quantum'],
    '图':['图神经网络','图论','图表示'],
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
  function pinyinFieldScore(field, compactTerm) {
    if (!field.hasCjk || !compactTerm || CJK_RE.test(compactTerm)) return 0;
    const py = fieldPinyin(field);
    if (!py.text && !py.syllables.length) return 0;
    const factor = LOW_PINYIN_FIELD_TYPES.has(field.type) ? PINYIN_LOW_FIELD_FACTOR : 1;
    if (py.text === compactTerm || py.text.startsWith(compactTerm)) {
      return field.weight * PINYIN_WEIGHT * factor;
    }
    if (compactTerm.length >= 3 && py.syllables.some(syllable =>
      syllable === compactTerm || syllable.startsWith(compactTerm))) {
      return field.weight * PINYIN_INNER_WEIGHT * factor;
    }
    if (compactTerm.length < 4) return 0;
    if (py.text.includes(compactTerm)) return field.weight * PINYIN_INNER_WEIGHT * factor;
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
  const ALIAS_KEYS = Object.keys(SEARCH_ALIASES)
    .filter(key => key.length > 1)
    .sort((a, b) => b.length - a.length);
  const latinTermRegex = new Map();
  const regexEscape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
    if (!CJK_RE.test(token) || SEARCH_ALIASES[token]) return [token];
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
      .replace(/\s*[与和及或]\s+/g, ' ');
    const tokens = [...new Set(
      normalized.split(/[\s,，、/|_\-—–]+/).filter(Boolean).flatMap(segmentChineseToken),
    )].filter(token => !['与', '和', '及', '或', '的'].includes(token));
    if (!tokens.length) return [];
    const directTokens = new Set(tokens);
    const groups = tokens.map(term => {
      const aliases = (SEARCH_ALIASES[term] || [])
        .map(alias => String(alias).toLocaleLowerCase())
        .filter(alias => alias && alias !== term && !directTokens.has(alias));
      return [term, ...new Set(aliases)];
    });
    if (groups.length > 1) {
      const aliasCount = new Map();
      groups.forEach(group => group.slice(1).forEach(alias => aliasCount.set(alias, (aliasCount.get(alias) || 0) + 1)));
      return groups.map(group => [group[0], ...group.slice(1).filter(alias => aliasCount.get(alias) === 1)]);
    }
    return groups;
  }
  const queryGroupCache = new Map();
  function queryGroups(query) {
    const key = String(query || '').trim().toLocaleLowerCase();
    if (!queryGroupCache.has(key)) queryGroupCache.set(key, key ? buildQueryGroups(key) : []);
    return queryGroupCache.get(key);
  }
  function fieldScore(field, term, direct) {
    const compactTerm = compactForMatch(term);
    if (termMatches(field.text, term)) {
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
    if (!query || state.view === 'catalog' || filteredRows().length) {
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
    return events.filter(e => (state.scope === 'all' || (state.scope === 'pending' ? e.status !== 'linked' : e.status === 'linked')) && rowMatchesQuery(e, state.query));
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
    state.view=view;
    $$('.view').forEach(el=>el.classList.toggle('active',el.id==='view-'+view));
    $$('.nav-item[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    $('#viewEyebrow').textContent=labels[view][0];$('#viewTitle').textContent=labels[view][1];
    hideHover();render();
    window.scrollTo({top:0,behavior:'instant'});
  }
  function update(patch, message) { Object.assign(state,patch,{limit:24,spotlight:0}); hideHover();syncControls();render();if(message)announce(message); }
  function toggleTopic(topic) { const next=state.topics.includes(topic)?state.topics.filter(t=>t!==topic):[...state.topics,topic];update({topics:next},next.length?'已筛选同时包含所选主题的讲座':'已取消主题筛选'); }
  function setPair(a,b) { update({topics:[a,b]},'已筛选两个主题的交叉讲座'); }
  function reset() {update({query:'',term:'',topics:[],scope:'linked',videoOnly:false},'已恢复默认筛选');}
  function syncControls(){ $('#search').value=state.query;$('#term').value=state.term;$('#scope').value=state.scope;$('#videoOnly').checked=state.videoOnly; }
  function renderSelection() {
    const chips=state.topics.map(t=>`<span class="selection-chip" style="--chip-color:${color(t)}">${esc(t)}<button data-remove-topic="${esc(t)}" aria-label="取消${esc(t)}筛选">×</button></span>`);
    if(state.term)chips.unshift(`<span class="selection-chip">${esc(state.term)}<button id="removeTerm" aria-label="取消学期筛选">×</button></span>`);
    if(state.query.trim())chips.push(`<span class="selection-chip">${esc(state.query.trim())}<button id="removeQuery" aria-label="清除搜索">×</button></span>`);
    if(state.videoOnly)chips.push('<span class="selection-chip">已收录回放<button id="removeVideo" aria-label="取消回放筛选">×</button></span>');
    $('#selectionChips').innerHTML=chips.length?chips.join('')+(state.topics.length>1?'<span class="scope-note">同时包含所选主题</span>':''):`<span class="scope-note">${state.scope==='linked'?'默认按附出处的记录统计':state.scope==='all'?'全部记录 · 图表仅统计已核实讲座':'出处不足的旧记录 · 不纳入图表'} · 图表与目录同步筛选</span>`;
    $$('[data-remove-topic]').forEach(b=>b.onclick=()=>toggleTopic(b.dataset.removeTopic));
    if($('#removeTerm'))$('#removeTerm').onclick=()=>update({term:''});
    if($('#removeQuery'))$('#removeQuery').onclick=()=>update({query:''});
    if($('#removeVideo'))$('#removeVideo').onclick=()=>update({videoOnly:false});
  }
  function renderMetrics(){
    const rows=filteredRows().filter(e=>e.status==='linked'), known=new Set(rows.flatMap(e=>e.speakers)).size;
    const multi=rows.filter(e=>e.categories.length>1).length, video=rows.filter(e=>e.bvid).length;
    const items=[['当前讲座',rows.length,'场',state.scope==='linked'?'均保留公告或回放链接':'仅统计可核实讲座','#536bec'],['跨主题讨论',multi,'场',rows.length?`${Math.round(multi/rows.length*100)}% 具有两个及以上标签`:'当前条件暂无记录','#9872cd'],['可看回放',video,'场','站内加载 · 附 B 站原始链接','#4c9b86'],['讲者署名',known,'个',rows.some(e=>!e.speaker)?'未证实记录的缺项见核对报告':'按姓名去重 · 合讲分别计名','#c69a5e']];
    $('#metrics').innerHTML=items.map(([label,value,unit,description,c],i)=>`<button class="metric glass" data-metric="${i}" style="--metric-color:${c}" aria-label="${label}${value}${unit}，点击查看"><span class="label">${label}</span><span class="value">${value}<small>${unit}</small></span><span class="description">${description}</span></button>`).join('');
    $$('[data-metric]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.metric);if(i===0)setView('catalog');else if(i===1){state.atlas='network';renderAtlas();$('#atlasPanel').scrollIntoView({block:'start',behavior:reducedMotion.matches?'instant':'smooth'});announce('已定位到七个主题的交叉图表');}else if(i===2){update({videoOnly:true});setView('catalog');}else{$('#speakerRibbon').scrollIntoView({block:'center',behavior:reducedMotion.matches?'instant':'smooth'});announce('点击讲者画像，右侧讲者卡会同步显示');}});
  }
  function pairs(rows){ const list=[];topics.forEach((a,i)=>topics.slice(i+1).forEach(b=>{const count=rows.filter(e=>e.categories.includes(a)&&e.categories.includes(b)).length;if(count)list.push({a,b,count});}));return list.sort((a,b)=>b.count-a.count||a.a.localeCompare(b.a)); }
  function hash(text){let h=2166136261;for(const c of text){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
  // ——— 主题与时间：整合图表（交叉网络 / 热力图 / 折线图 / 时间表） ———
  const atlasModes = ['network','heat','line','table'];
  function atlasRows(){ return chartRows().filter(e=>!state.videoOnly||e.bvid); }
  function jumpToLectures(patch, message){
    update({query:'',scope:'linked',videoOnly:false,...patch}, message);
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
    $('#atlasSub').hidden = mode!=='heat';
    const stage=$('#atlasStage');
    stage.className='atlas-stage mode-'+mode;
    if(mode==='network') stage.innerHTML='<div class="topic-map" id="topicMap" role="group" aria-label="七个主题的交叉与讲座关系图"></div><div id="topicLegend" class="topic-legend"></div>';
    else if(mode==='heat') stage.innerHTML='<div class="heat-reading"><p class="chart-intro" id="heatDescription"></p><div id="heatScale" class="heat-scale" aria-label="热力图统一色阶"></div></div><div id="heatmap" class="heatmap"></div>';
    else if(mode==='line') stage.innerHTML='<div id="lineChart" class="line-chart"></div><div id="lineLegend" class="topic-legend line-legend"></div>';
    else stage.innerHTML='<div id="timeTable" class="time-table-wrap"></div>';
  }
  function renderAtlas(){
    const mode = atlasModes.includes(state.atlas) ? state.atlas : 'network';
    state.atlas = mode;
    atlasShell(mode);
    if(mode==='network') paintNetwork();
    else if(mode==='heat') paintHeatmap();
    else if(mode==='line') paintLine();
    else paintTable();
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
      svg+=`<circle class="map-lecture${activeRow&&activeRow.id===e.id?' is-focus':''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${e.categories.length>1?3.7:2.8}" fill="${color(e.categories[0])}" opacity="${selected?.68:.12}" data-event="${e.id}" tabindex="0" role="button" aria-label="在讲者卡查看：${esc(e.title)}"/>`;
    });
    topics.forEach(t=>{const p=points.get(t),n=countTopic(rows,t),active=state.topics.includes(t);svg+=`<g class="map-topic" data-topic="${esc(t)}" tabindex="0" role="button" aria-pressed="${active}" aria-label="筛选${t}，${n}场"><rect x="${p.x-66}" y="${p.y-16}" width="132" height="32" rx="16" fill="var(--solid)" stroke="${color(t)}" stroke-width="${active?2:1}" stroke-opacity="${active?1:.3}"/><circle cx="${p.x-52}" cy="${p.y}" r="3" fill="${color(t)}"/><text x="${p.x-42}" y="${p.y+4.3}" fill="${color(t)}" font-size="12.5" font-weight="600">${t}</text><text x="${p.x+52}" y="${p.y+4.3}" text-anchor="end" fill="var(--muted)" font-size="11">${n}</text></g>`;});
    if(!rows.length)svg+='<text x="450" y="210" text-anchor="middle" fill="var(--muted)" font-size="16">当前条件暂无讲座</text>';
    svg+='</svg>';
    const map=$('#topicMap');map.innerHTML=svg;
    $('#topicLegend').innerHTML=topics.map(t=>`<button class="topic-button ${state.topics.includes(t)?'active':''}" style="--topic:${color(t)}" data-topic="${esc(t)}" aria-pressed="${state.topics.includes(t)}"><i></i>${esc(t)}<strong>${countTopic(rows,t)}</strong></button>`).join('');
    const cross=rows.filter(e=>e.categories.length>1).length;
    $('#atlasIntro').textContent='每一场讲座是一个小圆点，落在它所属的主题之间；连线越粗，两个主题共同出现的讲座越多。点主题筛选，点圆点在右侧讲者卡查看这场讲座，再由讲者卡打开介绍与回放。';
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
    const emphasis=(selected,id)=>{
      map.classList.add('network-focusing');
      map.querySelectorAll('.map-lecture').forEach(el=>{const e=byId.get(el.dataset.event);const active=id?e.id===id:selected.every(t=>e.categories.includes(t));el.classList.toggle('network-muted',!active);el.classList.toggle('network-emphasis',active);});
      map.querySelectorAll('.network-link').forEach(el=>{const active=selected.length===1?[el.dataset.pairA,el.dataset.pairB].includes(selected[0]):selected.includes(el.dataset.pairA)&&selected.includes(el.dataset.pairB);el.classList.toggle('network-muted',!active);el.classList.toggle('network-emphasis',active);});
      map.querySelectorAll('.map-topic').forEach(el=>{const active=selected.includes(el.dataset.topic);el.classList.toggle('network-muted',!active);el.classList.toggle('network-emphasis',active);});
    };
    const clearEmphasis=()=>{map.classList.remove('network-focusing');map.querySelectorAll('.network-muted,.network-emphasis').forEach(el=>el.classList.remove('network-muted','network-emphasis'));};
    bindTopics(map);bindTopics($('#topicLegend'));bindPairs(map);
    const dotItem=row=>({data:{label:row.speaker||'旧记录未提供姓名',sub:`${row.term} · ${issueLabel(row)} · ${row.categories.join(' / ')}`,value:row.categories.length,unit:'个主题标签 · 点击圆点同步讲者卡',sample:row,sampleLabel:'这场讲座',sampleHint:'点击标题打开介绍'},jump:null});
    let px=0,py=0;
    map.querySelectorAll('.map-lecture').forEach(el=>{
      const row=byId.get(el.dataset.event);if(!row)return;
      const activate=()=>{if(syncSpotlight(row.id,{scroll:true}))announce(`讲者卡已同步：${row.speaker||'该讲者'} · ${row.title}`);};
      el.onclick=activate;
      el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate();}};
      el.onmousemove=e=>{px=e.clientX;py=e.clientY;positionHover(px,py);};
      el.onmouseenter=e=>{px=e.clientX;py=e.clientY;const item=dotItem(row);setAtlasFocus(item.data);hoverTimer=setTimeout(()=>showEventHover(row,px,py,'点击在右侧讲者卡查看'),140);};
      el.onmouseleave=()=>{clearTimeout(hoverTimer);hideHover();showDefault();};
      el.onfocus=()=>{const r=el.getBoundingClientRect();const item=dotItem(row);setAtlasFocus(item.data);showEventHover(row,r.right,r.top,'点击在右侧讲者卡查看');};
      el.onblur=()=>{hideHover();showDefault();};
    });
    map.querySelectorAll('.network-link').forEach(el=>{
      const a=el.dataset.pairA,b=el.dataset.pairB,list=rows.filter(e=>e.categories.includes(a)&&e.categories.includes(b));
      const enter=()=>{emphasis([a,b]);setAtlasFocus({label:`${a} × ${b}`,sub:'两个主题共同出现的讲座',value:list.length,unit:'场共现 · 点击连线筛选',sample:list[0],jumpLabel:`查看这 ${list.length} 场讲座 →`},{term:state.term||'',topics:[a,b]});};
      const leave=()=>{clearEmphasis();showDefault();};
      el.addEventListener('mouseenter',enter);el.addEventListener('focus',enter);el.addEventListener('mouseleave',leave);el.addEventListener('blur',leave);
    });
    const topicHover=(el)=>{
      const t=el.dataset.topic,list=rows.filter(e=>e.categories.includes(t));
      const enter=()=>{emphasis([t]);setAtlasFocus({label:t,sub:'单个主题的全部讲座',value:list.length,unit:'场关联讲座 · 点击主题筛选',sample:list[0],jumpLabel:`查看该主题 ${list.length} 场讲座 →`},{term:state.term||'',topics:[t]});};
      const leave=()=>{clearEmphasis();showDefault();};
      el.addEventListener('mouseenter',enter);el.addEventListener('focus',enter);el.addEventListener('mouseleave',leave);el.addEventListener('blur',leave);
    };
    map.querySelectorAll('.map-topic').forEach(topicHover);
    $('#topicLegend').querySelectorAll('[data-topic]').forEach(topicHover);
  }
  function paintHeatmap(){
    const rows=atlasRows();
    const left=146,top=64,cw=69,ch=47,width=left+terms.length*cw+10,height=top+topics.length*ch+7;
    const counts=topics.map(t=>terms.map(term=>rows.filter(e=>e.term===term&&e.categories.includes(t)).length));
    const totals=terms.map(term=>rows.filter(e=>e.term===term).length);
    const peak=Math.max(1,...counts.flat()),dark=document.documentElement.dataset.theme==='dark';
    const palette=dark?['#25394a','#294757','#30586a','#3d6b80','#56869b','#7aa1b5','#b2cbdc']:['#f3f6f8','#e6eef2','#d3e3e9','#b4cedb','#91b2c8','#698da9','#426683'];
    const shade=ratio=>palette[Math.min(6,Math.max(0,Math.ceil(ratio*6)))];
    $('#atlasSub').hidden=false;
    $('#atlasIntro').textContent='横向读时间，纵向比主题。每格数字是该学期收录的主题场次，可切换“场次 / 学期内占比”，所有格子共用同一套色阶；悬停看示例，点击格子筛选，再用下方按钮进入讲座目录。';
    $('#heatScale').innerHTML='<span>少</span>'+palette.map(c=>`<i style="background:${c}"></i>`).join('')+`<span>${state.heat==='count'?peak+' 场':'100%'}</span>`;
    let svg=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="七个主题与${terms.length}个学期的热力矩阵，统一${state.heat==='count'?'场次':'占比'}色阶"><rect id="crossRow" class="cross-line" x="0" y="0" width="${width}" height="${ch}" rx="7"/><rect id="crossCol" class="cross-line" x="0" y="0" width="${cw}" height="${height}" rx="7"/>`;
    svg+='<text x="7" y="23" fill="var(--muted)" font-size="10">编辑主题</text><text x="7" y="43" fill="var(--soft)" font-size="9">主题数可交叉</text>';
    terms.forEach((term,j)=>{
      const x=left+j*cw+cw/2,selected=state.term===term;
      svg+=`<text class="heat-axis" data-axis-col="${j}" x="${x}" y="20" text-anchor="middle" fill="${selected?'var(--blue)':'var(--text)'}" font-size="12" font-weight="${selected?650:500}">${term}</text><text x="${x}" y="40" text-anchor="middle" fill="var(--muted)" font-size="9">${totals[j]} 场收录</text>`;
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
    $('#heatDescription').textContent=state.heat==='count'?`所有格子共用一套色阶，颜色越${dark?'亮':'深'}，收录场次越多。`:'每格 = 该主题在该学期的场次 ÷ 该学期收录总数，所有主题共用 0—100% 色阶。';
    $('#atlasFootnote').textContent=(state.heat==='count'?`统一尺度 0—${peak} 场 · 数字 0 表示当前资料未收录对应讲座`:'多标签讲座会重复计入相关主题，同一学期各主题占比之和可能超过 100%')+' · 悬停看示例 · 点击格子筛选';
    $('#atlasJumpAll').textContent='进入讲座目录 →';
    $$('#atlasSub [data-heat]').forEach(b=>{b.classList.toggle('active',b.dataset.heat===state.heat);b.setAttribute('aria-pressed',String(b.dataset.heat===state.heat));});
    const cells=[...$('#heatmap').querySelectorAll('.heat-cell')];
    const cellItem=el=>{
      const term=el.dataset.heatTerm,topic=el.dataset.heatTopic,list=rows.filter(r=>r.term===term&&r.categories.includes(topic));
      return {data:{label:`${topic} · ${term}`,sub:'热力图单元格 · 点击格子筛选',value:Number(el.dataset.count),unit:`场 · 占该学期 ${el.dataset.share}%`,sample:list[0],jumpLabel:`查看这 ${list.length} 场讲座 →`},jump:{term,topics:[topic]}};
    };
    const selected=cells.find(el=>el.dataset.heatTerm===state.term&&state.topics.includes(el.dataset.heatTopic));
    const example=cells.slice().sort((a,b)=>Number(b.dataset.count)-Number(a.dataset.count)||termNumber(b.dataset.heatTerm)-termNumber(a.dataset.heatTerm))[0];
    const fallback=selected||example;
    const showDefault=()=>{if(fallback){const item=cellItem(fallback);setAtlasFocus(item.data,item.jump);}};
    cells.forEach(el=>{
      const apply=()=>{noteTopic=el.dataset.heatTopic;update({term:el.dataset.heatTerm,topics:[noteTopic]},`已筛选 ${el.dataset.heatTerm} · ${noteTopic}`);};
      const enter=()=>{const rr=$('#crossRow'),cc=$('#crossCol');rr.setAttribute('y',top+Number(el.dataset.row)*ch);cc.setAttribute('x',left+Number(el.dataset.col)*cw);rr.classList.add('visible');cc.classList.add('visible');$$('.heat-axis').forEach(a=>a.classList.toggle('focused',a.dataset.axisRow===el.dataset.row||a.dataset.axisCol===el.dataset.col));const item=cellItem(el);setAtlasFocus(item.data,item.jump);};
      const leave=()=>{$('#crossRow')?.classList.remove('visible');$('#crossCol')?.classList.remove('visible');$$('.heat-axis').forEach(a=>a.classList.remove('focused'));showDefault();};
      el.onclick=apply;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();apply();}};el.onmouseenter=enter;el.onfocus=enter;el.onmouseleave=leave;el.onblur=leave;
    });
    showDefault();
  }
  function paintLine(){
    const rows=atlasRows();
    const width=860,height=372,left=46,right=838,top=30,bottom=318;
    const stepX=(right-left)/Math.max(1,terms.length-1);
    const values=topics.map(t=>terms.map(term=>rows.filter(e=>e.term===term&&e.categories.includes(t)).length));
    const peak=Math.max(1,...values.flat());
    const tick=peak<=5?1:2;
    const yMax=Math.max(4,Math.ceil(peak/tick)*tick);
    const y=value=>bottom-value/yMax*(bottom-top);
    let svg=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="七个主题逐学期场次折线图，共用纵轴最大${yMax}场"><defs>`;
    topics.forEach((t,i)=>svg+=`<linearGradient id="line-fill-${i}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${color(t)}" stop-opacity=".14"/><stop offset="1" stop-color="${color(t)}" stop-opacity="0"/></linearGradient>`);
    svg+='</defs>';
    svg+=`<text x="${right}" y="14" text-anchor="end" fill="var(--muted)" font-size="10">统一纵轴 · 峰值 ${peak} 场</text>`;
    for(let v=0;v<=yMax;v+=tick){const yy=y(v);svg+=`<line x1="${left}" y1="${yy}" x2="${right}" y2="${yy}" stroke="var(--grid)" stroke-width="${v===0?1:.7}" stroke-dasharray="${v===0?'0':'2 5'}"/><text x="${left-9}" y="${yy+3.5}" text-anchor="end" fill="var(--muted)" font-size="10">${v}</text>`;}
    terms.forEach((term,j)=>{const x=left+j*stepX,on=state.term===term;svg+=`<line x1="${x}" y1="${top-4}" x2="${x}" y2="${bottom}" stroke="${on?'var(--blue)':'var(--grid)'}" stroke-width="${on?1.3:.6}" stroke-dasharray="${on?'0':'2 5'}" opacity="${on?.55:.75}"/><text x="${x}" y="${bottom+22}" text-anchor="middle" fill="${on?'var(--blue)':'var(--muted)'}" font-size="10.5" font-weight="${on?650:400}">${term}</text>`;});
    topics.forEach((t,i)=>{
      const dim=state.topics.length>0&&!state.topics.includes(t),on=state.topics.includes(t);
      const pts=values[i].map((n,j)=>[left+j*stepX,y(n)]);
      const line=pts.map((p,j)=>`${j?'L':'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      svg+=`<g class="line-series${dim?' is-dim':''}${on?' is-on':''}" data-line-series="${esc(t)}"><path d="${line} L${right},${bottom} L${left},${bottom} Z" fill="url(#line-fill-${i})" opacity="${dim?.22:.8}"/><path d="${line}" fill="none" stroke="${color(t)}" stroke-width="${on?2.8:2}" stroke-linecap="round" stroke-linejoin="round" opacity="${dim?.22:1}"/>`;
      values[i].forEach((n,j)=>{if(!n)return;const x=left+j*stepX,yy=y(n),focusDot=state.term===terms[j]&&on;svg+=`<circle class="line-point${focusDot?' is-focus':''}" cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" r="${focusDot?5:3.4}" fill="${color(t)}" stroke="var(--solid)" stroke-width="1.4" data-line-topic="${esc(t)}" data-line-term="${terms[j]}" data-value="${n}" tabindex="0" role="button" aria-label="${terms[j]}，${t}，${n}场" opacity="${dim?.25:1}"><title>${terms[j]} · ${t} · ${n} 场</title></circle>`;});
      svg+='</g>';
    });
    svg+='</svg>';
    $('#lineChart').innerHTML=svg;
    $('#lineLegend').innerHTML=topics.map(t=>`<button class="topic-button ${state.topics.includes(t)?'active':''}" style="--topic:${color(t)}" data-topic="${esc(t)}" aria-pressed="${state.topics.includes(t)}"><i></i>${esc(t)}<strong>${rows.filter(e=>e.categories.includes(t)).length}</strong></button>`).join('');
    bindTopics($('#lineLegend'));
    $('#atlasIntro').textContent='七条折线分别代表七个主题：横轴是学期，纵轴是该学期收录的场次，各主题共用同一刻度。悬停看某一点，点击数据点选中并筛选，再用下方按钮进入讲座目录；带多个标签的讲座会在多条线上各计一次。';
    $('#atlasFootnote').textContent=`统一纵轴 0—${yMax} 场 · 峰值 ${peak} 场 · ${terms.length} 个已收录学期 · 0 或空缺表示该学期未收录此主题`;
    $('#atlasJumpAll').textContent='进入讲座目录 →';
    const pointItem=(topic,term)=>{
      const list=rows.filter(e=>e.term===term&&e.categories.includes(topic));
      const total=rows.filter(e=>e.term===term).length,share=total?Math.round(list.length/total*100):0;
      return {data:{label:`${topic} · ${term}`,sub:'折线图数据点 · 点击数据点筛选',value:list.length,unit:`场 · 占该学期 ${share}%`,sample:list[0],jumpLabel:`查看这 ${list.length} 场讲座 →`},jump:{term,topics:[topic]}};
    };
    let peakTopic=topics[0],peakTerm=terms[terms.length-1],peakN=-1;
    values.forEach((arr,i)=>arr.forEach((n,j)=>{if(n>peakN||(n===peakN&&termNumber(terms[j])>termNumber(peakTerm))){peakN=n;peakTopic=topics[i];peakTerm=terms[j];}}));
    const selected=state.term&&terms.includes(state.term)&&state.topics.length===1&&topics.includes(state.topics[0])?{topic:state.topics[0],term:state.term}:null;
    const showDefault=()=>{const p=selected||{topic:peakTopic,term:peakTerm};const item=pointItem(p.topic,p.term);setAtlasFocus(item.data,item.jump);};
    showDefault();
    $('#lineChart').querySelectorAll('.line-point').forEach(el=>{
      const topic=el.dataset.lineTopic,term=el.dataset.lineTerm,item=pointItem(topic,term);
      const group=el.closest('.line-series');
      const apply=()=>{noteTopic=topic;update({term,topics:[topic]},`已筛选 ${term} · ${topic}`);};
      const enter=()=>{setAtlasFocus(item.data,item.jump);group?.classList.add('hover-on');};
      const leave=()=>{showDefault();group?.classList.remove('hover-on');};
      el.onclick=apply;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();apply();}};el.onmouseenter=enter;el.onfocus=enter;el.onmouseleave=leave;el.onblur=leave;
    });
  }
  function paintTable(){
    const rows=atlasRows();
    const body=terms.map(term=>{
      const list=rows.filter(e=>e.term===term);
      const tally=topics.map(t=>({t,n:list.filter(e=>e.categories.includes(t)).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n||topics.indexOf(a.t)-topics.indexOf(b.t));
      const sample=list[0];
      return `<tr class="time-row${state.term===term?' is-active':''}" data-table-term="${term}"><th scope="row"><button class="table-term" data-table-go="${term}">${term}</button></th><td class="table-total">${list.length}<small>场</small></td><td><div class="table-chips">${tally.map(x=>`<button class="table-chip" data-table-chip-term="${term}" data-table-chip-topic="${esc(x.t)}" style="--topic:${color(x.t)}"><i></i>${esc(x.t)}<b>${x.n}</b></button>`).join('')||'<span class="table-none">暂无收录</span>'}</div></td><td>${sample?`<button class="table-sample" data-sample-event="${sample.id}"><small>${esc(sample.speaker||'讲者未载明')}</small><span>${esc(sample.title)}</span></button>`:'<span class="table-none">—</span>'}</td><td class="table-action"><button class="text-button" data-table-go="${term}">进入目录 →</button></td></tr>`;
    }).join('');
    $('#timeTable').innerHTML=`<table class="time-table"><caption class="sr-only">各学期收录场次、主题分布与代表讲座</caption><thead><tr><th scope="col">学期</th><th scope="col">收录</th><th scope="col">主题分布（场次）</th><th scope="col">代表讲座</th><th scope="col"><span class="sr-only">进入目录</span></th></tr></thead><tbody>${body}</tbody></table>`;
    $('#atlasIntro').textContent='按学期从早到晚列出收录场次、主题分布和一场代表讲座。点主题标签直接查看该学期这个方向的讲座；点学期或“进入目录”查看该学期全部讲座；点代表讲座打开介绍与回放。';
    $('#atlasFootnote').textContent=`共 ${rows.length} 场 · 主题标签可重叠，同一场讲座会按标签计入多个主题 · 按已收录学期排列`;
    $('#atlasJumpAll').textContent='进入讲座目录 →';
    const latest=rows.slice().sort((a,b)=>termNumber(b.term)-termNumber(a.term)||b.issue-a.issue)[0];
    const defTerm=(state.term&&terms.includes(state.term))?state.term:(latest?latest.term:terms[terms.length-1]);
    const termItem=term=>{
      const list=rows.filter(e=>e.term===term),topicsN=topics.filter(t=>list.some(e=>e.categories.includes(t))).length;
      return {data:{label:`${term} · 学期概览`,sub:'时间表 · 点击学期查看全部讲座',value:list.length,unit:`场收录 · 涉及 ${topicsN} 个主题`,sample:list[0],jumpLabel:`查看 ${term} 全部 ${list.length} 场讲座 →`},jump:{term,topics:[]}};
    };
    const showDefault=()=>{const item=termItem(defTerm);setAtlasFocus(item.data,item.jump);};
    showDefault();
    $('#timeTable').querySelectorAll('[data-table-go]').forEach(b=>b.onclick=e=>{e.stopPropagation();jumpToLectures({term:b.dataset.tableGo,topics:[]});});
    $('#timeTable').querySelectorAll('[data-table-chip-topic]').forEach(b=>b.onclick=e=>{e.stopPropagation();jumpToLectures({term:b.dataset.tableChipTerm,topics:[b.dataset.tableChipTopic]});});
    $('#timeTable').querySelectorAll('[data-sample-event]').forEach(b=>b.onclick=e=>{e.stopPropagation();openLecture(b.dataset.sampleEvent);});
    $('#timeTable').querySelectorAll('.time-row').forEach(tr=>{
      const rowTerm=tr.dataset.tableTerm,item=termItem(rowTerm);
      const go=()=>jumpToLectures({term:rowTerm,topics:[]});
      const enter=()=>setAtlasFocus(item.data,item.jump);
      tr.onclick=go;
      tr.onkeydown=e=>{if(e.target===tr&&(e.key==='Enter'||e.key===' ')){e.preventDefault();go();}};
      tr.addEventListener('mouseenter',enter);tr.addEventListener('focusin',enter);tr.addEventListener('mouseleave',showDefault);tr.addEventListener('focusout',showDefault);
    });
  }
  function bindTopics(root){root.querySelectorAll('[data-topic]').forEach(el=>{el.onclick=()=>toggleTopic(el.dataset.topic);if(el.tagName.toLowerCase()!=='button')el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleTopic(el.dataset.topic);}};});}
  function bindPairs(root){root.querySelectorAll('[data-pair-a]').forEach(el=>{const fn=()=>{if(state.atlas!=='network')state.atlas='network';setPair(el.dataset.pairA,el.dataset.pairB);};el.onclick=fn;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fn();}};});}
  function bindEvents(root){root.querySelectorAll('[data-event]').forEach(el=>{const row=byId.get(el.dataset.event);if(!row)return;el.onclick=()=>openLecture(row.id);if(!['button','article'].includes(el.tagName.toLowerCase()))el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openLecture(row.id);}};el.onmouseenter=e=>{hoverTimer=setTimeout(()=>showEventHover(row,e.clientX,e.clientY),120);};el.onmousemove=e=>positionHover(e.clientX,e.clientY);el.onmouseleave=hideHover;el.onfocus=()=>{const r=el.getBoundingClientRect();showEventHover(row,r.right,r.top);};el.onblur=hideHover;});}
  function positionHover(x,y){const tip=$('#hoverCard');if(tip.hidden)return;const box=tip.getBoundingClientRect();tip.style.left=Math.max(12,Math.min(x+18,innerWidth-box.width-12))+'px';tip.style.top=Math.max(12,Math.min(y+16,innerHeight-box.height-12))+'px';}
  function showHover(markup,x,y){const tip=$('#hoverCard');tip.innerHTML=markup;tip.hidden=false;positionHover(x,y);}
  function showEventHover(row,x,y,hint='点击阅读介绍'){if($('dialog[open]'))return;showHover(`<div class="hover-header">${speakerImage(row)?speakerMarkup(row):''}<div><strong>${esc(row.speaker||'旧记录未提供姓名')}</strong><small>${esc(row.term)} · ${issueLabel(row)}</small></div></div><h3>${esc(row.title)}</h3><p>${esc(row.summary?row.summary.slice(0,110)+(row.summary.length>110?'…':''):'旧记录缺少本场出处，点击查看具体核对情况。')}</p><div class="tags">${tags(row)}</div><div class="tip-hint">${esc(hint)}${row.bvid?' · 可加载站内回放':''}</div>`,x,y);}
  function hideHover(){clearTimeout(hoverTimer);$('#hoverCard').hidden=true;}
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
  function renderSpeakerRibbon(){
    const seen=new Set();
    const rows=spotlightRows().filter(e=>{if(!speakerImage(e)||seen.has(e.speaker))return false;seen.add(e.speaker);return true;});
    const current=spotlightRows(),activeId=current.length?current[state.spotlight%current.length].id:'';
    $('#ribbonCount').textContent=rows.length?`${rows.length} 张讲者卡 · 点击同步到右侧讲者卡`:'当前筛选暂无讲者照片';
    $('#speakerRibbon').innerHTML=rows.length?rows.map((r,i)=>`<button class="ribbon-person${r.id===activeId?' active':''}" data-event="${r.id}" aria-pressed="${r.id===activeId}" style="--portrait-tone:${color(r.categories[0])}" aria-label="在讲者卡查看${esc(r.speaker)}：${esc(r.title)}"><span class="ribbon-image">${speakerMarkup(r,i>=8)}</span><span>${esc(r.speaker)}</span></button>`).join(''):'<p class="ribbon-empty">该组合暂无讲者照片，可在目录中继续查看讲座资料。</p>';
    $('#ribbonNext').hidden=rows.length<5;
    $$('#speakerRibbon .ribbon-person').forEach(el=>{
      const row=byId.get(el.dataset.event);if(!row)return;
      const activate=()=>{if(syncSpotlight(row.id,{scroll:true}))announce(`讲者卡已同步：${row.speaker||'该讲者'} · ${row.title}`);};
      el.onclick=activate;
      el.onmouseenter=e=>{hoverTimer=setTimeout(()=>showEventHover(row,e.clientX,e.clientY,'点击在右侧讲者卡查看'),120);};
      el.onmousemove=e=>positionHover(e.clientX,e.clientY);
      el.onmouseleave=hideHover;
      el.onfocus=()=>{const r=el.getBoundingClientRect();showEventHover(row,r.right,r.top,'点击在右侧讲者卡查看');};
      el.onblur=hideHover;
    });
  }
  function syncSpotlight(id, opts={}){
    const rows=spotlightRows(),index=rows.findIndex(row=>row.id===id);
    if(index<0)return false;
    state.spotlight=index;state.media='portrait';
    if(state.tour){state.tour=false;$('#tourToggle').textContent='▷';$('#tourToggle').setAttribute('aria-label','开始轮播讲者');}
    renderSpotlight();
    const panel=$('#spotlight');
    panel.classList.remove('syncing');void panel.offsetWidth;panel.classList.add('syncing');
    if(opts.scroll){const r=panel.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight)panel.scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth',block:'center'});}
    return true;
  }
  function renderSpotlight(){
    const rows=spotlightRows();if(!rows.length){$('#spotlightContent').innerHTML='<div class="empty-state"><h3>暂无匹配讲座</h3><p>减少一个主题筛选即可。</p></div>';$('#spotlightIndex').textContent='0 / 0';$$('#speakerRibbon .ribbon-person').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false');});return;}
    state.spotlight=((state.spotlight%rows.length)+rows.length)%rows.length;const row=rows[state.spotlight],c=color(row.categories[0]);
    const sourceImage=row.poster||row.videoCover;const usePoster=Boolean(sourceImage&&(state.media==='poster'||!speakerImage(row)));
    $$('.media-switch button').forEach(b=>{const active=b.dataset.media===(usePoster?'poster':'portrait');b.classList.toggle('active',active);b.setAttribute('aria-pressed',active);b.disabled=b.dataset.media==='poster'?!sourceImage:!speakerImage(row);});
    $('#spotlightContent').innerHTML=`<div class="speaker-art ${usePoster?'poster-mode':''}" style="--speaker-color:${c}">${usePoster?`<img src="public/${sourceImage}" alt="${esc(row.title)}的官方来源图片">`:speakerMarkup(row)}</div><div class="spotlight-name"><h3>${esc(row.speaker||'旧记录未提供姓名')}</h3><span>${usePoster?(row.poster?'官方原始海报':'官方视频封面'):speakerImage(row)?.label||'文字署名'}</span></div><div class="spotlight-title">${esc(row.title)}</div><div class="spotlight-meta">${esc(row.term)} · ${issueLabel(row)}${row.date?' · '+row.date:''}</div><p class="spotlight-summary">${esc(row.summary||'旧记录缺少可核实摘要，详情中列明原因。')}</p><button class="primary-button" data-open="${row.id}">${row.bvid?'观看回放与介绍':'阅读讲座介绍'}</button>`;
    $('#spotlightContent [data-open]').onclick=()=>openLecture(row.id);
    $('#spotlightIndex').textContent=`${String(state.spotlight+1).padStart(2,'0')} / ${rows.length} · ${state.tour?'轮播中':'手动浏览'}`;
    $$('#speakerRibbon .ribbon-person').forEach(b=>{const on=b.dataset.event===row.id;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));if(on){const rail=$('#speakerRibbon'),br=b.getBoundingClientRect(),rr=rail.getBoundingClientRect();if(br.left<rr.left||br.right>rr.right)rail.scrollBy({left:br.left-rr.left-(rr.width-br.width)/2,behavior:reducedMotion.matches?'instant':'smooth'});}});
    $$('#topicMap .map-lecture').forEach(el=>el.classList.toggle('is-focus',el.dataset.event===row.id));
  }
  function renderPairs(){
    const rows=chartRows().filter(e=>(!state.term||e.term===state.term)&&(!state.videoOnly||e.bvid)),pp=pairs(rows).slice(0,7),max=pp[0]?.count||1;
    $('#pairList').innerHTML=pp.length?pp.map(p=>`<button class="pair-row" data-pair-a="${p.a}" data-pair-b="${p.b}" style="--pair-a:${color(p.a)};--pair-b:${color(p.b)}"><div class="pair-label"><span><i></i>${p.a}<span>×</span><i></i>${p.b}</span><strong>${p.count}</strong></div><div class="pair-track"><span style="width:${p.count/max*100}%"></span></div></button>`).join(''):'<p class="chart-intro">当前条件下没有共现记录。</p>';
    bindPairs($('#pairList'));
  }
  function renderMatched(){const rows=orderedRows().filter(e=>e.status==='linked');const hasQuery=Boolean(state.query.trim());$('#matchedTitle').textContent=hasQuery?`搜索结果 · ${rows.length} 场讲座`:(state.term||state.topics.length)?`筛选结果 · ${rows.length} 场讲座`:'从图表进入讲座';$('#matchedTalks').innerHTML=rows.slice(0,3).map(r=>`<button class="match-card" data-event="${r.id}"><small>${r.term} · ${issueLabel(r)}</small><h3>${esc(r.title)}</h3><span>${esc(r.speaker||'旧记录未提供姓名')} ${r.bvid?'· 回放已收录':''}</span></button>`).join('')||'<div class="empty-state"><h3>当前组合没有匹配记录</h3><p>可重置筛选或选择其他格子。</p></div>';bindEvents($('#matchedTalks'));}
  function renderCatalog(){
    const rows=orderedRows();
    const sortLabel=state.query.trim()?'按相关度排序，同分按回放与学期倒序':'回放优先，同组按学期倒序';
    $('#catalogCount').textContent=`${rows.length} 条记录 · ${rows.filter(e=>e.bvid).length} 条附回放 · ${sortLabel}`;
    $('#catalogTopics').innerHTML=topics.map(t=>`<button class="topic-button ${state.topics.includes(t)?'active':''}" data-topic="${t}" style="--topic:${color(t)}" aria-pressed="${state.topics.includes(t)}"><i></i>${t}</button>`).join('');bindTopics($('#catalogTopics'));
    const empty = `<div class="empty-state"><h3>没有找到匹配讲座</h3><p>换一个更短的关键词，或从这些词开始。</p><div class="empty-suggestions">${['语音','联邦学习','自动驾驶','医学影像','量子','大模型'].map(word=>`<button type="button" data-suggest="${esc(word)}">${esc(word)}</button>`).join('')}</div></div>`;
    $('#talkList').innerHTML=rows.slice(0,state.limit).map(r=>`<article class="talk-row glass" data-event="${r.id}"><span class="talk-avatar">${speakerMarkup(r,true)}</span><div><button class="talk-title talk-title-button">${esc(r.title==='待补'?'仅有期号的旧占位':r.title)}</button><div class="talk-meta"><span>${r.term} · ${issueLabel(r)}</span><span>${esc(r.speaker||'旧记录未提供姓名')}</span>${r.date?`<span>${r.date}</span>`:''}</div><p class="talk-summary">${esc(r.summary||r.notes[0]||'旧记录没有可核实的摘要，详情内列明原因。')}</p><div class="tags" style="margin-top:9px">${tags(r)}</div></div><div class="talk-tail">${r.status!=='linked'?'<span class="pending-badge">'+(r.status==='placeholder'?'未证实期号占位':'出处不足')+'</span>':''}${r.bvid?'<button class="watch-button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7Z"/></svg>站内观看</button>':'<span>查阅范围内未找到回放</span>'}<span>介绍与原始出处</span></div></article>`).join('')||empty;
    $$('#talkList [data-suggest]').forEach(button=>button.onclick=()=>{update({query:button.dataset.suggest,term:'',topics:[],scope:'linked',videoOnly:false},`搜索“${button.dataset.suggest}”`);});
    $('#loadMore').hidden=rows.length<=state.limit;if(!$('#loadMore').hidden)$('#loadMore').textContent=`继续加载 · 还有 ${rows.length-state.limit} 条`;bindEvents($('#talkList'));
  }
  function openLecture(id){
    const row=byId.get(id);if(!row)return;hideHover();clearTimeout(playerTimer);
    $('#lectureDetail').dataset.id=id;
    const pending=row.status!=='linked';
    const summary=row.summary||row.notes[0]||'旧记录没有可核实的摘要。';
    const bio=row.speakerBio||row.speakerRole||`讲者署名：${row.speaker||'旧记录未提供姓名'}。${row.availability?.speakerBio||'姓名来源见下方出处。'}`;
    $('#dialogLabel').textContent=`${row.term} · ${issueLabel(row)}${pending?' · 出处不足':''}`;
    const related=events.filter(e=>e.bvid&&e.id!==id&&e.categories.some(t=>row.categories.includes(t))).map(e=>({row:e,overlap:e.categories.filter(t=>row.categories.includes(t))})).sort((a,b)=>b.overlap.length-a.overlap.length).slice(0,3);
    const video=row.bvid?`<section class="watch-section"><div class="watch-heading"><h3>午餐会 · 站内回放</h3><span>官方 B 站播放器</span></div><div id="playerArea" class="player-stage"></div><div class="player-status"><span id="playerStatus" role="status">正在连接 B 站播放器…</span><div class="player-actions"><a class="mobile-bili-link" href="${esc(row.video)}" target="_blank" rel="noopener noreferrer">B 站打开 ↗</a><button class="text-button" id="retryPlayer">重新加载</button></div></div></section>`:`<section class="watch-unavailable watch-apology"><div class="apology-stage">${window.MascotKit?window.MascotKit.mascotVideo('bow'):''}</div><div><h3>这一期还没找到回放</h3><p>介绍和官方海报还在，右侧也列了同主题的已收录回放。没有回放不等于没有录制，只是公开检索范围内还没找到。</p></div></section>`;
    const alternative=row.bvid?`<section class="replay-alternative"><span class="eyebrow">其他观看方式</span><h3>备用观看入口</h3><a class="bili-link" href="${esc(row.video)}" target="_blank" rel="noopener noreferrer">在哔哩哔哩打开</a><p>播放器无法加载或需要登录时，可使用此入口。播放清晰度与可用性由 B 站提供。</p></section>`:'';
    const next=related.length?`<section class="related-replays"><h3>继续探索相关回放</h3><p class="small-note">按共同主题标签关联</p>${related.map(({row:r,overlap})=>`<button data-related="${r.id}"><span>${esc(r.title)}</span><small>${esc(overlap.join(' · '))}</small></button>`).join('')}</section>`:'';
    $('#lectureDetail').innerHTML=`<div class="dialog-layout"><div><div class="tags">${tags(row)}</div><h2 class="dialog-title">${esc(row.title==='待补'?'仅有期号的旧占位':row.title)}</h2><p class="detail-metadata">${esc(row.speaker||'旧记录未提供姓名')}${row.date?' · '+row.date:''}${row.timeText?'<br>'+esc(row.timeText):''}${row.venue?' · '+esc(row.venue):''}</p>${video}${row.notes.map(n=>`<p class="detail-notice">${esc(n)}</p>`).join('')}<section class="detail-section"><h3>这场讲座讨论什么</h3><p>${esc(summary)}</p><p class="small-note">${esc(row.summaryNote)}</p></section><section class="detail-section"><h3>讲者介绍</h3><p>${esc(bio)}</p><p class="small-note">讲者背景取自活动资料或下列公开来源，履历中的年份按原文标注。</p></section><section class="detail-section"><h3>原始来源</h3><div class="source-links">${row.sources.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a>`).join('')||'<p class="small-note">旧记录未保存可核实的出处，原因见上方说明。</p>'}</div><p class="small-note">${esc(row.registrationNote)}</p></section></div><aside class="detail-sidebar">${pending?'':'<button class="outline-button save-button" id="saveLecture"></button>'}${alternative}${speakerImage(row)?speakerMarkup(row):row.videoCover?`<img class="poster" src="public/${row.videoCover}" alt="官方视频封面">`:''}<h3>${esc(row.speaker||'旧记录未提供姓名')}</h3><small>${imageCredit(row)}</small>${next}${row.poster?`<div class="detail-section"><h3>官方海报</h3><a href="public/${row.poster}" target="_blank" rel="noopener"><img class="poster" src="public/${row.poster}" alt="${esc(row.title)}官方海报"></a><small>点击查看大图与原始信息</small></div>`:''}<div class="detail-section"><h3>资料状态</h3><p class="small-note">${Object.entries(row.availability||{}).map(([field,note])=>esc(note)).join('<br><br>')||'基本信息已收录。'}${row.videoPublishedAt?'<br><br>视频上传：'+esc(row.videoPublishedAt.slice(0,10))+'（非讲座日期）':''}<br><br><a href="public/data-audit.html" target="_blank" rel="noopener">完整核对报告 ↗</a></p></div></aside></div>`;
    const dialog=$('#lectureDialog');if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
    if(!pending) {
      bindSave(row);
      const units = (window.ATLAS_LOCATIONS?.institutions || []).filter(unit=>unit.lectureIds.includes(row.id));
      if (units.length) {
        const links = units.map(unit=>
          `<a href="public/atlas/index.html?unit=${encodeURIComponent(unit.id)}">${esc(unit.name)} · 地图定位 ↗</a>`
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
    frame.src='https://player.bilibili.com/player.html?'+new URLSearchParams({bvid:row.bvid,autoplay:'0',poster:'1',danmaku:'0',p:'1'});
    frame.addEventListener('load',()=>{clearTimeout(playerTimer);if(frame.isConnected)status.textContent='在播放器中点击播放';});
    frame.addEventListener('error',()=>{clearTimeout(playerTimer);if(frame.isConnected)status.textContent='连接未成功，可重新加载或使用 B 站入口';});
    area.replaceChildren(frame);
    playerTimer=setTimeout(()=>{if(frame.isConnected)status.textContent='连接较慢；若播放器未显示，可重新加载或使用备用入口';},18000);
  }
  function render(){renderSelection();if(state.view==='overview'){renderMetrics();renderSpeakerRibbon();renderAtlas();renderNotebook();renderSpotlight();renderPairs();renderMatched();}if(state.view==='catalog')renderCatalog();renderSearchEmpty();}
  terms.slice().reverse().forEach(t=>$('#term').add(new Option(t,t)));
  $$('.nav-item[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
  $('#search').oninput=e=>{clearTimeout(searchTimer);const q=e.target.value;searchTimer=setTimeout(()=>update({query:q.trim()?q:''}),180);};
  $('#term').onchange=e=>update({term:e.target.value});$('#scope').onchange=e=>update({scope:e.target.value});$('#videoOnly').onchange=e=>update({videoOnly:e.target.checked});
  $('#resetFilters').onclick=reset;
  $('#allRecords').onclick=()=>{update({scope:'all',term:'',topics:[],query:'',videoOnly:false});setView('catalog');};
  $('#showPending').onclick=()=>{update({scope:'pending',term:'',topics:[],query:'',videoOnly:false});setView('catalog');};
  $('#atlasJumpAll').onclick=()=>setView('catalog');
  $('#seeAllMatches').onclick=()=>setView('catalog');
  $('#loadMore').onclick=()=>{state.limit+=24;renderCatalog();};
  $$('#atlasTabs [data-atlas]').forEach(b=>b.onclick=()=>{if(state.atlas===b.dataset.atlas)return;state.atlas=b.dataset.atlas;hideHover();renderAtlas();});
  $('#atlasTabs').addEventListener('keydown',e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;const tabs=$$('#atlasTabs [data-atlas]'),i=tabs.indexOf(document.activeElement);if(i<0)return;e.preventDefault();const next=tabs[(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];next.click();next.focus();});
  $$('#atlasSub [data-heat]').forEach(b=>b.onclick=()=>{state.heat=b.dataset.heat;renderAtlas();});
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
  $('#watchLatest').onclick=watchAvailable;$('#topWatch').onclick=watchAvailable;
  $('#nextSpeaker').onclick=()=>{state.spotlight++;renderSpotlight();};$('#previousSpeaker').onclick=()=>{const n=spotlightRows().length;state.spotlight=(state.spotlight-1+n)%Math.max(n,1);renderSpotlight();};
  $('#tourToggle').onclick=()=>{state.tour=!state.tour;$('#tourToggle').textContent=state.tour?'Ⅱ':'▷';$('#tourToggle').setAttribute('aria-label',state.tour?'暂停轮播讲者':'开始轮播讲者');renderSpotlight();};
  $('#ribbonNext').onclick=()=>$('#speakerRibbon').scrollBy({left:340,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  $$('.media-switch button').forEach(b=>b.onclick=()=>{state.media=b.dataset.media;renderSpotlight();});
  document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement){const replacement=document.createElement('span');replacement.className='image-fallback';replacement.textContent='图片加载失败，请查看讲座中的官方来源';e.target.replaceWith(replacement);}},true);
  $('#spotlight').onmouseenter=()=>{spotlightHover=true;};$('#spotlight').onmouseleave=()=>{spotlightHover=false;};
  setInterval(()=>{if(state.tour&&state.view==='overview'&&!document.hidden&&!spotlightHover&&!$('#spotlight').contains(document.activeElement)&&!$('dialog[open]')){state.spotlight++;renderSpotlight();}},7000);
  document.addEventListener('keydown',e=>{if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&!$('dialog[open]')){e.preventDefault();$('#search').focus();}});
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
    $$('.network-muted,.network-emphasis').forEach(el=>el.classList.remove('network-muted','network-emphasis'));
  }
  window.addEventListener('blur',resetPointer);
  document.documentElement.addEventListener('pointerleave',resetPointer);
  window.LUNCH_DASHBOARD={state,filteredRows,chartRows,openLecture,setView,update};
  $('#catalogDate').textContent='资料核对 '+data.checkedAt;
  $('#watchLatest small').textContent=data.counts.video+' 场已收录回放';
  $('#sourceCounts').innerHTML=`<strong>${data.counts.linked}</strong> 场可核实讲座 <span>/ ${data.counts.video} 场官方回放</span>`;
  $('#sourceExceptions').textContent=`${data.counts.sourcePending} 条出处不足的旧记录 · ${data.counts.placeholders} 条期号占位`;
  $('#notesDialog .notes-body').innerHTML=`<h2>收录数量与官方历史数量</h2><p>本次核实 ${data.counts.linked} 场：${data.counts.video} 条官方回放与 ${data.counts.official} 条学院公告去重后统计。${data.counts.sourcePending} 条旧记录缺乏出处、${data.counts.placeholders} 条仅有期号，均不计入图表。</p><p>校学术新闻网 2025-08-20 报道累计 108 场，自 2019 年开展。这是历史口径，不能当作当前总数。${esc(data.scopeNote)}</p><h3>每场信息如何核实</h3><p>已核实记录均有主讲人和内容介绍；简介分别依据官方视频说明、回放内容页、活动海报或已保存的官方公告。${data.counts.date} 场有可核实的讲座日期；上传时间单独记录。${data.counts.titleOverviews} 场仍为标题页概述，详情中明确注明。</p><h3>更正与限制</h3><p>2021 春第 9、12、13 期已恢复回放原题。2024 秋第 2 期的平台文字与视频冲突，现按实际回放显示充电安全报告。两场新收回放未标期号，不猜填旧占位。</p><h3>怎样理解图表</h3><p>七个编辑主题允许交叉，一场可有多个标签；格子表示已收录讲座的主题场次，不代表全校实际总场次或研究领域的社会热度。跨学期比较需考虑资料覆盖不同。</p><h3>图像与出处</h3><p>艺术转绘画像与官方照片、封面分开标明。每场详情保留视频及公告链接。</p><p><a href="public/data-audit.html" target="_blank" rel="noopener">查看逐项核对报告与不能确认的具体原因 ↗</a></p>`;
  const verified = events.filter(row => row.status === 'linked');
  const photos = window.SPEAKER_PHOTOS;
  const notes = window.LECTURE_NOTES;
  const shelfKey = 'sjtu-lunch-saved';
  let saved = [];
  let persistent = true;
  let lastRandom;
  let noteTopic = '安全与可信';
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
    const photo = speakerImage(row);
    if (!photo) return row.videoCover ? '官方视频封面 · 讲者以文字署名为准' : '以活动资料署名为准';
    if (photo.url) return `<a href="${esc(photo.url)}" target="_blank" rel="noopener noreferrer">${esc(photo.label)} · 查看来源 ↗</a>`;
    return '艺术转绘画像 · 原始海报见下方';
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

  function renderNotebook() {
    const current = notes[noteTopic] || notes[topics[0]];
    const example = byId.get(current.event);
    const tone = color(noteTopic);
    const all = verified.filter(row => row.categories.includes(noteTopic));
    const counts = terms.map(term => {
      const rows = verified.filter(row => row.term===term);
      return {term, total:rows.length, n:countTopic(rows,noteTopic)};
    });
    const selected = counts.find(point => point.term===example.term) || counts[0];
    const peak = Math.max(1,...counts.map(point=>point.n));
    const controls = $('#noteTopics');
    if (!controls.children.length) {
      controls.innerHTML = topics.map(t=>`<button class="topic-button" data-note="${esc(t)}"><i></i>${esc(t)}</button>`).join('');
      controls.querySelectorAll('button').forEach(button => button.onclick = () => {
        noteTopic = button.dataset.note;
        renderNotebook();
      });
    }
    controls.querySelectorAll('button').forEach(button => {
      const active = button.dataset.note === noteTopic;
      button.setAttribute('aria-pressed',String(active));
      button.classList.toggle('active',active);
      button.style.setProperty('--topic',color(button.dataset.note));
    });
    const bars = counts.map(point => `<button class="note-bar ${point===selected?'example-term':''}" data-term="${point.term}" aria-label="${point.term}，${noteTopic} ${point.n} 场，共收录 ${point.total} 场，查看目录" title="${point.term} · ${point.n} / ${point.total} 场">
      <span class="note-column"><b>${point.n}</b><i style="height:${point.n*68/peak}px"></i></span>
      <small>${point.term.slice(2)}</small></button>`).join('');
    const panel = $('#noteContent');
    panel.style.setProperty('--tone',tone);
    panel.innerHTML = `<div class="note-plot"><span>${esc(noteTopic)} · 各学期场次</span>
      <div class="note-number"><strong>${selected.n}</strong> / ${selected.total} 场</div>
      <div class="note-bars">${bars}</div><small>代表讲座在 ${selected.term} · 每柱为该学期收录的主题场次 · 点击柱子查看对应学期的讲座</small></div>
      <article><span class="note-kicker">主题简介</span><h3>${esc(current.tagline||current.headline)}</h3><p class="note-intro">${esc(current.intro||'')}</p>
      <span class="note-kicker note-kicker-secondary">看板观察</span><h4 class="note-headline">${esc(current.headline)}</h4><p>${esc(current.text)}</p>
      <div class="note-links">
        <small>代表讲座</small>
        <button class="note-event" data-event="${example.id}">${esc(example.speaker)} · ${esc(example.title)} ↗</button>
        <small>延伸阅读</small>
        <a href="${esc(current.url)}" target="_blank" rel="noopener noreferrer">${esc(current.source)} ↗</a>
      </div>
      <div class="note-actions"><button class="outline-button" data-note-jump="${esc(noteTopic)}">查看${esc(noteTopic)}全部 ${all.length} 场讲座 →</button></div></article>`;
    bindEvents(panel);
    const jump = panel.querySelector('[data-note-jump]');
    if (jump) jump.onclick = () => jumpToLectures({topics:[noteTopic]}, `已进入${noteTopic}讲座目录`);
    panel.querySelectorAll('.note-bar').forEach(button => button.onclick=()=>{
      update({term:button.dataset.term,topics:[noteTopic],query:'',scope:'linked',videoOnly:false});
      setView('catalog');
    });
  }

  function openInfo(kind) {
    const unavailable = verified.filter(row=>!row.bvid);
    const uncertain = events.filter(row=>row.status==='source_pending');
    const count = data.counts;
    const list = rows=>rows.map(row=>`<button data-jump="${row.id}">${row.term} · ${issueLabel(row)}　${esc(row.speaker)} ↗</button>`).join('');
    const sections = {
      series:['学校怎样介绍午餐会',`<h2>2019 年起的周五午间报告</h2>
      <p>上海交通大学计算机学院自 2019 年起举办全球午餐会。活动一般安排在周五午间，多数场次 12:00 开始，时长约一小时，部分延长到 13:30；地点多在电子信息与电气工程学院 3 号楼 414，也曾在线上举行。受邀的学者、校友和博士生介绍自己的研究。</p>
      <p>校学术新闻网 2025 年 8 月 20 日的报道提到，活动已累计举办 108 场，线下平均每场约 50 人。这个数字对应报道发布时的情况，不能当作 2026 年的实时总数。本导航按可追溯的讲座逐场整理，目前收录 2021—2026 年 11 个学期的 ${count.linked} 场可核实讲座，不与 108 场相加。</p>
      <p><a href="${esc(data.officialHistoricalTotal.source)}" target="_blank" rel="noopener noreferrer">阅读学校报道 · 全球午餐会段落 ↗</a></p>
      <h3>为什么做这份导航</h3><p>初次接触一个方向，常连搜索词都想不到。先读一段讲座介绍，记下一两个词，再点开同主题的回放。已有研究问题的同学，也可以同时选两个主题，看交叉处有哪些报告，再回原始出处。</p>`],
      gaps:['哪些资料没找到',`<h2>${unavailable.length} 场有公告，未找到公开回放</h2>
      <p>核对了学院 B 站学期合集和已有回放清单。往期直播间不能用作回放链接，以下场次可直接读介绍与海报。</p><div class="gap-list">${list(unavailable)}</div>
      <h3>${count.linked-count.date} 场没有确切举办日期</h3><p>这些资料能够确认学期。视频上传有时晚于活动，时间图统一按学期统计。</p>
      <h3>${uncertain.length} 条旧记录缺少本场出处</h3><p>官网与回放未能相互印证。点选署名可以看到每条的查找情况。</p><div class="gap-list">${list(uncertain)}</div>
      <h3>另有 ${count.placeholders} 个期号</h3><p>2021 秋第 2、9、10 期只留下编号。另两场回放没有期号，无法对应。旧记录和空编号均从统计中排除。</p>
      <p><a href="public/data-audit.html" target="_blank" rel="noopener">查看逐项核对报告 ↗</a></p>`],
      method:['手记与图表的口径',`<p>“七个主题的时间手记”不是官方学科分类，而是编辑根据讲座标题、摘要和主题整理的阅读线索。每个主题包括一段简介、一条看板观察、一场代表讲座和一份延伸阅读资料。观察与判断是编辑写的，不是讲者或主办方的结论；延伸资料只作背景阅读，不证明它影响了讲座选题，讲座内容以详情页和原始出处为准。</p><p>手记左侧的柱子使用全部 ${count.linked} 场已核实讲座：分母是当学期收录总数，分子是其中带该主题标签的场次；多标签讲座会重复计入相关主题。2022 年仅有春季第 1 场，2019、2020 年和 2022 年秋季缺少逐场资料，资料覆盖差异会影响走势，不能直接当作学科热度。</p>`]
    };
    const [title,body] = sections[kind];
    $('#infoTitle').textContent=title;
    $('#infoBody').innerHTML=body;
    $$('#infoBody [data-jump]').forEach(b=>b.onclick=()=>{ $('#infoDialog').close(); openLecture(b.dataset.jump); });
    $('#infoDialog').showModal();
    $('#infoDialog').scrollTop=0;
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
        ? `现在有 ${n} 场能回放。搜讲者、题目、主题，或用空格分隔多个关键词；支持拼音与模糊匹配。`
        : '现在没有能回放的场次。搜讲者、题目、主题，或用空格分隔多个关键词；支持拼音与模糊匹配。';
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
    /* AI 推荐：一次三场随机午餐会，「换一批」换一组，累计第六次放看板娘彩蛋 */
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
      // AI 推荐态也用搜索动画（推荐者鞠躬动画在小尺寸下不好看）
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
    $('#guideNotes').onclick=()=>{
      guide.close();
      setView('overview');
      $('.notebook').scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth',block:'start'});
    };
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
      if (state.view !== 'overview') p.set('view',state.view);
      if (state.term) p.set('term',state.term);
      if (state.scope !== 'linked') p.set('scope',state.scope);
      if (state.videoOnly) p.set('video','1');
      if (state.heat === 'share') p.set('heat','share');
      if (state.atlas && state.atlas !== 'network') p.set('atlas',state.atlas);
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
    if(params.get('heat')==='share')state.heat='share';
    if(['network','heat','line','table'].includes(params.get('atlas')))state.atlas=params.get('atlas');
    syncControls();
    setView(Object.hasOwn(labels,view)?view:'overview');
    const talk=params.get('talk');
    const firstYear=terms[0].slice(0,4), lastYear=terms[terms.length-1].slice(0,4);
    window.MascotKit.config({intro:{text:`交大全球午餐会。${data.counts.linked} 场可核实讲座，${firstYear} 到 ${lastYear}，讲者、题目和回放都在这里。`}});
    window.MascotKit.initIntro(()=>{if(byId.has(talk))openLecture(talk);});
  }

  function setupMusic() {
    const button=$('#musicToggle');
    if(!button||!window.BgmKit) return;
    window.BgmKit.init({src:'public/audio/bgm.mp3?v=20261213b',volume:0.22,fx:false,bars:false,mount:false});
    const audio=$('#bgmAudio');
    if(audio) audio.preload='none';
    const sync=()=>{
      const on=window.BgmKit.isPlaying();
      button.textContent=on?'音乐 开':'音乐 关';
      button.classList.toggle('on',on);
      button.setAttribute('aria-pressed',String(on));
      button.title=on?'关闭背景音乐':'开启背景音乐';
    };
    button.addEventListener('click',()=>{
      window.BgmKit.toggle();
      setTimeout(sync,120);
    });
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
    const people=verified.filter(speakerImage);
    $('#notesDialog .notes-body').insertAdjacentHTML('beforeend',`<h3>讲者卡从哪里来</h3><p>${verified.filter(e=>e.portrait).length} 场附艺术转绘，另有 ${verified.filter(e=>!e.portrait&&photos[e.id]).length} 场采用署名照或回放封面中的照片。合讲保留共同署名，重复署名在横栏只出现一次。尚有 ${verified.length-people.length} 场以文字署名，详情保留可核对的原图。</p>`);
    setupGuide();
    const ribbon=$('#speakerRibbon');
    let resumeAt=0;
    const pause=()=>{resumeAt=Date.now()+6500;};
    ['pointerdown','wheel','keydown'].forEach(name=>ribbon.addEventListener(name,pause,{passive:true}));
    setInterval(()=>{
      if(reducedMotion.matches||document.hidden||state.view!=='overview'||$('dialog[open]')||ribbon.matches(':hover,:focus-within')||Date.now()<resumeAt||ribbon.getBoundingClientRect().bottom<0)return;
      const end=ribbon.scrollWidth-ribbon.clientWidth;
      if(end<1)return;
      const distance=ribbon.children[1]?.offsetLeft-ribbon.children[0]?.offsetLeft;
      ribbon.scrollTo({left:ribbon.scrollLeft>=end-2?0:ribbon.scrollLeft+(distance||90),behavior:'smooth'});
    },4200);
  }

  setupTools();
  setupShare();
  openSharedPage();
})();
