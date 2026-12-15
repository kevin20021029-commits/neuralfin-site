/* /aigeneration — first-party, cookieless telemetry.
 *
 * Sends to /api/track; a failure there must never affect the page.
 *
 * What it reports: entry source (referrer host, utm, ?src, gclid/fbclid, and
 * the first-touch entry kept in localStorage), device class and environment
 * hints (screen, viewport, DPR, memory, cores, connection quality, languages,
 * display-mode, reduced-motion, UA client hints), load timings (TTFB, FCP, LCP,
 * DOMContentLoaded), and what the visitor did (scroll depth, room sequence,
 * which CTA, click positions, download funnel, active dwell time).
 *
 * What it never reports: name, phone, email, IP address, precise location,
 * cookies, or anything that could fingerprint a device. The visitor id is a
 * random string with no link to identity.
 */
(function () {
  var EP = "/api/track";
  var SS = "nfaig_sid";
  var LS = "nfaig_vid";
  var FT = "nfaig_ft";
  var PAGE = "aigeneration";
  var MAX_EVENTS = 140;
  var HEARTBEAT_MS = 20000;
  var MAX_CLICKS = 40;
  var CLICK_MIN_GAP = 140;

  if (navigator.doNotTrack === "1") return;

  var mem = { sid: null, vid: null, ft: null };
  var sent = 0;
  var started = Date.now();
  var activeMs = 0;
  var lastResume = document.visibilityState === "visible" ? Date.now() : 0;
  var maxScroll = 0;
  var depthHits = {};
  var roomOpened = {};
  var roomSeq = [];
  var currentRoom = null;
  var roomAt = 0;
  var clicks = 0;
  var lastClick = 0;
  var envSent = false;
  var perfSent = false;
  var lcpMs = 0;
  var dlPending = null;

  function rand() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
  }

  function sessionId() {
    if (mem.sid) return mem.sid;
    try {
      var v = window.sessionStorage.getItem(SS);
      if (!v) {
        v = rand();
        window.sessionStorage.setItem(SS, v);
      }
      mem.sid = v;
    } catch (e) {
      mem.sid = rand();
    }
    return mem.sid;
  }

  function visitorId() {
    if (mem.vid) return mem.vid;
    try {
      var v = window.localStorage.getItem(LS);
      if (!v) {
        v = rand();
        window.localStorage.setItem(LS, v);
      }
      mem.vid = v;
    } catch (e) {
      mem.vid = "anon";
    }
    return mem.vid;
  }

  function param(name) {
    try {
      return new URLSearchParams(location.search).get(name) || "";
    } catch (e) {
      return "";
    }
  }

  function refHost(raw) {
    if (!raw) return "";
    try {
      return new URL(raw).hostname.slice(0, 80);
    } catch (e) {
      return "";
    }
  }

  /* first-touch attribution: written once per browser, never overwritten */
  function firstTouch() {
    if (mem.ft) return mem.ft;
    var stored = null;
    try {
      stored = JSON.parse(window.localStorage.getItem(FT) || "null");
    } catch (e) {}
    if (!stored || typeof stored !== "object") {
      stored = {
        path: location.pathname.slice(0, 200),
        ref: refHost(document.referrer),
        src: param("src").slice(0, 32),
        us: param("utm_source").slice(0, 64),
        um: param("utm_medium").slice(0, 64),
        uc: param("utm_campaign").slice(0, 64),
        gclid: param("gclid").slice(0, 120),
        fbclid: param("fbclid").slice(0, 120),
        ts: String(Date.now()),
      };
      try {
        window.localStorage.setItem(FT, JSON.stringify(stored));
      } catch (e) {}
    }
    mem.ft = stored;
    return stored;
  }

  function ctx() {
    var screenW = window.screen ? window.screen.width : 0;
    var screenH = window.screen ? window.screen.height : 0;
    var c = {};
    c.vw = window.innerWidth || 0;
    c.vh = window.innerHeight || 0;
    c.screen_w = screenW;
    c.screen_h = screenH;
    c.dpr = window.devicePixelRatio || 1;
    c.nav_lang = navigator.language || "";
    c.tz = "";
    try {
      c.tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch (e) {}
    var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn) {
      if (conn.effectiveType) c.conn = conn.effectiveType;
      if (conn.type) c.net_type = conn.type;
      if (typeof conn.rtt === "number") c.rtt = conn.rtt;
      if (typeof conn.downlink === "number") c.downlink = conn.downlink;
    }
    if (navigator.deviceMemory) c.mem = navigator.deviceMemory;
    if (navigator.hardwareConcurrency) c.cores = navigator.hardwareConcurrency;
    if (typeof navigator.maxTouchPoints === "number") c.touch = navigator.maxTouchPoints;
    if (navigator.languages && navigator.languages.join) c.langs = navigator.languages.join(",").slice(0, 120);
    if (window.matchMedia) {
      c.color = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      c.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0;
      var standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: minimal-ui)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches ||
        navigator.standalone === true;
      c.display = standalone ? "standalone" : "browser";
    }
    return c;
  }

  function send(event, extra) {
    if (sent >= MAX_EVENTS) return;
    sent += 1;

    var body = {
      event_name: event,
      session_id: sessionId(),
      lang: document.documentElement.getAttribute("lang") || "zh-Hans",
      url: location.href,
      page: PAGE,
      href: location.href,
      ref: document.referrer || "",
    };
    body.vid = visitorId();
    var base = ctx();
    for (var k in base) if (Object.prototype.hasOwnProperty.call(base, k)) body[k] = base[k];
    if (extra) for (var j in extra) if (Object.prototype.hasOwnProperty.call(extra, j)) body[j] = extra[j];

    var json = JSON.stringify(body);
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(EP, new Blob([json], { type: "application/json" }));
        return;
      }
      fetch(EP, {
        method: "POST",
        body: json,
        keepalive: true,
        headers: { "content-type": "application/json" },
      }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- entry ---------- */

  (function () {
    var ft = firstTouch();
    var entry = { n: 1 };
    if (ft.path) entry.ft_path = ft.path;
    if (ft.ref) entry.ft_ref = ft.ref;
    if (ft.src) entry.ft_src = ft.src;
    if (ft.us) entry.ft_us = ft.us;
    if (ft.um) entry.ft_um = ft.um;
    if (ft.uc) entry.ft_uc = ft.uc;
    if (ft.gclid) entry.ft_gclid = ft.gclid;
    if (ft.fbclid) entry.ft_fbclid = ft.fbclid;
    if (ft.ts) entry.ft_ts = String(ft.ts);
    var gclid = param("gclid");
    var fbclid = param("fbclid");
    if (gclid) entry.gclid = gclid.slice(0, 120);
    if (fbclid) entry.fbclid = fbclid.slice(0, 120);
    send("nfaig_view", entry);
  })();

  /* ---------- environment hints (high-entropy UA client hints) ---------- */

  function sendEnv() {
    if (envSent) return;
    envSent = true;
    var base = { n: 1 };
    if (navigator.languages && navigator.languages.join) base.langs = navigator.languages.join(",").slice(0, 120);
    if (window.matchMedia) {
      base.display =
        window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: minimal-ui)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches ||
        navigator.standalone === true
          ? "standalone"
          : "browser";
      base.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0;
    }
    var uad = navigator.userAgentData;
    if (uad) {
      if (uad.brands && uad.brands.length) {
        base.uad = uad.brands
          .map(function (b) {
            return (b.brand || "") + " " + (b.version || "");
          })
          .join("|")
          .slice(0, 120);
      }
      base.uadm = uad.mobile ? "1" : "0";
      if (uad.platform) base.uadp = String(uad.platform).slice(0, 32);
      if (typeof uad.getHighEntropyValues === "function") {
        try {
          uad
            .getHighEntropyValues(["model", "platformVersion", "architecture", "bitness"])
            .then(function (h) {
              if (h) {
                if (h.model) base.hw_model = String(h.model).slice(0, 64);
                if (h.platformVersion) base.plat_ver = String(h.platformVersion).slice(0, 32);
                if (h.architecture) base.arch = String(h.architecture).slice(0, 24);
                if (h.bitness) base.bitness = String(h.bitness).slice(0, 8);
              }
              send("nfaig_env", base);
            })
            .catch(function () {
              send("nfaig_env", base);
            });
          return;
        } catch (e) {}
      }
    }
    send("nfaig_env", base);
  }

  /* ---------- load performance ---------- */

  try {
    if (window.PerformanceObserver) {
      var po = new PerformanceObserver(function (list) {
        var es = list.getEntries ? list.getEntries() : [];
        if (es && es.length) lcpMs = es[es.length - 1].startTime || lcpMs;
      });
      po.observe({ type: "largest-contentful-paint", buffered: true });
    }
  } catch (e) {}

  function sendPerf() {
    if (perfSent) return;
    perfSent = true;
    var d = { n: 1 };
    try {
      var navs = performance.getEntriesByType ? performance.getEntriesByType("navigation") : [];
      var nav = navs && navs[0];
      if (nav) {
        if (nav.responseStart > 0) d.ttfb = Math.round(nav.responseStart);
        if (nav.domContentLoadedEventEnd > 0) d.dcl = Math.round(nav.domContentLoadedEventEnd);
        var ld = nav.loadEventEnd > 0 ? nav.loadEventEnd : nav.duration;
        if (ld > 0) d.load = Math.round(ld);
      }
      var paints = performance.getEntriesByType ? performance.getEntriesByType("paint") : [];
      for (var i = 0; i < paints.length; i++) {
        if (paints[i].name === "first-contentful-paint") d.fcp = Math.round(paints[i].startTime || 0);
      }
    } catch (e) {}
    if (lcpMs > 0) d.lcp = Math.round(lcpMs);
    send("nfaig_perf", d);
  }

  function afterLoad(fn) {
    if (document.readyState === "complete") fn();
    else window.addEventListener("load", fn, { once: true });
  }

  afterLoad(function () {
    sendEnv();
    setTimeout(function () {
      sendEnv();
      sendPerf();
    }, 2500);
  });

  /* ---------- click heatmap (viewport-relative %, capped) ---------- */

  document.addEventListener(
    "click",
    function (e) {
      var now = Date.now();
      if (clicks >= MAX_CLICKS || now - lastClick < CLICK_MIN_GAP) return;
      var w = window.innerWidth || 1;
      var h = window.innerHeight || 1;
      var x = e.clientX;
      var y = e.clientY;
      if (typeof x !== "number" || typeof y !== "number" || x < 0 || y < 0 || x > w || y > h) return;
      var node = e.target;
      if (node && node.nodeType !== 1) node = node.parentElement;
      if (!node) return;
      lastClick = now;
      clicks += 1;
      send("nfaig_click", {
        px: Math.round((x / w) * 100),
        py: Math.round((y / h) * 100),
        ty: String(node.tagName || "").toLowerCase().slice(0, 16),
        lbl: String(node.textContent || "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 24),
      });
    },
    true
  );

  /* ---------- download funnel ---------- */

  function dlModal(opts) {
    send("nfaig_dl_modal", { via: (opts && opts.via) || "button", android: opts && opts.android ? 1 : 0 });
  }

  function dlStore(store, via) {
    if (!store) return;
    dlPending = { store: String(store).slice(0, 16), via: String(via || "").slice(0, 16), at: Date.now() };
    send("nfaig_dl_store", { store: dlPending.store, via: dlPending.via });
  }

  function flushDlExit() {
    if (!dlPending) return;
    var p = dlPending;
    dlPending = null;
    var after = Date.now() - p.at;
    if (after >= 0 && after < 90000) send("nfaig_dl_exit", { store: p.store, via: p.via, after_ms: after });
  }

  /* ---------- scroll depth ---------- */

  function onScroll() {
    var doc = document.documentElement;
    var h = Math.max(doc.scrollHeight, document.body ? document.body.scrollHeight : 0);
    var view = window.innerHeight;
    var y = window.pageYOffset || doc.scrollTop || 0;
    var depth = h <= view ? 100 : Math.min(100, Math.round(((y + view) / h) * 100));
    if (depth > maxScroll) maxScroll = depth;
    [25, 50, 75, 100].forEach(function (mark) {
      if (depth >= mark && !depthHits[mark]) {
        depthHits[mark] = 1;
        send("nfaig_scroll", { depth: mark, scroll_y: Math.round(y), max_scroll: maxScroll });
      }
    });
  }

  var scrollTick = false;
  window.addEventListener(
    "scroll",
    function () {
      if (scrollTick) return;
      scrollTick = true;
      setTimeout(function () {
        scrollTick = false;
        onScroll();
      }, 250);
    },
    { passive: true }
  );
  onScroll();

  /* ---------- active dwell ---------- */

  function settle() {
    if (lastResume) {
      activeMs += Date.now() - lastResume;
      lastResume = 0;
    }
  }

  function seqStr() {
    return roomSeq.join(">").slice(0, 120);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      lastResume = Date.now();
    } else {
      settle();
      send("nfaig_leave", {
        dwell_ms: Date.now() - started,
        active_ms: activeMs,
        max_scroll: maxScroll,
        seq: seqStr(),
      });
      flushDlExit();
    }
  });

  setInterval(function () {
    if (document.visibilityState !== "visible") return;
    settle();
    lastResume = Date.now();
    send("nfaig_heartbeat", {
      dwell_ms: Date.now() - started,
      active_ms: activeMs,
      max_scroll: maxScroll,
      seq: seqStr(),
    });
  }, HEARTBEAT_MS);

  window.addEventListener("pagehide", function () {
    settle();
    send("nfaig_leave", {
      dwell_ms: Date.now() - started,
      active_ms: activeMs,
      max_scroll: maxScroll,
      seq: seqStr(),
    });
    sendPerf();
    flushDlExit();
  });

  /* ---------- rooms + CTA + QR ---------- */

  function targetOf(href) {
    var u;
    try {
      u = new URL(href, location.href);
    } catch (e) {
      return "other";
    }
    var host = u.hostname;
    if (host === "apps.apple.com" || host === "play.google.com") return "download";
    if (/(^|\.)neuralfin\.(ai|com)$/.test(host)) {
      if (host.indexOf("nbti.") === 0) return u.pathname.indexOf("/bazi") === 0 ? "bazi" : "nbti";
      if (u.pathname.indexOf("/arti") === 0) return "arti";
      return "download";
    }
    if (/(^|\.)dl-holdings\.com$/.test(host)) return "dl";
    if (/(^|\.)dl-holdings\.cn$/.test(host)) return "download";
    return "other";
  }

  document.addEventListener(
    "click",
    function (e) {
      var node = e.target;
      if (node && node.nodeType !== 1) node = node.parentElement;
      if (!node || !node.closest) return;

      var dl = node.closest("[data-download]");
      if (dl) {
        send("nfaig_cta_click", {
          target: "download",
          label: (dl.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60),
          href: "app-download",
        });
        return;
      }

      var link = node.closest("a[href]");
      if (!link) return;
      var href = link.getAttribute("href") || "";
      if (href.charAt(0) === "#" || href.indexOf("javascript:") === 0) return;
      send("nfaig_cta_click", {
        target: targetOf(link.href),
        label: (link.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60),
        href: link.href.slice(0, 600),
      });
    },
    true
  );

  /* rooms: watch the class, so Escape / back / rail switches all register */
  Array.prototype.forEach.call(document.querySelectorAll(".room"), function (room) {
    var id = room.getAttribute("data-room");
    if (!id) return;
    var wasOpen = room.classList.contains("is-open");
    new MutationObserver(function () {
      var open = room.classList.contains("is-open");
      if (open === wasOpen) return;
      wasOpen = open;
      if (open) {
        if (!roomOpened[id]) {
          roomOpened[id] = 1;
          send("nfaig_room_open", { room: id, n: 1 });
        }
        if (roomSeq.length < 12 && roomSeq[roomSeq.length - 1] !== id) roomSeq.push(id);
        currentRoom = id;
        roomAt = Date.now();
      } else if (currentRoom === id) {
        send("nfaig_room_close", { room: id, dwell_ms: Date.now() - roomAt });
        currentRoom = null;
      }
    }).observe(room, { attributes: true, attributeFilter: ["class"] });
  });

  /* expose for app.js / debugging */
  window.NF_TRACK = {
    session: sessionId,
    visitor: visitorId,
    send: send,
    dlModal: dlModal,
    dlStore: dlStore,
  };
})();
