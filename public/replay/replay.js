(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const byTalk = id => '?talk=' + encodeURIComponent(id);
  const board = '../../dashboard-v3.html';
  const records = window.CATALOG?.events.filter(row => row.status === 'linked');
  const id = new URLSearchParams(location.search).get('talk');
  const row = records?.find(item => item.id === id);
  const themeKey = 'lunch-theme-v3';
  const shelfKey = 'sjtu-lunch-saved';

  function applyTheme(value) {
    const dark = value === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('theme').setAttribute('aria-pressed',String(dark));
    $('theme').title = dark ? '切换浅色主题' : '切换深色主题';
  }
  try { applyTheme(localStorage.getItem(themeKey)); } catch { applyTheme('light'); }
  $('theme').onclick = () => {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    try { localStorage.setItem(themeKey, document.documentElement.dataset.theme); } catch {}
  };

  // Only accept a linked lecture ID. Never load an arbitrary URL from the query string.
  if (!row?.bvid) {
    $('notice').textContent = !records ? '讲座目录加载失败，请刷新页面重试。'
      : row ? '这场讲座目前没有公开回放，可以查看介绍、讲者和原始资料。'
      : '没有找到这场讲座，请返回目录重新选择。';
    if (row) {
      $('message').querySelector('h1').textContent = row.title;
      $('return').href = board + byTalk(id);
      $('return').textContent = '查看讲座详情 →';
    }
    return;
  }

  const text = (tag, value) => {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
  };
  const duration = seconds => {
    const pad = n => String(n).padStart(2,'0');
    const hours = Math.floor(seconds / 3600);
    return (hours ? hours + ':' : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
  };

  document.title = row.title + ' · 全球午餐会';
  $('title').textContent = row.title;
  $('issue').textContent = [row.term,row.issueLabel].filter(Boolean).join(' · ');
  $('date').textContent = row.date || '';
  if (row.date) $('date').dateTime = row.date;
  $('name').textContent = row.speaker;
  $('role').textContent = row.speakerRole || '';
  if (row.portrait) {
    $('portrait').src = '../' + row.portrait;
    $('portrait').alt = row.speaker + '的艺术转绘画像';
  } else $('portrait').hidden = true;
  $('summary').textContent = row.summary;
  if (row.notes?.length) {
    $('note').textContent = row.notes.join(' ');
    $('note').hidden = false;
  }
  $('bili').href = row.video;
  $('details').href = board + byTalk(id);
  if (row.official) {
    const official = text('a','学院公告 ↗');
    official.href = row.official;
    official.target = '_blank';
    official.rel = 'noopener noreferrer';
    $('sources').append(official);
  }
  for (const topic of row.categories) {
    const link = text('a',topic);
    link.href = board + '?view=catalog&topic=' + encodeURIComponent(topic);
    $('topics').append(link);
  }

  const related = records
    .filter(other => other.id !== id && other.bvid)
    .map(other => ({other, count:other.categories.filter(t => row.categories.includes(t)).length}))
    .filter(entry => entry.count)
    .sort((a,b) => b.count - a.count || (b.other.date || '').localeCompare(a.other.date || ''))
    .slice(0,4);
  for (const {other} of related) {
    const a = document.createElement('a');
    a.className = 'related-item';
    a.href = byTalk(other.id);
    a.title = other.title;
    const figure = document.createElement('figure');
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.src = '../' + other.videoCover;
    figure.append(img);
    if (other.videoDurationSeconds) figure.append(text('figcaption',duration(other.videoDurationSeconds)));
    const caption = document.createElement('div');
    caption.append(text('strong',other.title),text('small',other.speaker + ' · ' + other.term));
    a.append(figure,caption);
    $('related').append(a);
  }
  $('more').hidden = !related.length;

  // Read again on each click so a change in another open tab isn't overwritten.
  function syncShelf(toggle = false) {
    const button = $('save');
    try {
      const stored = JSON.parse(localStorage.getItem(shelfKey) || '[]');
      if (!Array.isArray(stored)) throw new Error("Invalid shelf");
      const ids = new Set(stored);
      if (toggle) {
        const next = ids.has(id) ? stored.filter(value => value !== id) : [id,...stored];
        localStorage.setItem(shelfKey, JSON.stringify(next));
        return syncShelf();
      }
      button.setAttribute('aria-pressed',String(ids.has(id)));
      button.textContent = ids.has(id) ? '✓ 已加入稍后看' : '＋ 稍后看';
    } catch { button.hidden = true; }
  }
  syncShelf();
  $('save').onclick = () => syncShelf(true);
  window.addEventListener('storage', event => {
    if (!event.key || event.key === shelfKey) syncShelf();
    if (!event.key || event.key === themeKey) applyTheme(event.key && event.newValue);
  });

  let timeout;
  function loadPlayer() {
    clearTimeout(timeout);
    const box = $('player');
    const iframe = document.createElement('iframe');
    iframe.title = row.title + ' · B 站回放';
    iframe.allowFullscreen = true;
    iframe.allow = 'autoplay; fullscreen; picture-in-picture';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');
    iframe.src = 'https://player.bilibili.com/player.html?' + new URLSearchParams({
      bvid:row.bvid, p:'1', autoplay:'0', poster:'1', danmaku:'0', high_quality:'1'
    });
    const done = message => {
      if (!iframe.isConnected) return;
      clearTimeout(timeout);
      box.setAttribute('aria-busy','false');
      $('status').textContent = message;
    };
    iframe.onload = () => done('');
    iframe.onerror = () => done('播放器连接失败。可以重新加载，或在 B 站打开。');
    $('status').textContent = '';
    box.setAttribute('aria-busy','true');
    box.replaceChildren(iframe);
    timeout = setTimeout(() => done('播放器连接较慢。可以重新加载，或在 B 站打开。'),12000);
  }
  $('retry').onclick = loadPlayer;
  function theater(enabled) {
    $('lecture').classList.toggle('theater',enabled);
    $('wide').setAttribute('aria-pressed',String(enabled));
    $('wide').querySelector('span').textContent = enabled ? '退出剧场' : '剧场模式';
    $('player').scrollIntoView({block:'nearest'});
  }
  $('wide').onclick = () => theater(!$('lecture').classList.contains('theater'));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && $('lecture').classList.contains('theater')) theater(false);
  });
  $('message').hidden = true;
  $('lecture').hidden = false;
  loadPlayer();
})();
