/* ============================================================
 * 看板娘组件 · 脚本（自包含，无外部依赖）
 * 引入：在宿主 HTML 底部 <script src="components/mascot.js"></script>
 * 暴露全局：window.MascotKit
 *   MascotKit.config({assetsDir:"assets"})     素材目录（默认 assets）
 *   MascotKit.mascotVideo("think"|"bow")       抽屉/弹层的看板娘视频位 HTML
 *   MascotKit.mountButton(container, opts)     挂一个举牌动画按钮
 *   MascotKit.flyMascot()                      触发飞行彩蛋（15 帧 + 数据流 + 爆字裂纹）
 *   MascotKit.bindRepeatTrigger(el, opts)      绑定"连点 N 次触发彩蛋"
 *   MascotKit.initIntro()                      绑定开场引导层（静音打字效果）
 * ============================================================ */
(function (global) {
  "use strict";

  const cfg = {
    assetsDir: "assets",
    intro: {
      text: "上海交通大学计算机学院全球午餐会。讲者、题目和回放都在这里。",
      name: "午餐会向导",
      skip: "进入看板 →",
      typeSpeed: 55,              // 每字毫秒
      hero: "cover_mascot.png",
      bg: "intro_bg.jpg",
      voice: "intro_voice.wav"    // 开场白配音（日语，同一音色），留空则不播
    }
  };

  function asset(name) {
    if (!name) return "";
    return /^(https?:|data:|\/|\.)/.test(name) ? name : cfg.assetsDir + "/" + name;
  }

  /* ---------------- 组件 3：抽屉 / 弹层视频位 ---------------- */
  /* mode: "bow"（推荐、无回放致歉）| "search" / "think"（检索中） */
  /* 致歉位：原版鞠躬动画（透明 WebM）+ 深蓝像素数据屏 */
  function apologyStage() {
    const webm = asset("anim_bow_key.webm"), mp4 = asset("anim_bow_key.mp4");
    let hex = "";
    for (let i = 0; i < 26; i++) {
      hex += (Math.floor(Math.random() * 256)).toString(16).toUpperCase().padStart(2, "0") + "\n";
    }
    let bars = "";
    for (let i = 0; i < 10; i++) bars += "<i></i>";
    return '<div class="apology-stage">' +
        '<video class="ap-video" autoplay loop muted playsinline>' +
          '<source src="' + webm + '" type="video/webm">' +
          '<source src="' + mp4 + '" type="video/mp4">' +
        '</video>' +
        '<div class="ap-data" aria-hidden="true">' +
          '<div class="ap-stream l"><b>' + hex + hex + '</b></div>' +
          '<div class="ap-stream r"><b>' + hex + hex + '</b></div>' +
          '<div class="ap-leds"><i></i><i></i><i></i><i></i></div>' +
          '<div class="ap-bars">' + bars + '</div>' +
          '<div class="ap-corner tl"></div><div class="ap-corner tr"></div>' +
          '<div class="ap-corner bl"></div><div class="ap-corner br"></div>' +
        '</div>' +
      '</div>';
  }

  function mascotVideo(mode) {
    if (mode === "bow") return apologyStage();
    return '<video src="' + asset("anim_search.mp4") + '" autoplay loop muted playsinline></video>';
  }

  /* 图片预加载：先确认能拿到再上屏，失败时换一次带时间戳的地址，仍失败就退回无图布局 */
  function loadImage(src, timeout) {
    return new Promise(function (resolve) {
      let done = false;
      const img = new Image();
      const finish = function (ok) {
        if (done) return;
        done = true;
        resolve(ok);
      };
      img.onload = function () { finish(img.naturalWidth > 0); };
      img.onerror = function () { finish(false); };
      img.src = src;
      setTimeout(function () { finish(false); }, timeout || 2600);
    });
  }

  /* ---------------- 组件 2：举牌动画按钮 ---------------- */
  /* opts: {id, video, onClick, height, easter:{times}} */
  function mountButton(container, opts) {
    opts = opts || {};
    const sel = typeof container === "string" ? document.querySelector(container) : container;
    if (!sel) return null;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mascot-btn";
    if (opts.id) btn.id = opts.id;
    if (opts.height) btn.style.height = opts.height + "px";
    btn.innerHTML =
      '<span class="mb-stage"><video class="mb-video" src="' + asset(opts.video || "mascot_btn.mp4") +
      '" autoplay muted loop playsinline></video></span>';
    btn.addEventListener("click", function () {
      if (typeof opts.onClick === "function") opts.onClick(btn);
    });
    if (opts.easter && opts.easter.times) {
      bindRepeatTrigger(btn, { times: opts.easter.times, onFire: flyMascot });
    }
    sel.appendChild(btn);
    return btn;
  }

  /* ---------------- 组件 4：飞行彩蛋 ---------------- */
  function showEaster(altText) {
    let el = document.getElementById("easterToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "easterToast";
      document.body.appendChild(el);
    }
    let ck = document.getElementById("crackLayer");
    if (!ck) {
      ck = document.createElement("div");
      ck.id = "crackLayer";
      ck.setAttribute("aria-hidden", "true");
      document.body.appendChild(ck);
    }
    el.innerHTML = '<img src="' + asset("burst_text.png") + "?v=20261215e" + '" alt="' + (altText || "必杀 数据洪流") + '">';
    document.body.classList.add("shake");
    el.classList.add("show");
    /* 裂纹有 78 条路径，放到下一帧再建，别挡住爆字出场 */
    requestAnimationFrame(function () { buildCracks(ck); });
    clearTimeout(showEaster._t);
    showEaster._t = setTimeout(function () {
      el.classList.remove("show");
      ck.classList.remove("show");
      document.body.classList.remove("shake");
      setTimeout(function () { ck.innerHTML = ""; }, 400);
    }, 2600);
  }

  function buildCracks(layer) {
    layer.innerHTML = "";
    const W = window.innerWidth, H = window.innerHeight;
    const cx = W / 2, cy = H * 0.72;
    const R = Math.hypot(W, H) / 2 + 40;
    const NS = "http://www.w3.org/2000/svg";

    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "crack-svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("preserveAspectRatio", "none");

    const rand = function (m) { return Math.random() * m; };
    const spokes = 26;
    const paths = [];
    for (let i = 0; i < spokes; i++) {
      const base = (360 / spokes) * i + rand(14) - 7;
      let x = cx, y = cy, ang = base * Math.PI / 180;
      let d = "M " + x.toFixed(1) + " " + y.toFixed(1);
      const segs = 3 + (rand(3) | 0);
      for (let s = 0; s < segs; s++) {
        ang += (rand(26) - 13) * Math.PI / 180;
        const step = R * (0.15 + rand(0.18));
        x += Math.cos(ang) * step;
        y += Math.sin(ang) * step;
        d += " L " + x.toFixed(1) + " " + y.toFixed(1);
      }
      paths.push({ d: d, thin: Math.random() > 0.4 });
    }
    for (let i = 0; i < spokes; i++) {
      const a1 = (360 / spokes) * i * Math.PI / 180;
      const a2 = (360 / spokes) * ((i + 1) % spokes) * Math.PI / 180;
      for (let k = 0; k < 2; k++) {
        const r1 = R * (0.26 + rand(0.2)), r2 = R * (0.3 + rand(0.22));
        const x1 = cx + Math.cos(a1) * r1, y1 = cy + Math.sin(a1) * r1;
        const x2 = cx + Math.cos(a2) * r2, y2 = cy + Math.sin(a2) * r2;
        const mx = (x1 + x2) / 2 + (rand(40) - 20), my = (y1 + y2) / 2 + (rand(40) - 20);
        paths.push({
          d: "M " + x1.toFixed(1) + " " + y1.toFixed(1) + " L " + mx.toFixed(1) + " " + my.toFixed(1) + " L " + x2.toFixed(1) + " " + y2.toFixed(1),
          thin: true
        });
      }
    }
    paths.forEach(function (p) {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", p.d);
      path.setAttribute("class", p.thin ? "thin" : "");
      path.setAttribute("stroke-width", p.thin ? "1.2" : "3.2");
      svg.appendChild(path);
    });
    layer.appendChild(svg);
    requestAnimationFrame(function () { layer.classList.add("show"); });
  }

  function flyMascot() {
    if (document.getElementById("flyMascot")) return;
    /* 爆字先上屏，再建图层与画布，别让重活拖慢出场 */
    showEaster("必杀 数据洪流");
    const layer = document.createElement("div");
    layer.id = "flyMascot";
    layer.className = "fly-layer";
    const mascot = document.createElement("div");
    mascot.className = "fly-mascot";
    const frames = [];
    for (let n = 1; n <= 15; n++) {
      frames.push('<img class="fr f' + n + '" src="' + asset("fly_" + n + ".png") + '" alt="看板娘">');
    }
    mascot.innerHTML = frames.join("");
    layer.appendChild(mascot);

    /* 数字粒子改成同一张 canvas 上绘制：一个绘制循环、一个图层，
       不再生成成百个 DOM 节点逐帧改样式，避免掉帧 */
    const W = window.innerWidth, H = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cv = document.createElement("canvas");
    cv.className = "fly-canvas";
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    layer.appendChild(cv);
    document.body.appendChild(layer);

    const ctx = cv.getContext("2d");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const parts = [];
    const MAXP = 150;
    const born = performance.now();
    const LIFE = 3000;
    let mx = W * 0.5, my = H * 0.16 + 55, lastSpawn = born, tick = 0;

    /* 帧图提前解码，避免首轮播放出现空白帧（看起来像小人闪） */
    layer.querySelectorAll(".fr").forEach(function (img) {
      if (img.decode) img.decode().catch(function () {});
    });

    const rnd = function (a, b) { return a + Math.random() * (b - a); };
    const add = function (now) {
      if (parts.length >= MAXP) return;
      parts.push({
        ch: Math.random() > 0.5 ? "1" : "0",
        size: Math.round(rnd(10, 22)),
        x: mx - rnd(30, 150),
        y: my + rnd(-70, 110),
        back: rnd(120, 300),
        drop: rnd(300, 560),
        rot: rnd(-30, 30),
        dur: rnd(1300, 2100),
        t0: now
      });
    };

    const draw = function (now) {
      if (!layer.isConnected) return;
      if (now - born > LIFE) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, cv.width, cv.height);
        return;
      }
      /* 每三帧跟一次小人的真实位置，数字从它身后散开 */
      if (++tick % 3 === 0) {
        const r = mascot.getBoundingClientRect();
        if (r.width) { mx = r.left + r.width * 0.45; my = r.top + r.height * 0.5; }
      }
      if (now - lastSpawn > 30) { add(now); add(now); lastSpawn = now; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.textBaseline = "top";
      ctx.fillStyle = "#4EA8FF";
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        const k = Math.min(1, (now - p.t0) / p.dur);
        if (k >= 1) { parts.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = Math.max(0, k < 0.12 ? k / 0.12 : 1 - k * 0.85);
        ctx.translate(p.x - p.back * k, p.y + p.drop * k * k);
        ctx.rotate(p.rot * k * Math.PI / 180);
        const s = 1 - k * 0.5;
        ctx.scale(s, s);
        ctx.font = "700 " + p.size + "px Consolas, Menlo, monospace";
        ctx.fillText(p.ch, 0, 0);
        ctx.restore();
      }
      requestAnimationFrame(draw);
    };
    if (!reduce) requestAnimationFrame(draw);
    setTimeout(function () { layer.remove(); }, 3200);
  }

  // Give rapid clicks on the portrait priority over opening the guide.
  function bindRepeatTrigger(el, opts = {}) {
    if (!el) return;
    let count = 0, last = 0, singleTimer;
    const reset = () => {
      clearTimeout(singleTimer);
      count = 0;
    };
    const dialog = el.closest("dialog");
    if (dialog) dialog.addEventListener("close", reset);
    document.addEventListener("click", e => {
      if (!el.contains(e.target)) reset();
    }, true);
    el.addEventListener("click", () => {
      const now = performance.now();
      if (document.getElementById("flyMascot")) return reset();
      if (now - last > (opts.windowMs || 1500)) reset();
      last = now;
      clearTimeout(singleTimer);
      count++;
      if (count === 1 && opts.onSingle) {
        singleTimer = setTimeout(() => {
          reset();
          if (!document.querySelector("dialog[open]")) opts.onSingle();
        }, 430);
      }
      if (count === 2) {
        // Warm up these images only after the visitor interacts with the portrait.
        for (let i = 1; i <= 15; i++) new Image().src = asset("fly_" + i + ".png");
        new Image().src = asset("burst_text.png") + "?v=20261215e";
      }
      if (count === (opts.times || 6)) {
        reset();
        if (dialog && dialog.open) dialog.close();
        (opts.onFire || flyMascot)();
      }
    });
  }

  const INTRO_SEEN_KEY = "sjtu-lunch:intro-seen-v2";

  function initIntro(done = () => {}) {
    const template = document.getElementById("introTemplate");
    if (!template) return done();
    /* 只有“点开网站”那一次放开场层：同一标签里刷新/回点链接都不再弹，新开标签仍会放。
       想强制看一次可以在地址后加 ?intro=1 */
    let seen = false;
    try { seen = sessionStorage.getItem(INTRO_SEEN_KEY) === "1"; } catch (e) {}
    if (/[?&]intro=1(?:&|$)/.test(location.search)) seen = false;
    if (seen) return done();
    try { sessionStorage.setItem(INTRO_SEEN_KEY, "1"); } catch (e) {}

    function show() {
      const overlay = template.content.firstElementChild.cloneNode(true);
      const hero = overlay.querySelector(".intro-hero");
      const text = overlay.querySelector(".intro-text");
      const button = overlay.querySelector(".intro-skip");
      const line = cfg.intro.text;
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const heroSrc = asset(cfg.intro.hero);
      let i = 0, typing, leaving = false, typed = false, mounted = false;
      overlay.setAttribute("aria-label", line);
      if (hero) {
        hero.src = heroSrc;
        hero.alt = cfg.intro.name || "";
        hero.decoding = "async";
        hero.width = 128;
        hero.height = 160;
      }
      overlay.querySelector(".intro-name").textContent = cfg.intro.name || "";
      button.textContent = cfg.intro.skip || "进入看板";
      const exitMs = reduce ? 0 : 2300;

      /* 开场白语音：只在点「进入看板」那一刻播放，语音多久，看板娘就平移多久 */
      const voiceSrc = cfg.intro.voice ? asset(cfg.intro.voice) + "?v=20270101a" : "";
      let voice = null;
      function ensureVoice() {
        if (!voiceSrc) return null;
        if (!voice) {
          voice = new Audio();
          voice.preload = "auto";
          voice.src = voiceSrc;
        }
        return voice;
      }
      /* 起播，并返回这次退场该用的时长（毫秒）：有语音听语音，没有就兜底 */
      function beginVoice() {
        const v = ensureVoice();
        if (!v) return exitMs || 2300;
        const known = (v.duration && isFinite(v.duration) && v.duration > 0.4)
          ? Math.round(v.duration * 1000)
          : 0;
        try { v.currentTime = 0; } catch (e) {}
        try { const p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
        return known || 2300;
      }
      function type() {
        text.textContent = line.slice(0, ++i);
        if (i < line.length) typing = setTimeout(type, cfg.intro.typeSpeed);
        else typed = true;
      }
      function onKey(event) {
        if (event.key === "Enter" && event.target === button) {
          event.preventDefault();
          enterBoard();
        }
      }
      /* 立绘、对话框和背景共用退场时间。 */
      function runOut(dur) {
        const dialog = overlay.querySelector(".intro-dialog");
        overlay.style.transition = "opacity 600ms ease " + Math.round(dur * 0.72) + "ms";
        overlay.style.opacity = "0";
        if (hero) {
          const w = hero.getBoundingClientRect().width || 320;
          hero.style.animation = "none";
          hero.style.willChange = "transform,opacity";
          const keys = [
            { transform: "translateX(0px) rotate(0deg)", opacity: 1 },
            { transform: "translateX(" + Math.round(-1.3 * w) + "px) rotate(-3deg)", opacity: 0.85 }
          ];
          const opt = { duration: dur, easing: "cubic-bezier(.42,0,.58,1)", fill: "forwards" };
          if (hero.animate) { try { hero.animate(keys, opt); } catch (e) {} }
          else {
            /* 老内核兜底：逐帧推 */
            const t0 = performance.now();
            (function step() {
              const p = Math.min(1, (performance.now() - t0) / dur);
              const e = p * p * (3 - 2 * p);
              hero.style.transform = "translateX(" + (-1.3 * w * e).toFixed(1) + "px) rotate(" + (-3 * e).toFixed(2) + "deg)";
              if (p < 1) requestAnimationFrame(step);
            })();
          }
        }
        if (dialog) {
          dialog.style.transition =
            "transform " + dur + "ms ease, opacity " + Math.round(dur * 0.45) + "ms ease " + Math.round(dur * 0.5) + "ms";
          dialog.style.transform = "translateY(22px) scale(.985)";
          dialog.style.opacity = "0";
        }
      }
      /* 唯一的出口：点「进入看板」→ 起播开场白语音，看板娘同步平移，语音结束落到看板 */
      let finished = false;
      function finish() {
        if (finished) return;
        finished = true;
        overlay.style.transition = reduce ? "none" : "opacity .12s ease";
        overlay.style.opacity = "0";
        overlay.classList.add("away");
        document.body.classList.remove("intro-open");
        setTimeout(function () {
          overlay.remove();
          done();
        }, reduce ? 0 : 130);
      }
      function enterBoard() {
        if (leaving) return;
        leaving = true;
        clearTimeout(typing);
        document.removeEventListener("keydown", onKey);
        const total = reduce ? 0 : beginVoice();
        if (!reduce) runOut(total);
        overlay.classList.add("leaving");
        setTimeout(finish, total + 90);
        /* 语音真的播完就立刻收尾，比定时更准 */
        if (voice) voice.addEventListener("ended", finish, { once: true });
      }
      /* 遮罩上随便点、拖、滑都不再关闭，只把没打完的字补全 */
      let downX = null, downY = null;
      overlay.addEventListener("pointerdown", (event) => {
        downX = event.clientX;
        downY = event.clientY;
      }, { passive: true });
      overlay.addEventListener("pointerup", (event) => {
        if (event.target.closest(".intro-skip")) return;
        if (downX === null) return;
        const moved = Math.hypot(event.clientX - downX, event.clientY - downY);
        downX = null;
        if (moved > 12) return;
        if (!typed) {
          clearTimeout(typing);
          text.textContent = line;
          typed = true;
        }
      });
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        enterBoard();
      });
      document.addEventListener("keydown", onKey);

      /* 图片先就绪再上屏：拿不到封面就不放遮罩，改放无立绘的版式，绝不留空白封面 */
      function mount() {
        if (mounted) return;
        mounted = true;
        document.body.appendChild(overlay);
        document.body.classList.add("intro-open");
        if (reduce) {
          text.textContent = line;
          typed = true;
        } else {
          typing = setTimeout(type, 240);
        }
        button.focus({ preventScroll: true });
        /* 空闲时先把彩蛋里的爆字图拉进缓存，免得真触发时现下载 */
        const warm = function () { new Image().src = asset("burst_text.png") + "?v=20261215e"; };
        if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 2000 });
        else setTimeout(warm, 1200);
      }
      function failHero() {
        if (!hero) return;
        hero.remove();
        overlay.classList.add("intro-no-hero");
      }
      // 背景图只是底纹，加载失败不影响文字层
      loadImage(asset("intro_bg.jpg") + "?v=20261230scs1", 2000);
      if (!hero) {
        mount();
        return;
      }
      loadImage(heroSrc, 2600).then(function (ok) {
        if (ok) return mount();
        // 可能是缓存里存了一次失败响应，换时间戳再试一次
        const bust = heroSrc + (heroSrc.indexOf("?") > -1 ? "&" : "?") + "r=" + Date.now();
        return loadImage(bust, 2600).then(function (ok2) {
          if (ok2) hero.src = bust;
          else failHero();
          mount();
        });
      });
      // 兜底：网络再慢也不能把开场层吞掉
      setTimeout(mount, 3400);
    }

    // 后台标签页或预渲染里不算“看过”，等真正可见再放，避免时有时无。
    if (document.visibilityState === "visible") {
      show();
    } else {
      document.addEventListener("visibilitychange", function onVisible() {
        if (document.visibilityState === "visible") {
          document.removeEventListener("visibilitychange", onVisible);
          show();
        }
      });
    }
  }

  const api = {
    get assetsDir() { return cfg.assetsDir; },
    set assetsDir(v) { cfg.assetsDir = v; },
    introConfig: cfg.intro,
    config: function (o) {
      o = o || {};
      if (o.assetsDir) cfg.assetsDir = o.assetsDir;
      if (o.intro) Object.assign(cfg.intro, o.intro);
      return api;
    },
    mascotVideo: mascotVideo,
    mascotSVG: mascotVideo,      // 兼容旧调用
    mountButton: mountButton,
    flyMascot: flyMascot,
    bindRepeatTrigger: bindRepeatTrigger,
    initIntro: initIntro
  };

  global.MascotKit = api;

})(window);

