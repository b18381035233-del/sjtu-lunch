/* 陪伴桌宠：开关注释见 dashboard-v3.html 顶栏「陪伴💕」 */
(function () {
  "use strict";

  var ASSETS = "public/guide/assets/pet/";
  var FALLBACK = "public/guide/assets/cover_mascot.png";
  var STORE_ON = "sjtu-lunch:pet-on";
  var STORE_POS = "sjtu-lunch:pet-pos";
  var TICK = 15000;

  /* ---------------- 台词：无口、短句、偏冷、克制，跟午餐会有关 ---------------- */
  var LINES = {
    idle: [
      "第 145 场。你还剩多少。",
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
    click: ["干嘛啦。", "很痒哦。", "……有事？", "别戳。", "摸头也不行。", "在忙。"],
    drag: ["喂——", "裙子。松手。", "要抱就抱稳。", "别乱拽。", "放下我。"],
    hello: ["……点开了。那就待一会儿吧。"]
  };

  /* ---------------- 姿态：素材就绪后各用一张图；未就绪时用占位图 + 倾斜 ---------------- */
  var POSES = {
    front: { file: "front.png", tilt: 0 },
    left1: { file: "left-1.png", tilt: -4 },
    left2: { file: "left-2.png", tilt: -8 },
    right1: { file: "right-1.png", tilt: 4 },
    right2: { file: "right-2.png", tilt: 8 },
    tap: { file: "tap.png", tilt: -6 },
    shy: { file: "shy.png", tilt: 3 },
    annoyed: { file: "annoyed.png", tilt: -10 },
    drag1: { file: "drag-1.png", tilt: 5 },
    drag2: { file: "drag-2.png", tilt: 9 },
    drag3: { file: "drag-3.png", tilt: 12 },
    tablet: { file: "tablet.png", tilt: 0 },
    happy: { file: "happy.png", tilt: 0 },
    sleepy: { file: "sleepy.png", tilt: -3 }
  };

  var S = {
    on: false, ready: false, pose: "front", dragging: false,
    lookTilt: 0, lookX: 0, idx: { idle: 0, click: 0, drag: 0 },
    tickTimer: 0, bubbleTimer: 0, poseTimer: 0, raf: 0, moved: 0, lastY: 0
  };
  var wrap, stage, imgA, imgB, bubble, btn, front = true;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function pick(kind) {
    var arr = LINES[kind], i = S.idx[kind] % arr.length;
    S.idx[kind] = i + 1;
    return arr[i];
  }

  function build() {
    wrap = document.createElement("div");
    wrap.id = "petWrap";
    wrap.setAttribute("role", "img");
    wrap.setAttribute("aria-label", "午餐会看板娘桌宠");
    wrap.innerHTML =
      '<div class="pet-bubble" id="petBubble" role="status" aria-live="polite"></div>' +
      '<div class="pet-stage" id="petStage">' +
      '<img class="pet-img" id="petImgA" alt="" draggable="false">' +
      '<img class="pet-img ghost" id="petImgB" alt="" draggable="false">' +
      "</div>" +
      '<div class="pet-shadow"></div>';
    document.body.appendChild(wrap);
    stage = wrap.querySelector("#petStage");
    imgA = wrap.querySelector("#petImgA");
    imgB = wrap.querySelector("#petImgB");
    bubble = wrap.querySelector("#petBubble");
    imgA.src = FALLBACK;
    imgB.src = FALLBACK;
    bindPet();
  }

  function applyTransform() {
    var p = POSES[S.pose] || POSES.front;
    stage.style.transform =
      "translateX(" + S.lookX.toFixed(1) + "px) rotate(" + (p.tilt + S.lookTilt).toFixed(1) + "deg)";
  }

  function setPose(name) {
    if (!POSES[name]) name = "front";
    if (S.pose === name) return;
    S.pose = name;
    if (S.ready) {
      var src = ASSETS + POSES[name].file;
      var show = front ? imgB : imgA;
      var hide = front ? imgA : imgB;
      show.src = src;
      show.style.opacity = "1";
      hide.style.opacity = "0";
      front = !front;
    }
    applyTransform();
  }

  function backToFront() {
    clearTimeout(S.poseTimer);
    setPose("front");
  }

  function say(text, ms) {
    if (!bubble) return;
    bubble.textContent = text;
    bubble.classList.add("show");
    clearTimeout(S.bubbleTimer);
    S.bubbleTimer = setTimeout(function () {
      bubble.classList.remove("show");
    }, ms || 5200);
  }

  /* ---------------- 头部跟随鼠标 ---------------- */
  function look(e) {
    if (!wrap || !stage || S.dragging) return;
    var r = stage.getBoundingClientRect();
    if (!r.width) return;
    var hx = r.left + r.width * 0.5;
    var hy = r.top + r.height * 0.19;
    var dx = e.clientX - hx;
    var dy = e.clientY - hy;
    var span = Math.max(160, window.innerWidth * 0.2);
    var a = dx / span;
    S.lookTilt = clamp(dy * 0.012, -2.6, 2.6);
    S.lookX = clamp(dx * 0.022, -7, 7);
    if (Math.abs(dx) < 26 && Math.abs(dy) < 30) setPose("front");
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
  function bindPet() {
    var sx = 0, sy = 0, ox = 0, oy = 0, active = false;

    stage.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      active = true;
      S.moved = 0;
      sx = e.clientX; sy = e.clientY;
      var r = wrap.getBoundingClientRect();
      ox = e.clientX - r.left;
      oy = e.clientY - r.top;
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
        setPose("drag2");
      }
      if (!S.dragging) return;
      S.moved = Math.max(S.moved, dist);
      var h = wrap.offsetHeight, w = wrap.offsetWidth;
      var x = clamp(e.clientX - ox, 4, window.innerWidth - w - 4);
      var y = clamp(e.clientY - oy, 4, window.innerHeight - h - 4);
      wrap.style.left = x + "px";
      wrap.style.top = y + "px";
      wrap.style.bottom = "auto";
      /* 拽得越急，身子越歪一点 */
      var vy = e.clientY - (S.lastY || e.clientY);
      S.lastY = e.clientY;
      S.lookTilt = clamp(vy * 0.35, -5, 5);
      S.lookX = 0;
      applyTransform();
    });

    function endDrag(e) {
      if (!active) return;
      active = false;
      stage.style.transition = "";
      S.lastY = 0;
      if (S.dragging) {
        S.dragging = false;
        wrap.classList.remove("dragging");
        wrap.style.transition = "";
        S.lookTilt = 0; S.lookX = 0;
        setPose("drag1");
        S.poseTimer = setTimeout(backToFront, 260);
        if (Math.random() < 0.55) say(pick("drag"), 3000);
        savePos();
        try { stage.releasePointerCapture(e.pointerId); } catch (err) {}
      } else {
        /* 单击 */
        setPose("tap");
        S.poseTimer = setTimeout(function () { setPose(Math.random() < 0.4 ? "shy" : "front"); }, 420);
        say(pick("click"), 3200);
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
      say(pick("idle"), 6500);
      setPose(Math.random() < 0.25 ? "tablet" : "front");
      S.poseTimer = setTimeout(backToFront, 2600);
    }, TICK);
  }

  function open(silent) {
    if (S.on) return;
    S.on = true;
    if (!wrap) build();
    restorePos();
    wrap.classList.remove("leaving");
    wrap.style.display = "";
    if (!silent) say(LINES.hello[0], 4200);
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
    /* 素材探测：有桌宠图就切多姿态，没有就先拿封面图顶着 */
    var probe = new Image();
    probe.onload = function () { S.ready = true; };
    probe.onerror = function () { S.ready = false; };
    probe.src = ASSETS + "front.png";
    var want = null;
    try { want = localStorage.getItem(STORE_ON); } catch (e) {}
    if (want === "1") open(true);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
