/* NeuralFin /aigeneration — Interactive Controller (v20261214q) */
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
      try {
        a.cancel();
      } catch (e) {}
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
      savedRect = tiles[key] ? tiles[key].getBoundingClientRect() : null;
      if (tiles[key]) tiles[key].style.transform = "";
      app.classList.add("is-open");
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

    try {
      history.replaceState(null, "", "#" + key);
    } catch (e) {}

    var room = rooms[key];
    room.scrollTop = 0;
    scheduleRoomFit(80);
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
          try {
            flip.cancel();
          } catch (e) {}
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
      try {
        history.replaceState(null, "", location.pathname + location.search);
      } catch (e) {}
      if (lastFocus && lastFocus.focus) {
        try {
          lastFocus.focus({ preventScroll: true });
        } catch (e) {}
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
    tiles[key].addEventListener("click", function () {
      openRoom(key);
    });
  });

  document.querySelectorAll("[data-open-room]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var target = btn.getAttribute("data-open-room");
      if (target) openRoom(target);
    });
  });

  Object.keys(railBtns).forEach(function (key) {
    railBtns[key].addEventListener("click", function () {
      switchRoom(key);
    });
  });

  if (navClose) navClose.addEventListener("click", closeRoom);

  document.querySelectorAll(".langs button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyLang(btn.getAttribute("data-lang"));
    });
  });

  /* Keyboard navigation: Esc closes room, Left/Right switches stations */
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

  /* Fallback for browsers without native closedby="any" (e.g. Safari) */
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
    disc.addEventListener("close", function () {
      disc.returnValue = "";
    });
  }

  function isIOS() {
    if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return true;
    return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  }

  function isAndroid() {
    return /Android|HarmonyOS|OpenHarmony/i.test(navigator.userAgent);
  }

  function openDlm() {
    if (!dlm) return;
    var android = isAndroid();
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
        window.location.href = DL_IOS;
        return;
      }
      openDlm();
    });
  });

  if (dlm) {
    dlm.addEventListener("close", function () {
      dlm.returnValue = "";
    });
  }

  ["dlmIos", "dlmPlay", "dlmApk"].forEach(function (id) {
    var link = document.getElementById(id);
    if (!link) return;
    link.addEventListener("click", function () {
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
        r: 0.5 + Math.random() * 1.15,
        vy: -(0.05 + Math.random() * 0.2),
        vx: (Math.random() - 0.5) * 0.08,
        a: 0.08 + Math.random() * 0.28,
        tw: Math.random() * Math.PI * 2,
        ts: 0.004 + Math.random() * 0.009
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
      var count = Math.round(Math.min(34, Math.max(14, (w * h) / 48000)));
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
        ctx.fillStyle = "#e4c586";
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = window.requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      window.cancelAnimationFrame(raf);
    }
    function start() {
      if (running) return;
      running = true;
      raf = window.requestAnimationFrame(frame);
    }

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
    try {
      fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    } catch (e) {}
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
      card.addEventListener("pointerleave", function () {
        card.style.transform = "";
      });
    });
  }

  initDust();
  initTilt();

  /* -------------------------------------------------------------- boot */

  applyLang(detectLang());

  var hash = (location.hash || "").replace("#", "");
  if (ROOMS.indexOf(hash) !== -1) {
    window.setTimeout(function () {
      openRoom(hash, { animate: false });
    }, 30);
  }

  window.addEventListener("resize", function () {
    ROOMS.forEach(function (k) {
      if (rooms[k] && !rooms[k].classList.contains("is-open")) resetInline(rooms[k]);
    });
    scheduleRoomFit(120);
  });

  window.addEventListener("hashchange", function () {
    var key = (location.hash || "").replace("#", "");
    if (ROOMS.indexOf(key) !== -1) {
      openRoom(key, { animate: false });
    } else if (app.classList.contains("is-open")) {
      closeRoom();
    }
  });
})();
