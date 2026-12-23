/* 陪伴桌宠：开关注释见 dashboard-v3.html 顶栏「陪伴💕」
   素材：public/guide/assets/pet/pet-sheet.png（6 列 × 4 行，单格 256×384） */
(function () {
  "use strict";

  var STORE_ON = "sjtu-lunch:pet-on";
  var STORE_POS = "sjtu-lunch:pet-pos";
  var TICK = 30000;
  var COLS = 6;
  var HAS_SHEET = true; /* 表加载失败时由 onerror 置 false，退回单张封面立绘 */

  /* ---------------- 台词：无口、短句、偏冷、克制，跟午餐会有关 ---------------- */
  var LINES = {
    idle: [
      "第 146 场。你还剩多少。",
      "显存不够就分块。注意力也一样。",
      "看不懂没关系。先把名字记住。",
      "今天听一场就够了。真的。",
      "讲者在讲长上下文。你的注意力也有限。",
      "别一直往下滑。停在你真想听的那场。",
      "回放一直在。你随时可以回去。",
      "视觉、语言、具身。……其实在问同一件事。",
      "累了就关掉。我不会说什么。",
      "平均分不能说明温差。讲座也一样。",
      "数据看着乱。其实有结构。慢慢来。",
      "你已经看了不少。……算你认真。",
      "错了就改。推理系统也是这么优化的。",
      "屏幕看久了，眼睛会抖。休息一下。",
      "我不催你。只是提醒。",
      "理论计算那 7 场，没什么人点。……可惜。",
      "安全与可信，讲的是错误分给谁。不是平均分。",
      "标签会重叠。人也是。",
      "2022 年缺了秋季。资料本来就不完整。",
      "别把没找到的，当成不存在。",
      "讲者也只是把自己想清楚的讲一遍。",
      "想不通就先放下。缓存会留着。",
      "……今天也还算努力。",
      "桌面上那个窗口，也该看看了。"
    ],
    click: ["哎哎。", "很痒哦。", "……有事？", "别戳。", "摸头也不行。", "在忙。"],
    drag: ["喂——", "裙子。松手。", "要抱就抱稳。", "别乱拽。", "放下我。"],
    hello: ["……点开了。那就待一会儿吧。"]
  };

  /* ---------------- 日语语音：整条 mp3 里每句的 [起点秒, 时长秒] ---------------- */
  var VOICE = {
    idle: [
      [0.1, 3.436], [3.856, 3.669], [7.845, 3.881], [12.045, 3.145],
      [15.511, 4.488], [20.318, 4.599], [25.238, 3.975], [29.532, 3.891],
      [33.744, 3.509], [37.572, 4.232], [42.124, 5.337], [47.781, 2.831],
      [50.932, 4.456], [55.708, 3.823], [59.851, 3.164], [63.335, 4.589],
      [68.244, 5.231], [73.795, 2.6], [76.715, 4.752], [81.787, 3.785],
      [85.892, 4.434], [90.646, 4.334], [95.301, 2.581], [98.202, 4.332]],
    click: [
      [102.854, 0.772], [103.946, 1.275], [105.54, 0.92], [106.781, 1.025],
      [108.126, 2.203], [110.649, 0.857]],
    drag: [
      [111.826, 0.863], [113.009, 2.307], [115.637, 1.493], [117.449, 1.322],
      [119.091, 0.785]],
    hello: [
      [120.196, 3.691]]
  };  var VOICE_SRC = "public/guide/assets/pet/pet-voice.mp3?v=20261223d";

  /* ---------------- 姿态编号：对应精灵表 6×4 网格里的格子序号 ---------------- */
  var POSES = {
    front: 0, left1: 1, left2: 2, right1: 3, right2: 4,
    up: 5, down: 6, tap: 7, away: 8, side: 9, sigh: 10,
    arms: 11, tablet: 12, sleepy: 13, crouch: 14, back: 15,
    stretch: 16, drag1: 17, drag2: 18, drag3: 19,
    annoyed: 20, shy: 21, happy: 22
  };
  /* 各姿态的轻微倾斜，让静态图看起来有生气（叠加在鼠标跟随之上） */
  var TILT = {
    front: 0, left1: 0, left2: 0, right1: 0, right2: 0,
    up: 0, down: 0, tap: 0, away: 0, side: 0, sigh: 0,
    arms: 0, tablet: 0, sleepy: -1, crouch: 0, back: 0,
    stretch: 0, drag1: 0, drag2: 0, drag3: 0,
    annoyed: 0, shy: 0, happy: 0
  };
  var IDLE_POOL = ["front", "front", "arms", "tablet", "sleepy", "back", "crouch", "stretch", "up", "happy"];
  var CLICK_REACT = ["shy", "side", "sigh", "away", "annoyed"];

  var S = {
    on: false, ready: false, pose: "front", dragging: false,
    lookTilt: 0, lookX: 0, idx: { idle: 0, click: 0, drag: 0 },
    tickTimer: 0, bubbleTimer: 0, poseTimer: 0, raf: 0, moved: 0, lastY: 0, lastX: 0, lastT: 0,
    face: 1, svx: 0, svy: 0, poseAt: 0,
    tx: 0, ty: 0, rx: 0, ry: 0, running: false, lastFrame: 0,
    voiceOn: false, audio: null, voiceTimer: 0, voiceEnd: 0
  };
  var wrap, stage, layerA, layerB, bubble, btn, front = true;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function pick(kind) {
    var arr = LINES[kind], i = S.idx[kind] % arr.length;
    S.idx[kind] = i + 1;
    return { t: arr[i], clip: VOICE[kind] && VOICE[kind][i] };
  }

  /* ---------------- 语音播放（一条 mp3 当音效表用，按句 seek） ---------------- */
  function speak(clip) {
    if (!S.voiceOn || !clip || !S.audio) return;
    try {
      var a = S.audio;
      clearInterval(S.voiceTimer); S.voiceTimer = 0;
      clearTimeout(S.voiceEnd); S.voiceEnd = 0;
      a.pause();
      a.currentTime = clip[0];
      var end = clip[0] + clip[1] + 0.06;   /* 真实语音结束点，只多留 60ms 静音 */
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
      /* 按播放进度判断何时停：起播有延迟也不会把尾音吃掉 */
      S.voiceTimer = setInterval(function () {
        if (a.paused || a.currentTime >= end) {
          clearInterval(S.voiceTimer); S.voiceTimer = 0;
          try { a.pause(); } catch (e) {}
        }
      }, 40);
      /* 兜底：进度卡住（缓冲/后台节流）时也不会一直播下去 */
      S.voiceEnd = setTimeout(function () {
        clearInterval(S.voiceTimer); S.voiceTimer = 0;
        try { a.pause(); } catch (e) {}
      }, (clip[1] + 3) * 1000);
    } catch (e) {}
  }

  function build() {
    wrap = document.createElement("div");
    wrap.id = "petWrap";
    wrap.setAttribute("role", "img");
    wrap.setAttribute("aria-label", "午餐会看板娘桌宠");
    wrap.innerHTML =
      '<div class="pet-bubble" id="petBubble" role="status" aria-live="polite"></div>' +
      '<div class="pet-stage" id="petStage">' +
      '<div class="pet-sprite" id="petA"></div>' +
      '<div class="pet-sprite ghost" id="petB"></div>' +
      "</div>" +
      '<div class="pet-shadow"></div>' +
      '<button class="pet-voice" id="petVoice" type="button" aria-pressed="true" title="语音开关">🔈</button>';
    document.body.appendChild(wrap);
    stage = wrap.querySelector("#petStage");
    layerA = wrap.querySelector("#petA");
    layerB = wrap.querySelector("#petB");
    bubble = wrap.querySelector("#petBubble");
    wrap.classList.toggle("no-sheet", !HAS_SHEET);

    /* 语音：整条 mp3 用 currentTime 切句 */
    try {
      S.audio = new Audio(VOICE_SRC);
      S.audio.preload = "auto";
      S.audio.volume = 0.85;
    } catch (e) { S.audio = null; }
    try {
      /* 每次打开看板都默认静音，想听再右键「陪伴💕」打开 */
      S.voiceOn = false;
    } catch (e) {}
    var vb = wrap.querySelector("#petVoice");

    function setVoice(on) {
      S.voiceOn = !!on;
      if (vb) {
        vb.setAttribute("aria-pressed", S.voiceOn ? "true" : "false");
        vb.textContent = S.voiceOn ? "🔈" : "🔇";
      }
      if (!S.voiceOn) { try { S.audio.pause(); } catch (e) {} }
      try { localStorage.setItem("sjtu-lunch:pet-voice", S.voiceOn ? "1" : "0"); } catch (e) {}
    }
    setVoice(S.voiceOn);

    if (vb) {
      vb.addEventListener("click", function (ev) {
        ev.stopPropagation();
        setVoice(!S.voiceOn);
      });
      /* 别让按钮的点击被当成戳桌宠 */
      vb.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); });
    }

    /* 顶栏「陪伴💕」右键：开/关语音（默认静音，右键就有声音） */
    var toggleBtn = document.getElementById("petToggle");
    if (toggleBtn && !toggleBtn.dataset.voiceBound) {
      toggleBtn.dataset.voiceBound = "1";
      toggleBtn.addEventListener("contextmenu", function (ev) {
        ev.preventDefault();
        setVoice(!S.voiceOn);
        say(S.voiceOn ? "……声音，开了。" : "……静音。", 2400, S.voiceOn ? VOICE.click[0] : null);
      });
    }
    bindPet();
  }

  /* 把姿态序号换算成背景偏移（用百分比，窄屏自动缩放不错位） */
  function paint(node, poseName) {
    if (!HAS_SHEET) return;
    var i = POSES[poseName];
    if (i === undefined) i = 0;
    var col = i % COLS, row = Math.floor(i / COLS);
    var px = COLS > 1 ? (col / (COLS - 1)) * 100 : 0;
    var py = 3 > 0 ? (row / 3) * 100 : 0;
    node.style.backgroundPosition = px.toFixed(3) + "% " + py.toFixed(3) + "%";
  }

  function applyTransform() {
    var t = TILT[S.pose] || 0;
    stage.style.transform =
      "translateX(" + S.lookX.toFixed(1) + "px) rotate(" + (t + S.lookTilt).toFixed(1) + "deg)";
  }

  function setPose(name, opts) {
    if (POSES[name] === undefined && name !== "front") name = "front";
    if (S.pose === name && !(opts && opts.force)) return;
    S.pose = name;
    if (HAS_SHEET) {
      var show = front ? layerB : layerA;
      var hide = front ? layerA : layerB;
      paint(show, name);
      show.style.opacity = "1";
      hide.style.opacity = "0";
      front = !front;
    }
    applyTransform();
  }

  function backToFront() {
    clearTimeout(S.poseTimer);
    setPose("front");
    /* 落地后才恢复成默认朝向，避免拖动中途被镜像回来 */
    setTimeout(function () {
      if (S.dragging) return;
      S.face = 1;
      if (wrap) wrap.classList.remove("face-left");
    }, 220);
  }

  function say(text, ms, clip) {
    if (!bubble) return;
    bubble.textContent = text;
    bubble.style.marginLeft = "0px";
    bubble.classList.add("show");
    speak(clip);
    /* 贴边时把气泡推回视口内 */
    var br = bubble.getBoundingClientRect();
    if (br.width) {
      var adj = 0;
      if (br.left < 8) adj = 8 - br.left;
      else if (br.right > window.innerWidth - 8) adj = window.innerWidth - 8 - br.right;
      if (adj) bubble.style.marginLeft = adj + "px";
    }
    clearTimeout(S.bubbleTimer);
    S.bubbleTimer = setTimeout(function () {
      bubble.classList.remove("show");
    }, Math.max(ms || 5200, clip ? (clip[1] + 0.6) * 1000 : 0));
  }

  /* ---------------- 头部跟随鼠标 ---------------- */
  function look(e) {
    if (!wrap || !stage || S.dragging) return;
    var r = stage.getBoundingClientRect();
    if (!r.width) return;
    var hx = r.left + r.width * 0.5;
    var hy = r.top + r.height * 0.16;
    var dx = e.clientX - hx;
    var dy = e.clientY - hy;
    var span = Math.max(160, window.innerWidth * 0.2);
    var a = dx / span;
    S.lookTilt = clamp(dy * 0.004, -0.9, 0.9);
    S.lookX = clamp(dx * 0.012, -4, 4);

    if (Math.abs(dx) < 30 && dy < -110) setPose("up");
    else if (Math.abs(dx) < 30 && dy > 150) setPose("down");
    else if (Math.abs(dx) < 26 && Math.abs(dy) < 40) setPose("front");
    else if (a < -0.62) setPose("left2");
    else if (a < -0.2) setPose("left1");
    else if (a > 0.62) setPose("right2");
    else if (a > 0.2) setPose("right1");
    else setPose("front");
    applyTransform();
  }

  function onMove(e) {
    S.lastEvt = e;
    if (S.raf) return;
    S.raf = setTimeout(function () {
      S.raf = 0;
      if (S.lastEvt) look(S.lastEvt);
    }, 16);
  }

  /* ---------------- 拖动 / 点击 ---------------- */
  /* 逐帧追位置：手快的时候人物会甩在后面一点，松手再收回去 */
  function dragLoop() {
    if (!S.dragging) { S.running = false; return; }
    S.lastFrame = Date.now();
    S.rx += (S.tx - S.rx) * 0.3;
    S.ry += (S.ty - S.ry) * 0.3;
    if (Math.abs(S.tx - S.rx) < 0.4) S.rx = S.tx;
    if (Math.abs(S.ty - S.ry) < 0.4) S.ry = S.ty;
    wrap.style.left = S.rx.toFixed(1) + "px";
    wrap.style.top = S.ry.toFixed(1) + "px";
    wrap.style.bottom = "auto";
    requestAnimationFrame(dragLoop);
  }

  function bindPet() {
    var sx = 0, sy = 0, ox = 0, oy = 0, active = false;

    stage.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      active = true;
      S.moved = 0;
      sx = e.clientX; sy = e.clientY;
      S.lastX = e.clientX; S.lastY = e.clientY; S.lastT = Date.now();
      var r = wrap.getBoundingClientRect();
      ox = e.clientX - r.left;
      oy = e.clientY - r.top;
      S.rx = r.left; S.ry = r.top; S.tx = r.left; S.ty = r.top;
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      stage.style.transition = "none";
    });

    stage.addEventListener("pointermove", function (e) {
      if (!active) return;
      var dist = Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy);
      if (!S.dragging && dist > 7) {
        S.dragging = true;
        wrap.classList.add("dragging");
        wrap.style.transition = "none";
        setPose("drag2", { force: true });
      }
      if (!S.dragging) return;
      S.moved = Math.max(S.moved, dist);
      var h = wrap.offsetHeight, w = wrap.offsetWidth;
      /* 只记录目标位置，真正的位移由 rAF 逐帧追过去，产生「被拖着走」的滞后 */
      S.tx = clamp(e.clientX - ox, 4, window.innerWidth - w - 4);
      S.ty = clamp(e.clientY - oy, 4, window.innerHeight - h - 4);
      if (!S.running) {
        S.running = true;
        S.rx = parseFloat(wrap.style.left) || wrap.getBoundingClientRect().left;
        S.ry = parseFloat(wrap.style.top) || wrap.getBoundingClientRect().top;
        S.lastFrame = 0;
        dragLoop();
      } else if (Date.now() - S.lastFrame > 150) {
        /* 帧被节流时直接跟手，别让人物卡住 */
        S.rx = S.tx; S.ry = S.ty;
        wrap.style.left = S.rx.toFixed(1) + "px";
        wrap.style.top = S.ry.toFixed(1) + "px";
        wrap.style.bottom = "auto";
      }

      /* 速度 → 姿态：向上拎起换「被拎起」，横向甩动换「侧身抓裙」 */
      var now = Date.now();
      var dt = Math.max(16, now - S.lastT);
      var vx = (e.clientX - S.lastX) / dt * 16;
      var vy = (e.clientY - S.lastY) / dt * 16;
      S.lastX = e.clientX; S.lastY = e.clientY; S.lastT = now;

      /* 平滑速度，避免一抖就换姿态 */
      S.svx = S.svx * 0.65 + vx * 0.35;
      S.svy = S.svy * 0.65 + vy * 0.35;

      /* 被往哪边拽，就朝哪边侧过去（镜像不是翻转姿势，而是换朝向） */
      if (Math.abs(S.svx) > 2.2 && now - S.poseAt > 120) {
        var want = S.svx < 0 ? -1 : 1;
        if (want !== S.face) {
          S.face = want;
          wrap.classList.toggle("face-left", S.face < 0);
        }
      }

      var next = (S.svy < -6.5) ? "drag3" : (Math.abs(S.svx) > 4.5 ? "drag1" : "drag2");
      if (next !== S.pose && now - S.poseAt > 130) {
        S.poseAt = now;
        setPose(next);
      }

      /* 位移滞后：拖得越急，人物越往反方向落在手后面，看起来才有重量 */
      S.lookTilt = clamp(S.svy * 0.14 + S.svx * 0.18, -3, 3);
      S.lookX = clamp(-S.svx * 0.75, -9, 9);
      applyTransform();
    });

    function endDrag(e) {
      if (!active) return;
      active = false;
      stage.style.transition = "";
      /* 点一下或拖一下都重新计 30 秒，别刚互动完就自己搭话 */
      if (S.on) startTick();
      S.lastY = 0; S.lastX = 0;
      if (S.dragging) {
        S.dragging = false;
        wrap.classList.remove("dragging");
        wrap.style.transition = "";
        /* 收尾对齐到最后的目标点，避免停在半路 */
        if (S.tx) { wrap.style.left = S.tx.toFixed(1) + "px"; wrap.style.top = S.ty.toFixed(1) + "px"; }
        S.lookTilt = 0; S.lookX = 0; S.svx = 0; S.svy = 0;
        setPose("drag2", { force: true });
        S.poseTimer = setTimeout(backToFront, 300);
        if (Math.random() < 0.55) { var dl = pick("drag"); say(dl.t, 3000, dl.clip); }
        savePos();
        try { stage.releasePointerCapture(e.pointerId); } catch (err) {}
      } else {
        /* 单击：先愣一下，再随机一个冷淡反应 */
        setPose("tap", { force: true });
        clearTimeout(S.poseTimer);
        S.poseTimer = setTimeout(function () {
          setPose(CLICK_REACT[Math.floor(Math.random() * CLICK_REACT.length)]);
          S.poseTimer = setTimeout(backToFront, 900);
        }, 380);
        var cl = pick("click");
        say(cl.t, 3200, cl.clip);
      }
    }
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);

    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("resize", function () {
      if (!S.on) return;
      var r = wrap.getBoundingClientRect();
      if (r.right > window.innerWidth) wrap.style.left = Math.max(4, window.innerWidth - r.width - 6) + "px";
      if (r.bottom > window.innerHeight) wrap.style.top = Math.max(4, window.innerHeight - r.height - 6) + "px";
    });
  }

  function savePos() {
    try {
      sessionStorage.setItem(STORE_POS, JSON.stringify({
        left: wrap.style.left || "", top: wrap.style.top || ""
      }));
    } catch (e) {}
  }
  function restorePos() {
    try {
      var raw = sessionStorage.getItem(STORE_POS);
      if (!raw) return;
      var p = JSON.parse(raw);
      if (p && p.top) {
        wrap.style.left = p.left || "18px";
        wrap.style.top = p.top;
        wrap.style.bottom = "auto";
      }
    } catch (e) {}
  }

  function startTick() {
    clearInterval(S.tickTimer);
    S.tickTimer = setInterval(function () {
      if (!S.on || document.hidden) return;
      if (document.querySelector("dialog[open]")) return;
      if (S.dragging) return;
      var il = pick("idle");
      say(il.t, 6500, il.clip);
      var name = IDLE_POOL[Math.floor(Math.random() * IDLE_POOL.length)];
      setPose(name);
      S.poseTimer = setTimeout(backToFront, name === "front" ? 600 : (name === "crouch" ? 7200 : 2800));
    }, TICK);
  }

  function open(silent) {
    if (S.on) return;
    S.on = true;
    if (!wrap) build();
    restorePos();
    wrap.classList.remove("leaving");
    wrap.style.display = "";
    if (!silent) say(LINES.hello[0], 4200, VOICE.hello[0]);
    startTick();
    if (btn) { btn.setAttribute("aria-pressed", "true"); }
    try { localStorage.setItem(STORE_ON, "1"); } catch (e) {}
    setTimeout(function () { if (S.on && !S.dragging) applyTransform(); }, 30);
  }

  function close() {
    if (!S.on) return;
    S.on = false;
    clearInterval(S.tickTimer);
    clearTimeout(S.bubbleTimer);
    wrap.classList.add("leaving");
    bubble.classList.remove("show");
    setTimeout(function () { if (!S.on) wrap.style.display = "none"; }, 280);
    if (btn) { btn.setAttribute("aria-pressed", "false"); }
    try { localStorage.setItem(STORE_ON, "0"); } catch (e) {}
  }

  function init() {
    btn = document.getElementById("petToggle");
    if (btn) {
      btn.addEventListener("click", function () { S.on ? close() : open(); });
    }
    /* 素材探测：精灵表可用就走多姿态，不可用退回封面立绘 */
    var probe = new Image();
    probe.onload = function () {
      HAS_SHEET = true;
      S.ready = true;
      if (wrap) {
        wrap.classList.remove("no-sheet");
        paint(layerA, S.pose);
        paint(layerB, S.pose);
      }
    };
    probe.onerror = function () {
      HAS_SHEET = false;
      S.ready = false;
      if (wrap) wrap.classList.add("no-sheet");
    };
    probe.src = "public/guide/assets/pet/pet-sheet.png?v=20261219b";

    /* 每次打开看板都默认不开启陪伴模式，要玩再点顶栏「陪伴💕」 */
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
