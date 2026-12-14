/* NeuralFin /aigeneration — Interactive Controller (v20261214t) */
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

  /* -------------------------------------------- Interactive Stage Data */

  var artiTicker = "NVDA";
  var artiAgent = 0;
  var foPillar = 0;
  var dfPillar = 0;

  var ARTI_NAMES = {
    "zh-Hans": ["宏观策略", "基本面", "估值模型", "技术结构", "事件催化", "市场情绪", "资金流向", "产业链", "风控审计"],
    "zh-Hant": ["宏觀策略", "基本面", "估值模型", "技術結構", "事件催化", "市場情緒", "資金流向", "產業鏈", "風控審計"],
    "en": ["Macro", "Fundamentals", "Valuation", "Technicals", "Catalysts", "Sentiment", "Fund Flow", "Supply Chain", "Risk Audit"]
  };

  var ARTI_STANCE = {
    "zh-Hans": { bull: "看多", neu: "中性", bear: "分歧" },
    "zh-Hant": { bull: "看多", neu: "中性", bear: "分歧" },
    "en": { bull: "Bull", neu: "Hold", bear: "Risk" }
  };

  var ARTI_DATA = {
    "NVDA": {
      cons: { "zh-Hans": "7/9 看多 · 2 位提示分歧", "zh-Hant": "7/9 看多 · 2 位提示分歧", "en": "7/9 Bullish · 2 Dissents" },
      scores: [86, 94, 58, 84, 88, 79, 91, 92, 52],
      stances: ["bull", "bull", "neu", "bull", "bull", "bull", "bull", "bull", "bear"],
      premises: {
        "zh-Hans": [
          "前提：美债利率维持区间震荡，云厂商 AI 资本开支未见削减；若长端利率突破 5.2% 则逻辑失效。",
          "前提：新架构良率按期爬坡、数据中心营收维持高双位数增速。",
          "分歧提示：当前远期 PE 处于历史 78% 分位，安全边际收窄，容错率低于基本面预期。",
          "前提：周线级别多头排列完好，回踩 20 日均线承接有效。",
          "前提：下季财报指引与主权 AI 订单落地提供向上催化。",
          "前提：机构与社区热度均衡，尚未触发极端过热阈值。",
          "前提：被动 ETF 与主动科技基金连续 6 周净流入。",
          "前提：先进封装产能扩产顺利，上游 HBM 供应瓶颈持续缓解。",
          "风险证伪点：若大客户自研芯片替代加速，盈利弹性将显著下修。"
        ],
        "zh-Hant": [
          "前提：美債利率維持區間震盪，雲廠商 AI 資本開支未見削減；若長端利率突破 5.2% 則邏輯失效。",
          "前提：新架構良率按期爬坡、數據中心營收維持高雙位數增速。",
          "分歧提示：當前遠期 PE 處於歷史 78% 分位，安全邊際收窄，容錯率低於基本面預期。",
          "前提：週線級別多頭排列完好，回踩 20 日均線承接有效。",
          "前提：下季財報指引與主權 AI 訂單落地提供向上催化。",
          "前提：機構與社群熱度均衡，尚未觸發極端過熱閾值。",
          "前提：被動 ETF 與主動科技基金連續 6 週淨流入。",
          "前提：先進封裝產能擴產順利，上游 HBM 供應瓶頸持續緩解。",
          "風險證偽點：若大客戶自研芯片替代加速，盈利彈性將顯著下修。"
        ],
        "en": [
          "Premise: Yields stay range-bound and hyperscaler AI CapEx holds; breaks if 10Y exceeds 5.2%.",
          "Premise: Next-gen architecture yield ramps on schedule with strong data-center growth.",
          "Dissent: Forward P/E sits at 78th historical percentile — thinner margin of safety.",
          "Premise: Weekly uptrend intact with support holding along the 20-day moving average.",
          "Premise: Upcoming earnings guidance and sovereign AI orders act as catalysts.",
          "Premise: Balanced institutional and community sentiment without extreme froth.",
          "Premise: Six consecutive weeks of net inflows across passive and active tech funds.",
          "Premise: Advanced packaging capacity expands as upstream HBM bottlenecks ease.",
          "Risk Flag: Faster custom ASIC substitution at major clients would compress margins."
        ]
      }
    },
    "0700.HK": {
      cons: { "zh-Hans": "6/9 看多 · 3 位中性", "zh-Hant": "6/9 看多 · 3 位中性", "en": "6/9 Bullish · 3 Hold" },
      scores: [70, 88, 90, 76, 82, 66, 84, 78, 68],
      stances: ["neu", "bull", "bull", "bull", "bull", "neu", "bull", "bull", "neu"],
      premises: {
        "zh-Hans": [
          "前提：宏观消费温和修复，南向资金维持稳定配置。",
          "前提：游戏与视频号广告保持高毛利现金流扩张。",
          "前提：估值处于历史低位区间，叠加千亿回购提供强安全垫。",
          "前提：中期箱体上沿放量突破后回踩确认支撑。",
          "前提：AI 混元生态提升广告转化效率成为核心催化。",
          "分歧提示：外资配置情绪仍偏谨慎，短期弹性受限于大盘成交。",
          "前提：持续回购与南向资金净买入形成筹码锁定。",
          "前提：微信生态商业化与云业务降本增效同步推进。",
          "风险证伪点：若行业监管或消费增速低于预期，估值修复将拉长。"
        ],
        "zh-Hant": [
          "前提：宏觀消費溫和修復，南向資金維持穩定配置。",
          "前提：遊戲與視頻號廣告保持高毛利現金流擴張。",
          "前提：估值處於歷史低位區間，疊加千億回購提供強安全墊。",
          "前提：中期箱體上沿放量突破後回踩確認支撐。",
          "前提：AI 生態提升廣告轉化效率成為核心催化。",
          "分歧提示：外資配置情緒仍偏謹慎，短期彈性受限於大盤成交。",
          "前提：持續回購與南向資金淨買入形成籌碼鎖定。",
          "前提：生態商業化與雲業務降本增效同步推進。",
          "風險證偽點：若行業監管或消費增速低於預期，估值修復將拉長。"
        ],
        "en": [
          "Premise: Gradual macro recovery paired with steady Southbound inflows.",
          "Premise: Gaming and short-video ads sustain high-margin free cash flow.",
          "Premise: Discounted historical valuation anchored by ongoing buybacks.",
          "Premise: Multi-month range breakout holds cleanly on retest.",
          "Premise: AI-driven ad targeting lifts monetization efficiency.",
          "Dissent: Foreign institutional sentiment remains cautious near term.",
          "Premise: Buyback pace plus Southbound buying tightens float.",
          "Premise: Ecosystem monetization and cloud margins improve in tandem.",
          "Risk Flag: Weaker consumption would delay multiple re-rating."
        ]
      }
    },
    "AAPL": {
      cons: { "zh-Hans": "5/9 看多 · 4 位分歧", "zh-Hant": "5/9 看多 · 4 位分歧", "en": "5/9 Bullish · 4 Split" },
      scores: [74, 82, 54, 78, 80, 72, 76, 64, 58],
      stances: ["bull", "bull", "bear", "bull", "bull", "neu", "bull", "neu", "neu"],
      premises: {
        "zh-Hans": [
          "前提：美元汇率趋稳，全球消费电子需求温和复苏。",
          "前提：服务业务占比与毛利率持续创新高，现金流稳健。",
          "分歧提示：估值溢价已提前反映端侧 AI 换机周期预期。",
          "前提：长期上升通道稳固，回撤幅度显著低于科技同业。",
          "前提：新一代端侧 AI 功能落地带动高配机型占比提升。",
          "分歧提示：硬件销量增速放缓导致多空观点分歧加大。",
          "前提：千亿美元回购计划持续提供稳定买盘支撑。",
          "分歧提示：供应链区域转移短期推高部分制造与关税风险。",
          "风险证伪点：若大中华区出货份额连续承压，盈利预期将下修。"
        ],
        "zh-Hant": [
          "前提：美元匯率趨穩，全球消費電子需求溫和復甦。",
          "前提：服務業務佔比與毛利率持續創新高，現金流穩健。",
          "分歧提示：估值溢價已提前反映端側 AI 換機週期預期。",
          "前提：長期上升通道穩固，回撤幅度顯著低於科技同業。",
          "前提：新一代端側 AI 功能落地帶動高配機型佔比提升。",
          "分歧提示：硬件銷量增速放緩導致多空觀點分歧加大。",
          "前提：千億美元回購計劃持續提供穩定買盤支撐。",
          "分歧提示：供應鏈區域轉移短期推高部分製造與關稅風險。",
          "風險證偽點：若大中華區出貨份額連續承壓，盈利預期將下修。"
        ],
        "en": [
          "Premise: Stabilizing FX and gradual global consumer-hardware recovery.",
          "Premise: Record services mix and margin sustain resilient cash flows.",
          "Dissent: Multiple already prices in an aggressive on-device AI upgrade cycle.",
          "Premise: Long-term channel remains intact with lower drawdown than peers.",
          "Premise: New on-device AI features lift Pro-tier product mix.",
          "Dissent: Slower unit growth splits institutional conviction.",
          "Premise: Large-scale buyback program provides steady bid support.",
          "Dissent: Supply-chain diversification adds short-term cost and tariff risk.",
          "Risk Flag: Persistent Greater China share pressure would trim EPS estimates."
        ]
      }
    },
    "BTC": {
      cons: { "zh-Hans": "6/9 看多 · 3 位提示波动", "zh-Hant": "6/9 看多 · 3 位提示波動", "en": "6/9 Bullish · 3 Risk Flags" },
      scores: [84, 76, 62, 88, 85, 90, 92, 70, 44],
      stances: ["bull", "bull", "neu", "bull", "bull", "bull", "bull", "neu", "bear"],
      premises: {
        "zh-Hans": [
          "前提：全球流动性宽松周期延续，风险资产偏好抬升。",
          "前提：减半后新增供给收缩，机构合规托管渠道持续扩容。",
          "分歧提示：链上已实现盈利比升至高位，短期获利回吐压力上升。",
          "前提：高点不断抬高，关键支撑带放量承接明确。",
          "前提：合规现货 ETF 与主权/企业财库配置带来增量买盘。",
          "前提：全网情绪偏多，期权偏度显示看涨需求占优。",
          "前提：现货 ETF 连续净流入，交易所流通存量持续下降。",
          "前提：矿企算力效率提升，抛压较上轮周期明显收敛。",
          "风险证伪点：永续合约资金费率偏高，需警惕高杠杆快速出清波动。"
        ],
        "zh-Hant": [
          "前提：全球流動性寬鬆週期延續，風險資產偏好抬升。",
          "前提：減半後新增供給收縮，機構合規託管渠道持續擴容。",
          "分歧提示：鏈上已實現盈利比升至高位，短期獲利回吐壓力上升。",
          "前提：高點不斷抬高，關鍵支撐帶放量承接明確。",
          "前提：合規現貨 ETF 與企業財庫配置帶來增量買盤。",
          "前提：全網情緒偏多，期權偏度顯示看漲需求佔優。",
          "前提：現貨 ETF 連續淨流入，交易所流通存量持續下降。",
          "前提：礦企算力效率提升，拋壓較上輪週期明顯收斂。",
          "風險證偽點：永續合約資金費率偏高，需警惕高槓桿快速出清波動。"
        ],
        "en": [
          "Premise: Global liquidity easing supports risk-asset appetite.",
          "Premise: Post-halving supply tightness meets expanding regulated custody.",
          "Dissent: Elevated realized profit ratios increase near-term profit-taking risk.",
          "Premise: Higher highs hold cleanly above key volume-supported demand zones.",
          "Premise: Spot ETF adoption and corporate treasury demand expand buyer base.",
          "Premise: Options skew favors upside calls alongside constructive sentiment.",
          "Premise: Consecutive spot ETF inflows draw down exchange balances.",
          "Premise: Improved miner efficiency reduces structural sell pressure.",
          "Risk Flag: Elevated perpetual funding rates raise sharp deleveraging risk."
        ]
      }
    }
  };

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

  function renderArtiStage() {
    var grid = document.getElementById("artiGrid");
    var cons = document.getElementById("artiConsensus");
    var prem = document.getElementById("artiPremise");
    if (!grid || !cons || !prem) return;
    var d = ARTI_DATA[artiTicker] || ARTI_DATA.NVDA;
    var names = ARTI_NAMES[currentLang] || ARTI_NAMES["zh-Hans"];
    var stMap = ARTI_STANCE[currentLang] || ARTI_STANCE["zh-Hans"];
    cons.textContent = d.cons[currentLang] || d.cons["zh-Hans"];

    grid.innerHTML = names.map(function (nm, i) {
      var st = d.stances[i];
      var sc = d.scores[i];
      return '<button type="button" class="arti-agent' + (i === artiAgent ? ' is-on' : '') + '" data-ag="' + i + '">' +
        '<span class="ag-head"><span class="ag-name">' + nm + '</span><span class="ag-stance st-' + st + '">' + stMap[st] + '</span></span>' +
        '<span class="ag-bar"><i style="width:' + sc + '%"></i></span>' +
        '<span class="ag-score">' + sc + '/100</span>' +
      '</button>';
    }).join("");

    grid.querySelectorAll(".arti-agent").forEach(function (btn) {
      btn.addEventListener("click", function () {
        artiAgent = Number(btn.getAttribute("data-ag"));
        renderArtiStage();
      });
    });

    var pArr = d.premises[currentLang] || d.premises["zh-Hans"];
    prem.innerHTML = "<b>" + names[artiAgent] + " · " + artiTicker + "：</b>" + pArr[artiAgent];
  }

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

    renderArtiStage();
    renderHybridStages();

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

    try { history.replaceState(null, "", "#" + key); } catch (e) {}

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

  document.querySelectorAll("#artiTickers button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      artiTicker = btn.getAttribute("data-tk") || "NVDA";
      document.querySelectorAll("#artiTickers button").forEach(function (x) {
        x.classList.toggle("is-on", x === btn);
      });
      renderArtiStage();
    });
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
    dlm.addEventListener("close", function () { dlm.returnValue = ""; });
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

  initDust();
  initTilt();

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
  });

  window.addEventListener("hashchange", function () {
    var key = (location.hash || "").replace("#", "");
    if (ROOMS.indexOf(key) !== -1) openRoom(key, { animate: false });
    else if (app.classList.contains("is-open")) closeRoom();
  });
})();
