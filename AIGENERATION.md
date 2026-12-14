# /aigeneration — 活动落地页 + 行为监控

线上地址：**https://www.neuralfin.ai/aigeneration**
看板地址：**https://www.neuralfin.ai/aigeneration-admin**（沿用 `/backend` 的密码）

---

## 1. 二维码（已定稿，不要再改）

| 项目 | 值 |
|---|---|
| 编码内容 | `https://www.neuralfin.ai/aigeneration?src=qr` |
| 印刷用矢量 | `public/aigeneration/assets/qr-print.svg`（24 倍缩放，纯黑 #000 底白） |
| 屏显 / 备用位图 | `public/aigeneration/assets/qr.png`（1800×1800） |
| 页内展示 | `public/aigeneration/assets/qr.svg`（84px 白底卡片） |
| 纠错等级 | H（约 30% 污损仍可读） |
| 静区 | 4 模块 |

已用 OpenCV 解码回读验证，内容与上表一致。

**为什么可以"以后不改"**：
二维码里只有 `neuralfin.ai/aigeneration` 这一个路径，页面内容、样式、文案以后随便改，二维码都不用重印。
`?src=qr` 只是归因标记，让看板能区分"扫码来的"和"别的方式来的"，不影响打开。

**如果以后真要换落地页**：不要改二维码，在服务器上给 `/aigeneration` 加一条 301 跳到新地址即可。

---

## 2. 上线前必须做的一步（留资表）

留资功能写入独立的 `aigeneration_leads` 表。表还不存在时，表单会提示"提交失败"，
其余功能不受影响。

到 Supabase → SQL Editor 执行一次：

```
db/aigeneration_leads.sql
```

（可重复执行，已存在的表不会被改动。）

---

## 3. 埋点口径

### 采集

| 类别 | 字段 |
|---|---|
| 入口 | 来源站（referrer 域名）、`utm_*`、`?src=`、落地路径 |
| 设备 | 手机/平板/桌面、系统、浏览器、是否微信等内置浏览器、屏幕尺寸、视口、DPR、内存、CPU 核数 |
| 环境 | 语种、时区、网络类型、深浅色 |
| 行为 | 页面访问、滚动 25/50/75/100%、展开/关闭板块及停留时长、点击下载或外链、看到二维码、心跳（20 秒一次活跃时长）、离开 |
| 地区 | 国家 / 城市（来自 Vercel 边缘请求头，**不落 IP**） |
| 回访 | 一个随机访客编号（localStorage），无法反查身份 |

### 不采集

- 姓名、手机号、邮箱（除非访客自己在留资框里填并勾选同意）
- IP 地址、精确定位
- Cookie、跨站标识、设备指纹（canvas / 字体 / GPU 探针）
- 键盘输入内容、剪贴板

浏览器开启 Do Not Track 时，整个追踪脚本不加载。

### 与 12/one 完全隔离

`/aigeneration` 用 `nfaig_*` 事件前缀，`/12/one` 的看板只读 `nf2027_*`，
两边数据不会互相污染。

### 事件清单

`nfaig_view` · `nfaig_scroll` · `nfaig_heartbeat` · `nfaig_room_open` ·
`nfaig_room_close` · `nfaig_cta_click` · `nfaig_qr_view` · `nfaig_leave` · `nfaig_lead`

---

## 4. 留资（唯一涉及个人资料的部分）

页面上是一个可展开的小表单，不是弹窗、不挡内容：

- 必填手机号 + 必勾同意，两者缺一不提交
- 写入 `aigeneration_leads`，**不和行为事件混表**
- 同一号码重复提交会刷新 `consent_at`，不会堆重复行
- 表只对 service role 开放（RLS 打开，无 anon 权限）

对应《个人资料（私隐）条例》要满足的事，目前页面已写明：用途（本次活动跟进）、
不转交第三方、可要求查阅或删除，并链接到隐私政策。

**还需要你补的两件事**：

1. 保留期限。建议在活动结束后 12 个月内删除，可定期执行：
   `delete from aigeneration_leads where consent_at < now() - interval '12 months';`
2. 删除请求的处理人。目前只能由运维用 service role 按号码删除，没有自助入口。

---

## 5. 看板

`/aigeneration-admin`，密码与 `/backend` 相同（`DASH_PASSWORD`）。

- 顶部切换 今日 / 近 7 天 / 近 30 天 / 全部
- 指标：会话、独立访客、平均活跃时长、只看就走比例、二维码曝光、展开板块、点击下载、留资
- 转化漏斗：访问 → 展开板块 → 点击下载/外链 → 留资
- 来源、设备、系统、浏览器、地区、语言、时段分布
- 板块展开次数与平均停留、滚动深度
- **最近访客行为**：每个会话一条时间线（看到了什么、点了什么、停留多久）
- 最近留资（号码打码显示）

数据缓存 30 秒，页面每 60 秒自动刷新。

---

## 6. 本地验证

```bash
npx next dev -p 4191
# 页面（dev 不套 vercel rewrite，要带 index.html）
open http://localhost:4191/aigeneration/index.html
# 看板
open http://localhost:4191/aigeneration-admin/index.html
```

改完文案或样式，记得把 `index.html` 里的 `?v=` 版本号加一，否则老访客吃缓存。

---

## 7. 文件清单

```
public/aigeneration/            页面本体 + 二维码 + 5 张图
public/aigeneration-admin/      看板（纯静态）
app/api/aigeneration/lead/      留资写入（限流 10 次/分钟/IP）
app/api/aigeneration/stats/     看板数据（需登录）
lib/backend/aigeneration.ts     聚合逻辑
lib/campaign/ua.ts              UA → 设备/系统/浏览器
lib/campaign/events.ts          nfaig_* 事件白名单（与 nf2027_* 并列）
app/api/track/route.ts          统一埋点入口（两个事件族共用）
db/aigeneration_leads.sql       留资表建表语句
```
