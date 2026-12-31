# 大师吵股（think-tank）· AI 投资大师智囊团

一个开源的 AI 投资分析工具：汇聚巴菲特、芒格、缠中说禅等投资大师，用 AI 模拟大师辩论、新闻解读、财报拆解与短线分析。

> ⚠️ 网站提供免费体验和可选年度会员。所有内容由 AI 生成，仅供学习交流与娱乐参考，**不构成任何投资建议或意见**，据此操作风险自负。

## 手机阅读

- 手机顶栏可在首页与「大师 PK」间切换。首页直接输入问题并发起讨论，点头像可选人，有记录时可继续最近的讨论。
- 「市场速览」展示上证脱水点位与近一年走势。完整版还展示鱼池指数，采用寒武纪鱼池的单日等权涨跌及温度分。点卡片看详情，行情失败可重试。隐藏该预置池后，返回首页不再展示鱼池卡。
- 手机点右上角放大镜即可搜索功能。例如搜「年报」直接进入芒格财报，搜「新闻」进入巴菲特的早餐。点击「我的常用」旁的「编辑」可在本机保存最多四个入口。
- 进入「大师 PK」后，点击「选择大师」可搜索、按流派筛选或清空后自动匹配。例题只填入提问框，确认后再发送。右上角的时钟可打开本机历史对话。
- 点 **Aa** 调整正文字号、切换主题、查找当前文章的发言与章节。AI 设置和账号入口也在这里。
- 左上角「首页」返回目录，保留当前搜索。重新进入工具可以接着读，点击顶栏标题回到顶部。直接打开 `/?tab=ask` 可进入讨论。
- 首页顶部可查看会员方案，底部保留问题反馈。新闻详情可返回列表继续浏览。

## 合规模式开关（`COMPLIANCE_MODE`）

项目内置一套可切换的“金融信息与效率工具”模式，默认关闭，不会改变现有完整版体验：

- `COMPLIANCE_MODE=0`：完整版，保留全部现有模块。
- `COMPLIANCE_MODE=1`：合规预览版，保留**大师PK（研究版）、巴菲特的早餐（研究版）、基础面研究、芒格教你读财报（事实解读版）、纳瓦尔知识学堂（通识版）、供应链瓶颈分析（研究版）、行业周期分析（数据版）、我的自选股、上证指数脱水**。
- 仅隐藏 **大师实盘联赛、缠中说禅、选股策略大赏、跟踪大师动态** 四个前端入口，源码与完整版代码不删除；`COMPLIANCE_MODE=0` 可恢复完整版。
- 保留原交互、原模块名和原视觉风格（大师PK左侧大师选择、主持人/嘉宾轮流发言、研究纪要、追问与举手提问；巴菲特的早餐新闻圆桌与快速/深度解读；基础面研究历史与图表；供应链瓶颈分析六步流程），只在提示词、输出字段、程序过滤和少量页面文案上做研究化处理。
- 不做买入卖出判断、目标价、仓位、收益预测、实盘计划或候选公司排序；用户直接问“能不能买/目标价/仓位”时，AI 会明确回复不支持，并引导改为研究事实、风险或方法论。
- 基础面研究不再使用“选股 10 条”、综合评分、买卖价、上涨空间或寒武纪的鳄鱼人设；供应链瓶颈分析不列具体上市公司、不做真瓶颈排序或候选信号卡。
- 合规版仍由服务端兜底：`/api/chat`、`/api/breakfast`、`/api/fundamental`、`/api/stock-choke`、`/api/explain`、`/api/context`、`/api/match-masters` 在合规模式内走研究化分支并过滤输出；`/api/zen`、`/api/strategy-extract`、`/api/master-league*`、`/api/pools/review|suggest|ratings`、`/api/virtual-master`、`/api/share-results` 等仍返回 `403 COMPLIANCE_MODE_BLOCKED`。
- 首页标题、SEO 描述、结构化数据、sitemap 和历史分享快照也会随开关切换，避免对外仍宣传已关闭的高风险能力。

本地对比体验：

```bash
npm run dev:full        # 完整版
npm run dev:compliance  # 合规预览版
```

生产环境在 `.env.production` 设置 `COMPLIANCE_MODE=1` 后重启容器；改回 `0` 即可恢复完整版。线上当前保持 `COMPLIANCE_MODE=0` 的完整版；该开关只由服务端环境变量控制，前端不提供切换入口。该开关目前作用于 Web 端，微信小程序已有独立的投教内容边界，不随此开关自动切换。

## 年度会员和免费体验

桌面侧栏或手机首页点「会员」，在会员中心右上角点「注册 / 登录」。新账号用邮箱验证注册，已有账号也可用密码登录。快捷登录不会下单。仅展示方案时保留原有免费体验和邀请规则。

开启 `MEMBERSHIP_ENABLED=1` 后，每个浏览器可免登录体验 **10 次**。剩余次数由服务端记录。登录和退出沿用当前浏览器余额。第 10 次正常返回，第 11 次提示查看会员方案。自选股行情、指数脱水、每日知识点及已有历史继续免费。

- **年度研究会员 ¥98**，按 365 天一次性购买，提前续费顺延，到期不自动扣款。本轮试行 120 次/年，一轮圆桌或早餐计一次，新追问单独计次。会员自带 API Key 不扣次数。
- 桌面在左侧栏、手机在首页顶部查看会员。购买时才需要注册或登录，订单与权益跟随账号。登录后可查看「我的订单」和到期日期。赞助及打赏入口已移除。
- 微信人工开通模式下，登录后进入「会员中心 → 开通 / 续费」，先扫码支付 98 元，保存付款截图，再点击「已付款，添加微信领码」添加好友并私发截图。管理员核实到账后直接发码。首次兑换的登录账号获得年度权益，请勿转发。已有兑换码可跳过付款。发码管理与补发见 [部署说明](DEPLOY.md)。
- 本地预览使用 `MEMBERSHIP_STORE=local`。无真实渠道时购买页提示暂未开放。仅在隔离测试中运行 `MEMBERSHIP_ENABLED=1 MEMBERSHIP_TEST_MODE=1 npm run dev`，在开通页分别使用普通测试账号与 `admin` 演练发码和兑换，不要实际转账。
- 上线应先在 Supabase 执行 [会员迁移](supabase/membership.sql)，再设置 `MEMBERSHIP_STORE=supabase`、`MEMBERSHIP_TEST_MODE=0`，核实经营资质与收款方式，人工发码配置管理员 UUID，在线支付另需商户及 HTTPS 回调。详见 [部署说明](DEPLOY.md)。网站暂未验证真实支付。
- `GET /api/membership/status` 返回可用渠道和体验次数，`POST /api/membership/orders` 创建订单，`GET /api/membership/orders/[id]` 限本人查询。在线支付以验签通知为准，人工发码以管理员核账和服务端核销为准。

## 服务端功能白名单（选股池 / 缠中说禅 / 大师实盘联赛）

以下功能只对白名单中的已登录用户开放，默认包含 `zhh0551@gmail.com`：

- **寒武纪的鳄鱼预置池（`pool_cambrian`）**：大师的股票池列表入口、移动端鱼池指数、`/api/pools` 与 `/api/pools/suggest` 对该池的请求；其他预置池和用户自己的股票池不受影响；
- **大师的选股池四档价位（`pool_levels`）**：入场价格、重仓价格、第一次止盈价格、第二次止盈价格；
- **缠中说禅 · 看短线**：左侧功能箱的「缠中说禅」Tab 及 `/api/zen`；
- **大师实盘联赛**：侧栏/移动端入口、`/api/master-league`、`/api/master-league/commentary`（GET）及联赛工具接口。

实现规则：

- 白名单判定全部在服务端完成；前端只请求 `/api/features/access` 获取布尔可见性，不接触白名单邮箱。
- 默认白名单写在 `src/lib/featureAccessPolicy.mjs`；可用服务端环境变量 `FEATURE_WHITELIST_POOL_LEVELS`、`FEATURE_WHITELIST_POOL_CAMBIAN`、`FEATURE_WHITELIST_ZEN_SHORT`、`FEATURE_WHITELIST_MASTER_LEAGUE` 追加。
- 也可在 Supabase 执行 [`supabase/feature_access.sql`](./supabase/feature_access.sql) 创建 `feature_access_whitelist` 表，按 `feature_key='pool_levels' | 'pool_cambrian' | 'zen_short' | 'master_league'` 管理邮箱；服务端缓存 60 秒。
- 未登录、非白名单用户看不到入口，也不能通过深链打开；直接调用受限 API 返回 `403 FEATURE_NOT_AVAILABLE`。
- 合规模式 `COMPLIANCE_MODE=1` 下，这些功能仍按合规策略对所有账号隐藏/拦截；白名单只在完整版 `COMPLIANCE_MODE=0` 下控制可见性。
- 选股池四档价位数据已从客户端 `masterPools.js` 移出，只保存在服务端 `masterPoolLevels.server.mjs`。

## 微信联系入口

桌面端左侧栏底部提供「问题反馈」入口，两行文案为「问题反馈 / 扫码反馈问题或建议」，点击后打开个人微信二维码弹层，用于反馈问题或建议。

- 默认读取 `public/my-qr.jpg`，部署环境可以用 `NEXT_PUBLIC_QR_CODE_URL` 覆盖。
- 弹层支持关闭按钮、点击空白处和 `Esc` 关闭，并提供「新窗口打开」链接。
- 该入口只是微信联系入口，不恢复已下线的分享功能；手机端在首页底部打开问题反馈。

## 功能

| 模块 | 说明 |
|---|---|
| ⚔️ 大师PK | 向多位"投资大师"提问，AI 模拟大师公开辩论并给出裁决 |
| 🏆 大师实盘联赛 | 公开赛邀请六位已故历史投机大师，也支持用户邀请指定大师参赛，统一获得 10 万元虚拟额度并按照累计收益率排名 |
| 📰 巴菲特的早餐 | 新闻事件穿透解读 + 你的股票池新闻 |
| 🧰 功能箱 | A 股财报解读、缠论短线、知识学堂、基础面研究、选股策略大赏与供应链瓶颈分析六个能力按 Tab 切换 |
| 🎯 大师的选股池 | 大师选股池 + 我的股票池，盘中实时行情统计与自选新闻 |
| 💧 上证指数脱水 | 自由剔除行业与个股，程序计算点位贡献和独立脱水指数，识别权重股对指数的影响 |

## 微信小程序「大师吵股」

仓库包含原生微信小程序，名称统一为“大师吵股”。小程序提供六个研究工具：新闻分析、行业周期分析、上证指数脱水、基本面研究、供应链瓶颈分析和芒格教你读财报，同时保留财经圆桌与公开资讯学习卡片。

- 源码：[`miniprogram/`](./miniprogram)
- 云函数：[`cloudfunctions/mini-api/`](./cloudfunctions/mini-api)
- 运行配置：[`miniprogram/README.md`](./miniprogram/README.md)
- 提审材料：[`submission/提审包说明.md`](./submission/提审包说明.md)

小程序不提供买入/卖出/持有等交易指令、目标价、收益预测、交易、开户或支付功能。新增公司、行业、指数和财报分析后，微信后台名称、服务类目、主体资质和隐私保护指引需要在上线前重新确认。

## 技术栈

- Next.js 16（App Router）+ React 18
- DeepSeek / 任意 OpenAI 兼容模型（BYOK）
- 数据源：东方财富 / 腾讯证券 / 新浪财经 / 财联社 / Yahoo（行情与新闻）
- 部署：腾讯云 Lighthouse（Docker + 服务器自动拉取）；Vercel 作为历史备用方案

## 快速开始

建议使用 Node.js 22 或 24。

```bash
npm install
cp .env.example .env.local   # 填入你的 DeepSeek API Key（用于免费体验额度）
npm run dev                  # http://localhost:3000
npm run dev:compliance       # 合规模拟体验版
```

## 登录 / 注册（购买会员时必需）

本项目支持注册/登录（Supabase Auth），用于购买会员和云端同步股票池：

- 使用邮箱和 6 位验证码完成注册或登录，验证码 10 分钟内有效，60 秒后可重发。发件人是 `大师吵股 <noreply@mail.yieldglide.com>`。已有密码的账号仍可用原密码登录。
- 完整版登录后在账户里复制专属链接。手机从 Aa → 我的账户进入。好友无需手填邀请码，也可在验证前修改或清空。
- 「我的股票池」登录后自动同步到云端，换设备也能同步
- **你的 API Key 仍只保存在本地浏览器，不上传**，云端只存股票池与非敏感配置
- 每位用户仅能访问自己的数据（RLS 行级安全）

### 启用步骤（可选）

1. 在 [Supabase](https://supabase.com) 新建项目，开启 **Authentication → Sign In / Providers → Confirm email**，完成 [SMTP 和验证码模板配置](DEPLOY.md#邮箱验证码和账号邀请)
2. 打开 **SQL Editor**，粘贴并运行 [`supabase/schema.sql`](./supabase/schema.sql)（建表 + RLS）。账号邀请需要服务端密钥。未部署会员表的新库执行一次 [邀请初始化](supabase/account-invitations.sql)，已部署会员表的环境无需重复执行。
3. 在 **Project Settings → API** 复制 `Project URL` 与 `anon public` key
4. 填入 `.env.local`：

```bash
NEXT_PUBLIC_SUPABASE_URL=https://你的项目.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_xxx
```

> 不配置 Supabase 时，仅支持本地预览与模拟支付，股票池只存本地。

## BYOK：自带 API Key

- 会员启用时，非会员自带 Key 也消耗浏览器体验次数。年度会员自带 Key 不扣研究次数。
- 显式关闭会员时，沿用旧版 2 次体验、自带 Key 及 H5 账号邀请奖励。

- 站长默认模型为 **DeepSeek-V4.1-Flash**（API ID `deepseek-flash`），默认关闭思考模式以控制成本
- 支持 DeepSeek / OpenAI / Kimi / 通义千问 / 任意 OpenAI 兼容服务（Base URL 与模型名都可自定义）
- **你的 Key 只保存在你自己的浏览器本地（localStorage）**，请求时即用即弃，不会上传保存到服务器

## 功能说明与回归测试

- [功能说明与回归测试手册](./memory/QA.md)

## 供应链瓶颈分析（Serenity Choke Point）

功能箱新增「供应链瓶颈分析」Tab，入口为 `/?tab=toolbox&tool=supply-chain`。模块公开介绍所接入的 `serenity-stock-choke` Skill、Serenity 的供应链瓶颈理论，以及“周期定位 → 供应链溯源 → 锁点 → 真伪筛选 → 多空确认 → 形成报告”的六步框架。

- Skill 来源：[fadewalk/serenity-stock-choke](https://github.com/fadewalk/serenity-stock-choke) v3.2.1，MIT License；版权与许可全文见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
- 分析接口：`POST /api/stock-choke`，支持 A 股、港股、美股与全球对比；输出供应链地图、卡点排序、候选四维信号卡、多空证据、资金拥挤度、催化日历、组合约束与数据缺口。
- 真实数据回填：板块行情与候选公司价格、PE、PB、市值通过公开行情接口补充；订单、产能、份额、客户认证等证据仍要求继续核验，不用模型补造精确数字。
- 风险边界：页面明确区分框架评分与涨跌预测，不提供买卖指令、目标价或收益承诺；历史收益信息未经独立审计，不作为未来收益依据。

## 上证指数脱水（2026-11-20）

首页一级入口「上证指数脱水」位于「行业周期分析」与「功能箱」之间，入口 URL 为 `/?tab=index-dewater`。

- 默认剔除银行；行业与个股配置收纳在右侧浮层，通过顶部“脱水条件”小入口打开，不再占据页面主区域。
- 支持按银行、证券、保险、石油石化、煤炭、白酒、房地产、建筑装饰等行业多选剔除，也支持全部细行业自定义选择与股票名称/代码搜索。
- 行业与个股组合后由服务端去重，并校验股票是否属于当前上证样本；非样本、停牌、新股或历史行情不足会在结果中明确标注。
- 顶部两张卡跟随当前筛选动态变化：官方指数、当前方案同除数剩余点位。点位差直接用“低于/高于官方多少点”表达，不再展示 pp。
- 指数对比走势固定使用近一年数据，不随下方时间组件变化；图表终点与顶部“剩余点位”严格对齐。
- 新增“全球主要指数涨幅对比”：支持今年来、近6个月、近1年、近3年、近5年和自定义日期，对比上证指数、深证成指、恒生指数、纳斯达克、标普500、道琼斯、日经225、德国DAX、英国富时100、法国CAC40、韩国KOSPI 共 11 个指数；走势图按基准日归一为 0%，右侧给出区间涨幅排行，点击指数可切换走势线。
- 全球指数涨幅按各自基准日与截止日收盘价计算，基准日取开始日期当日或之前最近交易日；跨市场休市日沿用最近收盘，所有指数均为价格指数、不含现金分红，涨跌幅为各市场本币口径。
- 全球指数数据优先东方财富，A 股、港股、美股、英国富时100和德国DAX在东财失败时可降级腾讯证券；当前无法取得行情的指数会明确显示在“本期暂缺行情”中，不按 0% 处理。
- 新增全 A 股（沪、深、北）涨跌家数大盘：按今天、昨天、近7天、近一个月、近三个月、近半年、近一年或自定义区间，统计下跌 5000/4000/3000 家以上的天数、下跌家数柱状分布，以及截止日下跌家数和上证跌幅在区间内的排名。
- 大盘使用紧凑今日摘要行；竖向柱状图与 5000/4000/3000 家阈值卡同行，柱状图占更大宽度；阈值卡中的天数为主数据，占区间比率放在右侧，移动端自动上下排列。
- 页面不再展示当前方案结论、剩余股票区间表现卡、快捷脱水方案、点位贡献榜和数据口径大段说明；走势图标题统一为“上证指数 VS 脱水后上证指数”。
- 行情采用多源降级：样本优先东方财富，失败时切新浪沪市 A 股榜单；指数与个股日线依次尝试东方财富 → 腾讯证券 → 新浪财经。降级时页面会明确标注来源。
- 权重使用流通市值并与上证指数 f117 口径对齐，避免 A+H 公司的 H 股混入权重。V1 使用当前沪市 A/B 股样本，未接入历史成分股和历史股本，因此明确标注为“复刻口径”。
- 接口：`POST /api/index-dewater`、`POST /api/global-indices` 与 `POST /api/market-breadth`；大盘历史快照通过 `npm run update:breadth` 更新；接口在交易时段还会用实时沪深北 A 股快照覆盖当天数据；脱水指数与剔除个股同样会补入腾讯实时行情，避免日 K 尚未落库导致日期停留在上一交易日。

## 历史结果分享（2026-10-13 下线）

历史结果分享与手机体验邀请独立。已移除的旧入口包括侧栏「分享给好友」、结果区「分享链接」与「分享海报」、分享页顶部按钮。桌面侧栏原微信联系位置已于 2026-12-20 单独恢复为「问题反馈」入口，仅提供个人微信二维码用于反馈问题或建议，不恢复任何分享能力。

- 结果区不再生成新的分享链接，历史已生成的 `/share/<id>` 仍可打开阅读当时的只读快照。
- 快照数据与其脱敏规则（不含 API Key、用户股票池或上传文件内容）保持不变。
- `supabase/share_results.sql` 与 `SUPABASE_SERVICE_ROLE_KEY` 仅影响历史快照读取，不再有新的写入入口。

## 大师实盘联赛公共底表

公开赛账户、用户邀请大师、持仓、决策和评论使用 Supabase 公共底表。执行以下步骤启用：

1. 在 Supabase SQL Editor 运行 [`supabase/master_league.sql`](./supabase/master_league.sql)。
2. 在生产服务器 / `.env.local` 添加服务端专用 `SUPABASE_SERVICE_ROLE_KEY`（不要提交到 Git 或暴露给浏览器）。
3. 用户邀请大师需要先登录，写入后会立即对所有访客可见并持久保存。
4. 站长账号设为管理员后，可在任意邀请大师详情中查看邀请人、提示词与 Skill，并「下架并删除」广告内容（被下架的大师 id 会进入黑名单，对方无法重新发布）：

```sql
update public.profiles set is_admin = true where email = '你的管理员邮箱';
```

未配置 service role 时，平台官方账户仍使用实时测试数据；用户邀请的持久化能力需要 Supabase 登录和底表。
底表尚未初始化时联赛页不报错，只是暂时看不到其他用户邀请的大师。

## 大师智能体感知层（可选调试）

大师实盘联赛的「感知层」给每位大师准备了 5 个可调用工具（全市场概览、条件选股、单股快照、日线、自己的持仓）。
全市场数据只在服务端流转并按需查询，**只有查询结果才会进模型上下文**，所以 5000+ 只股票不产生 token 成本。

本地调试（零 LLM 调用）：

```bash
curl -sS 'http://127.0.0.1:3000/api/master-league/tools'                          # 列出工具与参数
curl -sS 'http://127.0.0.1:3000/api/master-league/tools?tool=get_market_overview'  # 今天大盘/行业/涨停池
curl -sS 'http://127.0.0.1:3000/api/master-league/tools?tool=screen_stocks&industry=医药&minAmountYi=5&sortBy=changePct'
curl -sS 'http://127.0.0.1:3000/api/master-league/tools?tool=get_stock_quote&code=600276'
```

### 单大师试跑（会真实调用模型）

```bash
curl -sS -X POST 'http://127.0.0.1:3000/api/master-league/agent' \
  -H 'Content-Type: application/json' -d '{"masterId":"livermore"}'
```

返回内容包含：工具调用轨迹、最终决策、真实 token 用量与成本、以及当日累计台账。
成本闸门默认「4 轮 / 8 次工具调用 / 单次 30k token / 当日 200k token」，可用 `MASTER_LEAGUE_AGENT_*` 环境变量收紧（见 `.env.example`）。
生产环境需配置 `MASTER_LEAGUE_AGENT_TOKEN` 并在请求头带 `x-agent-token`，否则该接口只在非生产环境可用。

### 大师每日决策（AI 自主决策）

每个交易日收盘后，六位大师各自调用工具看行情、看自己的持仓，然后给出下一交易日的操作计划（1~3 个动作），
计划落库后由结算引擎按真实开盘价执行、收盘价结算。**模型只出意图，成交价与收益永远由引擎计算。**

```bash
# 手动跑一次（决策 + 互评），?master=livermore 可只跑一位，?skipCommentary=1 只跑决策
curl -sS 'http://127.0.0.1:3000/api/cron/master-league-daily' -H "Authorization: Bearer $CRON_SECRET"
```

- 定时：服务器 crontab 每小时 `:35` 唤醒 `scripts/run-daily-cron.sh`，脚本按北京时间精确判断 15:35–15:44，且通过最新交易日校验自动跳过周末与节假日。
- 成本：六位决策约 ¥0.13~0.20/天，互评约 ¥0.01/天，合计 **约 ¥4/月**。
- 兜底：某位大师当天没有 AI 计划时，自动回退到 `src/data/masterLeague.js` 的预置剧本，比赛不会中断。

### 大师互评（AI 现场生成）

```bash
# 生成当天六位大师的互评（真实调用模型，整天约 ¥0.01）
curl -sS -X POST 'http://127.0.0.1:3000/api/master-league/commentary' \
  -H 'Content-Type: application/json' -d '{"all":true}'

# 只读缓存（页面用的就是它，不花钱）
curl -sS 'http://127.0.0.1:3000/api/master-league/commentary?master=loeb'
```

互评由 AI 依据「对方今天的真实操作 + 最新持仓 + 排名 + 当天大盘」生成，每条都带本人回怼，并强制只能引用给定数据（不许编造股数/价格/收益）。
结果按天缓存，**访客刷新页面不产生费用**；生成需授权（生产环境配置 `MASTER_LEAGUE_AGENT_TOKEN`）。

## 部署

### 腾讯云 Lighthouse（当前生产）

生产服务器为腾讯云香港 Lighthouse，使用 Docker Compose 运行 Next.js standalone，Nginx 负责 HTTPS 入口。`main` 分支推送后由服务器定时检查更新并自动拉取、构建、重启容器，再校验 `/api/health` 返回的构建 commit，通常在 1 分钟内上线。

服务器不需要 GitHub 保存任何服务器私钥；自动部署由服务器自身的 crontab 完成。Cloudflare Cache Rule 对图片、字体和 favicon 设置 30 天边缘缓存、1 天浏览器缓存，`_next/static` 使用一年 immutable 缓存。

首屏采用静态资源懒加载和非默认模块按需挂载；未打开的模块不会在后台加载代码或请求接口，完整回归数据见 `memory/QA.md`。

服务器上的 `/opt/think-tank/.env.production` 保存真实运行密钥，不进入 Git 和 Docker 构建上下文。`NEXT_PUBLIC_*` 变量会在构建时作为 Docker build args 注入。

服务器初始化、Cloudflare 源站证书、DNS 与防火墙步骤见 [`DEPLOY.md`](./DEPLOY.md)。

### Docker 自建

```bash
cp .env.example .env.production
set -a && source .env.production && set +a
docker compose up -d --build
```

## 开源许可

[MIT](./LICENSE)

## 免责声明

本项目及其中所有 AI 生成内容仅供学习、交流与娱乐，不构成任何投资建议、意见或要约。股市有风险，入市需谨慎。

## 公司深度调研

在功能箱或手机「公司研究」目录中选择 [公司深度调研](/?tab=toolbox&tool=company-research)，输入 A 股公司名称或六位代码，生成十步分析。每步默认看判断、方法与图示，数据表与算式可展开，引用来源可点；同一股票 7 天内的共享结果直接复用，历史分析可再次打开。旧 /research 链接会转到 symbol 深链。验收范围见 memory/QA.md 第 53 节。
