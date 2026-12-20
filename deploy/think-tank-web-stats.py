#!/usr/bin/env python3
"""Generate a lightweight daily web traffic dashboard from Nginx access logs."""

from __future__ import annotations

import gzip
import html
import os
import re
import sys
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlparse, urlsplit

CST = timezone(timedelta(hours=8))
LOG_DIR = Path(os.environ.get("THINK_TANK_LOG_DIR", "/var/log/think-tank"))
OUT_DIR = Path(os.environ.get("THINK_TANK_STATS_OUT", "/var/www/think-tank-stats"))
MAX_DAYS = int(os.environ.get("THINK_TANK_STATS_DAYS", "90"))
SITE_HOSTS = {"yieldglide.com", "www.yieldglide.com"}

# Nginx: $client_ip - $remote_user [$time_local] "$request" $status $bytes "$referer" "$ua" "$host" "$rsc" "$prefetch"
LOG_RE = re.compile(
    r'^(?P<ip>\S+) - \S+ \[(?P<ts>[^\]]+)\] "(?P<request>(?:[^"\\]|\\.)*)" '
    r'(?P<status>\d{3}) (?P<bytes>\d+|-) "(?P<referer>(?:[^"\\]|\\.)*)" '
    r'"(?P<ua>(?:[^"\\]|\\.)*)" "(?P<host>(?:[^"\\]|\\.)*)" '
    r'"(?P<rsc>(?:[^"\\]|\\.)*)" "(?P<prefetch>(?:[^"\\]|\\.)*)"$'
)

BOT_RE = re.compile(
    r"(?:bot|crawler|spider|slurp|bingpreview|curl|wget|python|go-http-client|headless|"
    r"monitor|uptime|facebook|semrush|ahref|mj12|bytespider|petal|claude|gptbot|ccbot|"
    r"inspectiontool|lighthouse|pagespeed|phantomjs|playwright|puppeteer|okhttp|java/|"
    r"axios|node-fetch|undici|libwww|scrapy|mediapartners|feedfetcher|slackbot|discordbot|"
    r"telegrambot|whatsapp|skypeuripreview|applebot|baiduspider|sogou|360spider|yisouspider|"
    r"yandex|duckduckbot|seznam|exabot|ia_archiver|archive\.org_bot|wp\.com mshots|preview)",
    re.I,
)

STATIC_RE = re.compile(
    r"\.(?:js|mjs|css|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot|xml|txt|json|"
    r"webmanifest|mp4|webm|mp3|pdf|zip|gz)$",
    re.I,
)

EXCLUDED_PREFIXES = (
    "/api/",
    "/_next/",
    "/__stats",
    "/.well-known/",
    "/baidu_verify_",
)
EXCLUDED_EXACT = {
    "/robots.txt",
    "/sitemap.xml",
    "/favicon.ico",
    "/favicon.png",
    "/apple-touch-icon.png",
    "/og-image.png",
    "/site.webmanifest",
    "/manifest.json",
}

MOBILE_RE = re.compile(r"Mobile|Android|iPhone|iPod|Windows Phone|HarmonyOS", re.I)
TABLET_RE = re.compile(r"iPad|Tablet", re.I)


@dataclass
class DayStats:
    pageviews: int = 0
    visitors: set[str] = field(default_factory=set)
    pages: Counter[str] = field(default_factory=Counter)
    page_visitors: dict[str, set[str]] = field(default_factory=lambda: defaultdict(set))
    sources: Counter[str] = field(default_factory=Counter)
    devices: Counter[str] = field(default_factory=Counter)
    browsers: Counter[str] = field(default_factory=Counter)


def unescape_log(value: str) -> str:
    return value.replace("\\\"", "\"").replace("\\\\", "\\")


def normalize_host(value: str) -> str:
    host = unescape_log(value).strip().lower().strip('"')
    if host.startswith("["):
        return host
    return host.split(":", 1)[0].rstrip(".")


def classify_browser(ua: str) -> str:
    if "MicroMessenger/" in ua:
        return "微信内置浏览器"
    if "QQBrowser/" in ua:
        return "QQ 浏览器"
    if "Edg/" in ua or "EdgA/" in ua or "EdgiOS/" in ua:
        return "Edge"
    if "Firefox/" in ua or "FxiOS/" in ua:
        return "Firefox"
    if "Chrome/" in ua or "CriOS/" in ua:
        return "Chrome"
    if "Safari/" in ua:
        return "Safari"
    return "其他浏览器"


def classify_device(ua: str) -> str:
    if TABLET_RE.search(ua):
        return "平板"
    if MOBILE_RE.search(ua):
        return "手机"
    return "电脑"


def is_human_browser(ua: str) -> bool:
    if not ua or ua == "-":
        return False
    if "mozilla/5.0" not in ua.lower():
        return False
    return BOT_RE.search(ua) is None


SAFE_QUERY_KEYS = {"tab", "tool", "ref"}
SAFE_QUERY_VALUE_RE = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")


def is_page_request(method: str, raw_target: str, status: str, rsc: str, prefetch: str) -> str | None:
    if method != "GET" or status != "200":
        return None
    if rsc.strip() not in {"", "-"} or prefetch.strip() not in {"", "-"}:
        return None
    if not raw_target.startswith("/"):
        return None
    parsed = urlsplit(raw_target)
    if parsed.scheme or parsed.netloc:
        return None
    path = unquote(parsed.path) or "/"
    if any(path.startswith(prefix) for prefix in EXCLUDED_PREFIXES):
        return None
    if path in EXCLUDED_EXACT or STATIC_RE.search(path):
        return None
    if "/../" in path or path.endswith("/.."):
        return None
    if any(part.startswith(".") for part in path.split("/") if part):
        return None
    if not parsed.query:
        return path

    params = {}
    for key, value in parse_qsl(parsed.query, keep_blank_values=True):
        if key not in SAFE_QUERY_KEYS or not SAFE_QUERY_VALUE_RE.fullmatch(value):
            return None
        params[key] = value
    label = path
    if "tab" in params:
        label += f"?tab={params['tab']}"
        if "tool" in params:
            label += f"&tool={params['tool']}"
    elif "tool" in params:
        label += f"?tool={params['tool']}"
    return label


def referrer_source(ref: str) -> str:
    ref = unescape_log(ref).strip()
    if not ref or ref == "-":
        return "直接访问"
    parsed = urlparse(ref if "://" in ref else f"https://{ref}")
    host = (parsed.netloc or parsed.path.split("/", 1)[0]).lower().split(":", 1)[0]
    host = host.removeprefix("www.")
    if not host:
        return "其他来源"
    if host in {"yieldglide.com"}:
        return "站内跳转"
    return host


def iter_log_lines():
    files = sorted(LOG_DIR.glob("access.log*"))
    for path in files:
        if not path.is_file():
            continue
        opener = gzip.open if path.suffix == ".gz" else open
        try:
            with opener(path, "rt", encoding="utf-8", errors="replace") as handle:
                for line in handle:
                    yield line.rstrip("\n")
        except (OSError, EOFError) as exc:
            print(f"warning: cannot read {path}: {exc}", file=sys.stderr)


def collect(days: dict[date, DayStats], cutoff: date, today: date) -> tuple[int, int]:
    accepted = 0
    ignored = 0
    for line in iter_log_lines():
        match = LOG_RE.match(line)
        if not match:
            ignored += 1
            continue
        host = normalize_host(match.group("host"))
        if host not in SITE_HOSTS:
            ignored += 1
            continue
        try:
            dt = datetime.strptime(match.group("ts"), "%d/%b/%Y:%H:%M:%S %z").astimezone(CST)
        except ValueError:
            ignored += 1
            continue
        day = dt.date()
        if day < cutoff or day > today + timedelta(days=1):
            ignored += 1
            continue
        ua = unescape_log(match.group("ua"))
        if not is_human_browser(ua):
            ignored += 1
            continue
        request = unescape_log(match.group("request"))
        parts = request.split(" ", 2)
        if len(parts) < 2:
            ignored += 1
            continue
        path = is_page_request(
            parts[0],
            parts[1],
            match.group("status"),
            unescape_log(match.group("rsc")),
            unescape_log(match.group("prefetch")),
        )
        if not path:
            ignored += 1
            continue
        ip = match.group("ip").strip()
        if not ip or ip == "-":
            ignored += 1
            continue

        stat = days[day]
        visitor_id = f"{ip}|{classify_browser(ua)}|{classify_device(ua)}"
        stat.pageviews += 1
        stat.visitors.add(visitor_id)
        stat.pages[path] += 1
        stat.page_visitors[path].add(visitor_id)
        stat.sources[referrer_source(match.group("referer"))] += 1
        stat.devices[classify_device(ua)] += 1
        stat.browsers[classify_browser(ua)] += 1
        accepted += 1
    return accepted, ignored


def e(value: object) -> str:
    return html.escape(str(value), quote=True)


def pct(part: int, total: int) -> float:
    return (part / total * 100.0) if total else 0.0


def short_path(path: str, limit: int = 46) -> str:
    return path if len(path) <= limit else path[: limit - 1] + "…"


def render_dashboard(days: dict[date, DayStats], today: date) -> str:
    def stats_for(day: date) -> DayStats:
        return days.get(day, DayStats())

    day_list = [today - timedelta(days=offset) for offset in range(MAX_DAYS - 1, -1, -1)]
    chart_days = day_list[-14:]
    today_stat = stats_for(today)
    yesterday_stat = stats_for(today - timedelta(days=1))

    def total_pv(count: int) -> int:
        return sum(stats_for(today - timedelta(days=i)).pageviews for i in range(count))

    def average_pv(count: int) -> float:
        return total_pv(count) / count if count else 0.0

    pv_today = today_stat.pageviews
    uv_today = len(today_stat.visitors)
    pv_yesterday = yesterday_stat.pageviews
    pv_diff = pv_today - pv_yesterday
    pv_diff_text = f"昨日 {pv_yesterday} 次 · 变化 {pv_diff:+d}" if pv_yesterday else f"昨日 {pv_yesterday} 次"
    pages_per_visitor = (pv_today / uv_today) if uv_today else 0.0
    pv_7 = total_pv(7)
    pv_30 = total_pv(30)
    chart_max = max([stats_for(d).pageviews for d in chart_days] + [stats_for(d).visitors.__len__() for d in chart_days] + [1])

    chart_html = []
    for day in chart_days:
        s = stats_for(day)
        pv_h = max(1 if s.pageviews else 0, round(s.pageviews / chart_max * 100))
        uv_h = max(1 if s.visitors else 0, round(len(s.visitors) / chart_max * 100))
        chart_html.append(
            f'<div class="chart-col" title="{day:%m-%d}：{s.pageviews} 次浏览，{len(s.visitors)} 位访客">'
            f'<div class="bar-wrap"><span class="bar pv" style="height:{pv_h}%"></span>'
            f'<span class="bar uv" style="height:{uv_h}%"></span></div>'
            f'<span class="chart-label">{day:%m/%d}</span></div>'
        )

    weekday_cn = "一二三四五六日"
    table_rows = []
    for day in reversed(day_list[-30:]):
        s = stats_for(day)
        top_page = s.pages.most_common(1)[0][0] if s.pages else "—"
        top_source = s.sources.most_common(1)[0][0] if s.sources else "—"
        pv_uv = (s.pageviews / len(s.visitors)) if s.visitors else 0.0
        today_badge = ' <span class="badge">今天</span>' if day == today else ""
        table_rows.append(
            f"<tr><td>{day:%Y-%m-%d}{today_badge}</td><td>周{weekday_cn[day.weekday()]}</td>"
            f"<td class=\"num\">{s.pageviews}</td><td class=\"num\">{len(s.visitors)}</td>"
            f"<td class=\"num\">{pv_uv:.1f}</td><td class=\"path-cell\">{e(top_page)}</td>"
            f"<td>{e(top_source)}</td></tr>"
        )

    def aggregate_recent(days_back: int):
        pages: Counter[str] = Counter()
        page_visitors: dict[str, set[str]] = defaultdict(set)
        sources: Counter[str] = Counter()
        devices: Counter[str] = Counter()
        browsers: Counter[str] = Counter()
        for i in range(days_back):
            s = stats_for(today - timedelta(days=i))
            pages.update(s.pages)
            for page, visitors in s.page_visitors.items():
                page_visitors[page].update(visitors)
            sources.update(s.sources)
            devices.update(s.devices)
            browsers.update(s.browsers)
        return pages, page_visitors, sources, devices, browsers

    pages_7, page_visitors_7, sources_7, devices_7, browsers_7 = aggregate_recent(7)

    top_page_rows = []
    table_page_total = sum(pages_7.values())
    for idx, (page, count) in enumerate(pages_7.most_common(10), 1):
        uv = len(page_visitors_7[page])
        width = pct(count, pages_7.most_common(1)[0][1] if pages_7 else 1)
        top_page_rows.append(
            f'<div class="rank-row"><span class="rank">{idx}</span><div class="rank-main">'
            f'<div class="rank-top"><code>{e(short_path(page))}</code><span>{count} 次 · {uv} 人</span></div>'
            f'<div class="progress"><i style="width:{width:.1f}%"></i></div></div></div>'
        )

    source_rows = []
    if sources_7:
        source_max = sources_7.most_common(1)[0][1]
        for idx, (source, count) in enumerate(sources_7.most_common(8), 1):
            width = pct(count, source_max)
            source_rows.append(
                f'<div class="rank-row"><span class="rank">{idx}</span><div class="rank-main">'
                f'<div class="rank-top"><span class="source-name">{e(source)}</span><span>{count} 次</span></div>'
                f'<div class="progress soft"><i style="width:{width:.1f}%"></i></div></div></div>'
            )

    device_total = sum(devices_7.values())
    device_rows = []
    for name in ("手机", "电脑", "平板"):
        count = devices_7.get(name, 0)
        device_rows.append(
            f'<div class="split-row"><span>{name}</span><div class="progress soft"><i style="width:{pct(count, device_total):.1f}%"></i></div>'
            f'<strong>{pct(count, device_total):.0f}%</strong></div>'
        )

    browser_rows = []
    browser_total = sum(browsers_7.values())
    for name, count in browsers_7.most_common(6):
        browser_rows.append(
            f'<div class="split-row"><span>{e(name)}</span><div class="progress soft"><i style="width:{pct(count, browser_total):.1f}%"></i></div>'
            f'<strong>{pct(count, browser_total):.0f}%</strong></div>'
        )

    def empty_state(rows: list[str], text: str) -> str:
        return "".join(rows) if rows else f'<p class="empty">{text}</p>'

    generated_at = datetime.now(CST).strftime("%Y-%m-%d %H:%M:%S")
    total_7_uv_union = set().union(*(stats_for(today - timedelta(days=i)).visitors for i in range(7))) if True else set()
    last_log_date = max(days.keys()) if days else None
    coverage = f"已收录至 {last_log_date:%Y-%m-%d}" if last_log_date else "等待首条网页访问"

    return f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive">
<title>大师吵股 · 网站每日访问统计</title>
<style>
:root {{ --bg:#f5f0e6; --paper:#fffdf8; --ink:#23211d; --muted:#716c61; --line:#e3dbca; --gold:#b7872f; --gold-soft:#ead7a7; --teal:#28786b; --teal-soft:#d9ebe6; }}
* {{ box-sizing:border-box; }}
body {{ margin:0; background:var(--bg); color:var(--ink); font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif; font-variant-numeric:tabular-nums; }}
.wrap {{ max-width:1180px; margin:0 auto; padding:32px 24px 56px; }}
header {{ display:flex; justify-content:space-between; gap:20px; align-items:flex-end; margin-bottom:24px; }}
.eyebrow {{ color:var(--gold); font-weight:700; letter-spacing:.12em; font-size:12px; margin-bottom:8px; }}
h1 {{ margin:0; font-size:30px; line-height:1.2; letter-spacing:-.02em; }}
.meta {{ color:var(--muted); font-size:13px; text-align:right; line-height:1.7; }}
.grid {{ display:grid; gap:16px; }}
.kpis {{ grid-template-columns:repeat(4,minmax(0,1fr)); margin-bottom:16px; }}
.card {{ background:var(--paper); border:1px solid var(--line); border-radius:16px; padding:20px; }}
.kpi .label {{ color:var(--muted); font-size:13px; margin-bottom:10px; }}
.kpi .value {{ font-size:34px; line-height:1; font-weight:750; letter-spacing:-.03em; }}
.kpi .sub {{ color:var(--muted); font-size:12px; margin-top:11px; }}
.two {{ grid-template-columns:1.35fr .85fr; margin-bottom:16px; }}
h2 {{ margin:0 0 16px; font-size:16px; }}
h2 small {{ color:var(--muted); font-weight:500; margin-left:8px; }}
.legend {{ display:flex; gap:16px; color:var(--muted); font-size:12px; margin-bottom:10px; }}
.dot {{ width:9px; height:9px; border-radius:50%; display:inline-block; margin-right:5px; }}
.chart {{ height:190px; display:flex; align-items:flex-end; gap:6px; padding-top:6px; }}
.chart-col {{ flex:1; min-width:0; display:flex; flex-direction:column; align-items:center; height:100%; }}
.bar-wrap {{ height:158px; width:100%; display:flex; align-items:flex-end; justify-content:center; gap:3px; border-bottom:1px solid var(--line); }}
.bar {{ width:38%; max-width:11px; min-height:0; border-radius:4px 4px 0 0; display:block; }}
.bar.pv {{ background:var(--gold); }} .bar.uv {{ background:var(--teal); }}
.chart-label {{ color:var(--muted); font-size:11px; margin-top:7px; white-space:nowrap; }}
.split-row {{ display:grid; grid-template-columns:86px 1fr 42px; align-items:center; gap:10px; margin:11px 0; font-size:13px; }}
.split-row strong {{ text-align:right; font-size:13px; }}
.progress {{ height:6px; background:#ede6d8; border-radius:99px; overflow:hidden; margin-top:8px; }}
.progress i {{ display:block; height:100%; background:var(--gold); border-radius:99px; }}
.progress.soft i {{ background:var(--teal); }}
.rank-row {{ display:flex; gap:10px; align-items:flex-start; padding:9px 0; }}
.rank {{ width:22px; height:22px; flex:0 0 22px; border-radius:50%; background:#f0e6d2; color:#80621f; font-size:12px; display:grid; place-items:center; margin-top:1px; }}
.rank-main {{ flex:1; min-width:0; }}
.rank-top {{ display:flex; justify-content:space-between; gap:10px; font-size:13px; }}
.rank-top code, .source-name {{ overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }}
.rank-top span {{ color:var(--muted); white-space:nowrap; font-size:12px; }}
code {{ font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:12px; }}
.table-card {{ margin-top:16px; }}
.table-scroll {{ overflow-x:auto; }}
table {{ width:100%; border-collapse:collapse; font-size:13px; }}
th {{ text-align:left; color:var(--muted); font-weight:600; padding:10px 12px; border-bottom:1px solid var(--line); white-space:nowrap; }}
td {{ padding:11px 12px; border-bottom:1px solid #eee8dc; white-space:nowrap; }}
tr:last-child td {{ border-bottom:0; }}
td.num, th.num {{ text-align:right; }}
.path-cell {{ max-width:290px; overflow:hidden; text-overflow:ellipsis; }}
.badge {{ display:inline-block; margin-left:6px; padding:2px 7px; border-radius:99px; background:var(--teal-soft); color:var(--teal); font-size:11px; font-weight:700; }}
.empty {{ color:var(--muted); font-size:13px; padding:12px 0; }}
.note {{ margin-top:16px; color:var(--muted); font-size:12px; line-height:1.8; }}
.note strong {{ color:var(--ink); }}
footer {{ margin-top:24px; color:var(--muted); font-size:12px; display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap; }}
@media (max-width:900px) {{ .kpis {{ grid-template-columns:repeat(2,1fr); }} .two {{ grid-template-columns:1fr; }} }}
@media (max-width:600px) {{ .wrap {{ padding:20px 14px 40px; }} header {{ display:block; }} .meta {{ text-align:left; margin-top:10px; }} .kpis {{ grid-template-columns:1fr 1fr; }} .kpi .value {{ font-size:28px; }} .chart {{ gap:3px; }} .chart-label {{ font-size:9px; transform:rotate(-35deg); }} }}
</style>
</head>
<body>
<div class="wrap">
<header>
  <div>
    <div class="eyebrow">YIELDGLIDE.COM · TRAFFIC</div>
    <h1>网站每日访问统计</h1>
  </div>
  <div class="meta">每 5 分钟更新一次<br>更新于 {generated_at}（北京时间）<br>{e(coverage)}</div>
</header>

<section class="grid kpis">
  <div class="card kpi"><div class="label">今日网页浏览</div><div class="value">{pv_today}</div><div class="sub">{e(pv_diff_text)}</div></div>
  <div class="card kpi"><div class="label">今日访客</div><div class="value">{uv_today}</div><div class="sub">人均浏览 {pages_per_visitor:.1f} 页</div></div>
  <div class="card kpi"><div class="label">近 7 日网页浏览</div><div class="value">{pv_7}</div><div class="sub">日均 {average_pv(7):.1f} 次 · 去重访客 {len(total_7_uv_union)} 人</div></div>
  <div class="card kpi"><div class="label">近 30 日网页浏览</div><div class="value">{pv_30}</div><div class="sub">日均 {average_pv(30):.1f} 次</div></div>
</section>

<section class="grid two">
  <div class="card">
    <h2>最近 14 天趋势</h2>
    <div class="legend"><span><i class="dot" style="background:var(--gold)"></i>网页浏览</span><span><i class="dot" style="background:var(--teal)"></i>访客</span></div>
    <div class="chart">{''.join(chart_html)}</div>
  </div>
  <div class="card">
    <h2>访问设备 <small>近 7 天</small></h2>
    {empty_state(device_rows, '暂无数据')}
    <h2 style="margin-top:24px">浏览器 <small>近 7 天</small></h2>
    {empty_state(browser_rows, '暂无数据')}
  </div>
</section>

<section class="grid two">
  <div class="card">
    <h2>热门页面 <small>近 7 天 · 浏览 {table_page_total} 次</small></h2>
    {empty_state(top_page_rows, '等待真实网页访问后显示')}
  </div>
  <div class="card">
    <h2>访问来源 <small>近 7 天</small></h2>
    {empty_state(source_rows, '等待真实网页访问后显示')}
  </div>
</section>

<section class="card table-card">
  <h2>每日明细 <small>最近 30 天</small></h2>
  <div class="table-scroll">
    <table>
      <thead><tr><th>日期</th><th>星期</th><th class="num">网页浏览</th><th class="num">访客</th><th class="num">人均页数</th><th>当日热门页面</th><th>主要来源</th></tr></thead>
      <tbody>{''.join(table_rows)}</tbody>
    </table>
  </div>
</section>

<div class="note">
  <strong>统计口径：</strong>仅统计 yieldglide.com 与 www.yieldglide.com 的正常网页访问；已排除 API、静态资源、Next.js 预取、HTTP 错误、已知搜索引擎爬虫和脚本请求。访客按“访客 IP + 浏览器类型 + 设备类型”按日去重；同一公司/家庭网络可能共享出口 IP，因此数值是合理估算。<br>
  <strong>数据来源：</strong>腾讯云轻量服务器 Nginx 访问日志，访客 IP 优先读取 Cloudflare 的 CF-Connecting-IP，日志保留 120 天。
</div>
<footer><span>大师吵股 · 内部访问统计</span><span>本页不展示访客原始 IP，不包含用户账号或分析内容。</span></footer>
</div>
</body>
</html>
"""


def main() -> int:
    now = datetime.now(CST)
    today = now.date()
    cutoff = today - timedelta(days=MAX_DAYS - 1)
    days: dict[date, DayStats] = defaultdict(DayStats)
    accepted, ignored = collect(days, cutoff, today)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    report = render_dashboard(days, today)
    tmp = OUT_DIR / "index.html.tmp"
    final = OUT_DIR / "index.html"
    tmp.write_text(report, encoding="utf-8")
    os.chmod(tmp, 0o644)
    tmp.replace(final)
    print(
        f"generated {final}: accepted={accepted}, ignored={ignored}, "
        f"days_with_traffic={len(days)}, generated_at={now.isoformat()}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
