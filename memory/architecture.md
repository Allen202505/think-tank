# 系统架构

## 寒武纪的鳄鱼预置池白名单可见性（2026-12-31）

- 白名单：`featureAccessPolicy.mjs` 新增 `FEATURE_KEYS.POOL_CAMBIAN='pool_cambrian'`，默认与 `pool_levels` 同一管理员账号，环境变量 `FEATURE_WHITELIST_POOL_CAMBIAN`，Supabase 表 `feature_access_whitelist` 同 `feature_key`；`/api/features/access` 仅返回布尔值，`FeatureAccessProvider` 暴露 `features.pool_cambrian`。
- 服务端：`featureAccess.js` 新增 `canAccessPresetPoolForRequest(request, poolId)`（非 `pool_cambrian` 一律放行）。`POST /api/pools` 在解析后先校验 poolId 可见性，未授权返回 `403 FEATURE_NOT_AVAILABLE`；`/api/pools/suggest` 的预置匹配命中隐藏池时对非白名单返回空 `result`，不再回退 AI。`pool_levels` 的四档价位仍由 `getPoolLevelsForRequest` 独立附加。
- 前端：`stockPoolUi.mjs` 的 `filterVisiblePresetPools(pools,{canSeeCambrian,hiddenIds})` 合并本地隐藏和白名单可见性，`StockPools` 的大师列表/切页签/默认选中/鱼池快捷入池均使用它；等 `featureAccessReady` 再默认选中，可见性变化时清除失效 activeId。`MobileMarkets` 的鱼池指数卡要求 `featureAccessReady && features.pool_cambrian`，未授权不请求鱼池行情。
- 文档/数据：`supabase/feature_access.sql` 增加 `pool_cambrian` 默认行，README、DEPLOY、.env.example 同步；`src/data/masterPools.js` 仍含公开池名单（可见性门控在 UI/API，价位数据仍只在服务端）。

## 公司深度调研 · v3（2026-12-28 本地实现）

CompanyResearch（功能箱 company-research）→ POST /api/company-research/analyze（{query, force, chargeKey, aiConfig}）→ resolveSymbols 过滤 A 股 → getFinancials + 东方财富公告列表算 latestReportDate / announcementKey → 共享缓存。缓存新鲜且未换财报/公告时直接返回 cached:true，不进入会员扣费；未命中才走 withMembershipRoute（company_research 10 积分 / 试用）→ getQuoteContextInfo 快照 → DeepSeek 生成 v3 十步 JSON → companyAnalysisSchema 校验（失败重试一次）→ `.data/company-research-cache.json`。缓存 7 天过期，按股票只留最近一次、最多 60 只。Docker Compose 用 `company_research_cache:/app/data` 命名卷并通过 `COMPANY_RESEARCH_CACHE_FILE` 覆盖路径，重建容器仍保留；本地默认 `.data/`。GET /api/company-research/history 返回历史摘要，GET ?symbol= 只读缓存。旧 /research/<代码>-<日期>.html 307 到 symbol 深链；sitemap 列出功能箱和已缓存 symbol URL。页面用 ModuleHero/fnd-layout/fnd-history/mg-btn/mg-card/Dice3D 和主题变量；每步默认结论+方法+图示，details 默认折叠，来源可点。

## 公司深度调研 · 二版

ToolboxTabs / mobileCatalog → page.js → CompanyResearch → GET /api/company-research?report=六位代码-八位日期。数据仅在服务端加载。/research/index.html 和旧版本路径用相对 307 指向 /?tab=toolbox&tool=company-research，浏览器保留旧片段；齐翔的 note-N 映射至对应章节，其余历史页保留原编号。非合规 sitemap 收录功能箱地址和每个固定报告 URL。

src/research/source.mjs 并行读取独立站和 GitHub research-feed/feed 的 catalog.json，优先结构化目录，同格式优先原站。首个有效目录决定收录，当前版本 JSON 校验失败则试另一份。旧站可由 legacy.mjs 提取文本、表格和白名单链接，绝不注入 HTML。服务端每次请求超时 3.2 秒，缓存 180 秒。双源断连回退 archive.json 和本地齐翔版本，未知版本返回 503，明确移除返回 404。齐翔首个版本保留同日旧速览供对比。撤稿须同步各目录、缓存与本地档案。X-Research-Via 取 site、github、edition 或 archive。

## 整体架构图

```
用户访问 yieldglide.com
    ↓
Cloudflare CDN（全球节点加速）
    ↓
腾讯云 Lighthouse（中国香港）
    ↓
Nginx → Next.js Docker
```

## 目录结构

```
think-tank/
├── src/
│   ├── app/
│   │   ├── masters/         # 大师列表页 + 32 位大师详情页（SEO）
│   │   └── page.css          # 首页样式（从 page.js 拆出）
│   ├── components/           # Card / MasterAvatar / MiniBtn / MasterProfileModal
│   ├── data/masters.js       # 32 位大师数据
│   ├── i18n/messages.js      # 中英文案
│   └── lib/                  # prompts.js（prompt 构建）等纯函数与浏览器缓存
│       ├── robots.js          # 生成 robots.txt
│       ├── sitemap.js         # 生成 sitemap.xml
│       └── ...                # 其他页面和组件
├── memory/                    # 记忆文件夹（本文件所在）
│   ├── project.md            # 项目基本信息
│   ├── architecture.md       # 系统架构（本文件）
│   └── log.md                # 决策记录
├── miniprogram/              # 微信原生小程序提审版
│   ├── pages/                # 首页/圆桌/资讯/记录/关于/隐私
│   └── utils/                # 自有服务器请求与本地存储
└── package.json
```

## H5 体验邀请与行情提问

- `MobileMarkets` 的两个预览分别设置 15 秒超时，脱水详情仍可复用正在读取的报告。仅公开汇总字段传入 `marketQuestion`。首页 `QuickDebate` 的快捷问题只改草稿。
- `MobileTrial` 在完整版、未开启会员、非微信内置的手机浏览器工作。基础次数用完后触发 `trial-offer`。登录后读取账号的未取消邀请数，有一条即可额外使用 2 次，打开邀请面板每 10 秒检查并在回到前台时更新。`thinktank_h5_bonus_used` 在浏览器双写取较大值。服务端每日 IP 限额和 BYOK 规则不变。

## 邮箱验证码和邀请关系

- 生产邮件链路为站点同源代理 → Supabase Auth → Resend SMTP → 收件邮箱。Confirm email 已启用，发送域名为 mail.yieldglide.com。登录模板仅含验证码，注册模板兼容旧密码注册确认链接。邮件凭据不随应用镜像部署。
- 生产库使用 `supabase/account-invitations.sql` 初始化账号、欢迎流水、关系和仅限 service_role 的初始化函数。三表启用 RLS，邀请人和被邀请人不能相同，invitee_user_id 唯一。账号初始化不再赠分，不自动开通会员。

- `AuthProvider` 通过同源代理调用 Supabase `signInWithOtp` 和 `verifyOtp(type=email)`。验证码只存在输入框和验证请求中。保留旧密码登录。会话变化后在独立 effect 中同步股票池，避免在认证回调锁内发请求。若自动确认仍开启，代理拒绝 OTP 发送。每 IP 每分钟发信 6 次、验证 20 次，另有 Supabase 自身限流。
- `AuthProvider` 读取 `?invite=` 后移除该参数。匿名访问在 `tt_pending_invite_code` 暂存 8 位十六进制邀请码和 7 天截止时间。验证成功后使用新会话发起绑定，不在一般登录、读取会员状态或刷新时自动绑定。
- `GET /api/account/invite` 获取当前账户公用邀请码和非取消的邀请数量，`POST` 只提交 code。服务端用 Supabase 校验 Bearer 身份、OTP 会话、邮箱确认时间与 24 小时注册窗口。每 IP 每分钟分别 90 和 12 次。会话失效 401，合规、会员测试或超时账号绑定 403，无效、自邀、重复 400，限流 429，存储异常 503。失败不撤销登录。
- 复用 Supabase `membership_accounts.invite_code` 和 `membership_referrals`，真实账号邀请独立于会员开关，链接按当前域名拼接。被邀请用户唯一，先插入关系再更新账户 referred_by。两次写入尚非同一事务，异常需以关系表为准。会员积分继续按原有首次有效研究规则结算。无需新增 SQLite 或挂载卷。

## H5 阅读与状态

- 以 900px 为界。手机使用完成轮次归档和历史重建，桌面保留原 1200ms 防抖和历史读取方式。文字头像缩写仅以窄屏 CSS 展示，保留原始头像数据。行情预览仅在手机首页启动，完整报告继续使用相同的数据口径与缓存键。

- `MobileShell` 在首页与讨论页显示双频道。`QuickDebate` 与讨论页共用成员和提交逻辑。已有结果时新草稿单独保存于组件状态，提交时显式传入问题，避免读到上一轮内容。生成中禁止并发发起。
- `MobileMarkets` 仅在窄屏首页可见时读取行情，页面隐藏时暂停刷新，回到前台再检查。两个请求独立失败和重试。`indexDewaterClient.mjs` 复用完整报告的剔除条件、版本 5 本地缓存与请求中的 Promise，按原市场时段过期。`mobileMarket.mjs` 从实际脱水曲线构造缩略图。
- 鱼池预览向 `/api/pools` 发送预置代码和当天周期，省略凭据、账号头和 poolId。只在内存保留公开汇总到 cacheUntilMs。合规或已隐藏该池时跳过。点击卡片通过 fishRequest 进入原有授权详情，四档价位不进入首页。未新增后端接口。

- `src/lib/mobileCatalog.mjs` 维护 H5 目标 ID、分组、显示名、关键词和访问开关。先对照合规策略和功能权限过滤，再派生首页分组、搜索和常用。加入新能力时，注册模块组件与路由，工具另注册到 `toolboxTabs.mjs`，补齐目录元数据、图标和权限测试。入口数量不影响顶栏布局。
- `page.js` 用 `mobileHome` 控制窄屏工作区显隐。无参数的根路径显示功能首页，显式 `?tab=ask` 或 `?masters=...` 进入讨论。手机从目录进入时用 pushState 写入目标及来源标识，工具沿用 `?tab=toolbox&tool=...`。顶栏返回优先回退一步，外部直达则在当前记录移除模块参数。popstate 恢复时重新检查可见性，不重复压栈。PC 仍用原有 replaceState 和左栏。
- `FeatureHall.js` 常驻以保留搜索词，已挂载工作区在首页隐藏。仅保存最多四个常用 ID 到 `thinktank_mobile_shortcuts`，读取时去重并排除失效或无权限的 ID。结果为空允许保留空选择。搜索不发请求，不写入 URL 或本地存储。

- `src/app/mobile.css` 由首页在原页面和早餐样式后引入。≤900px 由 `.app-main` 一次性预留导航和安全区。全页滚动，弹层单独滚动，支持缩放。支持 CSS scroll timeline 且未设置减少动态时显示顶栏进度线。
- `MobileShell.js` 的 Map 仅在当前页面内按首页或模块 ID 记录 scrollY。`useMobileDetail.js` 单独记录可见的新闻和股票池列表位置。阅读面板打开时采集当前可见的发言、报告标题，关闭时释放目录引用。字号写入 `thinktank_read_size`，取值 17、19、21，存储不可用时仅在本次页面生效。
- `MobileDebate.js` 将原有侧栏内容用于原生 dialog。示例只写入输入状态。历史恢复由 `page.js` 从 rounds 和当前成员库组装展示对象，清空旧快照并立即保存当前会话。完成轮次后同步归档，读取历史不重复归档。原有完整版与合规版存储键继续隔离。
- 手机会员入口由 `MobileShell` 渲染，`FeatureHall` 仅保留反馈。

## 核心文件说明

### SEO 相关
- `src/app/robots.js`: 配置搜索引擎爬虫规则，已包含 sitemap 声明
- `src/app/sitemap.js`: 动态生成站点地图，当前包含首页


### 数据层（实时行情/财务）
- `src/app/api/chat/marketData.js`: 统一市场数据层（东方财富主源，腾讯/新浪/Yahoo 按市场降级，TTL 缓存）
- `src/app/api/master-league/route.js`: 大师实盘联赛结算入口；东方财富 → 腾讯证券 → 新浪财经三级日线回退。若日线缺少当天数据，再用腾讯实时快照补齐开盘/最高/最低/收盘后结算，5 分钟进程内缓存。
- `src/lib/masterLeagueEngine.mjs`: 纯函数结算引擎；按 100 股交易单位、次日开盘价成交、当日收盘价计量净值，并生成收益曲线和排名。
- `filterCompetitionDates` 按 `PUBLIC_LEAGUE.startDate` 截取比赛交易日；`dayCount` 使用截取后的日期数组长度，首日计 1。API 在生成计划映射前先过滤开赛日之前的旧计划，数据库快照降级读取时也会裁剪开赛日前曲线。
- `src/lib/masterLeagueInvites.mjs`: 用户邀请大师参赛，统一赠送 10 万元初始额度；公开赛按累计收益率合并排名。
- `src/lib/leagueInvites.js`: 读取、发布和删除 Supabase 公共邀请数据；所有访客可读，登录用户只能管理自己的邀请，管理员可删除任意邀请。
- `src/lib/leagueInvitePolicy.mjs`: 邀请错误分类（底表缺失/缺字段/RLS 拒绝）与删除模式（真删/黑名单下架）纯函数。
- `src/lib/indexDewater.mjs` + `src/app/api/index-dewater/route.js`: 上证指数脱水计算层与接口。东财沪市 A/B 股样本分页缓存、指数/个股日线缓存、行业映射、组合去重、样本校验、点位归因、独立脱水指数和结论生成；不调用 AI。
- `src/lib/globalIndices.mjs` + `src/app/api/global-indices/route.js`: 全球主要指数涨幅计算层与接口。覆盖 11 个全球主要指数，支持今年来/近6个月/近1年/近3年/近5年/自定义日期，按基准日收盘归一、跨市场交易日前向填充并输出区间排行与抽样走势线；东财日线优先，A 股/港股/美股及英国富时100/德国DAX失败时降级腾讯证券日线；单指数失败写入 `unavailable`。
- `src/lib/marketSnapshot.mjs`: 全市场感知层（大师智能体数据底座）。新浪榜单/行业 + 东财指数/涨停池/单股 + 腾讯&新浪日线多源冗余；香港节点访问东财 `push2` 失败时，指数与单股快照自动回退腾讯行情，进程内缓存，纯函数可测。
- `src/lib/masterLeagueTools.mjs`: 智能体工具层，5 个工具（概览/筛选/快照/日线/持仓）+ JSON Schema，可直接用于 function calling。
- `src/app/api/master-league/tools/route.js`: 工具调试入口（零 LLM），`GET ?tool=&参数` 或 `POST {tool,args}`。
- `src/lib/masterLeagueAgent.mjs`: 单大师决策循环（人设 prompt + 工具调用 + 结构化校验 + 资金约束 + 强制收口 + 成本台账）。`applyFundingConstraints` 会按可用现金、一手成本和同日卖出回笼资金排序/校正买入；所有成本闸门集中在 `AGENT_LIMITS` / `PRICING`，可用环境变量覆盖。
- `src/app/api/master-league/agent/route.js`: 单大师试跑入口 `POST /api/master-league/agent {masterId}`；生产需 `MASTER_LEAGUE_AGENT_TOKEN`。
- LLM 只输出意图（action/symbol/targetPct/reason/risk），成交价、持仓、收益仍由 `masterLeagueEngine.mjs` 按真实行情计算——模型永远不能自己编造成交价或收益。
- 服务端默认模型为 DeepSeek-V4.1-Flash（API ID `deepseek-flash`）；`src/lib/llm.js` 对 DeepSeek Flash/V4 系列显式发送 `thinking: { type: "disabled" }`，保持多轮工具调用上下文兼容并控制成本。
- `src/lib/masterLeagueDb.js`: 公开赛公共底表读写；服务端 service role 独占写入，匿名/登录用户可读取公开快照。
- 公开赛人物：利弗莫尔、理查德·D·威科夫、达瓦斯、勒布、安德烈·科斯托拉尼、巴鲁克；每人包含时代、原始方法、A股映射、短版 `intro`（供智能体）和长版 `biography`（供详情页）。
- `src/lib/stockSearch.mjs` + `GET /api/stock-search`: A 股中文模糊搜索，兼容东财旧 `AStock` 与科创板 `Classify=23`；前端允许中文单字触发候选，6 位纯代码跳过候选请求。
- `src/lib/tableSort.mjs`: 选股池表头数值/文本排序；区间涨幅按带符号数值升降序，空值置尾。
- `src/components/StockPools.js`: 选股池列表与大师评价加载态使用单颗 CSS 3D 骰子（六面点数 + 透视旋转），不引入图片或第三方动画库；`prefers-reduced-motion` 下关闭动画。
- `src/lib/stockPoolQuote.mjs` + `src/app/api/pools/route.js`: 选股池现价使用东财 `ulist.np/get` 批量实时报价，并按市场时区合并进日线；日 K 负责区间历史，实时价负责现价/今日涨跌，盘中 60 秒刷新。`mergeQuoteIntoBars` 支持 `maxDeviation` 偏离上限，报价与日线最后一根偏离过大（疑似串标的）时忽略该报价；上证指数使用 ±25% 上限，温度计与「vs 上证指数」因此不会被错误行情顶到极值。
- `src/lib/safeRemoteFetch.mjs`: 用户提供链接的安全抓取层；支持公开 DNS 校验、内网/云元数据拦截、重定向逐跳校验、超时和响应体大小限制。`radar/source`、早餐链接、股票池链接提取、芒格财报链接和虚拟大师文章抓取统一接入；自定义网页在交给 DeepSeek Fetch 前还会执行 `assertPublicHostname`，防止域名解析到内网。
- `src/lib/radarSearch.mjs`: 跟踪大师动态的 DeepSeek Search/Fetch 数据层；Search 查询计划、结果过滤/去重、A/B/C 证据分级、雪球/知乎 WAF 页面识别、10 分钟搜索缓存、30 分钟 Fetch/AI 提炼缓存。
- `src/app/api/radar/feed/route.js`: 每位大师独立返回 Search 结果与 AI 机会线索；Search 失败/空结果回退 RSSHub；按 IP 每分钟 12 次限流；`refresh=1` 额外限制每 IP 5 分钟 2 次，避免绕过缓存反复触发付费搜索/AI。
- `src/components/MasterRadar.js`: 「机会雷达」卡片 + 时间线；显示动作、证据等级、来源站点、原话、机会逻辑、催化剂、风险、周期与置信度。
- `src/lib/tencentQuote.mjs` + `src/app/api/chat/marketData.js`: A 股实时行情在东财 push2 失败时自动回退腾讯行情（`tencentSymbolForSecid` 按 secid 市场位取 `sh/sz/bj` 代码，指数与同号股票不串标的）；东财盘前 `f43=0` 时使用 `f60` 昨收并标记 `isPreviousClose`，客户端对网关 HTML/非 JSON 响应做统一友好降级。
- `src/app/api/supabase/[...path]/route.js`: Supabase Auth/REST 同源代理；浏览器访问 `/api/supabase/*`，服务端固定转发到 `NEXT_PUBLIC_SUPABASE_URL`，并保留原项目存储键以维持既有登录态。
- `src/lib/aiGate.js`: 浏览器本地 BYOK 配置、每位访客 2 次免费体验闸门，以及 localStorage + Cookie 双写额度计数。
- `src/components/AiSettingsModal.js`: API Key / Base URL / 模型设置弹窗；免费额度用尽时提示配置自己的 Key。
- `src/app/api/chat/quoteContext.js`: 解析问题里的公司，生成「最新行情+财务快照」注入 AI
- `src/app/api/chat/route.js`: DeepSeek 代理，调用 quoteContext 注入最新数据
- `src/app/masters/page.js` + `[id]/page.js`: 大师列表页与详情静态页（SEO）

### 环境变量
- `NEXT_PUBLIC_SITE_URL`: 网站基础 URL，用于生成 sitemap 和 robots
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase 项目地址与浏览器公开密钥；浏览器实际请求经 `/api/supabase/*` 同源代理转发
- `DEEPSEEK_SEARCH_API_KEY` / `DEEPSEEK_SEARCH_BASE_URL`: DeepSeek Search/Fetch 可选独立配置；未配置时复用 `DEEPSEEK_API_KEY` 与 `https://api.deepseek.com/v1`
- `RSSHUB_BASE`: 雪球/知乎 RSSHub 实例；仅在 Search 无结果或失败时作为兜底

## 部署流程

1. 代码推送到 Git 仓库
2. 腾讯云 Lighthouse 定时检查 `origin/main`，调用自动部署脚本
3. Docker 构建 Next.js standalone 并重启 `think-tank` 容器
4. `/api/health` 校验运行状态与 `.deploy-commit` 构建标记一致后保留现有 Cloudflare/Nginx 入口
5. 用户通过 Cloudflare 访问网站

## 网络架构

### DNS 解析
- DNS 服务商: Cloudflare
- 域名指向: Cloudflare 的 IP
- Cloudflare 转发到: 腾讯云 Lighthouse（中国香港，源站使用 Cloudflare Origin Certificate）

### CDN 节点
- 全球 300+ 节点
- 国内用户主要通过香港、台湾、日本、新加坡节点访问
- 自动选择最近节点，降低延迟

### 网站访问统计链路（2026-12-17）

```text
访客 → Cloudflare → Nginx（think_tank_combined 日志，CF-Connecting-IP）
    → /var/log/think-tank/access.log（每日轮转，保留 120 天）
    → /usr/local/bin/think-tank-web-stats（cron 每 5 分钟）
    → /var/www/think-tank-stats/index.html
    → /__stats/（HTTP Basic Auth + noindex + no-store）
```

- Nginx `map $http_cf_connecting_ip` 让日志优先记录真实访客 IP，Cloudflare 未提供该头时才回退 `$remote_addr`；日志同时含 Host、`$http_rsc` 与 `$http_next_router_prefetch`，便于只统计页面导航。
- 统计脚本按北京时间聚合最近 90 天日志，统计今日/昨日浏览和访客、近 7/30 日汇总、14 天趋势、30 天每日明细、热门页面（保留 `?tab` 与 `?tool`）、来源、设备、浏览器。
- 过滤规则：只接受站点域名的 GET 200 页面；排除 `/api/`、`/_next/`、静态资源、RSC/预取、隐藏文件、非白名单查询参数、爬虫与非浏览器 UA。访客按 IP + 浏览器类型 + 设备类型按日去重，不存储或展示原始 IP。
- 权限：`/__stats/` 使用 `/etc/nginx/think-tank-stats.htpasswd` Basic Auth，仅 root 可读的明文凭据位于 `/root/.think-tank-stats-credentials`；响应禁止缓存与索引。
- 运维文件归档：`deploy/think-tank-logging.conf`、`deploy/think-tank-web-stats.py`、`deploy/think-tank-logrotate`、`deploy/think-tank-stats.cron`。

## 数据流与缓存

- Cloudflare Cache Rule `Static images and fonts`：头像、二维码、favicon、图片和字体边缘缓存 30 天、浏览器缓存 1 天。
- `_next/static/*`：Nginx 返回 `Cache-Control: public, max-age=31536000, immutable`，Cloudflare 命中后长期缓存。
- HTML 与业务 API 默认不设置长缓存，避免用户数据和实时分析被旧响应覆盖。部署后 HTML 不引用 Vercel Analytics，避免迁出 Vercel 后请求 `/_vercel/insights/script.js` 返回 HTML 导致客户端脚本异常。
- 头像等列表图片使用浏览器原生 `loading="lazy"` 和 `decoding="async"`，首屏只加载视口附近图片，避免一次性请求全部大师头像。
- 联赛、选股池、早餐、行业周期和功能箱子模块使用按需加载；首次进入后保持挂载以保留组件状态，未访问模块不加载代码、不发起后台接口请求。
- 头像统一压缩到最长边 192px，模块背景图使用 JPG/WebP；生产 HAR 首屏请求从 146 降到 47，传输从约 3.3MB 降到约 649KB。

1. 用户请求 → Cloudflare CDN
2. CDN 检查缓存
3. 如有缓存 → 直接返回
4. 如无缓存 → 请求腾讯云 Lighthouse
5. Nginx 将请求转发给 Docker 中的 Next.js
6. 返回结果 → CDN 缓存 → 用户

## 大师实盘联赛数据流（2026-09-15）

```text
AI 收盘任务：master_league_plans（6 位 × 1~3 条 / 日，缺失时回退 LEAGUE_PLANS）
    ↓
GET /api/master-league（按交易日历把计划映射到执行日）
    ↓
东方财富 → 腾讯证券 → 新浪财经（多源日 K）
    ↓
masterLeagueEngine 按真实开盘价执行、收盘价结算
    ↓
账户 / 持仓 / 收益曲线 / 排名 / 决策 / 评论
    ↓
MasterLeague.js 在工作台内展示

同一次服务器 crontab：
runDecisionJob（生成下一交易日计划）
    ↓ decisionsByMaster
runCommentaryJob（按 planDate 生成并落库互评）
    ↓
GET /api/master-league/commentary?date=<策略 decisionDate>&master=<id>
```

- **公共账户数据**：由市场行情实时计算，并通过 `src/lib/masterLeagueDb.js` 同步至 `supabase/master_league.sql` 定义的公共底表；未配置 `SUPABASE_SERVICE_ROLE_KEY` 时只返回测试快照，不持久化。
- **收盘任务顺序**：`src/app/api/cron/master-league-daily/route.js` 先校验最新交易日（节假日跳过），再跑决策，并把刚生成的 `decisionsByMaster` 直接传给评论任务；评论不依赖联赛接口的计划缓存，因此不会把新操作误判为“无操作”。
- **定时时区**：服务器 cron 每小时 `:35` 唤醒 `run-daily-cron.sh`，脚本用 `Asia/Shanghai` 判断 15:35–15:44，避免服务器 UTC/本地时区导致任务错时执行。
- **持有语义**：无标的「持有」只表示不调整仓位；`masterLeagueEngine.mjs` 补充 `holdingNames`（已执行计划取执行日前持仓，待执行计划取最新收盘持仓）。前端据此显示实际股票名或“当前空仓”，不展示无意义的 `targetPct=0`。
- **互评日期**：服务端按策略 `planDate` / `decisionDate` 落库；`MasterLeague.js` 用当前展示策略的日期请求评论，避免次日默认查“今天”时错过前一晚生成的评论。
- **普通用户点赞**：仅保存在浏览器 `localStorage`，键为 `thinktank_master_league_likes_v1`；不新增账号依赖。
- **邀请参赛**：登录用户发布到 `master_league_invites` 公共底表，所有访客都能读取并留存；自定义大师同时通过 `onAddCustomMaster` 写回 `custom-masters-v1`，与大师 PK 共用人物库。
- **管理员审核**：`profiles.is_admin` 控制管理员权限，邀请详情页对管理员展示邀请人、发布时间、提示词与 Skill；普通用户只能删除自己的邀请，管理员删除他人邀请时先写 `master_league_invite_blocks` 黑名单再删除数据，防止对方换浏览器重新发布。
- **邀请降级**：`src/lib/leagueInvitePolicy.mjs` 把底表缺失（`PGRST205` / `42P01`）、缺字段（`42703`）、RLS 拒绝（`42501`）分类；缺表时联赛页静默显示官方大师，缺 `is_admin` 时按普通用户处理。
- **加载动效**：`MasterLeague.js` 初次拉取公开赛数据时渲染两颗 CSS 3D 骰子（六个面 + 透视旋转），右上角读取胶囊使用迷你骰子图标；masthead 刷新按钮保持 lucide `RefreshCw`，刷新中仅旋转该图标，不复用骰子；正文只显示同步提示，`prefers-reduced-motion` 下关闭骰子动画。
- **当前边界**：AI 决策、幂等计划落库、收盘评论任务已上线；进程内成本台账持久化、公共点赞总数和历史赛季归档仍待建设。

## 功能箱导航（2026-09-11）

- `src/components/ToolboxTabs.js`：渲染六个 Tab，不再显示“功能箱”标题与说明；使用 `role=tablist/tab/tabpanel` 保持键盘与读屏语义；Tab 顺序和默认值来自 `src/lib/toolboxTabs.mjs`。
- 收纳模块：`fundamental`（鱼大基础面研究，第一且默认）、`munger`（芒格财报）、`zen`（缠中说禅）、`naval`（纳瓦尔知识学堂）、`strategy-gallery`（选股策略大赏）、`supply-chain`（供应链瓶颈分析）。
- 桌面端上证指数脱水位于行业周期分析与功能箱之间，H5 默认归入市场观察。
- 桌面 Tab 采用图标与模块名胶囊，移动端采用可横滑的文字标签和活动下划线。
- 功能箱桌面内容轨道统一为 1180px：页面标题、Tab 胶囊和六个模块主体共用同一左边界；功能箱标题与模块主标题统一使用 `line-height: 1.08`。
- URL：`?tab=toolbox&tool=<module>`；旧链接 `?tab=munger|zen|naval|fundamental|strategy-gallery` 自动进入功能箱并选中对应模块。
- 本地记忆：`thinktank_toolbox_tab` 保存用户最后一次选择的 Tab。
- 挂载策略：六个模块组件保持常驻，仅用 `.ws-hidden` 隐藏非当前面板，避免切换时丢失组件内状态。

## 上证指数脱水数据流（2026-11-20）

```text
用户选择区间 / 行业 / 个股
    ↓
POST /api/index-dewater
    ├─ 沪市样本：东财分页优先 → 新浪沪市 A 股榜单 + 行业板块降级，进程缓存 10 分钟
    ├─ 上证指数日线：东财 → 腾讯证券 → 新浪财经，进程缓存 10 分钟
    ├─ 东财行业字段：按申万一级名称归组
    └─ 被剔除股票前复权日线：14 并发拉取，进程缓存 10 分钟
    ↓
resolveSelection
    ├─ 行业 + 个股合并
    ├─ 代码去重
    ├─ 上证样本资格校验
    └─ 非样本 / 历史不足分组
    ↓
computeDewaterAttribution
    ├─ 点位贡献：区间首日官方点位 × 当前权重 × 个股区间收益
    ├─ 同除数剩余点位：官方收盘点位 ×（1 - 剔除股票当前指数权重）
    ├─ 图表终值：以同除数剩余点位为终点重新锚定独立脱水收益序列
    └─ 独立脱水指数：区间首日归一，倒推剩余股票日收益并复利
    ↓
前端卡片 + 指数对比走势图 + 全球主要指数涨幅对比 + 涨跌家数大盘 + 剔除明细 + 侧边条件浮层
```

- 页面：`src/components/IndexDewater.js`，样式在同名 CSS Module；URL 为 `?tab=index-dewater`。
- 入口：桌面左侧排在「行业周期分析」之后、「功能箱」之前，手机在市场观察或常用中打开。
- 指数对比固定使用近一年区间；顶部当前点位取结束日收盘。全球主要指数对比自带日期筛选，大盘时间组件只控制涨跌家数统计，均不触发脱水报告重算。
- 动态两卡：官方指数、当前筛选方案同除数剩余点位；卡片标题随行业/个股组合实时变化，点位差直接用点数表达。
- 图表对齐：独立脱水收益序列以截止日同除数剩余点位为终点重新锚定，保证图末值、顶部点位和当前方案剩余点位完全一致。
- 指标口径：卡片大数字展示“同除数剩余点位”，卡片小字展示“独立区间收益”；页面不展示点位贡献榜。
- 归一化：行业列表按当前快照动态统计；默认八个行业组映射到东财细分行业字段，自定义行业可选全部细分类。
- 去重：同一股票同时命中行业和个股时只计一次，结果保留 `industry/stock` 来源并统计去重次数。
- 缓存：服务端行情/日线 10 分钟；浏览器结果使用 `index-dewater-v5` 作用域并校验 `schemaVersion=5`，避免旧版卡片结构导致字段错配；行业/个股条件保存在 `thinktank_index_dewater_state_v2`；区间不跨刷新恢复，每次首次打开固定默认近一年。
- 数据质量：V1 不伪造历史成分股或历史股本。权重使用东财 f21 流通市值并与指数 f117 对齐，禁止用 f20 总市值把 A+H 公司的 H 股带入；数据来源保留在顶部入口，不再占用整块页面。
- 多源降级：东财 push2 空响应时，样本自动切新浪 `sh_a` 与行业板块；指数/个股日线按东财 → 腾讯 → 新浪依次尝试。新浪样本模式会在 `dataQuality.notes` 和 `sources` 中明确标注。
- 错误降级：所有数据源同时不可用才返回 503；自定义日期、剔除数量超限等参数错误返回 400；单只个股历史失败不阻断报告，计入 `missingHistoryCount`。
- 涨跌家数快照：`src/data/marketBreadthHistory.json` 由 `scripts/build-market-breadth.mjs` 拉取沪深北 A 股近 320 根日线聚合生成；构建脚本会将当天实时全 A 股涨跌家数合并进快照。
- 实时补日：`POST /api/market-breadth` 对沪深北全 A 股实时列表缓存 2 分钟，结合腾讯上证指数实时行情覆盖当天；即使日 K 当天尚未落库，也不会继续显示上一交易日。
- 脱水实时补日：`fetchIndexKline` 和 `fetchStockBarsMap` 会用腾讯实时行情替换同日日线或追加当天日线，保证盘中顶部点位、卡片截止日和图表末端一致。
- 前端以竖向柱状图与阈值卡同行展示，今日详情压缩为摘要行。
- 自动化：`scripts/index-dewater.test.mjs` 覆盖脱水计算；`scripts/global-indices.test.mjs` 覆盖全球指数区间、归一化、抽样与多源降级；`scripts/market-breadth.test.mjs` 覆盖阈值、分布桶与排名。

### 全球主要指数对比（2026-12-20）

```text
用户选择今年来 / 近6个月 / 近1年 / 近3年 / 近5年 / 自定义日期
    ↓
POST /api/global-indices
    ├─ 东方财富全球指数日线（11 个指数，10 分钟进程缓存）
    ├─ A 股 / 港股 / 美股 / 英国富时100 / 德国DAX 失败时降级腾讯证券日线
    ├─ 腾讯备用入口：proxy.finance.qq.com/newfqkline → web.ifzq.gtimg.cn/kline
    ├─ 基准日 = 开始日期当日或之前最近交易日
    └─ 区间涨幅 = 截止日收盘 / 基准日收盘 - 1
    ↓
GlobalIndicesCompare
    ├─ 顶部摘要：领涨指数、上证指数、纳斯达克、覆盖样本
    ├─ 多线归一化走势：起点统一 0%，最多 220 个抽样点，悬停查看各指数涨幅
    ├─ 区间涨幅排行：点击指数显隐对应走势线，单项失败不阻断其他指数
    └─ 浏览器缓存 global-indices-v1（最长 30 分钟）
```

- 页面组件：`src/components/GlobalIndicesCompare.js`，样式在同名 CSS Module；位于脱水走势图与涨跌家数大盘之间。
- 时间筛选与脱水报告、大盘完全独立：切换全球指数日期不触发 `/api/index-dewater` 或 `/api/market-breadth`。
- 口径：价格指数不含现金分红，涨跌幅按各市场本币；跨市场交易日按自然日合并，休市市场沿用最近收盘。
- 接口字段：`range`、`asOf`、`indices[]`、`unavailable[]`、`chart{dates,series}`、`dataQuality`；单指数失败进入 `unavailable`，全部失败返回 503。
- 降级边界：腾讯历史行情代码覆盖 `sh000001`、`sz399001`、`hkHSI`、`us.IXIC`、`us.INX`、`us.DJI`、`ukUKX`、`ftDAX30`；日经225、法国CAC40、韩国KOSPI 当前仅由东方财富提供，源不可用时页面显示“本期暂缺行情”，不会把缺失指数画成 0%。
- 当前验证环境（2026-12-20）：东财 `push2his` 与腾讯主域名临时受限时，备用入口返回 8 个指数并明确列出 3 个暂缺指数；浏览器无错误，数据源标注为腾讯证券。

## 芒格财报侦查诊断数据流（2026-09-16）

```text
/api/munger 解析链接/附件文本
    ↓ 并行
┌──────────────────────────────┬────────────────────────────────┐
│ buildEarningsDataCard        │ buildAStockForensicEvidence    │
│ 行情 / 财务历史 / 预期 / 研报 │ 三表 / 主要指标 / 年报附注    │
└──────────────────────────────┴────────────────────────────────┘
    ↓
证据包 + Skill 规则注入 LLM
    ↓
芒格正文 + 结构化 diagnosis + followUps
    ↓
MungerFinance → FinancialDiagnosisChecklist
  ├─ 芒格回答区
  ├─ 独立「本期核心结论」区（核心矛盾 / 主要风险 / 重点线索）
  ├─ 五列侦查清单（问题 / 证据 / 判断 / 核查路径）
  ├─ 单条继续追问 + 3 个继续调查问题
  ├─ 数据缺口
  └─ 系统数据核验与来源（折叠）
```

- `src/app/api/chat/financialForensics.js`：A 股财报侦查数据层。并行拉取东财 `RPT_F10_FINANCE_GBALANCE`、`RPT_F10_FINANCE_GINCOME`、`RPT_F10_FINANCE_GCASHFLOW`、主要指标和最新年报/审计报告，生成结构化 seed 与附注证据包。构建 seed 前先从报告文本识别年报/半年报/一季报/三季报，并选择同口径历史序列做边际比较。
- `src/lib/pdfText.js`：PDF 文本抽取与受限页范围解析。用户上传的 PDF 仍走全文；自动获取的年报只解析前 12 页 + 后 68%，覆盖审计意见与财报附注，避免整份年报解析拖慢请求。
- `src/components/FinancialDiagnosisChecklist.js`：独立的一页纸诊断模块。公司画像只保留短标签，三类核心结论独立成区；桌面渲染五列表格，移动端切换为卡片；状态胶囊单独一行；每条支持证据详情展开、单条定向追问和数据缺口提示。表格去掉外框和优先级左侧竖线，使用图标、提亮色块和状态色做层级。状态、优先级、来源和 `⚪ 数据不足` 均由后端结构控制，不靠模型返回 emoji。
- `diagnosis` 结构升级为 `coreContradiction/mainRisk/keyLead + rows[question,evidence[],judgment,nextCheck{what,lookAt,judge},status,source]`；归一化层同时兼容旧版 `metric/current/trend/finding/next`，避免历史本地结果失效。
- `TermAddModal` 是全局右键入口：选中文字后可向纳瓦尔提问或添加词条；全局纳瓦尔 `AskDrawer` 直接挂载在页面根层，避免被隐藏 Tab 的 `display:none` 祖先影响，浮层内容仍受同一右键菜单管理。
- `financialForensics.js` 为 15 类结构化 seed 维护“侦查问题 + 三步核查”模板；AI 输出不足时，由确定性 seed 生成同结构清单，问题、证据和核查路径不依赖模型自由发挥。
- `financialForensics.js` 对现金流等指标增加边际变化分类：首次转负/显著恶化进入 P0，明显改善进入 P1 并生成“为什么改善、能否持续”的问题，持续无变化的旧问题降为背景风险。
- 芒格提示词要求先判断边际变化再排优先级，再基于诊断结果写正文；`diagnosis.rows` 只允许引用三表、年报附注、审计报告或明确的数据不足，并要求 P0 只留给首次出现/显著恶化/资金安全问题、总数 6-10 条、下一步固定三段式。
- 年报/审计报告原始来源优先使用东方财富公告正文接口 `np-anotice-stock.eastmoney.com` / `np-cnotice-stock.eastmoney.com`；附注命中失败时降级为结构化三表 + 数据不足，不编造数字。
- 数据缓存：三表 12 小时、年报/附注证据 7 天、公告列表 24 小时；单次证据包外层超时 22 秒，失败静默降级。
- `withTimeout()` 现在会在 Promise 完成后清理定时器，避免服务端进程因超时定时器悬挂 20 秒以上。
- 当前 A 股优先；港股、美股证据链未接入，仍使用原有系统数据核验并明确边界。

## 微信小程序「大师吵股」架构（2026-11-24）

```text
微信小程序（原生 WXML/WXSS/JS）
    ├─ wx.login() → POST /api/mini/session
    └─ Authorization: Bearer <2 小时短期令牌>
              ↓
Next.js https://yieldglide.com
    ├─ jscode2session 换取 OpenID
    ├─ HMAC 签发/校验会话令牌
    ├─ /api/mini/debate | reading | research
    ├─ 工具白名单 → 字段校验 → 公开数据/AI → 输出安全检查
    └─ 统一结构化结果返回小程序
              ↓
wx.setStorageSync（研究/圆桌/资讯最多 30 条，仅本机）
```

- `miniprogram/`：原生小程序源码，不依赖 Taro/uni-app。
- `miniprogram/pages/home/index`：自定义导航栏的白色品牌封面首页，顶部展示上证指数脱水核心数据卡，双列展示六个带 SVG 图标的研究工具快捷入口；记录与隐私作为底部必要辅助入口。
- `miniprogram/pages/dewater-detail/index`：脱水核心数据详情页，展示官方与脱水指数双线走势、区间收益、点位差、剔除对象和口径说明。
- `src/app/api/mini/dewater-card/route.js`：首页脱水数据卡接口，复用确定性脱水计算并做 5 分钟内存缓存。
- `miniprogram/pages/analysis/index`：六工具统一研究工作台，按工具切换动态表单和结果展示。
- `miniprogram/data/researchTools.js`：六种工具的前端元数据。
- `src/app/api/mini/session/route.js`：接收 `wx.login()` code，调用微信 `jscode2session`，签发 2 小时 HMAC Bearer Token。
- `miniprogram/utils/api.js`：直连 `https://yieldglide.com`，本地缓存短期令牌，遇到 401 自动重新登录一次。
- `src/lib/miniResearch.js`：研究工具白名单、字段校验、统一提示词、结果归一化和数据安全检查。
- `src/app/api/mini/research/route.js`：六种研究接口分发：
  - `news` → AI 新闻事件穿透
  - `industry` → 公开行情/财务 + AI 行业周期
  - `dewater` → `buildIndexDewaterReport` 确定性计算，不调用 AI
  - `fundamental` → 公开行情/财务 + AI 基本面框架
  - `supply` → `stockChoke` 六步框架 + AI + 移动端归一化
  - `munger` → 财报文本/HTML/PDF + AI 芒格框架
- `src/app/api/mini/debate/route.js` 与 `reading/route.js`：保留原有财经圆桌和资讯卡片接口。
- 安全：会话令牌覆盖 OpenID 与过期时间，任何缺失、过期或篡改均拒绝；旧时间戳 HMAC 仅保留服务端兼容，不再由小程序调用。
- 微信配置：`https://yieldglide.com` 必须加入小程序 `request` 合法域名；服务器保存 `MINI_APPID`、`MINI_APPSECRET`、`MINI_PROXY_SECRET`。
- 运行依赖：不再初始化 `wx.cloud`，云开发不承载登录或研究请求。
- 输出安全：交易指令、目标价、止损止盈、收益预测等命中后拒绝展示；AI 首次输出不合格时研究接口会重写一次。
- 隐私：OpenID 仅用于哈希后的进程内限流；正文不写业务数据库；历史记录只在设备本地。
- 类目风险：新增公司、行业、指数和财报分析后，不再等同于旧版纯财经通识小程序；微信后台类目、主体资质和隐私指引必须在提审前重新确认。

## 股票池、联赛持仓历史与基础面历史（2026-09-21）

### 股票池宽表

- `StockPools.js` 根据列定义生成固定 `colgroup` 宽度、冻结偏移和表格总宽；冻结列使用 `position: sticky`，仅保留表格底部横向滚动容器；表格 `border-collapse: separate`，避免 collapse 布局导致 Windows/Chrome 粘性列失效。
- 股票池行情缓存以服务端 `meta.cacheUntilMs` 为准：盘中 60 秒、收盘后到下一开盘；前端在到期和页面恢复可见时自动刷新。本地缓存键使用 `thinktank_pool_cache_v3`，并显示实际行情更新时间。
- `estimateTextWidth` 按中日韩全角字符、数字、字母和标点分别估算宽度；`adaptiveColumnWidth` 对表头与真实数据取最大值，再叠加排序箭头、单元格内边距和冗余，表头总冗余额外增加 6px。股票名称、机构评级、价位等列会随当前池内容自动变化。
- 冻结数量存于 `thinktank_pool_freeze_cols`，限制 0-5 列；单股移除由 `stockPoolUi.mjs#removeSymbolFromPool` 处理，组件随后调用 Supabase `upsertPoolServer` 覆盖 `symbols`，本地 `thinktank_user_pools` 由既有 effect 持久化。
- 移除股票时同步删除 `thinktank_costs` 中该池、该代码的成本，避免后续重新加入时继承旧成本。

### 大师联赛

- `masterLeagueEngine.mjs#buildPositionHistory` 仅依赖成交记录和最新持仓，按股票重建买入均价、已实现收益、未实现收益和最后一次完整清仓信息。`settleMasterLeague` 将结果挂到每个账户的 `positionHistory`。
- 现金不足导致实际成交 0 股时，`applyTrade` 返回 `blocked: true`；决策状态落为 `skipped`，避免“已执行 0 股”的前端展示。
- `settleMasterLeague` 对同一执行日的计划按“卖出/减仓 → 买入/加仓 → 持有”排序，卖出回笼资金可以在同一开盘批次内供后续买入使用；生成阶段的资金约束仍作为第一道防线。
- `MasterLeague.js` 详情页使用「持仓与变动 / 投资策略历史」两个 Tab；`masterGrid` 改为单列堆叠，收益曲线独占第一行，整个持仓面板（含页签）在曲线下方占满后续整行。持仓 Tab 以 `positionHistory` 为统一数据源合并当前与历史记录，表格标题为「持仓记录」，状态列只映射为「持仓中 / 已清仓」。待执行计划仍在决策数组中，但明确标注“尚未计入当前持仓”，与真实成交状态分离。
- 详情页 Tab 复用功能箱胶囊视觉；`StrategyMasterTabs` 通过头像点击命中检测进入详情，`StrategyBoard` 与 `RandomCommentFeed` 的头像使用 `onOpenMaster` 按钮进入同一详情视图。
- 联赛大师资料以 `LEAGUE_MASTERS` 为单一数据源；详情页姓名字段旁渲染 `era` 年代/国籍标签，不再重复显示“参赛者档案”行；详情正文读取 `biography`，智能体读取精简 `intro`。三位新头像统一上传到 `public/头像` 并由 `sync-avatars.mjs` 同步到 `public/avatars`。
- 详情页 `performanceGrid` 将收益曲线和四项收益指标放在同一卡片中，桌面使用 `1.55fr / 0.75fr` 左右分栏，曲线 SVG 高度固定 190px；`max-width: 980px` 时改为单列，收益指标仍保持 2×2。
- `pagination.mjs#paginateItems` 为通用分页纯函数：验证页码越界夹取、总数、总页数和当前区间。`MasterLeague.js` 使用每页 10 条渲染投资策略历史。
- 投资策略历史按决策展示显式状态标签：`pending → 待执行`、`executed → 已执行`、`skipped → 未执行`；执行日期与未执行原因始终可见。只有产生真实成交的标的才会进入 `positionHistory` 和「持仓记录」。
- 公共底表的账户 `master` JSON 会保留 `positionHistory`；数据库降级读取时即使没有逐笔 `trades`，也能继续展示已保存的清仓记录。

### 鱼大基础面历史

- `fundamentalHistory.mjs` 提供历史归一化、追加、时间排序和按股票分组供筛选项使用；数据只存浏览器 `thinktank_crocodile_fundamental_history_v1`，最多 30 条。每次查询生成一条独立记录，同一股票重复查询会保留多条。
- `CrocodileFundamental.js` 完成研究后同时写入最近状态和股票历史；点击历史记录直接恢复 `result / symbol / note`，不重复调用 AI。历史 UI 为「股票筛选下拉框 + 单层查询记录列表」，不再渲染股票分组卡片，因此每次查询只对应一条可见记录。
- `CrocodileFundamental.js` 加载态复用 `Dice3D`（6 面、`spinning`），CSS `.fnd-loading` 使用 `min-height: 420px`、`align-items: center`、`justify-content: center` 和居中文本。
- 基础面 `findRecentFundamentalHistory` 在每次发起研究前检查本地历史：同一股票 7 天内已有查询结果时，直接恢复该条历史记录并高亮，不消耗免费次数、不调用 `/api/fundamental`。

## 本地查询缓存规则（2026-09-21）

- `browserCache.mjs` 统一提供 `stableHash`、`readJsonCache`、`writeJsonCache`、`marketAwareTtlMs` 和 `researchCacheTtlMs`。缓存键带统一前缀与内容哈希，避免不同模块互相覆盖。
- 行情类：盘中缓存 5 分钟；盘前缓存到当日 09:15；收盘后与周末缓存到下一个工作日 09:15。已接入 `/api/context`、股票联想搜索、行业周期分析和大师联赛公开赛数据（联赛额外封顶 30 分钟，避免收盘任务生成后长时间看不到新计划）。
- 研究/分析类：财报链接结果按“链接 + 补充说明”缓存 7 天；基础面研究同股票 7 天内直接复用历史结果；供应链瓶颈报告按“产业链 + 市场 + 补充关注”缓存 1 天；缠论分析按问题缓存到行情窗口结束；早餐新闻、纳瓦尔期数、选股池评级/区间数据保留既有专用缓存。
- 不缓存：登录态、免费额度、分享状态、用户池写入、邀请/删除等账户与写操作；实时快讯和雷达源仍按各自时效请求，避免把新闻流错误地长期缓存。


## 选股策略大赏（2026-09-26）

- 预置数据：`src/data/strategyGallery.js` 收录 18 条方法型策略，站点不展示“名单股票池”栏目；保留答主、赞数、问题浏览量、原始链接、可执行要点和风险备注。`src/data/strategyDetails.js` 从源汇编提取 119 条详细拆解，按核心逻辑、执行步骤、买卖条件、止损、案例和时效限制分节展示；2 条神回复与 1 条纯观点回答不进入正式榜单。
- 页面：`src/components/StrategyGallery.js` + `StrategyGallery.module.css`，提供热度/最近添加/标题排序、三类筛选、关键词搜索、策略详情抽屉和用户添加流程；作为功能箱第五个 Tab，入口为 `?tab=toolbox&tool=strategy-gallery`。
- 用户策略：`thinktank_strategy_gallery_user_v1` 仅存当前浏览器 localStorage，最多 100 条，不写入公共数据库，删除也在本机完成。
- 提取接口：`POST /api/strategy-extract`。链接必须先通过 http(s)、内网/本机地址和 DNS 校验；抓取最多 4 次跳转、1.5MB 页面、12 秒超时，并限制正文长度，避免 SSRF、超时和大页面拖垮服务。
- 提取降级：公开链接抓取失败时，用户可粘贴正文继续；无正文或正文过短会返回 422，不伪造策略。AI 只允许引用给定页面/粘贴正文，输出再次归一化并限制字段长度。
- 成本与安全：提取复用 `generateJson` 与 BYOK/免费额度/按 IP 限流；用户 Key 不落库。AI 结构化数据固定保留用户输入链接，用户可在保存前编辑核对。
- 自动化测试：`scripts/strategy-extraction.test.mjs` 覆盖 HTML 清洗、私网地址拦截、字段归一化和 18 条预置数据完整性；请求命令 `npm test`。

## 供应链瓶颈分析（2026-10-09）

```text
用户输入产业链 / 市场范围 / 补充关注
    ↓
 /api/stock-choke
    ├─ 东方财富行业/概念板块搜索 + 板块行情快照
    ├─ buildStockChokeMessages（Skill v3.2.1 + Serenity 六步法 + 七条排除规则）
    └─ generateJson → normalizeStockChokeResult
    ↓
候选公司名称/代码解析 → getQuote 回填价格/PE/PB/市值
    ↓
供应链地图 + 卡点排序 + 候选信号卡 + 多空确认 + 验证日历
```

- 页面：`src/components/SupplyChainBottleneck.js` + `SupplyChainBottleneck.module.css`，功能箱第六个 Tab，URL 为 `?tab=toolbox&tool=supply-chain`。
- 说明层：页内直接展示 Skill 原仓库、版本与许可证，Serenity 的人物/理论简介，以及六步框架和七条排除规则。
- 提示词与归一化：`src/lib/stockChoke.js`，基于 `fadewalk/serenity-stock-choke` v3.2.1（MIT）改写；强制区分快照、公开已知信息与待核验证据，候选公司最多 6 家。
- 接口：`POST /api/stock-choke`，按 IP 每分钟 8 次限流，未配置用户 Key 时按 IP 每日 20 次免费总量兜底；支持 `auto / CN / HK / US / global`。
- 数据：板块名支持 CPO/光模块、AI 算力链、电力等别名拆分重试；候选公司通过东方财富搜索解析后调用统一行情层 `getQuote`，A 股还可在东财失败时回退腾讯。板块与候选行情失败不阻断报告，只标注“行情未回填”。
- 合规：只输出研究观察与验证路径，不提供买入/卖出、目标价或收益承诺；小盘股波动、流动性与供应链消息真伪必须显著提示。
- 降级：无板块行情时报告继续生成并列入数据缺口；AI 未返回有效 JSON 时返回 502；上游超时返回 504。
- 自动化：`scripts/stock-choke.test.mjs` 覆盖 Skill/Serenity 六步提示词、七条排除规则、JSON Schema 和结果归一化；`scripts/toolbox-tabs.test.mjs` 覆盖第六个 Tab 白名单。

## 分析结果分享链接（2026-09-26 上线，2026-10-13 下线入口）

```text
大师PK / 巴菲特早餐 / 芒格财报结果
    ↓ 前端序列化为类型化快照
POST /api/share-results
    ↓ 递归移除敏感字段 + 类型/大小校验
Supabase share_results（service_role 写入）
    ↓ 随机 24 位不可枚举 ID
/share/[id]（服务端读取，公开只读）
    ↓
大师PK原发言 / 早餐原步骤 / 财报原诊断
```

- `src/lib/shareResults.mjs`：类型白名单、递归脱敏、大小限制、三类结果快照构建函数和纯函数测试入口。
- `src/app/api/share-results/route.js`：生成分享链接；按 IP 每小时 30 次限流，错误区分参数错误、服务未初始化和数据库异常。
- `src/lib/shareResultsDb.js`：生产使用 `SUPABASE_SERVICE_ROLE_KEY` 读写 `share_results`；本地开发使用进程内 Map，避免本机网络不可达时阻塞，不用于生产持久化。
- `src/app/share/[id]/page.js`：公开动态只读页；服务端按随机 ID 查询，设置 `noindex`，不要求登录。
- 分享入口（`ShareResultButton`、`ShareLinkActions`、`ShareInvite`）已于 2026-10-13 全部移除；只读快照页与生成接口保留，历史链接仍可访问，但前端不再提供结果快照生成或二次分享入口。
- `supabase/share_results.sql` / `supabase/schema.sql`：创建 `share_results`，RLS 开启但不向 anon/authenticated 授权；仅 service_role 有 select/insert 权限，避免通过公开 anon key 枚举分享数据。
- 分享链接是不可变快照：原分析重新生成不会回写旧链接；当前不做撤回、过期、浏览计数和跨设备管理。

## 会员关闭时的 AI 免费体验闸门

```text
用户发起 AI 请求
    ↓
ensureAiReady()
    ├─ 已配置用户 Key → 放行，不消耗免费次数
    ├─ 仍有免费次数 → 放行
    ├─ 符合条件的手机访客基础次数用尽且未获奖 → 邀请面板或 AI 设置
    └─ 其他额度用尽 → 打开 AI 设置
    ↓
consumeFree()
    ├─ localStorage: thinktank_free_quota
    └─ Cookie: thinktank_free_quota（取较大值，防刷新重置）
```

- `FREE_LIMIT = 2`：未配置 Key 的访客有 2 次基础额度，用完后按上述 H5 邀请与设置路径处理。
- 用户 Key 只保存在浏览器本地，随请求传给服务端即用即弃，不写数据库。
- 服务端 `guardFreeDaily()` 的按 IP 每日免费总量仍是独立的防滥用兜底，不替代前端每位访客额度。
- **会员模式优先级更高**：`MembershipProvider` 通过 `setMembershipGate()` 注册闸门后，`ensureAiReady()` 优先执行该闸门，`consumeFree()` 直接放行，由服务端 `withMembershipRoute` 统一核验年度权益或浏览器次数。

## 合规模式架构（2026-12-17）

```text
COMPLIANCE_MODE
    ↓（服务端环境变量，默认 0）
RootLayout（dynamic，读取 isComplianceModeEnabled）
    ├─ generateMetadata / JSON-LD / sitemap 切换
    ├─ ComplianceModeProvider（客户端布尔值）
    │    ├─ SidebarNav / MobileShell / FeatureHall / ToolboxTabs 过滤入口
    │    ├─ page.js 渲染原组件：大师PK / BreakfastRoundtable / CrocodileFundamental / SupplyChainBottleneck
    │    └─ MungerFinance / NavalAcademy / StockPools / IndustryCycleAnalysis 使用合规边界
    └─ API 路由直接读取环境变量：合规分支 + 输入拦截 + 输出过滤
```

- 共享策略：`src/lib/compliancePolicy.mjs` 定义安全 Tab/工具箱白名单、`detectDirectAdviceRequest`（允许公司/代码研究，拦截买卖、目标价、仓位、收益预测、推荐）、`hasActionableInvestmentAdvice`（输出兜底）、`COMPLIANCE_AI_RULES` 和固定拒绝文案。
- 合规导航：`ask` 大师PK、`pools` 我的自选股、`breakfast` 巴菲特的早餐、`industry-cycle` 行业周期分析、`index-dewater` 上证指数脱水、`toolbox` 功能箱。功能箱保留 `fundamental`、`munger`、`naval`、`supply-chain` 四个 Tab；`zen`、`strategy-gallery` 不挂载。
- 原交互保留：大师PK 使用原左侧大师选择、主持人/嘉宾逐条发言、追问和举手提问；巴菲特的早餐使用原 `BreakfastRoundtable`（新闻列表、圆桌、快速/深度、逐步展开）；基础面研究复用 `CrocodileFundamental`（历史、图表、追问），供应链复用 `SupplyChainBottleneck`（六步框架、结构地图、反证、核验节点）。合规模式通过组件内 `useComplianceMode()` 切换文案、隐藏评分/买卖价/候选卡。
- 提示词与输出字段：
  - `/api/chat` 注入 `COMPLIANCE_AI_RULES`；`/api/prompts` 的 `buildOpeningOnlyPrompt`、`buildOneSpeechPrompt`、`buildClosingOnlyPrompt`、`buildVerdictOnlyPrompt`、`buildFollowUpPrompt`、`buildChatPrompt`、`buildReplyPrompt` 在合规模式使用研究型 JSON 字段，不再输出 `stance`、`bullCount`、`bearCount`、`valuationNote`、`trapWarning`。
  - `/api/breakfast` 使用 `COMPLIANCE_FRAMEWORK_STEPS` 与合规 prompt builders，过滤 `opportunities`、`action`、`pool` 等荐股字段。
  - `/api/fundamental` 在合规模式走 `handleComplianceResearch`/`handleComplianceFollowup`：读取真实行情/财务快照与图表，输出 8 节事实研究报告 + 研究纪要 JSON，不含选股评分、买卖价、目标价；不引用券商评级分布或目标价。
  - `/api/stock-choke` 在合规模式使用 `buildComplianceStockChokeMessages` / `normalizeComplianceStockChokeResult`：只输出产业链地图、卡点假设、支持线索、反证、核验节点与数据缺口；`candidates` 强制清空，检测到具体公司/股票代码/交易建议时返回 422 拦截。
  - `/api/explain`、`/api/context`、`/api/match-masters` 为大师PK继续提供解释、快照与选角；`/api/industry-cycle` 强制中性；`/api/munger`、`/api/naval/ask` 使用中性身份。
- 隐藏四模块：大师实盘联赛、缠中说禅、选股策略大赏、跟踪大师动态的前端入口不渲染；源码和完整版逻辑保留，`COMPLIANCE_MODE=0` 恢复；`/api/zen`、`/api/strategy-extract`、`/api/master-league*` 等仍返回 403，雷达 `analyze` 自动关闭，联赛 cron 返回 skipped。
- 响应式实现：`page.js` 在大师PK tab 给主区加 `app-main-chat`，合规移动端与完整版共用整页滚动和安全区；`ComplianceBanner` 通过 `complianceBannerDesc` / `complianceBannerDescMobile` 在桌面与移动端切换文案；基础面团队卡片在大屏/小屏均使用短名 + 角色。
- 运行时切换：根布局和元数据为动态渲染，服务端 API 每次请求读取环境变量；同一构建重启容器修改 `COMPLIANCE_MODE` 即可切换。
- SEO 与分享：合规模式 metadata、JSON-LD、sitemap 只保留安全研究能力；`/share/<id>` 返回不合规模式不可用提示并设置 noindex。
- 小程序边界：`src/app/api/mini/*` 使用独立投教安全策略，不随 Web 开关变更。

## 会员与支付架构（2026-12-25）

- 根布局读取 `MEMBERSHIP_ENABLED`，未设置时跟随合规开关。关闭后保留旧模式。无论开关如何，布局和结果都不再挂载赞助组件。保留旧订单接口与资源，独立于会员。
- `MembershipProvider` 从 `GET /api/membership/status` 获取套餐、可用支付渠道、体验剩余次数和已登录用户的权益及订单。浏览器用随机 HttpOnly Cookie `tt_trial` 标记一年。数据库仅存访客与研究轮次摘要。清除或禁用 Cookie、换浏览器会影响识别，无法限制到自然人。
- `withMembershipRoute` 统一处理 AI 研究。有效年会员每次扣 10 内部积分，使用自带 Key 或每日首次纳瓦尔问答免扣。未登录、非会员和过期账号走同一浏览器的 `membership_trial`。服务端按功能、轮次与输入摘要去重，圆桌和早餐多步共享标识。行锁保证并发最后一次只放行一个新轮次。首次扣次请求失败时退回，流式解释和大师构建主动报告失败时调用退回函数。试用响应头为 `X-Trial-Remaining`，会员 JSON 响应含 points，流式使用 `X-Member-Balance`。IP 日限额用于免费请求，分钟频控仍适用。
- 免费耗尽返回 402 TRIAL_EXHAUSTED，年会员次数耗尽返回 402 INSUFFICIENT_POINTS，试用存储不可用返回 503。缓存命中与旧快照不扣次。分享和小程序接口不接入本次变更。
- 人工开通使用 `POST /api/membership/codes`。正式模式以 Supabase 验证身份和服务端 `MEMBERSHIP_ADMIN_IDS` 判断 list / issue / revoke 权限，测试模式仅 test:admin 管理本地数据。状态接口只返回 manualCodes 和 codeAdmin 标志，不下发名单。未登录 401、越权 403、未开启 404、格式错误 400、无效或重复 409、存储异常 503。
- 登录后状态接口返回 paymentImages，付款与加好友分步展示，截图仅在微信发送。issue 无需目标账号，list 可按 suffix 过滤。兑换码为 96 位随机数，去除分隔符后以 SHA-256 存储摘要及末四位。membership_codes 保存签发及撤销人、目标 UUID、签发和使用时间。RPC membership_code_action 只授权 service_role，迁移删除旧签名与待兑唯一索引，签发新码时 recipient 为空。兑换时以行锁保证首次领取唯一，写入 recipient。旧绑定码仍验证原领取人并在同一事务调用 membership_complete_order 写入 manual 订单、流水及权益。paid_at 使用人工确认时间，used 是兑换时间，provider_trade_no 是内部记录 ID。测试存储复用本地文件锁和订单逻辑。
- `MembershipModal` 展示权益。RootLayout 在正式会员关闭时读取 MEMBERSHIP_PREVIEW，通过 ComplianceModeProvider 单独控制入口、方案和邮箱登录。预览使用 AuthProvider 登录状态，不拉取会员账户，不启用会员计费。正式渠道仍区分快捷登录和下单登录，快捷入口清除待下单标志。正式模式展示权益、开通续费和本人最近订单。邮箱注册弹窗与工作区并列，避免被会员面板遮盖。购买时 `POST /api/membership/orders` 必须验证 Supabase 身份，无账号 401，支付未配置 503。仅本地测试模式支持模拟身份及支付。会员中心按订单 ID 轮询，服务端校验归属。
- `supabase/membership.sql` 可从已有邀请表升级。订单保存账号、订单号、金额（分）、渠道、状态、渠道流水号、付款时间。回调校验渠道签名、商户或应用、订单与金额。事务锁定订单与账户，更新 paid、写流水、从当前有效期或现在顺延 365 天。渠道交易号唯一。关键函数撤销公开角色执行权限。注册触发函数对 supabase_auth_admin 授权，匿名和登录角色均不可直接调用。试用和兑换码表仅由服务端访问。首购与过期重开重新计算可用余额，提前续费保留原余额。无自动扣款。退款状态字段已预留，真实退款和对账未联调。

## 问题反馈入口与合规总开关（2026-12-20）

```text
桌面侧栏底部 app-sidebar-foot
    ├─ MembershipEntry（开启会员时显示）
    └─ ContactEntry（问题反馈）
          ├─ 点击 → createPortal 到 document.body
          ├─ 个人微信二维码：NEXT_PUBLIC_QR_CODE_URL || /my-qr.jpg
          └─ 关闭：按钮 / 点击遮罩 / Esc；支持新窗口打开
```

- `ContactEntry` 使用 CSS Module 复用站点暖金/墨色变量；位于会员入口下方，入口两行文案为「问题反馈」「扫码反馈问题或建议」（副文案 9.5px 防截断）。弹层 z-index 2100，通过 `createPortal` 脱离侧栏 sticky/overflow 堆叠上下文，避免被主内容拦截点击。
- 这是个人微信问题反馈入口，不是分享或赞助收款入口；历史分享保持只读。
- 图片默认读取 `public/my-qr.jpg`，部署时可用构建参数 `NEXT_PUBLIC_QR_CODE_URL` 替换；手机端通过 `FeatureHall` 复用此组件。
- 合规总开关继续使用服务端环境变量 `COMPLIANCE_MODE`（`0` 完整版、`1` 合规版），前端无控制组件；`src/lib/complianceMode.js` 每次读取服务端变量，根布局和 API 均在请求时按开关切换。同一构建可用不同环境变量启动 3210（合规）/3211（完整版）验证。
- 线上部署保持 `COMPLIANCE_MODE=0`，未来切换只需改 `/opt/think-tank/.env.production` 并 `docker compose up -d`，无需重新构建。

## 体验优化与选股池白名单（2026-12-20）

- 动态模块加载：`page.js` 的 `ModuleLoading` 改为 `Dice3D size=54 spinning` +「正在加载模块…」；功能箱内 MungerFinance、ZenShortTerm、NavalAcademy、SupplyChainBottleneck、IndustryCycleAnalysis 的分析 loading 也统一使用 `Dice3D`，不再出现纯文字或其它 loading 图标。
- 价位数据隔离：`PRESET_POOLS` 只保留公开池信息；寒武纪鱼池的四档价位移至 `src/lib/masterPoolLevels.server.mjs`，该模块只被 `/api/pools` 服务端导入，不进入客户端 bundle。
- 白名单判定：`src/lib/featureAccessPolicy.mjs` 提供默认白名单 `zhh0551@gmail.com`、`FEATURE_WHITELIST_POOL_LEVELS` 环境变量和 `feature_access_whitelist` 数据库邮箱解析；`src/lib/featureAccess.js` 通过 `getRequestUser` 验证 Supabase Bearer 登录态，默认/环境变量命中直接放行，否则查询 Supabase service_role 白名单表（60 秒缓存）。`/api/pools` 仅对 `poolId=pool_cambrian` 且白名单命中的请求附加 `result.levels`，其余请求无 `levels`。
- 前端选股池：`StockPools` 通过 `membershipAuthHeaders()` 附带登录态请求 `/api/pools`；页面只在 `detail.levels` 存在时渲染四档价位列和移动端详情。寒武纪鱼池跳过 localStorage 行情缓存，登录/退出触发强制重取，防止白名单数据在同一浏览器跨账号复用。
- `supabase/feature_access.sql` 创建 `feature_access_whitelist` 表并 seed 默认邮箱；RLS 开启，anon/authenticated 无权限，服务端 service_role 可读写。白名单邮箱和价位数据不出现在前端 bundle。

## 缠中说禅与大师实盘联赛访问控制（2026-12-20）

- `FeatureAccessProvider` 位于根布局，使用浏览器 Supabase session 请求 `GET /api/features/access`；接口通过 `getRequestUser` 验证登录态并返回 `pool_levels / pool_cambrian / zen_short / master_league` 的布尔可见性（`pool_cambrian` 为 2026-12-31 新增，见上），不返回邮箱或白名单配置。
- `SidebarNav`、`MobileShell`、`FeatureHall` 在完整版下按 `features.master_league` 隐藏大师实盘联赛；`ToolboxTabs` 按 `features.zen_short` 隐藏缠中说禅；`page.js` 在 URL 深链、切换 Tab 和登录态变化时执行同样的回退/收回逻辑，并在渲染层再次门控 `MasterLeague` / `ZenShortTerm`。
- 服务端 API：`/api/zen`、`/api/master-league`、`/api/master-league/commentary`（GET）、`/api/master-league/tools` 调用 `canAccessFeatureForRequest` 校验白名单；合规模式优先返回自己的 403 拦截。`MasterLeague`、`ZenShortTerm` 请求带 `membershipAuthHeaders()`，确保服务端能识别登录邮箱。
- 内部任务：`masterLeagueDecisionJob`、`masterLeagueCommentaryJob`、`/api/master-league/agent` 拉取 `/api/master-league` 时附带 `x-master-league-internal`；生产值来自 `CRON_SECRET`，非生产为 `local`，`/api/master-league` 对内部任务放行，从而不破坏收盘任务。
- 配置：`supabase/feature_access.sql` 增加 `zen_short`、`master_league` 默认行；`.env.example` / `.env.local` 增加两个服务端白名单变量。合规模式下这两个功能仍对所有账号隐藏并由 API 拦截。

正式站于 2026-12-26 启用 Supabase 人工发码模式。服务端运行时配置管理员 UUID 和两张付款图片，真实到账由管理员核实，兑换成功才写入已支付订单。
