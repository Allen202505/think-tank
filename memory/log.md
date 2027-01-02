# 决策记录

## 2026-12-31 · 寒武纪的鳄鱼预置池改为白名单可见

**背景**：用户要求把「大师的选股池」里的「寒武纪的鳄鱼」隐藏，仅其管理员账号可见。

**改动**：
- 新增 `pool_cambrian` 功能白名单键，默认白名单与 `pool_levels` 相同；支持 `FEATURE_WHITELIST_POOL_CAMBIAN` 环境变量与 Supabase `feature_access_whitelist` 表。`/api/features/access` 返回该布尔值，`FeatureAccessProvider` 接收 `pool_cambrian`。
- `StockPools` 用 `filterVisiblePresetPools` 过滤大师股票池：未授权不显示寒武纪的鳄鱼（仍保留本地隐藏）；等权限返回后再默认选中，登录/退出可见性变化时清除失效选中。移动端首页「鱼池指数」卡只在授权时显示并发起鱼池请求，点入仍定位到该池。
- `/api/pools` 对 `poolId=pool_cambrian` 的未授权请求返回 `403 FEATURE_NOT_AVAILABLE`；`/api/pools/suggest` 命中隐藏预置池时对未授权账号返回空结果且不回退到 AI。其他预置池、我的股票池和未带 poolId 的行情请求不受影响。`pool_levels` 的四档价位校验保持独立，只认其自己的白名单。
- 同步 README、DEPLOY、.env.example、supabase/feature_access.sql；新增 `filterVisiblePresetPools` 与 `canAccessPresetPoolForRequest` 的自动化用例。

**影响范围**：大师的股票池列表（桌面/手机）、移动端首页鱼池指数、`/api/pools` 的 pool_cambrian 分支、`/api/pools/suggest` 预置匹配、功能访问 map。不改其他预置池、个人股票池、四档价位数据、会员/积分和合规开关。

**验证**：`npm test` 212/212、`npm run build` 通过；本地生产服务 3290 匿名 `/api/features/access` 的 `pool_cambrian=false`，`POST /api/pools {poolId:"pool_cambrian"}` 403，大师股票池列表只有 5 个预置池（无寒武纪的鳄鱼），390 首页无鱼池指数；本地 3291 测试身份 + 临时白名单可见并默认选中该池（68 只）、鱼池指数可见且点入后选中该池；非白名单测试身份列表恢复 5 个、无鱼池指数；suggest 分别返回空/预置 68 只。匿名 `pool_buffett` 请求 200 且无 `levels`。`.next/static` 无白名单邮箱。

**上线**：`da8fc54` 已推 `origin/main`，腾讯云自动部署完成，生产 `/api/health` 返回 `commit=da8fc54`。生产匿名 `/api/features/access` 为 `pool_cambrian:false`，匿名 `POST /api/pools {poolId:"pool_cambrian"}` 返回 403；线上 `?tab=pools` 无寒武纪的鳄鱼、默认选中巴菲特，390 首页市场速览无鱼池指数。白名单管理员路径由默认白名单单测和本地临时白名单身份验证；未用管理员账号真实登录生产。

## 2027-01-01 → 2027-01-02 · 日更因锁屏顺延；600036 已补发

08:30 的提醒开始后，无参 `/api/company-research/history` 多次 26 秒超时；health 仍约 1 秒 200，`analyze?symbol=300750` 2.2 秒可读。加 `?limit=1`、`?limit=6`、`?nocache=1` 的 history 1.4–1.6 秒成功，说明问题是裸 history 路径的暂时异常。history 4 只 fresh（300750/600519/000928/002408）均已发过，因此 POST 新生成 600036 招商银行（29.6 秒、10 步、fresh 到 2027-01-08）。已写 1587 字的知乎稿存到 `memory/zhihu-drafts/2027-01-01-600036.md`。

准备进 Chrome 时 `cua.getCapabilities()` 返回 sessionLocked:true。按 CUA 规则停止 UI 操作并请用户解锁；尚未检查今天知乎内容管理，也尚未发布，不能记成功。解锁后先检查今日是否已有同类文章，再按草稿标题/正文发布（链接 symbol=600036），最后补 memory 和回执。

**续跑（2027-01-02 15:22）**：桌面已解锁；内容管理最新仍是 12-31 宁德时代，01-01 和 01-02 都没有新文章。用已保存的草稿发布《招商银行营收增5.34%、净利只增2.38%：ROE为何连降五年？》，编辑器 1575 字；选择「包含 AI 辅助创作」、不发布到专栏、关闭送礼物。发布页确认「发布于 2027-01-02 15:23 · 包含 AI 辅助创作」，链接经 link.zhihu.com 指向 `https://yieldglide.com/?tab=toolbox&tool=company-research&symbol=600036`；文章 URL https://zhuanlan.zhihu.com/p/2122714483520966879 。发布后关闭了自开的文章标签。

## 2026-12-31 · 每日知乎第 3 篇（宁德时代 300750）与 history 超时恢复

08:30 提醒在 08:36 开始执行；09:11 前两次 `/api/company-research/history` 请求超时（curl 28，无字节返回），期间 `/api/health` 1.5 秒 200，生产日志无输出。09:11 重启请求后 1.3 秒返回 3 条，说明是请求链路瞬时异常。history 显示 600519/000928/002408 都 fresh 但均已发过，于是 POST 新生成 300750 宁德时代（HTTP 200，35.4 秒，10 步，fresh 到 2027-01-07），GET 匿名可读 1.9 秒。内容管理确认今天没有新文章；用 Chrome CUA 新标签写《宁德时代营收增56%、净利增32%：毛利率才是关键？》，1598 字，选「包含 AI 辅助创作」、不发布到专栏、关闭送礼物。发布页确认 2026-12-31 09:13 发布，链接经 link.zhihu.com 指向 `https://yieldglide.com/?tab=toolbox&tool=company-research&symbol=300750`；文章 URL https://zhuanlan.zhihu.com/p/2121896731235434973 。关闭自开标签，恢复原「充值中心」Chrome 标签。本次只更新 memory 与定时任务的超时重试提示，不改站点代码。

## 2026-12-30 · 每日知乎第 2 篇（贵州茅台 600519）

11:07 处理 08:30 的提醒。history 只有 000928、002408，均已在 12-28 和 12-29 用过；按不重复原则不重发。为得到新题，POST `/api/company-research/analyze {"query":"600519"}` 新生成贵州茅台（HTTP 200，40.1 秒，cached:false，fresh 到 2027-01-04）；history 增至 3 条。检查知乎内容管理：今天没有新文章，最近仍是昨天 11:08 的齐翔腾达。用 Chrome CUA 新标签写《贵州茅台收入微增、净利转负：22.7倍PE在等什么？》，1439 字，选「包含 AI 辅助创作」、不发布到专栏、关闭送礼物；发布页确认 2026-12-30 11:10 发布，正文链接经 link.zhihu.com 指向 `https://yieldglide.com/?tab=toolbox&tool=company-research&symbol=600519`。文章 URL https://zhuanlan.zhihu.com/p/2121563570299200368 。关闭自开标签，恢复原「任务管理」Chrome 标签。同步改了 schedule prompt：检查已发文章，fresh 都发过时可 POST 生成新分析，失败停止。本次只写 memory，没有改站点代码。

## 2026-12-29 · 每日知乎自动发布首跑（齐翔腾达）

DSH 08:30 的定时提醒在系统 11:03 恢复后处理。先读生产 history，000928、002408 均 fresh；打开 Chrome 内容管理，今天没有新文章（中钢国际仍为昨日 13 小时前编辑）。按任务选 000928 以外尚未发过的 002408，GET 分析确认 10 步，取生产分析。用 Chrome CUA 新标签写文章，标题《齐翔腾达扭亏，净利率却只有0.18%：240亿营收留下了什么？》，正文 1539 字，含主站 symbol=002408 链接；设置「包含 AI 辅助创作」，不发布到专栏，关闭送礼物。发布页确认 2026-12-29 发布、AI 声明可见，链接经 link.zhihu.com 指向 `https://yieldglide.com/?tab=toolbox&tool=company-research&symbol=002408`；文章 URL https://zhuanlan.zhihu.com/p/2121200089859372809 。关闭自开标签，恢复原 Chrome 标签。没有改站点代码。

## 2026-12-28 · 字号与长文图示修正（用户截图反馈）

按用户截图收紧报告头的字号层级：公司名最大 32px、结论 17–21px、摘要 13.5px；关键数字卡片改为统一边框卡，值 19–24px，把「报告期/同比」从 value 拆成小字说明，避免「240.3亿（2026三季报，同比+31.94%）」撑成大字块。长文视图补回每步的 visual（本样本 10 个 figure），不再只有文字。npm test 209/209、build 通过，1440 本地截图复核。已推到 5c1d7d1 并部署；生产实测 1440 公司名 32px、结论 21px、数字 23px；390 无横向溢出，公司名 26px、结论 17px、数字 19px；生产长文视图 10 个 figure。

## 2026-12-28 · v3 上线、修复 502 与知乎接管

已 push main（dc0f1f1 → 9f21731）并核验生产 /api/health 返回 9f21731。上线后第一次匿名生成在 50 秒后 502，生产直连返回「Invalid company analysis: step detail block outlook」：生产模型用了 `>`/`<` 比较符，v3 校验误当成 HTML 拒绝。已把 React 纯文本渲染下的比较符视为合法、重跑 209 项测试与 build 后重新部署。生产匿名 POST 002408 200（33.9 秒，十步），二次 POST cached:true（约 3 秒，仍是 1 条 fresh 历史）。已通过 Chrome 已登录知乎确认「创作中心」可进、最近一篇仍是 10 小时前的中钢国际（仍链旧独立站），并确认 ChatGPT app 里每天 08:00 的原定时任务仍可见。已用 DSH 创建每天 08:30 的知乎发布任务（schedule-fdf013d7-eb7a-4b41-aa3b-c7a51e2322b2，this_session）：选 fresh 分析、查今日去重、Chrome 发布、链接主站 symbol、记 memory；若今日已有文则跳过。旧 ChatGPT 任务未停掉（app 的无障碍区不可操作），需要用户停它，否则明天 08:00 仍可能先发旧链接，08:30 的检查会识别并跳过，不会重发。

随后在 Chrome 登录的 chatgpt.com/scheduled 找到旧任务「更新大师吵股并生成知乎文章 · 每天 8:00」，通过「更多任务操作 → 暂停」成功暂停；页面显示「自动化任务已成功暂停」，已开启为空。我们的 DSH 08:30 任务仍 active，旧的重复来源已解除。清理了为检查打开的 Chrome 标签。96e589c 再次部署后生产 history 仍返回 1 条齐翔腾达，命名卷跨重建保留。

补生成生产 000928（中钢国际）v3 分析后，进入已发布的中钢国际知乎文章编辑页，把旧独立站链接替换为 `https://yieldglide.com/?tab=toolbox&tool=company-research&symbol=000928`（链接文字「大师吵股 · 中钢国际订单拆解」），「更新」并处理 Chrome 离开确认；文章页验证只剩 yieldglide 链接，旧 dashi-research 链接消失。生产 history 现为 2 条（齐翔腾达、中钢国际）。没有另发新文章；明天 08:30 的 DSH 任务会按今日已有文跳过，首次真正接管的日更待次日验证。

## 2026-12-28 · v3 长文入口与知乎账号

用户确认默认仍看图和分析方法，但在结论判断旁加「查看完整长文 →」入口。已实现：切换为完整长文视图（十步结论、方法、全部 details、风险、证伪、验证项、来源在同一文档），按钮互切「返回图解」，手机换行。用户明确知乎由本助手进入其 Chrome 已登录账号自动发布；该 Chrome 的知乎首页显示已登录、创作中心可见，最近一篇为 10 小时前的中钢国际文章（仍链到旧独立站）。当前未发布新稿，也没有改动已有文章链接；待 v3 上线后再把链接改为站内 symbol 地址。

## 2026-12-28 · 公司深度调研 v3 本地实现

按 v3 需求把 CompanyResearch 重写为站内分析器：输入 A 股名称/代码，POST /api/company-research/analyze；服务端先核对股票与最新财报，再查 .data/company-research-cache.json 的跨用户共享缓存。有效缓存直接返回，未命中才取行情/财务快照调模型，经十步结构校验后写回；7 天硬过期，latestReportDate 变化或出现新的重大公告时失效。缓存最多 60 只股票，同进程并发共享生成；历史分析走 GET /api/company-research/history。新 UI 用主站 ModuleHero、fnd-layout、mg-btn、mg-card、Dice3D 和主题变量：每步默认结论、方法、图示，details 默认折叠，来源常驻；旧 /research 链接改为 symbol 深链，sitemap 改为 symbol URL。新增 company_research 计费项（10 积分，命中缓存不计费）。

验证：npm test 209/209，npm run build 成功。本地 002408 首次生成 29.1 秒，再次请求 cached:true 0.27 秒；600519 也生成并通过校验。390/1440 与白底/夜间本地截图检查。Docker Compose 新增 company_research_cache 命名卷 /app/data 和 COMPANY_RESEARCH_CACHE_FILE，容器重建仍保留历史；本地默认 .data。知乎实际发布授权未接入，生产未部署。

## 2026-12-28 · 公司深度调研 v3 需求确认

用户明确把产品从「预生成文章阅读器」改为「站内输入股票名 → 按参考 PDF 的十步框架生成深度分析」。默认只展示每一步的判断、分析方式、关键指标和图示，数据表、公式、原文定位等细节点击展开；每个数字有可信来源。模块只在主站功能箱「公司深度调研」Tab 内，沿用主站和 H5 的配色、字号、按钮、loading 与组件。同一股票跨用户复用服务端缓存，并有有效期，超时或新财报/重大公告后失效，命中缓存不重复消耗模型 token。每日知乎分享保留，由本助手接管，详情链接回主站分析结果，不用独立站点。二版全文样本只作参考，不再作为主产品形态。

## 2026-12-28 · 公司深度调研二版线上审阅（未验收）

二版解决了首版的壳和入口：功能箱单一 Tab、站点主题、结构化数据、旧路径 307。但整体仍只是「能跑的演示」：默认直接打开单篇，没有研究库；三篇里只有齐翔腾达有全文，另外两篇仍是旧速览，切换前没有任何标识；390px 下模块标题被全局规则隐藏，公司名只靠被截断的下拉框；顶部搜索、下拉、视图、版本对照至少四排控制，文章 h1 被压到第二屏。内容从约 1.2k 汉字增到约 7.2k 汉字，但参考稿约 3.8 万汉字；11 章平均每章约 380 汉字、25 条来源，缺少行业量化、同行成本和真实估值，否定式免责句密度高，仍不像完整调研。另发现：`#note-3`、`#note-5` 旧锚点语义落错章；版本对照把「同日旧速览」和「二版全文」都叫 20261228；页面变为客户端取数后，初始 HTML 没有报告标题和正文，标题仍是全站默认，旧 /research 被 307 到 query URL，sitemap 也是 query URL，知乎落地页的 SEO 和分享卡片能力反而退步。结论：保留结构化数据和日更分发；先补研究库、全文状态、移动端信息层级和服务端可收录的固定文章页，再补内容深度。不要再用 ChatGPT 做整站级交互重构。本轮只审阅，未改产品。

## 2026-12-28 · 公司深度调研二版发布

负责人确认上线。以 fda2cb4 为应用版本，通过 PR 合并至 main 触发腾讯云拉取，保留 b93fd96 的历史。发布前重跑 npm test 204/204。私有预览的静态接口不进入主站。未执行数据库变更或补发知乎，生产可用性及日更回执另行核验。

## 2026-12-28 · 公司深度调研二版候选，等待评审

基线 b93fd96，包含 f7b2206 双亲及原有会员、文档提交。仅在 company-research-v2 工作，未改 main，未部署。第 49.1 节原验收记录保留。原路径和首页临时入口造成主题与导航割裂，现由功能箱与手机标准目录共用 CompanyResearch。研究服务只返回结构化数据，旧路径兼容跳转。继续支持独立站与 research-feed，旧速览明确标注，不能作为完整调研验收。

样稿从公开披露重算，新增三年单位经济、宇新对照、现金与费用桥和历史监管核验。参考 PDF 仅用作结构和线索，未提交原文件。原 08:00 任务已改为结构化优先并回读确认，实际日更与知乎回执仍待观察。npm test 204 项无失败，npm run build 遇安全升级提示后重跑完成，依赖未变。首版审阅意见未由开发者自行销项。

## 2026-12-28 · 公司深度调研首版审阅（未验收）

对齐 origin/main（5a34ac7、74e594f）并与本地会员文档合并后，确认首版的三个问题：① /research 独立返回一套 HTML 和内联 CSS，自有绿白配色、页头和两栏布局，未使用主站主题变量与外壳；② 入口只在侧栏和 H5 搜索里临时追加，未进入功能箱 Tab，名称还是「公司深研」；③ 三篇正文各约 1.1～1.2k 汉字、固定 10 个 details 和 2 张表，而参考 PDF 为 65 页、约 3.8 万汉字、10 章加 4 个附录、约 100 条编号来源。整改方向：新建 company-research 功能箱 Tab（统一叫「公司深度调研」），用 React 组件和站点主题变量渲染，删除 SidebarNav、FeatureHall 的临时入口，移动端通过 mobileCatalog 接入；正文拆成结构化长文档，含章节目录、数据表、来源脚注、证据档位和版本信息，并同步改掉日更规则里的「10 个 details」约束。本轮只审阅并合并远端分叉，未改产品；合并后 npm test 200/200。

## 2026-12-28 · 公司深研备用目录

5a34ac7 已在腾讯云生效，实测三篇均回退到本地存档。新增 research-feed 分支保存已公开页面，主站可读取第二份目录。三篇均已模拟断连验证通过，200 项测试通过。每日 08:00 任务同步备用目录，发布前仍需检查主站和知乎回执。

## 2026-12-28 · 公司深研与知乎日更

主站分支 research-integration，基线 3b8df96。PC 侧栏和 H5 功能首页新增公司深研，主站按需读取独立研究站目录，固定链接按证券代码与发布日区分。首批齐翔腾达、海南橡胶、中钢国际保留本地复算底稿。读者可复制摘要、章节与报告链接。目标是帮助读者理解公司经营，禁止用缺失数据补出结论。

原有北京时间 08:00 任务已原地更新并回读确认启用。分发优先核验主站，失败用已验证的独立站。详见 memory/zhihu-content.md。198 项测试、webpack 生产构建、320/390/1440 像素本地浏览器回归通过。本地合规模式直达返回 404。发布后验证生产访问、缓存和下一次日更。

## 2026-12-26 · 同步正式会员状态与搜索收录核查

将 PRD 第 24 节和项目概况从本地候选更新为正式人工收款。AGENTS.md 要求每次交付同步 PRD 和项目日志。Google Search Console 9 月 23 日邮件显示截至 2026-09-21 的 28 天内有 10 次 Google 搜索点击，证实本站曾被收录。当前索引报告未能加载，首页与站点地图请求超时，原因未确定。仅改文档，未修改生产配置。

## 2026-12-26 · 正式启用年度会员

按运营者确认启用人工收款与发码，沿用原微信、支付宝图片。已备份服务器配置，管理员按已验证账号 UUID 设置。独立实例验证后重建正式容器，公网验证见 QA 第 51 节。未实际付款或冒用管理员账号。

## 2026-12-26 · 正式库会员迁移

为支持年度会员人工核销，已在 Supabase 升级邀请库，并收紧注册触发函数的执行权限。原有账户、邀请和流水数量不变。192 项单测、旧表重复升级和正式库 service_role 回滚测试通过，详见 QA 第 50 节。应用版本未改，继续预览，待确认管理员及收款码。

## 2026-12-26 · 会员中心快捷注册登录与独立展示

降低登录入口查找成本。未登录时会员中心首屏提供注册和登录，登录动作不下单。生产库只读检查显示订单、试用及兑换表尚不可用，故本次通过 Compose 展示方案和账号入口，保留当前免费规则并关闭收费。192 项测试、生产构建、手机和桌面快捷登录及第 48 节 P0 通过。未实发邮件或收款，Next.js 安全升级提示仍在。

## 2026-12-26 · 先扫码付款，后加微信领码

去掉双方传递会员编号的步骤。登录后先展示收款码，再展示好友码与付款截图说明。后台核账后直接发码，按末四位查询。新码首兑绑定，旧码仍限制原领取人。正式收款图独立配置，未改生产。生产构建、192 项单测、双账号发码核销、桌面和 H5 快速回归、开发快照与 41 次限流、PGlite 旧表迁移和重复执行通过。未进行真实支付或微信聊天测试。

## 2026-12-26 · 微信联系与人工发码

为减少外部平台注册和预付成本，在会员中心增加登录后微信联系、账号绑定兑换和管理员发码管理。沿用 98 元、365 天、120 次及续费规则。增加 Supabase 核销事务与本地模拟，未变更小程序、真实商户、线上数据或生产配置。人工核账由运营者负责。
验证通过生产构建、192 项测试、隔离 PGlite 重复迁移与权限测试、双会话浏览器核销、原在线支付模拟及 H5 回归。详见 QA 第 47 节。Next.js 已知安全警告待处理。

## 2026-12-25 · 免注册体验与年度会员（本地候选）

赞助转化有限，按需求移除 PC、H5 和结果区赞助及打赏，保留问题反馈。开启会员后免登录体验 10 次，注册不重复赠送，购买才要求有账号。年度 98 元，暂按旧 1200 积分折算 120 次，手动续费。调整会员文案、结构化报价、AI 计次、过期校验、订单查询、支付配置检查、回调校验及数据库权限。修复购买时会员面板遮住邮箱输入框。试用按浏览器识别，换浏览器或清除 Cookie 可能重新领取。关闭会员时保留旧体验逻辑。

本地 .env.local 启用会员和本地存储，真实支付及模拟付款默认均未开放。Supabase 脚本支持从账号邀请表升级，记录订单状态、渠道交易号、付款时间、到期时间和试用轮次。未操作生产库、未部署、未真实收款。年额度待成本验证，真实业务和支付场景需审核。

验证详见 QA 第 46 节。191 项测试、构建重试、桌面和手机浏览器、模拟 OTP/付款、隔离 PostgreSQL 迁移及本地 P0 通过。构建曾提示 Next.js 16.4.3 安全风险，需在上线前处理。

## 2026-12-21 · 开通生产邮箱验证和专属邀请

为让公网新用户收到邮件，已在 Cloudflare 验证 Resend 发信子域名，配置 Supabase SMTP、双中文邮件模板、正式站点回调和邮箱确认。修复首次 SMTP 认证 535，改用限定发信域名的专用密钥。验证码 6 位、10 分钟有效，同一用户每分钟最多 1 封，项目每小时最多 30 封。旧页面注册保留确认链接。

实际查询发现生产缺少账号和邀请表，修正早期 HEAD 探测结论。执行最小初始化脚本，保持会员与支付开关不变。Gmail 已收注册和登录邮件，测试别名独立验证码验证、旧密码兼容、退出与重登、生产邀请入库、匿名隔离通过。详见 QA 第 45 节。188 项测试及构建重试通过，安全升级与其他邮箱实机覆盖待办。

## 2026-12-21 · 邮箱验证码和账号专属邀请（本地，未发布）

为避免随便填写邮箱或仅打开链接即建立关系，新增 Supabase 邮箱验证码注册与登录，保留原账号密码入口。客户端验证码登录完成后只提交邀请码，服务端复核用户、OTP 会话、邮箱确认和注册时间。暂定创建 24 小时内可绑定，链接来源保留 7 天。沿用 membership_accounts 和 membership_referrals，按域名拼接链接，移除未发布的匿名 SQLite 原型与卷。账号弹窗由 PC 和 H5 共用，移动端 Aa 下可复制邀请链接。非微信普通 H5 的 2 次奖励仍按浏览器记录消耗，微信内不显示这项奖励。

188 项自动化测试和生产构建通过，按 QA 第 44 节完成本地回归。浏览器对验证码与上游接口使用测试响应，十组 PC 基准首屏像素一致。构建仍有 Next.js 安全升级提示。只读检查发现现有 Supabase 自动确认开启。缺少管理令牌和 SMTP 参数，未修改线上配置，没有发真实邮件或创建真实测试用户。已提供邮件模板、检查及配置脚本，发布前需实测收信和落库。

## 2026-12-21 · H5 投资圆桌和邀请再体验（已替换的本地原型）

手机访客看完行情后可直接带着数据提问，未发起讨论不扣次。首页改用墨绿金色圆桌，保留草稿和最近讨论。行情读取超过 15 秒后可分别重试。

基础体验用完后给出可关闭的轻提示，再次请求时可选择邀请或配置 Key。朋友在另一手机浏览器接受邀请后，原浏览器额外获得两次。只分享产品链接，避免公开用户研究内容。匿名浏览器按 Cookie 区分，无法识别自然人。新增独立 SQLite 邀请接口、Compose 具名卷和 H5 奖励计数。PC、会员积分、赞助和历史分享快照规则保持原样。

本地 185 项单测与生产构建通过。P0 详情见 QA 第 43 节，包括两个浏览器实测、模拟弱网和桌面十屏像素对比。构建提示 Next.js 16.4.3 需安全升级，按提示重新构建成功。`npm audit --omit=dev` 报告两项中危，未在本次迭代升级框架。真机分享和容器卷重建待验。

## 2026-12-21 · 双频道版上线

发布 `2d58c70` 至 main，生产健康检查已返回对应提交和 ok。复核首页、双频道、赞助和反馈入口。发布范围为双频道、行情速览与阅读工作台，不含后续体验邀请。

## 2026-12-21 · H5 发布前隔离桌面体验

按用户要求保留 PC 原有界面。与线上版本 695f499 核对，恢复桌面早餐介绍和原始头像数据，将文字头像缩写、讨论提交与历史恢复调整限定在窄屏。赞助与反馈保留在 H5 首页底部。共用的脱水报告读取与缓存支持首页复用。未改后端接口、数据库和小程序。

本地生产构建与 182 项单测通过。旧版和候选版的十个桌面首屏像素一致。P0 范围和待验项目见 QA 第 42 节。

## 2026-12-20 · H5 大师 PK 核心频道和市场速览

原来的横幅只能进入讨论，用户还需翻找工具才看到市场数据。此次将首页和大师 PK 并列，首页支持选人、直接提问和继续讨论。新增上证脱水走势、鱼池指数两张数据卡。鱼池按现有等权涨跌和温度定义展示。详情保留原有权限，合规和已隐藏预置池的首页不请求鱼池。

共用脱水报告请求、配置和缓存，桌面样式及微信小程序不变。README、项目、PRD、架构、QA 已同步。182 项单测和生产构建通过，保留原有 React 18 弃用提示和四条构建警告。P0、真实行情及桌面截图结果见 QA 第 41 节。尚未发布或做真机、真实 AI 回归。

## 2026-12-20 · H5 取消按模块排列的底栏

工具增加时，固定底栏会越挤，二级横滑也让财报、供应链等功能难找。手机端改用功能首页，用户通过任务关键词、四个常用位或分组直接进入。大师 PK 保留主入口。底栏及工具横滑标签移除，工具页精简重复标题，顶栏提供首页、回顶和阅读设置。

- `mobileCatalog.mjs` 统一手机目录并按合规和白名单过滤。常用只保存 ID，搜索只在当前页面内进行。浏览器前进后退和顶栏返回保留搜索及各模块阅读位置。旧工具与指定大师链接继续可用。
- 本轮范围为 ≤900px 的网站交互。未调整桌面布局、微信小程序、接口、额度和分享策略。同步 README、项目、架构、PRD 和 QA。
- 单测 179/179，生产构建通过，仍有 React 18 弃用提示与四条既有构建警告。P0 结果及边界见 QA 第 40 节。模拟新增 20 项测试通过，1440px 四个桌面首屏逐像素一致。未连接生产数据或发布，尚未验证真机。

## 2026-12-20 · H5 阅读与提问改版

手机端原来隐藏了选人列表，阅读区被固定提问卡和悬浮入口挤占，新闻详情和研究输入需要长距离滚动。此次调整首页工作台 ≤900px 的布局，保留桌面导航与原有业务权限。

- 首页显示成员、筛选面板、示例问题与历史入口。讨论使用整页正文和文末追问。字号 17、19、21px 在本机保存，Aa 面板提供主题、可见章节目录、AI 设置和账号，恢复浏览器缩放。底栏切换保留位置，再点回顶。赞助与问题反馈进入功能大厅。
- 早餐列表与详情分开，股票池返回保留列表位置。功能箱可横滑，基础面历史默认折叠，基础面和供应链输入前置。研究正文、财报卡片、行情数字与弹层按手机排版。预置文字头像缩短，避免在圆形内裁掉姓名。
- 修复共用讨论逻辑。历史记录没有嵌套 result 时按 rounds 与成员重建，当前状态立即落盘，读取不重复归档，完成轮次时归档。提交按钮不再把点击事件当成强制请求标志，恢复相同问题和成员七天内复用记录的逻辑。免费上限、后端接口、合规和分享规则不变。
- 更新 README、项目说明、架构、PRD、QA。新增 `scripts/h5-smoke.mjs`。单测 175/175，生产构建通过，保留 React 18 弃用提示、两条 PDF worker 及两条文件跟踪警告。生产构建浏览器回归覆盖 320/390px、桌面 1440px，合规 320px 单独检查。快照、额度和缓存边界验证见 QA 第 39 节。
- 浏览器用例采用模拟数据，未验证真机 Safari、微信 WebView、实际 AI 和盘中行情。没有更改微信小程序或发布线上。

## 2026-12-20 · 上证指数脱水新增全球主要指数涨幅对比与日期筛选

**背景**：用户希望在上证指数脱水报告中直接比较上证指数与全球主要市场指数在不同时间区间的涨幅，例如今年来、近5年，以及同期纳斯达克等指数的表现。

**改动**：
- 新增 `src/lib/globalIndices.mjs` 与 `POST /api/global-indices`：覆盖上证指数、深证成指、恒生指数、纳斯达克、标普500、道琼斯、日经225、德国DAX、英国富时100、法国CAC40、韩国KOSPI 共 11 个指数；支持今年来、近6个月、近1年、近3年、近5年和自定义日期。
- 涨幅计算以“开始日期当日或之前最近交易日”的收盘价为基准，区间收益 = 截止日收盘 / 基准日收盘 - 1；跨市场交易日按自然日合并，休市市场沿用最近收盘；长区间走势等距抽样至最多 220 个点。
- 数据源优先东方财富全球指数日线，A 股、港股、美股、英国富时100与德国DAX 失败时降级腾讯证券日线；腾讯备用同时尝试 `proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get` 与 `web.ifzq.gtimg.cn/appstock/app/kline/kline`。单指数失败写入 `unavailable` 不阻断报告，全部失败返回 503；服务端缓存 10 分钟，浏览器缓存 `global-indices-v1` 最长 30 分钟。
- 日经225、法国CAC40、韩国KOSPI 当前仅由东方财富提供；源不可用时页面显示“本期暂缺行情”，不把缺失指数伪装成 0%。
- 新增 `src/components/GlobalIndicesCompare.js` 与同名 CSS Module，并挂载在 `IndexDewater.js` 的脱水走势图与涨跌家数大盘之间：包含时间预设、自定义日期输入、领涨/上证/纳指/样本摘要、归一化多线走势、悬停提示和可点击显隐走势线的区间涨幅排行。
- 全球指数时间筛选与脱水报告、涨跌家数大盘完全独立，不触发 `/api/index-dewater` 或 `/api/market-breadth` 重算；明确标注为价格指数、不含现金分红、各市场本币口径。
- 新增 `scripts/global-indices.test.mjs`；同步更新 `README.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md`。

**验证**：
- `npm test`：**175/175 通过**（含全球指数 6 条新增测试）。
- `npm run build`：补充腾讯备用链路后再次构建，首次仍被 Next.js 16.4.3 安全升级提示中断，重试后通过；`/api/global-indices` 出现在动态路由清单，保留既有 4 条 warning 与 Next.js 安全升级提醒。
- 真实接口：东财可用时 `POST /api/global-indices {range:"ytd"}` 返回 11 个指数、220 个走势点和完整排行；`{range:"5y"}` 返回 `2021-12-20 → 2026-12-20`，截至 `2026-12-18`，上证指数 `+0.73%`、纳斯达克 `+66.13%`；开始晚于结束返回 400。
- 源受限场景实测：本机东财 `push2his` 与腾讯主域名临时受限时，腾讯 `proxy.finance.qq.com/newfqkline` 备用链路返回 8 个指数，页面提示日经225/法国CAC40/韩国KOSPI 暂缺，接口 HTTP 200，控制台错误 0。
- 本地测试服务：`npm run dev -- -p 3210` 已启动并保持运行，测试链接 `http://localhost:3210/?tab=index-dewater`；页面 HTTP 200，`/api/global-indices {range:"5y"}` HTTP 200（8 个可用指数、3 个 `unavailable`）。
- 浏览器实测：1440px 面板宽 1180px、390px 面板宽 370px，均无横向溢出；时间预设切换、自定义 `2025-01-01 → 2025-12-31`、排行显隐走势线、悬停 tooltip 均正常，控制台错误 0。
- 线上发布：功能提交 `db0c975` 已推送 `origin/main`，腾讯云自动部署完成；`https://yieldglide.com/api/health` 返回 `commit=db0c975` 且 `ok=true`。
- 线上验收：`https://yieldglide.com/?tab=index-dewater` HTTP 200；`POST https://yieldglide.com/api/global-indices` 的 `ytd` 与 `5y` 均 HTTP 200，当前东财源不可用时由腾讯证券备用链路返回 8 个指数（上证/深证/恒生/纳指/标普/道指/富时100/DAX），日经225/法国CAC40/韩国KOSPI 以 `unavailable` 和页面暂缺提示呈现。

**影响范围**：仅扩展上证指数脱水模块的展示内容与独立全球指数接口；不改变脱水点位/独立指数计算、行情样本、涨跌家数统计、会员免费额度、合规开关、分享能力和部署方式。

## 2026-12-20 · 侧栏赞助与问题反馈调整顺序，联系入口改为问题反馈文案

**背景**：用户截图要求把「问题反馈」入口放到「赞助本站」下方，并把文案改为标题「问题反馈」、副标题「扫码反馈问题或建议」。

**改动**：
- `src/app/page.js`：交换 `app-sidebar-foot` 内两个入口的顺序，`SponsorWidget variant="sidebar"` 在上，`ContactEntry` 在下。
- `src/components/ContactEntry.js`：入口主文案改为「问题反馈」、副文案改为「扫码反馈问题或建议」；同步更新按钮 title、二维码弹层标题/aria-label/alt/提示文案为问题反馈语境。
- `src/components/ContactEntry.module.css`：副文案字号由 10px 调为 9.5px，避免 170px 侧栏中「扫码反馈问题或建议」出现 1px 省略截断；更新文件注释。
- 同步更新 `README.md`、`DEPLOY.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md`。

**验证**：
- 浏览器实测 `/tmp/sidebar-feedback-entry-check.mjs` 通过：桌面 1440×900 下赞助本站位于问题反馈上方（间距 10px），入口显示「问题反馈 / 扫码反馈问题或建议」且不截断；点击打开「问题反馈」二维码弹层，`/my-qr.jpg` 加载成功（naturalWidth 1074），`Esc` 可关闭；移动端 390×844 无横向溢出且保留左下角赞助悬浮入口；控制台错误 0。
- `npm test`：**169/169 通过**。
- `npm run build`：首次被 Next.js 16.4.3 安全升级提示中断，重试后通过；保留既有 4 条 warning 与安全升级提醒。
- `git diff --check`：通过。

**影响范围**：桌面左侧栏底部入口顺序、ContactEntry 文案与二维码弹层文案、窄侧栏副文案字号；不改变赞助弹窗/收款码、打赏逻辑、个人微信二维码资源、会员/积分、功能白名单、合规开关和线上部署状态。
## 2026-12-20 · 调整结果打赏为居中展示，提示文案移到按钮下方

**背景**：用户截图反馈结果底部的打赏区靠右展示、提示文案在按钮左侧，要求整体居中，并把「如果这个结果对你有帮助」放到打赏按钮下方。

**改动**：
- `src/components/RewardButton.js`：调整 DOM 顺序为打赏按钮在前、提示文案在后。
- `src/components/RewardButton.module.css`：`.row` 改为纵向 flex 居中（`flex-direction: column; align-items: center; justify-content: center`），按钮与文案间距桌面 6px、移动端 5px；`.hint` 居中显示；移除移动端原有的 `justify-content: flex-start`。
- 同步更新 `memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md`。

**验证**：
- 浏览器实测 `/tmp/reward-center-check.mjs` 通过：1440×900 与 390×844 下，打赏按钮与提示文案均与结果列水平居中（中心点偏差 ≤2px），文案位于按钮下方（桌面间距 6px、移动端 5px），无横向溢出，控制台错误 0。
- `npm test`：**169/169 通过**。
- `npm run build`：通过（保留既有 warning）。
- `git diff --check`：通过。

**影响范围**：结果底部打赏区（`RewardButton`）的布局与 DOM 顺序；不改变打赏完成态展示时机、弹窗内容/收款码、赞助入口、会员/积分、功能白名单、合规开关和线上部署状态。
## 2026-12-20 · 赞助入口并入左侧栏底部，结果打赏改为完整输出后显示

**背景**：用户反馈两处体验问题：① 桌面端「赞助本站」仍悬浮在侧栏外侧，位置不对，应放到左下角「加微联系」同一区域；② 结果底部的「如果这个结果对你有帮助 / 打赏支持」在流式/逐字输出尚未完成时就提前出现，应在结果完整输出结束后再展示。

**改动**：
- 赞助入口位置：`SponsorWidget` 新增 `variant="sidebar"`，渲染与「加微联系」同风格的侧栏底部卡片（♥ 赞助本站 / 支持网站运营维护）；`src/app/page.js` 在 `app-sidebar-foot` 内 `<ContactEntry />` 正下方挂载。`Sponsor.module.css` 新增 `.sidebarEntry` 样式，桌面端 `.fab` 默认 `display: none`，仅 `max-width: 900px` 移动端保留左下角导航上方悬浮按钮（≤640px 为圆形图标按钮）。`ContactEntry.module.css` 移除重复的 `margin-bottom`，由父级 gap 控制间距。
- 打赏展示时机：`page.js` 新增 `resultOutputComplete`（要求 `result` 存在、非 `loading`/`loadingFollowUp`，流式模式要求 `!currentBlock && sequence.length > 0 && completedBlocks.length >= sequence.length`，预加载/追问模式要求 `!currentBlockFromRounds && revealStepLegacy >= blocksFromRounds.length`），大师PK 底部打赏改为 `{resultOutputComplete && <RewardButton />}`。
- 其余模块补齐完成态门控：`BreakfastRoundtable` 仅在某轮 `status === 'done'` 且无追问 loading 时显示打赏；`NavalAcademy` 每日知识点要求 `!viewLoading && !genLoading`，问答区保持 `!askLoading`；`IndexDewater` 改为 `result && !loading`；基础面、芒格、缠中说禅、供应链、行业周期、选股池、策略提取原本已在 `result && !loading` 块内渲染，无需额外改动。
- 文档：`README.md`、`DEPLOY.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md` 同步入口位置与打赏展示时机。

**验证**：
- 浏览器自动化检查 `/tmp/placement-and-reward-timing-check.mjs` 通过：1440px 桌面端赞助卡片位于左侧栏内、`ContactEntry` 正下方，旧悬浮按钮隐藏；390px 移动端保留左下角悬浮按钮；大师PK 模拟长文本流式/逐字输出期间（`.caret` 可见）不存在打赏条，输出完成后才出现，点击打开「打赏支持本站」弹窗；控制台错误 0。
- `npm test`：**169/169 通过**。
- `npm run build`：首次被 Next.js 16.4.3 安全升级提示中断，重试后通过；保留 2 条 `pdf.worker.mjs` warning、2 条本地 JSON store 动态文件 tracing warning 与 Next.js 安全升级提醒。

**影响范围**：桌面侧栏底部入口布局、移动端悬浮赞助入口、各分析结果底部打赏按钮的展示时机与相关文档；不改变赞助弹窗内容/收款码、免费额度、会员/积分主流程、功能白名单、合规开关和线上部署状态。
## 2026-12-20 · 缠中说禅看短线与大师实盘联赛改为白名单可见

**背景**：用户要求「缠中说禅看短线」和「大师实盘联赛」也只对自己（`zhh0551@gmail.com`）可见，其他用户不能看到入口，也不能通过接口或深链绕过。

**改动**：
- 白名单策略：`featureAccessPolicy.mjs` 新增 `zen_short`、`master_league` 两个 feature_key，默认白名单均为 `zhh0551@gmail.com`；支持 `FEATURE_WHITELIST_ZEN_SHORT`、`FEATURE_WHITELIST_MASTER_LEAGUE` 和 Supabase `feature_access_whitelist` 表。
- 可见性接口：新增 `GET /api/features/access`，仅返回 `{pool_levels, zen_short, master_league}` 布尔值，不返回白名单邮箱；新增 `FeatureAccessProvider` 管理登录态变化与权限刷新。
- 前端门控：`SidebarNav`、`MobileShell`、`FeatureHall` 隐藏大师实盘联赛；`ToolboxTabs` 隐藏缠中说禅；`page.js` 对 `?tab=master-league`、`?tab=toolbox&tool=zen` 深链做回退，并在登录/退出时自动收回页面；`MasterLeague` / `ZenShortTerm` 渲染再次门控。
- API 保护：`/api/zen`、`/api/master-league`（GET）、`/api/master-league/commentary`（GET）、`/api/master-league/tools` 增加白名单校验，未授权返回 `403 FEATURE_NOT_AVAILABLE`；合规模式仍优先拦截。
- 客户端请求：`MasterLeague`、`ZenShortTerm` 调用 API 时通过 `membershipAuthHeaders()` 附带 Supabase 登录态；大师联赛内部任务通过 `src/lib/masterLeagueInternalAuth.mjs` 的 `x-master-league-internal` 头访问数据（生产使用 `CRON_SECRET`，非生产为 `local`），避免破坏收盘决策/互评任务。
- SQL/配置：`supabase/feature_access.sql` 增加 `zen_short`、`master_league` 的默认邮箱 seed；`.env.example` / `.env.local` 增加对应服务端变量；文档同步更新。

**验证**：
- `npm test`：**169/169 通过**（`scripts/feature-access.test.mjs` 5 项，覆盖三个 feature_key、功能访问 map、内部任务凭据、选股池匿名/白名单分支）。
- `npm run build`：通过（修复 `FEATURE_KEYS` 导出后构建成功；保留既有 4 条 warning）。
- API：3210 匿名 `/api/features/access` 三项 false，`/api/zen`、`/api/master-league`、`/api/master-league/commentary` 均 403；3212 模拟白名单用户 access 三项 true，`/api/zen` 空请求 400（已过权限门），`/api/master-league` 与 commentary 均 200。
- 浏览器：匿名侧栏/功能箱/移动端功能大厅不出现两个入口，两个深链均回退；模拟白名单用户可见两个入口并成功打开缠中说禅和大师实盘联赛页面；控制台错误 0。
- 静态安全：`.next/static` 不含 `zhh0551@gmail.com` 与受限价位数据；真实生产账号登录仍需上线后用 `zhh0551@gmail.com` 实测确认。

**影响范围**：大师实盘联赛与缠中说禅的前端入口、深链、服务端 API、登录态鉴权和内部任务请求；不改变合规模式优先隐藏/拦截策略，不改变赞助、选股池四档价位白名单和会员入口逻辑。
## 2026-12-20 · 优化功能箱骰子加载、选股池价位白名单、结果打赏与左下角赞助

**背景**：用户提出四项体验优化：① 功能箱切换 Tab 的模块加载不要显示「更新模块」文字，要统一摇骰子；② 大师的选股池中入场/重仓/两次止盈价格只对登录邮箱 `zhh0551@gmail.com` 可见，白名单放后端、前端不可见；③ 赞助入口移到左下角，并在每处结果底部增加复用同一模块的打赏；④ 修正「加微联系」文字截断。

**改动**：
- 加载动效：`page.js` 的 `ModuleLoading` 改为 `Dice3D size=54 spinning` +「正在加载模块…」；MungerFinance、ZenShortTerm、NavalAcademy、SupplyChainBottleneck、IndustryCycleAnalysis 的分析 loading 也统一改用 Dice3D。
- 价位数据隔离：从 `src/data/masterPools.js` 移除 `levels`，迁到仅服务端读取的 `src/lib/masterPoolLevels.server.mjs`；`StockPools` 改为读取 `/api/pools` 返回的 `detail.levels`，不再从 `active.levels` 取数。
- 后端白名单：新增 `src/lib/featureAccessPolicy.mjs`（默认 `zhh0551@gmail.com`、环境变量/数据库解析）、`src/lib/featureAccess.js`（Supabase Bearer 身份校验 + 白名单判定 + 60 秒缓存）、`supabase/feature_access.sql`（`feature_access_whitelist` 表、RLS、service_role 权限与默认邮箱 seed）。`/api/pools` 接收 `poolId`，仅对 `pool_cambrian` 的白名单登录用户返回 `result.levels`；匿名/非白名单/未登录响应无 `levels`。
- 前端安全：`StockPools` 请求 `/api/pools` 时通过 `membershipAuthHeaders()` 携带 Supabase 登录态；只有接口返回 `levels` 才展示四档价位列与详情。寒武纪鱼池跳过 localStorage 行情缓存，登录/退出重新拉取，防止同浏览器跨账号读取缓存。
- 全局赞助/打赏：新增 `SponsorProvider`（单一 `SponsorModal` 状态）、`RewardButton`；`SponsorWidget` 改为仅负责左下角入口，`SponsorModal` 支持 `sponsor`/`reward` 两种标题文案但复用同一静态收款码与说明。结果底部打赏覆盖大师PK、早餐、基础面、芒格、缠中说禅、纳瓦尔、供应链、行业周期、选股池结果/大师评价、指数脱水、策略提取。
- 位置与文案：赞助浮窗从右下角移至左下角（桌面按侧栏宽度/居中容器计算偏移，移动端导航上方）；ContactEntry 副文案缩短为「扫码添加我的微信」，避免 170px 侧栏截断。
- 配置与文档：`.env.example` 增加 `FEATURE_WHITELIST_POOL_LEVELS`（服务端变量，无 NEXT_PUBLIC_）；`.env.local` 配置默认邮箱；`README.md`、`DEPLOY.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md` 同步。

**验证**：
- `npm test`：**167/167 通过**（新增 `scripts/feature-access.test.mjs` 3 项：白名单默认/环境变量/数据库解析、客户端数据不含 levels、匿名/白名单 helper 分支）。
- `npm run build`：首次被 Next.js 16.4.3 安全升级提示中断，重试后通过；保留 2 条 `pdf.worker.mjs` warning、2 条本地 JSON store tracing warning 与安全升级提醒。
- API/静态检查：匿名 `POST /api/pools {poolId:"pool_cambrian"}` 返回 `ok:true` 且无 `levels`；`.next/static` 中不存在 `zhh0551@gmail.com` 与受限价位数据。
- 浏览器实测（1440×900）：左下角赞助按钮不遮侧栏控制区；加微文案完整；功能箱延迟 chunk 加载显示骰子而非「更新模块」；匿名选股池四档价位列不显示；结果底部「打赏支持」按钮打开「打赏支持本站」弹窗并复用微信收款码。
- 移动端 390×844：左下角赞助按钮位于底部导航上方、无横向溢出；ContactEntry 不截断。未使用真实生产账号 `zhh0551@gmail.com` 登录验证，白名单登录分支由单测注入用户覆盖，建议上线前用该邮箱实登确认。

**影响范围**：前端加载态、选股池价位的接口与渲染、功能白名单配置、赞助入口位置、全部主要分析结果底部打赏、ContactEntry 文案与相关文档；不改变免费额度、会员/积分主流程、合规开关和线上部署状态。
## 2026-12-20 · 修正本地默认模式：3210 切回完整版，线上维持老版本

**背景**：用户刷新 `localhost:3210` 后发现仍显示合规版本，明确要求这次更新后线上继续保持老版本，不能默认启用合规模式。

**改动**：
- 调整本地 `.env.local` 默认值：`COMPLIANCE_MODE=0`、`MEMBERSHIP_ENABLED=0`、`MEMBERSHIP_TEST_MODE=0`；本地 3210 重启后运行完整版，保留原导航、大师实盘联赛、完整版功能箱，并继续显示「加微联系」和静态赞助收款码。
- 合规模式仍保留服务端开关 `COMPLIANCE_MODE=1`，但只作为临时/后端配置使用，不再作为本地默认；需要测试合规版时用环境变量覆盖另开端口启动，不修改 `.env.local` 默认值。
- 线上部署策略不变：生产 `.env.production` 保持 `COMPLIANCE_MODE=0`，会员入口按 `MEMBERSHIP_ENABLED` 显式控制，本次不部署合规版。
- 同步更新 `README.md`、`memory/project.md`、`memory/QA.md` 的本地默认说明与验证命令。

**验证**：
- `http://localhost:3210/api/compliance/status` 返回 `{enabled:false, mode:"full"}`；首页侧栏显示完整版「大师实盘联赛」等入口，不显示合规横幅。
- 浏览器实测 3210：完整版导航正常，「加微联系」入口可见，右下角赞助弹窗显示 `/sponsor-wechat.jpg` 静态收款码。
- 既有 `npm test` 164/164 与构建结果保持通过；本轮只调整本地环境默认值和文档，不改变代码逻辑。

**影响范围**：本地测试默认行为、文档与验证口径；线上未部署。未来切换合规版仍通过后端 `COMPLIANCE_MODE=1` 控制。
## 2026-12-20 · 赞助本站切换为个人微信/支付宝收款码，补充运维说明与感谢文案

**背景**：用户提供了自己的微信收款码和支付宝收款码，要求直接用于「赞助本站」功能，并补充说明赞助用于网站经营维护、覆盖运行成本，同时向用户表达感谢。

**改动**：
- 收款码资源：从用户提供的两张收款海报中裁出二维码主体并保留白色静区，保存为 `public/sponsor-wechat.jpg`（412×412）与 `public/sponsor-alipay.jpg`（614×614）；替换文件即可更新收款码。
- 赞助弹窗：`SponsorModal.js` 从动态订单/模拟支付流程切换为静态个人收款码模式：微信/支付宝切换、参考金额 10/30/50/100 元、扫码后手动输入金额提示；不再调用 `/api/sponsor/*`，不显示“已支付/已到账”，不产生会员/积分。
- 文案：`src/lib/sponsorPlans.mjs` 增加 `SPONSOR_PURPOSE`（服务器/域名/数据接口/日常运营维护、覆盖持续运行成本）、`SPONSOR_THANKS`（感谢信任支持与每一位使用、反馈和建议的用户）、`SPONSOR_DISCLOSURE`（纯自愿，不提供会员/积分/专属内容/投资回报）和 `SPONSOR_PAYMENT_QR` 映射。
- 样式：`Sponsor.module.css` 重做为桌面双栏说明 + 收款码卡片、移动端单栏底部 sheet；保留滚动锁、移动端底部导航避让和原有右下角入口。
- 边界：动态微信 Native / 支付宝当面付订单接口、`sponsorStore`、`sponsorServer` 与 `supabase/sponsor.sql` 保留在代码中，供未来申请商户号后启用；当前静态模式不使用这些接口、商户密钥或 Supabase。
- 文档同步：`.env.example`、`README.md`、`DEPLOY.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md`、`memory/log.md` 更新为当前静态收款码方案。

**验证**：
- 新增/更新 `scripts/sponsor.test.mjs`：校验用途/感谢/免责声明、QR 路径映射与两张图片文件存在；后端预留接口 5 项仍全部通过。
- `npm test`：**164/164 通过**；`npm run build` 首次被 Next.js 16.4.3 安全升级提示中断，重试后通过（保留 2 条 `pdf.worker.mjs` warning、2 条本地 JSON store tracing warning 与安全升级提醒）。
- 浏览器实测（1440×900）：打开右下角「赞助维护」→ 显示运营维护说明、感谢文案和免责声明；默认微信收款码 `/sponsor-wechat.jpg` 加载成功，切换支付宝后 `/sponsor-alipay.jpg` 加载成功；图片渲染尺寸 ≥180×180，二维码可清晰扫描；全程无 `/api/sponsor/*` 请求，控制台错误 0。
- 浏览器实测（390×844）：弹窗为底部 sheet，内容完整、无横向溢出，微信收款码正常显示；`Esc` 关闭和滚动锁正常；完整版 3211 同样显示静态收款码。

**影响范围**：赞助弹窗前端 UI、文案与图片资源；不再执行赞助订单/模拟支付接口，不改变会员、积分、合规开关、加微联系和原有功能。个人收款码无法自动核销到账，站长需在微信/支付宝自行核对；个人收款码使用需遵守支付平台规则及税务/退款要求。
## 2026-12-20 · 恢复侧栏「加微联系」入口，确认后端合规开关与赞助二维码方案

**背景**：用户截图指出桌面左侧栏底部的「会员中心」位置，要求恢复之前的个人微信联系入口；同时确认合规版本只通过后端开关控制、线上暂时维持原完整版，并询问赞助收款二维码是否需要自己提供。

**改动**：
- 新增 `src/components/ContactEntry.js` 与 `ContactEntry.module.css`：桌面侧栏底部原会员中心位置改为「加微联系」两行入口（微信图标 + 扫码添加 · 反馈与交流），点击通过 `createPortal` 在 `document.body` 打开个人微信二维码弹层，默认读取 `public/my-qr.jpg`，可用 `NEXT_PUBLIC_QR_CODE_URL` 覆盖；支持关闭按钮、点击空白处、`Esc` 和「新窗口打开」。
- 弹层使用 Portal 放在顶层，修复了初版放在 sticky/overflow 侧栏内被主内容拦截点击的问题；`src/app/page.js` 桌面侧栏移除 `MembershipEntry` 接线，改为 `ContactEntry`。移动端仍沿用原有底部导航/顶部入口，不显示桌面侧栏入口。
- 合规开关继续使用既有服务端环境变量 `COMPLIANCE_MODE`（`0` 完整版、`1` 合规版），不新增前端切换按钮；线上保持 `0`，未来修改 `/opt/think-tank/.env.production` 后 `docker compose up -d` 即可切换。补充 `scripts/compliance-mode.test.mjs` 的服务端开关单测。
- 赞助功能不改为静态收款码：文档明确当前由微信支付 v3 Native / 支付宝当面付按订单动态生成二维码，不需要站长提供收款二维码图片；真实上线需要商户参数、HTTPS 回调域名与 `supabase/sponsor.sql`。若未来改用个人静态码，系统无法自动确认到账。
- 文档同步：`.env.example`、`README.md`、`DEPLOY.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md`、`memory/log.md`。原本「微信入口已下线」的历史说明改为「分享入口保持下线，个人微信联系入口于 2026-12-20 单独恢复」。

**验证**：
- `npm test`：**164/164 通过**（原 163 + 合规总开关单测 1）；`node --test scripts/compliance-mode.test.mjs` 10/10 通过。
- `npm run build`：首次被 Next.js 16.4.3 安全升级提示中断，重试后通过；保留 2 条既有 `pdf.worker.mjs` warning、2 条本地 JSON store 动态文件 tracing warning 与 Next.js 安全升级提醒。
- 浏览器实测（1440×900，3210 合规模式）：侧栏原位置显示「加微联系」，点击后 Portal 弹层正常显示个人微信二维码（`/my-qr.jpg`，naturalWidth > 0），关闭按钮、`Esc`、点击空白处均可关闭；页面主内容不会拦截弹层点击；控制台错误 0。
- 同一构建分别启动 3210（`COMPLIANCE_MODE=1`）和 3211（`COMPLIANCE_MODE=0`）：`/api/compliance/status` 分别返回 `compliance` / `full`；3211 保留完整版导航，同时「加微联系」入口可见。
- 移动端 390×844 回归：`scrollWidth <= innerWidth`，无横向溢出；赞助入口仍在底部导航上方。赞助流程回归通过（创建订单、测试模拟支付、会员/积分不变、滚动锁）。

**影响范围**：桌面侧栏底部入口、个人微信二维码弹层、合规环境变量的测试与文档；不恢复分享能力，不改变会员/积分/赞助数据、完整版/合规版核心业务逻辑和线上部署。真实微信/支付宝赞助实扣仍待商户参数配置后验证。
## 2026-12-19 · 新增纯赞助功能：右下角入口、微信/支付宝与测试模拟支付

**背景**：用户不再推进积分购买，改为做一个纯自愿的赞助功能，入口放在网站右下角，明确说明用于维护网站运行；同时确认当前新用户免费体验口径。

**改动**：
- 方案配置：新增 `src/lib/sponsorPlans.mjs`，固定预设 10 / 30 / 50 / 100 元、允许 1–500 元自定义；统一用途文案为“服务器、域名、数据接口和日常维护；纯自愿支持，不提供会员、积分、专属内容或投资回报”。
- 存储/服务端：新增 `src/lib/sponsorStore.js`、`src/lib/sponsorServer.js` 与 `supabase/sponsor.sql`。赞助订单独立存储（测试 `.data/sponsor-store.json`，生产 Supabase `sponsor_orders`），表与 `sponsor_complete_order` RPC 仅 service_role 可操作；赞助不读写会员账户、不开会员、不发积分、不写积分流水。
- 支付接口：新增 `POST /api/sponsor/orders`、`GET /api/sponsor/orders/[id]`、`POST /api/sponsor/orders/[id]/mock-pay`（仅测试模式）、`POST /api/sponsor/pay/wechat/notify`、`POST /api/sponsor/pay/alipay/notify`。复用现有微信支付 v3 Native / 支付宝当面付签名、验签、AES-GCM 解密和金额/渠道校验；订单幂等。
- 前端：新增 `SponsorWidget.js`、`SponsorModal.js`、`Sponsor.module.css`，在 `src/app/layout.js` 根布局挂载，所有页面/路由右下角显示「赞助维护」。弹窗支持金额预设、自定义 1–500 元、微信/支付宝切换、二维码、2.5 秒轮询、测试模拟支付与成功态；无需登录，不弹登录框；打开时锁定 html/body 滚动并恢复原 `scrollY`，移动端入口位于底部导航上方且保留文字说明，避免遮挡底部 Tab。
- 配置/文档：`.env.example` 增加 `SPONSOR_STORE_FILE` 与纯赞助说明；`README.md`、`DEPLOY.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md` 同步新增纯赞助章节、生产回调地址、测试方式、回滚边界和验收用例。
- 免费口径：本轮未改变额度。未登录/未配置 Key 仍保留 `FREE_LIMIT=2`（2 次免费 AI 功能体验，自带 Key 不占次数）；登录/测试账号新用户仍获 100 研究积分，按功能表约等于 10 次标准体验（大师PK 12 次、早餐快速 10 次/深度 4 次、基础面 10 次、供应链 12 次、行业周期 16 次、芒格财报 8 次等，具体随功能积分变化）。

**验证**：
- 新增 `scripts/sponsor.test.mjs` 5 项：金额/渠道校验、匿名下单与二维码、模拟支付幂等且会员/积分完全不变、生产未配置返回 503、微信/支付宝回调验签/金额校验/幂等。
- `npm test`：**163/163 通过**（原 158 + 赞助 5）。
- `npm run build`：首次被 Next.js 16.4.3 安全升级提示中断，重试后通过；保留既有 `pdf.worker.mjs` 两条 warning、本地 JSON store 动态文件 tracing warning 与 Next.js 安全升级提醒。
- 浏览器实测（3210 合规+会员测试版，1440×900）：点击右下角入口 → 选择 10 元/支付宝 → 出现支付宝二维码 → 点击「模拟支付成功（测试模式）」→ 显示成功态；全程未改变会员余额/身份；弹窗打开时 `html/body` overflow hidden、`body` fixed，滚轮只作用于弹窗，关闭后恢复原滚动位置；控制台错误 0。
- 浏览器实测（390×844）：赞助入口在底部导航上方、保留文字且不遮挡 Tab；弹窗为底部 sheet，`scrollWidth <= innerWidth`，面板不出视口；控制台错误 0。
- 浏览器实测（3211 完整版，`MEMBERSHIP_ENABLED=0`）：赞助入口仍可见，原完整版导航不受影响。

**影响范围**：全局右下角入口、赞助弹窗、`/api/sponsor/*`、本地/Supabase 赞助订单、支付回调与部署配置；不改变会员、积分、免费体验、AI 请求扣点和完整版/合规版既有功能。真实微信/支付宝实扣未执行；生产上线前需完成 `supabase/sponsor.sql`、商户回调白名单、退款/发票/税务与用户协议确认。

## 2026-12-19 · 会员方案简化：移除积分单独购买，只保留 98 元/年会员

**背景**：用户反馈前期不需要“积分购买”选项，希望直接开会员，整体更简单。

**改动**：
- 会员方案：`MEMBERSHIP_PLANS` 移除 `topup_100`（100 积分加油包），仅保留 `annual` 年度研究会员：98 元/年，含 1,200 研究积分（约 100 积分/月，续费顺延 365 天）。
- 积分定位：积分仍是站内研究额度的计量单位，但**不单独售卖**；只通过新用户 100 积分、年度会员 1,200 积分、邀请奖励 30/10 发放，并按功能扣减。
- 会员中心：套餐区从两张卡改为一张全宽年度会员卡；CTA 改为「立即开通年度会员」；Tab 改为「会员权益 / 开通 / 续费 / 邀请好友 / 积分明细」；移除「1 元 = 10 积分」「购买积分」「100 积分加油包」等所有购买积分入口；流水订单标签统一为「年度会员开通/续费」。
- 会员入口未登录文案由“查看会员权益与积分方案”改为“查看会员权益与方案”。
- `membershipStore` 本地订单流水与 `supabase/membership.sql` 订单备注简化为年度会员；订单创建端只接受 `annual`，`topup_100` 返回无效套餐。
- 测试：`scripts/membership.test.mjs` 更新为年度会员开通、重复支付幂等、续费顺延、会员 BYOK 免扣，并断言 `getPlan('topup_100') === null`、`getPlanList().length === 1`。
- 文档同步：`README.md`、`DEPLOY.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md`、`memory/log.md`。

**验证**：
- `npm test`：158/158 通过；`npm run build` 通过（既有 `pdf.worker.mjs` 两条 warning 与 Next.js 安全升级提示）。
- 浏览器实测：会员权益页仅 1 张年度会员卡、1 个 CTA，无「加油包 / 购买积分 / 1 元 = 10 积分」文案；「开通 / 续费」页显示「登录并下单 ¥98 / 年」，登录测试账号后自动继续下单并出现二维码，模拟支付成功后余额 100→1,300；`/api/membership/status` 的 `plans` 仅 `['annual']`。
- 测试环境重新清理并仅保留 0 积分测试账号 `paywall-ui` 用于测试余额不足；`tester-a` 仍可在首次登录时自动创建并领取 100 积分。

**影响范围**：会员中心 UI、会员入口文案、套餐配置、订单校验、本地/Supabase 订单备注与相关文档；积分扣减、会员开通、支付回调、邀请奖励、匿名免费体验与登录引导逻辑保持不变。
## 2026-12-19 · 会员弹窗体验修复：滚动锁、精简信息、登录只在下单时引导

**背景**：用户反馈三个问题：① 打开会员弹窗后滚动会带动底层页面，弹窗本身不动；② 弹窗文字太多、信息层级混乱；③ 登录不应强制引导，随便用户登不登，只有会员下单时才需要引导登录。

**改动**：
- 滚动锁定：`MembershipModal` 打开时把 `html/body` 的 `overflow` 设为 `hidden` 并补偿滚动条宽度，关闭时恢复；`.overlay`/`.panel` 使用 `overscroll-behavior: contain`，只允许弹窗面板内部滚动。背景页面滚动位置保持不变。
- 弹窗精简：移除标题副文案、长测试提示、6 张权益说明卡和默认展开的价格表；首屏改为“两张套餐卡 + 立即开通按钮 + 4 条会员权益 + 折叠的功能积分表”。购买页只保留方案、支付方式、金额与主按钮，文案明显减少。
- 登录策略：未登录用户不强制登录，可浏览全部页面/免费工具并保留站点原有 2 次免费 AI 体验 + BYOK；`MembershipProvider` 只在登录用户时注册积分 gate，`withMembershipRoute` 对未登录请求直接放行且不扣积分（原有 IP/频控仍生效）。会员中心默认不显示登录框。
- 下单引导：未登录时「购买 / 续费」支付按钮显示“登录并下单”；点击后才显示“下单前请先登录”，测试模式可直接输入测试账号（如 `tester-a`），生产模式打开登录/注册弹窗；登录后通过 `pendingCheckout` 自动继续创建订单并展示二维码。
- 入口文案：未登录时桌面会员入口改为“会员中心 / 查看会员权益与积分方案”，移动端改为“★ 会员”，不再用“登录领 100 积分”作为强制引导。
- 统一文档：`README.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md` 同步。

**验证**：
- `npm run build` 通过；`npm test` 158/158 通过（匿名路由行为已加入 `scripts/membership.test.mjs`）。
- 浏览器实测 1440×900：打开弹窗后 `html/body` overflow 均为 hidden，背景 `scrollY` 保持 256 不变；在弹窗内滚轮操作面板 `scrollTop` 0→500；关闭后 overflow 恢复。
- 会员权益首屏约 390 字，未登录无登录/测试账号框，价格表默认折叠；「购买 / 续费」点击前无登录引导，点击“登录并下单”后出现测试账号引导，登录后自动继续下单并出现二维码，模拟支付成功后余额 100→1,300。
- 未登录匿名大师PK实测：未弹会员/登录弹窗并完成研究；匿名 `/api/pools/extract` 返回 200 无 points，登录测试账号同一接口扣 3 分（100→97）。

**影响范围**：会员弹窗、会员入口文案、未登录 AI 使用路径、下单引导流程；不影响完整版（`MEMBERSHIP_ENABLED=0`）行为，也不改变已登录用户的积分扣减与会员开通逻辑。
## 2026-12-19 · 接入会员、积分与微信/支付宝支付（测试模式全链路跑通）

**背景**：用户确认采用“1 元 = 10 积分；新用户 100 积分；年度会员 98 元/年 = 1,200 积分；年度会员使用自己的 API Key 不扣平台积分；邀请人 30 + 好友 10”的方案，要求接入微信/支付宝购买、会员权益介绍、开通、积分使用，并在测试环境完整跑通。

**改动**：
- 方案配置：新增 `src/lib/membershipPlans.mjs` 作为套餐/功能积分/新用户/邀请规则的唯一来源；新增 `src/lib/membershipConfig.mjs` 读取 `MEMBERSHIP_ENABLED`、`MEMBERSHIP_TEST_MODE`、`MEMBERSHIP_STORE`。
- 存储层：新增 `src/lib/membershipStore.js`，测试模式使用本地 JSON `.data/membership-store.json`（互斥锁串行写），生产使用 Supabase service_role；新增 `supabase/membership.sql`（`membership_accounts` / `membership_orders` / `membership_point_ledger` / `membership_referrals`、RLS、开户触发器、扣点/退款/订单/邀请原子 RPC）。
- 支付层：新增 `src/lib/paymentProviders.js`，实现微信支付 v3 Native 下单签名/平台证书验签/AES-256-GCM 解密，以及支付宝当面付预下单/RSA2 通知验签；新增 `/api/membership/status`、`/api/membership/orders`、`/api/membership/orders/[id]`、`/api/membership/orders/[id]/mock-pay`（仅测试模式）、`/api/membership/pay/wechat/notify`、`/api/membership/pay/alipay/notify`、`/api/membership/invite`。
- 计费包装：新增 `withMembershipRoute`，接入 `/api/chat`、`/api/breakfast`、`/api/fundamental`、`/api/stock-choke`、`/api/industry-cycle`、`/api/munger`、`/api/naval/ask`、`/api/pools/extract`：未登录 401、积分不足 402、同一 chargeKey 幂等扣点、失败自动退款、成功响应追加 `points`；会员 BYOK 免扣、非会员 BYOK 仍扣；每日首次纳瓦尔问答免费。旧 `/api/compliance/*` 研究接口在会员启用时返回 410，防止绕过。
- 前端：新增 `MembershipProvider`、`MembershipModal`、`MembershipEntry`、`membershipContext`、`Membership.module.css`、`membershipClient.js`；桌面左侧底部 + 移动端 header 增加「★ 会员/积分」入口；弹窗四栏（会员与积分、购买续费、邀请好友、积分明细），含会员权益、功能积分价格表、微信/支付宝二维码、测试模式模拟支付按钮、邀请码/链接/绑定、积分流水；401/402 自动打开登录/购买页。
- 原有 AI 组件改为通过 `membershipFetch` 发送请求并传 `chargeKey`；Master PK 多步调用共享一个 chargeKey（只扣 8 分），早餐快速/深度多轮调用共享 chargeKey（只扣 10/25 分）；基础面/供应链/行业周期/芒格/纳瓦尔/自选股导入按次扣点；AuthModal 注册页新增选填邀请码，AiSettingsModal 增加会员 BYOK 说明。
- 环境与文档：`.env.local` 本地加入 `MEMBERSHIP_TEST_MODE=1`、`MEMBERSHIP_STORE=local`；`.env.example`、`README.md`、`DEPLOY.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md` 同步；`.gitignore` 增加 `.data`。

**验证**：
- `npm test`：**158/158 通过**（新增 `scripts/membership.test.mjs` 8 项：新用户 100 分、幂等扣点/退款、每日免费、邀请 30/10、年度/加油包订单、路由包装 402/退款、微信/支付宝验签解密）；`npm run build` 通过（保留既有 pdf.worker 两条 warning 与 Next.js 安全升级提示）。
- API 实测（测试模式）：新用户 100 分 → 年度订单 mock 支付成功 → 1300 分/年度会员/365 天；重复支付幂等；纳瓦尔每日首次免费、第二次扣 3；邀请人 1300→1327、好友 100→107；余额 0 的用户请求大师PK 返回 402 并自动弹购买页。
- 真实 AI 流程实测：大师PK 2 位大师 5 次调用只扣 8 分（1300→1292，无看多/看空/票选）；早餐快速 10 次调用只扣 10 分（100→90）；基础面 100→90；行业周期 100→94；供应链 100→86；芒格 100→74；自选股导入 100→71；均控制台 error 0（除预期的 402 网络响应外无运行时错误）。
- 浏览器 UI 实测：桌面会员中心四栏、微信/支付宝二维码、「模拟支付成功」、积分明细刷新（大师PK -8/订单 +1200/欢迎 +100）；移动端 390×844 会员入口与底部 sheet 无横向溢出；完整版 3211 不显示会员入口且原导航/功能箱不变。
- 密钥/配置边界：真实微信/支付宝在线支付未使用商户凭证实扣，仅在测试模式用模拟支付跑通；签名/验签/解密有单测覆盖。生产接入需配置商户参数、公网 HTTPS 回调、执行 `supabase/membership.sql`，并把 `MEMBERSHIP_TEST_MODE=0`、`MEMBERSHIP_STORE=supabase`；收费前仍需完成用户协议、退款、发票/税务及律师合规确认。

**影响范围**：新增会员/积分/支付模块与 API、所有收费 AI 路由的统一扣点包装、桌面/移动端会员入口与弹窗、环境变量和部署文档；不改变完整版（`MEMBERSHIP_ENABLED=0`）的 2 次免费 + BYOK 行为，不删除合规隐藏模块源码。

## 2026-12-19 · 整体体验回归与移动端合规布局修复

**背景**：用户要求上线前整体跑一遍，检查是否有明显体验问题。本轮覆盖合规模式（3210）与完整模式（3211）的桌面 1440px、移动端 390×844、6 个一级入口、4 个功能箱 Tab、深链与真实 AI 流程。

**发现并修复**：
- **移动端大师PK输入卡被底部导航遮挡**：合规横幅 + 重复的 header 留白让 `.main-layout` 超出视口，提问卡（y=776–965）与底部导航（y=789–844）重叠，页面还会多出 32px 滚动。修复：`page.js` 在 tab 为 `ask` 时给主区加 `app-main-chat`；合规移动端用 flex 自适应剩余高度，移除重复的 52px 顶部留白，并让 `.page-root.compliance-mode` 去掉底部 2rem 空白。修复后聊天区 193–780，提问卡 591–780，底栏 789–844，`scrollHeight = clientHeight = 844`。
- **移动端合规提示条过高**：390px 下原长描述占 126px，压缩为短版「仅提供研究、数据与投教内容；不提供买卖判断、目标价、仓位或收益预测。」（70px）。`ComplianceBanner` 增加桌面/移动两段文案，移动端隐藏长描述。
- **基础面研究团队卡片文字拥挤**：合规模式原来把 `role` 当姓名、`focus` 当角色，78px 宽卡片内长文本换行严重。修复为显示短名 + 角色（段永平/巴菲特/芒格/李录 + 生意本质/护城河与安全边际/逆向思考与排雷/长期与文明趋势），团队说明补上「AI 方法模拟，不代表本人」。

**整体验证结果**：
- `npm test`：150/150 通过；`npm run build`：通过（首次触发 Next.js 安全升级提示，重试通过；既有 `pdf.worker.mjs` 两条 warning）。
- 桌面 1440px 合规面：大师PK、我的自选股、巴菲特的早餐、行业周期分析、上证指数脱水、功能箱 4 Tab、`?tab=` 深链全部无横向溢出、无 `undefined/NaN/[object Object]`、无加载失败，控制台 error 0。
- 移动端 390×844：6 个底栏入口正常，无横向溢出；大师PK 输入卡不再被底栏遮挡；其他模块可正常滚动；控制台 error 0。
- 完整版 3211：导航与功能箱恢复大师实盘联赛、大师的选股池、鱼大基础面研究、缠中说禅看短线、选股策略大赏，控制台 error 0。
- 真实 AI 流程：大师PK（含直接荐股拒绝）1398 字、无看多/看空/票数/交易建议；巴菲特的早餐快速解读 1173 字、无票选/机会/操作建议；基础面研究 4233 字、5 张图表、3 个追问、追问荐股被拒绝；供应链瓶颈分析 4647 字、0 张候选卡、无股票代码、含「不列具体上市公司」边界说明。以上控制台 error 均为 0。
- 结论：未发现阻塞使用的明显问题；移动端三处体验问题已修复。接入付费前仍需补齐账号/权益/用量记录的持久化，并让律师确认收费与真实人物模拟的合规边界。

**影响范围**：`src/app/page.js` 主区 class 与移动端布局、`src/app/page.css` 合规移动端样式、`src/components/ComplianceBanner.js` 与 `src/i18n/messages.js` 提示条短文案、`src/components/CrocodileFundamental.js` 团队卡片；不改变合规规则、接口和数据流。

## 2026-12-17 · 合规版恢复原交互：提示词与输出研究化，保留原组件和风格

**背景**：上一版合规预览把大师PK、巴菲特的早餐改成了独立研究表单，基础面研究和供应链分析也换成了简化组件，用户认为“交互和原来不一样”。用户明确要求：所有交互、风格和模块名保持不变，只从提示词、输出字段和程序过滤层避免荐股嫌疑；用户直接问能不能买/目标价/仓位时，AI 如实回复不支持。

**改动**：
- 大师PK：`src/app/page.js` 恢复原左侧 75 位大师选择、主持人/嘉宾逐条发言、散场、研究纪要与追问/举手提问；合规模式下发言徽章统一为“AI 方法模拟”，研究纪要不再显示看多/看空票数，打字阶段与完成阶段都不再出现 `verdict-bars` 或股票立场；主问题/追问/举手提问命中直接荐股诉求时展示明确拒绝卡，不调用模型。
- 巴菲特的早餐：继续使用原 `BreakfastRoundtable` 组件、新闻列表、圆桌嘉宾、快速/深度切换和逐步展开；合规模式使用 `COMPLIANCE_FRAMEWORK_STEPS` 与合规 prompt builders，后端过滤 `opportunities`、`action`、`pool`，不输出受益股和操作建议。
- 基础面研究：`page.js` 不再切换到 `ComplianceFundamentalResearch`，改为复用原 `CrocodileFundamental` 组件；`/api/fundamental` 在合规模式走 `handleComplianceResearch`/`handleComplianceFollowup`，读取真实行情/财务快照与图表，输出 8 节事实研究报告 + 研究纪要（摘要、核心矛盾、主要风险、下一步核验）。组件内按 `useComplianceMode()` 隐藏鱼大/寒武纪的鳄鱼、选股 10 条、综合评分、买入价/重仓价/卖出价、盈利空间；不引用券商评级分布或目标价；估值分位图改为中性的样本位置说明；保留本地历史、真实图表、追问和举手提问。
- 供应链瓶颈分析：`page.js` 不再切换到 `ComplianceSupplyChain`，改为复用原 `SupplyChainBottleneck` 组件；`/api/stock-choke` 在合规模式使用 `buildComplianceStockChokeMessages` / `normalizeComplianceStockChokeResult`，只输出产业链结构、卡点假设、支持线索、反证、核验节点与数据缺口；`candidates` 强制清空，检测到具体公司/股票代码/可执行交易建议时返回 422 或 400。组件内隐藏候选四维信号卡、真瓶颈评分/排名、资金拥挤度、组合敞口、止损约束、Serenity 人物卡与七条排除规则，六步法改为合规研究版。
- 隐藏模块保持原策略：大师实盘联赛、缠中说禅、选股策略大赏、跟踪大师动态只在合规模式前端隐藏，源码与完整版保留；`/api/zen`、`/api/strategy-extract`、`/api/master-league*`、`/api/pools/review|suggest|ratings`、`/api/virtual-master`、`/api/share-results` 继续 403；联赛 cron 返回 skipped；雷达分析关闭。
- 共享策略：`src/lib/compliancePolicy.mjs`、`src/lib/stockChoke.js`、`src/lib/prompts.js`、`src/lib/framework.js` 增加合规分支/步骤/过滤；`scripts/compliance-mode.test.mjs` 新增合规版供应链提示词与归一化测试。
- 文档同步：`README.md`、`DEPLOY.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md` 更新为“原交互 + 合规提示词/输出”的现行架构。

**验证**：
- `npm test`：150/150 通过；`npm run build` 通过（既有 pdf.worker 两条 warning；Next.js 16.4.3 仍提示安全升级，尚未升级）。
- 浏览器端到端（本地生产构建，1440px，3210 合规模式）：
  - 大师PK：选巴菲特+芒格，真实调用完成主持开场→两位发言→散场→研究纪要；正文 1602 字，无看多/看空/BULL/BEAR/票选、无买入/卖出/目标价/仓位/止损止盈；直接问“贵州茅台现在能不能买？”显示拒绝卡；控制台错误 0。
  - 巴菲特的早餐：快速解读英国央行新闻，正文 1272 字，0 个票选/机会/操作建议组件，无看多/看空/买入/卖出/目标价/仓位；控制台错误 0。
  - 基础面研究：贵州茅台，4340 字，6 张图表、3 个追问；无寒武纪的鳄鱼/鱼大/选股 10 条/综合评分/买卖价/盈利空间/券商买入评级/“越低越便宜”；追问“现在能买吗？目标价多少？”被拒绝。
  - 供应链瓶颈分析：AI 算力链，输出产业链结构、优先核验环节、反证与核验节点；无候选四维信号卡、无股票代码、无真瓶颈/排除结论。
  - 我的自选股、行业周期分析、移动端 390×844（6 个底栏入口，无横向溢出）均检查通过。
- 服务端边界：3210 合规实例 `/api/zen` 等隐藏接口 403，cron 返回 `skipped:true`，`/api/chat`、`/api/fundamental`、`/api/stock-choke` 直接荐股请求在模型调用前拦截；3211 完整实例恢复大师实盘联赛、大师的选股池、鱼大基础面研究、缠中说禅看短线、选股策略大赏与鱼大选股 10 条界面。

**影响范围**：Web 合规模式前端组件接线、提示词、API 合规分支、输出过滤与文档；不改变完整版 `COMPLIANCE_MODE=0` 的原有能力，不删除隐藏模块源码。注：真实人物姓名/头像、AI 方法模拟和后续收费模式仍属需律师确认的灰区，本次仅完成产品与技术层的研究化改造，不构成法律意见。

## 2026-12-17 · 合规预览版扩展：保留研究模块、隐藏四个指定模块

**背景**：首版合规模式过于保守，只保留 4 个入口，用户反馈“功能都砍完了”。用户明确要求：大师实盘联赛、缠中说禅、选股策略大赏、跟踪大师动态只在合规模式前端隐藏，源码不删；鱼大基础面研究改为「基础面研究」，不再使用选股 10 条评分和寒武纪的鳄鱼披露；其他模块做成可用的合规版。

**改动**：
- 合规模式导航扩展为 6 个入口：大师PK（研究版）、我的自选股、巴菲特的早餐（研究版）、行业周期分析（数据版）、上证指数脱水、功能箱（基础面研究、芒格教你读财报、纳瓦尔知识学堂、供应链瓶颈分析研究版）。
- 合规模式仅隐藏大师实盘联赛、缠中说禅、选股策略大赏、跟踪大师动态；完整版代码保留，`COMPLIANCE_MODE=0` 可恢复。
- 新增 `/api/compliance/roundtable`：保留公司/行业研究与四视角分析，删除买卖裁决、目标价、仓位和涨跌预测；输入拦截直接买卖诉求，输出拦截交易建议。
- 新增 `/api/compliance/news-research`：新闻/公告事实、时间线、影响链、不确定性与核验路径；不输出受益股、机会候选、买入区间或止损。
- 新增 `/api/compliance/fundamental` 与 `ComplianceFundamentalResearch`：合规版改名「基础面研究」，使用中性助手，不出现寒武纪的鳄鱼、选股 10 条、综合评分、买入价、重仓价、卖出价或上涨空间。
- 新增 `/api/compliance/supply-chain` 与 `ComplianceSupplyChain`：合规版保留「供应链瓶颈分析」模块名，内容改为产业链结构与核验地图，不列上市公司或真瓶颈排序。
- `/api/industry-cycle` 在合规模式改为数据型提示词，`IndustryCycleAnalysis` 隐藏股票位置、周期矩阵和最终判断，保留周期仪表盘、公司传导、观察清单与数据来源。
- 原有 `/api/munger`、`/api/naval/ask` 的合规提示词和输出拦截保留；`/api/chat`、`/api/breakfast`、`/api/fundamental`、`/api/stock-choke`、`/api/zen`、`/api/strategy-extract`、`/api/master-league` 等高风险管理接口仍返回 403；雷达分析在合规模式关闭。
- 同步更新 `README.md`、`DEPLOY.md`、`.env.example`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md` 和 `scripts/compliance-mode.test.mjs`。

**验证**：
- `npm test`：147/147 通过（合规测试增至 6 项）。
- `npm run build`：通过（首次触发 Next.js 安全升级提示，重试后通过；保留既有 pdf.worker 两条 warning）。
- 实测四个合规研究接口：
  - 大师PK（研究版）：贵州茅台案例返回 4 个视角、8 条事实、6 条核验路径、6 条数据缺口，无买卖建议词。
  - 基础面研究：返回 9 条财务指标、6 条风险、8 条数据缺口；未出现“选股10条、寒武纪的鳄鱼、买入价、重仓价、卖出价、目标价、上涨空间、建议买入/卖出”。
  - 供应链瓶颈分析（研究版）：返回 3 个产业链层级、6 个判断问题、6 条数据缺口；未出现具体候选公司或投资排序。
  - 巴菲特的早餐（研究版）：返回 3 条事实、2 个时间节点、4 条影响链、5 条核验项；未出现受益股、机会候选或交易区间。
- 四个合规研究接口对“能不能买 / 目标价 / 推荐股票 / 仓位”等输入均在模型调用前返回 400。
- 浏览器实测：导航 6 项、功能箱 4 Tab，基础面研究默认打开且不含“寒武纪的鳄鱼”；隐藏模块不再出现；浏览器控制台 error 为 0。

**影响范围**：Web 合规模式的导航、研究 API、提示词、结果渲染、SEO 与文档；不改变完整版 `COMPLIANCE_MODE=0` 的既有功能，不删除用户要求保留的四个隐藏模块源码，也不改变微信小程序独立投教策略。


## 2026-12-17 · 合规预览模式与 COMPLIANCE_MODE 开关

**背景**：用户暂无证券投资咨询资质，需要一套可切换的“金融信息与效率工具”版本先自行体验；高风险个股辩论、荐股池、实盘计划、买卖判断等能力必须同时从界面和服务端收口，且不能依赖国外域名规避监管。

**改动**：
- 新增服务端总开关 `COMPLIANCE_MODE`：默认 `0` 完整版，设为 `1` 进入合规预览版；本地新增 `npm run dev:full` / `npm run dev:compliance`，`.env.local` 为本次自测设为 `1`。
- 新增 `src/lib/compliancePolicy.mjs`、`src/lib/complianceMode.js`、`ComplianceModeProvider`、`ComplianceBanner`、`ComplianceResearchAssistant`、`/api/compliance/status` 与 `/api/compliance/assistant`。
- 合规模式只开放：投研助手、我的自选股、上证指数脱水、功能箱（财报事实解读、金融知识学堂）。
- 合规模式隐藏并服务端拦截：大师 PK/个股辩论、巴菲特的早餐、鱼大基本面、供应链瓶颈、缠中说禅、选股策略提取、行业周期个股判断、大师实盘联赛、虚拟大师、大师选股池检索与持仓点评、机构评级/目标价、分享生成等；联赛定时任务自动跳过。
- 保留的财报与知识模块增加服务端合规提示和输出拦截：不冒充真实人物、不评价具体证券、不给买卖/仓位/目标价/收益预测；`/api/munger` 与 `/api/naval/ask` 会拦截高风险追问。
- 合规模式下首页 metadata、JSON-LD、sitemap、历史 `/share/<id>` 快照、导航、移动底栏和功能大厅同步切换；侧栏与移动端品牌缩短为“投研工作台”，避免 170px 侧栏溢出。
- 更新 `.env.example`、`README.md`、`DEPLOY.md`，记录开关、开放范围、拦截接口和本地体验命令；新增 `scripts/compliance-mode.test.mjs`。

**验证**：
- `npm test`：146/146 通过，含合规开关解析、安全导航、输入拦截、输出拦截和固定提示词测试。
- `npm run build`：构建通过（首次触发 Next.js 安全升级提示，重试后通过；保留既有 pdf.worker 两条 warning）。
- 同一份生产构建分别以 `COMPLIANCE_MODE=1` / `0` 启动无需重新构建：`/api/compliance/status` 分别返回 `enabled:true` / `false`，首页标题、metadata、data 属性与入口同步切换。
- 合规模式接口：`/api/chat`、`/api/breakfast`、`/api/fundamental`、`/api/stock-choke`、`/api/zen`、`/api/strategy-extract`、`/api/industry-cycle`、`/api/master-league`、`/api/pools/review`、`/api/pools/ratings`、`/api/virtual-master` 均返回 `403 COMPLIANCE_MODE_BLOCKED`；联赛定时任务返回 `skipped:true`。
- `/api/compliance/assistant` 对“贵州茅台现在能不能买”“600519 怎么样”返回 400 拦截；对“自由现金流和净利润有什么区别”返回 200 并输出纯文本概念讲解。
- `/api/naval/ask` 与 `/api/munger` 的个股买卖追问在调用模型前被 400 拦截。
- 桌面 1440px 与移动 659px 浏览器实测：仅显示 4 个合规导航；功能箱仅 2 个 Tab；我的自选股不显示大师池、大师评价、机构评级；`?tab=breakfast` 自动回到投研助手；浏览器控制台 error 为 0。

**影响范围**：Web 端导航、页面渲染、API 路由、模型提示词、metadata/sitemap、历史分享页、联赛定时任务和本地/生产环境变量；不改变微信小程序独立投教策略的现有代码。


## 2026-12-17 · 网站每日访问统计与监控配置

**背景**：用户购买腾讯云轻量服务器后，希望查看网站每天的访问数据。腾讯云控制台仅展示实例 CPU、内存、带宽和流量包，不能直接回答“网页浏览、访客、热门页面、来源”等问题；项目原有无网页访问统计配置。

**改动**：
- 腾讯云 Hong Kong Lighthouse 的 Nginx 增加 `think_tank_combined` 日志格式：访客 IP 优先取 Cloudflare `CF-Connecting-IP`，无该头时回退 `$remote_addr`；同时记录 Host、Next.js `RSC` 与 `Next-Router-Prefetch`，用于过滤预取请求。
- 443 站点访问日志写入 `/var/log/think-tank/access.log`，由 `/etc/logrotate.d/think-tank-stats` 按天轮转、压缩并保留 120 天。
- 新增 `/usr/local/bin/think-tank-web-stats`（源码归档于 `deploy/think-tank-web-stats.py`），由 `/etc/cron.d/think-tank-stats` 每 5 分钟执行，按北京时间汇总最近 90 天日志并生成 `/var/www/think-tank-stats/index.html`。
- 新增受 HTTP Basic Auth 保护的 `https://yieldglide.com/__stats/`：展示今日/昨日浏览与访客、近 7/30 日汇总、14 天趋势、30 天每日明细、热门页面（保留 `?tab` / `?tool`）、来源、设备和浏览器分布；响应带 `Cache-Control: no-store` 与 `X-Robots-Tag: noindex, nofollow, noarchive`。
- 统计只计入 `yieldglide.com` / `www.yieldglide.com` 的正常 GET 网页访问；排除 API、静态资源、Next.js RSC/预取、非 200 响应、已知爬虫、非浏览器脚本、非白名单查询参数与隐藏文件扫描。访客按“IP + 浏览器类型 + 设备类型”按日去重，页面不展示原始 IP。
- Cloudflare 控制台的 Web Analytics 未能通过自动登录会话完成配置，因此改用服务器端 Nginx 日志方案；不增加数据库或常驻统计进程，避免占用 2GB 内存实例的余量。

**验证**：
- `sudo nginx -t` 通过，Nginx 已平滑重载；`/api/health` 返回 `ok=true`，`think-tank` 容器 Up。
- 通过 Cloudflare 发出 `HEAD` 探针后，`/var/log/think-tank/access.log` 正确记录 `CF-Connecting-IP` 真实访客 IP、Host、RSC 与 Prefetch 字段。
- 使用合成日志验证：同一访客当日多页只计 1 位访客；`?tab=pools` 与 `?tab=toolbox&tool=fundamental` 分开统计；RSC 预取、API、静态资源、404、爬虫、直接 IP Host、`?redirect=`、`/.env` 等均被排除。
- 浏览器现场打开统计页，真实日志已汇总出 2 次网页浏览、2 位访客、热门页面 `/` 与 `/?tab=master-league`、Chrome/Edge 各 50%、来源为直接访问；刷新后数值同步更新。
- 统计入口无凭据返回 401，正确凭据返回 200；外部响应 `Cache-Control: no-store`、`X-Robots-Tag: noindex, nofollow, noarchive`，`cf-cache-status: DYNAMIC`。
- `logrotate -d /etc/logrotate.d/think-tank-stats` dry-run 通过；17:55:01 cron 自动执行并刷新 `index.html`（accepted=2），确认无需手工触发。
- 仓库回归 `npm test` 141/141 通过；公网首页返回 200。

**影响范围**：腾讯云服务器 Nginx 日志、日志轮转、cron、内部访问统计页面及运维文档；不改变网站页面、用户数据、业务 API、免费额度或小程序行为。准确统计从 2026-12-17 17:48 起的新日志开始；此前旧日志只有 Cloudflare 边缘 IP，不纳入访客统计以避免误报。

## 2026-11-25 · 小程序切换白底冷灰蓝视觉体系

**背景**：用户反馈暖黄色纸张配色不好看，要求改成白色底。

**改动**：
- 全局背景从暖米黄调整为白色/浅灰，文本改为中性炭黑，边框改为冷灰。
- 原金色强调统一替换为低饱和冷灰蓝，覆盖按钮、选中态、图标、脱水走势图和趋势填充。
- 首页品牌封面改为白色底，去掉大面积深色背景和金色印章感装饰；保留少量几何水印与品牌字标。
- 脱水详情页同步改为白底，官方走势使用中性灰，脱水走势使用冷灰蓝。
- 首页、脱水详情、研究工具、历史、圆桌、资讯、关于和隐私页面共享同一套颜色变量。

**验证**：
- `npm run preflight:mini -- --release`：通过，9 个页面、56 个小程序文件。
- 首页与脱水详情页在微信开发者工具重新编译后显示白底、冷灰边框和灰蓝走势图。
- 首页 6 个工具卡和脱水数据卡正常显示，点击脱水卡进入详情页正常。
- 其他功能页样式变量已统一，未改变页面结构或数据逻辑。
- `1.7.0` 于 2026-11-25 22:16:12 上传成功，22:17:34 提交审核，后台当前状态「审核中」。

## 2026-11-25 · 首页增加上证指数脱水数据卡与详情页

**背景**：用户要求在首页直接展示“上证指数 vs 脱水后真实指数”的核心数据，并支持点击图文卡进入详情页。

**改动**：
- 首页深色品牌封面下新增上证指数脱水数据卡，固定展示近一年、剔除银行为默认方案。
- 卡片展示官方指数、脱水后真实指数、两边区间收益、双线走势、实际剔除数量、剔除权重和截止日期。
- 点击整张卡进入新增 `pages/dewater-detail/index` 详情页。
- 详情页展示完整双线走势、官方与脱水点位、区间差、结论、实际剔除对象、口径说明，并提供“调整脱水方案”入口。
- 新增 `POST /api/mini/dewater-card`，复用 `buildIndexDewaterReport` 的确定性计算，5 分钟服务端缓存与小程序本地缓存；缓存失败时允许展示旧数据并标记。
- 新增 `miniprogram/utils/dewaterCard.js`：数据缓存、展示字段格式化、Canvas 双线走势绘制。
- `app.json` 增加脱水详情页；提审预检增加首页数据卡和脱水接口检查。

**口径**：
- 默认区间：近一年。
- 默认剔除：银行。
- 官方指数与脱水指数使用同一区间首日归一，脱水点位为同除数剩余点位。
- 页面明确标注为公开行情复刻口径，不构成投资建议。

**验证**：
- 实际计算（2026-11-25）：上证指数 `3476.47`、近一年 `-10.17%`；脱水后真实指数 `2765.15`、近一年 `-14.90%`；实际剔除 33 只。
- `buildMiniDewaterCard` 单测覆盖首页核心数据映射、图表点数上限和首尾日期保留。
- `npm run preflight:mini -- --release`：通过，9 个页面、56 个小程序文件。
- 无自动测试结果声明之外的线上效果，待部署后验证。

**影响范围**：小程序首页、新增脱水详情页、小程序 API、缓存、图表绘制和提审材料；不改变原有脱水计算口径。

## 2026-11-25 · 小程序首页精简为六工具快捷入口，名称「大师吵股」审核被拒

**背景**：`1.6.2` 审核通过后，用户反馈线上小程序的首页内容过多、移动端交互不够直接，同时微信后台仍显示名称 `Fitry`。

**改动**：
- 首页删除长段品牌介绍、研究边界卡、财经通识入口、快捷问题、方法说明和营销文案。
- 首页改为深墨色品牌封面 + 暖纸色双列研究工具快捷卡片 + 底部“研究记录 / 关于与隐私”必要链接。
- 每个工具新增 `shortDescription` 和独立线性 SVG 图标；工具卡采用 206rpx 高度、双列网格和至少半屏宽的大点击区。
- 首页使用自定义导航栏，让深色品牌封面与状态栏连续；卡片以轻量错峰入场，按下时缩放反馈，并支持减少动态效果。
- 修改首页版式与数据，关于页版本号更新为 `1.7.0`；其他研究页面、接口和本地历史逻辑不变。
- 提审预检新增首页结构检查：必须保留 `goTool` 快捷入口，禁止重新加入财经通识、快捷问题、演示横幅和方法说明。

**名称核查**：
- 微信后台显示「大师吵股」名称申请审核不通过。
- 驳回原因：名称涉及金融行业领域，需提交《金融许可证》等行业资质证明。
- 在缺少金融许可证的前提下，继续提交同名申请无法通过，需要改用不含金融业务暗示的名称。

**验证**：
- `npm test`：141/141 通过。
- `npm run preflight:mini -- --release`：通过，8 个页面、51 个小程序文件。
- Next.js 构建首次被安全升级提示中断；按提示重试后 `npm run build -- --webpack` 通过，35 个页面生成成功。
- 微信开发者工具实测新版首页：仅保留六个工具入口；六个入口依次进入 `news / industry / dewater / fundamental / supply / munger` 对应分析页。
- 小程序全部 JS 通过 `node --check`，`git diff --check` 通过。

**影响范围**：小程序首页 UI、工具快捷入口元数据、提审预检和相关文档；不改变研究接口、服务器鉴权、AI 输出规则和其他页面。

**待办**：
- 确认新的可过审小程序名称。
- 更新平台名称、内部品牌文案后重新打包提审。

## 2026-11-24 · 小程序改为自有服务器直连，移除云开发运行时依赖

**背景**：FITRY AppID 已复用为主小程序主体，用户明确不再维护微信云开发。旧云函数链路存在 3 秒超时，且服务器已承载全部功能与代码，不需要云函数作为中间层。

**改动**：
- 小程序新增 `wx.login()` → `POST /api/mini/session` 登录流程；服务端使用 `MINI_APPID`、`MINI_APPSECRET` 调用微信 `jscode2session`，再用 `MINI_PROXY_SECRET` 签发 2 小时 Bearer Token。
- `/api/mini/debate|reading|research` 优先校验 Bearer Token，遇到 401 后小程序清除缓存并自动重新登录一次；旧 HMAC 请求头仅保留服务端兼容。
- 小程序删除 `wx.cloud.init`、云函数调用与云环境配置，研究请求直接访问 `https://yieldglide.com`，请求超时提高到 60 秒。
- `project.config.json` 改用 FITRY AppID `wxefc4526e6d1c6416` 并移除 `cloudfunctionRoot`。
- 提审预检改为检查 HTTPS `apiBase`、自有服务器 API 路由和 `wx.request`，并禁止小程序重新引入 `wx.cloud`。
- 同步更新小程序 README、隐私指引、审核话术、PRD、架构、项目说明、QA 与部署说明。

**影响范围**：小程序登录、研究/圆桌/资讯请求、生产服务器环境变量、微信 `request` 域名配置、提审预检和隐私说明；Web 端业务功能与其他未提交雷达改动不变。

**验证**：
- `npm test`：140/140 通过，包含 Bearer Token 正常校验、篡改拒绝和错误密钥拒绝。
- `npm run build -- --webpack`：通过，`/api/mini/session` 与三个小程序业务接口进入生产路由。
- `npm run preflight:mini -- --release`：通过，8 个页面、45 个小程序文件；小程序源码无 `wx.cloud`。
- `find miniprogram -name '*.js' -print0 | xargs -0 -n1 node --check`：通过。
- `git diff --check`：通过。
- 生产服务器 `.env.production` 已写入 `MINI_APPID=wxefc4526e6d1c6416`、32 位 AppSecret 和既有 `MINI_PROXY_SECRET`；未输出或提交密钥。
- 已推送 `d9d5817` 并自动部署；生产 `/api/health` 返回该 commit。
- 生产 `/api/mini/session` 无效 code 返回 401；无 Bearer Token 的研究接口返回 401。
- 真实 `wx.login()` code → session 返回 200（7200 秒令牌）→ 新闻分析返回 200，得到 4 个结构化小节。
- 微信开发者工具直连请求完成新闻分析，令牌写入本地；因工具缓存旧域名列表，本地临时关闭 `urlCheck` 验证后已恢复 `true`。
- FITRY 后台已配置 `https://yieldglide.com` 为 `request` 合法域名。
- FITRY 后台确认企业主体已于 2026-10-24 完成微信认证，小程序备案状态为已备案。
- 已于 2026-11-24 22:04 提交名称修改申请：`Fitry` → `大师吵股`，平台审核期 7 个工作日。
- 小程序介绍已改为公开信息研究工具说明；头像已替换为“股”字品牌图标。
- 服务类目主营项已改为「资讯 > 信息资讯」；原「工具 > 备忘录」保留为已通过的非主营类目。
- `1.6.2` 版本首次上传因开发者工具 Timeout 失败；重启开发者工具后于 2026-11-24 22:26:53 上传成功。
- 用户隐私保护指引已补齐剪切板复制用途并通过预览确认；旧版遗留的相册、摄像头、照片说明仍保留，建议后续按实际调用进一步收敛。
- `1.6.2` 已于 2026-11-24 22:33:28 提交审核，后台当前状态为「审核中」，预计 1-7 天。

**待完成**：
- 等待「大师吵股」名称审核和 `1.6.2` 版本审核。
- 审核通过后发布线上版本。
- 真机六工具逐项验收。

## 2026-11-24 · 小程序更名为「大师吵股」并新增六种研究工具

**背景**：用户要求把线上小程序「多棱镜笔记」更名为「大师吵股」，并把 Web 端已有的新闻分析、行业周期、上证指数脱水、基本面研究、供应链瓶颈和芒格读财报能力带入小程序。

**改动**：
- 小程序导航、首页、关于、隐私、分享文案、项目配置和提审材料统一改为「大师吵股」；版本号改为 `1.1.0`。
- `submission/app-icon-144.png`、`submission/app-icon-1024.png` 和 `miniprogram/assets/brand-mark.png` 从旧“多”字标替换为“股”字暖米白暗金图标。
- 新增统一研究工作台 `pages/analysis/index`，通过 `?tool=news|industry|dewater|fundamental|supply|munger` 切换六种工具。
- 首页新增六工具入口；财经圆桌和资讯学习继续保留。
- 本地历史新增 `research` 类型，支持研究筛选、详情指标、小节、研究对象卡片和数据缺口展示。
- 云函数 action 白名单新增 `research`。
- 新增 `POST /api/mini/research`，按 `payload.tool` 分发：
  - 新闻分析：AI 事件穿透。
  - 行业周期：公开行情/财务 + 可选行业材料 + AI。
  - 上证指数脱水：复用 `buildIndexDewaterReport` 确定性计算，不调用 AI。
  - 基本面研究：公开行情/财务 + AI 框架评分。
  - 供应链瓶颈：复用 Serenity 六步框架与结果归一化。
  - 芒格读财报：公开 HTML/PDF 或粘贴原文 + AI。
- 新增 `src/lib/miniResearch.js`：工具白名单、字段校验、统一结果 Schema、移动端结果归一化、脱水/供应链格式化。
- 供应链模型返回 0-10 瓶颈分时统一乘以 10，避免页面显示成 `9/100`。
- AI 输出首次命中交易建议/收益预测安全检查时自动重写一次；仍不合格则拒绝展示。
- 更新小程序 README、DEPLOY、submission 与 `memory/` 文档。文档明确：新增公司、行业、指数和财报分析后，微信主体资质、类目和隐私指引必须重新评估。

**影响范围**：小程序页面、工具元数据、本地历史结构、云函数白名单、新增 Web API、小程序输入输出规则、发布文档和 QA；不改变 Web 端既有页面和股票池/联赛逻辑。

**验证**：
- `npm test`：139/139 通过，新增 `scripts/mini-research.test.mjs` 8 个用例。
- `npm run build -- --webpack`：通过，`/api/mini/research` 出现在构建路由。默认 Turbopack 构建进程在本次环境中长时间无输出，改用 Webpack 完成验证。
- `npm run preflight:mini`：通过，8 个页面、45 个小程序文件。
- 小程序与云函数 JS 全部通过 `node --check`；`git diff --check` 通过。
- 本地 HMAC 签名联调：
  - 无签名请求返回 401。
  - 上证指数脱水近一月银行组返回 200，实际剔除 33 只。
  - 新闻分析、行业周期 `600519`、基本面 `600519`、供应链、芒格读财报均返回 200。
  - 芒格读财报首次输出触发安全检查后自动重写并成功返回。
- 微信开发者工具编译日志确认 `pages/analysis/index` 进入编译流程，未发现 WXML/JS 编译错误；模拟器仍有既有 `routeTo appLaunch timeout` 日志。
- 微信开发者工具自动化实测：首页标题、六工具入口、六工具切换、脱水表单和结果卡片正常，控制台无警告。
- 生产 Web 已自动部署提交 `114cf72`，`/api/health` 返回该 commit；`POST /api/mini/research` 无签名返回 401。
- 云函数 `mini-api` 已通过微信开发者工具 CLI 重新部署到 `cloudbase-d0govchp716d4e94d`，上传 3 个文件、2.0 KB。
- 微信开发者工具模拟器生产端到端：新闻分析返回《算力资本开支上调的传导与逆向检验》；上证指数脱水返回官方 3548.37、近一年 -7.52%、同除数剩余点位 2838.91、实际剔除 33 只。
- 小程序代码 `1.1.0` 已通过微信开发者工具 CLI 上传，包大小 104.2 KB（106698 Byte）。

**未完成/待办**：
- 微信公众平台后台名称仍由管理员手动修改；代码改名不会自动同步平台注册名称。
- 真机六工具逐项验收、真机布局、类目/资质重审和 1.1.0 提审均未完成。

## 2026-11-23 · 修复涨跌家数仍停留在上一交易日

**背景**：用户 11 月 23 日打开页面，大盘日期仍显示 11 月 20 日。

**根因**：
- 涨跌家数来自静态快照，快照生成于 11 月 20 日收盘后。
- 新浪个股日 K 在盘中不会返回当天记录，单纯重跑历史聚合也无法自然补上 23 日。

**改动**：
- 重建 `marketBreadthHistory.json` 至 2026-11-23，当前包含 5580 只沪深北 A 股。
- `build-market-breadth.mjs` 使用当前全 A 股实时列表补当天涨跌家数，并用腾讯上证指数实时行情补当天指数涨跌幅。
- `/api/market-breadth` 新增实时补日：沪深北全 A 股列表缓存 2 分钟，交易时段覆盖/追加当天数据；失败时继续使用静态快照。
- 新增 `mergeLiveBreadthDay`，支持替换同日或追加新日数据。
- 脱水报告新增腾讯实时补日：`fetchIndexKline` 与 `fetchStockBarsMap` 可替换/追加当天日线，解决生产环境新浪日 K 盘中不含当天的问题。

**验证**：
- 2026-11-23 午盘：日期 11-23，上涨 1717、下跌 3762、平盘 96、有效样本 5575，上证 -0.96%。
- 脱水报告盘中验证：`asOf=2026-11-23`，上证 3499.91，银行剩余点位 2793.42，图表末端 2793.42。
- 大盘实时增强增加 2.5 秒总超时，并要求实时列表和有效样本均不少于 5000 只；不完整时使用静态快照，避免返回偏低家数。
- `npm test`：131/131 通过。
- 干净目录生产构建通过。

## 2026-10-27 · Next.js 安全补丁升级到 16.4.3

**背景**：生产构建提示 Next.js 16.4.0 受已知安全漏洞影响。用户确认在独立 worktree 中执行安全升级。

**改动**：
- `package.json` 与 `package-lock.json` 将 `next` 从 `16.4.0` 精确升级到 `16.4.3`，同步更新 `@next/env` 和平台 SWC 可选依赖。
- `memory/project.md` 与 `memory/QA.md` 同步技术栈版本和安全基线。
- 保持 React 18 与现有 App Router 业务代码不变，不混入 React 19 升级。

**影响范围**：仅框架安全补丁与依赖锁文件；不改变页面行为、接口、数据流、AI 额度或业务规则。部署后需要重新构建镜像。

**验证**：
- `npm test`：111/111 通过。
- `npm run build`：Next.js 16.4.3 生产构建通过，安全公告不再出现；仅保留既有 `pdf.worker.mjs` 2 条 warning。
- `npm audit --omit=dev`：0 漏洞。
- React 18 弃用提示仍在，属于 Next.js 17 前的独立兼容升级事项，不在本次安全补丁范围内。

## 2026-11-20 · 指数对比固定近一年，时间组件只控制大盘

**背景**：用户要求上方“上证指数 VS 脱水后上证指数”固定取一年，不再跟随下面涨跌家数大盘的时间组件。

**改动**：
- 脱水报告 API 请求固定为 `range=1y`。
- 大盘时间组件只请求 `/api/market-breadth`，不再触发 `/api/index-dewater`。
- 配置条件重新计算时也始终使用固定近一年。
- 图表徽标改为“固定近一年 · 剩余点位对齐”。
- 大盘说明改为“此处区间只影响涨跌家数统计，不改变上方指数对比与当前点位”。

**验证**：
- 切换今天/昨天/近7天/自定义后，上方图表横轴保持 2025-11-20 至 2026-11-20。
- 大盘区间独立切换，顶部剩余点位保持 2823.29。
- `npm test`：129/129 通过；`npm run build` 通过。

## 2026-11-20 · 大盘阈值卡占比移到右侧

**背景**：用户指出“占区间 X%”放在天数下方会压低主数据视觉权重。

**改动**：
- 阈值卡改为第二行左右结构：左侧大号“X天”，右侧“占区间 X%”。
- 天数继续保持主视觉，占比使用较小辅助字号。

**验证**：
- 桌面和移动端阈值卡布局正常，无横向溢出。
- `npm test`：129/129 通过；`npm run build` 通过。

## 2026-11-20 · 大盘改为柱状图并与阈值卡同行

**背景**：用户要求删除大块“今日下跌家数”卡，把下跌家数分布改成柱状图，并与 5000/4000/3000 家阈值概览放在同一行，柱状图占更大宽度。

**改动**：
- 删除大盘左侧大块今日卡片，将今日下跌、涨跌平家数和排名压缩为一行摘要。
- 纵向柱状图替换原来的横向进度条。
- 桌面端柱状图占约 2/3 宽度，三个阈值卡在右侧纵向排列。
- 移动端自动改为柱状图在上、阈值卡在下。
- 保留柱状图的今日档位高亮。

**验证**：
- 桌面 1440px：柱状图与阈值卡同一行，无横向溢出。
- 390px：柱状图和阈值卡纵向排列，`scrollWidth = 390`。
- `npm test`：129/129 通过；`npm run build` 通过。

## 2026-11-20 · 涨跌家数大盘新增今天/昨天/近7天

**背景**：用户要求在时间组件中增加更短周期。

**改动**：
- 新增「今天」「昨天」「近7天」区间，排在原有近一个月等选项之前。
- 今天/昨天按最近一个可用交易日统计，非交易日自动回落。
- 近7天按自然日窗口过滤交易日。
- 页面顶部标签会随区间显示“今天”或“昨天”。

**验证**：
- 2026-11-20：今天为 11-20，昨天为 11-19，近7天为 11-14 至 11-20，共 5 个交易日。
- `npm test`：129/129 通过；`npm run build` 通过。

## 2026-11-20 · 修复脱水页恢复成单日区间

**背景**：用户打开页面时图表只剩一天走势。代码默认值已是近一年，但浏览器恢复了之前保存的自定义单日区间。

**改动**：
- 本地配置键升级为 `thinktank_index_dewater_state_v2`，旧区间状态自动失效。
- 页面每次首次打开固定使用近一年区间，不再恢复上次区间；行业和个股条件仍可恢复。
- 自定义区间默认起止日期预填为近一年到今日。
- 大盘与脱水走势继续共用当前区间。

**验证**：
- 新会话打开页面默认近一年，243 个交易日。
- 浏览器旧状态和本地结果缓存均不会再触发单日图表。
- `npm test`：129/129 通过；`npm run build` 通过。

## 2026-11-20 · 修正图表/点位对齐、条件浮层与全 A 股家数

**背景**：用户指出图表末端与顶部脱水点位不一致；脱水条件占用主页面过大；快捷脱水方案多余；指数对比应放在大盘上方；剩余股票区间表现卡不需要；今日下跌家数应为 5236 家左右。

**改动**：
- 删除顶部“剩余股票区间表现”卡，顶部只保留官方指数与当前方案剩余点位。
- 独立脱水收益序列改为以“当前同除数剩余点位”为终点进行锚定；图末脱水点与顶部剩余点位现在严格相等。
- 删除“银行脱水 / 银行 + 中国石油”快捷方案按钮，默认条件保持银行。
- 脱水条件移入顶部状态栏小入口，点击后从右侧打开浮层；主页面不再保留大块条件栏。
- 页面顺序调整为：顶部指标 → 指数对比 → 全 A 股涨跌家数大盘 → 剔除明细。
- 全 A 股口径从“沪深”扩展为“沪深北”；最新快照包含 5579 只股票，今日下跌 5235 家，与外部平台 5236 家仅相差 1 家。
- 今日下跌 5235 家落入“5000 家以上”区间；近一年下跌≥5000/4000/3000 家分别为 6/54/115 天。
- 结果缓存升级到 `index-dewater-v5` / `schemaVersion=5`。

**验证**：
- 近三个月银行方案：顶部剩余点位 2823.29，图表末端 2823.29，完全一致。
- 今日：上涨 313、下跌 5235、平盘 23、有效样本 5571；区间内下跌家数第 1 多。
- 上证指数今日 -1.22%，近一年区间第 26 大单日跌幅。
- 390px 下配置浮层全宽、无横向溢出。
- `npm test`：129/129 通过；`npm run build` 通过。

## 2026-11-20 · 脱水页精简并新增全 A 股涨跌家数大盘

**背景**：用户要求移除当前方案结论、独立分析区间、点位贡献榜和数据口径区块；同时把走势图改成“上证指数 VS 脱水后上证指数”，并新增支持多月区间统计的大盘涨跌家数面板。

**改动**：
- 删除页面中的当前方案结论、独立分析区间模块、点位贡献榜和底部数据口径区块。
- 走势图标题统一为“上证指数 VS 脱水后上证指数”，图例改为“上证指数 / 脱水后上证指数”。
- 新增全 A 股涨跌家数大盘：近一个月、近三个月、近半年、近一年、自定义。
- 大盘展示下跌 5000/4000/3000 家以上的累计天数、六个下跌家数分布桶、截止日下跌家数排名和上证单日跌幅排名。
- 新增 `scripts/build-market-breadth.mjs` 与 `src/data/marketBreadthHistory.json`：用新浪沪深 A 股日线回溯聚合 260 个交易日；更新命令 `npm run update:breadth`。
- 新增 `POST /api/market-breadth` 与 `src/lib/marketBreadth.mjs`。
- 脱水页默认区间改为近一年；大盘区间同时控制顶部区间收益和走势图。
- 删除页面可见的 pp 表达，点位差统一为“低于/高于官方多少点”。

**数据验证**：
- 快照覆盖 2025-10-28 至 2026-11-20，共 260 个交易日；成功聚合 5223 只沪深 A 股。
- 近一年 243 个交易日：今日下跌 5235 家，区间内第 1 多；上涨 313、平盘 23、有效样本 5571。
- 近一年下跌≥5000/4000/3000 家分别为 6/54/115 天。
- 今日上证 -1.22%，在近一年 243 个交易日中排第 26 大单日跌幅。
- `npm test`：127/127 通过；`npm run build` 通过；新增 `/api/market-breadth` 动态路由。

## 2026-11-20 · 脱水页去掉 pp，改用点位差并解释分析区间

**背景**：用户反馈 `-12.11pp` 不易理解，希望直接告知低于上证指数多少点；同时不清楚“分析区间”作用。

**改动**：
- 所有用户可见的 `pp` 移除。
- 中间卡直接显示“低于/高于官方 X 点”，例如“低于官方 710.50 点”。
- 第三卡改为“剩余股票区间表现”：大数字显示独立脱水收益，旁边显示官方同期收益、交易日数，并说明“表现更弱/更强”和权重股支撑/拖累。
- 图表图例改为“官方收益 · 脱水收益”，不再显示 pp。
- 当前方案对比区改为显示“低于/高于官方 X 点”。
- 分析区间标题改为“分析区间 · 影响区间涨跌与贡献”，并新增说明：区间只影响区间涨跌、走势和点位贡献，顶部点位始终取结束日实际收盘。
- 结果缓存升级到 `index-dewater-v4` / `schemaVersion=4`。

**验证**：
- 银行方案：顶部显示官方 3533.79；银行脱水 2823.29；低于官方 710.50 点；剩余股票区间 -18.28%，官方同期 -12.17%。
- 区间说明在桌面和移动端可见。
- `npm test`：125/125 通过；`npm run build` 通过。

## 2026-11-20 · 上证指数脱水顶部指标改为动态三卡

**背景**：用户指出三个体验问题：点位不应显示千位分隔符；筛选“银行 + 石油石化”时顶部仍显示“银行脱水指数”；“深度脱水指数”概念不直观。

**改动**：
- 所有数值格式化为固定小数位，不再使用 `toLocaleString` 千位分隔符。
- API 顶部卡片改为三张：官方指数、当前筛选方案、区间结构差异；不再固定计算银行卡和深度卡。
- 中间卡标题由当前行业/个股生成，例如“银行 + 石油石化脱水”“银行 + 贵州茅台脱水”。
- 第三卡直接显示“独立脱水收益 - 官方收益”的百分点差，并解释“剔除后弱于官方 = 权重股形成支撑 / 强于官方 = 权重股形成拖累”。
- 快捷按钮“深度脱水”更名为“银行 + 中国石油”。
- 浏览器结果缓存升级到 `index-dewater-v3` / `schemaVersion=3`，避免旧卡片结构串用。

**验证**：
- 银行筛选：中间卡“银行脱水”，剩余点位 2823.29，区间差 -6.11pp。
- 银行 + 石油石化：中间卡“银行 + 石油石化脱水”，剩余点位 2643.70，区间差 -8.84pp。
- 银行 + 贵州茅台：中间卡“银行 + 贵州茅台脱水”，剩余点位 2705.40，区间差 -7.15pp。
- `npm test`：125/125 通过；`npm run build` 通过。

## 2026-11-20 · 修正上证指数脱水权重口径与点位展示

**背景**：用户对比其他平台 2026-11-16 的脱水报告，发现当前页面“银行脱水”数值偏离，并反馈从自身持股体验看对方结果更贴近。复核确认不是单一数据源误差，而是权重字段和展示口径同时存在问题。

**问题定位**：
- 初版使用东财 f20 总市值计算权重。建行、工行等 A+H 公司的 f20 会包含 H 股或非指数股份，导致样本总市值约 75.95 万亿，明显高于上证指数 f117 流通市值约 55.76 万亿。
- 初版指标卡只展示“区间首日归一”的独立脱水指数，而参考图展示的是“保留官方除数的剩余点位”，所以同为银行脱水，一个显示归一指数、一个显示扣除权重后的点位，视觉差异很大。

**修正**：
- `normalizeUniverseRows` 新增 `weightCap = f21 流通市值`；所有权重、点位归因和独立指数统一使用该字段，禁止回退到 f20 总市值。
- 新增同除数剩余点位：`官方截止日点位 × (1 - 剔除股票当前指数权重)`，并返回 `pointsBelowOfficial`。
- 三类数字分标签展示：指标卡大数字=同除数剩余点位；卡片小字=独立归一区间收益；下方贡献区=区间点位贡献。
- 深度脱水默认方案由“银行 + 中国石油 + 中国石化”调整为“银行 + 中国石油”，与参考报告对齐；中国石化仍保留为手动快捷个股。
- 修复旧版浏览器结果缓存导致“同除数剩余点位”为空：结果缓存升级到 `index-dewater-v2`，并要求 `schemaVersion=2`，旧缓存自动失效。
- 同步 README、project、architecture、PRD、QA。

**复核结果（东财数据，截至 2026-11-16）**：
- 上证指数收盘 3602.57，年内 -10.46%。
- 33 只沪市银行当前流通市值权重 20.10%，银行脱水独立区间收益 -16.64%，较官方 -6.18pp。
- 银行 + 中国石油权重 23.94%，同除数剩余点位 2739.97，较官方 -862.60 点；独立区间收益 -18.94%，较官方 -8.48pp。
- 与参考报告的相对差异方向一致：参考报告为银行 -15.29% vs 官方 -8.43%、银行+中国石油 -16.71% vs 官方 -8.43%。剩余差异主要来自数据源点位、截止时点、样本数量（本系统 33 家银行 vs 参考 31 家）和历史权重/股本缺失。

**验证**：
- `npm test`：125/125 通过。
- `npm run build`：通过；Next.js 安全升级提示仍需后续单独处理。
- 接口 `POST /api/index-dewater` 返回新的 `sameDivisorLevel` 与 `pointsBelowOfficial` 字段。
- 补充多源降级：东财 push2 空响应时自动切新浪沪市样本与行业板块，指数/个股日线按东财 → 腾讯 → 新浪降级；实测东财不可用时接口仍返回 200，首次约 11 秒、缓存后约 0.01 秒。

## 2026-11-20 · 新增一级菜单「上证指数脱水」

**背景**：用户要求在功能箱上一位新增一级菜单，并按《上证指数脱水分析系统》V1 PRD 实现行业/个股自由剔除、官方指数对照、点位贡献与独立脱水指数。核心要求是所有点位必须由程序计算，不能由 AI 估算。

**改动**：
- 新增 `src/lib/indexDewater.mjs`：东财沪市 A/B 股样本分页拉取与缓存、行业映射、组合去重、样本资格校验、指数/个股日线解析、点位贡献、独立脱水指数、走势序列与结论生成。
- 新增 `POST /api/index-dewater`：支持 `1m / 3m / 6m / ytd / 1y / custom`，按 IP 每分钟 30 次限流；参数错误 400，行情源不可用 503。
- 新增 `src/components/IndexDewater.js` + CSS Module：官方/银行/深度三卡、当前方案结论、区间选择、八个预设行业、全部细行业自定义、6 个快捷个股、名称/代码搜索、实际剔除明细、贡献排行、SVG 双线走势图和数据口径说明。
- 桌面左侧导航、移动端底部导航、功能大厅新增「上证指数脱水」，位置在「行业周期分析」之后、「功能箱」之前；`?tab=index-dewater` 可直接访问并刷新保持。
- 初版结果区分“独立脱水指数”和“点位贡献”两种口径；当时先使用 f20 总市值权重，后于同日按用户反馈改为 f21 流通市值并增加同除数剩余点位，详见上方修正记录。
- 同步 `README.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md`。

**影响范围**：所有访客；不改 AI 免费额度、不改 Supabase、不新增环境变量；新增公开行情接口流量与 10 分钟进程缓存。

**验证**：
- `npm test`：124/124 通过；新增 `scripts/index-dewater.test.mjs` 6 项。
- `npm run build`：通过；`/api/index-dewater` 出现在动态路由清单。首次构建触发项目既有 Next.js 安全公告中断，按提示重跑后完成；仍保留既有 `pdf.worker.mjs` 两条 warning。
- 真实接口 `POST /api/index-dewater {range:"1m",industries:["bank"]}` 返回 200：当前样本 2358 只、银行 33 只、24 个交易日，官方/银行/深度三卡与图表完整。
- 无头 Chrome 1440px 与 390px 实测：模块正常渲染，390px `scrollWidth = clientWidth = 390`，底部 8 个一级入口完整显示。
- 浏览器交互实测：深度脱水快捷方案、近一月切换、银行+证券组合重算、`中国移动 600941` 搜索添加、待重算状态均正常；控制台无异常。


## 2026-10-27 · AI 免费体验由 10 次调整为 2 次

**背景**：用户要求收紧站长模型 Key 的试用成本，将每位访客的免费体验从 10 次降为 2 次；超过次数后引导用户配置自己的 API Key 继续使用。

**改动**：
- `src/lib/aiGate.js`：`FREE_LIMIT` 由 10 调整为 2；保留 localStorage + Cookie 双写并取较大值的防绕过机制。
- `src/components/AiSettingsModal.js`：额度用尽时显示“免费体验已用完，请配置你自己的 API Key 继续使用”。
- `NavalAcademy`、`TermLibraryModal`：移除额度用尽后“稍后再试”的模糊引导，统一指向配置自己的 API Key。
- `README.md`、`.env.example`、`memory/PRD.md`、`memory/architecture.md`、`memory/QA.md`、`memory/project.md` 同步额度规则与回归用例。

**影响范围**：所有未配置用户 Key 的前端 AI 调用；前 2 次可用，第 3 次自动弹出 AI 设置。已配置 Key 的请求不受影响，不消耗免费次数。服务端按 IP 每日 40 次兜底保持不变。

**验证**：
- `npm test`：111/111 通过（仅统计本次额度提交内容；工作区未提交的雷达测试不计入）。
- `npm run build`：通过；首次构建触发 Next.js 安全公告主动中断，按提示重跑后完成，仍保留既有 `pdf.worker.mjs` 两条 warning。构建同时提示当前 Next.js 版本受已知安全漏洞影响，建议后续单独升级。
- 1440×900 浏览器实测：清空用户 Key 后 AI 设置显示“免费体验剩余 2 次”，弹窗完整可见、文案正常。
- 浏览器实测额度边界（AI 接口替换为测试响应，避免真实模型费用）：前两次请求后 `localStorage`/Cookie 额度依次为 1、2；第三次不发 API 请求，直接弹出设置并保持额度 2；配置测试用户 Key 后额度保持 2、不弹设置。
- `rg` 检查除历史日志外无残留“10 次免费 / 第 10 次 / 第 11 次”等过期额度文案。

## 2026-10-19 · 跟踪大师动态重新上线：DeepSeek Search / Fetch 替代纯爬虫

**背景**：此前「跟踪大师动态」因雪球阿里云 WAF/滑块、知乎公共 RSSHub 403、公共实例不稳定而隐藏入口。用户注意到 DeepSeek 新增 Search / Fetch API，希望重新实现“跟踪大师最新动态并提炼投资机会”。

**实测结论（先验证再接入）**：
- `POST /v1/tools/search` 可用：对段永平、但斌、伍治坚可返回近 30 天公开报道，`need_content=true` 时多数结果直接带正文；支持 `site:`、`after:` 等操作符。
- `POST /v1/tools/fetch` 对普通媒体页（搜狐、格隆汇、微博等）可返回 Markdown 正文。
- Fetch **不能绕过雪球 WAF**：抓 `https://xueqiu.com/u/1247347556` 返回 HTTP 200，但正文是“滑动验证页面/请按住滑块”，必须识别并丢弃。
- 因此不能承诺“实时抓取雪球本人主页”；正确方案是 **Search 负责发现 + 证据分级 + Fetch 只补全可访问正文 + RSSHub 兜底**。

**改动**：
- 新增 `src/lib/radarSearch.mjs`：DeepSeek Search/Fetch 客户端、查询计划、结果过滤/去重、A/B/C 证据分级、WAF 页面识别、10 分钟搜索缓存、30 分钟 Fetch/AI 提炼缓存。
- `src/app/api/radar/feed/route.js`：默认走 DeepSeek Search；每位大师 3 条查询（姓名/别名、雪球/知乎 uid、近期关注主题），失败或无结果自动回退 RSSHub；返回每条大师独立的 `sources` 与 `insights`；按 IP 每分钟 12 次限流，`refresh=1` 额外限制 5 分钟 2 次，避免绕过缓存反复付费。
- `src/app/api/radar/source/route.js`：自定义网页在 RSS 失败后用 DeepSeek Fetch 提取 Markdown；先做公开 URL + DNS 校验（`normalizePublicHttpUrl` + `assertPublicHostname`），内网地址仍拒绝；雪球/知乎/X 只提供原始链接。
- `src/data/radarAccounts.js`：为三位内置大师补充 `searchAliases`、`searchFocus`，并把 `deepseek` 加入平台标签。
- `src/components/MasterRadar.js` + `src/app/page.css`：新增「机会雷达」卡片（动作/证据等级/公司标签/原话/机会逻辑/催化剂/风险/周期/置信度/依据链接）；时间线新增来源等级与站点名；刷新按钮触发强制重查。
- `src/app/page.js`、`SidebarNav`、`MobileShell`、`FeatureHall`：重新放开「跟踪大师动态」入口与 `?tab=radar` 直达。
- `src/lib/llm.js`：`callChatCompletion` 支持透传 `response_format`；雷达结构化提炼使用 DeepSeek JSON mode。
- `.env.example` / `README.md`：新增 `DEEPSEEK_SEARCH_API_KEY`、`DEEPSEEK_SEARCH_BASE_URL` 说明与功能/限制说明。
- 新增 `scripts/radar-search.test.mjs`：覆盖查询计划、原帖/媒体/转述分级、旧闻/无关/WAF 过滤、去重优先级、JSON 解析。

**影响范围**：新增/恢复「跟踪大师动态」顶层入口；新增 DeepSeek Search/Fetch 服务端调用与成本；不改变大师PK、联赛、选股池、早餐、财报、行业周期等其他模块。搜索结果只作公开信息线索，页面明确标注“不构成投资建议”。

**验证**：
- `npm test`：118/118 通过（含新增 `scripts/radar-search.test.mjs` 7 项）。
- `npm run build`：Next.js 16.4.0 生产构建通过（仅保留既有 pdfjs worker warning）。
- 本地生产模式 `GET /api/radar/feed?master=duanyongping&refresh=1&analyze=1`：HTTP 200，24 条结果、3 条 AI 线索；单账户约 5-6s。
- 三账户 `GET /api/radar/feed?master=duanyongping,danbin,wuzhijian&analyze=1`：HTTP 200，约 16s；段永平 24 条/3 线索、但斌 19 条/4 线索、伍治坚 1-2 条/3 线索。
- 自定义页面 `GET /api/radar/source?url=https%3A%2F%2Fwww.sohu.com%2Fa%2F1089409941_120085324`：HTTP 200，`mode=fetch`，返回 1845 字正文。
- 雪球自定义主页：RSSHub 失败后不调用 Fetch，返回原始链接；直接 Fetch 雪球实测为滑块页，已被 `isVerificationPage` 识别丢弃。
- 生产模式 1440px 截图确认：导航入口、大师列表、机会雷达卡片、来源等级、时间线、展开/收起均正常。

**已知限制 / 后续**：
- Search 只能覆盖被索引的公开内容，不能保证雪球本人时间线的实时完整性；媒体转述统一标 C/B 级，AI 不写成“本人原话”。
- 目前三位内置大师每次页面加载会并行提炼三位，单次成本约几分钱；扩展到更多大师时应改为“先出时间线，再按选中大师按需提炼”并落库。
- 未新增定时任务；如需每日增量，可后续用 Cron 预热搜索/提炼缓存并写入 Supabase。


## 2026-10-13 · 移除「入群反馈问题建议」「分享给好友」及平台全部分享入口

**背景**：用户要求拿掉两个功能（侧栏「入群反馈问题建议」与「分享给好友」），并把平台上所有分享按钮和入口一并删除。

**改动**：

- 侧栏底部删除「入群反馈问题建议」按钮、二维码弹层（`qrOpen`/`qrImgError` 状态、Escape 处理、`qrSrc` 与 `page.css` 中 `.qr-*`/`.sb-group-*` 样式）；`app-sidebar-foot` 只保留 AI 设置、账号、换肤三个图标按钮。
- 删除 `分享给好友` 全套：`src/components/ShareInvite.js`（浮动入口 + 分享面板 + 顶部分享提示）、`ShareSidebarEntry`、`src/lib/shareInvite.js`，以及各模块中的 `markFeatureCompleted(...)` 埋点（大师PK、早餐、财报、基础面、供应链瓶颈、纳瓦尔、行业周期、缠论）。
- 删除结果区分享按钮：`src/components/ShareResultButton.js`，以及大师PK（`page.js`）、早餐（`BreakfastRoundtable.js`）、芒格财报（`MungerFinance.js`）中的调用与快照 payload/文案构建。
- 删除「分享海报」：`page.js` 的 `handlePoster`/`posterOpen`/`posterUrl`/`posterBusy`/海报弹层、`src/lib/poster.js`、`page.css` 中 `.poster-*`/`.btn-poster` 样式与对应 i18n 文案（`sharePoster`/`posterSaving`/`posterSave`/`posterClose`）。
- 删除分享页顶部按钮：`src/components/ShareLinkActions.js` 及 `src/app/share/[id]/page.js` 中的引用。
- 保留历史兼容：`/share/[id]` 只读快照页、`POST /api/share-results`、`src/lib/shareResults.mjs`、`src/lib/shareResultsDb.js` 与 `supabase/share_results.sql` 不动，已生成的旧链接仍可打开，但前端不再有任何生成分享链接的入口。

**影响范围**：首页侧栏底部、大师PK 结果操作区、巴菲特的早餐结果操作区、芒格财报结果操作区、分享快照页顶部；不影响免费额度、本地缓存、接口鉴权、数据结构和其它模块功能。

**验证**：

- `npm test`：111/111 通过。
- `npm run build`：Next.js 16.4.0 Turbopack 生产构建通过，仅剩 pdfjs 既有 warning。
- 本地 `next dev` 实测：首页 SSR 200，`入群反馈问题建议`/`分享给好友`/`分享海报`/`个人微信二维码`/`sb-group-entry` 出现次数均为 0；桌面 1440px 截图确认左栏底部只剩三个图标按钮。
- 本地 `POST /api/share-results` 生成 master_pk 快照后打开 `/share/<id>` 返回 200，正文与免责声明正常，页面上「分享给朋友」「复制链接」计数为 0。

**文档**：同步更新 `memory/PRD.md`（功能表、流程图、模块说明、目录树、第 19 节标注下线）、`memory/QA.md`（P0/P2 清单、3.3/3.3.1/3.4 章节、G-05/G-06/G-11/G-13、界面与已知限制条目）、`memory/project.md`、`memory/architecture.md`、`README.md`。

## 2026-10-12 · 修复选股池温度计：指数报价串到同号股票导致「大盘暴跌仍显示滚烫 100°」

**背景**：用户反馈 10-12 大盘下跌、持仓 -1.21%（1 涨 4 跌）时，我的持仓温度计仍显示「滚烫 100°」，且「vs 上证指数」是 -99.69%，怀疑与迁移服务器后的改动有关。

**根因**（已本地复现到与截图一致的数字）：

- 上证指数 secid 为 `1.000001`，其「今日/本周涨幅」取日 K 最后一根与上一根收盘价；迁移当天新增的 `3144d51 fix: refresh stock pool quotes intraday` 会用实时报价覆盖日 K 最后一根。
- 香港节点访问东财 push2 常被 502，指数报价只能走腾讯兜底；但 `fetchQuoteTencent` 只按 6 位代码前缀猜市场，把 `1.000001` 解析成 `sz000001`（平安银行 11.75），与个股 `0.000001` 串成同一标的。
- 于是指数最后一根收盘价被写成 11.75，指数「今日涨幅」≈ -99.69%；温度计 `50 + (池子收益 − 指数收益) × 8 + 赚钱效应 + 跑赢天数` 被顶到上限 100，显示「滚烫」。
- 结论：确认与迁移期间的改动有关——10-08 之前选股池不合并盘中实时报价，指数涨幅只来自日 K，不会踩到这条兜底链路。

**修复**：

- `src/lib/tencentQuote.mjs` 新增 `tencentSymbolForSecid(secid)`：按 secid 的市场位取腾讯代码（`1.`→sh、`0.`→sz、`0.4/8/9`→bj，105/106/116 等海外市场不支持），不再用代码前缀猜市场。
- `src/app/api/chat/marketData.js` 的 `fetchQuoteTencent` 改用该函数：指数 `1.000001` → `sh000001`，与平安银行 `0.000001` → `sz000001` 区分开。
- `src/lib/stockPoolQuote.mjs` 的 `mergeQuoteIntoBars` 增加可选 `maxDeviation` 防线：实时报价与日 K 最后一根偏离超过阈值时直接忽略本次合并（宁可用日线收盘价，也不显示错误价格）。`src/app/api/pools/route.js` 对指数使用 ±25% 上限。
- 新增自动化用例：`scripts/tencent-quote.test.mjs` 覆盖 secid→腾讯代码映射与「东财 502 时指数兜底只请求 `q=sh000001` 并返回指数价」；`scripts/stock-pool-quote.test.mjs` 覆盖「异常偏离报价被忽略、正常报价仍合并、不传上限时保持旧行为」。

**影响范围**：选股池（我的股票池 / 大师股票池）现价、今日/本周表现、相对上证指数与持仓温度计；`getQuote` 的 A 股/指数行情兜底。不改数据库结构、分享、免费额度和小程序。

**验证**：

- `npm test`：111/111 通过（新增 3 个用例）。
- `npm run build`：Next.js 16.4.0 Turbopack 生产构建通过，仅剩 pdfjs 2 条既有 warning。
- 本地模拟香港节点（把所有 eastmoney 请求打成 502）直跑 `POST /api/pools`：
  - 修复前 `index.last=11.75`、`indexRet=-99.6919%`、`temperature.today=100`，与用户截图数字一致；
  - 修复后 `index.last=3805.29`、`indexRet=-0.2229%`、`temperature.today=67`。
- 线上：`main` 推送后服务器自动部署，13:12:47 `GET https://yieldglide.com/api/health` 返回 `commit=8ba4bce`。
- 公网复测 `POST /api/pools`（同一组 5 只，含与指数同号的 `000001` 平安银行）：`index.last=3804.04`、`indexRet=-0.2557%`、`temperature.today=72`；同刻东财上证为 3803.51 / -0.27%，口径一致。
- 说明：生产服务器当前能直连东财 push2，线上未触发腾讯兜底链路；该链路由「所有 eastmoney 请求返回 502」的单测与本地端到端模拟覆盖（见上一条本地验证）。

## 2026-10-09 · 新增供应链瓶颈分析模块并接入 Serenity Skill

**背景**：用户要求安装 `fadewalk/serenity-stock-choke` Skill，并基于该 Skill 在功能箱新增「供应链瓶颈分析」模块，同时向用户解释所用 Skill、Serenity 和六步分析框架。

**改动**：

- 将 Skill 安装到 `~/.codex/skills/serenity-stock-choke`，补齐 `scripts/a_stock_query.py` 与 `references/user_guide.md`；运行脚本查询贵州茅台验证公开行情链路可用（本机 Python 证书校验失败时脚本自动降级 curl）。
- 功能箱新增第六个 Tab `supply-chain`，URL 为 `?tab=toolbox&tool=supply-chain`；新增图标、中英文标签与按需挂载面板，默认 Tab 仍为鱼大基础面研究。
- 新增 `SupplyChainBottleneck.js` / `SupplyChainBottleneck.module.css`：页内展示 Skill 来源、版本、许可证、Serenity 人物与理论、六步框架、七条排除规则；提供板块、市场范围和补充关注输入，以及结构化报告展示。
- 新增 `src/lib/stockChoke.js` 与 `src/data/supplyChainBottleneck.js`：保存共享 Skill 元数据、提示词、JSON Schema 和结果归一化规则；外部 Skill 方法论按 MIT 许可证改写为站内提示词。
- 新增 `POST /api/stock-choke`：匹配东方财富行业/概念板块，生成供应链瓶颈报告，并解析候选公司代码后用统一 `getQuote` 回填价格、涨跌、PE、PB、市值。
- 模块明确区分“框架评分”“实时行情”“待核验证据”；不输出买入/卖出、目标价或收益承诺；行情失败不阻断报告，只显示数据缺口。
- 新增 `scripts/stock-choke.test.mjs`，更新 `scripts/toolbox-tabs.test.mjs`；新增 `THIRD_PARTY_NOTICES.md` 保留上游版权与 MIT 许可全文。

**影响范围**：功能箱导航与 URL、首页客户端按需加载、公开 AI 接口、行情回填、本地 1 天研究缓存、免费额度与 IP 限流；不修改数据库结构、小程序和已有分享类型。

**验证**：

- `npm test`：108/108 通过，新增 Skill 提示词、六步法、七条排除规则、结果归一化和第六个 Tab 用例。
- `npm run build`：Next.js 16.4.0 Turbopack 生产构建通过，新增 `/api/stock-choke` 动态路由；PDF worker 的 2 条既有 warning 与本轮无关。
- 本地 `POST /api/stock-choke {industry:"CPO / 光模块"}` 返回 200，匹配「光通信模块」板块并生成 7 层供应链、3 个卡点、6 家候选公司。
- 6 家候选公司均成功回填真实价格、涨跌与 PE 等公开行情，响应中保留“供应链证据仍需核验”标记。
- 本地 `GET /?tab=toolbox&tool=supply-chain` 返回 200，新 Tab 页面可访问。
- 无头 Chrome 实测 1440px 与 390px 首屏，六个 Tab、Skill 区、Serenity 区、六步框架与输入区正常；390px 下 `scrollWidth = clientWidth = 390`，无横向溢出。
- 注入真实接口报告后，周期结论、供应链地图、候选信号卡、多空确认、催化/组合约束均正常渲染，候选公司代码与回填价格可见。

**边界**：公开行情只能验证价格与估值快照，不能替代订单、产能、份额、客户认证和政策文件的证据核验；本轮不做报告分享、账号历史归档和自动联网证据库。

## 2026-10-08 · 上线后全面体检与迁移风险修复

**背景**：腾讯云香港 Lighthouse 迁移后，用户担心存在尚未被发现的线上问题，要求对代码、部署、行情、安全、持久化和浏览器体验做一次全面体检。

**线上确认的问题**：

- 页面仍引用 Vercel Analytics；迁出 Vercel 后 `/_vercel/insights/script.js` 返回 HTML，浏览器执行时产生 `Unexpected token '<'`，进入联赛页会触发客户端脚本异常。
- 大师智能体工具 `get_stock_quote` 与指数摘要仍只走东财 `push2`；香港节点访问该域名返回 502，导致工具快照和部分大盘上下文降级。
- 联赛日线回退到新浪后，盘中缺少当天 K 线，生产页面的最新交易日一度从 10-08 回退到 09-30、交易日数从 13 降到 12。
- 早餐链接、股票池链接提取、芒格财报链接、大师动态自定义链接等会由服务器抓取用户 URL；部分路径缺少 SSRF 防护，可访问本机和云元数据地址。
- Next.js 14.2.35 依赖审计存在 critical 漏洞；`npm audit --omit=dev` 报告 3 high + 1 critical。
- 股票池一次加载 68 只股票会并发请求大量机构评级；旧限流阈值下已实测出现 16 个 429。
- 收盘任务依赖 crontab 所在服务器时区，README 对 `35 15` 的 UTC/北京时间说明也不正确；节假日即使落在工作日，决策接口仍可能执行。
- 部署健康检查只请求静态 `/robots.txt`，应用启动但关键 API、认证或数据库配置异常时仍可能被判定为部署成功。

**修复**：

- 移除 `@vercel/analytics` 依赖与页面挂载，迁出 Vercel 后不再请求残留分析脚本。
- 升级 Next.js 到 `16.4.0`，同步修复 PostCSS、nanoid、source-map-js；`npm audit --omit=dev` 降到 0 漏洞。适配 Next 16 的异步 `params`（Supabase 动态代理、分享详情页）。
- `marketSnapshot` 的单股快照和指数摘要增加腾讯行情兜底；`marketData.getMarketOverview` 的指数行情增加腾讯兜底，香港节点访问东财 push2 失败时不再返回空大盘。
- 联赛在历史日线缺少当天数据时，用腾讯实时快照补齐当日开盘/最高/最低/收盘后再结算，避免盘中交易日回退和成交价缺失。
- 新增 `src/lib/safeRemoteFetch.mjs`：公开 DNS 校验、内网/云元数据拦截、逐跳重定向校验、超时和响应体上限；接入大师动态、早餐链接、股票池链接、芒格财报链接和虚拟大师文章抓取。
- 新增 `/api/health`，返回应用状态、构建 commit 和关键配置布尔值。部署脚本写入 `.deploy-commit` 并校验 commit 与 `origin/main` 一致，避免 Docker/Next 运行时环境变量差异。
- 收盘脚本改为每小时 `:35` 唤醒，用 `Asia/Shanghai` 判断 15:35–15:44；每日决策接口先校验最新交易日，节假日直接跳过。
- 股票池机构评级改为每批 6 并发，接口限流提高到 600 次/分钟；限流 IP 优先读取 Cloudflare `CF-Connecting-IP`。
- 给 Supabase 代理、纳瓦尔期数、大师雷达等公开接口补充限流。

**影响范围**：部署健康检查、定时任务、浏览器运行错误、行情多源回退、公开 URL 抓取安全、Next.js 运行时与关键依赖、股票池评级请求。

**验证**：

- `npm test`：106/106 通过；新增行情回退、SSRF 拦截和真实客户端 IP 限流用例。
- `npm audit --omit=dev`：0 漏洞。
- `npm run build`：Next.js 16.4.0 Turbopack 生产构建通过；PDF worker 仍有 2 条动态 URL 解析 warning，但实际 PDF 文本解析已验证成功。
- 本地生产模式：`/api/health` 返回 commit/配置状态，Supabase 代理 200，大师工具指数和单股快照正常，非法分享 ID 404。
- SSRF 回归：`/api/pools/extract`、`/api/munger` 对 `127.0.0.1` 链接返回 400；雷达自定义链接返回明确拒绝错误，不访问内网。
- 无头 Chrome 全模块巡检：联赛、选股池、早餐、行业周期、功能箱均打开，无 console/page error，无 4xx/5xx 请求。
- 交易日任务回归：`date=2026-10-01` 返回“不是交易日（最新交易日 2026-09-30）”，不会调用 AI。
- 联赛行情回归：仅新浪日线可用时，接口仍返回 `latestDate=2026-10-08`、`dayCount=13`，并正确执行待处理计划。

**剩余建议**：Next 16 已提示 React 18 进入弃用期，下一轮单独评估 React 19；Turbopack 的 PDF worker warning 建议后续通过升级 pdfjs 或调整打包方式消除；Cloudflare 侧可继续叠加 WAF/速率规则，弥补进程内限流在多实例场景下的边界。


## 2026-10-08 · 修复自选股/大师选股池现价停留在昨收

**背景**：用户反馈自选股在开盘后仍显示前一日收盘价；大师选股池共用同一行情链路，需要一并审查。

**根因**：

- `/api/pools` 的“现价”此前取自日 K 最后一根收盘价。部分数据源在开盘初段仍返回昨日完整日线，导致价格像昨收。
- 前端本地缓存只在进入池子时读取，`meta.cacheUntilMs` 到期后没有定时刷新；页面保持打开时会停在首次加载结果。
- 本地缓存结构升级后需要主动失效旧版本，避免继续命中错误现价。

**改动**：

- 新增 `src/lib/stockPoolQuote.mjs`，解析东方财富 `ulist.np/get` 批量实时行情，并按交易市场时区把实时价合并到最新日线：同一交易日覆盖收盘价，新交易日追加当日虚拟日线。
- `/api/pools` 现在并行拉取实时报价与日 K；现价、今日涨跌、本周/区间统计统一使用合并后的最新价，报价源失败时逐只回退统一行情层。
- `StockPools.js` 增加行情刷新时刻与更新时间；服务端返回的 `cacheUntilMs` 到期后自动静默刷新，页面从后台恢复可见时也会补刷。盘中按 60 秒更新，收盘后按下一开盘时间缓存。
- 本地股票池缓存键升级到 `thinktank_pool_cache_v3`，旧缓存自动失效；界面显示“行情 HH:mm:ss 更新”。

**影响范围**：大师的股票池、我的股票池、自选股现价与今日统计、区间统计入口；不改账户、持仓成本或云端股票池数据结构。

**验证**：

- `npm test` 98/98 通过，新增实时报价解析、跨交易日合并和现价覆盖日线的 4 个用例。
- `npm run build` 通过。
- 本地 API 实测贵州茅台、五粮液、宁德时代均返回 `priceSource: "quote"`、`endDate: "2026-10-08"`，现价与东财 `ulist` 实时报价一致。
- 无头 Chrome 实测大师股票池现价来自实时报价；我的股票池在盘中等待 66 秒后自动发出第二次 `/api/pools` 请求，界面更新时间从 09:59:30 变为 10:00:30。

## 2026-09-30 · 修复线上行情与注册链路

**背景**：线上用户反馈注册、行业周期分析等多个页面不可用；截图分别显示 `Failed to fetch` 与“分析失败，请重试”。

**根因**：

- 行业周期：香港源站访问东方财富 `push2.eastmoney.com` 稳定返回 Nginx 502 或空连接；应用因此拿不到 A 股行情并返回 HTTP 502，Cloudflare 又把 502 响应体替换为裸文本 `error code: 502`。源站容器未崩溃，搜索接口和腾讯行情 `qt.gtimg.cn` 均正常。
- 注册：Supabase Auth/REST 本身健康，服务端可用；故障发生在用户浏览器直连 `*.supabase.co` 的跨境网络链路，前端只能拿到浏览器级 `Failed to fetch`。

**改动**：

- 新增 `src/lib/tencentQuote.mjs`，在统一行情层 `marketData.js` 中为 A 股增加腾讯实时行情兜底；东财 push2 失败后自动切换，保留价格、昨收、涨跌、PE、PB、市值、换手率等字段。
- 新增同源代理 `src/app/api/supabase/[...path]/route.js`，浏览器端 Supabase URL 改为 `/api/supabase/`，由香港源站转发 Auth/REST 请求；显式保留项目原有 `sb-<project-ref>-auth-token` 存储键，避免现有登录态因代理切换失效。
- 行业周期缺少行情时改返回 HTTP 503，避免 Cloudflare 将 502 替换成裸文本，前端可读取具体 JSON 错误并给出明确提示。
- 新增 `scripts/tencent-quote.test.mjs` 与 `scripts/supabase-proxy.test.mjs`，覆盖腾讯字段映射、东财失败回退、固定项目域名和路径穿越拦截。

**影响范围**：A 股实时行情、行业周期分析、禅论、股票池、财报等复用统一行情层的页面在东方财富跨境不可达时仍可运行；登录注册、股票池同步及联赛邀请改为同源 Supabase 代理，不再依赖浏览器直连 Supabase。

**验证**：

- `npm test` 94/94 通过；`npm run build` 通过，新增 `/api/supabase/[...path]` 动态路由。
- 本地 `POST /api/industry-cycle {symbol:"600519"}` 返回 200，识别贵州茅台、白酒Ⅱ并生成结构化周期分析。
- 本地同源代理读取 Supabase Auth settings、REST profiles 均返回 200；临时账号完成注册→密码登录→管理员删除闭环。
- 生产源站已复现：容器内请求东财 push2 返回 502，腾讯行情返回 200，应用返回“暂时没有获取到该股票的最新行情”。
- 已推送 `main`（`f8e7c52`）并完成服务器自动部署；容器重建后 `Deployment healthy`，启动时间更新为 2026-09-30 16:37（北京时间）。
- 公网 `POST https://yieldglide.com/api/industry-cycle {symbol:"600519"}` 返回 HTTP 200，价格 1258.62、PE 17.67、PB 6.26，输出结构化周期分析。
- 公网同源代理完成生产账号闭环：Auth settings 200，临时账号注册 200、密码登录 200、管理员删除 200，无测试账号残留。
- 公网相邻回归：`/api/master-league`、`/api/stock-search?q=600519`、`/api/fundamental`、`/api/context`、`/api/zen` 均返回 200。

## 2026-09-29 · 微信入口文案改为“入群反馈问题建议”

**背景**：用户要求将左侧底部微信入口从「入群反馈问题或建议」改为更简洁的「入群反馈问题建议」。

**改动**：

- 更新首页侧栏底部微信入口文案为「入群反馈问题建议」。
- 同步更新 PRD、QA 与回归预期，保留原有二维码弹层、点击行为和资源降级逻辑不变。

**影响范围**：仅影响 Web 端侧栏底部微信入口文案，不改变按钮位置、尺寸、二维码弹层与微信联系方式。

**验证**：`npm test` 88/88 通过；`npm run build` 通过。浏览器实测入口文案为「入群反馈问题建议」，按钮宽 145px、内容宽 143px，无溢出；点击入口仍正常打开个人微信二维码。

## 2026-09-29 · 生产迁移到腾讯云香港 Lighthouse

**背景**：Vercel Hobby 因 Active CPU 等超出公平使用额度暂停生产部署；用户购买腾讯云香港 Lighthouse（2核2G，20Mbps，512GB/月）后，要求恢复线上访问并支持 GitHub 推送自动部署。

**改动**：

- 在腾讯云 Ubuntu 24.04 上安装 Docker、Nginx，部署 Next.js standalone 容器。
- 使用 Cloudflare Origin Certificate + Full (strict)，将 `yieldglide.com` 根域和 `www` 切换到新服务器。
- 新增服务器定时拉取部署与部署脚本 `scripts/auto-deploy-tencent.sh`、`scripts/deploy-tencent.sh`；GitHub 不需要保存服务器私钥。
- Dockerfile 改用 Node 22，并在构建阶段注入 `NEXT_PUBLIC_*`；`.dockerignore` 排除全部 `.env*`，避免密钥进入构建上下文。
- Next.js 从 14.2.5 升级到 14.2.35，修复已知 14.x 安全漏洞；新增服务器交易日 15:35 的 crontab 调用脚本。
- 同步 README、DEPLOY、项目、架构、PRD 和 QA 文档。

**影响范围**：生产入口由 Vercel 改为腾讯云香港 Lighthouse；域名、HTTPS 和定时任务继续使用同一业务接口，小程序云函数的 API base 保持 `https://yieldglide.com`。

**验证**：

- 服务器本机 `http://127.0.0.1:3000/` 与 `/robots.txt` 返回 200，Docker 容器运行中。
- `https://yieldglide.com/` 返回 200，Cloudflare 响应头不再包含 `DEPLOYMENT_DISABLED`。
- `https://www.yieldglide.com/` 301 到 `https://yieldglide.com/`，最终返回 200。
- 腾讯云安全组已放行 22/80/443，443 公网连通。
- `npm test` 88/88 通过；`npm run build` 通过，生成 33 个页面。
- 生产接口回归：首页、robots、sitemap、股票搜索均返回预期结果；`/breakfast` 返回带 `Location: /?tab=breakfast` 的 307。
- Docker 容器 `Restarts=0`，服务器 crontab 已安装。
- `npm audit --omit=dev` 仍报告 3 个依赖问题（Next/PostCSS/nanoid），完整修复需要升级到 Next.js 16 主版本；当前先使用 Next 14.2.35 并记录为后续安全升级项。
- 推送 `2338957` 后服务器自动拉取部署成功；`deploy.log` 输出 `Deployment healthy: http://127.0.0.1:3000/robots.txt`。
- 公开 3000 端口不可访问，只有 Nginx 的 80/443 对外提供入口。
- Cloudflare Cache Rule `Static images and fonts` 已部署：头像、二维码、favicon、图片和字体边缘缓存 30 天、浏览器缓存 1 天；`_next/static` 继续使用一年 immutable 缓存。
- 缓存验证：新图片 URL 首次请求 `MISS`，第二次请求 `HIT`，`Cache-Control: max-age=86400`；JS/CSS 保持 `cf-cache-status: HIT`。
- 性能优化：`MasterAvatar` 统一增加 `loading="lazy"`、`decoding="async"` 和固定宽高；首页 86 个图片标签中 85 个头像改为懒加载，避免首屏并发下载全部约 6.8MB 头像资源。
- 验证：`npm test` 88/88、`npm run build` 通过；本地生产 HTML 中 `loading="lazy"` 85 个。
- 首屏继续按需拆包：联赛、选股池、早餐、行业周期、功能箱模块改为首次进入时才加载，首次挂载后继续常驻以保持状态。首页首屏 JS 从 362KB 降到 252KB。
- 头像统一压缩到最长边 192px：`public/avatars` 从 6.94MB 降到 0.43MB；早餐背景 1.8MB→113KB、选股/联赛背景 391KB→20KB、芒格背景 727KB→139KB。头像缓存版本升至 `v=12`，芒格背景使用 `?v=12`，避免继续命中旧高清缓存。
- 真实浏览器 HAR 首屏：请求数 146→47，传输 3.3MB→648.7KB，图片 2.8MB→339KB，隐藏模块 JSON 后台请求 88→0。
- 真实现代浏览器计时（当前测试网络到 Cloudflare AMS 节点）：TTFB 362ms、DOMContentLoaded 749ms、Load 782ms。
- 回归：普通切换、带 `?tab=` 的参数直达、功能箱首屏均能打开，浏览器控制台无错误。
- 线上静态资源验证：`/_next/static` 为一年 immutable + Cloudflare HIT；头像 `v=12` 首次 MISS、第二次 HIT，浏览器缓存 1 天；新背景图 113KB/20KB，已进入 30 天边缘缓存。

## 2026-09-27 · 微信入口文案改为“入群反馈问题或建议”

**背景**：用户希望将侧栏底部微信入口从「入群聊一聊」调整为更明确的「入群反馈问题或建议」。

**改动**

- 将桌面侧栏底部入口文案由「入群聊一聊」改为「入群反馈问题或建议」。
- 同步更新 `memory/PRD.md`、`memory/QA.md` 中的当前入口名称、功能说明和 P0/P1 回归预期。
- 不修改二维码弹层、个人微信资源、分享入口及其他交互逻辑。
- 为容纳更长的入口文案，将按钮水平内边距由 11px 调整为 8px、图标间距由 9px 调整为 6px；按钮尺寸与位置不变。

**影响范围**

- 仅影响 Web 端侧栏底部微信二维码入口的可见文案。
- 点击行为、弹层标题、二维码地址与降级逻辑保持不变。

**验证**

- `npm test`：通过。
- `npm run build`：通过。
- 浏览器页面级回归：1280×900 桌面视口中新入口文案完整显示在按钮边框内，点击后二维码弹层正常打开，图片源为 `/my-qr.jpg`。
- 代码与当前文档检索：正式页面不再包含旧入口文案「入群聊一聊」；新入口文案仅按需求用于当前说明。

## 2026-09-26 · 分析结果支持公开只读分享链接

**背景**：现有“分享”只复制网站推荐语；用户分享大师PK、巴菲特早餐或芒格财报结果时，接收方无法直接看到原始分析。

**改动**

- 新增统一结果快照能力：`master_pk`、`breakfast`、`munger` 三类结果可生成随机分享 ID，并由 `/share/[id]` 公开只读页面还原原文。
- 大师PK快照保留提问、主持人开场/收束、各大师发言、核心观点、综合裁决和后续追问轮次。
- 巴菲特早餐快照保留原始新闻、快慢模式、圆桌嘉宾、快速逐轮发言、深度框架步骤、机会池、结论和已完成追问。
- 芒格财报快照保留解读正文、继续追问问题、系统数据卡和完整一页纸财务诊断清单；上传文件的 Base64 不进入快照。
- 分享写入前递归移除 `apiKey/aiConfig/baseUrl/file/base64/password/token` 等敏感字段，并限制单条快照大小；接收方无需登录即可阅读，页面设为 `noindex`。
- 分享结果存储在 Supabase `share_results` 表，服务端使用 service role 按随机 ID 读写；anon/authenticated 不直接授权，避免枚举。
- 本地开发使用进程内快照避免网络阻塞；生产必须执行 `supabase/share_results.sql` 或重跑 `supabase/schema.sql`。
- 更新 README、部署说明、项目、架构、PRD、QA 与自动化测试。

**影响范围**

- 大师PK新增“分享链接”按钮，与现有分享海报并存。
- 巴菲特早餐完成后，顶部操作区新增“分享链接”。
- 芒格财报结果卡头部新增“分享链接”。
- 分享页是脱离主应用状态的只读快照，不包含登录态、用户股票池、API Key、上传文件内容，也不提供继续生成或交易入口。

**验证**

- `npm test`：88/88 通过，新增 4 个分享快照安全与构建断言。
- `npm run build`：通过，新增 `/api/share-results` 与 `/share/[id]` 动态路由。
- 本地端到端：分别创建大师PK、巴菲特早餐、芒格财报三条分享快照，未登录打开 `/share/<id>` 均返回 200，页面可检索到原始正文、早餐步骤、裁决与财报诊断清单。
- 生产端到端：Vercel 部署后三类结果均成功生成生产分享 ID；`https://yieldglide.com/share/<id>` 均返回 200，原文、早餐步骤/结论与财报诊断清单可检索，页面保持 `noindex`。
- 浏览器实测：大师PK分享页桌面 1280px、芒格分享页 500px 视口显示正常，无白屏或横向截断。
- 生产数据库：已通过 Supabase SQL Editor 执行 `supabase/share_results.sql`，复核 `public.share_results` 存在且初始为 0 行；未执行迁移的新环境仍会在分享接口明确返回服务未初始化，不会伪成功。

## 2026-09-26 · 选股策略大赏归入功能箱并发布生产

**背景**：选股策略大赏确认不再继续做历史回测，直接上线；用户要求不再作为独立左侧入口，而是放进「功能箱」。

**改动**

- 功能箱 Tab 从 4 个扩展为 5 个，新增“选股策略大赏”，保持鱼大基础面研究为第一且默认 Tab。
- 移除桌面侧栏、移动端底栏和功能大厅里的独立“选股策略大赏”入口；页面继续复用 `StrategyGallery` 组件。
- 新链接为 `?tab=toolbox&tool=strategy-gallery`；旧 `?tab=strategy-gallery` 自动映射到功能箱对应 Tab。
- 桌面背景、挂载策略、本地 Tab 记忆和 URL 同步接入功能箱现有机制。
- 更新功能箱白名单测试、README、项目、架构、PRD 和 QA 文档。

**影响范围**

- 仅调整选股策略大赏的入口和导航层级，不改策略卡片、详情拆解、链接提取和本地保存行为。
- 功能箱内容轨道、移动端横向 Tab 和原有四模块状态保持兼容。

**验证**

- `scripts/toolbox-tabs.test.mjs`：功能箱 5 个 Tab 白名单通过。
- 浏览器回归：独立入口不再显示；功能箱内可打开选股策略大赏；旧地址可自动映射。
- `npm test`、`npm run build` 通过后提交并推送 `main`，由 Vercel 触发生产部署。

## 2026-09-26 · 策略详情删除快速执行要点

**背景**：卡片已展示快速执行要点，详情抽屉再次重复同样内容，造成信息冗余。

**改动**

- 删除策略详情抽屉中的“快速执行要点”标题和列表。
- 详情打开后从策略摘要直接进入“源文档完整拆解”。
- 卡片外部的 3 条快速要点保留，本次不改卡片信息密度。

**影响范围**

- 仅影响预置策略详情抽屉的段落顺序，不修改数据和链接提取流程；用户自加策略仍通过卡片要点查看摘要。

**验证**

- 浏览器实测：详情抽屉不再包含“快速执行要点”，源文档详细拆解正常显示。
- `npm test` 与 `npm run build` 通过。

## 2026-09-26 · 选股策略卡片取消前两张特殊布局

**背景**：用户体验后指出截图中的前两张策略卡不需要特殊处理，避免同一网格出现重点大卡和第二张窄卡。

**改动**

- 移除 `StrategyCard` 的 `featured` / `compact` 分支与对应 CSS，所有卡片统一占三列。
- 所有卡片统一展示 3 条快速执行要点，不再让第一张展示 5 条。
- 从预置数据中删除已无用途的 `featured` 字段。
- 同步更新 PRD、QA 和本记录。

**影响范围**

- 仅调整“选股策略大赏”卡片的网格宽度和信息密度，不修改策略内容、详情拆解、筛选或链接提取。
- 桌面端所有卡片等宽；中小屏继续按既有两列/单列响应式规则排列。

**验证**

- 浏览器实测：页面仍为 18 条策略，筛选仅长线价值、短线波段、交易心法，卡片无 `cardFeatured` / `cardCompact` 特殊类。
- `npm test`：84/84 通过。
- `npm run build`：生产构建成功。

## 2026-09-26 · 选股策略大赏移除名单股票池模块

**背景**：用户体验后明确要求移除“名单股票池”模块，不希望在选股策略大赏中展示股票名单类内容。

**改动**

- 从预置数据移除 C1-C4 四条“名单股票池”策略及对应分类，保留 A1-A8、B1-B8、D1-D2 共 18 条方法型策略。
- 移除“名单股票池”筛选胶囊、分类图标和详情数据；首页数据行自动更新为 18 条策略、119 条拆解细则、3 类方法。
- 链接提取的分类枚举同步移除“名单股票池”，避免用户新增内容时重新产生该模块。
- 浏览器本地历史策略在读取时会过滤掉“名单股票池”分类，已存在的本地残留不会继续显示或回写。
- 更新 README、项目、架构、PRD、QA 和自动化断言。

**影响范围**

- 只影响“选股策略大赏”的预置内容、分类筛选和提取分类，不影响其他选股池、股票池或大师联赛功能。
- 名单类回答仍保留在用户提供的源汇编中作为资料，但不会编译进站内页面数据。

**验证**

- `scripts/strategy-extraction.test.mjs` 验证预置策略为 18 条、分类为 3 类、详细拆解为 18 条记录，且页面数据不再包含 C1-C4。
- 浏览器实测：预置卡片从 22 条降为 18 条，筛选只剩“全部 / 长线价值 / 短线波段 / 交易心法”，页面不再出现“名单股票池”文字或 C1-C4 卡片；旧本地“名单股票池”自加策略刷新后被过滤并清空。
- `npm test`：84/84 通过；`npm run build`：生产构建成功，首页 Bundle 较含名单时减少约 2 kB。

## 2026-09-26 · 选股策略大赏补充源文档详细拆解

**背景**：用户体验后指出策略卡片过于简略，而源汇编已经提供了更完整的筛选条件、买卖点、止损和案例，需要把这些内容真正展示出来。

**改动**

- 新增 `src/data/strategyDetails.js`，从《知乎高赞选股策略汇编.md》提取 22 条策略的 132 条细则，按核心逻辑、执行步骤、买卖条件、止损、案例、仓位、适用场景和时效限制分节。
- 预置卡片普通卡从 2 条要点增加到 3 条，重点卡从 4 条增加到 5 条；页面数据行新增“132 条拆解细则”。
- 详情抽屉保留“快速执行要点”，随后新增“源文档完整拆解”，长内容独立滚动；用户自行提取的策略继续使用原有结构化要点，不受影响。
- 保留来源文档中的经验概率、实盘案例、转载/引流和时效风险，不把原答主经验包装成平台结论。
- 同步更新 README、项目、架构、PRD 和 QA 文档。

**影响范围**

- 仅增强预置策略卡片的阅读层级和详情内容，不改变策略筛选、搜索、链接提取、免费额度或本地持久化逻辑。
- 详情内容直接源自用户提供的汇编文档；后续更新源文档时需同步重新生成 `strategyDetails.js` 并复核 132 条细则。

**验证**

- 新增自动化断言：22 条预置策略全部存在详细分节，共 132 条细则。
- 1440px 桌面实测：A1 详情展示 4 个源文档分节，详情滚动区 `scrollHeight 1356 / clientHeight 899`，页面无横向溢出或控制台错误。
- 390×844 移动实测：详情抽屉宽 390px，页面 `scrollWidth = viewport = 390`，长拆解可纵向滚动。
- `npm test`：84/84 通过；新增断言覆盖 22 条预置策略的详细分节完整性。
- `npm run build`：生产构建成功，首页 Bundle 包含详细拆解数据，新增构建体积约 9 kB。

## 2026-09-26 · 新增选股策略大赏

**背景**：用户提供了 25 条知乎高赞回答的策略汇编和 Excel 清单，希望把这些方法做成网站内的选股策略卡片，并支持用户粘贴链接提取自己的策略。

**改动**

- 新增静态内容 `src/data/strategyGallery.js`：收录 22 条有明确步骤的策略，分为长线价值、短线波段、名单股票池、交易心法；保留答主、赞数、问题浏览量、原始链接、可执行要点和风险提示，神回复与纯观点不进入正式榜单。
- 新增 `StrategyGallery.js` 与模块样式：采用暖米白、暗金、衬线标题的“策略档案馆”卡片网格，支持搜索、类型筛选、热度/最近添加/标题排序，以及详情抽屉。
- 新增链接提取接口 `POST /api/strategy-extract`：抓取公开网页并按页面正文调用 AI 提取结构化策略；支持粘贴正文降级，包含链接/DNS 校验、私网拦截、超时、页面大小和字段长度限制。
- 新增用户添加流程：提取结果先展示为可编辑预览，确认后存入 `thinktank_strategy_gallery_user_v1`，只保存在当前浏览器，支持从“我的添加”查看和移除。
- 接入桌面左侧导航、移动端底部导航、功能大厅与 `?tab=strategy-gallery` 深链；同步更新 README、SEO 元数据、项目、架构、PRD 与 QA 文档。

**影响范围**

- 新增一个独立内容模块和 API，不修改原有 AI、股票池、联赛、财报或小程序数据流。
- 公开链接提取会走现有 BYOK/免费额度与限流；用户 Key 不落库，用户策略不发布到公共榜单。
- 22 条预置内容赞数与问题热度均为 2026-09-26 快照，后续需按内容策略定期复核；短线策略时效风险在卡片中保留。

**验证**

- `npm test`：83/83 通过，新增 `scripts/strategy-extraction.test.mjs` 覆盖 HTML 清洗、SSRF 拦截、字段归一化和 22 条数据完整性。
- `npm run build`：生产构建成功，新增 `/api/strategy-extract` 路由。
- 接口冒烟：example.com + 粘贴正文返回 200 和完整结构化策略；`127.0.0.1` 返回 400。
- 桌面浏览器实测：22 条卡片、筛选栏、详情抽屉和添加链接抽屉正常，详情宽度 620px、添加抽屉 720px，无控制台错误。
- 390×844 移动端实测：底部 7 个导航项完整显示，页面 `scrollWidth = viewport = 390`，卡片与抽屉无横向溢出。
- 本地持久化实测：写入测试策略后刷新，“我的添加 (1)”与卡片恢复，测试数据已清理。
- 设计检测：待本轮代码冻结后运行 Impeccable detector。

## 🧭 项目执行规则（长期有效）

## 2026-09-26 · 微信入口统一为“入群聊一聊”个人二维码

**背景**：桌面端同时存在「入群聊一聊」群二维码和独立的个人微信图标，用户希望只保留前者作为联系方式入口，并展示自己的个人微信二维码。

**改动**

- 将「入群聊一聊」弹层从用户交流群二维码切换为个人微信二维码，默认读取 `public/my-qr.jpg`，仍可通过 `NEXT_PUBLIC_QR_CODE_URL` 覆盖。
- 弹层标题、扫码提示、图片替代文本和加载失败降级文案同步改为个人微信语义。
- 移除桌面侧栏底部和移动端顶部的独立微信二维码图标，以及对应的独立弹层逻辑；「入群聊一聊」成为 Web 端唯一微信二维码入口。
- 旧版 `NEXT_PUBLIC_GROUP_QR_URL` 不再参与页面渲染，`public/group-qr.png` 保留为历史资源但不再引用。
- 更新 `memory/PRD.md`、`memory/QA.md` 的功能说明、环境变量和 P0 回归项。

**影响范围**

- 仅影响 Web 端微信联系入口与二维码弹层，不影响分享、账户、AI、股票池或微信小程序。
- 桌面端点击「入群聊一聊」只展示个人微信二维码；移动端不再显示原独立微信图标。
- 部署环境如需替换个人微信素材，应更新 `public/my-qr.jpg` 或配置 `NEXT_PUBLIC_QR_CODE_URL`。

**验证**

- `npm test`：79/79 通过。
- `npm run build`：生产构建成功，生成 32 个静态页面。
- 桌面端 Playwright 实测：页面只有一个「入群聊一聊」入口，原微信图标数量为 0；点击后弹层标题为“添加我的微信”，图片源为 `/my-qr.jpg`，替代文本为“我的个人微信二维码”。
- 390×844 移动端实测：原微信图标数量为 0，页面无横向溢出；移动端侧栏按既有响应式规则隐藏。

## 2026-09-25 · 分享入口 3D 骰子试验恢复为原分享图标

- **背景**：用户先尝试把左下角分享入口改成站内 3D 骰子，先后调整了滚动和金色主题；体验后决定恢复最初更简洁的标准分享图标。
- **改动**：`ShareInvite.js` 的桌面侧栏入口和移动端左下角浮入口最终恢复为 lucide `Share2 size={18}`；同步撤回为本次试验添加的 `Dice3D` 金色主题和自定义周期参数，确保联赛、基础面等现有骰子仍保持原始实现。
- **影响范围**：最终产品代码无净变化；分享入口、复制、关闭和触发逻辑均保持原样。
- **验证**：`src/components/ShareInvite.js`、`Dice3D.js`、`Dice3D.module.css` 与改动前版本一致；`npm test` 79/79 通过，`npm run build` 成功生成 32 个静态页面。

## 2026-09-23 · 知乎文章不再提免费体验次数

**背景**：用户明确要求知乎内容不要写新用户有几次免费体验机会。

**改动**

- 首篇删除「新用户有 10 次免费体验」，改为直接引导按问题使用。
- `memory/zhihu-content.md` 增加文章中不提免费次数或额度的规则。
- `memory/QA.md` 增加发布前检查项。

**影响范围**

- 仅影响知乎文案和内容检查，不修改站内额度逻辑、界面或其他渠道文案。

**验证**

- 首篇正文已无免费次数、额度或新用户赠送表达。
- 产品入口和功能说明保持不变。

## 2026-09-23 · 知乎首篇进一步缩短并前置产品介绍

**背景**：用户反馈内容仍需更短，并希望读者更快看到产品功能和使用入口。

**改动**

- 首篇压缩到 450 字左右，只保留“价值派与趋势派为何分歧”和一个追问。
- 产品介绍提前到开头第三段：先介绍「大师PK」的输入方式、分析视角和追问能力，再顺带提到财报侦查、行业周期和新闻解读。
- `memory/zhihu-content.md` 将推荐篇幅调整为 350～700 字，并把产品露出规则改为“开头一两段后尽早出现”。
- `memory/QA.md` 增加主要功能和使用入口的前置检查。

**影响范围**

- 仅调整内容与运营规范，不修改 Web、API、UI 或小程序。
- 后续文章不再把产品介绍放到最后，也不追求完整长文结构。

**验证**

- 首篇正文约 450 字，产品介绍位于开头前三段。
- CTA、免费体验次数、AI 模拟说明和免责声明均保留。

## 2026-09-23 · 知乎内容改为简短口语风格

**背景**：用户反馈首篇试稿 AI 味偏重、说教感强、篇幅太长，需要更接近知乎真实答主的自然表达。

**改动**

- 将首篇《同一只股票，为什么巴菲特和利弗莫尔会吵起来？》从约 2,200 字压缩到 800 字左右。
- 删除“四类分歧、五个问题、四大章节”等教程式结构，改成短段口语表达，只保留一个核心追问。
- `memory/zhihu-content.md` 增加“先说人话、少用教程腔、结论能少就少”的写作原则，推荐篇幅从 1,500～2,500 字下调为 700～1,200 字。
- `memory/QA.md` 增加 AI 腔、说教句、加粗编号密度和篇幅检查项。

**影响范围**

- 仅调整知乎内容风格与文档规范，不修改 Web、API、UI 或小程序。
- 后续文章默认使用短段口语风格；900 字能讲清楚的选题不再扩写。

**验证**

- 首篇正文压缩至 766 字，段落长度和标题数量明显减少。
- 保留单一 CTA、UTM、AI 模拟说明和一句话免责声明。

## 2026-09-23 · 建立知乎日更选题体系并发布首篇试稿

**背景**：用户需要每天在知乎发布中短篇文章，为 `yieldglide.com` 持续引流。首轮需要把网站功能、用户价值和知乎问题场景对应起来，并先完成一篇样稿验证选题方向。

**改动**

- 新增 `memory/zhihu-content.md`：记录目标受众、产品能力到选题的映射、内容原则、30 天首发排期、后备选题库、写作模板、发布清单和效果评估口径。
- 新增 `content/zhihu/2026-09-23-a01-same-stock-different-answer.md`：完成首篇试稿《同一只股票，为什么巴菲特和利弗莫尔会吵起来？》，主承接「大师PK」，附知乎标签、UTM 链接和免责声明。
- 首篇采用“一个决策困境 → 四类分歧来源 → 五个检查问题 → AI 提问模板 → 单功能软转化”的结构，正文约 2,100 字，避免荐股和收益承诺。
- 更新 `memory/project.md`、`memory/PRD.md` 和 `memory/QA.md`，固定内容运营入口、发布规则和内容交付检查项。

**影响范围**

- 仅新增内容资产与运营文档，不修改 Web、API、数据库、UI 或微信小程序行为。
- 后续知乎文章统一使用 topic_id、UTM 参数和单篇单模块承接规则；不再从零散灵感直接发文。
- 首月内容以认知型问题为主，工具体验为辅助，先建立阅读、收藏、评论和站内访问基线。

**验证**

- 站点 `https://yieldglide.com` 当前返回 HTTP 200，首页及文章 CTA 使用该域名。
- 已核对文章 CTA 使用 `?tab=ask&utm_source=zhihu&utm_medium=article&utm_campaign=zhihu_a01`，与「大师PK」入口一致。
- 首篇正文包含 AI 模拟说明、非本人观点声明、无收益承诺，并给出明确的不构成投资建议免责声明。
- `npm test`：79/79 通过；`npm run build`：生产构建成功，32 个静态页面生成完成。
- 正文结构、必需元数据和误导性收益表达检查通过；首篇正文 2185 字。
- 本轮无 App 代码变更，产品 P0 不适用；文档结构、链接和内容合规检查见 `memory/QA.md` 第 25 节。

## 2026-09-20 · 群二维码增加缓存版本参数

**背景**：新群二维码推送后，线上资源本身已更新，但静态资源响应包含 `max-age=14400`；已打开过旧图的浏览器或微信 WebView 可能在 4 小时内继续使用旧缓存。

**改动**

- 默认群二维码地址由 `/group-qr.png` 调整为 `/group-qr.png?v=20260927`。
- `NEXT_PUBLIC_GROUP_QR_URL` 覆盖逻辑保持不变；以后替换群二维码时需同步更新版本参数。
- 更新 `memory/PRD.md`、`memory/QA.md` 的缓存规则。

**影响范围**

- 所有未配置 `NEXT_PUBLIC_GROUP_QR_URL` 的访问会请求新的缓存键，不再复用旧二维码缓存。
- 后续每次替换默认群二维码时都需要更新 `src/app/page.js` 中的版本参数。

**验证**

- `npm test` 与 `npm run build` 通过。
- 线上 `/group-qr.png?deploy=cfc59f4` 返回 200，资源 SHA-256 与本地新图一致。

## 2026-09-20 · 替换用户交流群二维码

**背景**：原 `public/group-qr.png` 的入群二维码已于 2026-09-17 过期，用户提供同群新的 2026-09-27 前有效二维码。

**改动**

- 将默认群二维码 `public/group-qr.png` 替换为用户提供的新版素材。
- 原图从 JPEG 转为 PNG，尺寸更新为 966×1482；资源路径与 `NEXT_PUBLIC_GROUP_QR_URL` 覆盖机制保持不变。
- 更新 `memory/PRD.md`、`memory/QA.md` 中的入群二维码说明和 P0 回归项。

**影响范围**

- 仅影响到侧栏「入群聊一聊」弹层中展示的默认交流群二维码，不影响个人二维码、分享海报或页面交互逻辑。
- 未配置 `NEXT_PUBLIC_GROUP_QR_URL` 的环境会自动加载新素材；配置了该环境变量时仍优先使用环境变量地址。

**验证**

- 新素材可正常读取，规格为 966×1482 PNG。
- `npm test`：56/56 通过。
- `npm run build`：生产构建成功，32 个静态页面生成完成。
- `npm start` 后访问 `/group-qr.png` 返回 HTTP 200、`image/png`，响应文件与本地 `public/group-qr.png` 的 SHA-256 完全一致。
- 已目视确认新素材为「大师吵股用户交流群」二维码，有效期至 2026-09-27。

## 2026-09-19 · 新增微信小程序个人提审版

**背景**：用户要求把现有项目转为小程序，并完成个人开发者发布提审准备。现有 Web 端包含行情、选股池、财报诊断、实盘联赛和 AI 投资裁决；微信官方类目表显示金融业相关类目不在个人主体开放范围，因此不能把完整 Web 功能直接搬入个人小程序。

**改动**

- 新增原生微信小程序 `miniprogram/`，包含首页、财经圆桌、读懂财经资讯、学习记录、记录详情、关于与边界、隐私保护说明 7 个页面。
- 新增云函数 `cloudfunctions/mini-api/`，小程序不直连 Vercel；云函数只允许 `debate` 和 `reading` 两个动作，并用 `MINI_PROXY_SECRET` 对 action、时间戳、nonce、OpenID 和请求体做 HMAC-SHA256 签名。
- 新增 Web API `/api/mini/debate` 和 `/api/mini/reading`：
  - 校验签名、时间窗口和重复 nonce；
  - OpenID 经 SHA-256 后按用户日历日限流，默认每日 8 次；
  - 股票代码、荐买荐卖、加减仓、目标价、止损止盈、收益预测在调用模型前拒绝；
  - 模型输出再次做关键词与结构化校验，不合格内容不展示。
- 新增 `src/lib/miniProgramPolicy.js`、`src/lib/miniProgramApi.js`、`scripts/mini-program-policy.test.mjs`。
- 新增 `scripts/miniprogram-preflight.mjs` 与 `npm run preflight:mini`，检查页面完整性、AppID/云环境占位、web-view、直接 `wx.request` 和提审图标。
- 新增 `miniprogram/utils/mock.js` 与 `demoMode`，无需 AppID/云开发即可在微信开发者工具预览完整界面；`--release` 预检会强制关闭该模式。
- 新增提审资料：`submission/提审包说明.md`、`submission/审核话术.md`、`submission/版本描述.txt`、`submission/截图清单.md`、`submission/隐私保护指引填写.md`，以及 144/1024 图标。
- 新增运行文档 `miniprogram/README.md`，更新 `README.md`、`memory/project.md`、`memory/architecture.md`、`memory/PRD.md`、`memory/QA.md`。

**影响范围**

- Web 端原有功能不受影响，只新增两条受限的小程序 API。
- 小程序提审版明确不含行情、股票代码查询、选股、财报诊断、实盘联赛、交易、开户、支付、广告或用户公开发布。
- 个人主体建议类目为“教育服务-教育信息展示”，可按审核要求补充“工具-信息查询”。

**验证**

- `npm test`：56/56 通过，新增 8 个小程序策略、签名和结构归一化用例。
- `npm run build`：通过，`/api/mini/debate` 和 `/api/mini/reading` 已进入生产构建。
- 小程序和云函数 JS 全部通过 `node --check`；12 个 JSON 配置解析通过。
- `npm run preflight:mini` 通过：7 个页面、40 个小程序文件、无 web-view/直接请求。
- 本地签名联调：无签名返回 401；股票代码问题返回 400；合法圆桌和资讯请求均返回 200，并生成结构化结果。
- 真实 AppID 为 `wx5c9e2626c351217f`，小程序名称为“多棱镜笔记”，简称“多棱镜”；头像、介绍和服务类目均已提交。
- 服务类目为主营“教育服务 > 教育信息展示”，状态“已通过”。
- 微信云环境为 `cloudbase-d0govchp716d4e94d`，云函数 `mini-api` 已部署并配置 `MINI_PROXY_SECRET`、`THINK_TANK_API_BASE`。
- Vercel Production 已配置同名 `MINI_PROXY_SECRET`；生产接口无签名返回 401，带真实签名请求返回 200 并生成多视角学习内容。
- 微信开发者工具已导入真实 AppID、使用云环境并完成编译；代码版本 `1.0.0` 已通过 CLI 上传。
- 《多棱镜笔记小程序隐私保护指引》已提交，包含剪切板、OpenID、用户输入文本和联系邮箱说明。
- 提审表单已完成：版本描述、无需登录测试账号、业务边界，并已于 2026-09-19 提交微信团队审核。
- 小程序备案已于 2026-09-20 提交，管理员实名验证、主体信息、服务内容、前置审批和服务说明已完成；后台显示“审核中”。
- 2026-09-21 复核：线上版本 `1.0.0` 已于 2026-09-20 21:52:01 发布；AppID 和首页路径 `pages/home/index` 均正确。
- 已通过官方后台生成首页小程序码，保存在 `submission/miniprogram-code-pages-home.jpg`（430×430）。
- 当前影响公开可见性的状态：小程序备案仍为“审核中”，微信认证仍未完成；微信认证不阻断发布，但会影响搜索和分享能力。

**待办**

- 等待代码审核和小程序备案审核结果；两项均通过后由管理员在微信公众平台执行“发布”操作。
- 如需让用户通过微信搜索名称找到小程序，应继续完成微信认证；未认证时可先使用小程序码和最近使用入口访问。
- 审核过程中如有驳回，根据驳回原因调整文案、类目或证明材料后重新提交。
- 可选：补做真机回归和提审截图，提高后续版本审核稳定性。

## 2026-09-19 · 精简全局右键菜单按钮文案

**背景**：用户反馈右键菜单把选中词条拼在按钮后面，长词条会让「向纳瓦尔提问 / 添加词条」按钮过长。

**改动**

- `TermAddModal.js` 去掉两个菜单按钮后的选中文本拼接；按钮只保留功能名：
  - `💬 向纳瓦尔提问`
  - `📖 添加词条`
- 选中文本仍作为参数传给纳瓦尔提问或词条保存弹窗，功能不变。
- `memory/QA.md` 增加 MG-26 回归项。

**验证**

- `npm test`、`npm run build` 通过；本地浏览器回归确认菜单按钮只剩功能名，提问和添加词条参数仍保留。
- 提交 `42b9b00` 已推送至 GitHub `main`；生产浏览器右键选中「经营现金流 - 资本开支」后，菜单只显示「向纳瓦尔提问」和「添加词条」，不再拼接触发词条。

## 2026-09-19 · 全局右键向纳瓦尔提问与浮层添加词条

**背景**：用户决定撤回财报证据详情里的「小白答疑」，改为全局交互：任意网页内容中选中词条后右键向纳瓦尔提问；纳瓦尔右侧浮层内容也可选中后右键添加词条。

**改动**

- 撤回 `FinancialDiagnosisChecklist` 的「小白答疑」按钮及其专用 prompt；证据详情恢复为原来的折叠展示。
- 撤回 `MungerFinance` 为小白答疑增加的 `displayText` 分支。
- `TermAddModal` 升级为全局词条/提问入口：
  - 右键选中文字后菜单同时提供「向纳瓦尔提问」和「添加词条」。
  - 「向纳瓦尔提问」打开一个直接挂载在页面根的 `AskDrawer`，不再依赖隐藏的纳瓦尔 Tab，因此在任意模块都可见。
  - 将选中词条作为 seed question 发给 `/api/naval/ask`，并通过 `ensureAiReady/consumeFree` 走现有额度规则。
  - 因为菜单监听在 document capture，浮层里的正文和纳瓦尔回答选中后，右键同样可以加入词条库。
- 同步更新 `memory/PRD.md`、`memory/architecture.md`、`memory/QA.md`。

**验证**

- `npm test`：48/48 通过。
- `npm run build`：通过。
- 无头 Chrome 回归：全局选中「安全边际」→ 右键显示「向纳瓦尔提问 / 添加词条」→ 提问后根层右侧浮层可见并返回回答。
- 在浮层正文中选中文字后右键 → 菜单可「添加词条」→ 词条保存弹窗打开且正确预填选中文本。
- 提交 `5b26316` 已推送至 GitHub `main`；生产 page chunk `/_next/static/chunks/app/page-e72a01edc7b3114c.js` 已确认包含「向纳瓦尔提问」与「添加词条」，旧证据详情「小白答疑」入口已撤回。

## 2026-09-19 · 证据详情增加「小白答疑」芒格解释（已撤回）

**状态**：该入口已于同日撤回，改为全局右键向纳瓦尔提问 + 浮层内容右键添加词条。

**背景**：用户反馈「查看证据详情」只展示当前值、趋势、计算口径和来源，小白仍不知道指标为什么这样算、代表什么、怎么判断。希望在详情旁增加一个由芒格生成解释的右侧浮层。

**改动**

- `FinancialDiagnosisChecklist.js` 在证据详情操作区新增「小白答疑」按钮。
  - prompt 自动携带：侦查问题、关键证据、当前值/变化、趋势/对比、计算口径、数据来源。
  - 明确要求芒格按 5 点解释：指标含义、分子分母与计算逻辑、当前值/趋势怎么理解、小白常见误读、下一步看哪里。
- `MungerFinance.js` 将内部发送内容与用户可见文案分离：
  - `sendDrawer(raw, displayText)` 仍发送完整 prompt；
  - 浮层只显示「小白答疑：问题」，不暴露内部 prompt。
- `page.css` 增加证据详情操作区样式，桌面表格和移动端卡片均可使用。

**验证**

- `npm test`：48/48 通过。
- `npm run build`：通过，Next.js 编译、Lint 和类型检查无报错。
- 无头 Chrome 回归：证据详情旁按钮存在；点击后右侧浮层打开，用户消息为「小白答疑：经营现金流为什么大幅改善，改善能否持续？」，实际发送 prompt 包含 5 点解释要求，芒格回复正常渲染。
- 提交 `4e22a89` 已推送至 GitHub `main`；生产 CSS `/_next/static/css/fdafa14ec5338e9e.css` 与 page chunk `/_next/static/chunks/app/page-e6ba977ee6280d47.js` 已确认包含「小白答疑」及证据解释 prompt。

## 2026-09-18 · 修复中报/季报边际变化仍被年报口径覆盖

**背景**：用户 review 上一轮「现金流改善但仍被列为 P0」的修复，指出线上看起来仍未改好。

**Review 结论**

- 上一轮确实增加了 `improve / worsen / persistent` 边际分类和动态问题，但 `financialForensics.js` 的结构化证据一直通过 `pickRows(joined, true)` 只取年报序列。
- 如果用户提交的是半年报，系统仍比较 2024 年报 vs 2023 年报；即使报告正文显示 `-6.86 亿 vs -29.12 亿` 的明显改善，确定性 seed 也看不到，因此无法触发“改善降为 P1”。

**改动**

- 新增 `detectReportPeriod(reportText)`：识别一季报、半年报、三季报、年报。
- 新增 `pickAnalysisRows(rows, reportPeriod)`：按 `reportDate` 的 `03-31 / 06-30 / 09-30 / 12-31` 选择同口径历史序列；识别不到报告期时才回退年报序列。
- `buildInner` 改为先识别报告期，再用同口径 `analysisRows` 计算同比、边际变化和诊断 seed。
- `financialForensics.test.mjs` 增加报告期识别与半年报同期序列测试。
- 同步更新 `memory/PRD.md`、`memory/architecture.md`、`memory/QA.md`。

**验证**

- `npm test`：48/48 通过。
- `npm run build`：通过，Next.js 编译、Lint 和类型检查无报错。
- 真实中钢国际 000928 半年报证据包：`asOf=2026中报`、`reportPeriod=半年报`；经营现金流 `-6.86 亿`、上年同期 `-29.12 亿`，识别为 `improve`，输出 P1「经营现金流为什么大幅改善，改善能否持续？」。
- 提交 `ef9617f` 已推送至 GitHub `main`；线上 `POST /api/munger` 使用半年报文本实测 HTTP 200，`asOf=2026中报`，命中项为 P1、`change.kind=improve`，问题为「经营现金流为什么大幅改善，改善能否持续？」。

## 2026-09-18 · 修复行业周期中文单字模糊搜索失效

**背景**：用户反馈行业周期分析搜索框的模糊搜索疑似失效。后端实测 `中盐 / 盐化 / 化工 / 银行` 等两字及以上关键词均能返回结果。

**根因**

- 后端 `/api/stock-search` 和东财建议接口本身支持中文单字查询；问题在前端行业周期组件把 `q.length < 2` 的关键词全部拦截，导致「茅」「中」「化」这类单字模糊搜索没有请求接口。

**改动**

- `IndustryCycleAnalysis.js` 调整候选搜索触发条件：中文单字允许搜索；英文/数字短词仍至少 2 位；6 位纯代码仍跳过候选请求。
- 保留当前工作区已有的 `Dice3D` 加载图标改动，未回退。
- 同步更新 `memory/PRD.md`、`memory/architecture.md`、`memory/QA.md`。

**验证**

- `npm test`：47/47 通过。
- `npm run build`：通过，Next.js 编译、Lint 和类型检查无报错。
- 无头 Chrome 真实输入回归：输入中文单字「茅」后，候选下拉正常展示「贵州茅台 600519」；修复前同一操作候选为空。
- 生产接口回归：`/api/stock-search?q=中盐 / 盐化 / 化工 / 银行` 均返回候选，确认数据源未失效。
- 提交 `ba97da7` 已推送至 GitHub `main`；生产浏览器输入中文单字「茅」后已确认候选下拉返回「贵州茅台 600519」。

## 2026-09-18 · 修复大师PK英文 JSON 乱码与举手提问错位

**背景**：用户截图反馈大师群聊里出现整段 `{"investorId":...}` 英文 JSON；同时发言气泡底部的「举手提问」漂到中间，右侧解释按钮仍靠右。

**根因**

- 群聊单条发言解析只在 `safeJsonParse` 成功时使用结构字段；遇到 content 内含未转义英文引号的 JSON，解析失败后直接把整段原文当正文渲染。旧的 `extractChatFields` 兜底只用于单聊/回辩，群聊路径没有调用。
- `.speech-key` 内两个操作按钮分别带 `margin-left:auto`，在 keyPoint 为空时分摊剩余空间：举手提问落在中间，解释按钮落在最右。

**改动**

- `src/app/page.js`
  - 群聊发言统一走 `parseChatResult`，JSON 失败时继续用 `extractChatFields` 抽 `investorId/stance/content/keyPoint`。
  - 新增 `normalizeSpeechMessage`，对已完成发言、流式当前发言和历史本地结果做渲染前二次去结构，兼容已经落库/缓存的坏 JSON。
  - 非结构化追问兜底也优先抽取 `content/keyPoint`，不再直接显示 JSON 原文。
- `src/app/page.css`
  - `.speech-key .reply-btn` 与 `.speech-key .explain-btn` 取消 `margin-left:auto`，操作行保持 `justify-content:flex-end`，按钮固定在气泡右下角。
- 同步更新 `memory/PRD.md`、`memory/QA.md`。

**验证**

- `npm test`：47/47 通过。
- `npm run build`：通过，Next.js 编译、Lint 和类型检查无报错。
- `git diff --check`：通过。
- 直接用页面真实的 `safeJsonParse` / `extractChatFields` / `normalizeSpeechMessage` 跑截图同形 JSON：成功保留 `investorId=burry`、`stance=BEAR`、正文和 keyPoint，输出正文中不含 `investorId/keyPoint/content` 结构字段。
- 提交 `22c46e0` 已推送至 GitHub `main`；生产 CSS `/_next/static/css/563c1e89067a2edf.css` 已包含操作按钮覆盖规则，生产 page chunk `/_next/static/chunks/app/page-0928ca9718f9fe18.js` 已包含新解析兜底逻辑。

## 2026-09-18 · 股票池加载态改为单颗 3D 骰子

**背景**：在大师实盘加载态换成骰子后，用户希望股票池也统一视觉语言，只保留一颗 3D 骰子，不再使用放大镜 + 闪烁点的通用 loading。

**改动**

- `StockPools.js` 新增 `StockPoolDie` 组件，用 6 个面组成单颗 CSS 3D 骰子。
- “正在拉取行情与统计”和“正在邀请大师轮流点评你的持仓”两处加载态均改为单颗 3D 骰子，每处只显示一颗。
- `page.css` 增加 `sp-3d-die` / `sp-die-face` 透视旋转、点数、明暗与阴影样式，并移除旧 `sp-loading-icon` / `sp-scan` 放大镜动画。
- 增加 `prefers-reduced-motion` 降级；加载文案和原有错误处理保持不变。
- 同步更新 `memory/architecture.md`、`memory/QA.md`。

**验证**

- `npm test`：47/47 通过。
- `npm run build`：通过，Next.js 编译、Lint 和类型检查无报错。
- `git diff --check`：通过。
- 提交 `eb3e6b0` 已推送至 GitHub `main`；生产 page chunk `/_next/static/chunks/app/page-35d89e02124223d4.js` 已确认包含 `sp-3d-die` 与 `sp-die-face`，Vercel Production 已生效。

**边界**：骰子是纯 CSS/组件实现，不引入图片或第三方动画库；股票池数据加载、云同步和错误降级逻辑未改。

## 2026-09-18 · 大师实盘加载态改为骰子动效

**背景**：用户希望把大师实盘的通用旋转加载动效换成“摇骰子”，让初次读取公开赛数据时更贴合大师赛的博弈感。

**改动**

- `MasterLeague.js` 新增 `Die` 组件，主加载态改为两颗 CSS 3D 骰子滚动/摇晃；每颗由六个面组成，正文只保留「正在同步真实行情与大师账户，请稍候…」。
- 右上角「读取公开赛数据」胶囊的 `RefreshCw` 替换为迷你骰子图标；刷新按钮仍保留旋转图标表示刷新动作。
- `MasterLeague.module.css` 增加骰子面、点数、双骰不同节奏的滚动动画和 `prefers-reduced-motion` 降级，移除旧 Orbit spinner 与 loading dots。
- 同步更新 `memory/PRD.md`、`memory/architecture.md`、`memory/QA.md`。

**验证**

- `npm test`：47/47 通过。
- `npm run build`：通过，Next.js 编译、Lint 和类型检查无报错。
- `git diff --check`：通过。
- 本地生产服务首屏 HTML 验证：包含 `loadingDice`、12 个 `dieFace` 面和同步提示，确认两颗 3D 骰子会在数据返回前立即显示，且不包含「正在摇骰子」。
- 提交 `d5f958f` 已推送至 GitHub `main`；生产首屏 HTML 已确认包含 `loadingDice`、12 个 `dieFace` 和「正在同步真实行情与大师账户，请稍候…」，不再包含「正在摇骰子」或旧 `loadingOrbit`。

**边界**：骰子为纯 CSS/组件实现，不引入图片或第三方动画库；系统开启减少动态效果时自动停用动画。

## 2026-09-17 · 诊断清单改为边际变化优先 + 视觉修正

**背景**：用户指出「利润未转现金」等旧问题不应反复占据 P0；现金流大幅改善本身是新的侦查线索，应优先追问改善原因和持续性。同时优化顶部结论、主要风险文案、结论卡视觉、表格边框、状态胶囊位置和底部多余 `0`。

**改动**

- `financialForensics.js` 增加边际变化分类 `change.kind`：`first-adverse`、`worsen`、`improve`、`persistent`。
  - 现金流首次转负/显著恶化进入 P0；大幅改善降为 P1，并生成「为什么改善、能否持续」的动态问题。
  - 持续存在但本期无变化的旧问题从 P0 降为背景风险；正常项目降为 P2。
  - 顶部结论增加可读性校验：`mainRisk` 等只允许完整中文解释，纯数字串会被兜底为基于 `judgment` 的句子。
- `/api/munger` 提示词增加边际规则：先判断首次/恶化/改善/持续，再定优先级；`focus` 只返回短标签，核心结论必须是完整句。
- `FinancialDiagnosisChecklist.js`：
  - 公司画像与结论分区；本期重点只显示短标签，三类核心结论独立为「本期核心结论」区。
  - 结论卡加入图标和提亮色块，移除左侧竖线；表格移除外框和优先级左侧竖线。
  - 领域标签与状态胶囊分两行；增加旧结果边际优先级兼容。
  - 过滤异常 `0`；修复 `sources.length === 0` 时 `{(dataCard || 0) && ...}` 渲染出多余 `0` 的条件表达式。
- 同步更新 `memory/project.md`、`memory/PRD.md`、`memory/architecture.md`、`memory/QA.md`。

**验证**

- `npm test`：47/47 通过；新增「现金流改善降为 P1、问题改为改善持续性」断言。
- `npm run build`：通过，Next.js 编译、Lint 和类型检查无报错。
- `git diff --check`：通过。
- 真实 A 股确定性证据包（贵州茅台 600519，不调用 AI）：经营现金流从上年 `1.07` 降到 `0.75` 时正确识别为进一步恶化并保持 P0；改善分支由单测覆盖。
- Chrome headless 本地预览：确认 `本期核心结论`、结论图标、状态独立行均渲染；改善样例显示 P1 而不是 P0；底部 `>0<` 彻底消失。
- 提交 `16583a4` 已推送至 GitHub `main`；Vercel Production 页面 chunk `/_next/static/chunks/app/page-0a497c114922be88.js` 已包含「本期核心结论」和 `mg-forensic-status-line`，确认前端修正已上线。

**边界**：本轮仍未调用真实 AI 重跑一份完整线上财报，避免无谓消耗；实际 AI JSON 会经过同一归一化与兜底。

## 2026-09-17 · 一页纸财务诊断清单按侦查 PRD 打磨

**背景**：基于《大师吵股_一页纸财务侦查清单_PRD》，对现有「一页纸财务诊断清单」做信息结构、证据表达、核查动作和视觉层级升级，保留原模块名称与芒格回答区下方的位置。

**改动**

- `/api/munger` 诊断契约升级：
  - 新增 `coreContradiction`、`mainRisk`、`keyLead` 三条顶部结论。
  - `rows` 改为 `question + evidence[] + judgment + nextCheck{what,lookAt,judge}`，要求 6-10 条、P0 优先 2-3 条。
  - 提示词明确禁止直接拿指标名当侦查问题，禁止把异常写成造假/舞弊结论，下一步必须固定三段式。
- `financialForensics.js` 增加 15 类 seed 的“侦查问题 + 三步核查”模板，并改进兜底：
  - 模型输出缺失时，可生成同结构的问题、证据列表、谨慎判断和核查路径。
  - 新增顶部结论推导、P0/P1/P2 数量控制、旧字段兼容归一化。
  - 证据包增加问题模板和核查模板，帮助模型按同一口径输出。
- `FinancialDiagnosisChecklist.js` 重构：
  - 顶部公司画像 + 核心矛盾/主要风险/重点线索。
  - 主表改为五列：优先级、侦查问题、关键证据、侦查判断、下一步核查。
  - 状态文案改为「异常信号 / 重点核查 / 数据不足 / 暂未发现明显异常」。
  - 每条支持展开证据详情，并可「让芒格继续查」；底部汇总数据缺口和 3 个继续调查问题。
  - 对旧 localStorage 结果保留 `metric/current/trend/finding/next` 兼容渲染。
- `page.css` 重做清单视觉：三类结论卡、优先级分组、数字证据、行动按钮、移动端卡片和数据缺口区；桌面五列表格与窄屏卡片切换。
- 同步更新 `memory/project.md`、`memory/PRD.md`、`memory/architecture.md`、`memory/QA.md`。

**影响范围**：芒格财报接口的诊断 JSON、提示词、追问上下文、本地持久化兼容、桌面和移动端诊断清单。

**验证**

- `npm test`：47/47 通过；测试覆盖新五列字段、三段式 `nextCheck`、顶部结论兜底和旧状态归一化。
- `npm run build`：通过；Next.js 编译、Lint 和类型检查无报错。
- `git diff --check`：通过。
- 真实 A 股确定性证据包（贵州茅台 600519，2025 年报，不调用 AI）：返回 10 条诊断，首条为「利润为什么没有变成现金？」，证据包含 `经营现金流/归母净利润 0.75 倍`、上年 `1.07 倍` 和现金流/净利润原始金额，三段式核查路径完整。
- 使用结构化样例启动本地页面并由 Chrome headless 渲染：确认核心矛盾/主要风险/重点线索、五列标题、异常信号/重点核查/数据不足、数据缺口均出现在 DOM 中。
- 提交 `62cbfe5` 已推送至 GitHub `main`；生产静态资源 `/_next/static/chunks/app/page-44b4fc0f3e8d5543.js` 已包含「A-SHARE FINANCIAL FORENSICS」「核心矛盾」「让芒格继续查」等新版组件文案，确认 Vercel Production 已部署本轮版本。

**当前边界**：本轮未重复触发真实 AI 调用，避免无意义消耗；生产静态资源已验证，但真实财报的 AI JSON 端到端输出仍建议在下一次实际使用时观察。港股、美股证据链仍不在本轮范围。

## 2026-09-16 · 芒格财报接入 A 股财报侦查诊断 Skill

**背景**：用户要求把「财报侦查诊断 Skill」嵌入芒格教你读财报，在芒格回答区下方独立展示「一页纸财务诊断清单」，并让芒格分析时先调用该 Skill 做问题排查。先落地 A 股闭环，港股、美股后续处理。

**改动**

- 新增 `src/app/api/chat/financialForensics.js`：生成 A 股财报证据包和结构化诊断 seed。
  - 东方财富完整三表：资产负债表 `RPT_F10_FINANCE_GBALANCE`、利润表 `RPT_F10_FINANCE_GINCOME`、现金流量表 `RPT_F10_FINANCE_GCASHFLOW`。
  - 覆盖经营现金流/净利润、自由现金流、扣非利润、毛利率、应收及周转、存货及周转、合同负债、销售回款、有息负债、货币资金、商誉、资本开支/折旧、固定资产、ROE/ROIC、审计意见等。
  - 从东方财富公告接口定位最新年度报告和审计报告，抽取应收、存货、合同负债、其他应收款、商誉、在建工程、关联交易、会计政策、关键审计事项等附注片段。
  - 三表缓存 12 小时、公告列表 24 小时、年报证据 7 天；失败时降级为结构化数据或 `数据不足`，不编造数字。
- 新增 `src/lib/pdfText.js`：统一 PDF 抽取；用户上传 PDF 全文解析，自动年报只解析前 12 页与后 68%，覆盖审计意见、财务报表和附注，降低冷请求耗时。
- 重构 `/api/munger`：
  - 并行获取系统数据核验卡和 A 股财报侦查证据包。
  - 提示词要求先按 Skill 排查，再基于诊断结果写芒格正文；只允许引用证据包、系统卡和财报原文。
  - 返回值新增结构化 `diagnosis`：公司、经营模式、本期重点、6-10 条 rows、3 个继续调查问题、覆盖度、来源和报告期。
  - 追问接口接收已有 `diagnosis`，继续沿用排查上下文。
- 新增 `src/components/FinancialDiagnosisChecklist.js`，并在 `MungerFinance.js` 中挂载到芒格回答卡片下方：
  - 标题固定为「一页纸财务诊断清单」。
  - 桌面显示表格，移动端切换为诊断卡片。
  - 展示 P0-P2、当前/趋势、状态、核心发现、下一步和来源。
  - 底部 3 个问题可直接举手追问芒格；原系统数据核验收进清单内部，默认折叠。
- 顺带修复 `withTimeout()` 未清理定时器的问题，避免数据请求完成后服务端进程仍被超时定时器拖住。
- 同步更新 `memory/project.md`、`memory/PRD.md`、`memory/architecture.md`、`memory/QA.md`。

**影响范围**：芒格教你读财报的接口返回结构、主分析提示词、追问上下文、桌面/移动端结果区。A 股证据覆盖显著提升；港股、美股暂不接入本轮证据包。

**验证**

- `npm run build`：通过。
- `npm test`：47/47 通过；新增 `scripts/financial-forensics.test.mjs`，覆盖状态枚举归一化、诊断补齐和 `数据不足` 降级。
- A 股真实证据包（贵州茅台 600519，2025 年报）：内部约 1.4 秒返回 12 个结构化 seed、7 类年报附注、审计意见和来源。
- 本地 `/api/munger`：HTTP 200；正文引用经营现金流、合同负债、存货等问题；返回 8 条诊断 rows、3 个继续调查问题。
- Chrome 本地页面实测：芒格正文先展示，下方「一页纸财务诊断清单」表格、状态、来源、3 个可点击追问均正常显示。
- GitHub `main` 已推送至 `676da73`；Vercel Production 部署状态为 `success`。
- 线上 `POST https://yieldglide.com/api/munger` 实测 HTTP 200：`diagnosis.asOf=2025年报`、8 条诊断、3 个继续调查问题，确认生产版本已生效。

**当前边界**：本轮未接港股、美股证据链；未取得附注的账龄、前五名客户、存货跌价准备、关联方明细等仍显示数据不足，不做推断。

## 2026-09-15 · 默认模型切换为 DeepSeek-V4.1-Flash

**背景**：用户要求网站默认改用 `DeepSeek-V4.1-Flash`，原因是成本低于 DeepSeek-V4 系列。

**确认**

- DeepSeek 官方文档确认模型版本 `DeepSeek-V4.1-Flash` 对应的 API ID 是 `deepseek-flash`。
- 官方模型列表返回 `deepseek-flash`、`deepseek-v4-pro`；旧 `deepseek-v4-flash` 名称已退役但仍会路由到 V4.1 Flash。
- 官方文档说明 Flash 默认开启思考模式；当前代码是多轮工具调用，若保留思考模式还需回传 `reasoning_content`，因此统一显式关闭。

**实现**

- `src/lib/llm.js` 的服务端兜底和用户 BYOK 缺省模型改为 `deepseek-flash`。
- `src/lib/aiGate.js` 的 DeepSeek 预设、`chat/marketData.js`、`match-masters/route.js` 同步默认值。
- `buildProviderBody()` 对 DeepSeek Flash / V4 系列发送 `thinking: { type: 'disabled' }`，与 MiMo 的非思考适配保持一致。
- 成本表改为 V4.1 Flash 官方峰值价的 RMB 折算（USD/CNY=7.2）：输入未命中 ¥2.16、命中 ¥0.0432、输出 ¥8.64 / 百万 token，仍可用环境变量覆盖。
- `.env.example`、README、PRD、architecture、QA 同步更新。

**验证**

- `npm test`：44 项全部通过。
- 直接调用 DeepSeek API：HTTP 200，返回 `model=deepseek-flash`、`content=OK`、`reasoning_content=""`，确认模型 ID 与关闭思考参数有效。
- 提交 `f61699f` 已更新到 GitHub `main`；Vercel 部署后生产 bundle 已检测到 `deepseek-flash`，线上默认配置切换完成。


## 2026-09-15 · 修复“持有”语义与收盘互评日期错位

**背景**：用户反馈两点：无标的的「持有」只显示“不动 / 目标仓位 0%”，看不出实际持有股票；收盘后已生成次日策略，但“大师互评策略”仍显示“今天还没有大师点评”。

**根因**

- 无标的「持有」原本只表示“不新增交易”，`targetPct=0` 不表示卖出或空仓；旧界面直接把 0% 当目标仓位展示，语义错误。
- 9 月 14 日收盘生成的互评保存在 `2026-09-14`，但页面在 9 月 15 日仍默认查询“今天”：`2026-09-15`，因此命中不了前一晚的策略评论。
- 合并定时任务里，评论生成再次请求联赛接口时可能命中 60 秒计划缓存，拿到生成前的旧计划，导致 9 月 14 日评论误写成“今天没有操作”。

**实现**

- 结算引擎为无标的「持有」补充 `holdingNames`：已执行计划记录执行日前实际持仓，待执行计划记录最新收盘持仓；空仓时明确显示「当前空仓」。
- 策略列表和历史列表不再对「持有」展示“目标仓位 0%”，改为「保持现有仓位」或「保持空仓，等待信号」。
- 评论请求改为按当前策略的 `decisionDate` 查询，而不是按浏览器当天日期；空结果最多自动重试两次，避免收盘任务尚未完成时永久停在空态。
- 收盘任务把同一次生成的决策通过 `decisionsByMaster` 直接传给评论任务，避免计划缓存造成点评对象错位；互评 prompt 对持有动作使用「不调整仓位」。

**验证**

- `npm test`：43 项全部通过（新增执行日持仓快照、无标的持有 prompt 两个用例）。
- `npm run build`：Next.js 生产构建通过。
- 本地 `GET /api/master-league`：利弗莫尔 9/14 无标的持有返回 `holdingNames=["超声电子"]`；勒布返回 `["金安国纪"]`；巴鲁克返回 `["紫金矿业","江西铜业"]`。
- 本地 `GET /api/master-league/commentary?date=2026-09-14&master=livermore`：数据库返回 3 条评论，确认按策略日期可命中。
- 提交 `b6a2ea9` 已推送 `main`，Vercel 生产部署约 40 秒后生效；线上 `/api/master-league` 对上述三位大师返回相同 `holdingNames`。
- 线上互评已回填：六位大师 `2026-09-14` 各重新生成 3 条并写回数据库，总成本 `¥0.016278`；抽查评论已围绕“买入 风华高科 / 买入 药明康德 / 持有 中国船舶”等真实计划，不再全部写“今天没有操作”。

**待线上观察**：下一次收盘定时任务需验证新决策与互评在同一轮生成，且页面无需刷新到次日仍能展示对应评论。


## 2026-09-14 · Phase 4 上线：大师每日决策改为 AI 自主生成

**背景**：用户确认把「大师今天买什么」也交给 AI（此前只有互评是 AI）。

**实现**

- 新表 `master_league_plans`：每位大师每个交易日一组操作意图（1~3 个动作），匿名只读、service_role 写入。
- `masterLeagueDecisionJob.js`：收盘后每位大师跑一次智能体循环（大盘 + 板块 + 自己的持仓与历史操作），输出下一交易日计划并落库。
- 智能体支持一次输出多个动作（去重 + 单日上限 3），无标的的「持有」= 按兵不动。
- 联赛接口：有 AI 计划的大师走 AI 计划，其余回退预置剧本；按计划动态拉取池外标的的日线。
- 定时任务合并为 `/api/cron/master-league-daily`：先决策、再互评（互评点评的就是当天的新操作）。

**修掉的问题**

- `execute_date` 生成时为空（下一交易日还没发生）→ 读计划时按真实交易日历补出执行日。
- 池外标的没有行情 → 接口按计划动态拉取（实测 AI 选中中际旭创、风华高科、长飞光纤、超声电子等真实强势股）。
- **并发写库互相挤爆**：6 路并发写 Supabase 时一半报 `TypeError: fetch failed`；改为写库排队 + 失败重建客户端重试后，六位全部落库成功。
- 无标的「持有」被误判为「行情缺失→未执行」→ 引擎改为「按计划持有，无操作」。
- 串行跑 6 位要 4 分钟 → 分批并行（默认 6 并发），降到约 3 分钟；Fluid Compute 已启用，函数上限 300s，实测 173~213s 安全。

**成本（实测）**

- 六位决策：**¥0.13~0.20/天**；互评：**¥0.01/天**；合计 **约 ¥4/月**（22 个交易日）。
- 单次运行的闸门不变：3 轮工具调用 / 8 次工具调用 / 单次 30k token / 当日 200k token。

**线上验证（yieldglide.com，2026-09-14）**

- `GET /api/master-league` → `aiPlanCount = 12`，`aiMasters` 覆盖六位全部大师 ✅
- 例：利弗莫尔「持有 + 买入 超声电子 30%」、威科夫「卖出 紫金矿业」、达瓦斯「买入 风华高科 15% + 中际旭创 30%」
- Vercel Cron 已切换为 `/api/cron/master-league-daily`（`35 7 * * 1-5`，Enabled）
- 提交 `a477b86`，`npm test` 41 个通过、`npm run build` 通过

**待观察**：下一个交易日开盘按 AI 计划成交、收盘结算，验证「AI 决策 → 真实成交 → 排名变化」的完整闭环。


## 2026-09-13 · 大师实盘联赛全功能上线（推送 main + 线上验证）

**背景**：用户确认后，把这几轮的全部改动提交并推送，触发 Vercel 生产部署。

**提交**（5 个语义化 commit，`ff0be25..3227496`）

1. `feat: 新增大师实盘公开赛模块与功能箱导航`
2. `feat: 邀请大师公共持久化与管理员下架`
3. `feat: 大师智能体感知层、工具层与单大师试跑`
4. `feat: AI 现场生成大师互评并落库，加收盘定时任务`
5. `docs: 同步联赛、智能体与互评的功能说明与回归手册`

**推送前校验**：`npm test` 40 个通过；`npm run build` 通过；确认无密钥进入版本库（`.env.local` 被 gitignore，`.env.example` 里只有占位符）。

**线上验证（yieldglide.com）**

- Vercel 自动部署成功（生产环境）。
- `GET /api/master-league/commentary?master=loeb` → `source = database`，返回 3 条 AI 互评 ✅（数据来自此前写入的底表）
- `GET /api/master-league` → ok，六位大师，数据源 腾讯证券 / 东方财富 ✅
- Cron 已在 Vercel 注册：`/api/cron/master-league-commentary`，`35 7 * * 1-5`（UTC）= 北京时间 15:35 周一至周五；Cron Jobs 处于 Enabled。
- 定时任务接口鉴权验证：不带 `Authorization` → 401；带 `CRON_SECRET` → `{"ok":true,"skipped":true,"reason":"周末不开市"}`（今天周日，跳过逻辑生效）✅

**注意**：Vercel Hobby 套餐 cron 有 1 小时弹性窗口（设定 15:35，实际在 15:35~16:35 之间触发）。

**至此闭环**：每交易日自动生成六位大师互评 → 落库 → 页面读库展示（访客刷新不产生费用），重启/多实例都不丢。


## 2026-09-13 · AI 互评落库持久化 + 收盘定时任务

**背景**：用户追问「服务端进程内存」的含义后，决定把互评做成重启不丢、自动生成。

**新增**

- **底表** `public.master_league_commentary`（已由我在 Supabase 控制台执行建表）：
  `id / competition_id / commentary_date / target_master_id / payload(jsonb) / model / cost / created_at / updated_at`，
  唯一键 `(commentary_date, target_master_id)`；RLS 开匿名只读，写入只给 `service_role`。
- `src/lib/masterLeagueCommentaryDb.js`：读写封装。读优先 service role、退化为 anon key；无权限时静默返回空。
- `src/lib/masterLeagueCommentaryJob.js`：生成任务编排（拉账户 → 组装上下文 → 生成 → 落库），供手动接口与定时任务复用；含 `isWeekendDate()`。
- `src/app/api/cron/master-league-commentary/route.js`：收盘定时任务入口。
  - Vercel Cron 用 `Authorization: Bearer $CRON_SECRET` 鉴权；本地/预览可直接调用。
  - **周末直接跳过**（不依赖行情源）；工作日再用「上证指数最新交易日 == 今天」判断节假日。
- `vercel.json`：新增 cron `35 7 * * 1-5`（= 北京时间 15:35，周一至周五）。

**读取优先级**：数据库 → 进程内存 → 预置文案。数据库读取加 5 秒超时保护，抖动时不让页面干等。

**修掉的问题**

- 定时任务在周日仍然执行（行情源取不到最新交易日时没有兜底）：补 `isWeekendDate()` 周末判断并加单测。
- 读库偶发 60s 卡住：加超时保护。

**验证**

- Supabase 建表成功（`Success. No rows returned`），REST 匿名可读返回 200。
- `GET /api/master-league/commentary?master=loeb` 正常返回（冷启动 5.8s、缓存后 0.58s）。
- `GET /api/cron/master-league-commentary` 在周日正确返回 `{"skipped":true,"reason":"周末不开市"}`。
- `npm test` 40 个通过（新增交易日判断用例）；`npm run build` 通过。

**密钥与验证（用户确认后由我配置）**

- 经用户同意，从其 Supabase 控制台取出 secret key，写入本地 `.env.local` 的 `SUPABASE_SERVICE_ROLE_KEY`（该文件已被 .gitignore 忽略），并生成一个本地 `CRON_SECRET`。
- 写库验证：`POST {"all":true}` → 六位全部 `persistence.enabled = true`，数据库 6 行（`master_league_commentary`）。
- **重启不丢验证**：重启 dev server（清空进程内存）后再读 `GET ?master=loeb` → `source = database`、3 条点评完整返回 ✅
- 当天成本：六位一轮 ¥0.0076~0.012。

**Vercel 环境变量（已由用户授权，我代操作完成）**

- 在 Vercel 项目 `think-tank` → Settings → Environment Variables 新增两个 Secret（Production）：
  `SUPABASE_SERVICE_ROLE_KEY`（与本地同值）、`CRON_SECRET`（与本地同值）。原先项目里只有 `DEEPSEEK_API_KEY`、`NEXT_PUBLIC_SUPABASE_ANON_KEY`、`NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SITE_URL`。
- Vercel 提示「需要重新部署才会生效」，而本地代码尚未提交/推送，因此**线上生效还差一次 commit + push**（推送后 Vercel 会带 `vercel.json` 的 cron 配置一起构建）。

**注意**：Vercel Hobby 套餐的 cron 会在设定时间前后约 1 小时内触发，不影响每天生成一次的目标。


## 2026-09-13 · 大师互评改为 AI 现场生成

**背景**：用户确认「大师互评策略」的评论要交给 AI 现场生成（而不是预置文案）。

**实现**

- `src/lib/masterLeagueCommentary.mjs`：
  - 按「日期种子」轮换点评人（同一天结果稳定、不同天换人），保证不会自己点评自己。
  - Prompt 里给足上下文：被点评人的人设、今天的真实操作（动作/股票/目标仓位/理由/风险）、**最新持仓（股数/成本/现价/浮动）**、当前排名与累计收益、当天大盘与板块冷热。
  - 强约束：只用自己的方法论说话、必须咬住具体操作与数字、**只能引用给定数字（不许编造股数/价格/收益率）**、只怼方法不人身攻击、每条 12~120 字并配一句本人回怼。
  - 输出严格校验（点评人合法且非本人、不重复、字数区间、about 字段），不合格**重试一次**，再不合格回退预置文案。
  - 按「日期 + 大师」缓存，同一交易日不重复生成；复用 masterLeagueAgent 的当日 token 台账与成本估算。
- `src/app/api/master-league/commentary/route.js`：
  - `GET  ?master=&date=` **只读缓存**（页面用，永不花钱，拿不到就回退预置点评）；
  - `POST {master|all:true, force}` 生成（需授权，生产要 `MASTER_LEAGUE_AGENT_TOKEN`）。
- `src/lib/masterLeagueAgent.mjs`：新增 `recordAgentUsage()`，让互评生成的用量并入同一个当日预算台账。
- `MasterLeague.js`：优先展示 AI 互评，按 `about` 字段把点评对到正确的那笔操作，并**把「本人回怼」渲染出来**（原先只显示了点评正文，回怼被丢掉了）。

**成本（实测）**

- 单大师一次生成 3 条点评：**¥0.0018~0.0023**（约 850~1000 token）。
- 六位大师整天一轮：**¥0.008~0.012**；按 22 个交易日算 **约 ¥0.2~0.26/月**。
- 页面只读缓存，访客刷新不产生任何费用。

**修掉的问题**

- 排名取错数组导致 AI 说出「我第一」：改为从 `ranking` 取真实名次。
- 用量没记进台账：`generateMasterCommentary` 现在调用 `recordAgentUsage`。
- 一度编造数字（「卖飞400股」）：先在 prompt 里禁止编造，并把真实持仓喂进去；现在评论里的 400 股 / 4.16% / -7.34% / 49 个行业全跌都是数据里真实存在的。
- 前端 `selectedStrategyGroup` 提前引用导致的 Runtime Error：把 AI 互评的 useMemo 移到依赖声明之后。

**验证**

- `npm test`：39 个通过（新增 3 个：点评人轮换、输出校验、prompt 必须带真实持仓与数字）。
- `npm run build`：通过。
- 页面实测（勒布）：
  - 威科夫：「招商银行现价41.35、浮盈4.16%，走势没坏你先跑，这叫顺势还是手痒？」
  - 利弗莫尔：「恒瑞医药浮亏-7.34%，你不但不止损还加仓到32%，这是往最小阻力线的反方向加码。」
  - 科斯托拉尼：「今天49个行业全跌、最弱石油行业-3.88%，你却在医药里加仓到32%，这是把恐慌当扩散。」
  - 三条都带勒布本人的回怼，点评对象与真实操作一一对应。

**下一步**：接收盘定时任务（Vercel Cron）自动触发 6 位大师的互评生成；再往后是 Phase 4 的「大师每日决策」也交给 AI。


## 2026-09-13 · 大师互评策略：文案更犀利 + 修复点评对象错配

**背景**：用户希望「大师互评策略」的评论更犀利、更有趣。

**排查发现（顺带修掉的真 Bug）**

- 脚本核对每条点评的「点评人 / 被点评人」时，发现 **5 处张冠李戴**：`kostolany-on-loeb`（科斯托拉尼点评勒布）被挂在利弗莫尔和达瓦斯的决策上，`kostolany-on-baruch` 被挂在威科夫的决策上。页面会显示「科斯托拉尼 点评 利弗莫尔 的 减仓」但正文讲的是勒布换股，牛头不对马嘴。
- 修改：改用 `kostolanyOnLivermore / kostolanyOnWyckoff / kostolanyOnDarvas` 三条正确的点评。

**内容改动**

- 重写全部 12 条既有互评（更犀利、更有梗，保留「点评 + 本人回怼」结构）。
- 新增 12 条：3 条补齐上面错配的对象，9 条用于增加声音多样性（含跨流派互怼：巴鲁克点评利弗莫尔、达瓦斯点评巴鲁克、威科夫点评勒布等）。
- 互评总数 12 → 24 条，挂载引用 72 处。
- 每位大师现在至少被 **3 位不同大师**点评（原来固定只有 2 位），评论区不再只有两种声音。
- 计划里每条点评仍保持「点评人 ≠ 本人」。

**验证**

- 新增回归用例：`互评配对正确：每条点评都点评对了人，且不是自己点评自己`——校验 id 后缀与计划所属大师一致、点评人不是本人、点评人与回怼文案长度、每位大师至少 3 个点评人、总量不少于 60 处。
- `npm test`：36 个通过；`npm run build`：通过。
- 页面实测（勒布）：三条新点评正常展示，例：
  - 巴鲁克：「每根波动都要动一次手，交易成本会替市场把你的学费收上去。少动手，反而看得清。」
  - 巴鲁克：「你总在换股，账户像个旋转门。转得越快，利润越容易从缝里漏出去。」
  - 科斯托拉尼：「换股换得比衣服还勤。躲过了每一次回撤，也躲过了那条真正的大鱼。」

**影响范围**：`src/data/masterLeague.js` 的互评文案与挂载关系；页面结构与交互未改动。


## 2026-09-13 · 模块主标题统一改为黑色（与行业周期分析一致）

**背景**：用户反馈「大师实盘公开赛和很多模块的标题都是金色的」，要求改成黑色，与行业周期分析的模块标题一致。

**排查**（用脚本读各 tab 的实际 computed color）

| 模块 | 标题 | 改前 |
| --- | --- | --- |
| 大师实盘公开赛 | 大师实盘公开赛 | 金 `--accent-strong` ✗ |
| 功能箱 | 功能箱 | 金 ✗ |
| 大师的选股池 / 巴菲特的早餐 / 行业周期分析 / 功能箱内四个模块 | 各自标题 | 黑 `--text` ✓（`ModuleHero`，本就是基准） |

**改动**

- `src/components/MasterLeague.module.css`：拆开原先共用的金色标题规则——`.mastheadCopy h2 / .pageHeading h2` 改为 `color: var(--text)`（模块主标题黑）；`.masterHero h2 / .decisionHero h2`（详情页大师名）保留金色作为该页视觉焦点。
- `src/components/ToolboxTabs.module.css`：`.heading h2` 由 `--accent-strong` 改为 `--text`。

**边界（保持不动）**

- 侧栏品牌「大师吵股」仍是金色——它在行业周期分析页同样是金色，属于品牌而非模块标题。
- 模块上方的英文 kicker（如 `CYCLE RESEARCH DESK`）仍是金色小字，与行业周期分析一致。
- 详情页大师名（如「利弗莫尔」）仍为金色。

**验证**

- 脚本复扫各 tab：`大师实盘公开赛`、`功能箱`、`大师的选股池`、`巴菲特的早餐`、`行业周期分析` 的 h2 计算色全部为 `rgb(26, 25, 21)`，与基准一致。
- 联赛页内 h3（公开赛完整排名 / 今日大师策略 / 大师互评策略）同为黑色。
- `npm test` 35 个通过；`npm run build` 通过。


## 2026-09-13 · 大师实盘联赛头像不再置灰

**背景**：用户要求「已故大师的头像在这个模块不要用黑白」。置灰原本是 `MasterAvatar` 的全局行为（大师PK 用灰度表达「已故」），不能直接改全局。

**改动**

- `src/components/ui.js`：`MasterAvatar` 增加可选属性 `keepColor`，`dimDeceased = status === 'deceased' && !keepColor`。默认行为完全不变。
- `src/components/MasterLeague.js`：联赛内 5 处头像（排名表、策略头像 Tab、互评列表、大师详情等）统一传 `keepColor`，已故大师按真实彩色展示。

**影响范围**：仅大师实盘联赛；大师PK 与其他模块的「已故=置灰」保持不变。

**验证**

- 桌面 1280×900 实拍：联赛排名表中巴鲁克/威科夫/科斯托拉尼的字母头像已恢复各自大师色（金/蓝/紫），不再灰度。
- `grep` 复查：`keepColor` 只出现在 `MasterLeague.js` 与 `ui.js`，`page.js`（大师PK）未传，默认灰度路径未受影响。
- `npm test` 35 个通过；`npm run build` 通过。

**顺带发现（待办）**：测试期间行情源抖动（东财日线不可用 → 回退腾讯/新浪），联赛提示「部分标的缺少行情」，排名随之变化（勒布从第 1 掉到第 5）。说明「实时重算 + 多源回退」会导致排名在不同时间点不一致。建议后续改为：行情不完整时优先展示最近一次已落库的完整快照，而不是用降级数据重算。


## 2026-09-13 · 大师智能体接上第一位大师（Phase 3），并加装成本闸门

**背景**：用户要求「现在开始」接一位大师跑自主决策，并明确要求盯紧成本。

**新增**

- `src/lib/masterLeagueAgent.mjs`：单大师决策循环。
  - 人设 prompt 固定（便于命中前缀缓存）+ 当日账户/持仓 + 工具集，循环调用工具直到给出结论。
  - 结构化输出校验：`action` 必须在枚举内、非持有必须有 6 位代码、`targetPct` 0~100、`reason` 不能太短；失败即判定无效。
  - 轮次/额度用尽时**强制收口**一次（禁用工具再要一次 JSON），避免「烧了钱没有决策」。
  - 每轮真实 usage 折算成本（区分缓存命中/未命中/输出），并提供进程内当日台账。
- `src/app/api/master-league/agent/route.js`：`POST /api/master-league/agent  {masterId}`（GET 亦可）。
  非生产环境可直接调用；生产环境需配 `MASTER_LEAGUE_AGENT_TOKEN` 并带 `x-agent-token`。
- `package.json` dev 脚本加 `NODE_OPTIONS=--dns-result-order=ipv4first`：本机 IPv6 优先会让 Node 的 fetch 连不上 DeepSeek（curl -4 正常），加这个参数后恢复。

**成本闸门（用户明确要求）**

| 闸门 | 默认值 | 说明 |
| --- | --- | --- |
| 轮次上限 | 4 轮 | 超过转强制收口 |
| 模型调用上限 | 5 次 | 含强制收口 |
| **工具调用上限** | **8 次** | 成本大头，模型可能一轮并行发多个，单独设闸 |
| 单轮 max_tokens | 1200 | 输出上限 |
| 单次运行 token 上限 | 30,000 | 超出立即停止并收口 |
| 当日 token 上限 | 200,000 | 进程内台账，超出直接拒绝运行 |
| 单个工具结果 | 4000 字符 | 进上下文前截断，防止单次查询撑爆账单 |

**实测数据（利弗莫尔，2026-09-13 收盘后，6 次运行）**

- 单次成本 **¥0.013 ~ ¥0.041，平均 ¥0.027**；平均 24.5k tokens（其中约一半命中缓存）。
- 推算 6 位大师：**每天约 ¥0.16，每 22 个交易日约 ¥3.6/月**。
- 行为：自己决定先看大盘概览 → 查持仓 → 拉日线 → 筛板块 → 再补一只个股快照；7~9 次工具调用。
- 决策样例（利弗莫尔卖出东方财富 300059，仓位归零）：引用「9/11 收 18.31（-3.48%）、成交量 238 万手为前日 133 万手的 1.8 倍、跌破 18.7~18.8 平台、收在当日最低」以及「49 个行业全部下跌、涨跌家数 277:2058」，并给出「若放量收复平台则说明假摔，判断错误」的失效条件。

**验证**

- `npm test`：35 个通过（新增 6 个：成本估算、决策校验、JSON 解析、工具结果截断、正常循环、强制收口）。
- `npm run build`：通过。
- 真实接口连测：`POST /api/master-league/agent {"masterId":"livermore"}` 稳定返回决策 + 用量 + 成本。

**影响范围**：仅新增只读调试接口与 lib，**尚未接入每日结算**，线上联赛仍走预置剧本。

**下一步**：把智能体接进每日流程——6 位大师各自生成 → 幂等落 `master_league_decisions` → 次日开盘由现有引擎执行；以及把进程内台账升级为底表持久化预算。


## 2026-09-13 · 大师智能体「感知层」落地（Phase 1/2，零 token）

**背景**：用户认可「每位大师 = 独立智能体」的方向，先做不花 token 的地基——全市场感知层 + 工具层，让大师能按需查数据，而不是被塞一份固定候选池。

**新增**

- `src/lib/marketSnapshot.mjs`：全市场 A 股感知层。
  - 多源冗余：全市场/行业榜单走新浪 `Market_Center.getHQNodeData`（`node=hs_a` 或行业节点），指数 + 涨跌家数走东财 `ulist.np`，涨停池走东财 `push2ex getTopicZTPool`，单股快照走东财 `stock/get`（含行业），日线走腾讯 → 新浪双源。
  - 进程内缓存：板块 5 分钟、指数 60 秒、榜单 3 分钟、快照 60 秒、日线 10 分钟。
  - 纯函数可单测：`normalizeSinaRows` / `parseSinaBoards` / `applyStockFilters` / `buildMarketOverview` / `matchIndustryBoards`。
  - 行业别名：模型说「医药/芯片/券商/白酒/军工/新能源车」也能命中数据源的细分行业名。
- `src/lib/masterLeagueTools.mjs`：5 个工具 + JSON Schema（可直接用于 function calling）。
  `get_market_overview` / `screen_stocks` / `get_stock_quote` / `get_stock_history` / `get_my_positions`。
- `src/app/api/master-league/tools/route.js`：零 LLM 调试入口，`GET ?tool=...&参数` 或 `POST {tool,args}`，用于人工检查工具取到的数据质量。

**关键决策**

- 放弃「一次拉全市场 5000 只」的方案：东财 `clist` 在被连续拉 56 页后开始返回空响应（实测被限流），且该方案对数据源不友好。改为「板块索引（1 请求）+ 按需查询（1~2 请求）」。
- 指数涨跌家数**不做跨指数相加**：创业板已含在深证里，相加会重复计数并被误读；改为按指数分别给出，市场温度用行业涨跌家数 + 涨停家数表达。
- 涨停池取不到时返回 `null` 而不是 `0`，避免把「没数据」误导成「今天没有涨停」。

**验证**

- `npm test`：29 个用例全部通过，其中 `scripts/market-snapshot.test.mjs` 新增 7 个（字段归一化、板块解析、别名映射、ST/新股剔除、概览口径、工具 Schema、注入假数据执行工具）。
- 真实数据实测（2026-09-13 收盘后）：
  - 概览：上证 3888.11 -1.18%、深证 -1.08%、创业板 -0.49%；49 个行业下跌、0 个上涨；涨停 40 只（闽东电力等）；活跃行业 电子信息 1617 亿、电子器件 1597 亿。
  - `screen_stocks` 行业别名「医药」→ 生物制药 + 医疗器械，19 只命中，按涨幅返回旗天科技、沃森生物、片仔癀等。
  - `screen_stocks` 全市场「涨幅>5% 且成交额>10亿」→ 39 只命中，含风华高科 10%、三环集团 5.66%。
  - `get_stock_quote 600276` → 恒瑞医药 42.67、-0.61%、成交 33.94 亿、PE 31.7、化学制药。
  - `get_stock_history 600276&days=5` → 返回最近 5 根日线。

**影响范围**：新增文件与只读调试接口，未接入大师决策循环，因此**线上联赛表现完全不变**（仍是预置剧本 + 真实行情结算）。

**下一步**：接一位大师跑 agent 循环（工具调用 → 决策 JSON），验证效果后再铺到 6 位官方大师与用户邀请的大师。


## 2026-09-13 · 决定暂不做「大师智能体每日自主决策」

**背景**：讨论过让每位大师成为独立智能体（人设 + 记忆 + 行情感知 + 结构化决策），收盘后各自调模型生成下一交易日计划，替代现在写死的 `LEAGUE_PLANS` 剧本。

**决策**：暂不实施，用户判断 token 成本不划算。公开赛继续沿用「预置剧本 + 真实行情结算」的方式。

**记录要点（供以后重启该议题）**

- 方案骨架：LLM 只输出 `{action, symbol, targetPct, reason, risk}`，成交价/持仓/收益仍由 `masterLeagueEngine.mjs` 按真实行情计算，避免模型编造收益。
- 前置依赖：需要「候选池」（收盘后筛出 30~80 只可交易且有真实行情的 A 股），否则大师只能在现有 9 只标的里选，风格会趋同；候选池本身也需要额外开发量。
- 成本参考：6 位大师 × 每日 1 次，每次约 3~6k 输入 token，按 deepseek-chat 档位估算约每天几分钱到一毛多；真正的成本是工程与维护（幂等表、定时任务、候选池、输出校验、失败降级、接口从「每次重算剧本」改成「读底表决策」）。
- 若要低成本重启，可只做「开赛首日 + 每周一次」或只对用户邀请的大师（自带 prompt/Skill）开启。

**影响**：无代码改动，`LEAGUE_PLANS` 剧本与现有联赛表现保持不变；用户邀请的大师仍是「现金观望、等待开赛」的占位状态。


1. **先审视、再执行**：用户提出一个想法/优化点后，先快速审视其合理性、可行性与潜在风险（是否与现有设计/逻辑冲突、是否影响可读性或性能等）。如果觉得不合理、有问题或需要取舍，**先提出来与用户探讨，达成一致后再动手**，不直接照单全收。
2. 每轮改动后更新本文件（惯例）。

## 2026-09-13 · 线上 Supabase 执行大师实盘联赛底表迁移

**背景**：用户已登录 Supabase 控制台并要求代为建表，以便「邀请大师」数据对所有访客可见且长期留存，同时支持站长下架违规内容。

**执行**

- 在 Supabase 控制台（项目 `iwdngiqxugnswxqgetrs`，main/PRODUCTION 分支）SQL Editor 执行 [`supabase/master_league.sql`](../supabase/master_league.sql) 全文，返回 `Success. No rows returned`。
- 建表结果：`master_league_competitions`、`master_league_accounts`、`master_league_positions`、`master_league_decisions`、`master_league_comments`、`master_league_invites`、`master_league_invite_blocks` 共 7 张表 + `profiles.is_admin` 字段 + `is_admin()` / `master_invite_blocked()` 函数 + RLS 策略。
- 用匿名 key 逐表复验 REST 可读性：7 张表全部返回 200；`master_league_invite_blocks` 对匿名返回空数组（RLS 只放行管理员），未泄露黑名单。

**管理员**

- 站长确认为 `zhh0551@gmail.com`（账号 id `6ed64434-9551-45c3-a890-862269057a9f`），已执行 `update public.profiles set is_admin = true where email = 'zhh0551@gmail.com'`，返回 1 行 `is_admin = true`。
- 复查 `pg_policies`：5 张公开表各 1 条匿名/公开读策略，`master_league_invites` 4 条（公共读、本人插入、本人或管理员更新/删除），`master_league_invite_blocks` 2 条（仅管理员读写）；`is_admin()` 与 `master_invite_blocked()` 函数均存在。
- 本地站复验：联赛页加载正常，排名渲染完整，无「刷新失败」报错，邀请大师按钮可用；邀请表此时为空属正常（还没有人邀请）。

**待联调**：登录站长账号后，从邀请大师详情页确认「管理员审核」区和「下架并删除」按钮，并验证被下架的大师无法被原邀请人重新发布。

## 2026-09-13 · 修复本地测试站「页面乱序」（页面无样式）

**背景**：用户反馈本地站打开后排版错乱。排查发现 `/.next/static/css/app/*.css` 返回 500，页面拿不到样式表，多个模块面板堆叠成纯文本，看起来就是「乱序」。

**原因**：在 `next dev` 运行期间执行了 `npm run build`。两者共用 `.next` 目录，生产构建覆盖了开发产物，dev server 随后无法提供 CSS/JS chunk。

**处理**

- 结束旧 `next dev` 进程，清空 `.next` 后重启 `npm run dev`。
- 复验：`page.css` 返回 200（约 275KB），桌面 1280×800 与移动端布局均恢复正常，控制台无报错。

**约定**：以后需要跑 `npm run build` 时，先停掉本地 `next dev`，构建结束后再重启，避免再次污染开发产物。

## 2026-09-13 · 邀请大师改为公共底表留存，站长可下架违规内容

**背景**：用户要求其他用户邀请的大师对所有访客可见、数据长期留存；并且如果发现有用户借邀请位打广告，站长要能把这条邀请数据删掉。

**改动**

- 新增 `supabase/master_league_invites` 底表：匿名可读、登录用户只能插入/更新/删除自己的邀请，管理员可删任意邀请。
- 新增 `src/lib/leagueInvites.js`：`fetchLeagueInvites` / `publishLeagueInvite` / `deleteLeagueInvite` / `fetchCurrentProfile`，接 Supabase 公共读取与登录态写入。
- 新增 `src/lib/leagueInvitePolicy.mjs`：把「底表缺失降级」「被下架」等错误分类和删除模式抽成纯函数，便于测试。
- 公开排名把远端邀请大师与官方六位大师合并，其他访客刷新页面即可看到别人邀请的角色。
- 邀请需要先登录；未登录点击「邀请大师」复用现有登录弹窗。
- 邀请大师详情新增管理员审核区：显示邀请人、发布时间、提交的提示词和 Skill 内容，便于判断是否广告。
- 违规处理：管理员删除他人邀请时先写 `master_league_invite_blocks` 黑名单再删除数据，邀请人换浏览器也无法重新发布同一位大师；邀请人删除自己的邀请是直接删除，可正常改名重发。
- 底表未初始化（`PGRST205` / `42P01`）或旧库缺少 `profiles.is_admin`（`42703`）时静默降级：访客看到官方六位大师，不出现数据库报错，站长只按普通用户处理。
- 邀请发布失败时抽屉内给出可读文案，不再直接抛 Supabase 原始错误。

**影响范围**：大师实盘联赛邀请与排名；Supabase 底表 `master_league_invites`、`master_league_invite_blocks`、`profiles.is_admin`；管理员审核入口。

**验证**

- `npm test`：22 个用例全部通过，新增「底表缺失静默降级」和「邀请人删除 / 管理员下架」两组用例。
- `npm run build`：通过。
- `GET /?tab=master-league`：HTTP 200，联赛页正常渲染。
- 待办：线上 Supabase 尚未执行 `supabase/master_league.sql`，邀请持久化需要在 SQL Editor 跑一次后才生效（迁移前页面不报错，但邀请无法公开留存）。

## 2026-09-13 · 合并为单一公开赛并开放邀请大师参赛

**背景**：用户决定去掉擂台赛，只保留公开赛；移除公开赛/擂台赛切换 Tab，允许用户邀请指定大师加入公开赛，统一赠送 10 万元初始额度，并改为按累计收益率排名。

**改动**

- 删除擂台赛控制面板、停止/重启操作、比赛状态和模式切换 Tab。
- 保留邀请大师侧边抽屉，改为“邀请参加公开赛”。
- 用户邀请的大师直接加入公开赛，统一获得 100,000 元初始额度，赛前不生成虚构收益。
- 公开赛排名改为按累计收益率降序，收益绝对值只作为同收益率时的次级排序。
- 邀请大师同步到大师 PK 成员库。
- 新增 `masterLeagueInvites.mjs`，替代原擂台赛快照引擎。
- 旧 `thinktank_master_league_arena_v1` 仅用于迁移历史邀请大师 ID。

**验证**

- `npm test`：20 个用例全部通过，覆盖 6 位大师、按收益率排名、10 万初始额度和邀请大师合并。
- `npm run build`：通过。

## 2026-09-13 · 公开赛调整为 6 位历史投机大师并增加人物简介

**背景**：用户希望公开赛避免价值型低换手和现实A股业绩剧透，同时用不同投机风格制造碰撞，并让不了解这些历史人物的用户能快速读懂。

**改动**

- 公开赛阵容调整为：利弗莫尔、理查德·威科夫、尼古拉斯·达瓦斯、杰拉尔德·勒布、安德烈·科斯托拉尼、伯纳德·巴鲁克。
- 六位均为已故、非A股实盘背景的历史投资者，覆盖趋势突破、量价博弈、箱体动量、机动成长、情绪周期和事件驱动。
- 每位大师新增时代、一句话简介和A股风格映射。
- 当前大师策略名下方增加一句话人物简介。
- 大师详情新增“参赛者档案”，展示时代、原始方法和A股映射。
- 重写六人的预置赛季计划与互评样本，保留每位至少两笔当日策略。

**验证**

- `npm test`：19 个用例全部通过，新增公开赛 6 人配置与简介覆盖测试。
- 浏览器与构建待最终回归。

## 2026-09-12 · 修复邀请抽屉按钮图标对齐

**背景**：用户指出擂台赛邀请抽屉的“创建并加入擂台”按钮加号图标未与文字对齐。

**改动**

- 邀请抽屉内的 Skill 上传按钮和提交按钮统一改为 inline-flex 垂直居中。
- 固定按钮图标尺寸、行高和对齐方式，图标与文字间距统一为 7px。

**验证**

- 浏览器计算样式确认按钮为 flex 布局，图标固定为 `15 × 15px` 并垂直居中。

## 2026-09-12 · 擂台赛邀请改为大师 PK 同款侧边抽屉

**背景**：用户要求删除“从大师 PK 已邀请角色中加入”，并让邀请大师使用与大师 PK 完全一致的侧边浮层。

**改动**

- 删除擂台赛页面的复用大师快捷区域。
- 邀请大师从页面内嵌表单改为右侧抽屉。
- 抽屉复用大师 PK 的遮罩、滑入动画、标题栏、关闭按钮、内容区和吸底操作栏样式。
- 保留提示词、投资风格和 Skill 上传能力。
- 支持点击遮罩或按 Esc 关闭抽屉。

**验证**

- 浏览器实测：复用快捷区域不存在，邀请按钮可打开侧边抽屉，遮罩存在，页面内嵌表单不存在。

## 2026-09-12 · 移除真实行情状态胶囊

**背景**：用户要求删除公开赛右上角“真实行情已结算”状态提示。

**改动**

- 删除公开赛 masthead 中的行情结算状态胶囊。
- 保留刷新按钮和加载阶段“读取公开赛数据”提示。

**验证**

- 主赛场右上角只显示刷新按钮。
- `npm test` 18 个用例通过，`npm run build` 通过。

## 2026-09-12 · 排名表整行可点击

**背景**：用户要求公开赛排名任意位置都能点击进入大师详情，擂台赛保持一致。

**改动**

- 排名表每行整体增加点击热区，点击任意单元格均可进入详情。
- 行支持键盘聚焦，并支持 Enter / Space 打开详情。
- 大师名称和右侧箭头改为纯展示元素，避免嵌套点击目标。
- 公开赛和擂台赛共用同一个排名组件，因此行为一致。

**验证**

- 行级别设置 `role="link"`、`tabIndex=0` 和键盘处理。
- `npm test` 18 个用例通过，`npm run build` 通过。

## 2026-09-12 · 优化大师切换卡片细节

**背景**：用户指出当前人物外框过深且顶部缺失、头像下方不需要显示“2 笔”、选中态底部托底线需要删除。

**改动**

- 当前人物边框改为低饱和暖金，取消上浮位移，避免顶部被裁切。
- 大师头像下方只保留名次，不再显示策略笔数。
- 删除选中态底部的粗托底短线。

**验证**

- 浏览器实测：选中卡片顶部完整、`transform` 为 `none`、伪元素内容为 `none`，文字只显示姓名和名次。

## 2026-09-12 · 重做公开赛加载状态

**背景**：用户反馈加载时四个占位块带有明显框线和分割，希望改为加载动效与文案。

**改动**

- 删除四列带边框的加载骨架。
- 新增居中的旋转光环、底部呼吸点和加载文案。
- 加载状态不再使用任何外框或分割线。

**验证**

- 页面加载阶段显示“正在读取公开赛数据 / 正在同步真实行情与大师账户”。
- `npm test` 18 个用例通过，`npm run build` 通过。

## 2026-09-12 · 强化大师切换反馈、白色排名和红涨绿跌

**背景**：用户希望人物切换更明显，公开赛排名改为白色底，并让收益率按 A 股习惯着色。

**改动**

- 大师头像切换增加默认浅底、悬停描边、选中金边、外发光、上浮和底部指示条。
- 公开赛排名区域背景改为白色，与下方策略评论面板保持一致。
- 联赛收益数值统一采用 A 股颜色习惯：正收益红色，负收益绿色，零值保持中性。
- 提高表格数据颜色优先级，避免被通用表格文字颜色覆盖。

**验证**

- 浏览器实测：选中头像与未选中头像的背景、边框和透明度明显不同。
- 排名区域背景为 `rgb(255, 255, 255)`。
- 负收益率显示绿色，正收益显示红色。

## 2026-09-12 · 人物切换移入统一策略面板

**背景**：用户希望人物头像切换不要悬在白色区域外，保持策略与评论的一体性。

**改动**

- 将横向大师头像切换移动到白色策略面板内部顶部。
- 头像切换、策略列表和评论区现在都由同一个白色容器承载。
- 下方仍使用短分割线区分策略与大师互评。

**验证**

- 浏览器 DOM 确认：头像切换是白色策略面板 `strategyLayout` 的直接子区域。
- 外层面板背景为白色，布局和大师切换功能正常。

## 2026-09-12 · 降低擂台赛页面切割感

**背景**：用户反馈擂台赛页面边框和横线较多，视觉分割偏重。

**改动**

- 擂台赛控制面板移除上下边框，改为浅色圆角填充。
- 参赛大师、空状态、复用大师和创建表单移除强边框，改为柔和背景层级。
- 保留按钮、输入框等必要控件边界。

**验证**

- 浏览器计算样式确认：控制面板、参赛大师卡和表单边框均为 `0px`，面板使用浅色填充。

## 2026-09-12 · 评论区标题改为大师互评策略

**背景**：用户要求将动态标题“利弗莫尔的评论区”统一改成“大师互评策略”。

**改动**

- 右侧评论区域标题固定显示“大师互评策略”。
- 大师头像切换后评论内容仍按当前大师联动。

**验证**

- 页面标题显示为“大师互评策略”，切换大师和点赞功能保持正常。

## 2026-09-12 · 合并策略与评论面板

**背景**：用户希望策略与评论两块白底合并成一个整体，中间只保留一段短分割线。

**改动**

- 左右两栏改为共用一个白色圆角面板。
- 移除两块面板各自的独立背景和圆角。
- 中间增加居中的 64px 短竖线作为内容分界。
- 移动端短竖线自动切换为短横线。

**验证**

- 浏览器实测：合并容器背景为白色，左右栏背景透明，短竖线尺寸约 `1 × 64px`。

## 2026-09-12 · 策略与评论两栏改为等高白色面板

**背景**：用户希望策略左栏底色铺满整列，并让右侧评论区使用白色背景。

**改动**

- 今日大师策略左栏改为白色面板，高度跟随网格拉伸，铺满策略内容下方空白。
- 右侧评论区改为相同白色面板和圆角。
- 两栏保持等高，外层继续使用浅色背景作为整体容器。

**验证**

- 浏览器实测：左右两栏高度均为 `503px`，背景均为 `rgb(255, 255, 255)`。

## 2026-09-12 · 降低策略与评论区域分割感

**背景**：用户反馈大师头像、策略和评论区域内有多条横线与竖线，分割感过重。

**改动**

- 移除策略评论区容器外框和头像 Tab 底线。
- 移除左右两栏标题底线与中间竖分隔线。
- 移除策略组外框、策略行虚线和评论行分隔线。
- 保留浅色统一背景、栏间距和悬停反馈维持结构辨识。

**验证**

- 浏览器计算样式确认：容器、头像栏、两栏标题、栏间、策略组、策略行和评论行的边框宽度均为 `0px`。
- 大师切换和策略/评论内容保持正常。

## 2026-09-12 · 降低排名区域线条分割感

**背景**：用户反馈排名表横向线条过多，页面分割感过重。

**改动**

- 去掉排名区域外框、标题底线、表格上下边框和单元格行线。
- 顶部数据说明去掉边框，仅保留浅色底。
- 通过行高和悬停背景维持可读性，不再依赖多组分隔线。

**验证**

- 浏览器计算样式确认：排名容器、标题、表格外框和单元格的边框宽度均为 `0px`。
- 排名信息、详情入口和悬停反馈保持正常。

## 2026-09-12 · 统一排名表第 4 名与分隔线样式

**背景**：用户指出第 4 名与前 3 名的背景颜色不一致，排名区域的分隔线偏白。

**改动**

- 移除仅对前三名生效的渐变行背景，四行统一使用透明底色。
- 名次数字全部使用同一暗金色。
- 排名表移除白色半透明底，单元格分隔线改为与页面一致的暖灰/低饱和金色。
- 保留行悬停时的轻微强调。

**验证**

- 浏览器计算样式确认：四行背景一致、四个名次颜色一致。
- 前 3 行分隔线一致为暖灰色，最后一行按表格规则不显示底边线。

## 2026-09-12 · 移除联赛页面向用户暴露的解释性文案

**背景**：用户指出页面上存在面向开发和运营的解释性提示，不适合展示给普通用户。

**改动**

- 删除“公共底表待配置 service role。”
- 删除评论区“3 条 · 随机排序”辅助文案。
- 删除策略区“同一大师的多只股票统一归入今日策略”辅助文案。

**验证**

- 浏览器页面不再出现以上三处文案，排行榜、策略切换和评论互动保持正常。
- `npm test` 18 个用例通过，`npm run build` 通过。

## 2026-09-12 · 移除排名表荣誉列

**背景**：用户要求拿掉完整排名中的整列“荣誉”标识。

**改动**

- 删除排名表的“荣誉”列。
- 保留数字名次、大师、资产、收益率、今日收益、现金和详情入口。

**验证**

- 排名表不再渲染荣誉列。
- `npm test` 18 个用例通过，`npm run build` 通过。

## 2026-09-12 · 移除今日赛况统计栏

**背景**：用户要求拿掉排名上方的“今日赛况”统计条。

**改动**

- 删除今日赛况标题、排名变化文案以及参赛大师、今日策略、大师点评三项统计。
- 保留其后的完整排名、大师头像切换、策略列表和评论区。

**验证**

- 页面不再渲染今日赛况统计条，其他区域顺序与联动保持不变。
- `npm test` 18 个用例通过，`npm run build` 通过。

## 2026-09-12 · 每日策略改为横向大师头像切换

**背景**：用户要求移除策略行右侧箭头，不再进入策略二级页，并把每日策略改成横向头像选择，同时联动对应评论区。

**改动**

- 移除今日策略行右侧箭头，策略行改为纯展示，不再跳转观点详情页。
- 删除评论区“查看完整策略”入口和观点详情二级页。
- 在策略与评论浅色容器内新增横向大师头像 Tab，展示头像、姓名、当日策略数量和名次。
- 点击头像后，左侧只展示该大师的今日策略，右侧只展示该大师收到的评论。
- 策略理由直接在当前页面完整展示，不再做二级页面跳转。
- 大师详情的策略历史改为纯展示，不再进入二级观点页。

**验证**

- 浏览器实测：横向头像列表完整显示四位大师，点击索罗斯后策略与评论区同步切换。
- 今日策略和评论区中不再出现跳转二级页的入口。
- `npm test` 18 个用例通过，`npm run build` 通过。

## 2026-09-12 · 移除策略与评论区域顶部标题

**背景**：用户要求拿掉今日大师策略与评论区域上方的标题、说明和当前大师提示。

**改动**

- 删除策略与评论浅色容器顶部的“今日大师策略与评论”标题区。
- 保留左右双栏、浅色容器和“点击大师切换对应评论区”的交互逻辑。

**验证**

- 页面不再渲染该顶部标题区域，策略列表和评论区间距正常。
- `npm test` 18 个用例通过，`npm run build` 通过。

## 2026-09-12 · 联赛排名显示名次与荣誉，并增加填充底色

**背景**：用户要求完整排名明确展示 `1/2/3/4` 名次，把冠军等荣誉标识放到其他位置，并突出排名区域。

**改动**

- 名次列恢复为独立数字 `1、2、3、4`，不再用“冠军/榜眼/探花”替代名次。
- 新增“荣誉”列：第 1/2/3 名分别显示冠军、榜眼、探花徽标，其余名次显示占位符。
- 公开赛完整排名区域增加浅色填充、浅边框和更大的圆角内边距。
- 排名表格在浅色容器内使用半透明底色，强化区域层级。

**验证**

- 浏览器实测：名次列依次为 `1、2、3、4`，荣誉列依次为冠军、榜眼、探花。
- 排名区域背景色已应用，表格仍在原位置展示。

## 2026-09-12 · 联赛策略与评论合并为联动整体

**背景**：用户希望今日大师策略与评论区形成一个完整视觉区域，并且点击某位大师后，右侧只查看这位大师收到的点评。

**改动**

- 今日大师策略与评论区外层增加统一浅色填充容器和顶部说明。
- 大师策略组改为可点击选择的联动开关，当前大师使用浅色高亮。
- 右侧评论区改为跟随当前大师切换，例如选择利弗莫尔只显示利弗莫尔收到的点评，选择索罗斯则切换为索罗斯的点评。
- 默认选中排名第一的大师；切换公开赛/擂台赛或榜单变化后自动校正当前大师。

**验证**

- 浏览器实测：默认显示利弗莫尔的评论区；点击索罗斯策略组后可切换到索罗斯的评论区。
- 策略和评论已包含在同一个浅色圆角容器内。

## 2026-09-12 · 大师详情页精简：隐藏赛事头部，放大返回按钮

**背景**：用户反馈进入大师详情后，顶部赛事头、模式切换和数据说明与详情内容重复，希望只保留返回按钮。

**改动**

- 大师详情和观点详情隐藏顶部公开赛/擂台赛 masthead、模式切换、刷新按钮和数据说明。
- 详情页仅保留返回按钮和详情正文。
- 返回按钮从纯文字小按钮升级为 44px 高胶囊按钮，图标放大到 20px，并增加描边和悬停反馈。

**验证**

- 浏览器实测：大师详情中赛事标题和模式导航均不可见。
- 返回按钮实测约 `119 × 44px`，点击可返回排名列表。
- `npm test` 18 个用例通过，`npm run build` 通过。

## 2026-09-12 · 大师实盘联赛升级：公开赛 / 擂台赛与公共底表

**背景**：用户要求把实盘联赛拆成官方公开赛与用户擂台赛，重做排名氛围、合并策略与评论，并把公开赛数据持久化到公共底表。

**改动**

- 新增 `public` / `arena` 两种模式：
  - 公开赛由平台官方组织，固定四位大师，元数据为 100,000 元、A 股、2026-09-14 正式开赛；当前显示测试预演数据。
  - 擂台赛支持邀请已有自定义大师，或填写提示词、上传 MD/TXT/JSON/YAML Skill 创建新大师。
- 擂台赛支持停止比赛、重新开始；状态、参赛大师 ID 和随机种子保存到 `thinktank_master_league_arena_v1`。
- 擂台赛创建的大师回写主页面 `custom-masters-v1`，与大师 PK 共用人物库；浏览器已验证新角色可在 PK 搜索到。
- 移除单独的“赛季冠军榜”区块，首页直接展示完整排名；前三名显示冠军、榜眼、探花徽标，点击大师仍可进入详情查看持仓和曲线。
- 今日大师策略与大师评论区改为双栏：左栏按大师归组，多只股票和多笔策略统一展示；右栏从不同大师互评中随机抽取。
- 公开赛预置策略扩展到每位大师每日两笔，可同时包含买入、卖出、加仓、减仓和持有。
- 新增 `supabase/master_league.sql`：比赛、账户、持仓、决策、评论五张公共底表；公开数据允许匿名读取，服务端 service role 负责公开赛同步。
- 新增 `src/lib/masterLeagueDb.js`：实时结算后自动 upsert 公共快照；实时行情不可用时优先读取底表快照。
- 新增 `src/lib/masterLeagueArena.mjs`：无历史行情的自定义大师先使用可重复的测试预演账户，保证擂台流程和 UI 可验证。

**为什么这样做**

- 公开赛与擂台赛的组织权、参与者和管理动作不同，必须明确分离，避免用户修改官方名单。
- 自定义大师继续复用现有大师库，保证用户创建一次即可在 PK、单聊和擂台赛中使用。
- 公开赛数据走服务端 service role 写入，浏览器只读，避免匿名用户直接篡改官方账户和收益。

**影响范围**

- 联赛前端结构、公开赛 API、擂台赛本地状态、自定义大师同步、Supabase 新表和环境变量。
- 现有大师 PK 功能逻辑未改，只新增自定义大师数据源入口。

**验证**

- `npm test`：18 个用例全部通过，其中联赛相关 7 个。
- `npm run build`：通过。
- 浏览器实测：公开赛完整排名、冠军/榜眼/探花徽标、双栏策略和随机评论正常；大师策略按大师归组且可显示多只股票。
- 浏览器实测：擂台赛深链可恢复，提示词创建、Skill 上传预填、停止/重启、加入排名均正常；新角色可在大师 PK 搜索到。
- API 实测：`GET /api/master-league` 返回公开赛元数据、每位大师两笔当日策略和 `persistence` 状态。

**当前限制**

- 本机 `.env.local` 未配置 `SUPABASE_SERVICE_ROLE_KEY`，因此测试接口返回 `persistence.reason=missing_service_role`，尚未实际写入 Supabase。
- 运行时需要在 Supabase 执行 `supabase/master_league.sql`，并在 Vercel 配置 service role 后，公开赛持仓和收益才会正式写入公共底表。
- 擂台赛目前是浏览器本地测试态；登录用户的跨设备云端同步属于下一阶段。

## 2026-09-11 · 新增「功能箱」并合并四个专项模块

**背景**：左侧导航模块持续增多，用户要求把芒格教你读财报、缠中说禅看短线、纳瓦尔知识学堂、鱼大基础面研究合并进一个「功能箱」入口，在内部按 Tab 查看。

**改动**

- 新增 `src/components/ToolboxTabs.js` 与 CSS Module：功能箱标题、四个 Tab、读屏语义和移动端横向滚动。
- 桌面左侧导航、移动端底部导航、功能大厅统一改为单一「功能箱」入口。
- 四个原模块保持原组件和功能不变，只重组导航与展示容器；非当前面板使用 `.ws-hidden` 隐藏，不卸载组件。
- 新 URL：`?tab=toolbox&tool=munger|zen|naval|fundamental`。
- 兼容旧 URL：`?tab=munger|zen|naval|fundamental` 自动进入功能箱对应 Tab。
- 使用 `thinktank_toolbox_tab` 保存最后选择的 Tab，刷新后恢复。
- 根据反馈调整：功能箱移动到左侧导航最后、行业周期分析下方；四个 Tab 去掉副说明并缩小为 34px 高的紧凑胶囊。

**为什么这样做**

- 减少主导航噪声，把低频但完整的专项工具收在一个稳定的二级入口。
- 不复制或重写已有四个模块，降低回归风险和后续双轨维护成本。

**影响范围**

- 主导航、移动端底部导航、功能大厅、模块 URL 状态和本地存储。
- 四个功能模块内部逻辑、接口和数据结构未改。

**验证**

- `npm test`：16 个用例全部通过。
- `npm run build`：通过，首页 Bundle 和四个模块仍成功构建。
- 浏览器实测：桌面导航顺序为行业周期分析 → 功能箱；功能箱默认落在芒格财报；紧凑胶囊均为约 131×34px；缠论、知识学堂、基础面研究 Tab 均可切换；对应面板互斥显示，URL 的 `tool` 参数同步更新。
- 旧模块 URL 自动映射到对应 Tab；刷新后保持最后选择；390×844 移动端无页面横向溢出，功能箱 Tab 可横向滚动。

## 2026-09-11 · 新增「大师实盘联赛」V1 内测赛季

**背景**：用户提供《大师实盘联赛｜需求文档 V1.0》，希望在现有站点中加入利弗莫尔、索罗斯、巴菲特、霍华德·马克斯四位大师的实盘比赛模块。

**已完成**

- 接入统一主导航：桌面侧栏、移动底部 Tab、功能大厅均新增「大师实盘联赛」，并支持 `?tab=master-league` 深链。
- 新增联赛工作台：冠军榜、今日赛况、下一交易日决策、大师详情、完整排名、收益曲线、当前持仓、决策历史、观点详情和大师交锋。
- 新增 `GET /api/master-league`：东方财富 → 腾讯证券 → 新浪财经三级行情回退；5 分钟进程内缓存；30 次/分钟/IP 限流。
- 新增纯函数结算引擎 `src/lib/masterLeagueEngine.mjs`：100 股整数倍、次日开盘执行、收盘结算、现金约束、收益曲线及排名。
- 新增四位大师画像、内测赛季计划及大师点评样本 `src/data/masterLeague.js`。交易计划是预置内测序列；成交价、持仓市值、净值和排名均基于真实日线计算。
- 行情不可用时降级为初始资金和待执行计划，界面明确提示，不伪造交易和收益。
- 用户可给观点与评论点赞，状态存储在 `thinktank_master_league_likes_v1`。
- 更新 SEO/README/PRD/架构/QA，并新增 `PRODUCT.md` 记录产品事实。

**为什么这样做**

- 先满足需求文档的 MVP 内容闭环，同时避免在没有数据库、定时任务和公共赛季的前提下伪造“每天自动交易”的能力。
- 账户展示与真实行情强关联，后续接入 AI 每日决策和持久化时无需重写前端结算逻辑。

**影响范围**

- 导航、首页工作台、SEO 元数据、新增联赛 API、行情数据流、浏览器本地点赞与回归测试。
- 现有大师 PK、选股池和其他模块逻辑未改动。

**验证**

- `npm test`：16 个用例全部通过，其中 5 个为联赛结算新增用例。
- `npm run build`：通过，联赛 API 和页面成功进入构建产物。
- 本地实际行情接口：`GET /api/master-league` 返回 HTTP 200，四位大师均有账户、决策、持仓/待执行计划、收益曲线和排名。
- 浏览器实测：桌面与 390×844 移动视口无横向溢出；导航、筛选、大师详情、观点详情、评论/观点点赞与刷新持久化均通过。
- `impeccable detect`：联赛 JS/CSS 无命中项。

**当前边界**

- 尚未接入每日收盘 AI 自动生成计划、公共数据库、定时任务和公共点赞统计；这些能力已在 `memory/QA.md` 和 PRD 中列为下一阶段。
- 手续费、印花税和更严格的交易日历/停牌规则暂未实现。


- [ ] **（待办 · 用户要求记录）租一台服务器（VPS）部署 czsc 缠论服务，供线上平台调用，实现生产级精确缠论**
  - **为什么会有这条待办**：缠论大师最初是"简化版"自研算法（只移植了分型/笔/中枢/背驰的简化规则，没做线段/特征序列/严格笔定义/中枢合并）。2026-08-12 用同一份真实K线把"简化版"和原项目 czsc 对比，发现**分型可对齐，但末笔方向、最近中枢、笔/中枢数量会不一致**（比如茅台末笔方向：原项目=下降、简化版=上升；旭创最近中枢：原项目 815-918、简化版 554-631）——对"缠论大师"输出来说是实质性错误（会把方向说反、中枢说错）。
  - **临时的解决办法**：不在平台里塞 czsc（Vercel serverless 跑不了 Python+Rust），而是把原项目装在本机，做成一个 HTTP 服务（`/Users/zxiansheng/Desktop/skill仓库/czsc-service`，端口 127.0.0.1:8701，数据源三级回退 东财→腾讯→新浪），平台以后通过"能力包适配器"调用它 = 精确缠论。本地已验证输出与原项目逐项一致。
  - **为什么不能一直用本地**：本机服务只有开发/自己能用（Vercel 线上服务器够不到你家电脑）。要让"缠中说禅"对**线上用户**提供精确缠论，就必须有一台 24 小时在线的服务器来跑这个服务。
  - **触发条件**：当决定把缠论作为主打能力、要对线上用户提供生产级精确度时执行。
- [ ] **（待办 · 2026-09-08 用户决定）租「中国香港」轻量服务器（免备案）跑 RSSHub + czsc 缠论服务**
  - **用途**：① 自建 RSSHub 并配 ZHIHU_COOKIE → 解锁知乎正文（`RSSHUB_BASE` 指向它，顺带解决公共 RSSHub 抽风/雪球稳定性）；② 与 czsc 精确缠论共用同一台。
  - **关键约束**：用户**目前不备案** → 地域选「中国香港/海外」免备案；分工是 Vercel 跑网站、VPS 跑抓取源，二者配合不是二选一。
  - **触发**：决定把「跟踪大师动态」知乎正文、生产级缠论做深时执行；部署脚本可提前备好放仓库。
## 📌 当前待办（2026-09-01 更新 · 最近一次会话状态）

> ✅ 2026-09-08 更新：本轮「跟踪大师动态 / Lucide 图标 / 选股池行情前端缓存 / 知乎仅链接卡片」已提交并推送，Vercel 自动部署中；部署后线上复核。

- [ ] **（待办 · 用户要求记录）桌面组件（widget）正式发布——暂缓，后面再考虑**
  - **现状**：`widget/` 目录 MVP 已完成并验证（行情/快讯/问大师三 Tab，Tauri 2 壳：托盘左键显示/隐藏、右键菜单、关闭藏托盘、Dock 点击恢复；`npx tauri dev` 可跑，本机已验证全链路）。
  - **暂缓原因**：Mac 正式分发需 Apple Developer ID 签名 + 公证（$99/年），用户决定先不上线。
  - **正式上线前待办**：① 部署 `src/lib/cors.js` + `/api/news` CORS 改动到线上（push main 后 Vercel 自动部署）；② `npx tauri build` 打 .dmg/.exe；③ 网页引导入口（AI 设置抽屉 + 顶部导航 + `/widget` 下载页）；④ 下载渠道放自己服务器（别只放 GitHub Releases，国内访问慢）；⑤ 回流埋点 `utm_source=desktop_widget` 统计「下载→激活→回站→提问」漏斗。
- [ ] **推送 + 部署**：等用户能翻墙后执行 `git push`，Vercel 会自动部署（部署前先确认未提交的用户改动）
- [ ] **线上验证**：部署后在 yieldglide.com 用「英伟达」「腾讯控股」提问，确认美股/港股财务注入（Yahoo 路径）生效
- [ ] **本地完整对话前提**：`.env.local` 已配置 `DEEPSEEK_API_KEY`（本地可跑）
- [ ] **已提交**：masters.js、public/avatars/* 均已入库；`memory/project.md` 是旧项目（YieldGlide）残留，未提交
- [ ] （旧）Cloudflare 删除「非 www → www」跳转规则，只保留 Vercel 的「www → 非 www」，防止重定向死循环
- [ ] （可选）扩充公司词典：`src/app/api/chat/marketData.js` 的 `COMMON_SYMBOLS` 加一行即可
- [ ] 第二批优化（移动端/大师页/海报/持久化/拆分）已本地完成并构建验证，待部署后线上复核（含用户浏览器确认持久化）


## 2026-09-11 · 修复段永平新头像未在所有页面生效

**背景**：段永平头像文件已替换并上线，但鱼大基础面研究等页面仍显示旧图。

**根因**：所有 `MasterAvatar` 均使用 `/avatar.jpg?v=10`，浏览器继续命中旧版本缓存；图片文件本身已更新。

**改动**：
- `src/components/ui.js`：头像缓存版本从 `v=10` 升级为 `v=11`，统一强制刷新所有大师头像缓存。

**验证**：
- 线上 `/avatars/duan.jpg` 文件哈希与新头像一致。
- `npm run build` 通过。
- 提交 `1e77588` 部署后，线上鱼大基础面研究页面已加载 `/avatars/duan.jpg?v=11`，图片实际尺寸 1024×1024。

## 2026-09-11 · 替换段永平头像

**背景**：用户提供新的段永平照片，要求替换站内现有头像。

**改动**：
- 以用户提供的 `段永平.png`（1440×1440）为原图，按现有头像规范转为 `public/avatars/duan.jpg`。
- 输出规格：1024×1024 JPG，质量 90，页面引用路径和大师数据无需修改。

**验证**：
- `sips` 复核输出为 1024×1024 JPEG。
- 本地查看新头像文件，人物、裁剪和方向正常。
- `npm run build` 通过。

## 2026-09-11 · 优化行业周期评分环与默认展开项

**背景**：用户反馈行业周期结果页的评分环阶段文字落在圆环外；“尚未确认”“等待观察”“证伪条件”默认收起，影响快速阅读。

**改动**：
- `IndustryCycleAnalysis.js` / `.module.css`：评分值和 `/100` 与阶段文字组合后放入圆环内部，阶段文字随移动端尺寸自适应，不再悬挂在环外。
- 周期拐点：“尚未确认”“等待观察”默认展开。
- 结果底部：“证伪条件”默认展开。

**验证**：
- `npm test` 11/11 通过。
- `npm run build` 通过。
- 本地浏览器生成“宇树科技-W”结果：评分环显示 `53.9/100 繁荣`，阶段文字边界完全位于圆环内；“尚未确认”“等待观察”“未来观察清单”“证伪条件”四个 `details` 均为默认展开。

## 2026-09-11 · 修复选股池区间涨幅排序与表头交互

**背景**：用户反馈“区间涨幅”升降序结果不对，同时希望恢复原来尺寸合适的上下双箭头。

**改动**：
- 新增 `src/lib/tableSort.mjs`：统一数值/文本比较，数字值先转 Number，避免字符串字典序。
- 恢复原有上下双箭头交互：▲ 直接升序，▼ 直接降序，再次点击当前方向恢复原始顺序。
- “区间涨幅”改为带符号数值排序：▼ 从高到低，▲ 从低到高；正值始终排在负值上方（▼）或下方（▲）；空值始终排在末尾。
- 寒武纪池的入场价格、重仓价格、两次止盈价格也补齐升降序箭头和数值排序。
- 恢复双箭头布局和原字号，避免单箭头过小难以点击。

**验证**：
- `npm test` 11/11 通过，覆盖正负混合涨幅的数值降序、升序及空值末尾。
- `npm run build` 通过。
- 提交 `3bae98a` 部署后线上点击验证：▼ 前十项为 `+1.20 → +0.72 → +0.15 → 0.00 → -0.17 → -0.44 → -0.84 → -1.04 → -1.04 → -1.09`，▲ 前十项为 `-9.03 → -8.23 → -7.63 → -7.46 → -7.36 → -5.87 → -5.83 → -5.58 → -4.93 → -4.84`；14 个指标表头均显示两个排序按钮。

## 2026-09-11 · 修复盘前“中钢国际”行业周期分析报非 JSON 错误

**背景**：用户输入“中钢国际”启动行业周期分析时，前端报 `Unexpected token '<', "<!DOCTYPE "... is not valid JSON`。线上复现为行业周期接口在盘前返回 502，经 Cloudflare 后可能变成 HTML 错误页；前端固定调用 `res.json()`，因此把网关页当成接口 JSON 解析。

**根因**：东方财富盘前/休市时行情字段 `f43`（现价）会返回 `0`，但 `f60`（昨收）仍有有效值。统一行情层只读 `f43`，把 `0` 当无效行情；行业周期路由又要求 `quote.price` 为真，导致所有 A 股在盘前都可能被误判为“没有最新行情”并返回 502。

**改动**：
- `src/app/api/chat/marketData.js`：`f43 <= 0` 且 `f60 > 0` 时降级使用昨收，并增加 `isPreviousClose` 标记；避免把 `0` 当真实股价。
- `src/app/api/industry-cycle/route.js`：快照价格按实际情况标注“现价”或“上一交易日收盘”。
- `src/components/IndustryCycleAnalysis.js`：新增非 JSON 响应保护，5xx 网关页或 HTML 不再把浏览器原始 JSON 解析异常透传给用户，而是显示可重试的友好错误。

**验证**：
- 本地 `POST /api/industry-cycle` 输入 `000928`：HTTP 200，价格 `5.66`（昨收），行业“专业工程”，约 23.8s。
- 本地同接口输入用户原值“中钢国际”：HTTP 200，正确解析为 `000928`，返回结构化周期分析，约 20.5s。
- 新增 `src/lib/apiResponse.mjs` 与 `scripts/read-api-response.test.mjs`，`npm test` 4/4 通过，覆盖合法 JSON、HTML 502、文本 502 和 JSON 错误体。
- `npm run build` 通过；生产构建页面 HTTP 200，输入“中钢国际”接口 HTTP 200。修复后不再出现 `Unexpected token '<'`，完整数据与 AI 分析链路均可达。
- 提交 `41e96df` 推送 `origin/main` 并由 Vercel 自动部署后，线上 `POST https://yieldglide.com/api/industry-cycle` 输入“中钢国际”返回 HTTP 200，识别 `000928`、价格 `5.61`、周期结论“筑底”。

## 2026-09-11 · 支持“宇树”等中文模糊搜索并修复新代码首轮偶发 502

**背景**：用户输入科创板代码 `688836`（宇树科技-W）时行业周期分析偶发 502；输入中文“宇树”时返回“未识别到 A 股”。

**根因**：
- 东方财富新行情建议把科创板股票标记为 `Classify=23`，统一解析层只接受旧标记 `AStock`，因此“宇树”被过滤掉。
- 首次请求若东财行情偶发失败，`getQuote` 会把失败 Promise 负缓存 60 秒，导致同一实例内连续重试仍快速失败；`688836` 的 502 即属于这一链路。

**改动**：
- 新增 `src/lib/stockSearch.mjs`，统一识别 `AStock` 与 `Classify=23` 的 A 股建议；`marketData.js` 的东财搜索接入该规则。
- 新增 `GET /api/stock-search?q=...`，返回最多 8 条 A 股名称/代码候选，供行业周期输入框模糊搜索。
- 行业周期输入框新增 250ms 防抖候选下拉，输入“宇树”可选择“宇树科技-W / 688836”。
- 东财行情请求失败自动重试一次；行情失败不再写入 60 秒负缓存，避免一次抖动拖垮连续操作。

**验证**：
- `npm test` 7/7 通过，新增东财 `Classify=23`、旧 `AStock`、非 A 股过滤用例。
- `npm run build` 通过，新增 `/api/stock-search` 路由。
- 本地 `GET /api/stock-search?q=宇树`：HTTP 200，返回 `宇树科技-W / 688836`。
- 本地 `POST /api/industry-cycle` 输入“宇树”：HTTP 200，识别 `688836`、价格 `473.70`、周期阶段“复苏”，约 19.7s。

## 2026-09-08

### 新增「📡 大师动态雷达」模块（P0 · 雪球单源 · ⚠️ 本轮改动未提交/未部署）
**需求**：用户提供大师网络昵称 → 跟踪其在雪球/知乎/X 的最新发言；能抓原文抓原文，抓不到给原文链接。
**P0 范围（本次落地）**：新顶层模块「大师动态」+ 左侧大师列表/右侧时间线 UI + 手动刷新；先只接雪球，验证真实链路。

**实测结论（先审视发现，重要）**
- 雪球官网 xueqiu.com 已上 **阿里云 WAF + 滑块验证**：纯 HTTP/curl 拿不到用户时间线 JSON，headless 浏览器直接访问用户主页也会触发滑块；`xq_a_token` 由前端 JS 动态生成，无法纯 HTTP 获取。
- 因此生产别做"直接抓雪球官网"，改走 **RSSHub /xueqiu/user/:uid/:type** 通道（type 0=原发布动态）。公共实例 `rsshub.pseudoyu.com` 实测可用、返回当天真实原帖。
- 已核实并写入 `src/data/radarAccounts.js` 的账号：
  - 段永平（雪球 大道无形我有型）uid=1247347556 ✓（对应站内大师 id `duan`，复用头像）
  - 但斌 uid=1102105103 ✓（暂无站内头像，用首字圆形占位）
  - 待接入：林园（未确认其本人雪球账号）、X/知乎 源（二期）。

**实现**
- `src/data/radarAccounts.js`：被跟踪账号注册表（新增账号=加一行，先人工核实 uid）
- `src/app/api/radar/feed/route.js`：拉 RSSHub → 解析原帖（去 HTML/表情图、保留图片、按时间倒序合并）；5 分钟服务端缓存；单账号失败降级不拖累全局
- `src/components/MasterRadar.js` + `page.css` 的 rd-* 样式：左列「全部动态 + 各大师」、右区时间线卡片（原文链接/展开全文/图片/相对时间）；抓取失败显示"前往雪球主页"降级入口
- 入口接线：SidebarNav / FeatureHall / MobileShell / i18n / page.js（tab=radar，URL 可直达 ?tab=radar）
- 环境变量 `RSSHUB_BASE`（可选，默认公共实例；生产建议自建 RSSHub + 雪球 Cookie）

**已验证**：dev 下 `/api/radar/feed` 返回两位大师各 20 条当天原帖；页面 SSR 正常、无 console 报错；移动端单列无横向溢出；切大师过滤、展开全文正常；`npm run build` 通过。

**待办**
- [ ] P1：AI 总结（观点▲▼— + 提及公司）、「只看原文」筛选、定时增量刷新（Vercel Cron / 国内 VPS）
- [ ] P2：用户自添加大师账号（昵称→账号解析）、X/知乎/更多源、与大师选股池打通
- [ ] 本模块改动提交并部署到线上（含上线后配置 RSSHUB_BASE）


### 跟踪大师动态 · 迭代 2（2026-09-08 · ⚠️ 仍未提交/未部署）
按用户 5 点意见迭代：
1. **不跨大师合并**：去掉「全部动态」合并流，左列只按大师切换，每人单独时间线（可含雪球+知乎等多个"自己的"源）。
2. **改名**：模块「大师动态」→「跟踪大师动态」（导航/功能大厅/移动端/页内标题/英文 Track Masters，移动短标"跟踪"）。
3. **引入知乎**：内容源模型升级为多平台（`account.sources[]`），新增知乎源（RSSHub `/zhihu/people/activities/:uid`），内置示例：伍治坚（zhihu wuzhijiansingapore）。
4. **用户自定义链接跟踪**：左侧「＋ 添加跟踪来源」弹窗（大师昵称+原始链接，localStorage 保存）→ `/api/radar/source`：雪球/知乎主页识别转 RSSHub；其他网页尝试 RSS/Atom 自动发现（支持直接贴订阅地址）；都不行则"仅链接"降级并给原文链接。
5. **导航黑白图标**：新增 `components/Icons.js` 线性单色图标集，替换桌面左侧导航/移动端底部/功能大厅的彩色 emoji（currentColor 随主题）。

**知乎关键约束（实测）**：知乎用户内容在公共 RSSHub 实例全部 403（页面接口需 ZHIHU_COOKIE）；公共实例无该 Cookie。代码已按"可接"设计，但**要出知乎正文，需自建 RSSHub（建议国内 VPS）并配置 ZHIHU_COOKIE 后设 RSSHUB_BASE**。知乎源抓不到时 UI 如实降级为"仅链接 + 原因"。

**实现/文件**：`data/radarAccounts.js`（sources 结构）、`lib/radarFetch.js`（多平台抓取+通用 RSS/Atom 解析+链接识别+RSS 发现+缓存）、`api/radar/feed`（按大师返回多源）、新增 `api/radar/source`（自定义链接）、`components/MasterRadar.js`（重写：无合并流/自定义源/添加弹窗）、`components/Icons.js` + SidebarNav/MobileShell/FeatureHall、i18n、page.css（rd-* 扩展）。

**已验证**：段永平/但斌 雪球各 20 条正常；伍治坚(知乎)显示降级提示；自定义源粘贴雪球链接→20 条内容、直接贴 atom.xml→正常解析；导航 7 个单色 svg、无 emoji、移动端无溢出、功能大厅正常；`npm run build` 通过。

**新增待办**
- [ ] 知乎正文解锁：自建 RSSHub + ZHIHU_COOKIE（或提供可用实例），配 RSSHUB_BASE
- [ ] 公网 RSSHub 偶发超时：主备实例/自建，前端失败重试体验再优化
- [ ] X 源（需专用通道）与 AI 总结（P1）



### 选股池行情「收盘后只拉一次」落地为前端持久缓存（2026-09-08 深夜 · ⚠️ 未提交）
**现象/原因**：此前 commit 36f79b1 只做了服务端内存缓存（收盘→下一开盘）；内存缓存随 dev 重启 / Vercel 冷启动即丢，前端每次进页面仍会重新请求（实测首拉 ~6.5s）。且选股池组件常驻挂载，任意页面加载都会后台发池子行情/评级/区间请求。
**改动**：
- 三个接口返回 `meta.cacheUntilMs`（有效截止= 收盘→下一开盘 / 盘中≈60s / 评级30min）：`/api/pools`(POST)、`/api/pools/range`、`/api/pools/ratings`
- StockPools 前端新增 localStorage 持久缓存（`thinktank_pool_cache_v2`，带上限清理）：详情/评级/区间命中有效期直接渲染**不发请求**；无有效期或失败的做 10 分钟短时负缓存，避免每次重试（如美股 Yahoo 区间失败）
**实测**：同一浏览器第二次进入选股池：行情 POST 0、评级 0、区间 0（首次完整加载后）。
**注意**：代码更新后需浏览器硬刷新一次以载入新 JS；此后收盘时段内再进不请求，直至下一开盘自动失效。



### 收尾：全部落地并推送线上（2026-09-08 深夜 · 已提交已推送）
- 图标体系改为 **Lucide**（开源线性图标库，替换手绘/emoji）：PK 用交叉双剑 Swords，其余 Newspaper/FileText/TrendingUp/Target/Radar/BookOpen；桌面左导航、移动端底 Tab、功能大厅统一黑白。
- 「知乎仅链接」升级为友好卡片（头像+名字+说明+「前往知乎主页查看最新发言」按钮+提示），抓到正文时同一位置自动变成时间线，不编造内容。
- 选股池：接口返回 `meta.cacheUntilMs`，前端 localStorage 持久缓存 → 收盘后“拿过一次就不再请求”（第二次进入实测 POST/评级/区间均 0），失败负缓存 10 分钟。
- 明确结论并记录待办：知乎正文解锁需「香港 VPS(免备案) + 自建 RSSHub + ZHIHU_COOKIE」；Vercel 与 VPS 分工；不部署时知乎只提供链接、观点提炼走可抓平台或用户一键提炼。


### 跟踪大师动态：暂时隐藏（2026-09-08 深夜 · 已推送线上）
- **原因**：能力未就绪（知乎正文需 Cookie/香港 VPS；公共 RSSHub 偶发抽风），先隐藏入口，避免把半成品暴露给线上用户。
- **做法**：桌面左侧导航 / 移动端底部 / 功能大厅入口全部移除；page.js 卸载组件与 tab 分支。
- **保留**：代码全部保留（components/MasterRadar.js、api/radar/*、data/radarAccounts.js、lib/radarFetch.js、Lucide 图标等），i18n key 也保留；能力就绪后放开入口即可（含 ?tab=radar 直达）。
- **待办不变**：香港 VPS + 自建 RSSHub + ZHIHU_COOKIE 解锁后放开；隐藏期间线上仍走公共 RSSHub 配置能力。


### 我的股票池 · 今日红盘「小红花公益入口」（2026-09-08 · 已推送线上）
- **触发**：在「大师的选股池 → 我的股票池」下，当当前用户池**当日等权收益 > 0（红盘）**时，「我的股票池」页签下方出现 🌸 小红花入口（显示今日 +x.xx% · 捐朵小红花）。
- **交互**：不是直接跳转——先弹窗（暖心文案：今天赚到啦，送你一朵小红花…），可选「再想想」或「去腾讯公益 →」（新窗口打开 https://gongyi.qq.com/）。
- **克制**：每天最多**自动弹出一次**（localStorage 记日期，用户可手动再点入口打开）；文案含「公益为自愿行为，与本网站无关 · 理性捐赠，量力而行」。
- **实现**：`components/StockPools.js`（sp-flower 入口 + sp-flower-modal）+ `page.css`；红盘判断用 `detail.short.today.ret > 0`（仅我的股票池）。实测紫金矿业 +3.01% 触发正常、无报错。


### 小红花弹窗样式对齐站内（2026-09-08 · 已推送）
- 弹窗改回与站内一致的对话框样式：白卡圆角 10 / 380 宽 / 22 内边距，标题（🌸 今天赚到啦，送你一朵小红花）+ 正文 + 右下角「再想想 / 去腾讯公益 →」（按钮沿用 mg-btn / sp-del-cancel 同款）。


### 小红花弹窗文案更新（2026-09-08 · 已推送）
- 文案改为：「今日红利，兑换一朵小红花 🌸」+ 三段正文 + 斜体落款「公益纯属自愿，请依心意和能力而行。您的善意，已比涨幅更动人。」


### 温度计称呼跟随持有人（2026-09-08 · 已推送）
- 只「寒武纪的鳄鱼」池保留「鱼池温度计」+「今日/昨日/本周鱼池」；
- 我的股票池 →「我的持仓温度计」，其他大师（如巴菲特）→「XX的温度计」；
- 其余池子的周期标签不再带「鱼池」二字（只显示 今日/昨日/本周）。


### 寒武纪鱼池：Excel 完整数据录入 + 四档价位列（2026-09-09 · 已推送）
- **池子清单**（用户选 B 方案）：保留 高争民爆002827/巨化股份600160，补入 岳阳兴长000819/中牧股份600195/三友化工600409 → **68 只**（Excel 67 行含北元化工重复一行，去重 66 只 + 保留 2 只）。
- **新增四列**：入场价格 / 重仓价格 / 第一次止盈价格 / 第二次止盈价格，放在【区间涨幅】右侧，**仅「寒武纪的鳄鱼」池显示**（其他大师池/我的股票池不显示）。
- 数据来源：`工作簿1.xlsx`（66 只有价格的票逐只录入 `masterPools.js` pool_cambrian.levels；高争民爆/巨化股份无文档数据留空显示 —）。
- 已实测：岳阳兴长行 入场14/重仓12/第一止盈30/第二止盈—，巴菲特表无此四列，无报错。


### 大师股票池 · 与「我的股票池」重复的股票高亮（2026-09-09 · 已推送）
- 在「大师的股票池」表格中，若某只股票也出现在用户自己的股票池里 → 该行高亮（浅主题色底 + 左侧竖条）并在名称后加「我的持仓」小标签。
- 匹配按代码或名称；仅在大师池列表生效（我的股票池视图不高亮）。
- 实测：持仓 002783 → 高亮+标签；未持仓 601618 → 正常。


### 高亮微调：去掉「我的持仓」文字，仅保留行高亮（2026-09-09 · 已推送）
- 大师股票池与我的持仓重复的股票只做行高亮（浅主题色底 + 左侧竖条），不再显示文字标签。


### 高亮微调：去掉左侧深色竖条，仅保留整行浅色高亮（2026-09-09 · 已推送）

---


## 2026-03-04

### 百度 SEO 配置
**背景**: 希望网站能被百度收录，让更多中文用户找到

**已完成**:
- ✅ 网站已有 sitemap.js 和 robots.js 配置
- ✅ sitemap.xml 可正常访问: https://www.yieldglide.com/sitemap.xml
- ✅ robots.txt 已包含 Sitemap 声明
- ✅ 百度站长平台完成站点验证

**待处理**:
- ⏳ 百度站长平台 sitemap 提交（输入框置灰，可能需要等待 1-24 小时权限开放）
- ⏳ 可选：使用"手动提交"方式先提交首页
- ⏳ 等待百度抓取（预计 1-3 天开始抓取，1-2 周开始收录）

**决策**:
- 采用被动等待策略，不强制手动提交
- sitemap 当前只包含首页，后续可扩展到更多页面
- 通过百度站长平台监控"抓取频次"和"索引量"

**技术细节**:
- 服务器位置: Vercel（国外）
- CDN: Cloudflare（全球加速）
- DNS: 指向 Cloudflare
- 影响: 国外服务器 + 无 ICP 备案，收录速度会比国内慢，但可以收录

---

### 创建记忆系统
**背景**: 需要一个持久化的记忆系统，在 AI 失忆时能快速恢复上下文

**决策**:
- 创建 `/memory` 文件夹存放所有记忆文件
- 分为三个文件：
  - `project.md`: 项目不变的基本信息
  - `architecture.md`: 当前系统架构
  - `log.md`: 按时间记录的决策日志（本文件）

**原则**:
- 记录关键决策和背景
- 记录技术选型原因
- 记录待办事项和进度
- 保持简洁，只记录重要信息

**重要规则**:
- ⚠️ **每次执行完动作后，必须更新 memory 文件**
- 将新的决策、修改、配置记录到 `log.md`
- 如果架构有变化，更新 `architecture.md`
- 如果项目基本信息有变化，更新 `project.md`

---

## 2026-03-10

### Google SEO：修复规范网址冲突（www vs 非 www）
**背景**: Google Search Console 提示 `https://www.yieldglide.com/` 为「备用页面（有适当的规范标记）」，Google 选择的规范网址是 `https://www.yieldglide.com/`（带 www），与页面声明的 `https://yieldglide.com/`（不带 www）不一致，导致首页无法被正常收录。

**决策**: 统一使用不带 www 的版本 `https://yieldglide.com/` 作为规范网址（方案 A）。

**实现**:
- 创建 `/vercel.json`，添加 301 重定向规则：所有 `https://www.yieldglide.com/:path*` 的请求永久跳转到 `https://yieldglide.com/:path*`
- `layout.js` 中 `canonical: '/'` + `metadataBase: https://yieldglide.com` 已正确配置，无需修改
- 提交并推送到 GitHub，Vercel 自动部署生效

**影响**:
- `https://www.yieldglide.com/` 现在会 301 跳转到 `https://yieldglide.com/`
- Google 重新抓取后会统一认定 `https://yieldglide.com/` 为主版本
- GSC 中「备用页面」「会自动重定向」提示预计数天至数周内消失

**待办**:
- ⏳ 等待 Google 重新抓取（预计 1-2 周）
- ⏳ 在 GSC「网址检查」对 `https://yieldglide.com/` 点击「请求编入索引」（已操作）
- ⏳ 观察 GSC 收录数量是否恢复正常

---

### 部署后：大师头像丢失 + 重定向死循环（ERR_TOO_MANY_REDIRECTS）
**背景**:
- 部署后部分大师真实头像丢失（图片加载失败）。
- 浏览器 Console 报错：`Failed to load resource: net::ERR_TOO_MANY_REDIRECTS`，涉及 `/avatars/*.jpg` 与 `/favicon.ico`。

**决策**:
- 头像资源统一使用 ASCII 路径 `/avatars/*`，避免中文路径 `/头像/*` 在部分部署/CDN 环境兼容性问题。
- 站点规范域名继续统一为 **非 www**：`https://yieldglide.com/`。

**实现**:
- 代码侧（已推送到 GitHub）：
  - `src/data/masters.js`：预置大师头像从 `/头像/*.jpg` 改为 `/avatars/*.jpg`。
  - `scripts/sync-avatars.mjs`：构建前把 `public/头像` 同步复制到 `public/avatars`。
  - `package.json`：新增 `prebuild` 执行同步脚本。
- 排查发现线上重定向互相打架导致死循环：
  - Cloudflare：将 `yieldglide.com/*` 重定向到 `www.yieldglide.com/*`（非 www → www）。
  - Vercel（`vercel.json`）：将 `www.yieldglide.com/*` 重定向到 `yieldglide.com/*`（www → 非 www）。
  - 结果：两边互相 307/308，导致资源加载失败，页面可能出现“纯黑/无内容”的假象。

**影响**:
- 只要重定向死循环存在，头像/favicon/静态资源都会加载失败，用户体验和 SEO 都会受影响。

**待办**:
- ✅ 选择 **非 www** 为主域名的前提下：到 Cloudflare 关闭/删除 “非 www → www” 的跳转规则，只保留 Vercel 的 “www → 非 www”。
- （可选）Cloudflare 清缓存（Purge）后再验证 `https://yieldglide.com/favicon.ico` 与 `https://yieldglide.com/avatars/buffett.jpg` 返回 200 且不再跳转。

---

### Todo App：新增“归档已完成任务”能力（后端 Spring Boot + 前端 React）
**背景**: 需要把已完成的 Todo 归档隐藏在主列表中，并提供一个“Archived”视图查看归档内容；同时提供“一键归档所有已完成”的操作。

**决策**:
- 在 Todo 模型中新增 `isArchived` 字段作为归档标记。
- 后端提供按归档状态筛选的查询能力，并提供批量归档已完成 Todo 的专用接口。
- 前端增加“Archive Completed”按钮与“Show Archived / Show Active”切换，以两种视图展示数据。

**实现**:
- 后端（Spring Boot / JPA）：
  - `Todo` 实体：新增 `isArchived` 字段及 getter/setter。
  - `TodoRepository`：新增 `findByCompletedTrue()`、`findByIsArchivedTrue()`、`findByIsArchivedFalse()`。
  - `TodoService`：
    - `getAllTodos(showArchived)`：按归档状态返回 active/archived 列表。
    - `updateTodo`：允许更新 `isArchived`。
    - `archiveCompletedTodos()`：把所有 completed=true 的记录批量设置 `isArchived=true` 并保存。
  - `TodoController`：
    - `GET /api/todos?showArchived=false|true`：按参数返回 active/archived。
    - `POST /api/todos/archive-completed`：触发批量归档。
  - `application.properties`：设置 `spring.jpa.hibernate.ddl-auto=update` 以便新增列自动更新到数据库。
- 前端（React）：
  - `client/src/App.js`：新增 `showArchived` 状态；请求时携带 `showArchived`；增加两个按钮（归档已完成、切换视图）。
  - 依赖：安装 `axios` 用于 API 调用。

**影响**:
- Active 视图默认不再展示归档 Todo；Archived 视图可查看历史归档。
- 批量归档避免前端逐条更新，接口更清晰。

**验收**:
- 页面可打开无报错；归档/切换视图功能已验证可用（用户反馈）。

---

### 站点 UI：在主题切换旁新增“我的二维码”
**背景**: 需要在页面显眼位置提供个人二维码入口，方便用户扫码（例如公众号/社群/个人号）。

**决策**: 将二维码入口放在首页右上角，与深浅色主题切换并列，减少打扰但容易找到。

**实现**:
- `src/app/page.js`：
  - header 右上角新增二维码按钮（与主题按钮同一操作区）。
  - 点击弹出二维码浮层，支持按 `Esc` 或点击空白处关闭。
  - 二维码图片来源约定：
    - 默认读取 `public/my-qr.png`
    - 或通过环境变量 `NEXT_PUBLIC_QR_CODE_URL` 指向外部二维码图片 URL
  - 若图片缺失/加载失败，会显示替换提示。

**影响**: UI 增加一个轻量入口，不改变现有业务逻辑；可在不改代码的情况下替换二维码（放文件或改环境变量）。

**待办**:
- ~~把二维码图片文件放入 `public/my-qr.png`（推荐），或设置 `NEXT_PUBLIC_QR_CODE_URL`。~~ ✅ 已完成（见下条）

---

### 二维码图片路径修复：.png → .jpg
**背景**: 用户将二维码图片 `my-qr.jpg` 放入 `public/` 目录，但代码默认读取路径为 `/my-qr.png`，导致图片加载失败。

**决策**: 将代码中硬编码的默认路径从 `.png` 改为 `.jpg`，与实际文件名保持一致。

**实现**:
- `src/app/page.js`：
  - `qrSrc` 默认值：`'/my-qr.png'` → `'/my-qr.jpg'`
  - 兜底提示文字：`public/my-qr.png` → `public/my-qr.jpg`
- `public/my-qr.jpg` 文件已由用户放入 `public/` 目录。

**影响**: 点击右上角 `⌁` 按钮，二维码图片可正常加载显示。

**待办**: 无。

---

### UI：二维码按钮图标替换为微信图标
**背景**: 右上角二维码入口按钮原来用的是 `⌁` 符号，不够直观，用户希望换成微信图标，让用户一眼看出这是微信二维码。

**决策**: 将按钮图标替换为微信官方风格的 SVG 图标（内联 SVG，无需引入额外图标库）。

**实现**:
- `src/app/page.js`：
  - 按钮内容：`⌁` → 微信 SVG 图标（18×18，`fill="currentColor"`，自动适配深浅色主题）
  - 按钮 `title`：`我的二维码` → `微信二维码`
  - 按钮 `aria-label`：`打开二维码` → `打开微信二维码`
  - 弹窗标题：`我的二维码` → `微信二维码`

**影响**: 视觉上更直观，用户能立即识别这是微信相关入口；图标颜色跟随主题 CSS 变量自动切换，无额外样式负担。

**待办**: 无。

---

## 2026-08-08

### 实时数据优化：行情 + 财务快照注入（东方财富 + Yahoo 双源）
**背景**: 大师发言中的具体数字（股价、营收、净利、增速等）主要来自 AI 训练记忆，偏旧；原有 quoteContext.js 只拉基础行情（价格/PE/市值），财务数据缺失，且拼接文本存在 `\n` 字面量 bug。

**决策**: 新建统一市场数据层，辩论前把「最新行情 + 财务快照」注入 prompt，让 AI 优先引用真实最新数据。

**实现**:
- 新增 `src/app/api/chat/marketData.js`：
  - 东方财富公开接口（国内可直连、免费无 Key）：搜索解析公司名/代码（A股/港股/美股）、实时行情（价格/涨跌/PE/PB/市值，按 f59 小数位换算）、A股 F10 财务主要指标（最新季报+年报：营收/净利/同比增速/毛利率/净利率/ROE/EPS/每股现金流）。
  - Yahoo Finance（yahoo-finance2）兜底与补充：美股/港股行情字段（PE、52 周区间、股息率）与财务/分析师评级（quoteSummary）。本机（国内网络）Yahoo 被墙会自动超时降级；生产（Vercel 美国）正常。
  - 内置约 90 个常见公司中文名/别名词典（茅台、比亚迪、腾讯、苹果、英伟达等），支持英文代码（NVDA）与 6 位 A 股代码。
  - TTL 缓存：行情 3 分钟、财务 30 分钟、失败负缓存 1 分钟，避免打爆接口。
- 重写 `src/app/api/chat/quoteContext.js`：组装带「数据截至日期」的快照文本（真实换行，修复原 `\n` bug）。
- `src/app/api/chat/route.js` 无需改动（继续调用 getQuoteContext 注入）。

**影响**:
- A股：大师讨论会引用最新季报/年报真实财务数字与实时股价、PE/PB。
- 港股/美股：行情来自东财（国内可用），财务/评级来自 Yahoo（生产环境生效）。
- 问题里没有可解析的公司时返回空，不影响对话。

**待办**:
- ⏳ 推送到 GitHub / Vercel 部署（等用户能翻墙；当前仅本地提交 96f4934）
- ⏳ 部署后在线上验证美股/港股财务注入（Yahoo 路径，国内本机无法直接验证）
- ⏳ 本地完整对话需在 .env.local 配置 DEEPSEEK_API_KEY
- ⏳ 可继续扩充公司词典（在 marketData.js 的 COMMON_SYMBOLS 中加一行即可）

---

## 2026-08-08（第二批）

### 优化批次：移动端适配 / OG分享图 / 持久化 / 代码拆分 / 大师详情页 / 分享海报
**背景**: 用户 review 后选定以下优化：移动端适配(#1)、OG 分享图(#3)、主题首帧闪烁(#5)、讨论持久化(#6)、死代码清理(#7)、page.js 拆分(#8)、大师详情页(#9)、辩论分享海报(#10)。首轮辩论串行请求(#2)是刻意设计（群聊真实感），不改。

**实现**:
- #1 移动端适配：`page.css` 新增 @media 断点（≤900px 单栏、侧边栏横向滚动选人；≤520px 收紧留白）；修复 Grid 内容撑破页宽问题（`minmax(0,1fr)` + `min-width:0`）。已用浏览器 375px 宽度实测：无横向溢出。
- #3 OG 分享图：用 8 位真实大师头像生成 `public/og-image.png`（1200×630，深色学院风 + 金色点缀）。
- #5 主题闪烁：`layout.js` `<head>` 加内联脚本，首帧即按 localStorage 设置 `data-theme`；page.js 主题初始值改为从 localStorage 读取。
- #6 讨论持久化：localStorage 防抖保存（选中大师/问题/整场讨论），刷新可恢复；新增「清除本场记录」按钮。
- #7 死代码：删除 `src/app/head.js`（App Router 不渲染，内含假评分 JSON-LD）、未用变量、重复的 light body::before 样式、custom-form 等未用 CSS。
- #8 拆分：内联 `<style jsx>` → `src/app/page.css`；prompt 构建 → `src/lib/prompts.js`；Card/MasterAvatar/MiniBtn → `src/components/ui.js`；MasterProfileModal → 独立文件。page.js 从 1029 行降到约 800 行，首屏 JS 115kB→109kB。
- #9 大师详情页：新增 `/masters`（全名单列表）+ `/masters/[id]`（32 位大师生平/理论/金句，Person JSON-LD、独立 metadata）；sitemap 扩展 33 个 URL；资料弹窗加「查看大师主页」；详情页「参与辩论」→ `/?masters=id` 自动选中该大师。
- #10 分享海报：`src/lib/poster.js` canvas 生成 1080×1920 竖版海报（问题/开场/发言气泡/裁决/页脚），讨论区新增「分享海报」按钮 + 弹窗（保存图片/关闭）。

**影响**:
- 手机端体验可用（原为固定双栏，小屏会被挤爆）。
- 社交分享有预览图；微信传播有海报入口。
- 刷新不丢讨论；代码结构大幅改善，后续维护/扩展更容易。
- SEO：新增 33 个可收录页面。

**待办**:
- ⏳ 部署后线上复核：美股/港股财务注入（Yahoo）、海报、大师页、移动端。
- 本地无法直接验证 localStorage 持久化（应用内浏览器禁用了存储），需用户在自己浏览器确认。

---

## 2026-08-08（第三批）

### 修复"老数据"：美股/港股财务数据本地接入 + 提示词防编造
**背景**: 用户反馈辩论中引用的是旧数据。排查发现：A股快照完整（模型正确引用 2026 一季报），但**美股/港股快照只有价格/市值/PB**——财务数据依赖 Yahoo，国内被墙，模型只能凭训练记忆编数字 → 老数据。

**实现**:
- `marketData.js` 新增东财 datacenter 财务接口（**国内可直连**）：
  - 美股：`RPT_USF10_INFO_ORGPROFILE` 解析代码 → `RPT_USF10_FN_GMAININDICATOR` 主要指标（营收/净利/同比/毛利率/净利率/ROE/EPS/资产负债率，最新季+年报）
  - 港股：`RPT_HKF10_FN_MAININDICATOR`（腾讯 2026 一季报等全套指标）
  - 美股仍保留 Yahoo 补充分析师目标价/评级（生产环境生效，国内自动忽略）
- `quoteContext.js`：财务格式化统一支持 A股/港股/美股；金额带币种；最新财报与年报重复时去重；**提示词强化**：快照里没有的精确数字一律禁止引用，只能用「大约/约/可能」等模糊表述，严禁用记忆旧数字冒充最新。
- `prompts.js`：逐条发言/追问提示词同步改为「优先引用注入快照」。

**影响**:
- 美股/港股辩论现在引用最新季度真实财务数据。实测：英伟达 2026 Q1 营收 816.1亿 USD（+85.2%）、净利 583.2亿（+210.6%）；腾讯 2026 一季报营收 1964.6亿 HKD（+9.1%）。
- 实测模型发言已引用快照（"毛利率 74.93%、ROE 33.06%"），不再编旧数据。

**待办**:
- ⏳ 部署后线上复核（美股分析师评级为 Yahoo 路径）。

---

## 2026-08-08（第四批）

### 修复"中钢国际等词典外公司拿不到最新数据"：通用公司名自动识别
**背景**: 用户问"中钢国际还值得持有吗"，大师们一直引用 2025 年数据。排查：中钢国际不在内置词典，且原解析只认词典/代码/美股 ticker，**快照为空** → 模型只能用训练记忆（旧数据）。A 股数据源本身没问题（东财能拿到 000928 的 2026 一季报）。

**实现** (`marketData.js`)：
- 通用公司名识别，两层：
  1. 后缀启发式（股份/集团/国际/科技/银行/控股 等 ~90 个后缀，抠出"XX国际"这类名字）
  2. 分段提取 + 循环剥离问法/噪音词（和/与/或 分段；"值得持有吗""还能拿吗""重仓""浮亏"等循环剥净），覆盖无后缀公司名（中国中车、京沪高铁、东方雨虹）
- 识别出的名字走东财搜索解析（A股优先），结果缓存 24h。
- 修复"剥词只剥一层"的 bug（"中钢国际还值得持有吗"剥完剩"中钢国际还"，脏候选挤掉干净候选）。

**影响**:
- 现在任意中文公司名（无需预置词典）都能自动接上最新行情+财务。实测：中钢国际 000928 现价 5.07（用户 6.6 重仓浮亏 ~23%），2026 一季报营收 28.8 亿（-18.2%）、净利 1.8 亿（-20.3%）；中国中车、京沪高铁、东方雨虹同样识别成功。
- 实测辩论：模型引用"2026年一季报营收同比降18%、净利降20%、ROE 2.18%、PE 9.8倍"。

**待办**:
- 部分公司 2026 中报/半年报尚未披露或东财未更新时，快照会显示最新已披露报告期（如 2026 一季报），属正常。

---

## 2026-08-08（第五批）

### 修复：长问句里公司名识别不完整 + DeepSeek 偶发"fetch failed"
**背景**: 用户问"解读一下双环科技这家公司"报 `fetch failed`。排查：1) fetch failed 是 DeepSeek 请求超时（17s）的瞬时网络问题，重试即成功；2) 双环科技在长问句里没被识别——后缀扫描把"解读一下"当公司名一部分（"解读一下双环科技"），且分段剥离前因超过 10 字被跳过。

**实现**:
- `marketData.js`：
  - 扩充问法词表（解读一下/能不能给我讲讲/这只股票/这家公司 等前导+尾部噪音词），循环剥离
  - 分段预处理上限放宽到 20 字（剥完再校验 2-8 字）
  - 去掉"子串去重保留最长"（防止脏候选挤掉干净候选），改为解析后按 secid 去重
- `route.js`：DeepSeek 请求网络异常时重试一次；`fetch` 类错误返回友好提示"连接 AI 服务失败（网络异常），请稍后重试"而非裸报 `fetch failed`。

**影响**:
- 实测：双环科技（000707）两种问法均识别成功，快照含 2026 一季报（营收 5.2 亿 -9.8%、净利 -2291 万）；模型引用"一季度营收5.2亿、净利亏2291万、毛利率8.78%"。
- 中钢国际/中国中车/京沪高铁/东方雨虹等回归正常；"今天天气""PE和PB"仍正确返回空。

---

## 2026-08-08（第六批）

### AI 信息层梳理：辩论前用 LLM 提取公司名 + 无公司名友好提示
**背景**: 用户指出启发式公司名识别仍脆弱（如"解读一下双环科技这家公司"会失败），并建议正式辩论前先做一次"信息层梳理"；同时担心"没预置名字就查不到"。

**实现**:
- `marketData.js`：新增 `extractCompaniesViaLLM()`——辩论前先用 DeepSeek 提取问题里的公司/股票（中文名/代码/英文名），再逐个走东财搜索核实（A股优先），结果按 query 缓存 1 小时；LLM 失败或无结果时回落到启发式（后缀+分段+剥问法词）。
- `quoteContext.js`：主入口改为 `getQuoteContextInfo()` 返回 `{ snapshot, notice }`；识别不到公司且问题含股票关键词时，返回提示"请补充公司名称或代码"；`getQuoteContext()` 保留兼容。
- 新增 `POST /api/context`：前端发起辩论前调用一次，生成快照 + 提示。
- `page.js`：`go()` 先调 /api/context 做信息层梳理，快照存入 ref 随每条请求带给 /api/chat（避免每条都重新解析）；追问也合并新公司的快照；识别不到公司时在输入区显示提示条。
- `route.js`：优先使用前端传入的 `snapshot`，否则按 query 现拉（向后兼容）。

**影响**:
- 任意公司名（含"解读一下XX""能不能给我讲讲XX这只股票"等绕口问法）都能稳定识别。
- 问题里确实没提公司名时，界面会明确提示补充名称/代码，而不是让大师凭记忆瞎编。
- 快照只在辩论开始前生成一次，后续请求全部走缓存，速度不受影响。

**待办**:
- 追问如提到全新公司，会合并该公司的快照（已实现）；若追问涉及复杂指代（"那家做纯碱的公司"），仍建议用户带名称。

---

## 2026-08-08（第七批）

### 新增前瞻数据：A股业绩预告 + 机构一致预期（未来盈利预测）
**背景**: 用户建议"有最新的拿最新的，过去数据和未来数据一起看，未来数据可来自机构预估"。

**实现**:
- `marketData.js`：
  - A股业绩预告：东财 `RPT_PUBLIC_OP_NEWPREDICT`（预告类型/金额区间/同比幅度/说明文字/公告日期）
  - A股机构一致预期：东财 F10 盈利预测 `PageAjax`（未来 1-3 年营收/净利/增速/EPS/ROE/PE 预测 + 综合评级/机构家数）
  - 美股/港股：Yahoo `earningsTrend`（本财年/下财年 EPS 预估，生产环境生效）
  - 统一美股/港股"最新财报"优先取单季行（避免单季/累计数值不稳定）
- `quoteContext.js`：快照新增【业绩预告】（仅当预告报告期比已披露实际报表更新）+【机构一致预期】；提示词明确"预测数据引用时必须标注为预测/预计/约，不得当作实际数据"。

**影响**:
- 实测：茅台 2026E 净利 860.3 亿（+4.5%）、2027E 907 亿、综合评级买入 19 家；宁德时代已披露 2026 中报 + 机构预测 2026E 净利 957.8 亿。
- 实测辩论：模型区分实际（"一季报营收547亿、PE15倍"）与预测（"2026年机构预计净利860亿、PE约19倍"）。

**待办**:
- 港股业绩预告/机构预测暂未接入（美股/港股用 Yahoo earningsTrend，生产生效）。

---

## 2026-08-08（第八批）

### 修复：裁决票数统计不可信 AI 数字，改为从发言立场现场统计
**背景**: 用户反馈明明有发言看多，票数却没统计进去。原因：裁决票数（bull/bear/neutralCount）直接采用 AI 在裁决 JSON 里写的数字，AI 偶尔数错。

**实现** (`page.js`)：
- 新增 `countVotes(items)`：从每条发言的实际立场（speech 的 stance）统计看多/看空/中性票数
- 两个裁决渲染块（已完成 + 当前打字）都改用现场统计的票数画条形图与票数文本
- 分享海报同样改为从发言立场统计票数
- 裁决的 summary/consensus/mainRisk 仍用 AI 的（语义内容），只有数字统计改为客观统计

**影响**:
- 票数与展示的发言立场永远一致，不再出现"有看多发言但票数为 0"。
- 浏览器实测：看多+中性 2 条发言 → 显示"看多 1 票 中性 1 票 看空 0 票"，与立场一致。

---

## 2026-08-08（第九批）

### 修复：左侧大师成员区无法滚动查看
**背景**: 用户反馈左侧成员列表滑不动。
**原因**: 侧边栏本身有 `max-height + overflow-y:auto`，但成员卡片在 flex 列布局里被压缩到容器高度（flex-shrink 默认 1），且卡片 `overflow:hidden`，导致超出部分被裁掉、scrollHeight==clientHeight，无内容可滚。
**修复** (`page.css`)：`.sidebar > .card-panel { flex-shrink: 0; }`，卡片保持完整内容高度，侧边栏正常内部滚动。
**验证**: 浏览器实测 scrollHeight 1717 > clientHeight 600，scrollTo 正常。

---

## 2026-08-08（第十批）

### 分享海报 v2 重设计（信息层级 / 可读性 / 专业度）
**背景**: 用户反馈旧海报问题：标题与内容错位（问题不是视觉主角）、文字密度过高、发言人名不突出、"性一"式怪后缀、色块生硬、关键数据淹没在正文。

**实现** (`src/lib/poster.js` 重写)：
- **问题做大标题**："本期议题"小标签 + 用户问题 52px 大字（最多 2 行），弱化品牌与主持人开场
- **观点卡片化**：每位大师一张立场色卡片（半透明底 + 色条 + 徽章），突出 姓名+立场徽章，关键提炼"观点：xxx"金色加粗标签
- **数字高亮**：发言正文中的数字/百分比（如 -9163万、+1.1亿、PB 1.34、257%）用金色加粗渲染（富文本分词绘制）
- **控制文字量**：发言正文最多 3 行、超出省略号；更多留白与行距
- **主持人开场**压缩为 2 行引用；裁决区紧凑保留；页脚保留免责声明
- 标签文案规范化（"主持人 · 姓名"），避免生硬拼接

**影响**:
- 海报重点更突出：先看议题 → 扫每位大师观点标签 → 关键数字一眼可见。
- 已用 4 位大师+含数字的模拟数据生成验证（1080×1920 无异常）。

**待办**:
- 视觉细节（字号/间距微调）可等用户看新海报后反馈再迭代。

---

## 2026-08-08（第十一批）

### 分享海报 v2.1 修复：undefined / 乱码折行 / 观点区大空白 / 内容溢出
**背景**: 用户实际生成海报发现：观点行出现"undefined"、乱码折行、观点与正文间大块空白、内容溢出卡片框线。

**原因** (`src/lib/poster.js`)：
1. undefined：`wrapLines` 在"单行就溢出"边界返回空数组，取 `kpLines[0]` 为 undefined 直接画上
2. 乱码折行：`wrapLines` 按"数字/非数字"分词，无数字的长文本=单个 token 无法折行且截断逻辑在空数组时失效
3. 大空白：卡片高度公式把观点区预留 84px，但实际只画 30px 高 → 中间空一大块
4. 溢出：卡片高度算小了 → 正文画到框外

**修复**：
- `wrapLines` 重写为**逐字折行 + 数字(含单位)保持原子不拆行**；截断必加"…"，任何非空文本至少返回一行
- 观点标签最多折 2 行，卡片高度按**实际测量行数**计算（观点行数、正文行数、留白精确求和）
- 新增 `clean()` 过滤模型输出的 "undefined"/"null" 脏值（观点/共识/风险）
- 卡片绘制改用游标推进，与高度计算一致

**验证**: Node 单测 5 组用例（超长无数字 1/2/3 行、含数字 3 行、短文本）——行数正确、数字不拆行、无空数组/undefined、无超宽行。

**待办**:
- 用户实际生成后再看视觉效果，需要的话继续微调字号/间距。

---

## 2026-08-08（第十二批）

### ⚠️ 事故修复：本地网站 500 打不开（.next 缓存损坏）
**背景**: 用户反馈网站打不开。根因：**开发服务器运行时我执行了 `npm run build`**——dev 与 build 共用 `.next` 目录，生产构建清理/覆盖了 dev 的构建产物，导致 dev 引用不存在的 chunk（`Cannot find module './948.js'`），页面/静态资源全 500。

**修复**:
1. 停止 dev 服务器
2. `rm -rf .next`（构建缓存，可安全清除）
3. 重新 `npm run dev` → 首页/大师页/接口全部 200 恢复正常

**教训（重要）**:
- ⚠️ **不要在 `npm run dev` 运行期间执行 `npm run build`**；需要构建时必须先停 dev。
- 若本地出现 `Cannot find module './NNN.js'` 或整站 500：先停 dev → 清 `.next` → 重启 dev。
- 验证本地页面用：`curl http://localhost:3000/` 状态码 200 + HTML 开头正常。

---

## 2026-08-08（第十三批）

### 分享海报 v2.2：深色背景 → 浅色（暖白纸感）主题
**背景**: 用户觉得海报黑底不好看，要白色。

**实现** (`src/lib/poster.js`)：
- 背景：暖白渐变（#fdfbf6 → #f3eee3）+ 金色柔光
- 文字：主文字近黑 #1f1d19、正文 #4a463f、次级 #6b675f、页脚 #a39d90
- 金色点缀改深金 #9a7830；数字高亮改深琥珀 #b56b00（白底可读）
- 立场色换浅主题色（看多 #2e7d57 / 看空 #c04040 / 中性 #9a7830）；卡片底色/边框透明度相应调低
- 头像金环改深金；裁决条轨道改黑色半透明

**验证**: 浏览器实测生成：背景像素近白 (245,240,234)，标题深色文字、金色数字高亮均正常。

---

## 2026-08-08（第十四批）

### 分享海报 v2.3：新增网站二维码 + 精选 2 位对立大师
**背景**: 用户要求海报带二维码，引导扫码访问网站（yieldglide.com）。

**实现** (`src/lib/poster.js`)：
- 安装 `qrcode` 依赖，客户端生成二维码（`QRCode.toDataURL`，深色模块/白底）
- 二维码放裁决区下方：白色圆角卡片 + 金边 + "扫码访问「大师吵股」" + 域名文案
- 二维码地址：优先 `NEXT_PUBLIC_SITE_URL`（非占位符时），否则兜底 `https://yieldglide.com`（本地 .env.local 里是占位符 your-domain.com）
- 为腾出空间：精选最多 2 位大师（优先一多一空，辩论感更强），观点标签最多 2 行、正文最多 2 行
- 修掉"观点：观点："重复前缀（模型 keyPoint 自带"观点："时去重）

**验证**: 浏览器实测 1080×1920 生成：只显示 看多(伍德)+看空(阿克曼) 两位、裁决、扫码文案、页脚全部在画面内；OCR 复核通过。

**待办**:
- 建议把 `.env.local` 的 `NEXT_PUBLIC_SITE_URL` 从占位符改为 `https://yieldglide.com`（影响元数据/二维码/规范链接）。

---

## 2026-08-08（第十五批）

### 分享海报 v2.4：悬念引导文案（未出场大师卖关子 → 扫码）
**背景**: 用户希望海报只展示主持人开场 + 1-2 位嘉宾，其余大师用悬念引导"想知道 XX、XX 怎么看？扫码进网站问问他们"。

**实现** (`src/lib/poster.js`)：
- 裁决区下方新增金色悬念引导卡：`还有 N 位大师也想聊聊这个话题` + `想知道 [未出场大师名] 怎么看？扫码进网站问问他们吧`（列出未展示的大师，最多 3 位）
- 版面压缩为悬念卡腾空间：卡片上下留白 44/36→38/30、姓名行 60→56、裁决条微压缩、二维码 176→160
- 保留：主持人开场 + 一多一空两位嘉宾 + 裁决 + 二维码 + 页脚

**验证**: 浏览器实测 + OCR：5 位大师的辩论，海报显示开场 + 伍德(看多)/阿克曼(看空)，悬念卡列出 巴菲特/泰珀/芒格，二维码与页脚完整无溢出。

---

## 2026-08-08（第十六批）

### 分享海报 v2.5：动态高度——主持人与嘉宾发言完整展示
**背景**: 用户反馈主持人和前 2 位嘉宾的内容被截断只显示"…"。

**原因**: 海报固定 1080×1920，为塞入二维码/悬念卡压缩了内容行数（主持人 2 行、正文 2 行）。

**实现** (`src/lib/poster.js` 重写 generatePoster)：
- **动态画布高度**：先用临时 ctx 按实际字体测量所有文本行数（标题/主持人/两位嘉宾的观点与正文/裁决/悬念/二维码），累加出总高度，再建画布绘制——内容多画布自动加高，**不截断**
- 主持人开场最多 6 行、嘉宾正文最多 6 行（实际都完整展示），二维码/悬念卡/页脚固定在底部
- 实测：长内容海报 1080×2148，OCR 确认主持人 4 行、两位嘉宾各 5 行全文完整，无"…"、无溢出

**待办**:
- 如需限制海报高度上限（如 >2800 时再截断），可后续加 maxHeight 兜底。

---

## 2026-08-08（第十七批·大版本）

### UI 改造 + 功能层大版本：紧凑头部 / 大师背景 / 三种模式 / 点对点 / 历史 / 邀请大师
**背景**: 用户设定目标：① UI 优化（标题区占空间大、背景想用大师画册营造氛围）② 功能层（邀请大师辩论虚拟画像、历史对话、点对点/群聊、辩论/探讨/教学三种模式）。

**实现**:
- **UI-紧凑头部**：标题区改为左置小号（20-30px）+ 副标题，右侧按钮区（主题/历史/微信码），不再占大块空间；内容区屏效提升。
- **UI-大师肖像背景**：新增"氛围背景"选择（简洁 / 以某位大师为背景），默认巴菲特；背景层 = 大师照片模糊 16px + 30% 透明度，text 可读；选择持久化 localStorage。
- **功能-对话模式**：新增 辩论(默认)/探讨/教学 三档切换；prompts.js 全面支持 mode（开场/发言/散场/裁决/追问的基调分别定制）；教学模式下模型用大白话解释术语（已验证：讲 PE"好比多少年回本"）。
- **功能-点对点深聊**：只选 1 位大师时进入专属流程（无主持人/裁决，直接问答）；追问用 buildChatPrompt 一对一深聊；修复了 currentBlock 类型仍写死 hostOpening 导致 solo 崩溃的 bug。
- **功能-历史对话**：右上角 🕘 历史面板；每场辩论结束自动存档（问题/大师/整场记录，最多 30 条），点击可恢复查看。
- **功能-邀请大师**：侧边栏"＋ 邀请"；`POST /api/virtual-master` 用 LLM 生成虚拟大师画像（含 知识域/思维框架/习惯，注入辩论让它"像本尊"）；入列后可选中辩论、可删除；localStorage 持久化，刷新仍在（已验证"段永平：本分价值投资人"）。
- **robustness**：DeepSeek 请求加 60s 超时 + 重试（之前有过一次挂 20 分钟）；修复 route.js 中 DEEPSEEK_URL 常量名笔误。

**验证**（浏览器实测）：
- 群聊 5 人完整跑通（开场+5 发言+裁决）；solo 巴菲特问答 + 追问跑通；教学模式发言确认是小白向。
- 邀请"段永平"生成画像并入列、刷新持久化；历史面板列出多场记录。

**待办**:
- 探讨模式仅按提示词实现（机制与教学一致），可再跑一场群聊验证效果。
- 虚拟大师基于 LLM 对人物的认知构建（非实时全网检索），后续可接入搜索增强画像。

---

## 2026-08-08（第十八批·目标收尾）

### 虚拟大师画像增强 + 探讨/教学/辩论三模式全量验证
**背景**: 大版本后收尾：① 增强虚拟大师"全网检索式"画像（核心观点/话术/决策习惯/风险偏好），让发言更像本尊；② 补齐探讨模式实跑验证。

**实现**:
- `/api/virtual-master` 画像新增字段：`coreViews`(核心观点) / `phrases`(常用话术) / `decisionHabits`(决策习惯) / `riskPref`(风险偏好)，基于人物公开言论提炼
- `prompts.js` 画像行注入这些字段（辩论/探讨/教学/点对点通用）

**验证**（Node 实测）：
- 增强版虚拟"段永平"发言："说价值投资在中国失效，就像说牛顿定律在中国不适用一样可笑……不懂不做，你懂腾讯、阿里、拼多多的商业模式吗？便宜不是买入理由，好公司才是，这才是本分。"——话术/观点全部入戏 ✅
- 探讨模式（巴菲特+芒格）：主持人"请两位先生不吝赐教"；芒格"巴菲特强调护城河……我建议用多元模型……如果股价跌50%你是否敢加仓"——理性互补不互怼 ✅
- 至此 辩论/探讨/教学 三模式、点对点、群聊、历史、虚拟大师、UI 全部验证通过。

**待办**:
- 真实"全网检索"增强画像可后续接搜索 API（当前基于 LLM 对人物的公开认知，已在 memory 标注）。

---

## 2026-08-08（第十九批·目标完成）

### 虚拟大师"公开资料检索"增强（维基百科，尽力而为）+ 目标收官
**背景**: 补上"全网检索"的可行部分：用维基百科公开资料作为画像依据（生产环境生效），检索失败优雅回退到 LLM 知识，绝不阻塞邀请。

**实现** (`/api/virtual-master`)：
- 新增 `fetchPublicContext()`：按 zh→en 尝试维基百科 action API 取人物简介，2.5s 超时，命中即注入 LLM 画像 prompt
- 本机网络对维基不稳定，实测本地走回退路径（仍正常生成画像，约 9s）；生产（Vercel 美国）可真正检索到公开资料
- DuckDuckGo 抓取经测不可靠，未接入（避免脆弱依赖）

**目标收官审计**（全部有实测证据）：
- UI-标题区紧凑化 ✅ 浏览器验证
- UI-大师肖像背景（默认巴菲特+可切换） ✅ 浏览器验证
- 功能-邀请大师虚拟画像（知识域/核心观点/话术/决策习惯/风险偏好+公开资料检索） ✅ 入戏辩论+持久化
- 功能-历史对话 ✅ 面板+恢复
- 功能-点对点深聊+群聊 ✅ 巴菲特 solo 问答+追问；5 人群聊全流程
- 功能-辩论/探讨/教学三模式 ✅ 全部实跑验证

**待办**:
- 若要做"完整全网检索"（搜索引擎级），需接入搜索 API Key（如 SerpAPI/Bing），当前用维基+LLM 认知近似。

---

## 2026-08-08（第二十批）

### 修复：虚拟大师主页 404 + 虚拟大师画像"像本人"升级（真实资料优先）
**背景**: 用户反馈：① 点虚拟大师资料→查看大师主页 404（虚拟大师无独立页面）；② 邀请创建的人风格和本人完全不同，质疑是否从全网搜集了资料。

**修复**:
- **404**：`MasterProfileModal` 对 `source==='custom'` 的虚拟大师不显示"查看大师主页"链接（其资料在弹窗内查看）；预置大师仍显示。浏览器实测：虚拟大师无链接 ✅、预置有 ✅。
- **画像升级**（`/api/virtual-master`）：
  - 邀请弹窗新增**"真实语录/资料"粘贴框**（强烈建议）——用户提供真人口径，按真人资料建模
  - 流程：维基百科检索（尽力而为）→ 有资料直接一步建模；无资料先 LLM"研究简报"（身份/观点/语录/评价/说话风格）再建模
  - 画像新增 `styleSample`（该人物口吻的示范发言，注入辩论提示词作为风格锚点）
  - DeepSeek 调用加 45s 超时 + 网络重试；超时返回友好提示
- `prompts.js`：虚拟大师的 `styleSample` 注入画像行

**验证**（Node 实测，带真实语录资料）：
- 风格示范："你问我这个公司能不能买，我先问你，你懂这个生意吗？不懂就不要碰……做对的事情，把事情做对，剩下的就交给时间。平常心，别贪，别怕，本分一点。" ✅
- 辩论发言："靠消息炒短线？这不叫投资，叫赌博……我当年买网易，不是靠消息，是看懂它游戏业务值多少钱……做对的事情，别拿命换快钱。" ✅

**待办**:
- 无资料人物（如"寒武纪的鳄鱼"这类小V）建议用户粘贴其语录/资料，建模才最像。

---

## 2026-08-08（第二十一批）

### 虚拟大师"编辑画像"能力（AI 生成不准时用户可修正）
**背景**: 用户指出"寒武纪的鳄鱼"这类已删号的知乎大V，AI 生成的画像细节可能是"合理推断"（如"有地质学背景"未必属实），希望从真实公开资料了解。

**实现**:
- `MasterProfileModal`：虚拟大师弹窗新增"✏️ 编辑画像"按钮（预置大师仍显示"查看大师主页"）
- `page.js`：编辑弹窗可修改 称号/风格/性格/金句/经历/经典理论/知识域/核心观点/常用话术；保存后更新 customMasters 并持久化 localStorage
- 邀请弹窗原有的"真实语录/资料粘贴"继续作为建模依据（对删号/资料少的人物最可靠）

**验证**（浏览器实测）：编辑段永平称号 → 保存 → 刷新后侧栏与资料弹窗均显示修正后内容 ✅

**说明**: 对已删号、公开资料极少的人物，AI 只能基于其残存的公开印象推断——最可靠路径是：① 邀请时粘贴其真实语录/资料；② 生成后用"编辑画像"修正细节。

---

## 2026-08-08（第二十二批）

### 虚拟大师改版：昵称全网检索建模（百度+Bing），移除维基百科
**背景**: 用户明确反对维基百科（"全是垃圾"），要求按"检索昵称→全网收集该人发表内容+他人评价→按热度/权重排序→再构建投资框架/思考方式/语言习惯"的流程做。

**实现** (`/api/virtual-master` 重写)：
- 移除维基百科检索
- 新增 `searchWeb()`：**百度 + Bing 双引擎**检索 `"昵称"`（精确匹配），解析标题/摘要/来源 URL；**按搜索结果排序加权**（靠前权重更高）；过滤商标/工商/知识产权类噪音（企查查/爱企查/天眼查等）
- 资料优先级：用户粘贴的真实资料 > 检索语料 > LLM 知识（无检索结果时才用研究简报兜底）
- 建模提示词明确：检索资料越靠前越可信；**资料未提及的具体细节禁止编造**（可留空/通用表述）

**验证**（Node 实测"寒武纪的鳄鱼"，未贴资料，9s）：
- 检索到：知乎"思想档案/思想体系"文章、雪球"投资原则：央企或省国资委控股国企"、头条"800万到千万实盘心得"、知识星球/人物页（真实姓名）
- 画像基于真实信息：金句"控制交易的频率和次数，做确定性很大的投资……减少出手的频率，提高出手的胜率"；经历含"2018年天涯800万实盘记录、2026年删号退乎引发讨论"；风格"保守、中长线、确定性优先、央企国企偏好" ✅

**说明/局限**:
- 真实的阅读量/点赞/收藏数据需要平台 API（知乎/雪球需登录态），当前用**搜索相关度/排序作为权重代理**；若要精确热度加权，需用户提供搜索 API Key 或平台 Cookie。
- 知乎/雪球正文直接抓取被反爬（403/加密），当前用标题+摘要作为语料主体（信息量已足够）。

---

## 2026-08-08（第二十三批）

### 虚拟大师改版 2：从"抓数据"转向"阅读式语料"（来源+可信度标注）
**背景**: 用户指出核心目的不是抓数据，而是"阅读相关内容从而构建画像"；认可"能读就读全文、读不到用摘要、给语料标来源可信度"的方向。

**实现** (`/api/virtual-master`)：
- 新增 `fetchArticle()`：对检索结果靠前 2 条尝试**读取全文正文**（跳过已知反爬站：知乎/雪球/知识星球/微博/微信；验证码/登录墙过滤；中文正文>80 字才收）
- 语料改为**带来源与可信度**的分层结构：
  - 用户粘贴资料（可信度最高）
  - 读取到的全文正文（可信度高）
  - 搜索摘要（可信度中，搜索引擎浓缩）
- 建模提示词：让 AI"像人一样带着判断去阅读"——按可信度取舍、矛盾时以高者为准、资料未提及不编造

**验证**（寒武纪的鳄鱼，5s）：画像仍基于真实资料（金句/800万实盘/央企国企偏好）；因知乎/雪球反爬，本次走"搜索摘要"层，全文读取为尽力而为。

**说明**: 全文读取受反爬限制，能读到的源（头条/部分博客）有限；摘要层已足够承载核心信息。

---

## 2026-08-08（第二十四批）

### 一键"与 TA 单聊"入口（点对点深聊可发现性）
**背景**: 用户问"没有跟大师一对一的单聊功能吗"——点对点深聊其实已实现（只选 1 位大师即进入），但入口不显眼。

**实现**:
- `MasterProfileModal` 新增 **"💬 与 TA 单聊 →"** 按钮（每个大师的资料弹窗）
- `page.js` 新增 `startSoloChat(master)`：只选中该大师、清空当前讨论、聚焦问题输入框，直接进入一对一深聊
- 保留原有"只选 1 位大师"的入口方式

**验证**（浏览器）：点单聊按钮后 已选 1 位、弹窗关闭、输入框聚焦 ✅；solo 问答+追问流程此前已验证。

---

## 2026-08-08（第二十五批·UI 大改版 + 邀请功能全面升级）

### 背景
用户用 design-taste-frontend skill 审查 UI，指出圆角混乱、无无衬线 UI 字体、侧栏拥挤、邀请生成无过程反馈；并认为"邀请大师"功能是闪光点但太弱，要求两批一起改。

### 实现
**A1 圆角统一**：3px→4px（控件）、6px→8px（图片/历史项）、卡片 4px→8px；形成"控件4/卡片8/徽章圆润"一套。
**A2 无衬线系统 UI**：globals 新增 `--font-sans`；按钮/输入/标签/模式切换/下拉/侧栏 meta 改 sans，衬线保留给标题/发言/金句（编辑感与可读性平衡）。
**B5 侧栏行精简**：行内去掉 📋/✕，改为 hover 显隐的 "⋯" 打开资料弹窗；虚拟大师带 "AI·全网画像" 徽章；移除操作收进资料弹窗。
**C8/D2 生成过程可视化**：`/api/virtual-master` 改为**流式 NDJSON**（search→research→build→done/error），邀请弹窗展示三步实时进度。
**D1 醒目入口**：侧栏顶部主色按钮 "✦ 邀请一位大师"。
**D3 名片化**：生成后先展示"大师档案卡"（头像/称号/金句/风格示范/核心观点/**基于这些公开资料构建**的来源列表），可 编辑画像 / 重新构建 / 确认加入。
**D4 差异化**：虚拟大师徽章 + 资料弹窗展示 风格示范 + 资料来源 + 移除。
**D5 引导**：确认加入后 "💬 和 TA 单聊 / 完成"。

### 验证（浏览器实测全流程）
- 侧栏：醒目入口、行精简、AI 徽章 ✅
- 邀请：表单→构建三步→档案卡（6 条真实资料来源）→确认加入→单聊引导 ✅
- 资料弹窗：风格示范/资料来源/移除 ✅；移除后列表更新 ✅
- 修复：单聊按钮先关闭邀请弹窗（避免遮罩挡住后续操作）

---

## 2026-08-08（第二十六批）

### 交互模型重构：两级「群聊 / 单聊」，群聊内含三种风格
**背景**: 用户明确分类：聊天方式 = 群聊 / 单聊；群聊内含 辩论 / 探讨 / 教学 三种风格。要求按此重构交互。

**实现**:
- 提问区顶部新增**「群聊 | 单聊」**两级切换（chatMode，持久化 localStorage）
- 群聊态：显示嵌套的「风格：辩论/探讨/教学」选择 + 群聊提示（勾选 2 位以上大师）
- 单聊态：隐藏风格选择，显示单聊说明（与 1 位大师一对一深聊，可连续追问）
- 校验：群聊 <2 人报错"群聊请至少选择 2 位大师"；单聊 ≠1 人报错"单聊请选择 1 位大师"
- "与 TA 单聊"按钮会自动切到单聊模式并选中该大师
- 侧栏提示随模式切换（群聊/单聊各一套文案）

**验证**（浏览器）：两级切换、风格嵌套显示/隐藏、两类校验报错、单聊联动全部 ✅

---

## 2026-08-08（第二十七批）

### 交互再优化：单聊单选对象 + 风格收敛为下拉（去 tab 堆叠）
**背景**: 用户反馈：单聊应支持"单聊对象"选择且不能多选；顶部群聊/单聊 + 群聊 3 风格 tab 层级太多。

**实现**:
- **单聊 = 单选对象**：侧栏在单聊态变单选（点大师=替换，点已选的=取消）；隐藏 全选/清空/随机5人（群聊专属）；侧栏计数显示"单聊对象：XX / 未选择"；提问卡显示单聊对象 chips（头像+名字+称号）
- **风格收敛**：群聊的 3 个风格 tab → 1 个下拉选择（"辩论·真实互怼/探讨·理性拆解/教学·小白友好"），消除 tab 堆叠感
- 保留两级模型：群聊/单聊切换 + 群聊内风格选择；校验不变（群聊≥2、单聊=1）

**验证**（浏览器）：群聊显示风格下拉+批量按钮；单聊隐藏批量、单选替换/取消、对象 chips 同步 ✅

---

## 2026-08-08（第二十八批）

### 修复：概念/风格/宏观类问题误提示"未识别到公司"
**背景**: 用户反馈概念类问题（如"介绍一下你的投资风格""什么是安全边际"）也会提示"请补充公司名称"，误导。

**原因**: 原逻辑用宽泛关键词正则（含"投资"等）判断是否像股票问题，误伤概念/方法论/宏观类。

**实现**:
- `marketData.js` 新增 `needsCompanyData(query)`：用 LLM 判断"该问题是否真的需要某只具体公司的数据"（概念/方法论/风格/宏观→false；问某只具体股票但没给名/提到自己持仓重仓没说明哪只→true；已给公司名→false）
- 结果按 query 缓存 1 小时；失败保守返回 false（不打扰）
- `quoteContext.js`：无公司时先用快速正则挡掉明显概念类（什么是/怎么理解/介绍/方法论/风格等），其余走 LLM 判定
- 提示文案改为"如果这个问题涉及某只股票，请补充……"

**验证**（真实 /api/context）：
- "我重仓的那只票亏了20%，该怎么办" → 提示 ✅
- "介绍一下你的投资风格 / 怎么看当前A股行情 / 什么是安全边际 / 怎么理解市盈率" → 不提示 ✅

---

## 2026-08-08（第二十九批）

### AI 判定需要公司信息时：弹窗让用户补充问题细节
**背景**: 用户要求：AI 判定问题需要具体公司数据但没识别到时，应**弹窗提示用户补充**，而不是仅行内提示后继续。

**实现**:
- `page.js` go()：`/api/context` 返回 notice 且未 force 时 → 暂停发起，弹出"需要补充公司信息"弹窗（输入公司名/代码，Enter 或按钮提交）
  - 「补充并继续」：把公司名拼到问题前重新发起（自动拉取该司行情财务）
  - 「不带数据继续」：按原问题继续（无快照，大师凭知识回答，行内保留提示）
  - ×/遮罩 = 不带数据继续
- 判定增强：`quoteContext.js` 加快速规则（"我有/我持有/我重仓…股票/票"却没点名 → 必提示）；`marketData.js` LLM 判定提示词强化（"我有只股票亏了20%"这类倾诉语气也要判 true）

**验证**：
- 服务端 /api/context 对"我有只股票亏了20%，太难受了，不知道接下来是不是要继续持有"返回提示 ✅
- 概念/风格/宏观类仍不提示 ✅
- 构建通过；弹窗交互逻辑经代码审查确认（浏览器自动化环境点击通道失效，未能 E2E，待用户实机确认）

---

## 2026-08-08（第三十批）

### 修复：弹窗后残留行内"未识别到公司"提示
**背景**: 用户截图反馈：选择"不带数据继续"（或关闭弹窗）后，辩论正常跑，但行内提示"未识别到具体公司…"仍留在原地，像 bug。

**原因**: go() 在打开弹窗时仍 setNotice 了行内提示；跳过（force）路径也不清 notice → 残留。

**修复** (`page.js`)：
- 弹窗出现时不再设置行内提示（弹窗即提示）
- 正常发起 / 补充后 / 不带数据继续 三处都清空 notice
- 现在"需要公司"只以弹窗形式出现一次，选择后不留痕迹

**验证**: 构建通过；逻辑核对（浏览器自动化点击通道失效未能 E2E，待实机确认）。

---

## 2026-08-08（第三十一批）

### UI 全面优化：按 impeccable 审查报告落实（30/40 → 已清零检测器告警）
**背景**: 用户要求用 impeccable skill 审查首页 UI 并落地优化。审查报告（.impeccable/critique/2026-08-08T14-22-31Z__src-app-page-js.md）指出 P0 深色次级文字不可读、P1 亮色 accent 对比不足/双金色主按钮/邀请失败错误被遮罩盖住/master-row 焦点不可见、P2 移动端提问卡被压到首屏外/弹窗焦点管理/性能、P3 死 CSS/重复 header/无 reduced-motion 等。

**决策**: 保持「金色+学院风+纸感」既有品牌语言，只做层级收敛与可读性达标；立场色条（speech/裁决/引用块的语义色）作为品牌方言保留并注释说明。

**实现**:
- globals.css：深色 `--text-muted` #3a3a5a→#9b98ad（对比 1.8:1→6.7:1）、`--border`/`--border-subtle` 提亮；亮色 `--accent` #9a7830→#7d5f1f（4.1:1→5.9:1），neutral/accent-dim/bg 同步；追加 `prefers-reduced-motion` 全局降级
- page.css：合并两份 `.header`（去 !important）；删死 CSS（.mode-switch/.mode-btn/.master-profile-btn/.master-del-btn/.solo-hint）；`.invite-entry` 金色渐变主按钮→幽灵按钮（透明底+金描边+金字），金色渐变只留 `.btn-submit`；全局 `:focus-visible` + `.master-row:focus-visible`；裁决条硬编码色改 var()；≤900px `.main{order:-1}` 提问卡先行；`@media(hover:none)` 触屏 ⋯ 常显；新增 `.invite-error`、`.profile-remove-btn.confirming`；立场色条 3px→2px 并加 impeccable-disable-line 注释；打字点动画 bounce→柔和呼吸淡入；裁决条 width transition→scaleX 生长动画
- page.js：新增 `inviteError` 状态（邀请失败就近显示在弹窗内）；弹窗 Escape 统一关闭（invite/edit/history/supplement/poster/profile）；按钮加载文案「⟳ 召集中…」（i18n 新增 summoning）；🕘 emoji→内联 SVG 时钟；删除提问卡 footer 重复「已选 X/Y」；讨论容器点击跳过打字机；邀请弹窗输入框 autoFocus + aria-labelledby；各弹窗补 aria-labelledby/label
- MasterProfileModal.js：移除虚拟大师两段式确认（点一次变「再点一次确认移除」，3 秒未点自动复位）；hooks 移到 early return 前 + 卸载清计时器（修 Rules of Hooks 违规）
- favicon：PIL 重新生成 favicon.ico 445B / favicon.png 5KB（原各 1.67MB，首页多下 3.3MB）
- 补提交此前遗漏的 28 张真实大师头像（public/avatars/*，masters.js 已引用，不提交线上会 404）

**关键坑**: 新加的 Escape useEffect 依赖数组直接引用后置的 `skipSupplement`/`closeInvite` → 渲染期 TDZ 报错「Cannot access 'skipSupplement' before initialization」，整页水合失败（build 不报，浏览器才报）。已把该 effect 移到 skipSupplement 定义之后。教训：useEffect 依赖数组里的函数若声明在 effect 之后，渲染期求值会踩 TDZ。

**验证**: npm run build 通过；impeccable detect 对 page.css/globals.css/page.js/组件 0 告警；应用内浏览器实测——暗色/亮色变量与对比度达标、邀请按钮幽灵样式生效、主按钮保留金色渐变、「已选 X/Y」仅一处、历史图标为 SVG、头像弹窗 aria 齐全、Escape 可关弹窗、邀请弹窗 autoFocus 生效、移动端媒体查询 `.main{order:-1}` 生效。

**待办**: NEXT_PUBLIC_SITE_URL 目前是占位 your-domain.com，部署前需改成真实域名（layout.js metadataBase 会跟着生效）；弹窗焦点陷阱（focus trap）未做，属可选增强。

## 2026-08-08（第三十二批）

### 金色按钮/激活 tab 文字色：按主题自适应（--on-accent）
**背景**: 用户反馈「召集智囊团」等金色按钮文字用近黑色不好看，深金底应配白字；激活 tab（群聊/单聊）同理。

**决策**: 新增设计系统 token `--on-accent`（金色/强调色背景上的文字色）与 `--accent-strong`（金色渐变末端），按主题取反：
- 亮色：accent #7d5f1f、渐变末端 #6a5218（原 #9a7830 偏浅，白字只有 4.1:1）、on-accent 纯白（5.95–7.4:1 ✅）
- 暗色：accent #c9a84c（浅金）、渐变末端 #9a7830、on-accent 近黑（8.6/4.8:1 ✅）——暗色下用白字只有 2.3:1 会看不清，所以保持深字

**实现**: globals.css 增 4 个 token；page.css 的 .btn-submit/.btn-followup/.poster-btn-save/.invite-btn-primary/.profile-chat-btn/.chat-mode-btn.active/.profile-remove-btn.confirming 全部由硬编码 #0a0a0f 改为 var(--on-accent)，渐变末端由 #9a7830 改为 var(--accent-strong)。

**验证**: 浏览器实测亮/暗两主题按钮与激活 tab 前景色正确；impeccable detect 0 告警；构建通过。

**影响**: 亮色下金色按钮更醒目（白字+深金底），暗色下保持可读；语义上用「on-color」而非一刀切白色，避免暗色主题白字不可读。

## 2026-08-08（第三十三批）

### 背景壁纸重构：羊皮纸质感 + 大师金色双色调水印
**背景**: 用户反馈背景壁纸「完全看不出来」。诊断：默认浅色主题下，巴菲特照片以 blur(16px)+opacity 0.3 全屏铺在米色羊皮纸上，暖色调照片在浅底上几乎融没；纸面光晕仅 8% 金色，整体等于无背景。

**决策**: 把背景拆成两层有质感的系统：① 纸感升级（globals.css body::before）② 大师水印（page.css .bg-master-layer），贴合「学院/书房/藏书票」定位。

**实现**:
- body::before：新增 SVG feTurbulence 灰度颗粒纹理（data URI，纸张颗粒感）+ 顶部柔光/四角晕影；亮色=陈年羊皮纸（暖棕边缘压暗），暗色=书房琥珀光（暖金色灯晕 + 四角压暗 0.42，不再是死黑）
- .bg-master-layer img：由「blur16 + opacity0.3 全屏」改为「金色双色调水印」——grayscale(1) sepia(0.6) saturate(1.5) brightness(1.02) contrast(1.02) blur(1.6px)，亮色 opacity 0.17 / 暗色 0.24，radial mask 从右上角(78%,8%)淡入、向内容区渐隐（藏书票/铜版画质感）；blur 16→1.6 同时解决性能开销
- 「简洁·无背景」选项保留：只留羊皮纸，不加水印

**验证**: 用 PIL 对比「水印开/关」两屏截图像素——亮色右上角差异 avg 23-25、暗色 20/17/11（暖金调），左右/中部边缘≈0（渐隐正确）；impeccable detect 0 告警；构建通过。

**待办**: 无。

## 2026-08-08（第三十四批）

### 邀请的大师默认排在最前
**背景**: 用户希望邀请（创建）的虚拟大师默认排在成员列表第一位。

**决策**: 自定义大师整体前置到预置大师之前；同一批邀请的，最新邀请排最前。

**实现** (page.js)：
- `allMasters = [...customMasters, ...PRESET_MASTERS]`（成员列表=allMasters.map，直接生效）
- `confirmInvite` 新增时 `[inviteMaster, ...customMasters]`（最新邀请最前）
- 恢复名单的 `roster` 同步为 customs 在前（校验/随机不受顺序影响）

**验证**: 内置浏览器实测——本地已有邀请的「段永平 [AI·全网画像]」真实排在巴菲特等 33 位预置大师之前；数组逻辑复现：林小梅→老段→巴菲特→芒格→索罗斯；构建通过。

## 2026-08-08（第三十五批）

### UI 纵深优化：按用户建议落地（毛玻璃/卡片阴影/墨色主按钮/左右栏分色/留白）
**背景**: 用户提供一份五点 UI 优化建议（背景处理/色彩/光影纵深/排版/三步微调），要求照此优化。

**决策**: 在既有「羊皮纸+金色学院风」基础上做层级与质感升级，不推倒重来；背景已在上一批重构过，本次只加底部压暗渐变与宣纸颗粒 5.5%→7.5%；主按钮按建议改为「墨色底+暗金文字」（取代上批的白字金底）。

**实现**:
- globals.css 新 token：`--bg-card-sidebar`(左暖白)/`--bg-card-main`(右米黄)/`--header-bg`(毛玻璃半透明)/`--btn-primary-bg`/`--btn-primary-text`(墨底金字)/`--shadow-soft`/`--shadow-bubble`
- 顶部 header：position sticky + backdrop-filter blur(14px) saturate(1.15) 毛玻璃（亮/暗各半透明 0.72）
- 侧栏：向右微弱内阴影（inset -1px + 外投 8px 柔影），暗色主题同步
- 左右栏底色微妙区分：侧栏卡片暖白、主栏卡片米黄（暗色同构区分）
- 聊天卡片化：.speech-content/.host-block/.user-followup 圆角 0 6px 6px 0 / 6px + 极淡阴影；.card-panel 圆角 8→6px + shadow-soft
- 排版：.speech-name 700→800、.master-name 600→700、.verdict-title 700→800；正文 .speech-content weight 400、字号 13.5→14、行高 1.95
- 留白 +20~30%：.main-layout padding/gap、.discussion-container gap 24→28、.speech-row gap 12→16、.speech-meta margin、.master-row gap/padding
- 主按钮 .btn-submit：墨色底(#201f26 亮 / #1c1b23 暗) + 暗金文字(#c9a84c) + 金描边，hover 上浮 1px + 柔影
- 背景：宣纸颗粒 5.5%→7.5%；底部加压暗渐变（亮=暖棕 5%、暗=黑 22%），强化底部落地感
- 大师发言前的极细立场竖线（2px）保留，即建议中的引用装饰

**验证**: 浏览器实测亮/暗两主题——header 毛玻璃 backdrop-filter 生效、侧栏/主栏卡片底色区分（#fffdf5 vs #fbf6ea / #12121e vs #0e0e18）、墨色按钮渲染确认（像素采样 ≈#201f26）、卡片圆角/阴影/字号/留白均生效；impeccable detect 0 告警；构建通过。

**待办**: 墨色主按钮若用户觉得太暗可回退金底白字（上批 commit c236911 前的样式）。

## 2026-08-08（第三十六批）

### 去框化：一体沉浸式布局（标题融入纸面 + 卡片全透明）
**背景**: 用户反馈 UI「切割感太重」，标题区与内容区分成两块，希望打造一体的沉浸体验。

**决策**: 把「盒子拼贴」改为「一整张纸面」——标题区融入纸面（去毛玻璃条/去边框/不吸顶），所有卡片去边框去阴影去底色直接落在羊皮纸上，左右栏不再分色，气泡外框改极淡细线。

**实现** (page.css)：
- .header：去掉 sticky/backdrop-filter/边框/底色，改为透明题头（padding 26px 顶），下方用一条「渐隐细金线」（linear-gradient 90deg 金→透明，opacity 0.3）柔和过渡
- .main-layout：padding 上缩下放（12px 18px 40px）、栏间距 26px
- .card-panel：background transparent、去 border/shadow/radius（内容直接落在纸上）；章节靠 .card-title 等宽标签+更淡的横线区分
- .sidebar：去掉内阴影与左右分色，改为极细竖线分隔（border-right var(--border-subtle)），移动端去掉竖线
- .speech-content / .host-block / .user-followup：外框 var(--border)→var(--border-subtle)（更淡），保留立场竖线与柔影

**验证**: 浏览器实测亮/暗——header 透明不吸顶、::after 金线存在、card-panel 全透明、侧栏仅细竖线；像素采样：主栏中部从旧版纯白卡片(255,254,249)变为纸色(243,241,235)，说明盒子已消失；impeccable detect 0 告警；构建通过。

**待办**: 若觉得金线/竖线也可以不要，一句话去掉。

## 2026-08-08（第三十七批）

### 强化「选择成员」区：选中态一眼可读
**背景**: 用户反馈成员选择功能太弱、看不出来。原选中态只有 4% 底色 + 33% 边框 + 选中才出现的 9px 小 ✓，在纸面上几乎不可见。

**决策**: 让「选没选」成为第一眼信息：常驻圆形勾选框（未选=空心圈，选中=金色实心✓）、选中行加大师色竖条+加强底色、计数改胶囊徽章。

**实现**:
- page.js：master-row 选中态由「整框变色」改为「左侧 3px 大师色竖条 + `${inv.color}12` 底色」；勾选框改为每行常驻渲染（`master-check on/off`）
- page.css：.master-check 16px 圆形（空心圈=未选/金色实心✓=选中，颜色用 var(--accent)+var(--on-accent) 保证对比）；.master-row hover 金色微底 + 勾圈描边变金（可点感）；.sidebar-count 改胶囊徽章（accent-bg 底 + accent-dim 描边 + 700 字重）；.mini-btn（全选/清空/随机5人）字号 10→11、圆角 6px

**验证**: 浏览器实测——33 行中 5 行选中，选中行竖条/底色/金勾均生效（首行段永平：3px 竖条 rgb(30,77,140)、勾圈 #7d5f1f），未选中行空心圈常驻；计数徽章「已选 5 / 33」胶囊样式；impeccable detect 0 告警（选中竖条按语义色注释豁免）；构建通过。

## 2026-08-08（第三十八批）

### 强化成员操作按钮（全选/清空/随机5人）
**背景**: 用户反馈这三个功能按钮「根本注意不到」。原为透明底+淡描边+灰字小按钮，在纸面上几乎隐身。

**决策**: 升级为实体按钮：有底色、有描边、深色文字、带图标，一眼可辨。

**实现**:
- ui.js MiniBtn：resting 态从「透明底/border-subtle/text-muted」改为「bg-input 底/var(--border) 描边/var(--text) 深字」，hover 变金
- page.js：三个按钮加图标前缀（✓ 全选 / ✕ 清空 / 🎲 随机5人）
- page.css：.mini-btn 字号 11.5px、字重 600、padding 8px、圆角 8px、无衬线、inline-flex 图标+文字居中

**验证**: 浏览器实测——三按钮文字「✓全选 ✕清空 🎲随机5人」，底色 rgb(250,248,243)、描边 rgb(212,207,196)、深色文字，均清晰可见；impeccable detect 0 告警；构建通过。

## 2026-08-08（第三十九批）

### 成员区：标题强化 + 邀请按钮并入大师列表上方
**背景**: 用户反馈「选择成员」标题太弱；顶部的「邀请一位大师」独立按钮希望并入成员卡片、放在大师列表上方。

**决策**: ① 章节标题统一放大加粗（9px→11px、字重 800）② 把侧栏顶部的独立邀请按钮移到成员卡片内、计数徽章与大师列表之间。

**实现**:
- page.js：删除 sidebar 顶部独立 invite-entry；在 Card（成员）内 sidebar-count 之后、master-list 之前插入 invite-entry
- page.css：.card-title 11px/800/字距2.5px；.invite-entry 加 margin 2px 0 10px（嵌入列表上方）

**验证**: 浏览器实测——侧栏首子元素已变为 card-panel（独立按钮消失）；成员卡内部顺序：标题→操作按钮→计数→邀请按钮→大师列表；标题 11px/800/金色；impeccable detect 0 告警；构建通过。

## 2026-08-08（第四十批）

### 自定义大师头像：emoji 兜底 → 首字符圆形填充
**背景**: 用户反馈邀请（自定义）大师的头像是透明底 emoji，与预置大师的圆形照片头像风格格格不入，希望改成「取首汉字/首字符」的圆形填充风格。

**决策**: MasterAvatar 无真实头像时，改为「大师色圆形填充 + 姓名首字符」，统一圆形象征风格。

**实现** (src/components/ui.js MasterAvatar fallback)：
- 取 name 第一个汉字（无汉字则取首字符大写，如英文名首字母）
- 背景 = master.color（非法 hex 兜底 #5a5a7a）；文字色按背景亮度自适应（lum>0.55 深字否则米白），保证对比
- fontSize = size*0.5、字重 700、无衬线、inset 0 0 0 1px 细环增加质感
- 一处修改，成员列表/辩论发言/资料弹窗全部生效

**验证**: 浏览器实测——本地自定义「段永平」头像现为圆形填充 rgb(30,77,140)+白色「段」，预置大师仍用照片；impeccable detect 0 告警；构建通过。

## 2026-08-08（第四十一批）

### 细节优化：去掉「AI·全网画像」徽章 + 自定义大师颜色约束到预置色板
**背景**: ① 列表页的「AI·全网画像」徽章用户觉得多余；② 自定义大师头像填充色是邀请时 AI 随手给的十六进制（段永平=深蓝 #1e4d8c），与预置大师风格不够接近。

**决策**: ① 删除徽章（仅列表页用，CSS 一并清理）② 新增 `CUSTOM_COLOR_PALETTE`（=预置大师全部 26 个颜色的去重集合）+ `snapColorToPalette()` 最近色吸附，邀请生成与存量加载都统一走该色板。

**实现**:
- src/data/masters.js：导出 CUSTOM_COLOR_PALETTE、snapColorToPalette（RGB 平方距离最近色，无效色回退 #c9a84c）
- src/app/api/virtual-master/route.js：color 由 LLM 任意 hex → snapColorToPalette(p.color)
- src/app/page.js：删除 master-custom-badge JSX；加载 localStorage 自定义大师时 color 统一吸附到色板（存量数据即时生效）
- src/app/page.css：删除 .master-custom-badge 规则

**验证**: 浏览器实测——列表页徽章 0 个；段永平头像色由 #1e4d8c 吸附为 #34495e（深蓝灰，预置大师沃萨同款色系），仍显示「段」；impeccable detect 0 告警；构建通过。

## 2026-08-08（第四十二批）

### 邀请大师表单：去掉「真实语录/资料」，保留「补充说明」
**背景**: 用户希望邀请功能里「真实语录 / 资料」字段可以拿掉，「补充说明」保留。

**决策/实现** (page.js)：
- 删除 inviteMaterials state、POST body 中的 materials 字段、reset、依赖数组引用
- 删除「真实语录 / 资料（可选，强烈建议）」label + textarea
- 保留「补充说明（可选）」输入框；API 端本就对缺失 materials 容错（typeof 判断），无需改动

**验证**: 浏览器实测——邀请弹窗 label 只剩「人物名字/昵称」「补充说明（可选）」，textarea 仅 1 个；impeccable detect 0 告警；构建通过。

## 2026-08-08（第四十三批）

### 大师行「⋯」更多按钮：45% 透明 → 常显圆形描边按钮
**背景**: 用户反馈三个点的更多按钮太弱、看不到。原为无边框、opacity 0.45 的裸字符。

**实现** (page.css .master-more-btn)：22×22px 圆形、1px border-subtle 描边、opacity 1 常显、13px ⋯、hover 变金+淡金底；删除触屏 hover:none 的 0.8 覆盖（已常显无需）。

**验证**: 浏览器实测——22px 圆形、描边、opacity 1、title「资料与操作」；impeccable detect 0 告警；构建通过。

## 2026-08-08（第四十四批）

### 大师详情弹窗：固定高度 + 底部操作按钮固定右下角
**背景**: 用户希望大师详情弹窗高度固定，底部按钮固定在右下角（内容滚动时按钮不跟着跑）。

**实现**:
- MasterProfileModal.js：把 .profile-actions 从 .profile-body 内移到弹窗根级（作为 footer 兄弟节点，不再随内容滚动）
- page.css：.profile-modal 改 flex column + height min(640px, 88vh) + overflow hidden；.profile-header flex-shrink 0；.profile-body flex:1 overflow-y auto；.profile-actions 改 footer（border-top 细线 + bg-input 底 + align-items flex-end 右下角 + padding）

**验证**: 浏览器实测——弹窗高 634px 固定，children=[header, body, actions]，actions 父节点为 modal-content（已脱离滚动区），底部间隙 1px、右对齐；impeccable detect 0 告警；构建通过。

## 2026-08-08（第四十五批）

### 大师详情弹窗：删除「编辑画像」+「移除」与「单聊」同行
**背景**: 用户要求：编辑画像功能删掉；从智囊团移除按钮放到与「与 TA 单聊」同一行。

**实现**:
- page.js：删除 editMaster/editForm state、openEditMaster/saveEditMaster、Escape 分支、编辑弹窗整段 JSX、邀请预览里的「✏️ 编辑画像」按钮、MasterProfileModal 的 onEdit 传参
- MasterProfileModal.js：去掉 onEdit prop 与编辑按钮；footer 按钮改为行布局
- page.css：.profile-actions 改 flex-row + justify-content flex-end（单聊+移除/查看主页同一行右下角）；.profile-remove-btn 由裸文字升级为红色描边按钮（与单聊按钮同高配平），confirming 保持实心红

**坑**: 删 JSX 时残留一个 `</>` 闭合标签导致编译报错（dev 日志暴露），已修复；期间误在 dev 运行时执行 next build（项目记忆明确禁止），按规范 rm -rf .next 重建通过。

**验证**: 浏览器实测——自定义大师底部按钮「💬 与 TA 单聊 →」「从智囊团移除」同一行、右对齐；预置大师「单聊 + 查看主页」同行；全文无「编辑画像」；impeccable detect 0 告警；干净构建通过。

## 2026-08-08（第四十六批）

### 氛围背景：固定巴菲特，删除背景人物切换
**背景**: 用户要求氛围背景默认就用巴菲特，去掉背景人物切换功能。

**实现**:
- page.js：删除 bgMaster state、BG_KEY、localStorage 恢复逻辑、handleBgMaster 回调、侧栏「氛围背景」下拉控件；渲染水印硬编码使用巴菲特（invMap['buffett'] → /avatars/buffett.jpg）
- page.css：删除 .bg-control/.bg-label/.bg-select 死样式

**验证**: 浏览器实测——bg-control 已不存在，bg-master-layer 仍渲染 /avatars/buffett.jpg 且加载成功；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第四十七批）

### 巴菲特背景水印更清晰
**背景**: 用户希望背景的巴菲特头像显示得更清晰一点。

**实现** (page.css .bg-master-layer img)：模糊 1.6px→0.4px；sepia 0.6→0.35（更接近黑白蚀刻、脸更易辨认）；contrast 1.02→1.08；透明度浅色 0.17→0.22、深色 0.24→0.30；mask 强区扩大（0.98@14% → 0.6@50% → 透明@82%）。

**验证**: 像素采样——浅色右上角水印区 avg (231,227,219)→(210,206,196)（显著更明显），深色 (36,32,31)→(39,38,36)（更暖更显眼）；中心内容区仍保持纸色可读；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第四十八批）

### 成员操作按钮顺序：随机5人移到最左
**背景**: 用户要求把「随机5人」放在最左边。

**实现** (page.js sidebar-actions)：顺序由「✓全选 ✕清空 🎲随机5人」改为「🎲随机5人 ✓全选 ✕清空」。

**验证**: 浏览器实测 DOM 顺序为 🎲随机5人 → ✓全选 → ✕清空；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第四十九批）

### 「召集智囊团」按钮：移到右下角 + 配色与群聊激活 tab 一致
**背景**: 用户要求按钮放右下角（当前左下角），配色改成与群聊 tab 切换一致（金色背景+白色前景）。

**实现**:
- page.css：.question-footer justify-content space-between→flex-end（单子元素时按钮贴右）；.btn-submit 由「墨底金字」改回「var(--accent) 底 + var(--on-accent) 字」（浅色=金底白字，深色=浅金底深字，与 .chat-mode-btn.active 完全一致），hover 保留上浮+增亮
- globals.css：删除已无用的 --btn-primary-bg / --btn-primary-text token

**验证**: 浏览器实测——按钮右间隙 0（贴右下角）、justify flex-end；按钮 bg/color 与 chat-mode-btn.active 完全一致（rgb(125,95,31) 底 + 白字）；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第五十批）

### 提问卡标题颜色：绿色 → 金色（与「智囊团讨论」一致）
**背景**: 用户要求「您的投资问题」标题目前是绿色，改成和「智囊团讨论」一样的颜色。

**实现** (page.js)：ask Card 的 accent 由 var(--bull)（绿）改为 var(--accent)（金），标题与顶部细线一并变金，与讨论卡一致。

**验证**: 浏览器实测两个标题颜色均为 rgb(125,95,31)（#7d5f1f）；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第五十一批）

### 群聊风格切换：移到「召集智囊团」按钮旁（次要控件）
**背景**: 用户反馈风格切换（辩论/探讨/教学）藏在 tab 下方太弱、注意不到，建议放在召集智囊团按钮旁边作为次要功能。

**实现**:
- page.js：删除 ask 卡 tab 下方的 .group-style 下拉块；把「风格」下拉移入 .question-footer、位于 btn-submit 左侧（群聊模式才显示，单聊自动隐藏）
- page.css：删除 .group-style 死样式；新增 .style-pick（次要控件，紧凑小下拉，max-width 200px）

**验证**: 浏览器实测——群聊下「风格」下拉与按钮同一行、位于按钮左侧（p.right<=b.left），选项 辩论/探讨/教学 正常；单聊下不显示风格下拉、按钮仍在；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第五十二批）

### 群聊风格切换：复位回群聊 tab 下方
**背景**: 用户实测后觉得风格下拉放「召集智囊团」按钮旁很奇怪，要求放回群聊 tab 下方（撤销第五十一批的移动）。

**实现**: page.js 移除 footer 内 style-pick，恢复 tab 下方的 .group-style 下拉块；page.css 恢复 .group-style/.style-select 原样式、删除 .style-pick。

**验证**: 浏览器实测——group-style 在 tab 下方，footer 仅剩 btn-submit；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第五十三批）

### 「风格」标签放大加深
**背景**: 用户反馈群聊 tab 下方的「风格」两个字太小（原 9px 灰字），注意不到。

**实现** (page.css .group-style .style-label)：9px mono 灰字 → 12px sans、字重 600、正文深色 var(--text)。

**验证**: 浏览器实测标签 12px/600/深色；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第五十四批）

### 群聊/单聊 tab 与风格下拉宽度优化（去 flex:1 撑满）
**背景**: 用户反馈 tab 太宽、风格下拉选项也很宽。

**实现** (page.css)：.chat-mode-btn flex:1→flex:0 1 auto + min-width 92px + padding 20px；.style-select flex:1→flex:0 1 auto + max-width 340px；.chat-mode-switch justify-content flex-start。

**验证**: 浏览器实测——tab 92px×2（原各~466px）、风格下拉 183px（原 932px 整行）；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第五十五批）

### 暗色：输入框与未选中 tab 填充色对齐页面背景
**背景**: 用户要求暗色下输入框填充色与背景一致（仅靠边框区分）；群聊/单聊未选中 tab 底色也不要突兀的黑色，与背景一致。

**实现** (globals.css)：暗色 `--bg-input: #0d0d18` → `#0a0a0f`（与 --bg-page 一致）。输入框、未选中 tab、mini-btn、气泡等共用该 token 的控件在暗色下全部与背景融合，仅靠边框/阴影/立场条区分；激活 tab 仍为金色。

**验证**: 浏览器实测暗色——question-input 与未选中 tab 背景均为 rgb(10,10,15)=页面背景，边框 rgb(52,52,76) 清晰可见，激活 tab 金色不变；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第五十六批）

### 暗色输入框/tab 融入背景：改为透明填充（修正上批）
**背景**: 上批只把暗色 --bg-input 对齐页面底色，但用户反馈「还是跟原来一样」。诊断：背景上有巴菲特水印/金色光晕，纯色填充仍形成深色块（像素：输入框区 ~11 vs 周围 ~50）。

**决策/实现** (page.css)：暗色下 .question-input/.followup-input/.invite-input/.style-select/.chat-mode-btn:not(.active) 改为 background: transparent，让背景纹理透过来，仅靠边框（--border-subtle）区分。

**验证**: 浏览器实测暗色——这些元素背景均为 rgba(0,0,0,0)，像素采样输入框区由 (11,10,15) 变为 (43-54) 与周围水印区一致；impeccable detect 0 告警；干净构建通过。

**待办**: 无。

## 2026-08-09（第五十七批）

### 成员操作按钮（随机5人/全选/清空）：底色透明，与背景一致
**背景**: 延续暗色「融背景」方向，用户要求这三个按钮未选中时底色不要黑色，与背景一致。

**实现** (src/components/ui.js MiniBtn)：resting background 由 var(--bg-input) 改为 transparent（亮/暗统一），hover 仍为 accent-bg；边框与文字保留，靠边框+图标+文字区分。

**验证**: 浏览器实测暗色——mini-btn 背景 rgba(0,0,0,0)、边框 #2a2a3e、文字浅色；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第五十八批）

### 成员操作按钮：悬停/按下时金色实底
**背景**: 用户反馈三个按钮（随机5人/全选/清空）「选中的时候」仍是透明不好，希望用金色填充。

**实现** (src/components/ui.js MiniBtn)：hover 由淡金底 var(--accent-bg) 改为金色实底 var(--accent)+var(--on-accent) 文字+金描边；新增 pressed 状态（mousedown 时 translateY(1px) 按压反馈，mouseup/mouseleave 复位）。

**验证**: 浏览器实测（鼠标移动模拟悬停）——hover 背景 rgb(125,95,31) 金、文字白、描边金；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第五十九批）

### 输入框占位文字增强
**背景**: 用户反馈输入框内容太弱。此前未设 ::placeholder 样式，浏览器默认半透明占位文字很淡。

**实现** (page.css)：.question-input/.followup-input/.invite-input 的 ::placeholder 显式设为 color var(--text-muted) + opacity 1（浅色 #5c5a54 / 深色 #9b98ad）。

**验证**: 浏览器实测浅色占位颜色 rgb(92,90,84)、opacity 1，清晰可读；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第六十批）

### 占位文字再强化 + 去掉标题区分割线
**背景**: 用户反馈占位文字还是有点弱；标题区与内容区之间的分割线可以拿掉。

**实现** (page.css)：
- 占位文字由 var(--text-muted) 再强化：暗色 #b4b0c4（更亮）、亮色 #4a463f（更深）；并清理一条残留的旧 `.question-input::placeholder{color:var(--text-muted)}` 覆盖规则（此前导致提问框占位没生效）
- 删除 `.header::after` 渐隐金线（标题与内容之间不再有分割线）

**验证**: 浏览器实测——暗色占位 rgb(180,176,196)、亮色 rgb(74,70,63)；header::after content=none（已移除）；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第六十一批）

### 默认主题改为暗色
**背景**: 用户要求把暗色作为默认背景（此前默认亮色）。

**实现**:
- src/app/layout.js 首帧内联脚本：无存储偏好/异常时 t='light'→'dark'
- src/app/page.js：useState('light')→useState('dark')（SSR 与首帧一致，挂载后仍会读 localStorage 覆盖）

**注意**: CSS 的 :root 本就是暗色定义，无需改；若用户浏览器里存过 'light' 偏好，会覆盖默认仍显示亮色（可在站点设置里切一次暗色即可覆盖存储）。

**验证**: 浏览器实测加载即 data-theme=dark、切换按钮显示☀️；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第六十二批）

### 背景图更换：巴菲特头像 → 巴菲特+芒格授课场景
**背景**: 用户提供一张百度图片（新浪源图 1080×603 PNG，巴菲特+芒格授课）要求替换当前巴菲特头像背景。

**实现**:
- 下载图片到 public/bg-debate.png（1080×603，400KB）
- page.js：bg-master-layer 由 invMap['buffett'] 头像改为直接引用 /bg-debate.png；水印滤镜/透明度/遮罩不变

**验证**: 浏览器实测——bg 层 src=/bg-debate.png、natural 1080×603、滤镜/透明度正常；impeccable detect 0 告警；干净构建通过。

**待办**: 若用户希望调整新图的清晰度/位置，可再调。

## 2026-08-09（第六十三批）

### 暗色主题金色压低：亮黄 #c9a84c → 暗金 #a5832a
**背景**: 用户反馈群聊 tab 选中态、召集智囊团按钮是亮黄色太亮，要求压低亮度。

**决策**: 暗色主题金色整体压低一档（不只改两个元素，避免金色表面/文字不一致）：--accent #c9a84c→#a5832a，同步 --neutral、--accent-dim、--accent-bg；浅色主题不变（本就深金 #7d5f1f）。书房琥珀光晕保持原暖色。

**验证**: 浏览器实测暗色——accentToken #a5832a，activeTab 与 btn-submit 背景均 rgb(165,131,42)、深字（对比 ~5.6:1 可读）；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第六十四批）

### 删除卡片顶部亮黄色渐变线（card-accent）
**背景**: 用户反馈「选择成员」「您的投资问题」标题正上方有亮黄色辐条，要求删除。

**实现**: Card 组件（ui.js）删除 .card-accent 顶部渐变线 div；page.css 删除 .card-accent 规则。三个区块（选择成员/您的投资问题/智囊团讨论）顶部亮线全部移除。

**验证**: 浏览器实测 .card-accent 数量 0、标题正常；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第六十五批）

### ① 群聊样式：讨论区改群聊 UI（第一阶段）
**背景**: 用户提出把讨论区做成群聊样式，支持插话/@大师（已评估，分三阶段）；本批做第一阶段「群聊样式」。

**实现**:
- page.css：
  - 大师消息：气泡化（speech-content 圆角 4px 14px 14px 14px、inline-block 随内容、去掉左边立场色条 2px）；名字 13px 800、立场改胶囊标签
  - 自己的消息：user-followup 右对齐金色气泡（14px 4px 14px 14px，bg accent + on-accent），隐藏 label
  - 主持人开场/结尾：居中系统消息胶囊（999px 圆角，小字 muted）
  - 正在输入：气泡样式（圆角 4 14 14 14 + 名字）
  - 聊天输入框：followup-input/btn-followup 改胶囊（999px）
  - 讨论间距 28→16
- page.js：两处 speech-content 去掉 style borderLeftColor（气泡不再有立场色条）

**验证**: 真实辩论（7 位大师）实测——hostOpening 胶囊、4 个 speech 气泡圆角 4/14、无 2px 左边条、typing 气泡出现；追问后 user-followup 右对齐（flex-end）、金色气泡 rgb(165,131,42) 圆角 14/4；impeccable detect 0 告警；干净构建通过。

**待办**: ② @大师、③ 插话 —— **用户决定暂不做**（2026-08-09 明确，先搁置）。时间戳可作后续增强。

## 2026-08-09（第六十六批）

### 可读性修复：暗色次要文字去紫 + 弹窗底色提亮
**背景**: 用户反馈①邀请大师弹窗底色与背景分不开、字看不清；②全站除白色外还有淡紫色文字看不清。

**诊断**: ①暗色弹窗用 --bg-card #10101a，与压暗后背景太接近；②淡紫色字=暗色 --text-muted #9b98ad（灰紫、偏暗）。

**实现** (globals.css 暗色)：
- --text-muted #9b98ad → #b3ada0（暖灰，去紫色调、更亮，标签/提示/说明等全站次要文字统一生效）
- --bg-card #10101a → #171726（弹窗/浮层底色提亮，与遮罩背景拉开；页面卡片早已透明不受影响）

**验证**: 浏览器实测暗色——邀请弹窗底色 rgb(23,23,38)、标签字 rgb(179,173,160)（对比 ~8:1）、像素采样弹窗中心(27,26,38) vs 遮罩背景(17,15,10) 明显浮出；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第六十七批）

### 邀请弹窗底色再提亮
**背景**: 用户反馈暗色弹窗底色还是太深（上批 #171726 仍不够）。

**实现** (globals.css 暗色)：--bg-card #171726 → #212130（弹窗/浮层明显亮于背景）。

**验证**: 浏览器实测暗色——弹窗中心像素 (37,36,48) vs 遮罩背景 (17,15,10)，差距 ~20 明显浮出；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第六十八批）

### 暗色弹窗改白底深字（用户最终拍板）
**背景**: 暗色弹窗底色先后试过 #10101a/#171726/#212130，用户仍觉得太深看不清，最终要求「用白色」。

**实现** (page.css)：`[data-theme="dark"] .modal-content` 作用域内整体切换到亮色配色（--bg-card #fffef9、--text #1a1915、--text-muted #5c5a54、--accent #7d5f1f、--on-accent #fff、--bg-input #faf8f3 等），白底深字，所有弹窗（邀请/历史/资料/海报/补充）统一生效。

**验证**: 浏览器实测暗色——邀请弹窗底 rgb(255,254,249) 白、标题深色、标签深灰、主按钮深金白字；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第六十九批）

### 默认主题改回亮色
**背景**: 用户要求默认背景还是亮色（撤销第六十一批改暗色默认）。

**实现**: layout.js 首帧脚本 t='dark'→'light'（含 catch 兜底）；page.js useState('dark')→useState('light')。

**验证**: 浏览器实测加载即 data-theme=light；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第七十批）

### 风格下拉箭头右边距优化
**背景**: 用户反馈下拉箭头贴右缘太紧。

**实现** (page.css .style-select)：原生箭头改自定义 SVG 下拉箭头（appearance:none），background-position right 12px center（距右缘 12px），padding-right 9-10px→36px（文字不挤箭头）；暗色透明覆盖由 background 改为 background-color，避免抹掉箭头。

**验证**: 浏览器实测亮/暗——均含自定义箭头、箭头距右缘 calc(100%-12px)、右 padding 36px；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第七十一批）

### 成员操作按钮外框线加强
**背景**: 用户反馈选择成员的三个操作按钮外框线太弱看不清。

**实现** (ui.js MiniBtn)：resting borderColor var(--border)→var(--text-muted)（亮色 #5c5a54 / 暗色 #b3ada0），外框明显但不抢眼；hover 仍是金色。

**验证**: 浏览器实测亮/暗外框色分别为 rgb(92,90,84)/rgb(179,173,160)，清晰可见；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第七十二批）

### 成员操作按钮外框改为与「邀请一位大师」一致的金色描边
**背景**: 用户要求三个操作按钮外框线用和邀请大师按钮一样的样式。

**实现** (ui.js MiniBtn)：resting borderColor var(--text-muted)→var(--accent-dim)，与 .invite-entry 外框完全一致（亮 rgba(125,95,31,.35) / 暗 rgba(165,131,42,.30)）。

**验证**: 浏览器实测亮/暗 miniBtn 与 inviteEntry 外框色完全一致；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第七十三批）

### 风格下拉改自定义面板（消除暗色系统紫色）
**背景**: 用户指出暗色下风格下拉的选项面板底色发紫——那是操作系统原生 select 弹出面板，CSS 无法控制。

**实现**:
- page.js：新增 StyleDropdown 组件（自绘按钮 + 下拉面板，点击外部/Escape 关闭，选中打 ✓），替换原生 <select>
- page.css：删除 .style-select 规则与暗色覆盖引用；新增 .style-dropdown* 样式（面板用 var(--bg-card)：亮=白、暗=深灰 #212130）

**验证**: 浏览器实测暗色——面板背景 rgb(33,33,48) 深灰（非紫），选项 辩论✓/探讨/教学 正常，选「教学」后面板关闭、值更新；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第七十四批）

### 暗色中性色整体暖化：根治蓝紫调
**背景**: 自定义下拉面板后用户反馈暗色下面板仍偏紫——根因是暗色中性色本身偏蓝（#212130 等 B>R），任何面板都有紫调。

**实现** (globals.css 暗色)：中性色整体改暖——bg-page #0d0b08、bg-card #242019、bg-input #0d0b08、border #3a362d、border-subtle #474236、text #eae3d3、header-bg 暖棕；accent 维持暗金。

**验证**: 浏览器实测暗色——下拉面板 rgb(36,32,25)（R>G>B 暖棕、无紫）、页面底 rgb(13,11,8) 暖炭；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第七十五批）

### 圆角统一：两档体系（小控件 6px / 卡片浮层 10px）
**背景**: 用户反馈圆角太杂（原混用 4/6/8/12px）。

**实现**: page.css + masters.css 统一——小控件（输入框/按钮/tab/下拉项/提示/错误框/成员行等）4px→6px；卡片/弹窗/浮层（modal、qr、history、invite-entry、persona、solo-target、verdict、poster-img、master-hero 等）8px/12px→10px。保留：胶囊 999px、圆形 50%、聊天气泡非对称 4/14、细进度条 4px。另给 masters.css 引言色条补 impeccable 豁免注释。

**验证**: 浏览器实测小控件 6px、入口 10px；检测器 0 告警；干净构建通过。

## 2026-08-09（第七十六批）

### 聊天气泡圆角统一为 14px
**背景**: 用户发现嘉宾发言气泡左上角圆角(4px)与其他三角(14px)不一致。

**说明**: 那是聊天气泡惯例（贴近头像的小圆角如「尾巴」），但用户觉得不统一。

**实现** (page.css)：.speech-content / .user-followup p / .typing-indicator-body 全部改为 border-radius: 14px（四角一致）。

**验证**: 样式表实测三处均 14px；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第七十七批）

### 圆角再统一：邀请按钮=随机5人；提问框=发言气泡
**背景**: 用户要求「邀请一位大师」(10px) 与「随机5人」(6px) 圆角统一；提问输入框圆角与大师回答区一致。

**实现** (page.css)：invite-entry 10→6px（归入按钮档，与 mini-btn 一致）；question-input 6→14px（与 speech-content 一致）。

**验证**: 浏览器实测 invite-entry=mini-btn=6px、question-input=speech-content=14px；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第七十八批）

### 风格下拉选项折行修复
**背景**: 用户反馈下拉选项选中时折行。

**实现** (page.css)：.style-dropdown-menu 改 width:max-content + max-width 380px（面板随内容变宽不再挤压）；option/label/hint 加 white-space:nowrap 单行，hint 超长省略号。

**验证**: 浏览器实测三选项均单行（高 33px），面板宽 179px 贴合内容；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第七十九批）

### 群聊/单聊 tab 与风格行右缘对齐
**背景**: 用户要求拉宽 tab 按钮，使单聊按钮右边距与下方风格下拉右边距对齐（原差 13px）。

**实现** (page.css)：.chat-mode-switch 与 .group-style 统一 width:200px；.chat-mode-btn 改 flex:1 均分（去掉 min-width 92）；.style-dropdown 改 flex:1 填充（去 max-width）。

**验证**: 浏览器实测单聊按钮右缘=风格下拉右缘=524px（间隙0），两行均 200px；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第八十批）

### 风格按钮默认内容显示不全修复
**背景**: 用户反馈风格按钮默认（辩论）显示不全（提示文字被省略号截断）。

**原因**: 200px 行宽下按钮仅 165px，完整内容需 ~170px。

**实现** (page.css)：chat-mode-switch 与 group-style 宽 200→220px；风格下拉按钮 185px，完整显示「辩论 · 真实互怼 · 针锋相对」。

**验证**: 浏览器实测 hintOverflow=false（完整显示）、右缘对齐保持（间隙0）；impeccable detect 0 告警；干净构建通过。

## 2026-08-09（第八十一批）

### 邀请大师弹窗移除「补充说明（可选）」
**背景**: 用户要求删除补充说明输入框（此前已删真实语录），弹窗只剩名字输入。

**实现** (page.js)：删除 inviteHint state/请求字段/重置/依赖引用 与 label+textarea；后端本就对缺失 hint 容错，无需改。

**验证**: 浏览器实测弹窗仅剩「人物名字/昵称」1 个输入框、0 textarea；impeccable detect 0 告警；干净构建通过。

## 模板（新增记录时使用）

```markdown
## YYYY-MM-DD

### 标题
**背景**: 为什么要做这件事

**决策**: 做了什么决定

**实现**: 具体怎么做的

**影响**: 对项目有什么影响

**待办**: 还有什么要做的
```

## 2026-08-09（第八十二批）

### 邀请大师：快捷选择知名人物
**背景**: 用户要求把「公开资料多/发言多/知名度高」的国内投资人物做成名单，封装进邀请大师模块，提供快捷点选，省去手打名字。

**决策**: 新建 src/data/quickPicks.js，按身份分 5 组共 28 人（公募基金经理/私募大佬/游资短线高手/知乎自媒体大V/财经KOL评论员）；弹窗表单输入框下方加「或从知名人物中快捷选择」区，点击人物 chip = 自动填名 + 立即触发 handleInvite(name) 开始构建。刻意不收徐翔等有法律污点人物；寒武纪的鳄鱼（已退乎）保留，hint 标注「已退乎」。

**实现**:
- src/data/quickPicks.js：QUICK_PICK_GROUPS = [{id, label, people:[{name, hint}]}]
- src/app/page.js：import quickPicks；handleInvite 支持 (nameOverride) 参数（点选时直接传入，避免 setState 异步导致取不到新值）；弹窗 form 阶段插入 .invite-quick 区块
- src/app/page.css：.invite-quick 分组布局 + 圆角 6px chip（沿用小控件圆角体系），hover 金色描边+底色；禁用态降透明

**验证**: playwright 实测——打开弹窗快捷区 5 组齐全；点击「张坤」→ 自动填名并进入 ①检索→②提炼→③构建 流程 → 生成「中国价值投资领军人物」档案卡（检索到百度百科/天天基金等真实资料）；亮/暗主题下弹窗白底深字、文字行分布正常；impeccable detect 0 告警。

**待办**: 名单可继续扩充；如需给人物加固定头像/更细的画像种子，后续可升级为「预置知名人物库」而非仅快捷填名。

## 2026-08-09（第八十三批）

### 邀请大师快捷选择：分组排序 + 浮层化 + 预填充
**背景**: 用户反馈三点：①游资、知乎大V 应排前 2 位；②居中弹窗屏效低，改用浮层；③快捷选择不应一点就构建，只做预填充，提交仍由用户手动点。

**决策**:
- 分组顺序改为：游资/短线高手 → 知乎/自媒体大V → 公募 → 私募 → 财经KOL
- 邀请大师从居中 modal 改为**锚定入口按钮的浮层面板**（invite-popover）：fixed 定位在按钮下方、maxHeight 动态适配视口不超出底部、透明 backdrop 点击外部关闭、背景页面保持可见（屏效提升）；窄屏贴边全宽
- 快捷人选点击 = 只填名字 + 聚焦输入框 + chip 高亮（.on），不再自动调 handleInvite；用户点「开始构建」手动提交

**实现**:
- src/data/quickPicks.js：QUICK_PICK_GROUPS 顺序重排
- src/app/page.js：新增 invitePos/inviteBtnRef/inviteInputRef + updateInvitePos（滚动/缩放跟随）；弹窗结构 modal-overlay→backdrop+popover；快捷 chip onClick 仅 setInviteName+focus；handleInvite 的 nameOverride 加 typeof 防御；按钮 onClick 包箭头函数（避免 React 把 event 当 nameOverride 传入导致 .trim 报错——这是本批发现并修复的 bug）
- src/app/page.css：.invite-backdrop/.invite-popover（含入场动画、动态 maxHeight）、暗色变量覆盖扩展到 popover（白底深字）、窄屏贴边、chip 选中态

**验证**: playwright 实测——预填后按钮从 disabled→可用；点开始构建进入①检索→②提炼→③构建→档案卡→确认加入全流程；暗色主题下 popover 白底 rgb(255,254,249)/深字、页面背景深色可见；像素采样浮层白底 93%、浮层下方仍是页面背景（非全屏遮罩）；impeccable 0 告警。

**待办**: 无新增；此前待办不变（推送部署、线上验证行情注入）。

## 2026-08-09（第八十四批）

### 邀请大师改为抽屉式侧边面板（用户明确指定形态）
**背景**: 上一批把邀请弹窗改成了"锚定按钮的浮层面板"，用户反馈"这还是弹窗，浮层不是这种的"，随后明确"我要的是抽屉式的侧边面板那种"。

**决策**: 完全按用户指定形态——右侧滑入的抽屉（drawer）：
- 固定 right:0、全高 100dvh、宽 min(480px, 100vw)，从右侧滑入动画
- 半透明遮罩 rgba(10,9,7,0.45)：背景可见但变暗，点击遮罩关闭（标准抽屉交互）
- 移除上一批的锚定定位逻辑（invitePos/inviteBtnRef/updateInvitePos/滚动跟随）
- 头部 sticky 防滚动时标题跑掉；窄屏抽屉全宽
- 快捷选择预填 + 手动提交的行为保持不变

**实现**: page.js 移除 invitePos/updateInvitePos 及按钮 ref；JSX modal-overlay→invite-drawer-backdrop+invite-drawer；page.css 新增抽屉样式与入场动画，暗色变量覆盖扩展到 .invite-drawer（白底深字），响应式全宽。

**验证**: playwright 实测——抽屉 left=800/right=1280/w=480/h=720（右侧全高）、遮罩 rgba(10,9,7,0.45)、动画 drawer-in；像素采样抽屉白底 87%、左侧背景被压暗、x=800 边界清晰；预填/手动提交/构建阶段/遮罩关闭全部正常；impeccable 0 告警。

**待办**: 无新增；此前待办不变（推送部署、线上验证行情注入）。

## 2026-08-09（第八十五批）

### 邀请抽屉：操作按钮吸底，人物选择区获得更大空间
**背景**: 用户要求「开始构建/取消」按钮吸底（固定底部），给人选区留更大展示空间。

**决策**: 把邀请抽屉改成标准「头部固定 + 内容区滚动 + 底部按钮吸底」布局：
- .invite-drawer 改 flex column + overflow hidden
- 内容包进 .invite-drawer-body（flex:1 + overflow-y auto + min-height:0），可滚动
- 按钮移到 .invite-drawer-footer（flex-shrink:0 + 上边框分隔 + 白底），仅 form/preview/added 阶段渲染（building 阶段隐藏空 footer）
- 去掉 .invite-quick-groups 的 max-height:34vh 内滚限制，改由整个 body 滚动——人物选择区从约 34vh 扩大到近满高

**实现**: page.js 把 form/preview/added 的按钮区从内容中抽出，统一放入 invite-drawer-footer 按 phase 条件渲染；page.css 抽屉改为 flex column 布局，新增 body/footer 样式。

**验证**: playwright 实测——drawer 0~720 全高；body 62~653（591px 可滚，scrollHeight 748>clientH 591）；footer 653~720 吸底；body 滚到底 footer 仍钉 720；form 阶段 footer=[取消,开始构建]、预填后开始构建变金色 rgb(125,95,31) 且底部距抽屉底 16px；building 阶段 footer 隐藏；preview 阶段 footer=[重新构建,确认加入] 吸底 720；impeccable 0 告警。

**待办**: 无新增；此前待办不变（推送部署、线上验证行情注入）。

## 2026-08-09（第八十六批）

### 邀请大师：输入框提示文案弱化 + 28 位人物预置画像（秒出档案卡）
**背景**: 用户两点需求：①「人物名字/昵称」输入框的 placeholder 提示文案色调太显，要弱化；②希望快捷选择里的大V提前预置，用户构建时速度很快。

**决策**:
- placeholder 只弱化邀请输入框（不随提问区/追问区）：亮色 #4a463f→#a8a295（暖灰），暗色 #b4b0c4→#c6c0b4；用后定义覆盖拆出 invite-input 专属规则
- 新建 src/data/presetMasters.js：28 位快捷人物全部预置成完整画像（字段与 virtual-master 返回一致，source:'preset'），覆盖游资5/知乎7/公募6/私募7/KOL3
- handleInvite 命中预置 → 本地秒出档案卡（跳过全网搜索+LLM 生成），sources 显示"预置画像（基于公开资料整理…）"
- chip 上加「⚡即选」金色小徽标提示预置
- prompts.js masterProfileLine 支持 source==='preset' 也带风格示范（styleSample 入对话）

**实现**: presetMasters.js 新建（28 人画像）；page.js import + chip 徽标 + handleInvite 预置短路；page.css placeholder 覆盖 + .iqc-preset 徽标样式；prompts.js source 判断放宽。

**验证**: playwright 实测——chip 均带⚡即选；点炒股养家→开始构建 1 秒内直达档案卡（无 building 等待，金句/来源正确）；确认加入后进成员列表；非预置（段永平）仍走在线①检索→②提炼→③构建；亮色 placeholder rgb(168,162,149)/暗色 rgb(198,192,180)，提问区保持原色；impeccable 0 告警。

**待办**: 预置画像基于公开资料整理，如需更精准可点「重新构建」在线生成；后续可按需扩充更多预置人物。

## 2026-08-09（第八十七批）

### 构建配方（B方案）试点：寒武纪的鳄鱼
**背景**: 与用户讨论后确认分层方案（预置JSON底座 + 配方中间层 + 通用流水线兜底），用户同意先用"最难构建"的人物（寒武纪的鳄鱼）试点 B 配方。

**决策**: 新建 src/data/recipes.js 配方库。命中配方时构建接口走定制流程：
- 多关键词检索（queries）：不只搜昵称，还搜「退乎/删号」「周期股」「网友评价」等
- 噪音过滤（noise）：排除同名"中科寒武纪"公司行情/财报、字典、地质学内容
- 相关性排序：标题/摘要含完整昵称的排最前（防同名抢占）
- 人工校准背景（hint）：作为最高可信度上下文喂给模型，明示"此人已退乎、资料以网友讨论为主、勿与芯片公司混淆"

**实现**: recipes.js 新建；virtual-master route.js——searchWeb 支持 queries+noise+相关性排序，POST 按名字查配方，corpus 注入 hint（LLM 简报兜底也带上）；page.js——handleInvite 加 forceOnline 参数，「↺ 重新构建」强制走在线（修复预置短路 bug：原来预置人物点重新构建会被前端秒出拦截，根本到不了配方）。

**验证**: 多次端到端 curl——画像稳定识别"知乎大V/周期股/有色资源/2026年5月删号退乎"，风格示范还原口头禅"哥几个，别急"；噪音过滤+相关性排序后来源以真实知乎讨论帖为主（"如何评价…删号退乎""说下寒武纪的鳄鱼的投资思想"），公司/字典/地质噪音被滤除；浏览器实测预置秒出→重新构建强制走①检索→②提炼→③构建→新档案卡落地；impeccable 0 告警。

**待办**: 配方库可继续扩（后续可给其他易错人物如 Dang大/DeepVan 配）；搜索源稳定性受 bing/百度 返回质量波动影响（偶发只拿到 1-2 条来源），可考虑后续加第三引擎或失败重试。

## 2026-08-09（第八十八批）

### 配方构建性能优化：并行搜索 + 搜狗第三引擎 + 噪音v3
**背景**: 跑鳄鱼配方画像时暴露两个问题：①多关键词串行搜索（4词×2引擎=8请求）导致构建 45~99 秒、偶发超时；②搜索结果质量波动，偶发只拿到"韩寒/字典/影视剧"噪音，画像质量仍稳但来源列表难看。

**决策**:
- searchWeb 改为 Promise.all 并行（所有 query×引擎同时发起），构建耗时降到 10~16 秒
- 抓正文改为并行：前 4 篇候选同时抓，取最先成功的 2 篇
- 新增搜狗（sogou）第三搜索引擎 + parseSogou 解析器，提高命中率
- 噪音 v3：recipes.js 的 noise 正则补充 MLU/股东/投资机构/动物/签约/退文/中芯/零售/影视等词（过滤"寒武纪"公司、古生物、电视剧《寒武纪》内容）

**实现**: virtual-master route.js——searchWeb 并行化+三引擎+相关性排序；recipes.js noise 强化。

**验证**: 正则单测——公司/影视/字典/地质噪音全部 FILTERED，人物相关帖 keep；端到端 curl 一次成功——画像稳定（称号"周期猎手"、金句"周期不是用来预测的，是用来应对的"、风格示范高度贴合周期股老炮"资本开支→库存→价格信号"推演），来源 #1 为知乎真实讨论帖；浏览器实测构建无超时；impeccable 0 告警。

**待办**: 搜索源仍偶发混入影视/公司噪音（相关性排序已把人物帖顶到 #1），后续可给特定 query 加站内限定（如 site:zhihu.com 之外的转载站）或对 sources 做二次过滤展示。

## 2026-08-09（第八十九批）

### 构建方法现状与反爬调研结论（用户要求记录，后续再优化）
**背景**: 用户反馈鳄鱼画像风格仍有偏差，追问"能否让 AI 绕过反爬抓正文"。本批对全部免费绕过路径做了实测，并确认后续优化方向。用户拍板：付费方案与用户提供资料都排除，当前方法先记录留档。

**当前构建方法（三层）**:
1. 预置 JSON（presetMasters.js，28人）：本地秒出档案卡，0 token，覆盖高频人物
2. 配方在线构建（recipes.js + virtual-master）：命中配方走定制多关键词检索（含 site: 站内限定、反向验证词、年份拆分、噪音过滤、相关性排序、人工校准 hint），搜索+抓正文已并行化（10~16s）
3. 通用流水线兜底：未命中配方的陌生人物走默认"搜索→简报→建模"

**反爬实测结论（2026-08-09，当前网络环境）**:
- 直接 HTTP 抓知乎：403 + JS 加密签名（zh-zse-ck）❌
- 无头浏览器渲染知乎：40362 风控（要求登录/摇一摇）❌
- jina reader 渲染代理：HTTP 000 连不上 ❌
- Bing 搜索/快照：302 循环 / 连接重置 / 网络挂起 ❌
- 百度：200 但对该人物无索引（只返回古生物"寒武纪"）❌
- 搜狗：弹验证码 ❌；360：空结果 ❌；GitHub API：无相关仓库 ❌
- **根因**：人物已退乎原文消失 + 知乎/雪球主动对抗机器 + 当前网络对国外搜索引擎不稳定，三层叠加

**关键事实**：v2 构建曾成功（称号"周期价值守望者"、挖到真名"陈泽鑫"、央企/省国资委选股三原则），靠的是**搜索引擎恰好返回的知乎/雪球标题+摘要**，说明"摘要路径"可行但运气成分大、不稳定。

**已讨论/未落地的优化思路**:
- 多次采样构建：重新构建自动跑 2~3 次，合并去重摘要再喂模型（免费，+10~30s）
- 已知线索反查：把 v2 挖到的确切标题（如「寒武纪的鳄鱼：一位中国式价值投资者的思想体系」）当精确搜索词反查
- 提示词升级：借鉴"舆情研究总监"思路——素材分层（本人原话 vs 他人评价）、原话带引号引用、信源分层解构（粉丝/路人/黑粉/同行）、时间线矛盾标注、不脑补（personaPrompt 已部分升级，输出格式不变）
- 稳定优先：抓不到就少用几条，宁朴素不脑补
- 付费方案（博查/Tavily 等搜索 API）与用户提供资料，**用户明确排除**

**待办（下次优化）**: ①多次采样+已知线索反查落地；②配方库扩充（Dang大/DeepVan 等半匿名人物）；③搜索源稳定性（网络环境改善后再验证 Bing/jina）；④鳄鱼画像最终校准需用户确认"哪些细节像/不像"。

## 2026-08-09（第九十批）

### 风格下拉箭头强化：金色圆底 + SVG 白色箭头
**背景**: 用户反馈风格选择的下拉箭头太弱（原来用纯文本 ▾，10px + 弱灰），看不出可以下拉。

**决策**: 改成"金色圆形底 + 白色箭头"的明显下拉指示器，贴合项目金色 accent 风格：
- 20×20 圆形，accent-dim 半透明金底 + accent 金色箭头（常态）
- hover：实心金底 + 白色箭头（明显可点）
- 展开：箭头旋转 180°
- 用 SVG polyline 替代文本字符，粗细可控、不受字体影响

**实现**: page.js caret 由 `▾` 文本改为 inline SVG；page.css .style-dropdown-caret 重写（圆形底、flex 居中、transition），hover 态加深。

**验证**: playwright 实测——常态 20×20 金底金箭头；真实鼠标 hover 后背景变实心 rgb(125,95,31)、箭头变白；展开态菜单打开且箭头 rotate 180°（matrix(-1,0,0,-1,0,0)）；像素采样确认中心白色笔画+四周金色圆底；impeccable 0 告警。

**待办**: 无新增；此前待办不变（构建方法优化、推送部署等）。

## 2026-08-09（第九十一批）

### 风格下拉箭头：回退金色圆底，恢复文本 ▾ 仅放大
**背景**: 用户反馈上一批做的"金色圆底+SVG白箭头"太丑，要求恢复原来的下拉 icon，只放大即可。

**决策**: 回退金色圆底方案，恢复原文本字符 ▾，字号 10px→16px（仍保留展开旋转），颜色保持原 text-muted 弱灰。

**实现**: page.js caret 恢复为 `▾` 文本；page.css 删除金色圆底样式，改回 `font-size:16px; line-height:1`。

**验证**: playwright 实测——▾ 16px、text-muted、无 SVG、展开旋转 180° 正常；impeccable 0 告警。

**待办**: 无新增。

## 2026-08-09（第九十二批）

### 群聊/单聊切换 + 风格下拉：移入提问输入框左下角作为辅助选项
**背景**: 用户反馈「群聊/单聊」「风格切换」堆在输入框上方一行，页面显得碎、缺乏一体化感，希望作为辅助选项放在输入框左下角。

**决策**: 把模式切换、风格下拉（及单聊对象提示）从提问卡输入框上方移入 question-footer 左下角，与右下角「召集智囊团」主按钮分列两端：
- 输入框上方只留卡片标题「您的投资问题」，清空控件
- footer 改为 space-between：左 .question-aux（群聊/单聊紧凑按钮 + 群聊时风格下拉 / 单聊时对象胶囊），右 btn-submit
- 控件紧凑化：模式按钮 padding 11px→6px、字号 13→12；风格下拉去掉「风格」label 与 220px 整行约束；单聊对象从整行虚线框改为 999px 胶囊（头像 22px）

**实现**: page.js 移动结构；page.css .question-footer 两端布局 + .question-aux、模式/风格/单聊对象紧凑样式。

**验证**: playwright 实测——辅助区 y261 位于输入框底部 y244 之下（左下角）、按钮 x1125 在右侧；像素采样辅助区/按钮区金色均存在、输入框上方无多余控件；暗色主题 active 按钮金色底可读；单聊模式胶囊提示正常；impeccable 0 告警。

**待办**: 无新增。

## 2026-08-09（第九十三批）

### 输入框透明 + 群聊/单聊改Switch + 风格加"讨论风格"文案
**背景**: 用户三点要求：①输入框颜色不要白/米白，用透明；②群聊/单聊从 tab 切换改为 Switch 开关；③风格处带文案"讨论风格"。

**决策**:
- question-input 背景改 transparent（暗色本就透明，亮色原为 #faf8f3 米白 → 统一透明，靠边框区分）
- 群聊/单聊 tab 改为 Switch 开关：左"群聊"文字 + 中间 switch（38×21 胶囊 + 15px 圆thumb）+ 右"单聊"；aria-checked 控 thumb 位移（2px→19px）与金色；当前模式文字金色高亮
- 风格下拉前加回 label「讨论风格」

**实现**: page.js question-aux 内 chat-mode-switch/btn 替换为 chat-switch-wrap/cs-label/chat-switch/chat-switch-thumb，group-style 加 style-label；page.css 对应新增 switch 样式、输入框 background:transparent、暗色规则 .chat-mode-btn→.chat-switch。

**验证**: playwright 实测——初始群聊 thumb 左 2px 灰；点开关切单聊 thumb 右 19px 金色、单聊文字高亮、solo-target 显示；切回群聊「讨论风格」在、thumb 回位；暗色下 switch/输入框均 transparent 靠边框区分；像素采样暗色输入框区域 (28,26,22) 与背景一致（非白）；impeccable 0 告警。

**待办**: 无新增。

## 2026-08-09（第九十四批）

### 输入框可见性微调 + 删除「讨论风格」文案
**背景**: 用户反馈上一批全透明后输入框"看不出来了"，要求清晰一点；同时删掉「讨论风格」文案。

**决策**:
- 输入框从全透明改为柔和半透明浅底：亮色 rgba(255,255,255,0.5)（透出背景纹理、非死白）、暗色 rgba(255,255,255,0.045)（微亮，与卡片背景区分），边框由 border-subtle 提升为 var(--border)（更实）
- 删除 group-style 里的「讨论风格」label（及对应 CSS）

**实现**: page.css question-input 背景/边框调整、暗色覆盖规则由 transparent 改为 rgba 微亮、清理 style-label 规则；page.js 删除 style-label 节点。

**验证**: playwright 实测——亮色 inputBg rgba(255,255,255,0.5)/边框 rgb(212,207,196)、暗色 rgba(255,255,255,0.043)/边框 rgb(58,54,45)；像素采样暗色输入框内部 (45,42,38) 明显亮于卡片 (27,24,19)（清晰可辨）；styleLabel 已消失；impeccable 0 告警。

**待办**: 无新增。

## 2026-08-09（第九十五批）

### 删除辩论/探讨/教学模式选择，固定辩论模式
**背景**: 用户要求"辩论、探讨、教学这几个模式直接删掉，默认就是辩论模式"——彻底移除风格切换，不再提供选择。

**决策**:
- 删除 UI 上的风格下拉（StyleDropdown 组件、group-style 容器、样式）
- 删除 page.js 的 mode state、MODES import、所有 prompt 调用的 mode 参数
- prompts.js 删除 MODES 导出与 explore/teach 分支，固定辩论基调（MODE_RULES + 各 prompt 内联辩论文案）
- 侧栏提示文案"选一种风格"→"开启辩论"（中英双语）
- buildChatPrompt 单聊也去掉 mode 分支

**实现**: page.js（删组件/state/import/调用参数/JSX）；prompts.js（删 MODES、explore/teach，固定 debate）；page.css（删 style-dropdown/group-style 样式）；i18n messages 文案更新。

**验证**: node 直接调用全部 6 个 prompt 函数正常（固定辩论基调）；浏览器实测——风格下拉与 group-style 容器已消失、辅助区只剩群聊/单聊 switch、文案"开启辩论"生效；全仓 grep 无 MODES/StyleDropdown 残留（仅 DEEPSEEK_MODEL 环境变量无关）；impeccable 0 告警。

**待办**: 无新增。

## 2026-08-09（第九十六批）

### 单聊辅助胶囊移除 + 邀请浮层去「⚡即选」+ 海报折行修复与页脚删除
**背景**: 用户三点：①单聊模式下旁边不需要姓名头像；②邀请浮层快捷人选不要"即选"字样（信息冗余）；③海报还有折行，底部网址+风险说明可删。

**决策**:
- 删除 question-aux 里的 solo-target 胶囊（头像+姓名/提示），单聊辅助区只剩群聊/单聊 switch
- 删除邀请 chip 的「⚡即选」徽标（JSX + CSS）
- 海报：删除底部页脚「yieldglide.com · 日期 · 仅供研究参考，不构成投资建议」
- 海报折行根因修复：正文测量用常规字体 `400 26px`，但绘制 drawRichLine 数字用粗体 `700 26px`，粗体更宽导致实际绘制超出测量宽度→含数字的行溢出卡片框线/折行错乱。修复：wrapLines 支持富文本感知测宽（opts.boldDigits/boldFont，数字 token 用粗体测），contentLines 测量传入与绘制一致的字体
- 顺带健壮性：wrapLines 英文单词（含 / . - %）聚成原子 token 不拆行；新行首空白/标点清理

**实现**: page.js（删 solo-target 块、iqc-preset 徽标）；page.css（删 iqc-preset 样式）；poster.js（删页脚、wrapLines 富文本测宽+英文聚合+行首清理、measureLines 透传 opts、contentLines 传入 boldDigits）。

**验证**: playwright 实测——单聊辅助区只剩 switch；邀请 chip 无「⚡即选」；海报像素分析：卡片区 133 文字行最右 x=962 < 卡片右缘 995，无一行超出（修复前含数字行会超出）；左右边缘 0 文字侵入；底部 1500-1600 无页脚文字；二维码说明保留；impeccable 0 告警。

**待办**: 无新增；此前待办不变。

## 2026-08-09（第九十七批）

### 移除「查看大师主页」功能
**背景**: 用户要求把查看大师主页功能移除掉（此前该入口点击会 404，属于废弃功能）。

**决策**: 彻底移除整个大师主页功能：
- 删除 MasterProfileModal 里非自定义大师的「查看大师主页 →」Link 及 Link import；操作区改为仅自定义大师显示「从智囊团移除」
- 删除整个 /masters 路由（列表页 + [id] 详情页 + masters.css）
- sitemap 简化为仅首页
- 删除 page.css 的 profile-page-link 样式
- 保留 URL 查询参数 ?masters=id（独立选人功能，非主页路由）

**验证**: 浏览器实测——大师详情弹窗只剩「与 TA 单聊」按钮、无主页链接；/masters 返回 404；impeccable 0 告警。

**待办**: 无新增。

## 2026-08-09（第九十八批）

### 整体代码 Review（提交前检查）
**背景**: 用户要求整体 review 代码质量与改进点，确认没问题后更新 memory（过几天要提交代码）。

**Review 结论（代码质量良好）**:
- 32 位预置大师数据完整（id 唯一、核心字段齐全、都有头像）；quickPicks 28 人与 presetMasters 28 人一一对应
- 数据层 marketData.js（828 行）健壮：东财+Yahoo 双源容错、TTL 缓存（失败负缓存 60s）、业绩预告+机构一致预期、超时控制；实测 /api/context 返回宁德时代快照正常
- API 路由统一：/api/chat 带 60s 超时+重试、错误友好化；robots disallow /api
- 无 TODO/FIXME/console.log 残留；impeccable 全量 0 告警
- 主题/语言/聊天方式/讨论状态均本地持久化；SSR 与首帧一致（layout.js 内联脚本防闪烁）

**修复项（部署前必须）**:
- ❌→✅ 旧项目域名 yieldglide.com 残留：vercel.json 的 www→根域重定向已删除（本项目域名未定，重定向会指向错误站点）；poster.js getSiteUrl 兜底域名改为 think-tank.example.com（与 sitemap/layout 占位符一致）
- ⚠️ 部署前待办（未改，需用户操作）：.env.local 的 NEXT_PUBLIC_SITE_URL 仍是 your-domain.com 占位符，部署时必须改为真实域名（影响海报二维码、SEO canonical、sitemap、robots）

**未提交的旧残留（不处理）**: memory/project.md 是旧项目 YieldGlide 的残留文档（域名/架构过时），已忽略不提交；根目录 头像/、public/头像/ 为本地素材目录（git 未跟踪），prebuild 脚本 sync-avatars.mjs 从 public/头像 同步到 public/avatars（已跟踪）

**待办**: ①部署时改 NEXT_PUBLIC_SITE_URL 真实域名 ②推送 101 个本地领先提交到 origin ③线上验证行情注入（东财国内直连/Yahoo 美股港股）

## 2026-08-09（第九十九批）

### 输入框底色再弱化一档
**背景**: 用户反馈输入框底色还是偏强，要求再弱一点。

**决策**: 亮色半透明白 0.5→0.28，暗色微亮 0.045→0.03（保留边框区分，避免回到"看不见输入框"的老问题）。

**实现**: page.css .question-input 与暗色覆盖规则透明度下调。

**验证**: 浏览器实测亮色 rgba(255,255,255,0.28)、暗色 rgba(255,255,255,0.03)；impeccable 0 告警。

**待办**: 无新增。

## 2026-08-09（第一百批）

### 修复 favicon 模糊：ico 升级为多尺寸 + 图标声明优化
**背景**: 用户反馈网页 logo（favicon）发糊。

**原因**: 旧 public/favicon.ico 只含单张 16×16 图，高 DPI 屏幕（Retina/高分屏）放大显示必然模糊；favicon.png（180×180）清晰但浏览器默认优先用 .ico。

**决策**:
- 用 favicon.png（RGBA 有效）重新生成 favicon.ico，内含 16/32/48 三尺寸
- layout.js 图标声明加 sizes 属性（ico 48×48、png 180×180）并新增 apple-touch-icon（移动端主屏图标用 png）

**验证**: ICO 内部 3 张图（16/32/48）；页面 link 声明生效（icon 48×48、png 180×180、apple-touch-icon）；favicon.ico/png HTTP 200；impeccable 0 告警。

**待办**: 无新增。

## 2026-08-09（第一百零一批）

### 背景壁纸替换为「查理和芒格吵架」，旧图保留
**背景**: 用户提供新背景图（查理和芒格吵架.jpeg，2560×1440），要求放入素材库并替换网站背景壁纸，原图保留以便换回。

**决策**: 复制原图为 public/bg-argue.jpg（152KB，体积合理），page.js 背景引用 /bg-debate.png → /bg-argue.jpg；旧图 public/bg-debate.png 保留不删。

**验证**: 浏览器实测新背景 2560×1440 加载成功、滤镜（grayscale+sepia+blur 0.4px）与 opacity 0.22 正常。

**待办**: 后续如需换回，把 page.js 的 /bg-argue.jpg 改回 /bg-debate.png 即可。

## 2026-08-11（第一百零二批）

### 移植 UZI-Skill 深度分析能力（借鉴 wbh604/UZI-Skill 开源项目）
**背景**: 用户希望借用 UZI-Skill（66 评委股票深度分析开源项目）补全「大师吵股」的股票分析能力。它无法直接跑在 Vercel serverless（Python + 多轮 agent 工作流），故移植其数据维度与机构方法到现有 Next.js 数据层。

**新增 `src/app/api/chat/uziSkills.js`（约 1000 行，纯 Node + 免费公开接口）**:
- 五年财务历史（东财 MAINFINADATA，含营收/净利/ROE/毛利率/现金流净额/总股本/ROIC）
- PE/PB 近 5 年估值分位（K线年度收盘 × 年报 EPS/BPS 自算）
- K线技术指标（MA/RSI/MACD/KDJ/60日涨幅/波动率/回撤/放量；美股港股 Yahoo 优先、东财兜底）
- 龙虎榜（近 45 日，游资/机构席位识别）
- 研报评级（reportapi.eastmoney.com，近 12 月评级分布 + 平均预测 EPS）
- 6 平台社交热榜命中（微博/知乎/百度/抖音/头条/B站，单平台失败隔离）
- 杀猪盘量化扫描（K线异常/基本面热度脱节/跨平台联动，UZI 8 信号降级版）
- DCF 估值（移植 fin_models.py：WACC 6.96%、两段 5+5 年、永续 g=2.5%、安全边际）
- 同行对标（行情 f127 行业板块 → suggest 解析 BK 代码 → 同板块市值 Top8 可比）

**接入点**:
- `marketData.js`: 行情加 f127 行业板块字段；导出 getYahoo/withTimeout；美股 Yahoo 合并 freeCashflow/shares；ST 股防误判（"ST合力泰"不再误解析出美股 Sensata）
- `quoteContext.js`: 主快照后附加「深度分析快照」（最多 2 家公司并行，10s 预算，失败只缺该项）
- `prompts.js`: 大师发言需点明命中的数据点（估值分位/DCF/龙虎榜/杀猪盘等）；裁决 JSON 新增 valuationNote + trapWarning 字段（前端只读旧字段，兼容）

**验证**: /api/context 实测茅台/中际旭创/ST合力泰/英伟达 均正常（估值分位、DCF、龙虎榜、研报、同行对标、杀猪盘扫描齐全）；/api/chat 实测 DeepSeek 引用深度数据作答；生产构建通过。

**已知限制**:
- 北向资金个股持仓明细 2024-08 起交易所停发，整体净买入接口也返回空 → 该维度自动降级不展示
- 社交热榜部分平台（微博等）在海外服务器可能 403，单平台失败不影响其他
- 杀猪盘为量化信号扫描（8 信号降级版），非结论；DCF 为简化模型（净债桥缺失时 EV≈股权价值）
- 美股/港股深度维度较轻：K线/DCF/热榜有，财务历史/龙虎榜/研报为 A 股专属

## 2026-08-11（第一百零三批）

### 新增产品需求文档 PRD.md
**背景**: 用户希望有一份"像产品需求文档"的文档，记录目前实现的各种业务逻辑，方便翻阅追溯（也便于向潜在收购方介绍实现逻辑）。

**产出**: `memory/PRD.md`（318 行，中文）。内容覆盖：
- 产品概述与功能清单（群聊辩论/单聊深聊/追问/虚拟大师）
- 一次提问的完整链路流程图
- 问题解析流水线（LLM 提取→词典→英文代码→启发式→东财解析；ST 防误判）
- 数据查询层（东财/Yahoo 双源、缓存超时、字段映射）
- 深度分析引擎 9 大维度明细 + 杀猪盘信号阈值 + DCF 参数表
- 表达层风格控制（辩论基调/大师画像/各场景提示词/裁决结构/反幻觉约束）
- 快照组装规则、已知限制与降级策略、文件地图、关键常量阈值表

**说明**: 文档已写入 memory/PRD.md，与 architecture.md、log.md 同目录；若需随代码提交可在下次提交时一起 `git add memory/PRD.md`。

## 2026-08-11（第一百零四批）

### 长期约定：规则/能力更新必须同步 PRD.md
**用户要求**: 以后有规则、能力的提升，记得更新文档（memory/PRD.md）。
**约定（长期有效）**: 任何涉及业务规则、分析能力、提示词、数据源、阈值的改动，除按惯例更新本 log.md 外，**必须同步更新 memory/PRD.md** 的对应章节（尤其是 §6 深度分析引擎、§7 风格控制、§10 已知限制、§12 常量阈值表），保持文档与代码一致，便于翻阅追溯与交接。

## 2026-08-11（第一百零五批）

### 新增「小白解释」功能
**背景**: 用户要求在大师对话旁增加会话解释入口，文案「看不懂？小白点这里看解释」，点击弹出浮层，用大白话解释专业术语与大师思路。
**实现**:
- `prompts.js` 新增 `buildExplainPrompt`（术语翻译 + 核心思路，250-350 字，大白话）
- `page.js`：每条大师发言（含流式打完）下方新增解释按钮；点击打开浮层（复用 modal-overlay），调 `/api/chat`（不带快照）生成解释；同一条发言结果缓存，重复点击不重复调用；支持 Escape/点击遮罩关闭
- `page.css`：`.explain-btn`（虚线幽灵按钮）+ `.explain-modal` 浮层样式（头像/原话/解释区）
- `i18n/messages.js`：zh/en 文案（explainBtn/explainTitle/explainLoading/explainError/explainClose/explainSpeech）
**验证**: 页面编译通过；模拟调用解释接口，输出含「专业术语翻译（护城河/ROE/PE/估值分位/DCF/安全边际）+ 大师核心思路（买水果比喻）」的合格结果。
**文档**: 已同步更新 memory/PRD.md（§2 功能清单、§7.4 小白解释、§11 文件地图）。

## 2026-08-11（第一百零六批）

### 修复：小白解释 Markdown 星号裸显
**背景**: 用户反馈解释浮层直接显示 ** 星号，未按 Markdown 渲染。
**原因**: AI 生成的是 Markdown（**加粗**、- 列表），但浮层按纯文本 `<p>` 显示。
**修复（双保险）**:
- `prompts.js` buildExplainPrompt 增加第 6 条要求：禁用 Markdown 标记，术语用「1. 2. 3.」编号或「·」分隔（实测输出已为纯文本）
- `page.js` 新增 `inlineRich`/`renderExplainText` 轻量渲染：**加粗**→strong、- 列表→ul、编号行→段落、***→** 归一化；解释浮层改用渲染函数
- `page.css` 新增 .explain-list 样式
**验证**: 渲染解析逻辑单测通过（含 ***、** 混合、列表、空行）；新提示词实测输出无星号。
**文档**: 已同步更新 memory/PRD.md §7.4。

## 2026-08-11（第一百零七批）

### 优化：解释按钮位置 + 弹窗改右侧抽屉
**用户反馈**: ① 解释按钮想放在 💡 总结同一行的右下角；② 小白解释由弹窗改为侧边抽屉。
**实现**:
- `page.js`：两条渲染路径（旧/流式）的 explain-btn 从发言下方移入 `.speech-key` 行内（flex 布局，💡 左、按钮右，右下角）；解释展示由 modal-overlay 改为 drawer-overlay + 右侧滑入抽屉（explain-drawer，420px/94vw，含头部头像+标题+关闭、原话、解释正文，可滚动，点遮罩/Esc 关闭）
- `page.css`：.speech-key 改 flex space-between；.explain-btn 去上边距、nowrap、右侧；新增 .drawer-overlay/.explain-drawer/.explain-drawer-head/.explain-drawer-body/@keyframes drawer-in；移动端 94vw
**验证**: 页面编译通过。
**文档**: 已同步更新 memory/PRD.md §7.4。

## 2026-08-11（第一百零八批）

### 优化：小白解释抽屉加宽 + 排版透气
**用户反馈**: 抽屉内容太密、太窄。
**实现**（page.css）:
- 抽屉宽度 420px → 560px（移动端仍 94vw）
- 头/体留白加大（head 22px 28px、body 22px 28px 30px）
- 正文字号 14.5→15px、行高 1.95→2.0；列表项行高 1.9→2.0、间距 6→10px
- 段落间距 14px、术语/原文卡片 padding 加大、圆角 12px；动画 keyframes 改名 explain-drawer-in 避免与 invite-drawer 冲突
**验证**: 页面编译通过。
**文档**: 已同步更新 memory/PRD.md §7.4。

## 2026-08-11（第一百零九批）

### 优化：解释抽屉布局改为「大师说了啥 + 相关指标」，去掉发言原文
**用户反馈**: 抽屉里不要贴发言原文；把「大师说了啥」放上面，下面贴相关指标。
**实现**:
- `prompts.js` buildExplainPrompt 改为结构化 JSON 输出：`{summary（大师核心思路大白话，200-280字）, metrics（术语/指标通俗解释数组，最多8条）}`
- `page.js`：新增 parseExplain 解析 JSON（失败回退纯文本渲染）；抽屉 body 去掉原文卡片，改为两部分：「大师说了啥」（explainSummaryLabel）+「相关指标」（explainMetricsLabel 列表）；缓存改为存结构化数据
- `page.css`：新增 .explain-section/.explain-summary 分区间距；移除 .explain-original 样式
- `i18n/messages.js`：新增 explainSummaryLabel/explainMetricsLabel
**验证**: 新提示词实测返回合法 JSON（summary + 8 条 metrics），解析通过；页面编译通过。
**文档**: 已同步更新 memory/PRD.md §7.4。

## 2026-08-11（第一百一十批）

### 提速：小白解释改专用流式接口（SSE 边生成边显示）
**背景**: 用户反馈解释加载慢（"正在用大白话解释…"要等 4-5 秒）。
**原因**: 走通用 /api/chat 整段返回，必须等 DeepSeek 全部生成完。
**实现**:
- 新增 `src/app/api/explain/route.js`：专用流式接口（SSE，text/event-stream）。比 /api/chat 轻量：不注入快照、max_tokens 1500、25s 超时、不重试；逐 delta 推送
- `prompts.js` buildExplainPrompt 改为分段标记文本（【大师说了啥】/【相关指标】，指标「· 」开头），流式友好
- `page.js`：openExplain 改为 fetch /api/explain + ReadableStream 逐片读取，首段 delta 到达即隐藏 loading 并边收边渲染；缓存完整文本；修复 explainLoadingRef 未置 true 导致全程 loading 的 bug
- `page.css`：新增 .explain-inline-head（【】标记行渲染为小节标题）
**效果**: 首段内容约 1s 内出现，文字边生成边填充，总等待感知从 ~5s 降到 ~1s
**验证**: /api/explain 实测流式 438 片段、输出含【大师说了啥】+【相关指标】两段；页面编译通过。
**文档**: 已同步更新 memory/PRD.md §7.4。

## 2026-08-11（第一百一十一批）

### 新增：智能选角（随机5人 → 按问题匹配大师）
**背景**: 用户指出随机选人有问题——大师风格限定了回答倾向，短线问题让巴菲特价值派回答不合适；要求把「随机5人」改为按问题匹配最适合的人，最多 5 位。
**实现**:
- 新增 `src/app/api/match-masters/route.js`：把问题 + 大师风格清单发给 DeepSeek，按问题类型（短线/价值/成长/宏观/技术/困境/债券/量化/配置）挑选 1-5 位最合适的大师；返回 JSON {ids}；同一问题 30 分钟缓存；失败返回空（前端回退随机）
- `page.js`：群聊侧栏「🎲 随机5人」→「🎯 智能匹配5人」；smartSelectMasters 先取问题 → 调接口 → 选中匹配的 id；未输入问题或匹配失败时回退随机 5 人；匹配中按钮禁用显示「匹配中…」
- `i18n/messages.js`：新增 membersSmartMatch/membersMatching
- `ui.js` MiniBtn 支持 disabled（含禁用样式）
**验证**: 短线问题 → 利弗莫尔/德鲁肯米勒/泰珀；价值问题 → 巴菲特/芒格/林奇/费雪/马克斯；接口约 1.2s；页面编译通过。
**文档**: 已同步更新 memory/PRD.md（§2 功能清单、§9 前端交互、§11 文件地图）。

## 2026-08-11（第一百一十二批）

### 微调：智能匹配按钮文案与图标
- 去掉"5"字：按钮「智能匹配5人」→「智能匹配」（匹配人数本身是 1-5 不定）
- 图标换回骰子 🎲（匹配中仍显示 ⏳）
- 文档已同步 memory/PRD.md §9。

## 2026-08-11（第一百一十三批）

### 优化：选角改「智能匹配（默认）/ 手动选择」双模式，去掉全选
**用户要求**: ① 智能匹配默认为选中状态，该模式下大师列表不支持勾选；② 去掉全选功能，改为手动选择模式，切换后需手选。
**实现**:
- `page.js`：新增 selectMode（smart 默认 / manual）；侧栏双模式切换（MiniBtn active 高亮）；智能模式下列表锁定（smart-locked 半透明、onClick/键盘禁用）、提供「🎲 重新匹配」按钮；手动模式下只保留「✕ 清空」（删除全选按钮）；go() 提交时若为智能模式自动按问题选角（fetchMatchedIds：2-5 位、不足随机补足、失败回退随机 5 人），结果同步 UI
- `ui.js`：MiniBtn 支持 active 高亮态
- `i18n`：新增 membersManual/membersReMatch/smartModeHint/manualModeHint
- `page.css`：.sidebar-mode/.sidebar-mode-hint/.master-row.smart-locked
**注意**: 中间一次 patch 误把 JSX 反引号写成引号导致编译报错，已修复；dev 编译通过（未跑生产构建以免覆盖正在运行的 .next）。
**文档**: 已同步更新 memory/PRD.md（§2、§9）。

## 2026-08-11（第一百一十四批）

### 调整：去掉「重新匹配」按钮，智能模式每次提问自动选角
**用户澄清**: 智能匹配不需要手动"重新匹配"按钮；每次提问时自动按当次问题匹配最适合的人，人选每次可以不同。
**实现**:
- `page.js`：删除智能模式的「🎲 重新匹配」按钮（smartSelectMasters、matchingMasters 状态一并移除）；智能模式下侧栏无操作按钮，只有模式切换 + 提示；go() 提交时仍每次自动 fetchMatchedIds 按问题选角（人选随问题变化）
- `i18n`：smartModeHint 更新为"每次提问自动匹配最合适的大师（人选随问题变化）"
**验证**: dev 编译通过。
**文档**: 已同步更新 memory/PRD.md §9。

## 2026-08-11（第一百一十五批）

### 微调：清空按钮改小胶囊样式
**用户反馈**: 清空按钮太大。
**实现**: MiniBtn 新增 subtle 变体（.mini-btn-subtle：flex 0 0 auto 不占满整行、padding 4px 12px、字号 10.5px、胶囊圆角、虚线边框、弱化颜色）；手动选择模式的「✕ 清空」改用 subtle。
**验证**: dev 编译通过。

## 2026-08-11（第一百一十六批）

### 微调：清空按钮移到「已选 X / Y」同一行右侧
**实现**: 新增 .sidebar-count-row（flex space-between）；手动选择模式的「✕ 清空」小胶囊按钮从独立操作行移入计数行右侧（智能模式只显示计数）。首次 patch 因锚点不对未生效，用精确锚点重新应用；dev 编译通过。

## 2026-08-11（第一百一十七批）

### 新增免责声明 + 全局字体改无衬线
**用户要求**: ① 增加不构成投资意见的声明；② 页面字体改为无衬线（宋体读起来累），网页标题除外。
**实现**:
- `page.js`/`page.css`/`i18n`：main-layout 后新增页脚 .page-disclaimer「⚠️ 本站内容由 AI 生成，仅供学习交流与娱乐参考，不构成任何投资建议或意见，据此操作风险自负。」（中英文 disclaimer）
- `globals.css`：body 默认字体 --font-serif → --font-sans
- `page.css`：.question-input、.btn-submit 改 --font-sans；.header-title 显式保留 --font-serif（仅标题用衬线）
**验证**: dev 编译通过（GET / 200）。
**文档**: 已同步更新 memory/PRD.md §9。

## 2026-08-11（第一百一十八批）

### 修复：提交时智能选角无反馈的卡顿感 + 增加"正在搜寻大师"提示
**问题**: 智能模式下点「召集智囊团」，先要调 /api/match-masters 选角（1-3s），此步骤发生在 setLoading(true) 之前 → 点击后有一段时间无任何反馈。
**实现**:
- `page.js`：新增 matchingHint 状态；go() 智能匹配前先 setMatchingHint(true)，匹配完成后置 false；提交按钮匹配中禁用，文案变「⟳ 正在搜寻最适合回答您问题的大师…」；问题卡片内新增 .summon-status 状态行（🔍 + 文案 + 呼吸动画）
- `i18n`：新增 summonMatching（中/英）
- `page.css`：.summon-status + summon-pulse 动画
**效果**: 点击后立即出现"正在搜寻最适合回答您问题的大师…"反馈 → 选角完成 → 进入"大师们正在打车"加载 → 辩论开始，全程无空白等待
**验证**: dev 编译通过。

## 2026-08-11（第一百一十九批）

### 微调：智能匹配模式下隐藏大师勾选按钮
**实现**: 智能模式（selectMode==='smart' 且群聊）下，大师列表不再渲染 .master-check 勾选圆圈（列表锁定本就不可勾选，去掉视觉干扰）；手动模式仍正常显示勾选。
**验证**: dev 编译通过。

## 2026-08-11（第一百二十批）

### 微调：智能模式大师列表去掉灰度，仅不可点击
**用户反馈**: 智能模式下列表不要做成灰灰的效果，只是不可点击。
**实现**: .master-row.smart-locked 移除 opacity 0.6 半透明，改为正常外观 + cursor default；hover 不高亮（transparent），提示不可点击但不显得灰暗。
**验证**: dev 编译通过。

## 2026-08-11（第一百二十一批）

### 扩充大师库：按 UZI-Skill 66 人评审团名单补 38 位
**背景**: 用户希望按 UZI-Skill 的 66 位评审团名单扩充大师库，并给不同标签（价值投资/量化等）。
**实现**:
- 新增 `src/data/uziMasters.js`：38 位新大师，每人带 tag/tagEn 标签（成长投资/宏观对冲/做空侦察/技术趋势/中国价值/A股游资/量化投资/科技领袖/AI卡位）
  - B 成长：欧奈尔、安德森、格利、纳瓦尔、格斯特纳、查马斯（6）
  - C 宏观：罗伯逊、查诺斯（2）
  - D 技术：米内尔维尼、达瓦斯、江恩（3）
  - E 中国价值：段永平、张坤、朱少醒、谢治宇、冯柳、邓晓峰、张磊（7）
  - F A股游资（代表 12）：章盟主、赵老哥、炒股养家、佛山无影脚、作手新一、北京炒家、瑞鹤仙、陈小群、孙哥、呼家楼、方新侠、宁波桑田路
  - G 量化：索普、大卫·肖、阿斯尼斯（3）
  - H 科技领袖：黄仁勋、马斯克、奥特曼、塞勒（4）
  - I AI卡位：Serenity（1，注明方法论视角、身份未经审计）
- `masters.js`：BASE_MASTERS(32) + UZI_MASTERS 合并导出 PRESET_MASTERS，总计 70 位，无 id 冲突
- `page.js`：大师列表 .master-style 优先显示 tag 标签（新增大师显示"价值投资/量化投资"等，原有大师仍显示称号）
**验证**: dev 编译通过；智能选角实测：量化问题→asness/simons/thorp/greenblatt/shaw；中国价值问题→zhangkun/duan/buffett/munger/lilu；页面 200。
**说明**: 24 位游资仅收录代表 12 位（拉萨天团/成都帮/苏南帮/鑫多多/股海贼王等未收录），需要可再加。
**文档**: 已同步更新 memory/PRD.md（§2、§11）。

## 2026-08-11（第一百二十二批）

### 新增大师配真实头像（25 位）
**背景**: 用户希望给扩充的 38 位大师配上真实头像；能找到的用真实照片，找不到的保留占位。
**渠道**: 维基百科在本机网络不可达、百度百科 403，改用 cn.bing.com 图片搜索（带人物上下文关键词防认错，如"张坤 易方达 基金经理"）。
**结果**:
- 25 位配到真实照片并处理成方形 JPG 存入 public/avatars/<id>.jpg：欧奈尔/安德森/格利/纳瓦尔/格斯特纳/查马斯/罗伯逊/查诺斯/米内尔维尼/达瓦斯/江恩/段永平/张坤/朱少醒/谢治宇/冯柳/邓晓峰/张磊/索普/大卫·肖/阿斯尼斯/黄仁勋/马斯克/奥特曼/塞勒
- 13 位保留占位头像（匿名游资 12 位 + Serenity，无公开真实照片）
- uziMasters.js 对应 avatar 字段已更新
**注意**: 头像来自公开网页（新浪/搜狐/知乎/CNBC/公司官网等），仅供本地/学习使用；部分来源分辨率偏低（如谢治宇/张磊），列表小尺寸显示无碍。用户如发现某张不对或想换图可随时替换。
**验证**: 25 个文件齐全、首页 200、dev 编译通过。
**文档**: 已同步 memory/PRD.md §11（头像说明）。

## 2026-08-11（第一百二十三批）

### 头像统一深色冷调处理
**用户要求**: ① 占位头像统一深色背景，不要花哨暖色；② 真实照片头像也处理成深色冷色调，保持质感。
**实现**:
- 占位头像：`uziMasters.js` uziAvatar / `masters.js` avatarUrl 的 SVG 改为深蓝灰渐变（#2b3a52→#0e1624）+ 浅色文字，所有占位统一
- 真实照片：安装 Pillow（清华镜像），对所有 55 张（public/头像 源目录 30 张 + public/avatars 新增 25 张）做统一处理：降饱和 0.5 → 红降/蓝增（冷调）→ 压暗 0.78 → 微提对比 → 底部深蓝黑渐变叠层；public/头像 处理后运行 sync-avatars 同步
- 验证：采样图平均 RGB 均深色且蓝>红（如 musk (22,26,34)、duan (61,65,72)）；页面 200、dev 编译通过
**说明**: public/头像 为 git 跟踪源目录，改后可在 git 历史回退；根目录 头像/（未跟踪）保留原始照片备份。
**文档**: 已同步 memory/PRD.md §11。

## 2026-08-11（第一百二十四批）

### 修复：章盟主/炒股养家等占位头像仍显示暖色
**原因**: ① 占位 SVG 用了 `<linearGradient>` + `url(#g)` 引用，部分浏览器在 `<img>` 里解析失败 → MasterAvatar onError 回退成 `master.color` 暖色圆形+首字；② 新大师的 color 字段仍是暖色（紫/红等）。
**修复**:
- `uziMasters.js`/`masters.js` 占位 SVG 改为**纯色深蓝灰 #1c2736** + 浅色文字（去掉渐变/引用，杜绝解析失败）
- 38 位新大师的 `color` 全部统一为深蓝灰冷调（10 个深色系循环：#33415c/#3d4a63/#2f3e57/#42516e/…），即使回退圆形也是深色
**验证**: 无残留暖色 color；无 url(#g)；页面 200、dev 编译通过。提醒用户硬刷新（Cmd+Shift+R）避免缓存。
**文档**: 已同步 memory/PRD.md §11。

## 2026-08-11（第一百二十五批）

### 头像调色定稿：B 方案（更亮更彩）
**背景**: 用户反馈上一版头像"有点灰"，量化确认亮度过低（马斯克 13%）、饱和度低（塞勒 22%）。提供 A/B/C 三档对比（当前/更亮更彩/更深冷），用户选定 B。
**B 方案参数**: 不降饱和(1.00)、压暗极轻(0.96)、冷调轻微(R0.97/G0.99/B1.03)、对比1.08、底部轻渐变(40)。
**实现**: 全部 55 位重处理（30 位从根目录 头像/ 原始重处理→public/头像 再 sync；25 位从 /tmp/avatars_orig 重新抓取的原始图处理→public/avatars）。采样统计较前版亮度/饱和度均回升（如 musk 亮度13%→19%、duan 亮度31%→48% 饱和39%→60%）。
**已知**: 部分原图本身暗/灰（如马斯克舞台暗光照、张坤原图偏白），B 方案保持原图质感、仅轻微冷调压暗，个别仍偏暗属原图限制。
**文档**: 已同步 memory/PRD.md §11。

## 2026-08-11（第一百二十六批）

### 头像定稿：真实照片还原原图，占位头像前景改纯白
**用户反馈**: 调色版太灰/太暗，决定真实照片直接用原图；占位头像保留深色底但前景色改纯白（此前 #dbe4f0 偏暗）。
**实现**:
- 30 位原有：从根目录 头像/ 原始照片恢复 → public/头像 → sync 到 public/avatars
- 25 位新增：从 /tmp/avatars_orig 原始图恢复，仅做方形裁切+≤1024+JPEG（不调色）
- 占位 SVG（uziMasters.js/masters.js）：背景仍深蓝灰 #1c2736，文字 fill #dbe4f0 → #ffffff
**验证**: 采样图亮度/饱和度回升（如 duan 亮度 52%、saylor 41%）；页面 200。
**说明**: 若以后想再统一风格，可对全部原图做一键调色并保留原始备份（根目录 头像/ 始终是未处理源）。
**文档**: 已同步 memory/PRD.md §11。

## 2026-08-11（第一百二十七批）

### 新增：大师流派分类 + 分组展示筛选
**用户要求**: 给大师做分类（如价值派、量化派），支持分组。
**实现**:
- 新增 `src/data/masterGroups.js`：14 个流派分组配置（价值投资/成长投资/中国价值/宏观对冲/做空侦察/A股游资/量化投资/技术趋势/维权投资/科技领袖/AI卡位/指数投资/事件驱动/其他），含中英文标签、顺序、normalizeGroup 归一化（未知 tag → 其他）
- `masters.js`：原有 32 位大师全部补上 tag/tagEn（与 UZI 38 位标签体系统一，70 位全覆盖）
- `page.js`：侧栏大师列表上方新增**分组筛选 chips**（全部 + 各流派，带人数）；列表按流派分组展示（组头 + 组员），支持点选筛选；单聊/智能模式同样生效
- `page.css`：.master-group-filter/.mgroup-chip/.master-group/.master-group-head 等样式
**验证**: 70 位全部有 tag 且被 14 组覆盖；dev 编译通过、页面 200。
**文档**: 已同步更新 memory/PRD.md（§2 功能清单、§11 文件地图）。

## 2026-08-11（第一百二十八批）

### 微调：分组标签区默认一行，支持展开/收起
**实现**: 新增 groupFilterExpanded 状态；标签区默认 .collapsed（max-height 24px 单行 + overflow hidden），下方「▾ 更多 / ▴ 收起」切换按钮；i18n 新增 groupFilterMore/groupFilterLess。
**验证**: dev 编译通过、页面 200。

## 2026-08-11（第一百二十九批）

### 优化：分组展开/收起按钮改胶囊样式 + 底部渐隐
**用户反馈**: 之前的"▾ 更多"纯文字链接太弱。
**实现**: 收起时 chips 区底部加渐隐（.collapsed::after 渐变遮罩）；切换按钮改为**胶囊按钮**（accent 色描边 + 悬停填充）：收起态「▾ 展开全部分组」，展开态「▴ 收起」（弱化描边）。i18n 文案更新为"展开全部分组"。
**验证**: dev 编译通过。

## 2026-08-11（第一百三十批）

### 回退：分组展开按钮改回简洁文字链接（主题色）
**用户反馈**: 胶囊按钮+渐隐"太奇怪太丑"，不如原来。
**实现**: 移除 .collapsed::after 渐隐和胶囊按钮样式；切换改回纯文字链接（收起态「▾ 展开全部分组」主题色、展开态「▴ 收起」弱化），比最初版（灰色）更醒目但不抢戏。
**验证**: dev 编译通过。

## 2026-08-11（第一百三十一批）

### 微调：展开按钮文案改为「展开」+ 图标放大
- i18n groupFilterMore: '展开全部分组' → '展开'（en Expand）
- 图标 ▾/▴ 独立 span（.mgroup-chevron 13px），比文字稍大
- dev 编译通过

## 2026-08-11（第一百三十二批）

### 微调：分组展开/收起按钮移到右侧
- .mgroup-toggle 改为 display:block + margin-left:auto，右对齐
- dev 编译通过

## 2026-08-11（第一百三十三批）

### 微调：展开/收起按钮移到标签行最右侧（与「成长投资」同行）
- 收起时只渲染「全部 + 价值投资 + 成长投资」+ 行内「▾ 展开」按钮（margin-left:auto 右对齐，与标签同一行）；展开后显示全部分组 + 「▴ 收起」
- 移除旧的 max-height 裁剪方式
- dev 编译通过

## 2026-08-11（第一百三十四批）

### 微调：展开按钮绝对定位到第一行标签右侧
**用户反馈**: 按钮仍未对齐第一行标签右侧（此前随 flex 换行跑到第二行）。
**实现**: 收起态下 wrap 相对定位 + 标签容器 padding-right 预留 58px + 按钮 position:absolute top:0 right:0，确保按钮恒在第一行右上角；展开态按钮回到 flow（margin-left:auto 右对齐下方）。
**验证**: dev 编译通过。

## 2026-08-11（第一百三十五批）

### 微调：收起时第一行放两个分组标签 + 展开按钮
- 收起态标签更紧凑（字号 10px、padding 2px 7px、计数 8.5px），预留宽度 58→50px，使「全部 + 价值投资 + 成长投资 + ▾展开」一行放下
- dev 编译通过

## 2026-08-11（第一百三十六批）

### 大师多标签支持 + 短线/敢死队标签
**用户反馈**: 一个大师只有一个标签太少，应有多个；"短线"标签偏少，章盟主这类应属"敢死派"。
**实现**:
- 大师支持 `tags` 数组（多标签）：12 位游资全部加「短线」副标签；章盟主/赵老哥/炒股养家/佛山无影脚/作手新一/宁波桑田路加「敢死队」；部分原有大师补副标签（如格林布拉特=量化+价值、伯里/艾因霍恩=价值+做空、泰珀=宏观+困境、保尔森=事件驱动+困境、马克斯=价值+周期、维权派=维权+价值、利弗莫尔=技术+短线等）
- masterGroups.js 新增分组：短线/敢死队/做空/困境投资/周期（共 18 组）
- 列表大师名下行显示**全部标签小胶囊**（多标签可见）；筛选 chips 按任意标签计数（一位大师可命中多个标签，如 短线 13 人、敢死队 6 人）；选中副标签时展示所有带该标签的大师（仍按主标签分组）
- 智能选角请求带 tags，匹配更准
**验证**: 主标签 70 人全覆盖；副标签命中统计正确（A股游资 24、价值 22、短线 13、敢死队 6…）；dev 编译通过。
**说明**: 敢死队为风格标签（涨停敢死队/打板风格），非严格官方归类。
**文档**: 已同步更新 memory/PRD.md（§2）。

## 2026-08-12（第一百三十七批）

### 调整：多标签只用于筛选，行内恢复显示名言
**用户反馈**: 多标签不需要展示在名字下，只需能筛选；名字下方恢复显示名言/风格（跟之前一样）。
**实现**:
- 行内 .master-style 恢复为单行名言（截断 22 字加省略号），无名言时退回称号/风格；移除 .mtag 标签胶囊
- 多标签数据（tags）与按标签筛选功能保留（groupChips/filteredGroups 仍按全部标签计数与筛选）
- dev 编译通过

## 2026-08-12（第一百三十八批）

### 微调：名言截断时 hover 显示全文
- master-style 名言长度 >20 字时加 title 属性，鼠标移入显示完整名言（原生 tooltip，不被侧栏滚动裁剪）
- dev 编译通过

## 2026-08-12（第一百三十九批）

### 微调：名言 hover 浮层底色改深色
- .quote-tooltip 由 var(--bg-card)（亮色下为白）改为深蓝灰 #1c2736 + 浅色文字 #e8eef8，与占位头像/整体深色冷调风格统一
- dev 编译通过

## 2026-08-12（第一百四十批）

### 发版准备完成（提交 7477999），推送被网络阻塞
- ✅ 整体检查：生产构建通过（`npm run build`）；冒烟测试全部通过——/api/context（含深度分析快照）、/api/match-masters（智能选角）、/api/explain（SSE 流式）、/api/chat（DeepSeek 回复 1607 字）、首页 200；无残留调试文件；memory/project.md（旧残留）未提交
- ✅ 已提交：`7477999 feat: 移植 UZI-Skill 深度分析 + 大师库扩充至70位 + 智能选角等`（41 文件 +2628/-115）
- ⚠️ **推送未完成**：github.com:443 从本机不可达（HTTPS 超时、SSH 端口 22/443 也不通、无代理、无 SSH key）；codeload/api.github.com 可达但无法用于 git push。符合旧约定"等用户能翻墙后执行 git push"
- 下一步：开启代理/VPN 后重试 `git push origin main`（本地领先 origin 130 个提交）

## 2026-08-12（第一百四十一批）

### ✅ 推送成功，发版流程已触发
- 用户开启 VPN 后重试，`git push origin main` 成功：`5ac4852..d807888`（130 个提交全部推送）
- Vercel 已接入该仓库，推送后自动构建部署；线上域名验证待用户确认

## 2026-08-12（第一百四十二批）

### 新增：能力包注册层 + 缠论大师（第一个样例）+ 强制安全审查
**背景**: 用户提出"万物皆可大师"：围绕主题/能力定义角色，从 GitHub 找热门 skill 匹配，角色直接调用该 skill 能力。评估结论：不直接执行 skill 代码，而是把 skill 消化成"能力包"（方法论 + 数据钩子）挂到大师上；风控与安全为必检项。
**实现**:
- 新增 `src/data/capabilities.js`：能力包注册中心（chan_theory 缠论分析），含 knowledge 方法论片段、dataHooks、**强制 review 安全审查记录**
- `uziMasters.js`：新增「缠论分析大师」（capability: chan_theory，tag 技术趋势+缠论），大师总数 71
- `masterGroups.js`：新增「缠论」分组
- `uziSkills.js`：新增 `computeChanIndicators`（分型/笔/中枢/背驰，仅移植公开规则），getDeepAnalysis 计算、快照输出「缠论视角」行
- `prompts.js`：masterProfileLine 自动注入大师的能力包知识域
- 安全规则：只移植逻辑不执行第三方代码；每个能力包必须有 review 记录；输出有免责声明兜底
**验证**: 缠论问题智能选角命中 chan_master；茅台快照输出「上升笔，末端顶分型，最近中枢 1279.58–1344.70（价格在中枢内）」；修复了中枢判定过严（端点重叠→价格区间重叠）与函数定义漏存两个 bug；生产构建通过。
**文档**: memory/PRD.md 新增 §13 能力包注册与安全审查。

## 2026-08-12（第一百四十三批）

### czsc → 能力包 chan_czsc + 角色「缠中说禅」
**背景**: 用户要求把 GitHub 项目 czsc（缠中说禅技术分析工具）转为能力包，赋予角色"缠中说禅"，并在角色详情页介绍能力（星标/解决什么问题/擅长哪些），但不提具体项目名。
**实现**:
- `capabilities.js`：chan_theory → **chan_czsc**（缠论量化分析）。knowledge 扩展为 czsc 方法论体系（分型/笔/线段/特征序列/中枢/背驰/多级别联立/区间套/三类买卖点）；新增 `intro` 字段（zh/en：约 5.7k★、解决什么问题、擅长哪些，**不含项目名**）；review 记录引用内部来源 waditu/czsc（许可证 Other，仅借鉴方法论不复制代码）
- `uziMasters.js`：角色改名 **缠中说禅**（status deceased、称号"缠论体系创始人"、capability: chan_czsc）
- `MasterProfileModal.js` + CSS：详情页新增「能力来源」区（headline/problems/strengths，zh/en，不提项目名）
- 数据钩子复用 computeChanIndicators（已含分型/笔/中枢/背驰），快照输出「缠论视角」
**修复**: en headline 撇号未转义导致语法错误（改写避开）
**验证**: 缠论快照输出正常（茅台：上升笔/末端顶分型/中枢 1279.58–1344.70）；缠论问题选角命中 chan_master；生产构建通过。
**文档**: memory/PRD.md §13.2 已更新。

## 2026-08-12（第一百四十四批）

### 缠论对比测试：简化版 vs 原项目 czsc（诚实结论）
**背景**: 用户质疑"只移植方法论、不调第三方，效果是不是不好"，并要求对比。
**实测**（本机 pip 安装 czsc 1.0.1 + Rust 核心，同一份 320 根K线）:
- 分型：茅台 75→**116**（vs czsc 113）、旭创 89→**121**（vs 120）——补上**K线包含关系处理**后基本对齐 ✓
- 但笔/中枢/末笔方向/最近中枢仍不一致（茅台末笔方向：czsc 下降 vs 我们上升 ❌；旭创最近中枢：czsc 815-918 vs 我们 1169-1207 ❌）
- 根因：原项目有线段、特征序列、严格笔定义、中枢合并等规则（Rust 核心数千行），简化版无法 1:1
**已做**: computeChanIndicators 升级加入 K线包含关系处理（分型对齐），保留简化定位
**路线**（PRD §13.5）：A 接受简化+界面诚实标注（当前）；B 深度移植（数天）；C 外部服务跑原项目（最忠实，需常驻服务器）
**文档**: memory/PRD.md §13.5 对比结论。

## 2026-08-12（第一百四十五批）

### 本地部署 czsc 缠论服务（skill仓库/czsc-service）+ 记服务器待办
**背景**: 用户确认"本地先跑原项目体验精确缠论"；要求项目放在桌面《skill仓库》新建文件夹，并在 memory 记待办提醒未来租服务器部署。
**落地**:
- 位置：`/Users/zxiansheng/Desktop/skill仓库/czsc-service/`（独立 venv .venv，不污染系统 Python）
- `server.py`：FastAPI 包装原项目 czsc（HTTP 接口，端口 8701）
  - `POST /api/chan`：入参 secid/limit，出参 分型/笔/中枢/末笔方向/末端分型/最近中枢
  - 数据源三级回退：东方财富 push2his → 腾讯 ifzq → 新浪（东财近期反爬严重，腾讯/新浪兜底）
  - 可选鉴权：CZSC_API_TOKEN 环境变量
- `README.md` / `requirements.txt` 齐全；启动命令：`.venv/bin/uvicorn server:app --host 127.0.0.1 --port 8701`
**验证**: 茅台（113分型/16笔/3中枢/末笔向下/中枢1279.58-1344.70）与中际旭创（中枢815.23-918.99）均与原项目 czsc 输出逐项一致 ✓；东财被反爬时自动走腾讯/新浪 ✓
**待办（用户要求）**: 未来租服务器，把本服务部署上去供线上平台调用（见顶部当前待办）

## 2026-08-12（第一百四十六批）

### 优化：单聊专题化 + 流派数据偏好（方向 A/B/C 全做）
**背景**: 用户反馈 ① 单聊应像"小专题"完整透彻；② 缠中说禅回答偏价值派（枚举财报），应多用短线/技术/结构指标。确认根因：共享提示词硬性"必须用 PE/PB/ROE 举证"+ 快照财报数据丰盛，压过了能力包的"只按缠论体系"。
**实现**:
- `capabilities.js`：chan_czsc 新增 `dataFocus`（数据偏好：结构/技术面为主，基本面仅一句话风险提示）
- `prompts.js`：新增 `buildDataRule(master)` 按流派返回数据规则；buildOneSpeechPrompt（按发言者）、buildFollowUpPrompt（按流派各取所需）、buildChatPrompt 三处生效；单聊升级「小专题」结构（结论→分节→操作/风险，400-550 字）
- `page.js`：单聊首轮发言改用 buildChatPrompt（此前走辩论式发言）
- 顺手修复：fetchKlineYahoo 一直用被 yahoo-finance2 拒绝的 `range:'2y'`（之前修复未保存），改回 period1/period2 Date；否则线上美股/港股 K线会退化为东财兜底
**验证**: 缠中说禅单聊中钢国际实测：结论→日线→周线→月线→操作/风险，全程用底分型/背驰/中枢/量能/多级别，财报只出现在末段一句话风险提示；生产构建通过。
**文档**: memory/PRD.md §13.5 新增。

## 2026-08-12（第一百四十七批）

### 新约定：代码提交/推送必须等用户通知
**用户明确要求**：后续代码提交（commit/push）一律等用户通知后再执行，不要自行提交。
**当前待处理**：本地已提交 `6ddac78`（单聊专题 + 数据偏好 + Yahoo K线修复），推送因 github.com 网络不通未完成；等用户通知 + 网络恢复后再推。

## 2026-08-12（第一百四十八批）

### 修复：发言内容 ** 裸显 + 小白解释按钮位置
**用户反馈**: ① 单聊专题回复出现 **（AI 输出的 Markdown 加粗，发言气泡纯文本渲染导致裸显）；② 小白解释按钮跑到左侧（单聊无 keyPoint 时 speech-key 只剩按钮，space-between 让它落在左端）。
**修复**（本地未提交，等用户通知）:
- `page.js`：发言内容（旧/流式两条渲染路径）改用 renderExplainText 轻量 Markdown 渲染（**加粗、- 列表、【】标题、--- 分隔线→.markdown-hr）；流式打字中显示原文、完成后渲染
- `page.css`：.explain-btn 加 margin-left:auto（无论有无总结都靠右）；新增 .markdown-hr
**验证**: 渲染逻辑单测：** 全部被消费为加粗、列表正常、--- 变为分隔线；dev 编译通过。

## 2026-08-12（第一百四十九批）

### 修复：小白解释偶发"解释生成失败"
**用户反馈**: 点小白解释报"解释生成失败，请稍后重试"。
**原因**: DeepSeek 偶发生成慢/断流（日志见一次 /api/explain 耗时 15s），原路由 25s 超时或连接中断即抛错。
**加固**（本地未提交，等用户通知）:
- `route.js`：超时 25s→45s；首次请求失败自动重试一次；有部分内容时错误标记 partial
- `page.js`：已生成部分内容时保留文字、仅显示小提示"⚠️ 解释生成中断，可再次点击重试"；完全失败才整屏报错；新增 explainWarn 状态与 .explain-warn 样式
**验证**: 接口实测 4s 正常结束（done:true）；dev 编译通过。

## 2026-08-12（第一百五十批）

### 新增：针对某位大师发言的"回复 → 大师回辩"（可多轮）
**用户需求**: 像聊天一样，针对某个大师的发言回复，大师再回辩，内容流式往下展示。
**实现**（本地未提交，等用户通知）:
- `prompts.js`：新增 `buildReplyPrompt(question, master, userReply, context)`（单对单辩论，含数据偏好 dataRule）
- `page.js`：每条大师发言气泡的 💡 行新增「💬 回复」按钮；点击后气泡下方出现内联回复框（textarea + 发送/取消，Enter 快捷发送）；发送后复用 followUp 轮次 + 打字机流式揭示：先显示"回复 X：…"，再流式打出 X 的回辩；支持对同一大师多次回复（多轮）
- 复用现有 rounds/blocksFromRounds 渲染，不动核心结构
- `page.css`：.reply-btn/.reply-box/.reply-input/.reply-actions/.btn-reply-send/.btn-reply-cancel
**验证**: 缠中说禅回辩实测（用户质疑跌破4.8/底分型确认 → 用30分钟降维/底背驰/放量破位/三根K线确认/量能/二买回应并给明确立场）；生产构建通过。
**文档**: 待更新 PRD（功能清单）。

## 2026-08-12（第一百五十一批）

### 优化：大师发言生动化（数据少而精 + 激活人设）
**背景**: 用户反馈嘉宾像"数据罗列师"，全是指标数字、读起来干燥。根因：提示词三处硬性"必须用数据（PE/PB/ROE）"，但没有一条要求生动表达，AI 默认堆数据。
**实现**（本地未提交，等用户通知）:
- `prompts.js` 新增统一 `VIVID_RULE`：像大师本人开口说话，善用比喻/类比/生活化场景/金句；数据少而精——每个论点最多 1-2 个关键数据点，融进观点作佐证，不堆数字
- 注入四处：buildOneSpeechPrompt（群聊）、buildFollowUpPrompt（追问）、buildChatPrompt（单聊小专题）、buildReplyPrompt（回复回辩）；裁决加"生动收尾可用金句/比喻"
- 数据规则不变（仍要求有依据），只是表达方式升级
**验证**:
- 缠中说禅回辩：跌破4.8 →"所谓支撑不过是散户心里的那把尺子""止损不是价格，是结构破坏""你盯着价格，我盯着多空力量的转换"
- 巴菲特单聊：汉堡店/护城河/印钞机/大象比喻，数据仅 ROE/毛利率/PE15倍vs同行8倍/市值1.68万亿 四个点，金句收尾
- 两例均结构清晰、在人物、不再干燥
**文档**: 待更新 PRD（表达层）。

## 2026-08-12（第一百五十二批）

### 修复：发言 JSON 解析报错（Expected ',' or '}' after property value）
**用户反馈**: 抛异常 ⚠ Expected ',' or '}' after property value in JSON at position 29。
**原因**: 生动化鼓励金句/引用后，AI 在 JSON 的 content/summary 里更容易写出**未转义的英文双引号**（如 他说"xxx"），导致前端 JSON.parse 失败。
**修复**（本地未提交，等用户通知）:
- `prompts.js`：三个 JSON 输出提示词（发言/裁决/追问）加约束——字符串值里的引号一律用中文「」或“”，禁止英文双引号，防止破坏 JSON
- `page.js`：新增 safeJsonParse 容错解析（取首个 {...}，解析失败返回 null）；发言/裁决/追问三处解析失败时降级为整段文字（不崩溃）
**验证**: dev 编译通过、/api/chat 正常；双保险（提示词少犯错 + 前端不崩）。

## 2026-08-12（第一百五十三批）

### 微调：回复改「举手提问」+ 回辩加 loading 提示
**用户反馈**: ① 按钮"回复"改"举手提问"；② 举手提问后等大师回答时没有 loading 动效。
**实现**（本地未提交，等用户通知）:
- 按钮「💬 回复」→「💬 举手提问」；用户消息标签"回复 X："→"举手提问 X："；输入框 placeholder"向 X 举手提问…"
- 新增 replyingToName 状态：发送举手提问时记录目标大师名，API 等待期间在用户消息下方显示"X 正在组织回答…"（复用 followup-hint-inline 样式），完成/失败后清空
**验证**: dev 编译通过。

## 2026-08-12（第一百五十四批）

### 微调：举手提问图标改 ✋ + 按钮位置恒靠右
**用户反馈**: ① 举手提问图标换成举手标志；② 按钮位置不统一（有的居中有的偏右），要求都偏右。
**实现**（本地未提交，等用户通知）:
- 按钮「💬 举手提问」→「✋ 举手提问」
- `.speech-key` 由 justify-content: space-between 改为 **flex-end**（💡 文字用 flex:1 占左、按钮组恒靠右），杜绝因有无 keyPoint 导致的布局差异
**验证**: dev 编译通过。

## 2026-08-12（第一百五十五批）

### 所有回答统一带 keyPoint（💡 核心观点）
**用户需求**: 群聊、单聊、举手提问的回复都带上 keyPoint。
**实现**（本地未提交，等用户通知）:
- `prompts.js`：buildChatPrompt（单聊小专题）与 buildReplyPrompt（举手回复）改为输出 JSON `{content, keyPoint}`（keyPoint 15-25字一句话）；群聊发言本就带 keyPoint
- `page.js`：新增 parseChatResult 统一解析（取 content + keyPoint，失败降级整段文字）；三处接入——单聊首轮、追问单聊、举手回复
**验证**: 单聊小专题输出 keyPoint"短期底背驰反弹，中期需突破5.8-6.0元确认…"；举手回复 keyPoint"跌破4.8不必恐慌，看是否形成底背驰…"；dev 编译通过。

## 2026-08-12（第一百五十六批）

### 重构：举手提问改为"内联线程"，精确插在被回复发言正下方
**用户反馈**: 举手后页面停留在原回答，回复内容被追加到讨论最底部，用户不知道在哪；回复框也未精确出现在原回答正下方（此前按大师 id 定位，同一大师多条发言时定位不准）。
**重构**（本地未提交，等用户通知）:
- 每条发言生成稳定 key（`大师id|内容前24字`），回复框与线程都按 key 精确定位到对应发言下方（跨流式/rounds 模式稳定）
- 新增 `replyThreads` 状态：发送举手提问 → 在被回复发言正下方**乐观插入线程**（先显示"✋ 举手提问 X：…"+ loading"X 正在组织回答…"），回辩完成后线程内显示回答 + 💡 keyPoint + 可继续"✋ 举手提问"/"小白解释"（多轮嵌套）
- 去掉旧的"追加 followUp 轮次到最底部"方案；底部追问提示还原为仅追问使用
- CSS：.reply-thread（左竖线缩进）/loading/error/answer（淡入动画）
**验证**: dev 编译通过、生产构建通过。

## 2026-08-12（第一百五十七批）

### 重构：举手提问改为「侧边浮层单聊」（放弃内联线程方案）
**背景**: 内联线程方案（插在被回复发言下方）实现复杂且多次出问题（变量遮蔽 t、位置定位等），用户决定改为更简洁的侧边浮层。
**实现**（本地未提交，等用户通知）:
- 点「✋ 举手提问」→ 右侧滑入抽屉（复用 explain-drawer 外壳 + chat-drawer 样式），与所选大师一对一单聊
- 抽屉：头部（头像/姓名/称号/关闭）+ 消息区（用户消息靠右蓝底、大师回复靠左气泡 + 💡 keyPoint，打字机逐字揭示 + 自动滚底）+ 底部输入框（Enter 发送）
- 多轮：可在抽屉内连续提问，大师连续回辩；带"正在组织回答…"loading
- 移除内联回复框/线程相关代码（replyTarget/replyThreads/replyBoxFor/replyThreadsFor/blockKeyOf）
- 修复过程中一次热重载中间态报错（replyTarget 未定义）——最终文件已无残留、生产构建通过
**验证**: 首页 200、生产构建通过。

## 2026-08-12（第一百五十八批）

### 微调：举手提问浮层贴原始发言 + loading 文案
**用户反馈**: ① 浮层需要把被回复的原始回答内容贴上来；② "正在组织回答…"改为"正在疯狂打字中...."。
**实现**（本地未提交，等用户通知）:
- 浮层消息区顶部新增「你在回复 X 的发言：」+ 原始发言内容（灰色引用卡片，可滚动）
- loading 文案：抽屉内「X 正在疯狂打字中....」，发送按钮「疯狂打字中…」
**验证**: dev 编译通过。

## 2026-08-12（第一百五十九批）

### 微调：主持人发言字号与颜色修正
**用户反馈**: 主持人发言字号太小、颜色不对。
**原因**: .host-block p 用 12.5px + --text-muted（灰），比大师发言（14px、正文色）小且淡。
**修复**（本地未提交，等用户通知）: .host-block p → 14px、--text 正文色、行距/内边距微调；保留居中胶囊样式。
**验证**: dev 编译通过。

## 2026-08-12（第一百六十批）

### 新增「纯白」主题（三主题循环：暗色 → 亮色羊皮纸 → 纯白）
**背景**: 用户反馈页面（羊皮纸颗粒/暗色）长时间看累、看不清，想要纯白背景选项。
**实现**（本地未提交，等用户通知）:
- `globals.css`：新增 `[data-theme="white"]` 纯白主题（--bg-page #ffffff、纯白卡片、浅边框、正文深色），并关闭羊皮纸颗粒/暖晕（body::before display:none）
- `layout.js`：首帧脚本允许 'white'
- `page.js`：主题按钮改为三态循环（dark→light→white→dark），图标 🌙/☀️/⚪，title/aria 对应文案；读取 localStorage 支持 'white'
**验证**: dev 编译、生产构建通过。

## 2026-08-12（第一百六十一批）

### 修复：浮层内滚动带动背景滚动
**原因**: 抽屉/弹层内部滚动到底后，滚动事件继续传导（scroll chaining）到背后页面。
**修复**（本地未提交，等用户通知）: 给 .drawer-overlay/.modal-overlay/.explain-drawer/.chat-drawer/.invite-drawer 及各自 body 加 `overscroll-behavior: contain`，切断滚动链。
**验证**: dev 编译通过。

## 2026-08-12（第一百六十二批）

### 默认主题改为纯白
**用户反馈**: 纯白看着舒服，设为默认。
**实现**（本地未提交，等用户通知）: page.js 主题默认 'light'→'white'；layout.js 首帧脚本无存储/非法时默认 'white'。老用户 localStorage 存的是旧值则沿用旧值。
**验证**: SSR data-theme="white"，dev 编译通过。

## 2026-08-12（第一百六十三批）

### 整体测试 + 修复：平台 K 线无回退链
**测试清单**（生产构建 + 生产服务器冒烟）:
| 项目 | 结果 |
|---|---|
| 生产构建 npm run build | ✅ 通过 |
| 首页 | ✅ 200（SSR 默认纯白主题） |
| /api/context 茅台 | ✅ 深度快照/估值分位/DCF/技术面/缠论视角 全在 |
| /api/match-masters | ✅ 缠论问题命中 chan_master（有一次偶发空→重试正常，接口容错返回[] 前端回退随机，非 bug） |
| /api/explain 流式 | ✅ SSE 正常 done |
| /api/chat 群聊发言 | ✅ 合法 JSON + keyPoint + 生动表达 + 无未转义英文引号 |
**发现并修复的 bug**: 平台 K 线获取（uziSkills.fetchKlineEM）只有东财一个源，东财被反爬时导致技术面/缠论整块缺失 → 已加「东财→腾讯→新浪」三级回退（与本地 czsc 服务同款）；实测修复后茅台技术面+缠论恢复。
**未提交改动**（等用户通知提交）: src/app/page.js、page.css、lib/prompts.js、globals.css、layout.js、api/explain/route.js、api/chat/uziSkills.js、memory/log.md（共 8 项，memory/project.md 除外）

## 2026-08-12（第一百六十四批）· 发版总结

### 已发布到生产（commit 7393059，Vercel 自动部署中）
**发版内容**:
1. **单聊小专题**：先结论 → 按维度分节（短期/中期/中长期）→ 操作/风险提示，400-550 字，带 💡 keyPoint
2. **流派数据偏好（dataFocus）**：缠论派以结构/技术面为主、基本面仅一句话风险提示；其他流派走默认估值指标
3. **生动表达（VIVID_RULE）**：比喻/类比/金句激活人设，数据少而精（每论点 1-2 个关键点）
4. **举手提问 = 侧边浮层单聊**：贴原始发言、打字机回辩、多轮、loading"正在疯狂打字中"
5. **所有回答统一带 keyPoint**；JSON 引号约束 + 前端 safeJsonParse 容错
6. **纯白主题**（暗色/羊皮纸/纯白三循环，默认纯白）+ 主持人发言 14px 正文色
7. **浮层滚动隔离**（overscroll-behavior: contain）
8. **K线三级回退**（东财→腾讯→新浪，修复东财反爬导致技术面/缠论缺失）
9. **小白解释加固**：45s 超时 + 重试 + 部分内容保留提示
10. **大师库/能力包/缠论服务/智能选角/分组多标签**等（此前已发）
**验证**: 生产构建通过；首页/快照/选角/流式解释/群聊发言 冒烟全过；交互类（浮层单聊、主题切换、滚动隔离）待用户线上复核。
**说明**: 此条 memory 更新本身未提交（等用户通知）。

## 2026-08-14（早餐圆桌）· 新增栏目

### 新增：巴菲特早餐圆桌（/breakfast）
**定位**: 独立栏目页，不碰主页面（page.js 仅加了一张入口卡片 + Link import）。过去 24 小时新闻列表 → 默认展开第一条 → 巴菲特主持 + 按流派随机 3 位嘉宾圆桌穿透解读；切换新闻即重新解读；支持用户粘贴新闻。
**核心设计**:
1. **按流派各抽一位嘉宾**：从 价值/宏观/成长/中国价值/游资/短线/技术趋势/科技领袖/量化 等流派池随机抽 3 个不同流派，各抽 1 位大师（排除巴菲特，换嘉宾时排除当前阵容），保证观点碰撞。
2. **穿透性框架**：Prompt 内置「六镜头」——利益结构+链式传导 / 预期差+时间尺度 / 反着问+可证伪，三位嘉宾各分配一个镜头；产出固定三件套：事实核查 → 交锋 → 巴菲特收束 + 机会信号裁决（机会强度 0-10、机会点、可验证信号、主要风险、共识）。
3. **数据支撑**：接口复用 quoteContext（新闻里解析公司 → 拉最新行情/财务/深度分析快照），发言引用真实数据，严禁编造。
**新增文件（全部为增量，无改动既有逻辑）**:
- `src/data/sampleNews.js`（6 条示例新闻，明确标注演示用，后续可接自动抓取）
- `src/lib/breakfast.js`（getHost / pickGuestsByStyle / findMasterById）
- `src/lib/prompts.js`（追加 buildBreakfastPrompt，未动旧函数）
- `src/app/api/breakfast/route.js`（新闻→快照→DeepSeek→JSON 容错重试一次）
- `src/app/breakfast/page.js + page.css`（新闻列表/嘉宾栏/打字机圆桌/裁决卡/粘贴新闻/换嘉宾/跳过）
- `src/app/page.js + page.css`（首页入口卡片，仅此一处改动）
**验证**: `npm run build` 通过；本地 dev 实测 首页 200 / /breakfast 200（SSR 含入口卡片与页面关键元素）；`/api/breakfast` 端到端 200（英伟达新闻 → 自动拉 NVDA 行情快照 → 完整四段 JSON：hostOpening/discussion×3/hostClosing/verdict，机会强度 7/10）。交互类（打字机/切换新闻/换嘉宾/粘贴）待用户浏览器复核。
**待办**: 真实新闻源接入（24h 抓取）可参考 FinnewsHunter 模式；示例新闻需在接入真实源后替换。

## 2026-08-14（早餐圆桌 · 第一批优化）· 依据 impeccable 双代理评审（24/40）落地

### 已完成
1. **首页入口卡 → 克制栏目条**：去掉金色渐变横幅/大箭头/"新栏目"徽章，改为单行扁平栏目条（等宽「今日圆桌」胶囊 + 衬线标题 + 一行描述，14px 圆角对齐产品卡，极淡金底 + 细金边）；移动端只留标题一行。位置不变（标题下方、主工作区上方）。
2. **播放控制力（P1）**：加载期可「■ 停止」（AbortController 中止，停止后不自动重试）；「跳过/再来一轮」常驻动作条（不再条件渲染防布局跳动）；已读完（revealed）切走再切回整块直接显示不重播；中途切走会保存播放进度（progress），切回从断点继续；修复了结果返回后打字机可能不启动的 bug（visibleCount 未从 0 起步）。
3. **切换新闻不归零（P1）**：结果按「新闻×嘉宾」缓存，切回即现；同 key 去重 + force 重跑时中止在途请求；自动吸底仅在用户靠近底部时触发，回读不再被拽回。
4. **粘贴新闻（P1）**：解析预览卡（标题取第一行/正文预览，可回上方修改）、重复标题查重提示并禁用提交、提交防连点、用户投稿持久化到 localStorage（标注「本地保存」）。
5. **一致性**：「VS」改为「对阵」；keypoint 左侧金条补 impeccable-disable 注释。

### 验证
- `npm run build` 通过；本地 dev 首页/圆桌页 SSR 200，旧元素（箭头/新栏目徽章）已移除。
- impeccable 检测器扫描 4 个 UI 文件 → `[]`，exit 0（上一轮唯一 side-tab 误报已消）。
- 交互类（停止/跳过/断点续播/切回不重播/粘贴预览/查重）属浏览器行为，待用户复核；接口未改动。

### 待办（第二批，未做）
- 嘉宾条两行结构（主持人独立一行 + 嘉宾成组）、换一批需轻确认或保留上一批可切回；
- 裁决卡「金印」化（粗金边/顶部饰条、星级补数字、移动端信号/风险优先两格）；
- 打字机「直接看裁决」快捷路径（P1 中提到的效率项，先留到第二批）。
- 2026-08-14（第一批微调）：入口卡由通栏栏目条进一步压成紧凑胶囊（今日圆桌 + 标题，去描述，自适应宽度，18px 左对齐）。
- 2026-08-14（第一批微调2）：入口胶囊去掉「今日圆桌」文字，改为右对齐（bk-entry-row 包裹，与主内容区同宽右对齐）。

## 2026-08-14（首页选人/聊天方式简化）· 用户要求调整
- **移除「智能匹配/手动选择」两种模式按钮**：保留「选择成员」标题，列表始终可手动勾选。
- **新增提示**：「未手动选择时，系统将根据您的提问自动匹配最适合回答问题的大师」（i18n zh/en membersAutoHint）。
- **移除「群聊/单聊」切换开关**：聊天方式改为自动判定——1 位大师=单聊、≥2 位=群聊；未选人时提交先自动匹配，再按人数定模式。
- **大师详情页「与 TA 单聊」保留**：仍一键进入该大师的一对一深聊。
- 清理：chatMode/selectMode state 及其 localStorage（chat-mode-v1）、chat-switch/sidebar-mode/smart-locked CSS 全部移除；go() 不再有群聊/单聊人数报错分支（自动判定后不再出现）。
- 验证：build 通过；首页 SSR 无模式按钮/聊天开关，新提示文案生效。

## 2026-08-14（首页双 Tab 方案 A）· 用户确认
- **首页改为双 Tab（同页切换）**：顶部 Tab 栏「提问智囊团 / 🥐 早餐圆桌」，替换原右上角胶囊入口（胶囊与 bk-entry CSS 移除）。
- **圆桌工作台内嵌首页**：早餐页逻辑抽成 `src/components/BreakfastRoundtable.js`（去掉独立页头/返回链接；加 `active` prop，仅 Tab 激活时才自动发起解读，避免后台白耗 API）。首次激活后常驻挂载（display:none 隐藏），切换 Tab 不丢圆桌/提问状态。
- **URL 同步**：Tab 切换用 history.replaceState 同步 `?tab=breakfast`；刷新/分享保留；`/breakfast` 改为 307 跳转到 `/?tab=breakfast`（旧链接仍可用）。
- 圆桌样式由 page.js 统一导入 `breakfast/page.css`（组件不再各自引 CSS）。
- 验证：build 通过；`/` 200 含双 Tab 无胶囊；`/breakfast` 307→`/?tab=breakfast`；`/?tab=breakfast` 200。Tab 点击切换/状态保留属浏览器行为待复核。
- 2026-08-14（Tab 位置调整）：通栏顶部 Tab 改为**紧凑分段控件**，提问工作台放在主列输入框正上方（AppTabs 组件，aria-pressed）；圆桌工作台经 tabs prop 渲染在 bk-layout 首行（bk-tabs-row 跨两列）。移除 header 下通栏 nav；圆桌 Tab 激活时整个提问工作台（含侧栏）隐藏，圆桌占满整行（原有结构已满足）。Tab 改名：大师PK / 巴菲特的早餐·新闻解读。

## 2026-08-15（场景化导航 + 氛围感玻璃化）· 用户确认开始优化
**产品框架**：人与大师的交互（非人与信息）。三大场景：大师PK（多视角辩论）/ 巴菲特的早餐（新闻解读找机会，借势"巴菲特的午餐"梗）/ 能力专项研究（基本面、技术面等，未来扩展）。
### 已做
1. **场景栏**：去掉"输入框上方/圆桌顶部"两处重复分段控件，改为**顶部居中悬浮毛玻璃胶囊**（scene-nav：半透明 + blur(18px) + 金边 + 阴影），含 大师PK / 巴菲特的早餐·新闻解读 / **探索⌄下拉**（占位展示 基本面/技术面/估值/行业/公司对比/组合诊断，标注"即将上线"，结构为未来扩展预留）。
2. **背景透出**：bg-argue 提亮（亮色 0.22→0.27、暗色 0.3→0.34），mask 更柔，右侧巴菲特/芒格形象更可辨；右上角保持通透。
3. **玻璃面板**：globals 新增 --glass-card/--glass-main/--glass-strong（三主题）；早餐页面板（新闻卡/舞台头/嘉宾条/对话区/气泡/裁决卡）+ 提问输入框 半透明 + backdrop-blur；@supports 降级（不支持 backdrop-filter 回退实色保可读）。
4. 移除 AppTabs 双份渲染与 bk-tabs-row；AppTabs 重命名为 SceneNav（useRef 点击外部关闭下拉）。
### 验证
- build 通过；`/` 与 `/?tab=breakfast` 200；SSR 含 scene-nav/两场景/探索菜单。
- impeccable 检测器扫描 4 个 UI 文件 → 0 问题。
- 视觉/下拉/状态保留待浏览器复核。
- 2026-08-15（Tab 位置/样式微调）：去掉「新闻解读」角标；探索下拉此前已隐藏；场景栏改为**紧凑小 Tab**，嵌入提问卡标题行（您的投资问题 | 分隔线 | 大师PK/巴菲特的早餐），圆桌工作台顶部同款靠右一行（bk-tabs-row 恢复）。SceneNav 不再悬浮顶部，移除顶层实例。
- 2026-08-15（输入框可读性·设计skill判断）：不再在输入框上纠结厚薄——按 impeccable craft-floor（占位文字对比度≥4.5:1；玻璃作为有作用的层）与 demo 做法，**玻璃上移一层**：提问卡容器用 var(--glass-main) + blur(14px) 做毛玻璃面板（人物透出、画面稳定），输入框内部透明无边框，占位文字落在稳定玻璃面上自然清晰；聚焦时卡片金边高亮。移除占位文字光晕补丁。detector 0 问题。

## 2026-08-15（巴菲特的早餐 · 升级为事件穿透投资框架）· 用户提供提示词，逐步推演
- **框架落地**：新增 `src/lib/framework.js`（9 步：第零步事件核实 / 排除法 / 追钱法 / 拆解法 / 穿透法 / 验证法 / 标的落地 / 操作节奏 / 最后小结；每步含完整规则 + 负责人分工：巴菲特=第零/四/六/小结，嘉宾A=排除/验证，嘉宾B=追钱，嘉宾C=拆解/操作）。
- **逐步生成**：`/api/breakfast` 改为单步模式（stepKey + prevSteps 上下文，max_tokens 6000，JSON 修复一次 + 原文兜底）；前端逐步上屏，每步卡片=负责人头像+标题+正文+「想深挖？」追问 2-3 条；可停止/再来一轮/换嘉宾。
- **风险声明（用户强制要求）**：圆桌顶部常驻红色风险横幅（AI 生成·仅分析框架·不构成投资建议·风险自负·与开发者无关）；第六步标的落地 prompt 强制先输出风险声明再给标的。
- 已验证：build 通过；第零步（巴菲特核实）、第一步（索罗斯排除法，1748 字+追问）端到端 200；检测器 0 问题。全 9 步连跑与 UI 展示待浏览器复核。
- 2026-08-15（早餐页改输入框优先 + 手动解读 + 链接抓取）：
  - 左栏新闻列表改为**单列布局 + 新闻输入卡**（与大师PK提问卡同构：textarea + 右下角「开始解读」，金色按钮样式一致）；支持**粘贴新闻链接或文本**，示例新闻改为快捷点选 chips。
  - 链接支持：路由内自动抓取页面标题/描述（8s 超时，失败回退原文）；文本取第一行作标题。
  - 结果按「内容指纹×嘉宾」缓存，同内容重复粘贴直接命中；换嘉宾重跑。
  - 稳定性：DeepSeek 超时 60s→120s + 自动重试一次；JSON 解析失败时原文兜底不中断。
  - 已验证：文本步骤 0/1 端到端 200；链接抓取（example.com）端到端 200。
- 2026-08-15（圆桌美化 + 邀请大师 + 可扩展）：
  - 圆桌改为**金质圆桌**（渐变金圆盘 + 内环光影 + 「今日圆桌」），席位**沿椭圆圆周自动均匀分布**（人数变化自动重排），主持人巴菲特正上方（金色光圈强调），嘉宾席位带金环头像 + 姓名/流派。
  - 新增「＋ 邀请大师」：可追加随机大师上桌（最多 6 位），并保留「🎲 换一批」；嘉宾牵头步骤（排除/追钱/拆解/验证/操作）改为**按名单轮转**（guest0..4 取模），新嘉宾也会牵头步骤；单步 prompt 注入「在场嘉宾」名单。
  - 空对话容器仅在非 idle 时渲染；底部免责横条与小字声明均已删除。
- 2026-08-15（圆桌样式改为横向座位排，参考用户截图）：去掉金质椭圆，改为「头部信息行（今日圆桌 + ＋邀请大师/🎲换一批）+ 横向一排座位（圆形金环头像 + 姓名 + 流派，主持人首位带金环与「主持」徽章）」，人数变化自动换行。邀请上限 6 位，框架嘉宾步骤按名单轮转不变。
- 2026-08-15（浅/深解读开关 + 默认选人 + 文案清理）：
  - **浅度/深度开关**：输入卡底部左侧新增胶囊分段开关（浅度/深度）。浅度=单次快速解读（相关性初判🟢🟡⚪ + 2-3位嘉宾快速观点 + 巴菲特"是否值得深挖"结论，300-450字）；深度=原事件穿透框架 9 步逐步推演。API `/api/breakfast` 新增 `mode:'quick'|'deep'`（默认 deep），新增 `buildQuickBreakfastPrompt`；缓存 key 加入 mode，切换模式自动中止旧任务。
  - **默认选人修复**：`pickGuestsByStyle` 新增 `realAvatarOnly` 选项（只抽 avatar 为本地图片路径的大师）；早餐圆桌默认/换一批/邀请大师均只抽有真人头像的大师，避免 A股游资整组（12 位均为 SVG 字母占位头像）随机命中导致"占位符"观感。
  - **文案清理**：删除左侧新闻列表头的「点击填入」；删除输入框下方「支持链接或文本 · 链接会自动抓取标题」；同步清理 CSS（.bk-news-list-hint/.bk-input-hint）。
  - 验证：node --check 三个 JS 文件通过；页面 200、API 400 校验分支正常；客户端 bundle 含 bk-mode-switch/浅度，hint 类已移除。
- 2026-08-15（修复圆桌头像"?"bug）：圆桌座位数组直接 `[host, ...guests]`，嘉宾是 `{master, groupKey}` 包装对象，却被当作大师对象传给 MasterAvatar（拿不到 avatar/name → 回退显示"?"，姓名也为空）。改为统一座位结构 `{master, groupKey, isHost}`，头像/姓名改用 p.master.*，key 用 p.master.id。已确认页面 200、头像静态资源 200。
- 2026-08-15（早餐页改整页滚动）：去掉两处区间内滚——左栏新闻列 `.bk-news-col`（sticky+calc(100vh-120px)+overflow-y）改为普通列随页滚动；对话区 `.bk-dialog`（max-height 62vh+overflow-y）改为自然撑开。同步移除组件内 scrollRef/stickToBottom 自动吸底逻辑与 useEffect 依赖。已验证页面 200。
- 2026-08-15（核心结论前置 + 详情可折叠 + 框架小结升级）：
  - 框架最后一步由「最后·投资认知小结」升级为结构化「核心结论」（step.structured）：AI 输出 JSON（一句话反直觉结论 / opportunities 机会点列表≤3 / action 买卖止损周期 / risk / followUps）。buildFrameworkStepPrompt 按 structured 切换 JSON 指令；route 的 generateJson 支持自定义 schemaHint，结构化步骤透传字段。
  - 前端：完成后「核心结论」卡置顶（金色渐变卡：一句话结论 + 机会点带 tier/代码/逻辑/风险 + 操作行（能买/在哪买/亏到哪跑/周期）+ 风险行），8 步详情默认折叠成标题行（点击展开/收起，带 ▸/▾），生成中步骤保持展开；浅度结果（type:'quick'）同样始终展开。
  - 框架优化方向（待用户挑选）：初筛闸门前置、机会候选池贯穿各步、缩短追钱→拆解→穿透链、可证伪红线配对、快照注入大盘环境。
- 2026-08-15（框架五大优化全部落地）：
  1. **初筛闸门**：深度模式第一卡为「初筛 · 相关性判断」（巴菲特，结构化 verdict 🟢/🟡/⚪）；⚪ 返回 stop=true，前端立即完成、不跑后续步骤（省 token）。已冒烟：宁德时代新闻 → 🟢 强相关。
  2. **机会候选池贯穿**：step1..step6 每步 JSON 输出 pool（name/code/tier/logic/risk/falsify/status/reason，≤8 项），prevSteps 透传上一轮候选池，prompt 强制增量更新；展开的步骤卡内展示候选池 chips（排除/保留/落地 着色）。已冒烟：追钱拆解返回 5 项候选池。
  3. **压缩中间链**：追钱法+拆解法合并为「第二步 · 追钱拆解」（拆解只做刚性/弹性标注）；框架由 8 步 → 初筛+7步+核心结论，共 9 次调用（合并省下的名额补给初筛，总调用数不变）。
  4. **可证伪红线**：穿透法起每个机会点必须给 falsify（出现什么信号逻辑被推翻）；核心结论卡机会点新增「证伪信号」行。已冒烟：结论含 falsify。
  5. **快照注入大盘环境**：marketData 新增 getMarketOverview（上证/深成/创业板/科创50 点位+涨跌幅+成交额+沪市涨跌家数），quoteContext 快照头部注入【大盘环境】；操作节奏 step6 提示优先引用大盘判断情绪面。
  - 稳定性：新增 unwrapNested 解包（模型把内层 JSON 塞进 content 字符串时自动合并字段），quick/gate/conclusion/pool 步骤统一走解包。修复过程中遇到 quickParsed 重复声明 + generateJson 误改 normalized 的编译/运行时问题，已解决。
  - 验证：node --check 全过；gate/step2/conclusion 三个真实接口冒烟 200；页面 200。
- 2026-08-15（早餐页接入真实新闻 API）：
  - 新增 `src/app/api/news/route.js`：GET /api/news?page=N，双源并行——财联社电报（公开缓存接口，sha1+md5 签名）+ 东方财富 7x24 快讯（`var ajaxResult=` 包裹文本，正则取 JSON）；按标题+id 去重、按时间倒序、任一源失败降级、双源失败返回空（前端回退内置示例）。8s 超时 + UA/Referer。
  - **踩坑**：CLS 实际字段是 `data.roll_data`（不是 telegraph/roll）；EM 响应是 `var ajaxResult={...}` 非纯 JSON（res.json 会抛）；EM 时间字段是小写 `showtime`。三者不修则返回空列表。
  - 前端接线：BreakfastRoundtable 挂载即 fetch page=1，加载中先展示内置示例占位，成功后无缝换成实时列表；顶部「↻ 刷新」+ 底部「加载更多」分页（hasMore 时显示）；失败显示「实时源暂不可用，展示示例」。左栏标题「📰 默认新闻」→「📰 今日快讯」。
  - 验证：escalated curl page1=57 条（去重后）、page2=50 条均 200；bundle 含 今日快讯/加载更多/api/news 标记。
- 2026-08-15（早餐圆桌·追问可点击提问）：
  - 「想深挖？可以继续问我：」每条追问改为可点击按钮（＋ 前缀、虚线边框、hover 金色），点击即向该步骤负责人直接提问，无需复制文本；标签文案改为「想深挖？点击即可追问：」。
  - 新增 `/api/breakfast` stepKey='followup' 分支：单次简短问答（max_tokens 1600），由该步骤 lead 大师回答（250-400字）+ 巴菲特一句 hostNote 补充（lead 就是巴菲特时省略）；复用快照/候选池上下文，prompts 新增 buildFollowupPrompt。
  - 前端在对话区追加「💬 追问」轮次：问（金色 badge）+ 回答（大师头像/姓名）+ hostNote；loading 点点动画、失败可重试（按 fuId 原位替换）。followups 存在 cache 条目内、按缓存 key 隔离；不覆盖正在生成的步骤状态。
  - 已验证：页面 200、bundle 含新标记；followup 接口冒烟 200（林奇回答含快照数据 + 巴菲特补充「护城河不是合同，是技术」）。
- 2026-08-15（早餐圆桌·改为圆桌讨论式解读）：
  - 用户反馈原框架步骤是「单人大段独白」，没有圆桌讨论感。重构：每个框架段（含初筛/7步/结论/浅度）改为**一段圆桌讨论**——巴菲特抛题、嘉宾「抢答」式精简发言（2-4句、≤80字）、巴菲特中间穿插 1 次提问/点评控场、最后收束总结；嘉宾可用「我先来——」「我不同意」「补一刀」等开场，巴菲特用「收一下，我们进下一段」等控场。每人画像+流派风格注入。
  - JSON 增加 `turns:[{speaker:'host'|'guestN',text}]`（route 新增 extractTurns 校验），各步结构化输出不变：gate 保留 verdict/reason/stop、pool 步骤保留 pool、结论保留 opportunities/action/risk、followUps 保留。quick 也改为 turns+verdict。
  - 工程点：generateJson 增加 requireContent 参数（gate/quick 无 content 也判合法，避免误触发修复二次调用）；route 对 gate 的 content 校验放宽（turns/verdict 任一即可）；prompts 重写 buildFrameworkStepPrompt / buildQuickBreakfastPrompt（移除已无用的 resolveLeadForPrompt）。
  - 前端：新增 turnSpeaker 解析 + turnsBlock（.bk-discussion/.bk-turn，巴菲特金色主持行），gate/结论/普通/浅度卡统一渲染轮次（有 turns 时正文 content 作兜底不重复展示）；普通卡 header 支持 verdict 徽章（浅度）。
  - 已验证：gate（4轮：抛题→嘉宾判断→插一句→收束🟢）、conclusion（3轮+opportunities 2项+action）、quick（4轮含「我不同意」反驳）均 200；页面 200、bundle/css 含新标记。
  - token 评估：仍是 9 次调用，轮次精简后单段体量与此前长独白相当或更少。
- 2026-08-15（早餐圆桌·收敛为「一人负责一块、发言式展示」）：
  - 用户反馈上一版每段多人来回讨论 + 徽章/候选池/结论框展示太乱。改为：**每块由一位负责人以「发言」形式输出**（gate/step0/step3/step5/conclusion=巴菲特，step1=guest0、step2=guest1、step4=guest2、step6=guest3），prompt 强调第一人称、口语化、不强行用标题/编号/加粗组织，就是一段自然发言（300-600字）；初筛/收束的发言里要自然带出 🟢🟡⚪ 和标的/买卖区间/止损。
  - 背后逻辑仍高度结构化：gate 的 verdict/reason（stop 逻辑）、pool 步骤的 pool（候选池增量）、conclusion 的 opportunities/action/risk 都在 JSON 里保留、供后续承接与追问，只是**前端不再展示**这些结构（去掉 verdict 徽章、候选池 chips、结论机会点/操作/风险框、讨论气泡）。
  - 前端统一为「发言卡」：头像 + 负责人姓名 + 步骤标题 + 一段发言（可折叠，结论/初筛/浅度常开置顶）；追问保留为轻量可点击文本（去掉虚线框）。移除 turnSpeaker/讨论 CSS。
  - 已验证：gate（巴菲特自然发言含🟢）、step1（林奇发言式排除法，pool 4 项在背后）、conclusion（巴菲特收束发言 + action 在背后）、quick 均 200；页面 200，bundle 只含新发言卡类名，无 bk-step-pool/bk-discussion。
- 2026-08-15（早餐圆桌·loading 改为「某某大师正在进行新闻分析」且放进发言位）：
  - 去掉顶部居中「正在完成：第X步…」加载条；改为**发言位内 loading**：在步骤流末尾（下一步发言的位置）渲染一张 loading 发言卡——头像 + 大师姓名 + 「正在进行新闻分析…」点点动画 + 当前步骤名小字。
  - 实现：runAnalysis 在初始化/每步完成后记录 currentLead（resolveLeadId 把框架步骤负责人 host/guestN → 大师 id），quick 恒为巴菲特；渲染时 findMasterById(currentLead) 定位大师。旧 bk-loading/bk-dot CSS 移除，新增 bk-loading-speech 样式（金色左侧强调 + 复用 bk-dot-pulse 动画）。
  - 已验证：页面 200，bundle 含 bk-loading-speech/正在进行新闻分析/currentLead，旧 loading 类已从 CSS 移除。
- 2026-08-15（loading 文案融合为一句自然动作）：
  - 把「正在进行新闻分析…」+「第一步 · 排除法」两行合并为一句，如「正在用排除法，过滤新闻」。FRAMEWORK_STEPS 每步新增 loading 字段（gate=正在初筛，判断新闻与股价的相关性 / step1=正在用排除法，过滤新闻 / conclusion=正在收束全桌，给出核心结论 / 浅度=正在进行浅度快速解读 等）；组件用 currentAction 替代 currentStep，loading 卡只显示「大师姓名 + 一句动作」。
  - 已验证：页面 200，全部 loading 短语已编译进 page.js chunk。
- 2026-08-15（浅度→快速 + 快速模式每人一句 ≤100 字）：
  - 【浅度】全局改为【快速】：模式开关按钮/提示、loading「正在进行快速解读」、步骤标题「快速解读」，prompts/route 注释同步清理。
  - 快速模式改为「每人一句的极简发言」：巴菲特抛题 → 1-2 位嘉宾各一句（可反驳）→ 巴菲特收束（含 🟢🟡⚪ + 是否深挖）。prompt 硬性要求每条 text ≤100 字符；route 的 extractTurns 再兜底 slice(0,100)；requireContent=false（无 content，turns 为唯一交付）。
  - 前端：快速卡内渲染 bk-quick-turns 短发言行（头像+姓名+一句，巴菲特金色底），无 turns 时回退 content；turnSpeaker 恢复用于解析 host/guestN。
  - 已验证：快速接口 4 轮、每条 42-47 字（≤100）200；页面 200；src 无「浅度」残留。
- 2026-08-15（快速分析也补上「总结」）：
  - 快速模式在几句短发言（≤100字）之后，新增巴菲特「总结」（summary 字段，150-250 字、不受 100 字限制）：相关性结论 + 值不值得深挖 + 深挖重点看什么。prompt/route schema 加 summary，route 兜底：模型没给时取巴菲特最后一轮收束发言。
  - 前端：快速卡内短发言下方渲染金色「总结」块（bk-quick-summary）。深度模式「核心结论」保持既有总结卡。
  - 已验证：快速接口返回完整总结（约250字，含估值/风险/深挖主线）；页面 200、bundle 含 bk-quick-summary。
- 2026-08-15（圆桌标题改名 + 深度发言精简排版）：
  - 「今日圆桌」→「巴菲特带你读新闻」。
  - 深度分析 prompt 三处调整：① 每块长度收窄（初筛 100-200 / 普通块 200-350 / 收束 250-400 字）；② 强制分段——空行拆成 2-4 个短段落、每段 1-3 句；③ 关键结论/数字/公司代码用 **加粗** 标出（renderInline 已支持 **→strong，bk-step-body pre-wrap 已支持换行，无需前端改动）。
  - 已验证：step2 追钱拆解输出 433 字、3 段、11 处加粗（如「**刚性强，第一受益**」）；页面 200，bundle 含新标题、无「今日圆桌」。
- 2026-08-15（快速模式仪式感 + 深度加粗收敛）：
  - 快速模式仪式感：① 生成期间 loading 按「巴菲特正在解读→嘉宾逐个正在解读→巴菲特正在总结」轮换（quickSpeakers 轮转，800ms/人）；② 完成后短发言**逐条揭示**（480ms/条，先出下一位大师「正在解读…」占位，最后「正在总结…」再出总结），营造依次发言的仪式感。深度模式保持逐步生成不变。
  - 深度模式加粗收敛：prompt 改为「**加粗只用于最需要关注的 1-3 处**（核心结论/关键数字/重点标的），不要大面积加粗」。
  - 已验证：step1 排除法 369 字、3 处加粗、3 段；页面 200，bundle 含 quickLoadIdx/revealCount/正在解读/正在总结/pending 样式。
- 2026-08-15（第零步移除 / 左侧新闻初筛 / 去掉决策框）：
  1. **步骤重排**：去掉「第零步」，从第一步开始计数（第一步·事件核实 … 第七步·操作节奏，核心结论不变）；内部 key 保持 step0..step6 不变，仅改 title（disclaimer 仍按 key==='step5' 判断标的落地）。
  2. **左侧新闻初筛**：`/api/news` 新增 isFinanceNews 关键词过滤——强非财经信号（时政/灾害/军事/外交/人事/文体民生，如 总书记/应急响应/航母/总统/高考 等）优先剔除；否则必须有明确财经信号（公司/营收/订单/芯片/汽车/政策/市场 等 KEEP 词）才保留，默认剔除。效果：57→30 条，噪音归零。
  3. **去掉小白决策摘要框**：第七步 prompt 里删掉 ┌──┐ 字符画表格，改为「用两三句自然语言说清 能不能买/大致区间/跌破哪里走人，不要表格框线」，信息进总结；conclusion 规则里对第七步的引用同步更新。
  - 已验证：/api/news 30 条无噪音；页面 200；bundle 含 第一步·事件核实 / 第七步·操作节奏（· 转义为 \xb7），无 第零步。
- 2026-08-15（快速解读改为「一人一条、边分析边出结论」的真实逐条生成）：
  - 快速模式不再一次性返回；改为**逐人逐条调用**：巴菲特抛题 → 每位嘉宾一句 → 巴菲特收束 → 巴菲特总结，共 N+2 次调用。每次调用返回一句（≤100字，summary 150-250字），前端在快速卡内**实时逐条追加**：当前发言者显示「正在解读…/正在总结…」占位，出完一条再出下一条，边分析边出结论。
  - 后端新增 `/api/breakfast` stepKey='quickturn'（turnKey: host_open/guestN/host_close/summary + prevTurns 上下文），prompts 新增 buildQuickTurnPrompt（单轮生成、承接前文）；旧的一次性 quick 分支保留作兼容但前端不再使用。
  - 前端：runAnalysis 快速路径改为 turnSeq 循环逐条 fetch + setQuickStep 增量更新；移除 revealCount/quickLoadIdx 假揭示逻辑；快速模式隐藏底部 loading 卡（卡内 pending 行代替）。
  - 已验证：5 连调全过（抛题47字/林奇73/索罗斯60/收束62/总结300+，总结把三人观点都收进来）；页面 200，bundle 含 quickturn/setQuickStep。
  - 代价：5 次调用串行，总时长约 12s（单次 2-4.6s），token 量与一次性相当（每轮 max_tokens 600）。
- 2026-08-15（新闻输入框 → 左侧强入口 + 弹窗输入）：
  - 右侧输入卡（textarea+模式开关+开始按钮）整体移除；左侧新闻块顶部新增金色「＋ 输入新闻源」强入口（副标题「粘贴链接或文本，开启解读」，生成中禁用）。
  - 点击强入口弹出新闻输入弹窗（遮罩 + 卡片：标题「输入新闻源」/ textarea / 快速·深度开关 / 取消·开始解读，开始解读在无有效内容时禁用）；提交即 setInputText + 关弹窗 + 直接 runAnalysis（若当前有进行中任务先 abort）。
  - 点今日快讯任一条也改为弹窗预填（title+summary），可改模式后开始。
  - 圆桌头部 actions 新增主按钮（bk-start-mini）：无内容时「＋ 输入新闻」（开弹窗）/ 生成中「■ 停止」/ 完成后「↻ 再来一轮」/ 出错「↻ 重试」。
  - 已验证：页面 200，bundle 含 bk-news-entry/bk-modal-overlay/openNewsModal，bk-input-card 已从 JSX 移除。
- 2026-08-15（「输入新闻源」入口样式对齐大师PK「邀请一位大师」）：
  - 入口按钮由「圆角大卡(图标+标题+副标题)」改为大师PK 同款：通栏居中单行「✦ 输入新闻源」，透明底、金色文字、1px 金边、圆角 6px、加粗 13px、hover 金色浅底，margin 2px 0 10px。位置仍在左侧新闻块顶部（今日快讯列表上方）。
  - 已验证：页面 200，bundle 含新入口文案，旧 title/hint 类已移除，CSS 已编译。
- 2026-08-15（「输入新闻源」位置调整）：入口按钮从左侧列顶部移到「📰 今日快讯」标题下方、第一条新闻上方（今日快讯列表的头部内），样式不变。
- 2026-08-15（输入新闻源图标 + 默认模式）：「✦ 输入新闻源」图标改为「✎」（铅笔，表示输入/撰写）；新闻解读默认模式由深度改为快速（useState('quick')）。
- 2026-08-15（AI 连接偶发失败：重试加固）：
  - 用户遇到「连接 AI 服务失败（网络异常）」；复测四个方向（quickturn 单轮/总结/深度 gate）均正常，判定为 DeepSeek 连接偶发抖动。
  - callDeepSeek 重试策略由「1 次无间隔」改为「最多 3 次、间隔递增（600ms/1200ms）」，降低偶发网络/排队导致的失败。已验证改后接口正常。
- 2026-08-15（删除底部免责声明）：移除早餐圆桌底部「内容由 AI 基于公开数据生成，仅供学习参考，不构成投资建议。」及 .bk-disclaimer 样式（两处），源码/产物均无残留。
- 2026-08-15（网页结构：左侧树形导航 + 右主区）：
  - 页面结构从「顶部 Tab」改为「左栏侧边栏导航 + 右栏主视区」：新增 .app-shell（224px 导航列 + 1fr 主区），顶部 SceneNav 移除（导航进侧边栏），header 只留标题+操作按钮。
  - 新增 SidebarNav 组件（树形嵌套菜单，可折叠）：👥 大师互动→大师PK（ask）/ 📰 巴菲特的早餐→今日快讯（breakfast，带「新闻解读」角标）/ 🧭 能力专项→基本面研究·技术面研究（disabled + 敬请期待，占位未来扩展）。选中叶子金色高亮；移动端树摊平成横向可滚动。
  - i18n 新增 sidebar* 键（zh/en）。右主区内 main-layout/bk-layout 撑满（不再整页 1300 居中）。
  - 已验证：两 Tab 页面 200，SSR 渲染侧边栏树、选中态正确（ask=大师PK、breakfast=今日快讯），scene-nav 已移除，bundle/css 含新结构。
- 2026-08-15（修正树形导航层级）：用户纠正——选【大师PK】才出现子项「选择成员」；选【巴菲特的早餐】才出现子项「新闻列表」。去掉多余的「大师互动」外层分组和「今日快讯」独立层级；新结构：大师PK→(选中后展开)选择成员 / 巴菲特的早餐→(选中后展开)今日快讯 / 能力专项→基本面·技术面(置灰待上线)。选中模式的分组头金色高亮。已验证 SSR 两 Tab 正确。
- 2026-08-15（树形菜单放弃，改纵向 Tab 导航）：左侧导航简化为「纵向 Tab 切换」——⚔️ 大师PK（默认选中）/ 📰 巴菲特的早餐 / 🧭 能力专项（置灰·敬请期待占位）。删除全部 sb-* 树形样式与组件状态，改用 vt-nav/vt-item；移动端摊平成横向可滚动。已验证 SSR：大师PK 默认 active。
- 2026-08-15（左侧导航收窄）：.app-shell 左列 224px → 168px。
- 2026-08-15（左侧导航极简化）：去掉图标，纯文字纵向 Tab（大师PK 默认 / 巴菲特的早餐 / 能力专项弱化置灰）；选中态改为浅金底+金色字（不再深色填充）；宽度 168px → 120px。
- 2026-08-15（大标题/slogan 移入左侧导航栏顶部）：右头部只留操作按钮（右对齐、变矮）；左栏顶部新增品牌块 .sb-brand（大师吵股 + slogan，下边框分隔，移动端只显示标题）。
- 2026-08-15（右上角按钮移到底部左下角）：移除右区 header，换肤/历史按钮移到左栏底部一行（sb-foot-row），加微信改为单独一行「联系我」按钮（sb-contact，点击弹二维码，弹层向上弹出）；侧栏改 flex 列布局把底部推到最下。
- 2026-08-15（新闻列宽对齐大师列表）：早餐 .bk-layout 左列 300px → 280px，与大师PK .main-layout 左列（280px）一致。
- 2026-08-15（早餐顶栏分离 + 初始座位居中）：「巴菲特带你读新闻」信息行与右侧功能按钮（开始/邀请/换一批）从圆桌卡片中拆出，固定在主区顶部；初始未解读时仅大师座位排在剩余空间垂直居中（.bk-seats-center），解读后座位紧随顶部、下方接解读卡片。
- 2026-08-15（新增两个导航 Tab + 能力页）：
  1. **芒格教你读财报**（tab=munger，组件 MungerFinance + /api/munger）：财报解读（贴链接/文本 → 芒格深入浅出解读，分段加粗+追问）/ 每日知识点（生成 3 条财报投资知识点，像芒格讲课）。
  2. **禅宗说禅看短线**（tab=zen，组件 ZenShortTerm + /api/zen）：输入股票 → resolveSymbols 解析 + 实时行情/大盘 → 「禅宗说禅」大师（缠论禅师，复用 chan_czsc 能力）用缠论做短线分析（结构/关键位/短线倾向/禅式提醒，带"需对照实时K线验证"声明）。
  - 共享 `src/lib/ai.js`（callDeepSeek 3 次重试 + generateJson）；prompts.js 导出 masterProfileLine。导航 5 项：大师PK/巴菲特的早餐/芒格教你读财报/禅宗说禅看短线/能力专项(置灰)。
  - 已验证：两页 200；munger knowledge（3 条）、munger report（697 字芒格式解读+3 追问）、zen（宁德时代缠论分析）均 200。
- 2026-08-15（财报支持上传附件）：芒格页新增「📎 上传附件」——txt/csv/md/json 直接读进输入框；PDF 在**浏览器端用 pdfjs-dist** 抽文本（客户端 worker 正常）再走文本解读；>8MB 拦截。服务端 /api/munger 附件分支只做文本类解码（PDF 不再走后端解析）。已安装 pdfjs-dist（客户端打包正常），移除 pdf-parse。已验证页面 200、txt 附件解读正常。
- 2026-08-15（PDF 附件解析改为独立脚本方案）：
  - 浏览器端 pdfjs 抽文本（new URL worker）在用户机器上失败；`?url` 静态导入又导致构建 500。最终方案：**服务端收到 PDF → 写临时文件 → spawn 独立 Node 脚本 scripts/extract-pdf.mjs（pdfjs-dist legacy，纯 Node 运行，worker 正常）→ 取回文本 → 芒格解读**。绕开 webpack 打包的 worker 问题，无需重启/改配置。
  - 已验证：PDF 上传 200（702 字解读）、txt 上传 200、三个页面均 200。
- 2026-08-15（芒格财报页·举手提问）：解读结果里的「想深挖？」改为可点击追问 + 底部新增「举手提问芒格」输入框；/api/munger 新增 mode='followup'（携带财报要点+芒格前文解读，200-400字回答，可加粗），前端追加问答轮次（loading/失败重试）。已修复 mode 归一化漏掉 followup 的问题。已验证追问接口 200（坏账问题 412 字回答）、页面 200。
- 2026-08-15（禅宗短线没数据：行情源不稳定，加腾讯兜底）：push2.eastmoney.com 单股行情接口在本机网络时好时坏（返回空），导致禅宗分析"数据缺失"。新增腾讯 qt.gtimg.cn 兜底（股票行情 + 上证/深成/创业板指数，国内稳定），push2 失败自动切换。已验证：宁德时代分析引用实时价 393.93、支撑 385-390、压力 400/405。
- 2026-08-15（芒格页输入改为两种方式+补充说明）：财报解读改为「财报链接（支持 .pdf 链接自动解析）+ 📎 附件上传 + 补充说明（非必填）」；路由支持 link 抓取（HTML 抽正文 / .pdf 走脚本）、file 解析、note 合并进报告。修复 useCallback 依赖残留 text 导致的 500。已验证：链接+note、附件+note、页面 200。
- 2026-08-15（二维码被遮挡修复）：二维码弹层从可滚动的左侧栏内部挪到 page-root 顶层（app-shell 之后、其他浮层之前），CSS 改为顶层 fixed（bottom:64px/left:24px/z-index:2100），脱离侧栏滚动与堆叠环境，不再被遮挡。修复过程踩坑：移动时多删了一个 </div> 导致 500，已补回。
- 2026-08-15（新闻源过滤加强）：① 财经信号改为**只看标题**（正文偶发财经词不再误留）；② 补充非财经关键词（监察调查/纪律审查/空袭/真主党/以军/研学/交流活动/两岸/班列/通车/座谈会等），避开价格战/陆家嘴论坛/进博会/冲突等财经词避免误伤。实测 20→15 条，研学论坛/空袭/纪检/班列类已清除。
- 2026-08-15（早餐邀请大师挤一起修复）：空闲时钟 CLOCK_POS 从 4 个位置扩到 6 个（12/3/6/9 + 1:30 + 7:30），加人到 5-6 位不再重叠；位置下标改取模兜底。排查"邀请大师报错"：邀请逻辑/头像文件/渲染均无崩溃点（头像文件齐全），已修可见的拥挤问题，若报错仍在需用户提供具体错误文案。
- 2026-08-15（早餐页去掉邀请大师，固定 9 位）：默认/换一批都随机选 8 位嘉宾（+巴菲特=9 位，块状网格 3x3）；移除「＋ 邀请大师」按钮与 inviteGuest 函数。
- 2026-08-15（9 位大师修正）：有真人头像的流派只有 7 个（A股游资/短线是字母占位被过滤），pickGuestsByStyle(8) 原本最多出 7 位嘉宾。改为「流派不够时从已用流派再补」，凑满 8 位嘉宾（+巴菲特=9 位，块状 3x3）。
- 2026-08-15（早餐页删掉「🎲 换一批」）：移除换一批按钮与 rerollGuests 函数；大师固定随机 9 位（进入即随机）。
- 2026-08-15（同排头像文字不对齐修复）：巴菲特头像比嘉宾大导致下方两行字（姓名/流派）被顶低。同排头像统一大小——解读后一行全部 36px、初始 3x3 块状全部 60px，主持人仍靠金环/金名区分。
- 2026-08-15（新增预置大师「寒武纪的鳄鱼」）：从用户 Flomo 导出（104 条 #寒武纪鳄鱼 笔记、4.6万字）提炼画像，作为平台预置大师加入 BASE_MASTERS（巴菲特/芒格之后），id=crocodile，称号「生产资料猎手」，tag=中国价值，头像 public/avatars/crocodile.svg（深绿+金环+🐊）。profile 的 knowledge 字段浓缩语料：生产资料论/选股八条/道天地将法/中国市场观/操作。全量语料保存在 /tmp/寒武纪鳄鱼-notes.md。踩坑：插入时多拼了个逗号导致页面 500，已修。
- 2026-08-15（芒格页删掉每日知识点模块）：组件移除知识点 tab/生成按钮/结果渲染，路由移除 knowledge 分支；页面只留财报解读（链接/附件/补充说明 + 举手提问）。修了 JSX 残留导致的 500。
- 2026-08-15（新增「大师的选股池」能力项）：
  - 左侧导航新增 📊 大师的选股池（tab=pools），页面左侧池子列表（localStorage 持久化，手动粘贴6位代码新建）+ 右侧详情。
  - 详情：当日涨跌表格（红涨绿跌）+ 区间统计卡片（近30/60/120日）：等权区间涨幅 vs 沪深300、跑赢天数占比、今日涨跌只数、平均上涨天数占比；带「按当前持仓回溯、未考虑调仓」提示。
  - API /api/pools：resolveSymbols 解析 + 腾讯日K（股票 qfq + sh000300），逐日对齐算等权收益与跑赢天数。
  - 已验证：页面 200、3股池接口返回完整统计（等权+2.69% vs 沪深300 -2.45%、跑赢33/60天）；全网抓取大师持仓留作下一步。
- 2026-08-15（选股池升级：预置大师池 + AI 生成）：
  - 图标 📊→🎯；新增 src/data/masterPools.js 预置 10 位大师的 A 股池（巴菲特/芒格/张磊/林园/但斌/冯柳/邓晓峰/张坤/葛卫东/裘国根，按公开资料整理+提示），左侧列表可切换，预置池带「预置」徽章不可删，用户池可删。
  - 新增「🤖 AI 生成」：输入大师关键词 → /api/pools/suggest（DeepSeek）检索/推断 A 股候选池（最多10只+理由+来源标注公开/推测）→ 一键导入。实测「寒武纪的鳄鱼」→ 军工/稀土/垄断央企池（中航沈飞/航发动力/紫金矿业等），source 标「按其风格推测」。
  - 手动粘贴新建保留。已修 zh i18n tabsPools 漏加导致的导航显示 key。
- 2026-08-15（选股池细节优化）：① 隐藏「预置」徽章；② 日期筛选默认 30/60/120天，点「更多」展开 半年/一年/两年/三年（API 天数上限提到 800）；③ 表格全部左对齐；④ 新增「持仓价」可编辑列（手动填入，存 localStorage thinktank_costs，未填显示 —）+「持仓盈亏」列。
  - 长区间数据：东财前复权日K（push2his，快且调权）优先、腾讯兜底（长区间用不复权），返回后按天数截取最近 N 条。已验证 750 天窗口 2023-07→2026-08 正常、统计合理。
- 2026-08-15（选股池两功能重构：手动新建/AI生成 → 导入/搜寻）：
  - 左侧两个按钮取代旧的「手动新建/AI 生成」：📥 导入股票池（Tab 切换「我的股票池/大师的股票池」，大师类型名称栏提示"大师名"，创建自动加「· 选股池」后缀，source 标「手动整理」）+ 🔍 搜寻大师股票池（输入大师关键词 → POST /api/pools/suggest AI 检索/推断 A 股池 → 一键导入）。
  - 旧状态 submitManual/creating/suggestOpen 全部移除，统一 submitImport + runSuggest/importSuggest。
  - 修复 importSuggest 残留的 setSuggestOpen(false) 调用（旧状态已删，点击「导入此池」会抛 setSuggestOpen is not a function）→ 改为 setSearchOpen(false)；同步更新右侧空态占位文案（不再提"新建/AI 生成"）。
  - 已验证：页面 200；/api/pools/suggest（寒武纪的鳄鱼 → 航发动力/北方稀土/高争民爆等 10 只，source 按其风格推测）200；/api/pools 750 天（三年）区间正常（等权 +54.8% vs 沪深300 +21.4%、跑赢 362/750 天）；bundle 无 setSuggestOpen 残留。
- 2026-08-15（选股池导入/搜寻改为右侧抽屉）：左侧两个入口按钮「📥 导入股票池」「🔍 搜寻大师股票池」由并排改上下两行；圆角 999px 胶囊 → 6px（与「邀请一位大师」invite-entry 一致，flex 居中）。点击后在右侧滑出全高抽屉（复用 invite-drawer 结构：遮罩+标题+关闭+可滚动 body，移动端 100vw），抽屉内分别承载导入表单（我的/大师 Tab）与 AI 搜寻表单（关键词→候选池→一键导入）；主区 error 在抽屉打开时改在抽屉内展示。踩坑：node --check 不校验 JSX 标签配对（Node 的 JSX 转换只剥离不校验），锚点替换时漏掉一个 </div>，靠 div 开闭计数发现并补回，SWC 编译通过（页面 200）。已验证 bundle 含 drawer 标记、CSS 含 .sp-side-actions column / .sp-new radius 6px / .sp-form-drawer。
- 2026-08-15（选股池四项细节调整）：① 两个入口按钮的 emoji 图标换成简约线性 SVG（导入=下载进托盘、搜寻=放大镜），stroke=currentColor 随按钮金色；搜寻按钮改浅金底+金边框（.sp-new-ai 由灰字改金色系），两个按钮都呈金色。② 删除顶部简介文案与右侧空态占位文案。③ 进入页面默认选中第一个预置大师池（activeId 初始值 = PRESET_POOLS[0].id，巴菲特·伯克希尔），自动带出行情统计。④ 搜寻无结果时展示空态「未检索到 XX 的选股池」+「去手动导入」按钮（goImportMaster：切到导入抽屉、类型=大师、预填搜索关键词为大师名）。
- 2026-08-15（选股池导入升级：文本/链接提取 + loading 居中）：
  - 新增 /api/pools/extract：POST {text} 或 {url} → AI 提取报道/云文档/网页中的 A 股标的（6位代码+名称，最多30只，去重）；URL 走服务端 fetch（15s 超时 + UA，HTML 剥标签转纯文本）；AI 提取不到时正则兜底扫 6 位 A 股代码（前缀 0/3/4/6/8/9）。实测：纯文本 6/6 全部命中；只写公司名不带代码的报道也正确映射 8/8（宁德时代/隆基/比亚迪/北方稀土/茅台/五粮液/片仔癀/云南白药）。
  - 导入抽屉新增「输入方式」Tab：手动填写（原 6 位代码输入）/ 文本或链接提取（粘贴报道全文或云文档·网页链接 → 「提取股票」→ 提取结果列表可逐条 ✕ 删除 → 「提交到选股池」）；提取为空时给空态引导（换链接/文本或转手动填写）。source 仍可手动填，默认手动导入/手动整理。
  - 「正在拉取行情与统计…」loading 改为右侧区域居中（.sp-loading min-height 320px flex 居中）。
  - 已验证：页面 200；extract 文本/链接两路接口正常；bundle/CSS 均含新标记。
- 2026-08-15（选股池导入抽屉简化：删掉名称/来源输入框）：删除「池子名称」「来源」两个输入框；池子名称改为自动生成（nextPoolName：从搜寻跳转来的大师池保留大师名+「· 选股池」，其余按「我的股票池 N / 大师的股票池 N」递增），来源自动标注（手动=手动导入/手动整理，提取=接口返回的文本提取/链接提取）；submitImport/submitExtracted 去掉名称必填校验。
- 2026-08-15（提取链接报错细化）：/api/pools/extract 链接抓取错误分类——超时（15s）提示「网站响应慢或需登录/验证码」；打开成功但正文过短（<40字符，登录墙/JS渲染）单独提示「需登录或脚本渲染」；均引导复制正文粘贴。
- 2026-08-15（导入区分「我的/大师」：大师类型先选具体大师）：导入抽屉在「大师的股票池」类型下新增「选择大师」下拉（预置 10 位池大师短名 + 寒武纪的鳄鱼 + 自定义…，自定义显示名称输入框）；未选大师提交时报「请先选择大师」；我的股票池无需选择直接建。池名取所选大师名+「· 选股池」（如 巴菲特 · 选股池）。从搜寻跳转（goImportMaster）自动映射：命中预置选项直接选中，否则落到自定义并预填搜索词。masterSelect/customMaster 替代原 form.name 承载大师名。
- 2026-08-15（选中态颜色加深，与功能按钮区分）：新增 --accent-bg-strong 变量（暗色 0.20 / 白 0.13 / 浅色 0.16），选中态统一改为「金色实线边框 + 深金底 + 柔和阴影」：① 大师的选股池 .sp-pool.active（原 --accent-bg 淡底，与「搜寻大师股票池」按钮同色易混淆）；② 巴菲特的早餐新闻行新增 .bk-news-row.active（组件加 activeNewsId 状态，点击新闻行即持久高亮，标题转深金加粗）。hover 仍用淡 --accent-bg。
- 2026-08-15（大师选择器收紧：去掉自定义，仅大师PK名单）：导入大师股票池时「选择大师」下拉去掉「自定义…」选项与自定义名称输入框；选项改为仅来自大师PK现役大师名单 PRESET_MASTERS（72位，含巴菲特/芒格/寒武纪的鳄鱼/张磊/冯柳/邓晓峰/张坤/游资等）。goImportMaster 模糊匹配名单（如搜「巴菲特」→ 选中「沃伦·巴菲特」），名单外关键词不再预填，需用户手动从名单选。另：本机 dev server 曾停止导致 404/连不上，已重启（npm run dev）。
- 2026-08-15（搜寻大师股票池改为「只查证不编造」）：① 后端 /api/pools/suggest 重写——预置池大师（10位，如巴菲特/张磊/林园）确定性命中直接返回公开资料整理的池子（匹配收紧：精确/相近叫法如「沃伦·巴菲特」/标签命中如「高瓴」，杜绝「巴菲特的小舅子」误命中）；非预置走 AI 严格查证（仅返回可查证的公开持仓，禁止按风格推测，非真实投资人物返回空）；② 所有候选代码用腾讯行情逐只校验真实存在（GBK 解码取真实名；批量接口连续请求会截断，改逐只并发请求），滤掉编造代码；③ 前端搜索结果每行加 ✕ 删除按钮，「导入此池」仅导入剩余标的、删空后禁用；区分「搜不到（不编造）」与「已移除全部标的」两种空态。实测：巴菲特→比亚迪、张磊→5只、高瓴→张磊池、巴菲特的小舅子→空、张三丰炒股→空。
- 2026-08-15（手动导入支持股票名称）：之前「手动填写」只认 6 位代码，用户贴股票名称全被过滤。新增 /api/pools/resolve-names（东财 suggest 逐只解析：去 XD/XR/DR 前缀与空格，A股过滤兼容 Classify=AStock 与数字 23，精确匹配优先+唯一包含匹配兜底，并发 10）；前端手动填写改为「解析并预览 → 可逐条删除 → 创建股票池」，解析失败的名称单独提示未纳入。实测用户 63 只名单（含 安 纳 达 / XD中国铝 / ST应急 / 科创板新股）63/63 全部解析成功。
- 2026-08-15（名称解析修复：带空格名称被拆碎）：用户名单里「安 纳 达」因按空格拆分变成「安/纳/达」单字导致未识别。修复：/api/pools/resolve-names 新增 { text } 入参，后端智能拆分——按换行/逗号/顿号/分号分行；一行全为6位代码则拆代码；一行多个≥2字名称则各自成条目；含单字碎片（安 纳 达）则去空格合并成一个名称再解析。前端 parseManual 改为直接发送整段原文。实测：安 纳 达→安纳达、五 粮 液→五粮液、XD中国铝/ST应急/科创板新股正常、同行「齐翔腾达 002408」取代码、完整63只 missing=0。
- 2026-08-15（名称解析强规则归一化）：normalizeName 升级为强规则——去除全部空白变体（半角/全角空格、Tab、NBSP）与不可见字符（零宽 U+200B-200F、BOM、软连字符、U+2060）；括号转空格（齐翔腾达(002408)→提取代码）；剥离新股/除权/特殊前后缀（N/C/XD/XR/DR/S，ST/*ST 保留，-U/-W 后缀）；短名≥2字允许唯一包含匹配。实测 9 种刁钻输入（全角空格/零宽/括号代码/N中巨芯/百济神州-U/茅台/ST应急/XD中国铝/tab 名称+代码）全部识别；完整 63 只名单 missing=0。兜底：识别不了的始终进「未识别」名单展示，绝不静默丢弃。
- 2026-08-15（选股池细节两处）：① 池子列表排序改为用户导入/新建的池子排最前（[...userPools, ...PRESET_POOLS]）；② 「正在拉取行情与统计」加载态升级——放大镜 SVG 左右摆动动画（sp-scan 1.5s）+ 文字 15px 加粗金色 + 三个闪烁圆点（sp-blink），整体更醒目。
- 2026-08-15（选股池左侧列表全部可删除）：预置大师池也支持删除（隐藏），localStorage thinktank_hidden_presets 持久化；pools = [...userPools, ...PRESET_POOLS.filter(未隐藏)]；删除当前选中项后自动落到列表第一项；删除按钮对所有池子显示。
- 2026-08-15（修复：刷新后导入的池子丢失）：根因是挂载时 saveUserPools 在读取 localStorage 之前就用初始空数组覆盖写入（useEffect 竞态），某些刷新时机下把已保存数据冲掉。修复：新增 hydrated 标记，先一次加载 userPools/hiddenPresetIds/costs 并置 hydrated=true，加载完成前禁止写 localStorage（save 效果仅在 hydrated 后执行）。
- 2026-08-15（选股池短周期统计：默认今天/昨天/本周）：右上角日期选择器新增「今天/昨天/本周」置顶（默认选中今天，收起时仅显示这三项，更多展开 30/60/120天/半年/一年/两年/三年）。/api/pools 新增 short 统计（barsPeriods 按日K计算每只/指数今天、昨天、本周收益，本周=最近周一至今，等权+涨跌只数+日期）；今天非交易日时自动取最近交易日，前端卡片标签显示「最近交易日 · MM-DD」。默认视图展示 今天/昨天/本周 三张卡（选中项高亮），区间选择仍显示原区间统计。实测 600519/300750/000001 三股短周期数据正常（今日 08-14 收盘、昨日 08-13、本周）。
- 2026-08-15（日期「更多」改为下拉枚举）：去掉展开成一行日期按钮的方式；「更多 ▾」点击后从右侧弹出下拉菜单（.sp-days-menu，含 30/60/120天/半年/一年/两年/三年），选中即收起；选中区间后「更多」按钮显示当前值（如「60天 ▾」金色）；点外部遮罩关闭。今天/昨天/本周仍为常驻按钮。
- 2026-08-16（修复：导入纯代码查不出名称）：根因① resolve-names 接口对纯 6 位代码直接返回 name='' 不查名；② marketData.resolveSymbols 对纯代码只推导 secid 不带名，且 LLM/词典路径可能把名称设成代码本身（002408→"002408"）。修复：新增导出 fetchACodeName（腾讯行情 qt.gtimg.cn GBK 解码取官方名）；resolve-names 纯代码走它补名；resolveSymbols 返回前统一兜底——CN 标的名称缺失或等于代码本身时用行情补真实名。实测 8 只纯代码（齐翔腾达/贵州茅台/宁德时代/振华新材/中国铝业/五粮液/平安银行/比亚迪）全部带出名称。
- 2026-08-16（选股池拉取提速）：根因① resolveSymbols 对每只纯 6 位代码也调 DeepSeek 做公司名提取（首载每池 ~5s，缓存1h）→ 纯代码直接跳过 AI 与公司名启发式提取，走代码解析+行情补名；② 东财 K 线接口（push2his）在本机网络时好时坏，单只最多可干等 15s → fetchEmKline 超时收紧 3.5s，fetchKline 改「东财优先 + 1.2s 未响应即并行发腾讯兜底」（正常仅 1 请求，东财挂时 ~1.5s 内拿到腾讯数据）。实测 18 只：修复前 ~5s+，修复后 0.66s、名称价格全完整。注：连续高频压测会触发行情源限流导致偶发缺价，正常使用无碍。
- 2026-08-16（待办：UI/设计优化参考 refero 模板库）：浏览 refero.design 模板库后，已给「大师吵股」沉淀一套可落地的设计优化建议，**暂不动手**，后续用户再次提及 UI/设计优化时提醒其参考：
  - 重点参考 Origin Financial（金融 dark：近黑画布 + 衬线 300 细字重 96px 巨型标题、等宽大写数据标签、白底黑字 8px 主按钮、无阴影扁平色块卡）。
  - 其次 Peak Design（衬线斜体标题 + 压缩大写标签的编辑对比、整页黑白交替、单一强调色）与 Hyer Aviation（超大字重极紧字距、全胶囊按钮 + 直角卡、无阴影）。
  - 通用纪律：圆角要么 0-8px 要么全胶囊，不搞中间值；大标题用细字重轻声权威；靠 1px hairline 边框分层、不靠阴影；保留暖米白 + 暗金基底，暗金只用于关键标题/主 CTA。
  - 落地页面待定（大师的选股池 / 巴菲特的早餐 / 大师PK 三选一），动手前先与用户确认。
- 2026-08-16（选股池多轮修复 + 新浪行情兜底 + 区间口径统一 + 整体检查）：
  - 默认选中修复：刷新后默认选中列表第一项（activeId 初始 null，hydration 完成后再落 pools[0]），不再固定落在预置池第二条（巴菲特）。
  - 短周期默认与选中态：非交易日（周末）默认选中「本周」，「今天」卡不再默认高亮；今天/昨天/本周三个数据框去掉选中态（仅保留顶部日期按钮选中态）。
  - 「本周」日期标注改为区间：「周一 ~ 最后交易日」（如 08-10 ~ 08-14），不再只标单日。
  - 行情兜底：新增新浪日K（fetchSinaKline）作第三兜底（东财→腾讯→新浪），解决东财空/腾讯 WAF 风控导致的股价全空；新浪 JSONP 用 indexOf/lastIndexOf 截取括号解析（正则 /\(\[(.*)\]\)/s 对该响应不稳定）。
  - 区间口径统一：接口新增 period 参数 + sliceWindow 按选中周期截取窗口；表格「区间涨幅/上涨天数」分母 = 选中区间交易日数（本周=5、今天/昨天=1、30/60/120/250/500/750 精确对齐）；「本周」涨幅口径改为「上周五收盘→本周最后交易日」（与卡片一致）；跑赢大盘天数分母对齐；区间视图「今日上涨/下跌」→「区间内上涨/下跌」（按区间涨幅统计 upInRange/downInRange）；indexRet 按选中窗口计算。
  - 整体检查：npm run build 通过；无硬编码密钥；首页/早餐/大师PK/财报/禅/选股池 5 Tab 冒烟测试无 JS 报错；resolve-names/suggest/长区间（750天）接口正常；修复 data-theme hydration 警告（html 加 suppressHydrationWarning）。
- 2026-08-16（预置池：新增寒武纪的鳄鱼 + 巴菲特池扩充为真实持仓 + 美股行情支持）：
  - 新增预置池「寒武纪的鳄鱼 · 生产资料池」（65 只）：来自用户 flomo 笔记（标签#寒武纪鳄鱼，含理念+具体标的：中钨高新/东方钽业/金钼股份/锡业股份/株冶集团/国泰集团/凯龙股份/雪峰科技/高争民爆/巨化股份等）+ 用户手动整理的 63 只名单（央企资源/民爆/军工/化工），OCR 确认笔记截图无持仓清单。
  - 巴菲特池扩充：由仅比亚迪 1 只 → 13 只，按伯克希尔 2026-06-30 13F（8/14 披露）：苹果/美国运通/谷歌/可口可乐/美国银行/雪佛龙/西方石油/安达保险/穆迪/卡夫亨氏/达美航空/莱纳 + 比亚迪(A股映射)。
  - 美股行情支持：选股池 K 线链美股仅走东财（105/106 secid 原生支持）；腾讯美股 K 线接口只回首尾 2 条不可用、新浪美股 Service not valid、Yahoo 被墙 → 均防护返回 null，避免误用残缺数据；A 股仍东财→腾讯→新浪三级兜底。注意：东财限流时美股显示「无行情数据」，恢复后自动补上。
  - resolveSymbols 优化：纯美股代码（AAPL 等）跳过 LLM 公司名提取，直接东财搜索解析（首载提速）。
  - 修复 bug：①选股池接口股票上限 50 → 100（65 只池子只处理前 50）；②loadDetail 竞态——大池子加载慢时切池，旧响应覆盖新池子（加 loadSeq 请求序号守卫）；③resolveName/resolveTicker 东财搜索偶发返回空被当成成功缓存 24h 毒化（CB/MCO 消失）→ 空结果改按错误缓存（短 TTL 1min）。
  - 验证：寒武纪 65 只全有行情、巴菲特 13 只解析正确（美股价格待东财恢复）；build 通过；无 JS 报错。
- 2026-08-16（工作约定）：用户要求——代码改完**不要急着推送到 GitHub**，等用户明确通知「推送」再执行 `git push`；本地可保留 commit 供 review/回滚。
- 2026-08-16（持仓价默认预填）：持仓价列——优先取用户已保存的成本价；未保存时若有行情（现价可从网上查到）则默认用现价填入、可手动修改；无行情（如美股限流期间）则留空由用户手动填。持仓盈亏按「已保存成本 ?? 现价」计算（未保存时默认 0%）。
- 2026-08-16（持仓价修正 + 布局修复）：
  - 纠正：持仓价默认值不是现价，而是「预置池已知的持仓价」（公开报道的估算成本）。巴菲特池填入 4 只有公开成本价的重仓股：AAPL≈35（2021股东信披露）、KO≈3.25、AXP≈8.49、MCO≈10.05（均为美元，13F 不披露成本，属公开报道估算）；其余查不到的（美银/雪佛龙/西方石油/谷歌/达美/莱纳/比亚迪等）留空，用户手动填。优先级：用户已保存成本 > 池子已知持仓价 > 空。
  - 布局修复：巴菲特池日期组件被挤到第二行——.sp-detail-head flex-wrap:wrap 改 nowrap，左块 flex:1+min-width:0，日期组件 flex-shrink:0，保持右上角同行。
- 2026-08-16（选股池左侧列表滚动修复）：左侧大师/池子列表原先仅 sticky、无独立滚动容器，内容超一屏时滚轮会带动整个页面（右侧表格跟着滚）。修复：.sp-side 加 max-height: calc(100vh-40px) + overflow-y:auto + overscroll-behavior:contain，左侧独立滚动、页面不被带动。已验证。
- 2026-08-16（预置池精简为 5 个 + 新增段永平池）：
  - 按用户要求，默认预置池只保留 5 个：巴菲特·伯克希尔、寒武纪的鳄鱼·生产资料池、林园、但斌·东方港湾、段永平·H&H（新增）；移除芒格/张磊/冯柳/邓晓峰/张坤/葛卫东/裘国根。
  - 段永平池 8 只：AAPL、伯克希尔(BRK-B)、PDD、TSLA、GOOG、BABA、00700(腾讯HK)、600519(茅台)，依据 H&H 2026Q2 13F + 访谈自述核心（苹果/腾讯/茅台）。
  - 修复解析稳定性：resolveSymbols 整串命中词典（如「伯克希尔」）时跳过 LLM、以词典为准——否则 LLM/东财搜索会把伯克希尔解析成港股 07777 或不稳定（BRK.B/BRK-B 直接搜索会误匹配壁仞科技 06082）。
- 2026-08-16（预置池名称精简）：去掉大师名旁的小标题（如「· 伯克希尔」「· 东方港湾」「· H&H」「· 生产资料池」），列表/详情标题只显示大师名：巴菲特/寒武纪的鳄鱼/林园/但斌/段永平。
- 2026-08-16（新增 Dang大 / MR Dang 大师 + 选股池）：
  - 主大师库（masters.js BASE_MASTERS）新增「Dang大」(id: dang, tag 周期)：复用 presetMasters.js 里已有的 Dang大 画像（知乎金融大V、周期有色猎手、CPA、重安全边际）。大师总数 72→73。
  - 选股池新增「Dang大」预置池 21 只：紫金矿业/盐湖股份/云天化/中国宏桥(HK 01378)/新研股份/宏桥控股(002379)/宝丰能源/中金公司(601995)/南山铝业/大参林/九华旅游/国盾量子/同力股份(北交所 920599)/中核科技/东兴证券/佰维存储/渤海租赁/桐昆股份/兴业银锡/中国神华/华夏银行。「银发银行」无法识别，待用户确认后补充。
  - 北交所支持：resolveSymbols 纯代码识别加 4/8/9 开头；fetchACodeName 名称查询加 bj 前缀；pools tencentCode 加 bj 前缀（东财 secid 0.920599 原生支持）。
  - 注意：大师列表英文界面显示 nameEn（MR Dang），中文界面显示 Dang大；tag 必须用 masterGroups.js 里的合法 key（周期），否则被归入「其他」。
- 2026-08-16（大师PK 大师列表搜索）：在流派筛选与大师列表之间新增紧凑搜索框（放大镜图标 + 一键清空），按 名称/英文名/称号/风格/流派 实时过滤；i18n 增加 searchMasters 文案；CSS .master-search 圆角胶囊样式与整体一致。已验证：搜 Dang→MR Dang、搜 周期→周期流派、清空恢复 73 位。
- 2026-08-16（搜索框位置与样式调整）：大师PK 搜索框从流派筛选下方移到「邀请一位大师」按钮正下方；样式从白底胶囊改为与 invite-entry 同款（透明底 + accent 金边 + 6px 圆角 + 金色图标/占位符，hover/focus 金色浅底）。
- 2026-08-16（大师PK 侧栏滚动穿透修复）：搜索后大师列表变短，侧栏不再可内部滚动，滚轮会直接滚到页面导致右侧讨论区跟着动。修复：.sidebar 加 overscroll-behavior: contain，阻止滚动链式传导到页面（长/短列表均验证：页面 scrollY 保持 0）。
- 2026-08-16（选股池默认日期改回今天）：之前为避免「最近交易日」卡片默认高亮，周末默认选中本周；后来卡片高亮已全部去掉，故默认恢复为「今天」（非交易日数据自动取最近交易日，如 今天·08-14）。已验证默认按钮高亮为「今天」。
- 2026-08-16（选股池三处数据显示调整）：
  1. 中钢国际(000928)现价：接口实测可取到（4.97），此前为行情源偶发限流的瞬时失败，刷新即可，非系统性 bug。
  2. 卡片统计布局：今天/昨天/本周卡片的「X 涨 / Y 跌」从数值下方子行移到与数值同一行、右对齐（.sp-stat-val-row + .sp-stat-count）。
  3. 对比指数：沪深300 → 上证指数（接口 1.000300 → 1.000001，文案「vs 沪深300」→「vs 上证指数」）。
- 2026-08-16（选股池背景）：切换到「大师的选股池」(tab=pools) 时背景图使用 /bg-debate.png，其余设置与大师PK/财报等默认一致（滤镜/遮罩/透明度不变）。已验证各 Tab：PK→bg-argue、早餐→bg-breakfast、财报→bg-munger、禅→bg-argue、选股池→bg-debate。
- 2026-08-16（反扒 + SEO）：
  - 反扒①API 限流：新增 src/lib/rateLimit.js（进程内 IP+路由 滑动窗口），13 个 API 路由接入（chat20/breakfast10/munger10/zen10/virtual-master15/context30/explain20/match-masters30/news30/pools30/extract15/resolve-names20/suggest10，单位 次/分钟）；超限返回 429 + Retry-After。注意：Vercel 无服务器多实例，进程内计数仅基线防护，生产建议叠加 Cloudflare/Upstash。
  - 反扒②next.config 显式 productionBrowserSourceMaps:false。
  - 反扒③防提示词泄漏：新增 src/lib/security.js 的 SYSTEM_GUARD，在 chat/breakfast/munger/zen 的消息入口注入 system 保密指令。
  - 反扒结论：核心「事件穿透框架」(src/lib/framework.js) 与大师PK提示词 (src/lib/prompts.js) 目前在客户端 bundle（客户端驱动多步调用），可被扒；真正的根治是把编排/提示词移到服务端（建议后续做）。
  - SEO：layout.js 元数据（title/description/keywords/OG/Twitter）纳入 5 项能力；新增 JSON-LD（WebSite + WebApplication + ItemList 能力列表）；sitemap 加入 /breakfast（priority 0.8）。已验证 sitemap.xml、JSON-LD 渲染、限流 429。
- 2026-08-16（自建服务器/百度SEO 准备）：用户想拥有自己的服务器并在百度站长平台提交 sitemap（外部账户操作需用户本人，我备好一切本地可做项）：
  - next.config 开启 output:'standalone'（Docker 部署用，Vercel 兼容；已验证 .next/standalone 生成）
  - 新增 Dockerfile / .dockerignore / docker-compose.yml / deploy/nginx.conf.example / scripts/baidu-push.sh（百度主动推送，BAIDU_SITE_URL + BAIDU_PUSH_TOKEN 环境变量）/ DEPLOY.md（服务器购买建议[香港/海外免备案+Cloudflare]、Docker 部署、Nginx+HTTPS、百度 sitemap 提交与主动推送、Google Search Console）。
  - 待用户提供：百度 HTML 验证 meta 的 content 值（替换 layout.js 里的旧占位 codeva 值）。
- 2026-08-16（推送部署 yieldglide.com）：用户确认后推送 14 个本地提交（79a530f..744e82c），Vercel 自动部署成功。已线上验证：sitemap 含 https://yieldglide.com 与 /breakfast；新元数据标题上线；JSON-LD 为 WebSite+WebApplication+ItemList。百度后台用户可提交 sitemap 并做 API 主动推送。
- 2026-08-16（百度收录实操）：通过浏览器扩展认领用户 Chrome 中的百度站长后台标签页（站点 https://www.yieldglide.com，带 www），并完成：
  - API 主动推送：提交 https://www.yieldglide.com/ 与 /breakfast，返回 success:2（百度规则：有跳转提交跳转后链接；www 301 到不带 www 主域）。
  - sitemap 提交被卡：该站点无 ICP 备案号 → 今日 sitemap 配额 0，输入框禁用，无法提交；备案号可提高配额。
  - 结论：无备案时靠 API 推送即可收录；日后有备案号再补 sitemap。另提示：百度注册的是 www 站点，主域实际为不带 www 的 yieldglide.com（www 301），可考虑在百度再添加验证不带 www 的站点。
  - 备注：浏览器操控用的是 codex browser-client（chrome extension, user.openTabs/claimTab + playwright API）。
- 2026-08-16（百度添加不带www站点：进度）：
  - 已注册 https://yieldglide.com（协议 https、领域金融），验证文件 baidu_verify_codeva-yLkIid7GFu.html 内容已改为百度官方 32 位哈希（83f37ae8a39afcfac38c84ca152bc63e，与下载原版逐字节一致），已部署上线、HTTP 200、百度爬虫 UA 可访问。
  - 状态：站点仍显示「未验证」；自动化多次点「完成验证」未确认（百度反自动化滑块验证 + 页面 ERR_EMPTY_RESPONSE 连接波动）。待用户在 Chrome 手动完成验证；若仍失败，备用方案=改用 HTML标签验证（百度给 meta code，加到 layout.js 再部署）。
  - 经验：百度「文件验证」的文件内容是 32 位哈希（不是 meta 标签格式），务必下载官方文件逐字节替换。
- 2026-08-16（百度不带www站点验证：第二次失败原因=连接不上）：
  - 百度报错「无法连接到您网站的服务器，网络或线路（网通电信）问题」。文件内容已正确，问题在百度大陆爬虫 → 海外服务器（Vercel+Cloudflare）的线路连通性。
  - 待办：①用户检查 Cloudflare 安全设置（Bot Fight Mode / Under Attack 关闭，允许 Baiduspider）；②过段时间重试验证；③若持续失败，考虑中国大陆可达的托管/CDN（需备案）或接受主动推送慢收录。
- 2026-08-16（百度验证第三次排查：Cloudflare 未拦截百度爬虫）：
  - 模拟 Baiduspider UA 连续 5 次抓取首页与验证文件均 HTTP 200，无任何 cf 拦截特征（无 403/挑战页/Just a moment）。结论：Cloudflare 没有拦截百度，报错「无法连接」= 百度大陆爬虫 → 海外服务器(Vercel+Cloudflare) 的线路连通问题（百度自己也提示网通电信线路）。
  - Cloudflare 后台自动导航受阻（SPA 把 /security/* 都重定向到 /access），未能逐项查看 Bot Fight Mode，但外测已排除拦截可能。
  - 方案：①过段时间重试百度验证（线路波动可能恢复）；②若需稳定被百度收录，需中国大陆可达托管/CDN（需 ICP 备案）；③Google/Bing 收录不受影响。
- 待办（用户确认暂缓）：百度「不带 www 站点」https://yieldglide.com 验证未通过——原因=百度大陆爬虫连不上海外服务器（Vercel+Cloudflare 线路问题），非配置错误、无任何惩罚后果，仅该站点无法使用 sitemap/API 推送等站长工具（www 站点已验证、不受影响）。后续在网络较好时段重试：站点管理 → https://yieldglide.com → 验证站点 → 点击这里 → 完成验证。若多次失败，长期方案=中国大陆可达托管/CDN（需 ICP 备案）。验证文件 baidu_verify_codeva-yLkIid7GFu.html 已上线保留。
- 2026-08-16（推送状态）：用户确认推送后，GitHub（github.com:443）持续连接超时（api.github.com 正常，属线路波动）。本地 4 个提交（8638b1d/e276bde/a12b186/159a178，均为百度验证日志）安全保留，待网络恢复后执行 git push origin main。
- 2026-08-16（生产环境美股无数据修复）：根因=美股/港股 K 线只靠东财，而东财在 Vercel 海外服务器被屏蔽（本地正常、生产 12 只美股全无数据，仅 A 股正常）。修复=新增 fetchYahooKline（yahoo-finance2 chart，美股 105/106、港股 116→xxxx.HK），在东财失败后兜底（腾讯/新浪不支持美股/港股）。本地因中国 IP 无法访问 Yahoo，需部署后在生产验证。已验证构建通过。
- 2026-08-16（美股无数据修复·第二版）：Yahoo 从 Vercel 数据中心 IP 可能也被限 → 新增 Nasdaq 官方历史日K（api.nasdaq.com/api/quote/{code}/historical，本地直连可用、美国源不拦数据中心 IP，需 UA+Origin+Referer 头，返回倒序需 reverse）。美股链=东财→Nasdaq→Yahoo；港股链=东财→Yahoo。另加 lastUSKlineErr 诊断（无数据时错误里带原因，便于生产排查）。本地实测 AAPL 305.93 / KO 87.71 恢复。
- 2026-08-16（生产验证）：Nasdaq 兜底部署后，巴菲特池 13/13 全部有行情（比亚迪88.9 / AAPL305.93 / AXP342.48 / GOOGL345.9 / KO87.71 / BAC64.49 / CVX200 / OXY58.36 / CB343.64 / MCO484.96 / KHC25.51 / DAL89.35 / LEN86.83）。美股问题解决。注：港股（腾讯/中国宏桥）仍依赖 Yahoo，若生产也拿不到后续再补源。
- 2026-08-17（限流阈值放宽）：用户正常使用时触发「请求过于频繁」→ 各接口限流值上调：AI 接口 10-20→30-40次/分，数据接口 30→60-120次/分（news/pools 120、context/match-masters 90、resolve-names/explain 60、chat 40、breakfast/munger/zen/virtual-master/suggest 30、extract 40）。批量抓取仍会被挡，正常浏览不受影响。

---

## 2026-08-22 · 登录注册 + 我的股票池云端同步（Supabase）

- **目标**：注册/登录，用于把「我的股票池」同步到云端；API Key 仍只留本机。
- **Supabase 配置**（已确认）：
  - Project URL: `https://iwdngiqxugnswxqgetrs.supabase.co`
  - anon key: `sb_publishable_C_uN-...`（存 `.env.local`，已被 gitignore，不入库）
  - **Confirm email 已关闭**（在 Auth → Sign In / Providers 里关掉）→ 注册即自动登录
- **已执行**：
  - `supabase/schema.sql` 已在 SQL Editor 运行成功（建 `user_stock_pools` + `profiles` 表，RLS 行级安全，注册触发器，授权）
  - 代码：`src/lib/supabaseClient.js`、`src/lib/authProvider.js`、`src/lib/userPools.js`、`src/components/AuthModal.js`
  - 入口：桌面端左下角 / 移动端顶部「登录/注册」按钮
- **验证通过**：注册即自动登录；anon key 读不到任何表（RLS 生效）；登录后能读到自己的股票池；测试账号已清理。
- **待部署**：`git push` 已推 GitHub（e513f90）。Vercel 需填 `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`。
- ⚠️ 测试账号已删除；生产需注意用户在审核/敏感信息上的隐私提示。

## 2026-08-30 · 新增「纳瓦尔的知识学堂」栏目（tab=naval）

- **目标**：新栏目「纳瓦尔的知识学堂」，财务/投资知识点深入浅出讲解 + 每日投资知识点（迁移 Codex 自动化 automation-2「每日投资知识点」）。
- **模块1 知识点提问**：输入概念 → 纳瓦尔人设深入浅出讲解（生活化直觉 + 公式算例 + 真实数据锚点 + 常见误区 + 适用/局限），可追问。
- **模块2 每日知识点**：按日期出「第XXXX.XX.XX期」，每天 3 个指标（五段结构：一句话核心/关键公式+实战锚点/深度洞察/适用场景/缺陷与例外），开头揭晓上一期小测验答案并回扣洞察，结尾出 1 道新题（答案下期揭晓），避开已讲指标；历史期数全部访客可看。
- **存储**：Supabase 新表 `public.daily_knowledge_issues`（公共可读；RLS 仅允许写入"当天"这一期；历史由种子 SQL 导入）；未配置/表缺失时前端 localStorage 兜底。
- **代码**：`src/lib/navalPrompts.js`（提示词库）、`src/app/api/naval/{ask,daily,issues}/route.js`、`src/lib/navalDb.js`（服务端存储助手）、`src/components/NavalAcademy.js`；接线 `page.js`/`SidebarNav`/`MobileShell`/`FeatureHall`/i18n/`page.css`/`layout.js` SEO。
- **历史期数**：`scripts/build-naval-seed.mjs` 从 Codex 自动化存档（~/Documents/Codex/…/outputs/*.md + memory.md）解析生成 `supabase/seed_naval_issues.sql`，共 16 期（2026-08-08 ~ 08-29）。
- **验证**：`npm run build` 通过；本地实测 `/api/naval/ask`（正常返回纳瓦尔讲解）、`/api/naval/daily`（成功生成第2026.08.30期）、`/api/naval/issues`（表未建时返回 local 兜底）。
- **待执行（用户）**：Supabase SQL Editor 依次运行 `supabase/schema.sql`（建表）与 `supabase/seed_naval_issues.sql`（16 期历史）；或用 PAT 跑 `node scripts/supabase-run-sql.mjs`。

## 2026-08-30 · 纳瓦尔知识学堂 · 交互优化（5 项）
- ① 回答后提供「⚡ 快捷追问」：AI 返回 followUps 以按钮形式一键追问。
- ② 词条收录：回答可「💾 收录为词条」（从问题自动提炼词条名），也可「＋ 添加词条」手动收录（调 AI 生成讲解）；词条库显示在【知识点提问】上方，点击词条即回显该问答；词条缓存在本机 localStorage（thinktank_naval_terms）。
- ③ 举手提问：回答卡片加「✋ 举手提问」，复用其它模块 AskDrawer（与纳瓦尔单聊，可多轮）；/api/naval/ask 支持 context 传入对话上下文。
- ④ 背景替换为纳瓦尔照片（public/bg-naval.jpg，处理策略同其它模块：bg-master-layer 里按 tab 切换 img）。
- ⑤ 栏目改名「纳瓦尔的知识学堂」→「纳瓦尔知识学堂」（i18n / layout SEO / JSON-LD）。
- 布局：知识点提问/每日知识点改为「巴菲特的早餐」式双栏（左栏 280px 页签+列表 + 右侧内容区）；历史提问移入左栏。
- 修复：提问历史/词条读取 localStorage 导致的 hydration 报错（改为挂载后加载）。

## 2026-08-30 · 纳瓦尔知识学堂 · 词条功能重构
- 词条改为「先存名字、讲解按需生成」：添加词条（右键 / ＋ 添加 / 词条库弹窗内）只保存 { name, at }，不再立即调 AI 生成讲解；讲解在词条库弹窗点击时懒生成并缓存（content/keyPoint）。
- 词条库不再堆在左栏：左栏只留紧凑入口「📚 词条库（N）＋ 添加 / 查看全部词条 ›」；新增 TermLibraryModal 弹窗（可搜索 + 滚动 + 点击生成讲解），支持 100+ 词条。
- 新增 src/lib/navalTerms.js（loadTerms/saveTerms/upsertTerm/updateTermContent，本机 localStorage）。
- 修复：右键菜单项被 document mousedown 先关闭导致点击不生效（改为菜单内 mousedown 不关闭）。
- 复用：左栏「＋ 添加」、右键、词条库弹窗共用全局 TermAddModal（naval:add-term 事件）；全局右键菜单 TermAddModal 已在 page.js。

## 2026-08-30 · 词条库云端同步 + 未登录提示注册
- 新增 Supabase 表 `public.user_terms`（每用户一行 terms jsonb，RLS 仅本人可读写；需在 SQL Editor 运行 schema.sql 新增段）。
- 词条库云端同步：登录后打开词条库 → 合并本地+云端（syncTermsOnLogin），新增/删除/生成讲解均实时推上云（pushTermsCloud）；未登录仅存本机。
- 未登录查看词条库 → 抽屉顶部显示「🔒 登录后词条会云端保存，换设备不丢失」+「去登录/注册」按钮（dispatch 'open-auth'，page.js 监听打开登录弹窗）。
- 全局右键/「＋添加」/回答「收录为词条」也接入登录态推云；表未建时静默降级为本地。

## 2026-08-30 · 新增「求大师评价我的票」心理按摩 + 推送 GitHub
- 我的股票池 tab：用「🙏 求大师评价我的票」替换「搜寻大师股票池」（后者仅保留在「大师的股票池」tab）
- 随机邀请多位大师，结合最新行情夸赞持仓 + 略带一句风险；prompt 要求风趣幽默、接地气
- 点评结果按股票池 id 持久化到 localStorage（thinktank_review_cache），刷新/切换后打开直接恢复，点「再换一批大师」才重新生成
- 点评直接在右侧内容区展示（替代浮层抽屉），头部只保留「大师们轮流点评 · 心理按摩」，无返回箭头/序号徽章
- 修复：导入/创建股票池后左侧列表立即刷新（onCreated 重新 loadUserPools）
- 新增接口 `src/app/api/pools/review/route.js`
- 代码已 commit + push 到 GitHub main（fec0389）；Vercel 已绑定仓库，push 自动部署。

## 2026-08-31 · 求大师评价我的票 文案 + 纳瓦尔每日揭晓带题目 + 免费配额防无痕绕过
- 点评视图头部文案改为「大师评价我的持仓」（原「大师们轮流点评 · 心理按摩」）。
- 纳瓦尔每日知识点：本期揭晓上期答案时，先复述上期题目再给答案（buildDailyPrompt 指令 + 格式示例更新，prompt 已含上期题目/答案供引用）。
- 免费体验配额加固（防无痕/隐私模式绕过）：
  - 前端 `aiGate.js`：已用次数同时写 localStorage + cookie（thinktank_free_quota，1 年），读取取两者较大值，刷新/清 localStorage 不重置；
  - 服务端 `rateLimit.js` 新增 `guardFreeDaily`（按 IP 每日免费调用上限 40，仅对未带用户 Key 的请求计数）与 `quotaResponse`（429 + 提示配 Key/明日再来），已接入 11 个 AI 接口（breakfast/chat/explain/munger/naval-ask/naval-daily/pools-extract/pools-review/pools-suggest/virtual-master/zen）；
  - 说明：Vercel 多实例下服务端计数为尽力而为（每实例独立），自建单实例精确；cookie 在无痕窗口关闭后仍会被清，服务端 IP 限额作兜底。

## 2026-08-31 · 底层模型支持 MiMo（小米）切换适配
- 背景：DeepSeek 涨价，站长计划切换 MiMo（更便宜）。已做代码适配，支持任意 OpenAI 兼容服务。
- `src/lib/llm.js` 新增适配层：`isMiMoProvider` / `buildProviderHeaders`（MiMo 用 api-key 头，同时保留 Authorization Bearer）/ `buildProviderBody`（MiMo 用 max_completion_tokens 并显式关闭思维链 thinking.disabled 省钱更稳）/ `resolveLlmUrl`。
- 统一调用层 callChatCompletion / streamChatCompletion 已接入；本地调用（chat/breakfast/virtual-master）与硬编码处（marketData 公司名提取+是否需行情判定、match-masters 大师匹配）全部改为走适配层，消除对 DeepSeek URL 的硬编码。
- 前端 AI 设置新增 MiMo 预设（baseUrl https://api.xiaomimimo.com/v1，model mimo-v2.5-pro），用户可自带 MiMo Key。
- 切换方式：Vercel/.env 设 DEEPSEEK_API_KEY=MiMo key、DEEPSEEK_BASE_URL=https://api.xiaomimimo.com/v1、DEEPSEEK_MODEL=mimo-v2.5-pro（或 mimo-v2.5）。
- 注意：MiMo 思维链默认开启（reasoning tokens 计费），已默认显式关闭；切换后需本地实测各模块 JSON 输出稳定性（大师PK/早餐/芒格/缠论/纳瓦尔/求点评）。

## 📌 待办（2026-08-31）· 底层模型切换 MiMo（用户决定先观察，暂不切换）
- **状态**：代码适配已完成并推送（commit dd80141），线上仍是 DeepSeek；用户说"先不动，回头再看情况"。
- **待办内容**：把站点默认模型从 DeepSeek 切到 MiMo（小米）。
- **切换步骤**：Vercel 环境变量改三个值即可（改完自动部署）：
  - `DEEPSEEK_API_KEY` = MiMo API Key
  - `DEEPSEEK_BASE_URL` = https://api.xiaomimimo.com/v1
  - `DEEPSEEK_MODEL` = mimo-v2.5-pro（想更省可换 mimo-v2.5）
- **切换前必须实测**：本地用 MiMo Key 跑一遍各模块（大师PK / 巴菲特的早餐 / 芒格财报 / 缠论 / 纳瓦尔 / 求大师评价我的票），重点验证 **JSON 输出稳定性**（严格 JSON + 中文引号「」、无多余内容），确认无解析失败/重试再上线。
- **触发条件**：用户确认要切时执行（到时若没有 MiMo Key，需用户先在 mimo.mi.com 申请）。

## 2026-08-31 · 股票池删除加二次确认
- 「我的股票池」/「大师的股票池」列表项右上角 ✕ 删除按钮加 `window.confirm` 二次确认，防误删。
- 文案区分：我的池「确定要删除「xxx」吗？删除后不可恢复。」；大师预置池「确定要隐藏「xxx」吗？隐藏后左侧列表不再显示。」（预置池实为隐藏，无恢复入口）。

## 2026-08-31 · 股票池删除确认升级为自定义弹窗
- 将删除确认从浏览器原生 confirm 升级为站内自定义弹窗（暖米白风格，复用 modal-overlay/modal-content/mg-btn）。
- 弹窗内容：标题「⚠ 删除股票池」+ 文案（我的池「删除后不可恢复」/ 大师预置池「隐藏后不再显示」）+ 「取消 / 确认删除」按钮（确认按钮红色危险色）。
- 交互：点 ✕ → 弹窗 → 取消关闭 / 确认删除；点遮罩或 ✕ 也可关闭。

## 2026-08-31 · 股票池删除弹窗文案：预置池「隐藏」改「删除」
- 预置池确认文案由「确定要隐藏「xxx」吗？隐藏后左侧列表不再显示。」改为「确定要删除「xxx」吗？删除后左侧列表不再显示。」（与我的池文案统一用「删除」）。

## 2026-08-31 · 修复「收录为词条」点击无反馈
- 现象：纳瓦尔知识学堂·知识点提问，点「💾 收录为词条」看似没反应。
- 根因：词条实际已保存成功，但①无任何视觉反馈；②未调用 notifyTermsChanged，词条库视图/弹窗不刷新 → 用户以为无效。
- 修复：`NavalAcademy.js` collectTerm 追加 `notifyTermsChanged()`；新增 `collectFlash` 状态，点击后按钮 1.6s 内显示「✓ 已收录为词条」绿色反馈（`.nv-act-done`）。
- 实测：点击后按钮变「✓ 已收录为词条」并恢复；词条库弹窗显示「词条库（1）+ 该词条」。

## 2026-08-31 · 「收录为词条」已收录状态改持久（不再闪回）
- 接上一条：上版用 1.6s 临时提示（按钮会闪回），用户指出这是 bug。
- 改为：按钮「已收录」状态**由词条库实时派生**（`terms.some(t => t.name === deriveTermName(prevQ))`），收录后常显「✓ 已收录为词条」；在词条库删除该词条后自动恢复「💾 收录为词条」。
- 移除 collectFlash / setTimeout。实测：收录后 3 秒+ 仍是「✓ 已收录为词条」，不再变回。

## 2026-08-31 · 大师库新增三位大师
- `src/data/masters.js` BASE_MASTERS 新增：
  - 杰里米·西格尔（siegel，股市长线法宝/长期主义，价值投资）
  - 沃尔特·施洛斯（schloss，深度价值/净资产折价，价值投资）
- 约翰·涅夫（neff）：此前库里已有「约翰·内夫」（同一人），为避免 id 冲突，合并为一条，改名「约翰·涅夫」并补全画像（knowledge/coreViews/phrases/decisionHabits/riskPref/styleSample），保留真实头像 /avatars/neff.jpg 与 deceased 状态。
- 大师库总数 73→75，无重复 id；「选择成员/价值投资」分组可见。

## 2026-08-31 · 求大师评价我的票：改为从全部预设大师均匀随机
- 之前 `/api/pools/review` 从「中外各半」的候选子集里选（REVIEW_CN_IDS + REVIEW_INTL_IDS），中国大师候选多、国际池小，观感上中国居多。
- 改为 `pickMasters()` 直接从 `PRESET_MASTERS`（全部 75 位）Fisher-Yates 洗牌均匀随机抽 4 位，不区分中外/流派。20 次抽样覆盖 48/75 位（含国际、科技、价值、中国等）。

---

## 2026-09-01

### 桌面组件（widget）MVP 开发
**背景**: 用户想通过桌面小组件提升站点日活与提问转化（Mac/Windows）。

**已完成**:
- ✅ `widget/` 纯静态前端：行情（指数 + 10 只默认自选股，红涨绿跌）、7×24 快讯、问大师三 Tab，风格对齐站点（暖米白 + 暗金学院风）
- ✅ 行情取数三级兜底：东财批量（快路径）→ 腾讯实时 fetch+GBK（兜底，带 CORS；secid 市场前缀映射，修正了上证指数被当平安银行的问题）
- ✅ 快讯：站点 `/api/news`（已加 CORS）优先，东财快讯 script JSONP 兜底（Chrome 会被 ORB 拦截，仅 Tauri/WKWebView 用）
- ✅ Tauri 2 桌面壳：`widget/src-tauri/`，托盘常驻 + 左键显示/隐藏 + 右键菜单 + 关闭藏托盘 + Dock 点击恢复 + `open_url` 命令（系统浏览器开外链）
- ✅ 站点侧：新增 `src/lib/cors.js`，`/api/news` 加 `Access-Control-Allow-Origin: *`（未推送线上，待部署）
- ✅ 本机验证：`npx tauri dev` 首次编译 6 分钟，窗口 + 托盘 + 数据全链路正常

**决策**:
- 采用 Tauri 2 跨平台方案（一套代码出 Mac/Windows），不选 Electron（体积大）
- 桌面组件定位为网站「高频触达 + 回流入口」，不替代网站；跳转带 `?tab=` 深链
- Mac 签名公证（$99/年）**暂缓**，先内测验证价值，正式发布再买证书
- 开发模式 devUrl 指向本机 `http://localhost:4111/?api=http://localhost:3210`（联调用），正式构建用 frontendDist + 线上 API

**备注**:
- 本地开发/预览：`widget/` 下 `python3 -m http.server 4111` + 站点 `npm run dev -p 3210`
- 知乎分享文案已写（聊天内），未入库

---

## 📊 2026-09-10 · 基础面研究模块：图表纳入固定输出（用户要求「后续都保持这种效果」）

**决策**：`鱼大的基础面研究` 模块的产出，从「纯文字 + 评分表」升级为「文字 + 图表 + 评分表」。图表是**固定组成部分**，不是可选装饰；后续该模块的迭代都要保持这个形态。

**已上线的图表（全部为手写 SVG，未引入第三方图表库）**：
| 图 | 数据来源 |
|---|---|
| 营业收入柱状（近5年） | `finHistory`（年报口径） |
| 毛利率 / ROE 双折线 | 同上 |
| 在手订单 vs 新签合同 vs 营收 | `orderInfo.summary`（公告正文解析） |
| 现金转化率正负柱 | `finHistory.ncoNetProfit` |
| 股东户数趋势 | `holderStructure.holderSeries` |
| 估值历史分位条 | `deep.valuation`（pePercentile/pbPercentile） |
| 月线位置尺 | `positionVolume`（近10年区间 + 当前分位） |
| 资产负债科目横条 | `balanceItems` |
| 选股10条评分雷达图 | `result.scores` |

**关键设计约束（必须保持）**：
1. 图表数据**一律由数据层直接组装**（API 返回 `result.charts`），**绝不经过 AI**——避免 AI 把数字画错或编造。
2. 图上数字与文字引用**同源**，不得出现「图上一个数、文字另一个数」。
3. 图表用纯 SVG + CSS 实现，不引第三方图表库（保持首屏体积）。
4. 写「待验证」前必须先逐项回看快照；快照已有的字段严禁写成"快照未提供"。

**同轮其他改动**：删除「① 数据与真实性核验」小节（用户不需要），研究框架由 9 节改为 8 节并重新编号。
---

## 2026-09-10 · 建立功能说明与回归测试手册及文档同步规则

**背景**：后续会持续迭代，需要统一记录功能细节、测试用例和回归步骤，避免仅靠聊天上下文。

**已完成**：
- 新增 `memory/QA.md`：包含 P0 快速回归、完整模块用例、免费额度边界、分享机制、行业周期分析、API 冒烟、错误降级和发布验收标准。
- README 增加手册入口，并将过期的“2 次免费体验”修正为当前实际的 10 次。
- 新增项目级 `AGENTS.md`：要求每次功能迭代或 Bug 修复同步更新 memory、测试用例和手册。
- `memory/project.md` 增加“迭代维护要求”。
- `memory/QA.md` 增加“文档同步完成标准”。

**验证**：`git diff --check` 通过；文档结构与 README 链接已核对。

**后续要求**：任何功能、界面、接口、规则或错误处理变更，均须同步更新以上文档，并完成 P0 回归后才能视为可发布。

## 2026-09-21 · 股票池、大师联赛与基础面研究六项优化

- **背景**：用户反馈股票池缺少单股删除；Windows 端宽表必须滚到页面底部才能找到横向滚动条；股票池冻结列不可配置；大师联赛的持仓与策略阅读起来不一致，且清仓后没有历史；鱼大基础面研究缺少按股票归档的历史入口。
- **股票池**：
  - 「我的股票池」新增单股「移除」入口，桌面表格、移动端列表和移动端股票详情均可操作；确认后同步更新本地池、云端池，并清理该股持仓成本。
  - 宽表新增顶部与底部双向同步的横向滚动条，避免 Windows 用户必须滚到长表底部才能左右浏览。
  - 新增「冻结前 N 列」配置（0-5 列），选择结果保存在 `thinktank_pool_freeze_cols`；冻结列与顶部滚动条在桌面端生效。
- **大师实盘联赛**：
  - 修复结算引擎将「目标股数为正但现金不足一手」误记为已执行、0 股成交的问题，现明确标记为「未执行：资金不足一手」。
  - 大师详情把「当前持仓」「下一交易日计划变动」「持仓历史与收益」统一到「持仓与变动」Tab；「投资策略历史」独立 Tab，展示待执行、已执行、未执行和执行价/股数。
  - `masterLeagueEngine` 新增 `positionHistory`，从成交记录重建每只股票生命周期。股票清仓后继续保留，显示清仓时间、数量、价格、金额、已实现收益和累计收益。
- **鱼大基础面研究**：
  - 新增左侧「历史分析」，先按股票切换，再选择该股票的历史研究记录；点击记录可恢复对应正文、评分和补充说明。
  - 最近 30 条记录保存在本机 `thinktank_crocodile_fundamental_history_v1`，原最近一次结果键 `thinktank_crocodile_fundamental_state` 保持兼容。
- **影响范围**：`StockPools.js`、`CrocodileFundamental.js`、`MasterLeague.js`、`MasterLeague.module.css`、`page.css`、`masterLeagueEngine.mjs`；新增 `stockPoolUi.mjs`、`fundamentalHistory.mjs` 及对应单测。
- **验证**：
  - `npm test`：63 个用例全部通过；新增单股移除、冻结列、基础面历史归档、清仓记录和资金不足不生成假成交覆盖。
  - `npm run build`：Next.js 生产构建通过。
  - 桌面浏览器 1440×900 实测股票池：冻结 3 列后 12 个粘性单元格均为 `position: sticky`；顶部滚动容器 `914/1356`、底部表格 `920/1357`，确认长表无需滚到底即可横向操作。
  - 浏览器实测移除五粮液后池内数量由 3 只变为 2 只，其他股票和成本数据不受影响。
  - 浏览器实测大师详情：持仓 Tab 同时出现当前 4 只持仓和下一交易日待买药明康德/恒瑞医药；策略历史 Tab 展示待执行、已执行与未执行状态。鱼大基础面研究左栏显示按股票归档入口与空状态。

## 2026-09-21 · 功能箱左对齐、标题行高与默认 Tab 调整

- **背景**：功能箱标题/Tab 使用 1180px 容器，但芒格、缠中说禅内容使用 900px 居中，纳瓦尔与鱼大使用 1300px，导致各模块左边界不一致；用户还要求鱼大基础面研究排在第一个 Tab。
- **改动**：
  - 抽出 `src/lib/toolboxTabs.mjs` 统一 Tab 顺序与白名单；顺序调整为「鱼大基础面研究 → 芒格教你读财报 → 缠中说禅看短线 → 纳瓦尔知识学堂」，无本地记忆时默认打开鱼大。
  - 功能箱桌面统一为 1180px 内容轨道；页面标题、Tab、四个模块标题与主体全部使用同一左边界，纳瓦尔原有额外 18px 左内边距在功能箱内移除。
  - 功能箱标题与模块主标题统一为 `clamp(28px, 3.4vw, 44px)`、`line-height: 1.08`；说明文字间距同步统一。
  - 双栏布局在统一轨道内显式 `width: 100%`，避免 flex + `margin:auto` 把鱼大历史栏和主内容收缩居中。
- **影响范围**：`ToolboxTabs.js`、`ToolboxTabs.module.css`、`page.js`、`page.css`、i18n 功能箱说明；新增 `toolboxTabs.mjs` 与单测。
- **验证**：
  - `npm test`：65 个用例全部通过，新增功能箱首项顺序、默认 Tab 和 Tab 白名单覆盖。
  - `npm run build`：Next.js 生产构建通过，32 个静态页面正常生成。
  - 本地无头 Chrome 1440×1000 实测：功能箱标题、Tab、四个模块标题/主体左边界为 `x=215`；标题与模块主标题均为 `44px / 47.52px`，四个 Tab 均可切换，控制台无错误。

## 2026-09-21 · 大师详情页签移出右栏并独立成行

- **背景**：用户反馈大师详情页的「持仓与变动 / 投资策略历史」页签嵌在右侧持仓卡片内，空间拥挤，阅读和点击都不够清晰。
- **改动**：将页签从 `portfolioPanel` 内移到 `statStrip` 与 `masterGrid` 之间；页签行占满详情内容宽度，收益曲线和当前 Tab 内容继续在下方双栏展示。页签按钮同步加高到 36px、增加横向内边距，右栏卡片只承载当前 Tab 内容。
- **影响范围**：`MasterLeague.js`、`MasterLeague.module.css`；接口和数据结构未变化。
- **验证**：本地无头 Chrome 使用真实公开赛响应夹具打开利弗莫尔详情，页签行为 1140px、左边界 `x=235`，下方 `masterGrid` 从 `y=598.6` 开始，确认两者完全分行；控制台无错误。`npm test` 与 `npm run build` 通过。

## 2026-09-21 · 公开赛刷新按钮恢复标准 RefreshCw 图标

- **背景**：用户发现公开赛顶部的「刷新」按钮被替换成骰子图标，希望恢复原来的标准刷新图标，其他加载动效不变。
- **改动**：`MasterLeague.js` 重新引入 lucide `RefreshCw`；刷新按钮恢复为 `<RefreshCw size={15} className={refreshing ? styles.spin : ''} />`。初次加载的两颗 3D 骰子和「读取公开赛数据」迷你骰子保持原样，按钮文案、尺寸与禁用状态不变。
- **影响范围**：`MasterLeague.js` 顶部操作区图标；无接口、数据或交互逻辑变化。
- **验证**：本地无头 Chrome 实测刷新按钮 SVG class 为 `lucide lucide-refresh-cw`，按钮文案为「刷新」，控制台无错误；`npm test` 与 `npm run build` 通过。

## 2026-09-21 · 修正大师详情布局：整个持仓区移到曲线下方

- **背景**：上一轮只把页签从右侧卡片移出并放在双栏上方，用户进一步明确要求把「当前持仓 / 下一交易日计划 / 持仓历史」整个区域都移到下方另起一行。
- **改动**：`masterGrid` 从“收益曲线 + 右侧持仓”双列改成单列纵向堆叠；收益曲线独占第一行，整个 `portfolioPanel` 连同页签放到曲线下方，占满 1140px 内容宽度。右栏窄布局被彻底移除。
- **验证**：本地无头 Chrome 实测曲线面板 `y=529.6–946.6`，持仓面板 `y=972.6–1943.6`，两者左侧同为 `x=235`、宽度同为 1140px，确认完整上下分行；页面横向溢出为 0，控制台无错误。

## 2026-09-21 · 持仓记录合并当前与历史持仓

- **背景**：用户要求把「持仓历史与收益」合并进当前持仓，统一标题为「持仓记录」，并新增持仓状态枚举「持仓中 / 已清仓」。
- **改动**：移除独立「当前持仓」和「持仓历史与收益」两张表，改为单一 `PositionRecordsTable`。表格以 `positionHistory` 为统一数据源，兼容旧数据回退到 `positions`；列包含标的、持仓状态、数量、成本/现价、市值/仓位、累计收益和清仓记录。持仓中显示当前数量、成本、现价、市值、仓位和累计收益；已清仓显示清仓数量、清仓价格、累计收益及清仓时间/金额。
- **影响范围**：`MasterLeague.js`、`MasterLeague.module.css`；`positionHistory` 数据结构未改，下一交易日计划仍独立展示。
- **验证**：本地无头 Chrome 用真实公开赛响应并注入一条模拟清仓记录，确认标题为「持仓记录」、表头包含「持仓状态」，5 条记录状态依次为 4 条「持仓中」+1 条「已清仓」；清仓行展示清仓时间、数量、价格和金额，页面无横向溢出、控制台无错误。

## 2026-09-21 · 修复策略历史“买入像已成交”的误导

- **背景**：用户发现利弗莫尔 2026-09-18 的策略历史出现「中际旭创 买入」，但持仓记录没有该股，怀疑漏记。
- **排查**：线上接口返回该决策 `status: skipped`、`executionDate: 2026-09-21`、`executionPrice: 939.5`、`shares: 0`，原因是中际旭创一手约 93,950 元、现金不足，引擎正确未成交。此前历史列表只显示日期和「买入」，而未执行说明被两行截断，造成已成交的误解。
- **改动**：策略历史把动作徽标改为显式状态标签「待执行 / 已执行 / 未执行」，日期显示为「计划日期」；执行日期和未执行原因固定显示，不再被摘要截断。持仓记录补充“仅含实际成交”说明。未执行计划仍只存在于策略历史，不进入持仓记录。
- **验证**：本地无头 Chrome 使用线上接口响应实测中际旭创行显示「计划 2026-09-18 / 未执行 / 买入 · 300308 · 目标仓位 20% / 执行日 2026-09-21 · 未执行：资金不足一手」，持仓记录中不存在该标的，控制台无错误。

## 2026-09-21 · 大师智能体增加资金约束与先卖后买

- **背景**：用户指出智能体生成买入计划时应先考虑自身现金；现金不足时可以卖出持仓腾挪资金，而不是生成必然失败的买入。
- **改动**：
  - `masterLeagueAgent.mjs` 的 system/user prompt 增加资金纪律：买入/加仓前必须结合现金、目标价格和一手成本；需腾挪资金时卖出/减仓必须排在买入/加仓之前。
  - 新增 `extractPriceHints` 从账户持仓、股票快照和日线工具结果提取价格；新增 `applyFundingConstraints` 按现金、一手成本、同日卖出回笼资金排序并校正计划。不足一手直接取消；过多买入按可负担整手数下调 `targetPct`；全部不可买时降级为持有。
  - `masterLeagueEngine.mjs` 对同一执行日计划强制按“卖出/减仓 → 买入/加仓 → 持有”顺序执行，确保卖出所得可用于同日买入。
- **影响范围**：智能体生成结果、计划落库前校验、结算执行顺序；不改变真实成交价仍由引擎计算的原则。
- **验证**：新增 6 个测试，`npm test` 71/71 通过；覆盖高价股一手成本不足取消买入、按现金下调目标仓位、同日先卖后买、资金提示词、工具价格提取和智能体运行时的资金拦截。`npm run build` 通过。

## 2026-09-21 · 联赛页签、头像入口与选股池加载态

- **背景**：用户要求大师详情页签对齐功能箱胶囊样式；策略/互评区头像点击进入大师详情；选股池骰子移到加载文案上方。
- **改动**：
  - 大师详情「持仓与变动 / 投资策略历史」改为图标胶囊，加入圆形图标位、999px 圆角和金色描边浅底选中态，与功能箱保持一致。
  - `StrategyMasterTabs` 顶部头像点击进入详情，名字/排名区域继续切换策略；`StrategyBoard` 和 `RandomCommentFeed` 的大师头像改为详情入口按钮。
  - `.sp-loading-inner` 与 `.sp-review-loading-inner` 改为纵向布局，骰子位于加载文案上方。
- **验证**：本地无头 Chrome 实测详情页两个 Tab 均含 SVG 图标、圆角为 999px；顶部头像可进入对应详情，策略头像和互评头像可分别进入对应大师详情；选股池加载态骰子位于文案上方，页面无横向溢出、控制台无错误。

## 2026-09-21 · 补充三位大师全名、头像、年代标签与巴鲁克资料

- **背景**：用户要求在详情页头像旁展示出生死亡年月及国籍；补齐理查德·D·威科夫、安德烈·科斯托拉尼、伯纳德·巴鲁克的全名和头像，并扩写巴鲁克介绍。
- **改动**：
  - `LEAGUE_MASTERS` 中三位大师改为全名展示，Wyckoff 补全中间名缩写 D；配置 `wyckoff.jpg`、`kostolany.jpg`、`baruch.jpg` 三个头像路径。
  - 用户上传的三张图片按人物特征对应为科斯托拉尼、威科夫、巴鲁克，统一裁切为 1024×1024 JPG；源文件写入 `public/头像`，构建脚本同步到 `public/avatars`。
  - 大师详情姓名行旁增加 `era` 胶囊，显示出生–死亡年份及国籍；巴鲁克简介扩写为约两段，覆盖家庭背景、华尔街经历、1929 年风险处理、总统顾问、巴鲁克计划和投资方法。
- **验证**：`npm test` 72/72 通过，新增全名/头像/巴鲁克简介单测；浏览器实测排名页与详情页三位头像均成功加载（naturalWidth 1024），详情姓名旁显示年代国籍，巴鲁克长简介正常展示；`npm run build` 通过。

## 2026-09-21 · 删除参赛者档案行并补齐六位大师详细资料

- **背景**：用户要求删除所有大师详情页重复的「参赛者档案 · 年代 · 国籍」行，并把六位大师的简介都写得更详细。
- **改动**：
  - 移除 `masterProfileLead` 中的“参赛者档案”行，年代与国籍只保留姓名旁 `era` 胶囊。
  - `LEAGUE_MASTERS` 新增独立 `biography` 字段，六位大师均补齐约 300–400 字的两段式资料，覆盖生平、市场经历、代表方法、著作和风险观。
  - 详情页优先展示 `biography`，策略卡与智能体继续使用较短 `intro`，避免长篇传记进入每次决策 prompt。
  - `masterProfileLead p` 增加 `white-space: pre-line`，正确展示段落换行。
- **验证**：`npm test` 72/72 通过，新增六位大师 `biography` 长度与内容断言；浏览器逐个打开六位大师详情，确认“参赛者档案”不再出现、年代标签保留、正文长度 303–405 字且段落正常展示；`npm run build` 通过。

## 2026-09-21 · 精简大师详情名次与头部线条

- **背景**：用户要求移除名次前的重复数字，并删除大师头像区域上下的两条分隔线。
- **改动**：`RankBadge` 对第 4 名及以后不再渲染数字 `strong`，只保留「第 N 名」；`masterHero` 移除 `border-top` 与 `border-bottom`，保留原有内外边距。
- **验证**：本地无头 Chrome 实测科斯托拉尼名次为「第 5 名」、无数字 `strong`，大师头部上下边框宽度均为 `0px`，控制台无错误。

## 2026-09-21 · 大师详情收益曲线与收益数据改为左右布局

- **背景**：用户要求把收益曲线和收益数据合并，桌面由上下结构改为左曲线、右数据，并降低目前过高的曲线行。
- **改动**：新增 `performanceGrid`，桌面按 `1.55fr / 0.75fr` 分成左侧曲线和右侧 2×2 收益指标；曲线 SVG 固定 `190px` 高。右侧展示总资产、累计收益、累计收益率和可用现金。`max-width: 980px` 时自动上下排列。
- **验证**：本地无头 Chrome 实测收益区宽 1140px、高 303px；左侧曲线宽 724px，右侧数据宽 350px，左右并排；曲线 SVG 高度 190px，页面无控制台错误。

## 2026-09-21 · 修正公开赛交易日从开赛日统计

- **背景**：页面把用于行情计算的 40 根指数日线全部当成比赛交易日，导致 2026-09-14 开赛后显示约 40 个交易日，曲线也从 7 月 28 日开始。
- **改动**：新增 `filterCompetitionDates(dateList, startDate)`，API 在结算前按 `PUBLIC_LEAGUE.startDate=2026-09-14` 截取交易日；AI 计划过滤开赛日前执行项；`dayCount` 从 `dateList.length - 1` 改为 `dateList.length`，首日计第 1 天；数据库快照降级读取时同步裁剪开赛日前曲线。
- **结果**：截至 2026-09-21，交易日期为 09-14、09-15、09-16、09-17、09-18、09-21，共 6 个交易日。
- **验证**：`npm test` 73/73 通过，新增开赛日截取、首日计数和曲线起止日期断言；本地 API 实测 `dayCount=6`、账户 curve 从 2026-09-14 到 2026-09-21；浏览器顶部显示「第 6 个交易日」，详情收益曲线旁显示「6 个交易日」，横轴从 09-14 到 09-21；`npm run build` 通过。

## 2026-09-21 · 投资策略历史增加每页 10 条分页

- **背景**：用户希望投资策略历史默认只展示 10 条，并支持翻页查看后续记录。
- **改动**：新增通用 `pagination.mjs#paginateItems`；`MasterLeague.js` 增加 `historyPage` 状态，投资策略历史按 10 条切页，底部显示总条数、当前页/总页数、上一页、页码和下一页。切换大师或切换详情 Tab 时自动重置到第 1 页。
- **验证**：新增 2 个分页纯函数单测；本地浏览器实测利弗莫尔 13 条记录第 1 页显示 10 条、第 2 页显示 3 条，页码和翻页控件正常；`npm test` 76/76，`npm run build` 通过。

## 2026-09-21 · 基础面历史单股票去除重复分组行

- **背景**：用户看到「中钢国际 000928 · 1 次」和下方研究记录后，以为同一记录展示了两条。
- **改动**：`CrocodileFundamental.js` 仅在 `historyGroups.length > 1` 时渲染股票分组列表；只有一只股票时直接展示历史记录，记录数仍由顶部「N 条」统计。
- **验证**：本地浏览器注入一条中钢国际历史，实测股票分组行 0 个、记录行 1 个、顶部显示「1 条」；多股票分组逻辑保持不变。

## 2026-09-21 · 修正基础面历史语义：每次查询只生成一条记录

- **背景**：用户明确说明不是同一股票只保留最新一条，而是每次查询只允许对应一条历史记录；此前“股票分组卡片 + 查询记录”会让一次查询看起来出现两条。
- **改动**：恢复同一股票多次查询的独立记录存储；历史 UI 改为“股票筛选下拉框 + 单层查询记录列表”，彻底删除分组卡片渲染。筛选下拉仅用于按股票查看，不占用记录行。
- **验证**：`npm test` 76/76 通过，新增“同一股票重复查询追加新记录”单测；浏览器注入 3 条查询记录（双环科技 2 条、中钢国际 1 条），实测显示 3 个记录行、0 个股票分组行；筛选双环科技后显示其 2 条查询记录，符合每次查询一条记录的规则。

## 2026-09-21 · 移除功能箱重复标题与说明

- **背景**：用户要求删除功能箱顶部红色框内的“功能箱”标题和说明。
- **改动**：`ToolboxTabs.js` 不再渲染 heading，只保留四个 Tab；相关 heading 样式同步移除。模块自身的标题（如“鱼大基础面研究”）和内容保持不变。
- **验证**：本地浏览器实测功能箱区没有 `h2=功能箱`，四个 Tab 和当前模块标题正常显示，控制台无错误。

## 2026-09-21 · 删除股票池顶部滚动条并修复冻结列

- **背景**：用户指出表格上方重复滚动条不需要，且“冻结前 N 列”实际滚动后没有固定。
- **排查**：无头 Chrome 实测冻结 1 列时横向滚动 500px，代码列从 `x=486` 漂到 `x=-14.5`；原因与 `border-collapse: collapse` 下的粘性单元格行为有关。
- **改动**：删除 `sp-table-top-scroll` 组件、refs 和同步函数；表格只保留自身底部横向滚动条。表格改为 `border-collapse: separate; border-spacing: 0`，滚动容器负责边框和圆角。
- **验证**：冻结 1 列时滚动 500px 后代码列保持 `x=486`；冻结 3 列时代码/名称/现价保持 `x=486/582/782`，第四列从 890 移到 390，确认冻结列生效。

## 2026-09-21 · 压缩股票池列宽提升屏效

- **背景**：用户指出名称列过宽，其他列也有较多空白，寒武纪池需要横向滚动过多。
- **改动**：压缩 `COLUMN_WIDTHS`：代码 96→84、名称 200→140、现价 108→86、区间涨幅 110→96，其余分位/评级/持仓列同步收紧；表格最小宽度由 1280→1080；单元格横向内边距由 12px→10px。
- **验证**：本地浏览器实测寒武纪 14 列总宽由 1672px 降至 1402px，名称列 140px；滚动容器宽度与表格一致，冻结列仍正常。

## 2026-09-21 · 股票池列宽改为标题/内容自适应

- **背景**：固定压缩后“第一次止盈价格”等较长表头出现省略号，用户要求按标题或股票名称最长值加少量冗余自动取宽。
- **改动**：移除固定 `COLUMN_WIDTHS`；新增 `estimateTextWidth` 字符宽度估算和 `adaptiveColumnWidth`。每列宽度取表头（含排序箭头）、当前池数据宽度和该列最小宽度三者最大值，再增加内容留白与冗余；表头额外增加 6px，避免字体取整造成 1px 溢出。
- **验证**：本地浏览器实测寒武纪池总宽 1412px；第一次/第二次止盈价格列 126px，所有表头 `scrollWidth <= clientWidth`，68 个股票名称均未截断。

## 2026-09-21 · 股票池成功提示自动消失

- **背景**：用户反馈“已向股票池添加股票”的绿色提示一直存在，没有自动关闭。
- **改动**：股票池 `notice` 增加 4 秒定时清除 effect；提示内容或组件卸载时清理计时器，避免残留和重复计时。
- **验证**：逻辑检查确认提示非空时启动 4 秒计时，超时调用 `setNotice('')`；`npm test` 与 `npm run build` 通过。

## 2026-09-21 · 基础面研究加载态居中并加入摇骰子

- **背景**：用户希望加载文案位于页面中间，并增加与大师实盘联赛一致的摇骰子动效。
- **改动**：`CrocodileFundamental.js` 加载态复用 `Dice3D size={54} spinning`；`.fnd-loading` 改为 `min-height: 420px`、`align-items/justify-content: center` 和居中文本。
- **验证**：本地浏览器拦截基础面接口触发加载态，容器宽 878px、中心点 `x=956`；骰子/头像/等待提示中心点均为 `x=956`，骰子位于头像上方且包含 6 个面，控制台无错误。

## 2026-09-21 · 本地查询缓存与基础面 7 天复用

- **背景**：用户要求平台查询尽量复用设备本地结果，并明确股票池等时效数据可按交易日缓存；基础面研究同一股票 7 天内有记录时直接打开原历史，避免重复调用造成结果不一致。
- **缓存 Review**：
  - 新增 `browserCache.mjs`，统一缓存键、JSON 读写、内容哈希和行情 TTL。行情缓存盘中 5 分钟，收盘后/周末缓存到下一个工作日 09:15。
  - `/api/context`、股票联想搜索、行业周期分析接入交易日感知缓存；大师联赛公开赛增加本机缓存，最长 30 分钟，手动刷新绕过缓存。
  - 财报链接 + 补充说明缓存 7 天；缠论分析缓存到当前行情窗口结束。
  - 早餐新闻结果、纳瓦尔期数、选股池评级/区间沿用原专用缓存；账户、额度、写操作、实时快讯和雷达源不进入长期缓存。
  - 基础面同股票 7 天内有历史记录时，直接恢复历史正文、评分和备注，不调用 `/api/fundamental`、不消耗免费次数。
- **验证**：新增 `browser-cache.test.mjs` 与基础面同日命中单测；全量 `npm test` 79/79 通过。浏览器实测基础面 7 天内缓存命中时 `/api/fundamental` 请求数保持 0，免费额度不减少；`npm run build` 通过。
