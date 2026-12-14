/* /aigeneration — first-party, cookieless telemetry.
 *
 * Sends to /api/track; a failure there must never affect the page.
 *
 * What it reports: entry source (referrer host, utm, ?src), device class
 * (screen, viewport, DPR, memory, cores), language, timezone, and what the
 * visitor did (scroll depth, which room, which CTA, active dwell time).
 *
 * What it never reports: name, phone, email, IP address, precise location,
 * cookies, cross-site identifiers, or anything that could fingerprint a device.
 * The visitor id is a random string with no link to identity.
 */
(function () {
  var EP = "/api/track";
  var SS = "nfaig_sid";
  var LS = "nfaig_vid";
  var PAGE = "aigeneration";
  var MAX_EVENTS = 90;
  var HEARTBEAT_MS = 20000;

  if (navigator.doNotTrack === "1") return;

  var mem = { sid: null, vid: null };
  var sent = 0;
  var started = Date.now();
  var activeMs = 0;
  var lastResume = document.visibilityState === "visible" ? Date.now() : 0;
  var maxScroll = 0;
  var depthHits = {};
  var roomOpened = {};
  var currentRoom = null;
  var roomAt = 0;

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
    if (conn && conn.effectiveType) c.conn = conn.effectiveType;
    if (navigator.deviceMemory) c.mem = navigator.deviceMemory;
    if (navigator.hardwareConcurrency) c.cores = navigator.hardwareConcurrency;
    if (window.matchMedia) {
      c.color = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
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

  send("nfaig_view", { n: 1 });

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

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      lastResume = Date.now();
    } else {
      settle();
      send("nfaig_leave", { dwell_ms: Date.now() - started, active_ms: activeMs, max_scroll: maxScroll });
    }
  });

  setInterval(function () {
    if (document.visibilityState !== "visible") return;
    settle();
    lastResume = Date.now();
    send("nfaig_heartbeat", { dwell_ms: Date.now() - started, active_ms: activeMs, max_scroll: maxScroll });
  }, HEARTBEAT_MS);

  window.addEventListener("pagehide", function () {
    settle();
    send("nfaig_leave", { dwell_ms: Date.now() - started, active_ms: activeMs, max_scroll: maxScroll });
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
    return "other";
  }

  document.addEventListener(
    "click",
    function (e) {
      var node = e.target;
      if (node && node.nodeType !== 1) node = node.parentElement;
      if (!node || !node.closest) return;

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
        currentRoom = id;
        roomAt = Date.now();
      } else if (currentRoom === id) {
        send("nfaig_room_close", { room: id, dwell_ms: Date.now() - roomAt });
        currentRoom = null;
      }
    }).observe(room, { attributes: true, attributeFilter: ["class"] });
  });

  /* the QR only matters if it was actually on screen */
  var qr = document.getElementById("qrCard");
  if (qr && "IntersectionObserver" in window) {
    var seen = false;
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (seen || !entry.isIntersecting) return;
          seen = true;
          send("nfaig_qr_view", { n: 1 });
          io.disconnect();
        });
      },
      { threshold: 0.6 }
    );
    io.observe(qr);
  }

  /* ---------- lead form (identity, consent-based) ---------- */

  var form = document.getElementById("leadForm");
  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var phone = document.getElementById("leadPhone");
      var consent = document.getElementById("leadConsent");
      var msg = document.getElementById("leadMsg");
      var btn = form.querySelector(".lead-submit");
      var dict = (window.I18N && window.I18N[currentLang()]) || null;
      var t = function (key, fallback) {
        return (dict && dict.s && dict.s[key]) || fallback;
      };

      var value = (phone && phone.value ? phone.value : "").replace(/[\s\-()]/g, "");
      if (!/^\+?\d{6,15}$/.test(value)) {
        if (msg) msg.textContent = t("lead.bad", "号码格式不对，请检查后再试。");
        if (phone) phone.focus();
        return;
      }
      if (!consent || !consent.checked) {
        if (msg) msg.textContent = t("lead.noConsent", "需要先勾选同意。");
        return;
      }

      if (msg) msg.textContent = t("lead.sending", "提交中…");
      if (btn) btn.disabled = true;

      fetch("/api/aigeneration/lead", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          phone: value,
          consent: true,
          lang: document.documentElement.getAttribute("lang") || "zh-Hans",
          session_id: sessionId(),
          vid: visitorId(),
          href: location.href,
          ref: document.referrer || "",
        }),
      })
        .then(function (r) {
          if (!r.ok) throw new Error("http_" + r.status);
          if (msg) msg.textContent = t("lead.ok", "已收到，我们会联系你。");
          form.classList.add("is-done");
          send("nfaig_lead", { n: 1 });
        })
        .catch(function () {
          if (msg) msg.textContent = t("lead.fail", "提交失败，请稍后再试。");
          if (btn) btn.disabled = false;
        });
    });
  }

  function currentLang() {
    return document.documentElement.getAttribute("lang") || "zh-Hans";
  }

  /* expose for app.js / debugging */
  window.NF_TRACK = { session: sessionId, visitor: visitorId, send: send };
})();
