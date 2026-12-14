# /aigeneration — 活动落地页 + 匿名行为监控

> 完整交接（当前线上/本地版本、部署步骤、已知问题）见 `AIGENERATION-HANDOFF-20261214.md`。

线上页面：**https://www.neuralfin.ai/aigeneration**
看板：**https://nbti.neuralfin.ai/dashboard → 左侧「站点 → AI Generation」**

---

## 0. 页面结构（2026-12-14）

右侧是五个产品模块，官方 logo 作为第一识别物：NeuralFin 独占一张横卡，
其余四个按 2×2 排列。每张产品卡把 logo 放在左侧品牌栏，标题、说明和监管标签排在右侧；
900–1120px 窄桌面把 logo 移到卡片顶部，避免文案被挤成省略号。点击展开详情；
手机上五张卡纵向排列，详情页内部可滚动。短屏桌面（高度 ≤780px）会收紧详情页，
781–960px 适度缩小字号与间距；仍然放不下时只有详情页内部滚动，CTA 和广告不会被裁掉。

左侧 Hero 只保留一行主标语「新世代AI券商」和「下载NeuralFin」按钮，
不再有眉标、总述和设备提示；下载按钮本身按设备分流，不把用户送到 `/download`。

| # | 模块 | 卡片标识 | 展开后 CTA |
|---|---|---|---|
| 01 | NeuralFin | NeuralFin mark + wordmark | 下载分流（App Store / Google Play / APK） |
| 02 | DL Securities | `logo-dls.png` | `dl-holdings.com/en/our-services-dls` |
| 03 | ARTi | `logo-arti.png` | `neuralfin.ai/arti` |
| 04 | DL Family Office | `logo-fo.png` | `dl-holdings.com/en/our-services-dlfo` |
| 05 | DL Digital Finance | `logo-df.png` | `dl-holdings.com/en/our-services-dldf` |

页面左上角是 **DL Securities 集团版完整 lockup**（含「德林控股集團企業（股票代碼：1709.HK）」），
取代原来的 NeuralFin 标识；右上角不再重复放同一个 lockup。
语言切换仍在页脚，导航栏不放下载按钮；下载入口保留在 Hero 与 NeuralFin 详情页。

五个详情页都放入了对应的线下广告素材，并把广告主文案做成 `CAMPAIGN` 条：

| 模块 | 广告图 | 页面文案 |
|---|---|---|
| NeuralFin | `ads/ad-neuralfin.jpg` | 全球投资视野，汇聚于此 |
| DL Securities | `ads/ad-securities.jpg` | 三档现金奖赏 · 入金最高送 HK$2,288 |
| ARTi | `ads/ad-arti.jpg` | AI 投研 · 先睇 ARTi |
| DL Family Office | `ads/ad-family.jpg` | AI 财富管理 · 多元配置，洞察全局 |
| DL Digital Finance | `ads/ad-digital.jpg` | AI 数字资产 · 探索数字资产新视野 |

广告源文件是上下翻转的，`assets/ads/` 里已用垂直翻转校正；页面直接用校正后的文件。
每个详情页的广告上方有一行「产品 logo + CAMPAIGN」，五个板块用同一套视觉结构；
ARTi 详情页不再放对话面板和底部广告条，改为三条研究能力 + 整张广告图。
NeuralFin 卡片右侧用的是广告海报的局部裁切（手机屏幕 + 金色丝带），不是整张海报，
避免把海报文字裁成半截。
DL Digital Finance 的借记卡视觉仍是 CSS 绘制（芯片、闪付、`DEBIT`），不含品牌 logo；
广告图本身带有德林证券集团标识，这是集团投放素材，内部 review 阶段先保留。

配色：广告底色约 `#090607`，站点 `--bg` 是 `#080706`；广告金色高光落在
`#b8934f → #f4e2bd` 区间，站点 `--gold: #e0bf7a`、渐变用同一组色，属于同一套黑金体系，
没有单独改色号。

下载按钮（Hero、NeuralFin 详情）按设备分流，页面里已经没有任何 `/download` 链接：

- iPhone / iPad → 直接跳 `https://apps.apple.com/app/id6751037382`
- Android → 弹窗二选一：Google Play（`com.dlzq.rongmai`）或 APK
  （`global-assets.neuralfin.dl-holdings.cn/prod/app/Neuralfin-OFFICIAL_H5_HK.apk`）
- 桌面 / 其他 → 同一个弹窗，显示 App Store、Google Play、APK 三个入口，
  不会跳到 `/download`

弹窗里带微信等内置浏览器的提示：APK 下不动时，点右上角「···」→ 在浏览器打开。

---

## 1. 二维码（仅线下印刷；页面已不展示）

| 项目 | 值 |
|---|---|
| 编码内容 | `https://www.neuralfin.ai/aigeneration?src=qr` |
| 印刷用矢量 | `public/aigeneration/assets/qr-print.svg`（24 倍缩放，纯黑 #000 底白） |
| 屏显 / 备用位图 | `public/aigeneration/assets/qr.png`（1800×1800） |
| 纠错等级 | H（约 30% 污损仍可读） |
| 静区 | 4 模块 |

已用 OpenCV 解码回读验证，内容与上表一致。页面上的二维码卡片与“扫一下，在手机上打开”文案已删除，印刷文件仍保留。

**为什么可以“以后不改”**：二维码里只有 `neuralfin.ai/aigeneration` 这一个路径，
页面内容、样式、文案以后随便改，二维码都不用重印。`?src=qr` 只是归因标记，
让看板能区分“扫码来的”和“别的方式来的”，不影响打开。

**如果以后真要换落地页**：不要改二维码，在服务器上给 `/aigeneration` 加一条 301 跳到新地址即可。

---

## 2. 看板（nbti.neuralfin.ai/dashboard）

左侧「站点」分组新增 **AI Generation**，数据来源与 NBTI 站点完全隔离：

- 只读 `events` 表里 `nfaig_*` 前缀的事件，不读 `page_view / test_completed / persona_result`。
- 页面上**没有任何人格、题库、注册或身份信息**，也不采集联系方式。
- 自带日期筛选：今日 / 近 7 天 / 近 30 天 / 近 90 天 / 全部，或手填 `起始日 — 结束日`，
  按上海自然日（`+08:00`）切分。默认最近 7 天。
- 指标：访问会话、独立访客、浏览量、平均活跃时长、只看就走比例、展开板块比例、
  点击下载/外链比例、滚动过半比例。
- 分布：转化漏斗、日趋势、来源、设备、系统、浏览器、语言、国家/城市、时段、
  板块展开次数与平均停留、滚动深度、点击去向。
- **最近访客行为**：每个匿名会话一行，展示来源、设备、地区与行为路径（最多 60 条）。

登录沿用看板自己的 `dash-login` 令牌；看板 API 只接受 `X-Dash-Token` 请求头。

> 旧的 `www.neuralfin.ai/aigeneration-admin` 页面、`/api/aigeneration/stats` 和
> `/api/aigeneration/lead` 已删除。Supabase 里若还留着 `aigeneration_leads` 表，
> 不再有任何代码写入；需要的话手动 `drop table public.aigeneration_leads;`。

---

## 3. 埋点口径

### 采集

| 类别 | 字段 |
|---|---|
| 入口 | 来源站（referrer 域名）、`utm_*`、`?src=`、落地路径 |
| 设备 | 手机/平板/桌面、系统、浏览器、是否微信等内置浏览器、屏幕尺寸、视口、DPR、内存、CPU 核数 |
| 环境 | 语种、时区、网络类型、深浅色 |
| 行为 | 页面访问、滚动 25/50/75/100%、展开/关闭板块及停留时长、点击下载或外链、心跳（20 秒一次活跃时长）、离开 |
| 地区 | 国家 / 城市（来自 Vercel 边缘请求头，**不落 IP**） |
| 回访 | 一个随机访客编号（localStorage），无法反查身份 |

### 不采集

- **姓名、手机号、邮箱——页面上没有留资表单，也没有任何联系方式入口**
- IP 地址、精确定位
- Cookie、跨站标识、设备指纹（canvas / 字体 / GPU 探针）
- 键盘输入内容、剪贴板
- 人格结果、答题内容

浏览器开启 Do Not Track 时，整个追踪脚本不加载。

### 与 12/one、NBTI 完全隔离

`/aigeneration` 用 `nfaig_*` 事件前缀，`/12/one` 的看板只读 `nf2027_*`，
NBTI 站点读自己的 `page_view` 等事件，三边数据不会互相污染。

### 事件清单

`nfaig_view` · `nfaig_scroll` · `nfaig_heartbeat` · `nfaig_room_open` ·
`nfaig_room_close` · `nfaig_cta_click` · `nfaig_leave`

---

## 4. 本地验证

页面：

```bash
cd neuralfin-site
npx next dev -p 4191
# dev 不套 vercel rewrite，要带 index.html
open http://localhost:4191/aigeneration/index.html
```

看板：

- `dashboard.html` 是静态页，AI Generation 聚合逻辑在共享模块 `api/_aig-stats.js`，
  由 `api/stats.js?mode=aig` 分派（Hobby 版 12 个函数上限已满，不能再加路由）；
  本地要同时起静态服务和函数（`vercel dev` 或自建 server 转调 handler）。
- 函数依赖环境变量 `SUPABASE_URL`、`SUPABASE_SECRET_KEY`（或 `SUPABASE_SERVICE_KEY`）、`DASH_TOKEN`。
- 直接调接口自测：

```bash
curl -s "https://nbti.neuralfin.ai/api/stats?mode=aig&from=2026-12-01&to=2026-12-14" \
  -H "X-Dash-Token: $DASH_TOKEN"
```

改完落地页文案或样式，记得把 `index.html` 里的 `?v=` 版本号加一，否则老访客吃缓存。

---

## 5. 文件清单

```
public/aigeneration/            落地页 + 图片素材
public/aigeneration/assets/brand/  五个产品的深色版官方 logo
public/aigeneration/assets/ads/    线下广告素材（已校正翻转）
public/aigeneration/track.js    匿名埋点（cookieless，DNT 短路）
app/api/track/route.ts          埋点写入入口（nfaig_* 与 nf2027_* 共用）
lib/campaign/events.ts          nfaig_* 事件白名单
lib/campaign/ua.ts              UA → 设备/系统/浏览器

NBTIMVP16（nbti.neuralfin.ai）
dashboard.html                  看板外壳 + AI Generation 视图（viewAig）
api/_aig-stats.js               AI Generation 聚合逻辑（经 /api/stats?mode=aig 调用）
```
