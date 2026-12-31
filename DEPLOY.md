# 自建服务器部署 + 百度 SEO 操作指南

> 账户类操作（买服务器、登录百度站长、DNS）需要你本人完成；当前生产已迁移到腾讯云香港 Lighthouse，代码、服务器自动拉取和部署脚本已备好。

## 一、买服务器（选一个方向）

| 方向 | 优点 | 缺点 | 推荐 |
|---|---|---|---|
| 国内云（腾讯云轻量/阿里云轻量） | 国内访问快 | 域名需 ICP 备案（1-2 周） | 有国内域名+愿意备案 |
| 香港/海外节点（Vultr、DigitalOcean、腾讯云香港轻量） | **免备案**，即刻可用 | 国内访问略慢（用 Cloudflare 加速可缓解） | **新手最省事** |

- 最低配置：2 核 2G、40G SSD、系统 Ubuntu 22.04 / Debian 12。约 ¥50-100/月，新用户常有优惠。
- 你项目已在用 Cloudflare，选香港/海外节点 + Cloudflare 加速是性价比最高的组合。

## 二、服务器上部署（Docker 一条龙）

1. 服务器装 Docker：`curl -fsSL https://get.docker.com | sh`。
2. 克隆仓库到 `/opt/think-tank`。
3. 服务器上准备环境变量：`cp .env.local .env.production`，并确认 `NEXT_PUBLIC_SITE_URL=https://yieldglide.com`。
4. 执行 `set -a && source .env.production && set +a`，再运行 `docker compose up -d --build`。
5. 安装 Nginx，使用 Cloudflare Origin Certificate 配置 443；Cloudflare SSL/TLS 设为 Full (strict)。
6. 服务器 crontab 每分钟运行 `scripts/auto-deploy-tencent.sh`；push `main` 后检测到新提交即自动执行 `scripts/deploy-tencent.sh`，并校验 `/api/health` 返回的构建 commit。
7. `scripts/run-daily-cron.sh` 由 crontab 每小时 `:35` 唤醒，只在北京时间 15:35–15:44 执行每日联赛任务。

### 邮箱验证码和账号邀请

Docker Compose 默认设置 `MEMBERSHIP_PREVIEW=1`。关闭正式会员时仍可展示会员方案并快速注册登录，不进行扣次切换、订单操作或收款。设置为 0 可在关闭正式会员时隐藏入口。正式会员开关优先，正式启用前须先完成会员迁移和管理员、收款配置。

生产环境使用 Resend 东京区，发信人是 `大师吵股 <noreply@mail.yieldglide.com>`。Cloudflare 管理 DKIM TXT 及 send.mail、rsend.mail 两条 CNAME，按 Resend 该域名页面的实际值配置。Supabase Site URL 设为 `https://yieldglide.com`。自定义 SMTP 使用 `smtp.resend.com`、端口 465、用户名 resend 和限定此子域名的发送密钥。当前每小时上限 30 封。凭据只写入 Supabase SMTP 密码框。若 Auth 日志出现 535，核对密钥与域名，并通过实际收信确认。

1. 复用 Supabase Auth。确认项目启用 Email、允许注册、开启 Confirm email，关闭隐式确认。先配置验证过发件域名的自定义 SMTP。默认发信只适合项目团队测试。
2. 在 Supabase Auth 中将验证码设为 6 位、有效 600 秒、重发间隔 60 秒。注册确认和 Magic Link 两个模板都使用 [email-otp.html](supabase/email-otp.html)，邮件中必须包含 `{{ .Token }}`。注册模板另保留 `{{ .ConfirmationURL }}` 链接，兼容旧密码注册页面。老用户仍能用密码登录。按发信套餐调整 Supabase 的每小时邮件上限。
3. 可用脚本代替上述邮件配置。在本机被 Git 忽略的 `.env.local` 提供 `SUPABASE_ACCESS_TOKEN`，未配置 SMTP 时还需 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASS`、`SMTP_FROM`。已配好自定义 SMTP 时可全部省略这五项。管理令牌和 SMTP 凭据仅供本机配置，不放在前端、镜像或生产运行环境中。执行前核对目标项目和已有模板。默认只检查，显式 `--apply` 会替换两个模板与上述验证设置，邮件上限为 2 时会改为每小时 30 封。配置后移除本机临时管理令牌。
4. 邀请沿用 [membership.sql](supabase/membership.sql) 中的账号、关系表及初始化函数。已有这些对象的项目无需迁移。未启用付费会员且缺少这些对象的库使用 [account-invitations.sql](supabase/account-invitations.sql) 一次性初始化。用实际 SELECT 和 RPC 检查权限与返回状态，不能只看 HEAD 的空响应。站点服务端需要 `SUPABASE_SERVICE_ROLE_KEY`，浏览器只使用 `NEXT_PUBLIC_SUPABASE_URL` 和 `NEXT_PUBLIC_SUPABASE_ANON_KEY`。不需要打开付费会员。合规和会员模拟模式禁用新账号邀请接口。
5. 发布前用两个授权测试邮箱核对收信、验证码登录、老用户密码登录、邀请码带入与实际数据库记录。旧自动确认账号不能据此认定已验证过邮箱。核查老账号白名单、绑定邮箱及密码状态，尤其是有额外权限的账号。回滚时保留邮箱确认，避免重新放开无验证注册。

```sh
node --env-file=.env.local scripts/configure-email-otp.mjs
node --env-file=.env.local scripts/configure-email-otp.mjs --apply
```

若 Supabase 仍允许邮箱自动确认，站点会停止请求验证码，已有账户可用密码登录。参阅 [Supabase 自定义 SMTP](https://supabase.com/docs/guides/auth/auth-smtp) 和 [验证码模板](https://supabase.com/docs/guides/auth/auth-email-passwordless)。

### 合规模式开关

在 `/opt/think-tank/.env.production` 中设置：

```bash
COMPLIANCE_MODE=0   # 完整版（默认）
COMPLIANCE_MODE=1   # 合规预览版：保留原模块名，输出改为研究、事实和投教
```

线上当前保持 `COMPLIANCE_MODE=0`，即维持原完整版；该开关只在服务端环境变量控制，前端不提供切换入口。修改 `.env.production` 后执行 `docker compose up -d`（无需重新构建）即可切换。开启合规模式后：

- 前端导航、功能大厅、SEO/sitemap 自动收口；合规版保留大师PK（研究版）、巴菲特的早餐（研究版）、基础面研究、芒格教你读财报（事实解读版）、纳瓦尔知识学堂（通识版）、供应链瓶颈分析（研究版）、行业周期分析（数据版）、我的自选股、上证指数脱水；
- 前端隐藏大师实盘联赛、缠中说禅、选股策略大赏、跟踪大师动态四个入口，源码和完整版代码保留；
- 保留原交互的模块走同一入口的合规分支：`/api/chat`、`/api/breakfast`、`/api/fundamental`、`/api/stock-choke`、`/api/explain`、`/api/context`、`/api/match-masters` 在合规模式注入研究规则、拦截直接荐股诉求并过滤输出；`/api/industry-cycle` 改用数据型提示词并隐藏股票位置、周期矩阵和最终投资判断；
- 仍隐藏模块的旧接口返回 `403 COMPLIANCE_MODE_BLOCKED`：`/api/zen`、`/api/strategy-extract`、`/api/master-league*`、`/api/pools/review|suggest|ratings`、`/api/virtual-master`、`/api/share-results` 等；
- 历史分享页 `/share/<id>` 暂不展示；
- 每日联赛定时任务自动跳过，避免继续生成交易计划；
- `/api/compliance/status` 可查看当前开关状态。

本地验证：`npm run dev:compliance`，或直接访问 `http://127.0.0.1:3000/api/compliance/status`。

### 会员 / 积分 / 支付

会员系统在合规模式开启时默认跟随启用（`MEMBERSHIP_ENABLED` 留空即跟随 `COMPLIANCE_MODE`）。测试环境与生产环境的配置不同：

**测试环境（本地/预发）**

```bash
MEMBERSHIP_ENABLED=1
MEMBERSHIP_TEST_MODE=1
MEMBERSHIP_STORE=local
# 可选：指定本地 JSON 文件
# MEMBERSHIP_STORE_FILE=/opt/think-tank/.data/membership-store.json
```

- 本地测试数据写入 `.data/membership-store.json`（已加入 `.gitignore`）。
- 在两个独立浏览器会话进入「会员中心 → 开通 / 续费 → 注册或登录后开通」。普通测试账号演练付款页切换与添加微信，测试账号 `admin` 在「发码管理」签发。只演练，不要转账。模拟支付接口保留供接口回归。
- 测试账号可输入 `tester-a` / `tester-b` 切换，用来验证账号隔离、研究次数、会员开通和订单记录。
- 合规会员测试临时启动示例（仅用于测试，不要写入线上默认配置）：`COMPLIANCE_MODE=1 MEMBERSHIP_ENABLED=1 MEMBERSHIP_TEST_MODE=1 MEMBERSHIP_STORE=local npx next start -p 3211`。

**生产环境**

1. 在 Supabase SQL Editor 执行 `supabase/membership.sql`。即使已有账号邀请表也需执行完整脚本，增加订单表、体验记录、事务函数和权限。脚本包含注册触发器，应先在测试库验证并备份。
2. 在 `/opt/think-tank/.env.production` 设置：

```bash
COMPLIANCE_MODE=1
MEMBERSHIP_ENABLED=1
MEMBERSHIP_TEST_MODE=0
MEMBERSHIP_STORE=supabase
MEMBERSHIP_NOTIFY_BASE_URL=https://yieldglide.com
NEXT_PUBLIC_SITE_URL=https://yieldglide.com
# Supabase service_role（已有）
SUPABASE_SERVICE_ROLE_KEY=...
```

**微信联系与人工发码**

1. 先完成上面的整份 SQL 迁移。到 Supabase Authentication → Users 找到你已验证的账号，复制用户 UUID。在服务端环境设置 `MEMBERSHIP_ADMIN_IDS` 为这个 UUID，多个用英文逗号分隔。不可填邮箱、微信号或测试名。重启服务生效。有效名单会启用人工发码并停止新的在线下单，清空名单将暂停发码及兑换，切换时先清点未兑换码。生产禁用测试模式。
2. 核对 `public/my-qr.jpg` 或构建时的 `NEXT_PUBLIC_QR_CODE_URL` 是运营者的微信好友二维码。在服务端设置 `MEMBERSHIP_WECHAT_QR` 与/或 `MEMBERSHIP_ALIPAY_QR` 为已核实适用的收款码图片路径或 HTTPS 地址，重启生效。未配置收款码时仍可联系或兑换。测试模式默认展示项目旧收款图片并遮挡，请勿付款。生产没有默认收款图片。人工模式无需配置下方商户回调。上线前核实服务资质、实际收款渠道与售后安排。系统不能验证微信收款，切勿凭截图发码。
3. 管理员登录后打开「会员中心 → 发码管理」，对照微信收到的付款截图，在实际账单核对金额、时间、流水号，确认到账 98 元并登记是否已发过码，再点击「确认收款并生成兑换码」。完整码仅显示一次，复制后通过微信私发。保存发码时间与尾号，误发或丢失时按兑换码末四位查询，结合时间确认对应记录，作废后再补发。新码归首个兑换账号，旧码仍归原账号。已兑换订单不能通过作废撤销，不会自动退款。
4. 先用隔离测试环境验证普通账号无法管理、跨账号并发只有一个成功、重复兑换不增加时长、正常开通可查看订单。生产不得使用演示账号。人工核账另存真实收款凭证，系统记录的确认时间和内部编号不代表支付机构交易流水。

**可选在线支付（未启用人工模式时）**

3. 配置微信支付 v3 Native：

```bash
WECHAT_PAY_APP_ID=...
WECHAT_PAY_MCH_ID=...
WECHAT_PAY_SERIAL_NO=...
WECHAT_PAY_API_V3_KEY=...          # 32 字节 APIv3 密钥
WECHAT_PAY_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
WECHAT_PAY_PLATFORM_CERT="-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----"
```

微信商户平台回调地址填写：`https://yieldglide.com/api/membership/pay/wechat/notify`。

4. 配置支付宝当面付：

```bash
ALIPAY_APP_ID=...
ALIPAY_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
ALIPAY_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"
ALIPAY_GATEWAY=https://openapi.alipay.com/gateway.do
```

支付宝开放平台异步通知地址填写：`https://yieldglide.com/api/membership/pay/alipay/notify`。

5. 上线后验证：
   - `GET /api/membership/status`：未登录返回套餐、providers 与 trialRemaining。未开户渠道不应出现。登录后核对余额、订单和到期日。
   - `POST /api/membership/orders`：生成微信/支付宝二维码；`GET /api/membership/orders/[id]` 轮询订单状态。
   - 支付回调验签、金额校验和幂等开通：年度会员订单状态 `paid`，账户积分 +1,200，会员期顺延 365 天，流水记录 `kind='order'`。当前不单独售卖积分，也不提供积分加油包。
   - 会员中心「会员权益」「开通 / 续费」和登录后的「我的订单」可正常打开；移动端入口为顶部「★ 会员」按钮。
   - 真实支付回调必须在公网 HTTPS 下测试；测试环境没有商户凭证时只能使用 `MEMBERSHIP_TEST_MODE=1` 的模拟支付。

> 注意：`MEMBERSHIP_TEST_MODE=1` 时 `/api/membership/orders/[id]/mock-pay` 才可用，生产环境必须设为 `0`。支付、退款、发票、税务和“真实人物姓名/头像 + AI 模拟”的合规边界仍建议由律师和财务确认。

### 付款前检查

- 本地模板使用 `MEMBERSHIP_STORE=local`，真实付款必须改为 Supabase。模拟支付强制使用本地存储，严禁在公网开启。个人赞助码已从页面移除，不用于确认订单。
- 只有与实际业务及经营场景匹配且已获批的支付产品才可配置。现有微信 Native 适合电脑端扫码，支付宝实现为当面付预下单。手机同机支付和支付宝网站收银台需另行适配。
- 先核验收费功能边界、使用协议、退款流程、商户资质、支付回调和对账，再打开生产入口。未配置渠道时无法创建真实订单。核对 `membership_orders.status`、`paid_at`、`provider_trade_no` 和 `membership_accounts.membership_expires_at`，重复通知不得重复延长。

### 功能白名单（选股池 / 缠中说禅 / 大师实盘联赛）

以下功能只对白名单中的已登录用户开放：

- `pool_cambrian`：寒武纪的鳄鱼预置池（大师股票池列表、移动端鱼池指数、`/api/pools` 的该池请求、`/api/pools/suggest` 预置匹配）；
- `pool_levels`：寒武纪鱼池入场/重仓/第一次止盈/第二次止盈价格；
- `zen_short`：缠中说禅 · 看短线和 `/api/zen`；
- `master_league`：大师实盘联赛入口和 `/api/master-league`、`/api/master-league/commentary`（GET）、`/api/master-league/tools`。

1. 在 Supabase SQL Editor 执行 `supabase/feature_access.sql`，创建 `feature_access_whitelist` 表；脚本已加入四个 feature_key 的 `zhh0551@gmail.com`。
2. 可在 `.env.production` 增加服务端配置（不要加 `NEXT_PUBLIC_` 前缀）：
   ```bash
   FEATURE_WHITELIST_POOL_LEVELS=zhh0551@gmail.com
   FEATURE_WHITELIST_POOL_CAMBIAN=zhh0551@gmail.com
   FEATURE_WHITELIST_ZEN_SHORT=zhh0551@gmail.com
   FEATURE_WHITELIST_MASTER_LEAGUE=zhh0551@gmail.com
   ```
3. 数据库表按 `feature_key`、`email`、`enabled` 管理；新增后约 1 分钟内生效（服务端缓存 60 秒）。
4. 未登录、非白名单用户看不到入口，也不能通过深链打开；受限 API 返回 `403 FEATURE_NOT_AVAILABLE`。合规模式下这些功能仍按合规策略对所有账号隐藏/拦截。
5. 大师联赛内部任务使用 `x-master-league-internal` 头访问数据，生产值为 `CRON_SECRET`，浏览器用户不会持有该凭据。白名单邮箱和价位数据不会进入前端 bundle。

历史赞助接口与会员订单隔离，当前页面不调用。

### 微信联系入口

桌面端左侧栏底部显示「问题反馈 / 扫码反馈问题或建议」，点击后以 Portal 弹层展示个人微信二维码。

- 默认图片：`public/my-qr.jpg`；替换图片后需重新构建或在部署环境设置 `NEXT_PUBLIC_QR_CODE_URL` 覆盖。
- 弹层支持关闭按钮、点击空白处、`Esc` 关闭和「新窗口打开」；在移动端侧栏隐藏时不显示。
- 该入口仅用于反馈与交流，不恢复分享入口，也不承担赞助收款。

## 三、百度搜索资源平台（ziyuan.baidu.com）提交 sitemap

1. 用百度账号登录 https://ziyuan.baidu.com
2. 「普通收录 → 资源提交 → 添加站点」：填你的域名（如 https://your-domain.com）
3. 选择验证方式（推荐**HTML标签验证**）：
   - 百度会给你一段 `<meta name="baidu-site-verification" content="XXXX">`
   - 告诉我这个 XXXX，我帮你替换到 src/app/layout.js 里（现在里面是旧占位值）
   - 部署后点「完成验证」
4. 验证通过后：站点管理 → 普通收录 → **sitemap** → 提交：
   ```
   https://your-domain.com/sitemap.xml
   ```
5. （推荐）**主动推送**，让新链接秒级进入收录队列：
   - 在「普通收录 → 主动推送」里复制你的推送 token
   - 执行（token 只需你自己保管，不放进代码仓库）：
     ```
     BAIDU_SITE_URL=https://your-domain.com BAIDU_PUSH_TOKEN=你的token bash scripts/baidu-push.sh
     ```

## 四、Google 搜索

- sitemap 已在 /sitemap.xml（含首页 + /breakfast）
- Google Search Console（search.google.com）添加站点 → 提交 sitemap 即可
- JSON-LD 结构化数据已内置（WebSite / WebApplication / 能力列表），Google 会自动读取

## 五、验收清单

- [ ] 首页可访问、HTTPS 正常
- [ ] /sitemap.xml 返回 XML
- [ ] 百度验证通过、sitemap 提交成功、主动推送返回 success
- [ ] 服务器上 .env.production 不含明文密钥泄露（勿提交到 git）
- [ ] `http://127.0.0.1:3000/api/health` 返回 200，且 `commit` 与当前部署提交一致

## 六、微信小程序「大师吵股」部署

小程序使用 `wx.login()` + 自有 Next.js API 直连，不使用微信云开发。完整步骤见 [`miniprogram/README.md`](./miniprogram/README.md)。

1. 在腾讯云服务器 `/opt/think-tank/.env.production` 配置：
   - `MINI_APPID=wxefc4526e6d1c6416`
   - `MINI_APPSECRET=<FITRY AppSecret>`
   - `MINI_PROXY_SECRET=<至少 16 位随机密钥>`
   - `MINI_DAILY_FREE_LIMIT=8`
2. 重新部署 Web 端，确认 `/api/mini/session` 已上线。
3. 在 FITRY 小程序后台“开发管理 → 开发设置 → 服务器域名”添加 `https://yieldglide.com` 到 `request` 合法域名。
4. 根目录 `project.config.json` 已使用 FITRY AppID `wxefc4526e6d1c6416`，`miniprogram/config.js` 已指向 `https://yieldglide.com`。
5. 验证新闻分析、行业周期、上证指数脱水、基本面、供应链和财报阅读，再按 `submission/提审包说明.md` 重新评估类目与提交审核。

注意：新增公司、行业、指数和财报分析后，必须在微信公众平台重新确认主体资质与开放类目。小程序仍不提供买卖指令、目标价、收益预测、交易或支付入口。

## 七、网站每日访问统计（Nginx 日志 + 内置仪表盘）

生产统计入口：`https://yieldglide.com/__stats/`。页面使用 HTTP Basic Auth（用户名 `stats`），首次查看可在腾讯云服务器读取凭据：

```bash
ssh -i ~/.ssh/think-tank-tencent_ed25519 ubuntu@124.156.180.247 \
  'sudo cat /root/.think-tank-stats-credentials'
```

组成与口径：

- 日志：`/etc/nginx/conf.d/think-tank-logging.conf` 定义 `think_tank_combined`，优先记录 Cloudflare `CF-Connecting-IP` 真实访客 IP；443 站点写入 `/var/log/think-tank/access.log`，按天压缩保留 120 天。
- 汇总：`/usr/local/bin/think-tank-web-stats`（源码见 `deploy/think-tank-web-stats.py`）每 5 分钟读取最近 90 天日志，按北京时间生成 `/var/www/think-tank-stats/index.html`。
- 页面：今日/昨日浏览与访客、近 7/30 日汇总、14 天趋势、30 天每日明细、热门页面（保留 `?tab` / `?tool`）、来源、设备、浏览器。
- 过滤：只算 `yieldglide.com` / `www.yieldglide.com` 的 GET 200 页面；排除 API、静态资源、Next.js RSC/预取、错误响应、爬虫、脚本、直接 IP Host、隐藏文件扫描和非白名单查询参数。
- 去重：访客按 IP + 浏览器类型 + 设备类型按日去重；页面不展示原始 IP，适合作为趋势与日常运营监控口径。
- 权限：`/__stats/` 由 Nginx 使用 `/etc/nginx/think-tank-stats.htpasswd` 保护，`no-store` 且 `noindex`；明文凭据文件仅 root 可读。
- 刷新：`/etc/cron.d/think-tank-stats` 每 5 分钟执行一次；`logrotate` 配置在 `/etc/logrotate.d/think-tank-stats`。
- 上线边界：2026-12-17 17:48 起的新日志包含真实访客 IP；旧日志仅含 Cloudflare 边缘 IP，不纳入统计。

日常排查：

```bash
sudo /usr/local/bin/think-tank-web-stats
sudo tail -n 20 /var/log/think-tank/stats.log
sudo tail -n 20 /var/log/think-tank/access.log
sudo nginx -t
```

Nginx 站点配置中的 `/__stats/` 区块与 `access_log` 已按上述路径设置；如重新部署到新服务器，可从 `deploy/` 复制日志格式、统计脚本、轮转和 cron 文件，并为 `/__stats/` 生成 `.htpasswd`。

## 公司深度调研 · 待评审

本轮只交开发分支。获准合并后核验 /api/health 的 commit，服务端需能访问 dashi-research.woollyalbum256.chatgpt.site 与 raw.githubusercontent.com。匿名检查 /research/index.html 和历史版本的最终功能箱地址、/api/company-research 的 X-Research-Via、sitemap 和复制链接。合规模式接口与旧路径预期为 404。勿新增重复定时任务，勿合并 research-feed。

## 公司深度调研 v3 · 上线核验

部署后访问 /?tab=toolbox&tool=company-research，匿名输入 002408 检查十步结果、来源链接和展开详情。第二次请求应 `cached:true`，7 天后或新财报/重大公告后失效。docker-compose 会把命名卷 `company_research_cache` 挂到 /app/data，环境变量 `COMPANY_RESEARCH_CACHE_FILE=/app/data/company-research-cache.json`，重建容器仍保留缓存；本地默认 `.data/company-research-cache.json`。确认 `/research/002408-20261228.html` 307 到 `symbol=002408`、sitemap 为 symbol URL，合规模式接口/旧路径仍为 404。知乎稿必须链接主站 symbol 地址。
