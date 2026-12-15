/* NeuralFin /aigeneration — Interactive Controller (v20261214u) */
(function () {
  "use strict";

  var I18N = window.NF_I18N || {};
  var LANG_KEY = "nf-campaign-lang";

  var ROOMS = ["neuralfin", "securities", "arti", "family", "digital"];
  var root = document.documentElement;
  var app = document.getElementById("app");
  var navClose = document.getElementById("navClose");
  var rooms = {};
  var tiles = {};
  var railBtns = {};
  var currentLang = "zh-Hans";
  var active = null;
  var savedRect = null;
  var savedScrollY = 0;
  var lastFocus = null;
  var closeTimer = 0;
  var openResetTimer = 0;
  var closeSeq = 0;
  var reduceMotion = false;

  try {
    reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {}

  ROOMS.forEach(function (key) {
    rooms[key] = document.getElementById("room-" + key);
    tiles[key] = document.querySelector('.card[data-room="' + key + '"]');
  });
  document.querySelectorAll(".rail button[data-room]").forEach(function (btn) {
    railBtns[btn.getAttribute("data-room")] = btn;
  });

  /* -------------------------------------------- Hybrid Stage Data (Rooms 04 & 05) */

  var foPillar = 0;
  var dfPillar = 0;

  var FO_PILLARS = {
    "zh-Hans": [
      { t: "全球多元资产配置", d: "横跨权益、固收、私募与另类资产，按家族周期动态再平衡。" },
      { t: "全权 / 非全权定制组合", d: "统一归口收益归因与税务架构，一屏穿透多家托管账户。" },
      { t: "跨代风险与治理", d: "结合家族宪章、信托隔离与压力测试，守住财富代际韧性。" }
    ],
    "zh-Hant": [
      { t: "全球多元資產配置", d: "橫跨權益、固收、私募與另類資產，按家族週期動態再平衡。" },
      { t: "全權 / 非全權定制組合", d: "統一歸口收益歸因與稅務架構，一屏穿透多家託管賬戶。" },
      { t: "跨代風險與治理", d: "結合家族憲章、信託隔離與壓力測試，守住財富代際韌性。" }
    ],
    "en": [
      { t: "Global Multi-Asset Allocation", d: "Equities, fixed income, private markets & alternatives rebalanced across generations." },
      { t: "Discretionary & Advisory Mandates", d: "Consolidated performance attribution across custodian banks in one view." },
      { t: "Succession & Risk Governance", d: "Trust structures, family charters and stress testing built for longevity." }
    ]
  };

  var DF_PILLARS = {
    "zh-Hans": [
      { t: "RWA 现实资产代币化", d: "在证监会框架下推进 DLTower、私募股权等真实资产代币化。" },
      { t: "数字黄金 XAUt", d: "与 Tether、Antalpha 合作布局实物黄金锚定数字资产。" },
      { t: "比特币挖矿与资管", d: "布局美国、阿曼与巴拉圭矿场，构建机构级数字资产组合。" }
    ],
    "zh-Hant": [
      { t: "RWA 現實資產代幣化", d: "在證監會框架下推進 DLTower、私募股權等真實資產代幣化。" },
      { t: "數字黃金 XAUt", d: "與 Tether、Antalpha 合作佈局實物黃金錨定數字資產。" },
      { t: "比特幣挖礦與資管", d: "佈局美國、阿曼與巴拉圭礦場，構建機構級數字資產組合。" }
    ],
    "en": [
      { t: "RWA Tokenization", d: "Tokenizing real-world assets such as DLTower and private equity under SFC compliance." },
      { t: "Digital Gold XAUt", d: "Partnering with Tether & Antalpha to pair physical gold backing with 24/7 liquidity." },
      { t: "Bitcoin Mining & Management", d: "Operations across the US, Oman & Paraguay forming structured digital portfolios." }
    ]
  };

  function renderHybridStages() {
    var foEl = document.getElementById("foDetail");
    if (foEl) {
      var fp = (FO_PILLARS[currentLang] || FO_PILLARS["zh-Hans"])[foPillar];
      foEl.innerHTML = "<strong>" + fp.t + "</strong>" + fp.d;
    }
    var dfEl = document.getElementById("dfDetail");
    if (dfEl) {
      var dp = (DF_PILLARS[currentLang] || DF_PILLARS["zh-Hans"])[dfPillar];
      dfEl.innerHTML = "<strong>" + dp.t + "</strong>" + dp.d;
    }
  }

  /* ---------------------------------------------------------------- i18n */

  function detectLang() {
    try {
      var saved = localStorage.getItem(LANG_KEY);
      if (saved && I18N[saved]) return saved;
    } catch (e) {}
    var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    var first = String(list[0] || "").toLowerCase();
    if (first.indexOf("zh") === 0) return /hant|hk|tw|mo/.test(first) ? "zh-Hant" : "zh-Hans";
    if (first.indexOf("en") === 0) return "en";
    return "zh-Hans";
  }

  function applyLang(lang) {
    if (!I18N[lang]) lang = "zh-Hans";
    currentLang = lang;
    var dict = I18N[lang];

    root.lang = lang;
    root.setAttribute("data-lang", lang);
    document.title = dict.title;

    var desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute("content", dict.desc);
    var ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute("content", dict.title);
    var ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute("content", dict.desc);

    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var v = dict.s[el.getAttribute("data-i18n")];
      if (v != null) el.textContent = v;
    });

    document.querySelectorAll(".langs button").forEach(function (btn) {
      var on = btn.getAttribute("data-lang") === lang;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });

    document.querySelectorAll("#discClose, #dlmClose").forEach(function (btn) {
      btn.setAttribute("aria-label", dict.s["a11y.close"] || "Close");
    });

    renderHybridStages();

    window.setTimeout(syncLenses, 30);

    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch (e) {}

    scheduleRoomFit(60);
  }

  /* ------------------------------------------------------------- rooms */

  function setRail(key) {
    ROOMS.forEach(function (k) {
      var btn = railBtns[k];
      if (!btn) return;
      var on = k === key;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    syncLenses();
  }

  /* ------------------------------------- liquid-glass lens + reward count-up */

  var lensRail = document.getElementById("rail");
  var lensLangs = document.querySelector(".langs");

  function placeLens(container, btn) {
    if (!container || !btn) return;
    var cr = container.getBoundingClientRect();
    var br = btn.getBoundingClientRect();
    if (!br.width || !cr.width) return;
    var bl = parseFloat(window.getComputedStyle(container).borderLeftWidth) || 0;
    container.style.setProperty("--lx", (br.left - cr.left - bl).toFixed(2) + "px");
    container.style.setProperty("--lw", br.width.toFixed(2) + "px");
  }

  function syncLenses() {
    if (lensLangs) {
      placeLens(lensLangs, lensLangs.querySelector("button.is-on"));
      lensLangs.classList.add("lens-live");
    }
    if (lensRail && active && app.classList.contains("is-open")) {
      placeLens(lensRail, railBtns[active]);
      lensRail.classList.add("lens-live");
    }
  }

  function fmtNum(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function runCounts(root) {
    if (!root) return;
    root.querySelectorAll("[data-count]").forEach(function (el) {
      var target = parseInt(el.getAttribute("data-count"), 10);
      if (!isFinite(target)) return;
      if (reduceMotion) {
        el.textContent = fmtNum(target);
        return;
      }
      el.textContent = "0";
      var t0 = 0;
      var dur = 950;
      function step(now) {
        if (!t0) t0 = now;
        var p = Math.min(1, (now - t0) / dur);
        var e = 1 - Math.pow(1 - p, 3);
        el.textContent = fmtNum(Math.round(target * e));
        if (p < 1) window.requestAnimationFrame(step);
      }
      window.requestAnimationFrame(step);
    });
  }

  function resetInline(room) {
    room.style.transition = "";
    room.style.transform = "";
    room.style.opacity = "";
  }

  var fitTimer = 0;

  function syncRoomFit() {
    var room = rooms[active];
    if (!room) return;
    room.classList.remove("is-scroll");
    if (window.innerWidth < 900) return;
    if (room.scrollHeight > room.clientHeight + 2) room.classList.add("is-scroll");
  }

  function scheduleRoomFit(delay) {
    window.clearTimeout(fitTimer);
    fitTimer = window.setTimeout(syncRoomFit, delay || 0);
  }

  function killAnims(el) {
    if (!el || !el.getAnimations) return;
    el.getAnimations().forEach(function (a) {
      try { a.cancel(); } catch (e) {}
    });
  }

  function openRoom(key, opts) {
    opts = opts || {};
    if (!rooms[key]) return;

    closeSeq++;
    ROOMS.forEach(function (k) {
      if (rooms[k]) killAnims(rooms[k]);
    });

    var firstOpen = !app.classList.contains("is-open");
    if (firstOpen) {
      lastFocus = document.activeElement;
      savedScrollY = window.scrollY || window.pageYOffset || 0;
      savedRect = tiles[key] ? tiles[key].getBoundingClientRect() : null;
      if (tiles[key]) tiles[key].style.transform = "";
      app.classList.add("is-open");
      if (window.innerWidth < 900) window.scrollTo(0, 0);
      if (navClose) navClose.hidden = false;
    }

    ROOMS.forEach(function (k) {
      var room = rooms[k];
      if (!room) return;
      if (k !== key) resetInline(room);
      room.classList.toggle("is-open", k === key);
    });

    active = key;
    setRail(key);
    ROOMS.forEach(function (k) {
      if (tiles[k]) tiles[k].setAttribute("aria-expanded", k === key ? "true" : "false");
    });

    try { history.replaceState(null, "", "#" + key); } catch (e) {}

    var room = rooms[key];
    room.scrollTop = 0;
    scheduleRoomFit(80);
    window.setTimeout(syncLenses, 40);
    window.setTimeout(function () { runCounts(room); }, 140);
    var animate = opts.animate !== false && !reduceMotion && savedRect && firstOpen && savedRect.width > 0;

    if (animate && room.animate) {
      var rr = room.getBoundingClientRect();
      if (rr.width > 0 && rr.height > 0) {
        var sx = savedRect.width / rr.width;
        var sy = savedRect.height / rr.height;
        var dx = savedRect.left + savedRect.width / 2 - (rr.left + rr.width / 2);
        var dy = savedRect.top + savedRect.height / 2 - (rr.top + rr.height / 2);
        var flip = room.animate(
          [
            { transform: "translate(" + dx + "px," + dy + "px) scale(" + sx + "," + sy + ")", opacity: 0 },
            { transform: "none", opacity: 1 }
          ],
          { duration: 480, easing: "cubic-bezier(.2,.9,.24,1)", fill: "both" }
        );
        window.clearTimeout(openResetTimer);
        openResetTimer = window.setTimeout(function () {
          try { flip.cancel(); } catch (e) {}
          resetInline(room);
        }, 500);
      }
    }

    window.clearTimeout(closeTimer);
    window.setTimeout(function () {
      if (active === key) room.focus({ preventScroll: true });
    }, reduceMotion ? 0 : 80);
  }

  function closeRoom() {
    if (!app.classList.contains("is-open")) return;
    window.clearTimeout(openResetTimer);

    var seq = ++closeSeq;
    var room = rooms[active];
    var finish = function () {
      app.classList.remove("is-open");
      ROOMS.forEach(function (k) {
        if (rooms[k]) {
          rooms[k].classList.remove("is-open");
          resetInline(rooms[k]);
        }
      });
      if (navClose) navClose.hidden = true;
      active = null;
      ROOMS.forEach(function (k) {
        if (tiles[k]) tiles[k].setAttribute("aria-expanded", "false");
        if (railBtns[k]) {
          railBtns[k].classList.remove("is-on");
          railBtns[k].setAttribute("aria-pressed", "false");
        }
      });
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
      if (window.innerWidth < 900 && savedScrollY > 0) {
        window.scrollTo(0, savedScrollY);
      }
      if (lastFocus && lastFocus.focus) {
        try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
      }
    };

    if (room && !reduceMotion && room.animate) {
      try {
        room.animate(
          [
            { opacity: 1, transform: "none" },
            { opacity: 0, transform: "scale(.97) translateY(6px)" }
          ],
          { duration: 220, easing: "ease", fill: "forwards" }
        );
      } catch (e) {}
      closeTimer = window.setTimeout(function () {
        if (seq !== closeSeq) return;
        finish();
        killAnims(room);
      }, 230);
    } else {
      finish();
      if (room) killAnims(room);
    }
  }

  function switchRoom(key) {
    if (key === active) return;
    openRoom(key, { animate: false });
  }

  /* ------------------------------------------------------------- wiring */

  Object.keys(tiles).forEach(function (key) {
    if (!tiles[key]) return;
    tiles[key].addEventListener("click", function () { openRoom(key); });
  });

  document.querySelectorAll("[data-open-room]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var target = btn.getAttribute("data-open-room");
      if (target) openRoom(target);
    });
  });

  Object.keys(railBtns).forEach(function (key) {
    railBtns[key].addEventListener("click", function () { switchRoom(key); });
  });

  if (navClose) navClose.addEventListener("click", closeRoom);

  document.querySelectorAll(".langs button").forEach(function (btn) {
    btn.addEventListener("click", function () { applyLang(btn.getAttribute("data-lang")); });
  });

  document.querySelectorAll("#foPillars button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      foPillar = Number(btn.getAttribute("data-p")) || 0;
      document.querySelectorAll("#foPillars button").forEach(function (x) {
        x.classList.toggle("is-on", x === btn);
      });
      renderHybridStages();
    });
  });

  document.querySelectorAll("#dfPillars button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      dfPillar = Number(btn.getAttribute("data-p")) || 0;
      document.querySelectorAll("#dfPillars button").forEach(function (x) {
        x.classList.toggle("is-on", x === btn);
      });
      renderHybridStages();
    });
  });

  /* Keyboard navigation */
  window.addEventListener("keydown", function (e) {
    if ((dlm && dlm.open) || (disc && disc.open)) return;
    if (!app.classList.contains("is-open")) return;

    if (e.key === "Escape") {
      closeRoom();
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      var idx = ROOMS.indexOf(active);
      if (idx === -1) return;
      var delta = e.key === "ArrowRight" ? 1 : -1;
      var next = ROOMS[(idx + delta + ROOMS.length) % ROOMS.length];
      switchRoom(next);
    }
  });

  /* --------------------------------------------------- native <dialog> */

  var disc = document.getElementById("disc");
  var discBtn = document.getElementById("discBtn");
  var dlm = document.getElementById("dlm");
  var dlmIos = document.getElementById("dlmIos");
  var dlmPlay = document.getElementById("dlmPlay");
  var dlmBody = dlm ? dlm.querySelector(".modal-text") : null;
  var DL_IOS = "https://apps.apple.com/app/id6751037382";

  if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
    var isOutside = function (e, dialog) {
      var r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach(function (dialog) {
      var pressedOutside = false;
      dialog.addEventListener("pointerdown", function (e) {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener("pointerup", function (e) {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    });
  }

  if (discBtn && disc) {
    discBtn.addEventListener("click", function () {
      if (typeof disc.showModal === "function") disc.showModal();
    });
    disc.addEventListener("close", function () { disc.returnValue = ""; });
  }

  function isIOS() {
    if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return true;
    return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  }

  function isAndroid() {
    return /Android|HarmonyOS|OpenHarmony/i.test(navigator.userAgent);
  }

  // track.js is deferred and loads after this file — look it up at call time.
  function dlTrack(method, a, b) {
    var t = window.NF_TRACK;
    if (t && typeof t[method] === "function") {
      try { t[method](a, b); } catch (e) {}
    }
  }

  function openDlm() {
    if (!dlm) return;
    var android = isAndroid();
    dlTrack("dlModal", { via: "button", android: android });
    if (dlmIos) dlmIos.hidden = android;
    if (dlmPlay) {
      dlmPlay.classList.toggle("btn-gold", android);
      dlmPlay.classList.toggle("btn-ghost", !android);
    }
    if (dlmBody && I18N[currentLang] && I18N[currentLang].s) {
      var key = android ? "dlm.bodyAndroid" : "dlm.body";
      if (I18N[currentLang].s[key]) dlmBody.textContent = I18N[currentLang].s[key];
    }
    if (typeof dlm.showModal === "function") {
      dlm.showModal();
    } else {
      dlm.setAttribute("open", "");
    }
    if (android && dlmPlay && dlmPlay.focus) {
      try { dlmPlay.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  document.querySelectorAll("[data-download]").forEach(function (link) {
    link.addEventListener("click", function (e) {
      e.preventDefault();
      if (isIOS()) {
        dlTrack("dlStore", "app_store", "direct");
        window.location.href = DL_IOS;
        return;
      }
      openDlm();
    });
  });

  if (dlm) {
    dlm.addEventListener("close", function () { dlm.returnValue = ""; });
  }

  var DL_STORES = { dlmIos: "app_store", dlmPlay: "google_play", dlmApk: "apk" };
  ["dlmIos", "dlmPlay", "dlmApk"].forEach(function (id) {
    var link = document.getElementById(id);
    if (!link) return;
    link.addEventListener("click", function () {
      dlTrack("dlStore", DL_STORES[id], "modal");
      window.setTimeout(function () {
        if (dlm && dlm.open) dlm.close();
      }, 300);
    });
  });

  /* ------------------------------------------------------------ effects */

  function initDust() {
    var canvas = document.getElementById("dust");
    if (!canvas || reduceMotion) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = 0, h = 0, dots = [], raf = 0, running = true;

    function spawn(anywhere) {
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : h + 12,
        r: 0.5 + Math.random() * 1.5,
        vy: -(0.07 + Math.random() * 0.3),
        vx: (Math.random() - 0.5) * 0.1,
        a: 0.1 + Math.random() * 0.4,
        tw: Math.random() * Math.PI * 2,
        ts: 0.004 + Math.random() * 0.012
      };
    }

    function size() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = Math.round(Math.min(52, Math.max(20, (w * h) / 28000)));
      dots = [];
      for (var i = 0; i < count; i++) dots.push(spawn(true));
    }

    function frame() {
      if (!running) return;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        d.x += d.vx;
        d.y += d.vy;
        d.tw += d.ts;
        if (d.y < -14 || d.x < -14 || d.x > w + 14) {
          dots[i] = spawn(false);
          continue;
        }
        ctx.globalAlpha = d.a * (0.5 + 0.5 * Math.sin(d.tw));
        ctx.fillStyle = "#e0bf7a";
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = window.requestAnimationFrame(frame);
    }

    function stop() { running = false; window.cancelAnimationFrame(raf); }
    function start() { if (running) return; running = true; raf = window.requestAnimationFrame(frame); }

    size();
    raf = window.requestAnimationFrame(frame);

    var resizeTimer = 0;
    window.addEventListener("resize", function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(size, 180);
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop();
      else start();
    });
  }

  function initTilt() {
    if (reduceMotion) return;
    var fine = false;
    try { fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches; } catch (e) {}
    if (!fine) return;

    var max = 2.4;
    document.querySelectorAll(".card").forEach(function (card) {
      card.addEventListener("pointermove", function (e) {
        if (app.classList.contains("is-open")) return;
        var r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var px = (e.clientX - r.left) / r.width;
        var py = (e.clientY - r.top) / r.height;
        card.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
        card.style.setProperty("--my", (py * 100).toFixed(1) + "%");
        var ry = (px - 0.5) * 2 * max;
        var rx = (py - 0.5) * -2 * max;
        card.style.transform =
          "perspective(960px) rotateX(" + rx.toFixed(2) + "deg) rotateY(" + ry.toFixed(2) + "deg)";
      });
      card.addEventListener("pointerleave", function () { card.style.transform = ""; });
    });
  }

  /* Mobile sticky download bar: appears once the hero has scrolled away,
     hides while a room is open (or when the viewport becomes desktop). */
  function initSticky() {
    var bar = document.getElementById("mSticky");
    if (!bar || !app) return;
    var btn = bar.querySelector(".msticky-btn");
    var mq = window.matchMedia("(max-width: 899px)");
    var lastOn = false;
    var ticking = false;
    var trigger = 260;

    function scrollY() {
      return window.pageYOffset || document.documentElement.scrollTop || 0;
    }

    function measure() {
      var hero = document.querySelector(".hero");
      if (hero && mq.matches) {
        var r = hero.getBoundingClientRect();
        var heroBottom = r.bottom + scrollY();
        trigger = Math.max(110, Math.min(220, Math.round(heroBottom - 140)));
      }
    }

    function apply(on) {
      if (on === lastOn) return;
      lastOn = on;
      bar.classList.toggle("is-on", on);
      bar.setAttribute("aria-hidden", on ? "false" : "true");
      if (btn) btn.tabIndex = on ? 0 : -1;
    }

    function evaluate() {
      ticking = false;
      var on = mq.matches && !app.classList.contains("is-open") && scrollY() > trigger;
      apply(on);
    }

    function schedule() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(evaluate);
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", function () { measure(); schedule(); }, { passive: true });
    window.addEventListener("load", function () { measure(); schedule(); });
    if (mq.addEventListener) mq.addEventListener("change", function () { measure(); schedule(); });
    else if (mq.addListener) mq.addListener(function () { measure(); schedule(); });

    if (window.MutationObserver) {
      new MutationObserver(evaluate).observe(app, { attributes: true, attributeFilter: ["class"] });
    }

    if (btn) btn.tabIndex = -1;
    measure();
    evaluate();
  }

  initDust();
  initTilt();
  initSticky();

  /* -------------------------------------------------------------- boot */

  applyLang(detectLang());

  var hash = (location.hash || "").replace("#", "");
  if (ROOMS.indexOf(hash) !== -1) {
    window.setTimeout(function () { openRoom(hash, { animate: false }); }, 30);
  }

  window.addEventListener("resize", function () {
    ROOMS.forEach(function (k) {
      if (rooms[k] && !rooms[k].classList.contains("is-open")) resetInline(rooms[k]);
    });
    scheduleRoomFit(120);
    window.setTimeout(syncLenses, 130);
  });

  window.addEventListener("hashchange", function () {
    var key = (location.hash || "").replace("#", "");
    if (ROOMS.indexOf(key) !== -1) openRoom(key, { animate: false });
    else if (app.classList.contains("is-open")) closeRoom();
  });
})();
