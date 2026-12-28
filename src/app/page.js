'use client';

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import { PRESET_MASTERS, snapColorToPalette } from '../data/masters';
import { MASTER_GROUP_ORDER, normalizeGroup } from '../data/masterGroups';
import { QUICK_PICK_GROUPS } from '../data/quickPicks';
import { PRESET_MASTERS_MAP } from '../data/presetMasters';
import { messages } from '../i18n/messages';
import { Card, MasterAvatar, MiniBtn } from '../components/ui';
import MasterProfileModal from '../components/MasterProfileModal';
import MobileShell from '../components/MobileShell';
import { TrialBalance } from '../components/MobileTrial';
import FeatureHall from '../components/FeatureHall';
import { mobileCatalog } from '../lib/mobileCatalog.mjs';
import AiSettingsModal from '../components/AiSettingsModal';
import AuthModal from '../components/AuthModal';
import { AuthProvider } from '../lib/authProvider';
import { ensureAiReady, consumeFree, getAiConfig, setOnNeedConfig } from '../lib/aiGate';
import { membershipFetch, newChargeKey } from '../lib/membershipClient';
import {
  TYPING_INDICATOR_MS,
  TYPEWRITER_DELAY_MS,
  AFTER_TYPE_PAUSE_MS,
  STANCES,
  buildFollowUpPrompt,
  buildOpeningOnlyPrompt,
  buildOneSpeechPrompt,
  buildClosingOnlyPrompt,
  buildVerdictOnlyPrompt,
  buildChatPrompt,
  buildExplainPrompt,
  buildReplyPrompt,
} from '../lib/prompts';
import { marketAwareTtlMs, readJsonCache, writeJsonCache } from '../lib/browserCache.mjs';
import './page.css';
import './breakfast/page.css';
import './mobile.css';
import { DebateRoster, QuestionIdeas, QuickDebate } from '../components/MobileDebate';
import SidebarNav from '../components/SidebarNav';
import CompanyResearch from '../components/CompanyResearch';
import ToolboxTabs from '../components/ToolboxTabs';
import { researchOffers } from '../lib/membershipPlans.mjs';
import { useComplianceMode } from '../components/ComplianceModeProvider';
import { useFeatureAccess } from '../components/FeatureAccessProvider';
import ComplianceBanner from '../components/ComplianceBanner';
import MembershipProvider from '../components/MembershipProvider';
import ContactEntry from '../components/ContactEntry';
import MembershipEntry from '../components/MembershipEntry';
import Dice3D from '../components/Dice3D';
import { COMPLIANCE_REFUSAL_MESSAGE, detectDirectAdviceRequest, isComplianceSafeTab, isComplianceSafeToolboxTab } from '../lib/compliancePolicy.mjs';

const ModuleLoading = () => (
  <div className="module-loading" role="status" aria-label="正在加载模块">
    <Dice3D size={54} spinning />
    <span>正在加载模块…</span>
  </div>
);
const BreakfastRoundtable = dynamic(() => import('../components/BreakfastRoundtable'), { loading: ModuleLoading });
const MungerFinance = dynamic(() => import('../components/MungerFinance'), { loading: ModuleLoading });
const ZenShortTerm = dynamic(() => import('../components/ZenShortTerm'), { loading: ModuleLoading });
const StockPools = dynamic(() => import('../components/StockPools'), { loading: ModuleLoading });
const NavalAcademy = dynamic(() => import('../components/NavalAcademy'), { loading: ModuleLoading });
const CrocodileFundamental = dynamic(() => import('../components/CrocodileFundamental'), { loading: ModuleLoading });
const IndustryCycleAnalysis = dynamic(() => import('../components/IndustryCycleAnalysis'), { loading: ModuleLoading });
const IndexDewater = dynamic(() => import('../components/IndexDewater'), { loading: ModuleLoading });
const MasterLeague = dynamic(() => import('../components/MasterLeague'), { loading: ModuleLoading });
const StrategyGallery = dynamic(() => import('../components/StrategyGallery'), { loading: ModuleLoading });
const SupplyChainBottleneck = dynamic(() => import('../components/SupplyChainBottleneck'), { loading: ModuleLoading });
import { DEFAULT_TOOLBOX_TAB, isToolboxTab } from '../lib/toolboxTabs.mjs';
import TermAddModal from '../components/TermAddModal';
import { useDrawerResize } from '../lib/drawerResize';

async function fetchContextCached(query, force = false) {
  const key = String(query || '').trim();
  if (!key) return {};
  if (!force) {
    const cached = readJsonCache('context', key);
    if (cached?.value) return cached.value;
  }
  const response = await fetch('/api/context', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: key }),
  });
  const data = await response.json();
  if (response.ok && data) writeJsonCache('context', key, data, marketAwareTtlMs());
  return data;
}

// 从发言的实际立场统计票数（不信任 AI 裁决里的数字，避免数错）
function countVotes(items) {
  const votes = { bull: 0, bear: 0, neutral: 0 };
  for (const b of items || []) {
    if (b.type !== 'speech') continue;
    const st = b.msg?.stance ?? b.content?.stance;
    if (st === 'BULL') votes.bull += 1;
    else if (st === 'BEAR') votes.bear += 1;
    else votes.neutral += 1;
  }
  return votes;
}

// 轻量 Markdown 渲染：把 AI 输出里常见的 **加粗** / - 列表 转成可读样式（仅用于解释浮层）
function inlineRich(seg, keyBase) {
  const normalized = String(seg).replace(/\*\*\*/g, '**'); // ***x*** → **x**
  const parts = normalized.split(/\*\*([\s\S]+?)\*\*/g);
  return parts.map((p, i) => (i % 2 === 1 ? <strong key={`${keyBase}-${i}`}>{p}</strong> : String(p).replace(/\*\*/g, '')));
}
function renderExplainText(text) {
  const lines = String(text || '').split('\n');
  const out = [];
  let list = [];
  const flushList = () => {
    if (list.length) { out.push(<ul key={out.length} className="explain-list">{list}</ul>); list = []; }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flushList(); continue; }
    const marker = line.match(/^【(.+?)】$/);
    if (marker) { flushList(); out.push(<div key={out.length} className="explain-inline-head">{marker[1]}</div>); continue; }
    if (/^[-*_]{3,}$/.test(line)) { flushList(); out.push(<div key={out.length} className="markdown-hr" />); continue; }
    const bullet = line.match(/^[-*•]\s+(.*)/);
    if (bullet) { list.push(<li key={list.length}>{inlineRich(bullet[1], `li${list.length}`)}</li>); continue; }
    flushList();
    const numbered = line.match(/^\d+[.、)]\s+(.*)/);
    out.push(<p key={out.length} className="explain-text">{inlineRich(numbered ? numbered[1] : line, `p${out.length}`)}</p>);
  }
  flushList();
  return out;
}

// 安全解析 AI 返回的 JSON：先抠出最外层 {...}（跳过字符串里的花括号/转义），再尝试容错解析。
// 兼容 markdown 代码围栏、前后夹带文字、字符串结束引号后夹带中文标点（如 "keyPoint":"...玩"。}）、
// 中文引号/全角冒号逗号误当结构符、尾逗号等常见模型输出错误。全部失败返回 null（由调用方降级）。
function safeJsonParse(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  // 去掉 markdown 代码围栏（```json ... ```）
  const stripped = raw.replace(/^```[a-zA-Z]*\s*/m, '').replace(/```\s*$/m, '').trim();
  const start = stripped.indexOf('{');
  if (start < 0) return null;
  // 用引号感知的状态机找与首个 { 匹配的 }，避免贪心吞掉 JSON 前后的废话
  let depth = 0;
  let inStr = false;
  let esc = false;
  let end = -1;
  for (let i = start; i < stripped.length; i++) {
    const ch = stripped[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) { end = i; break; }
    }
  }
  if (end < 0) return null;
  const candidate = stripped.slice(start, end + 1);
  const attempts = [
    candidate,
    // 常见错误①：字符串结束引号后夹带中文标点（如 "keyPoint":"...玩"。}），或中文引号被当成结尾引号
    candidate.replace(/["”’]\s*[。，、；：！？…]*\s*(?=[,}\])])/g, '"'),
    // 常见错误②：状态机逐字符修复——结构位的中文引号/全角冒号逗号、串后夹带的中文标点、尾逗号
    repairJsonChars(candidate),
  ];
  for (const attempt of attempts) {
    try { return JSON.parse(attempt); } catch (e) { /* 继续尝试下一个 */ }
  }
  return null;
}

// 把 JSON 结构位置的常见中文符号修成英文（字符串内容里的不动）：中文引号→英文引号、全角冒号/逗号→:/,；
// 丢弃字符串结束引号后夹带的中文标点（如 "keyPoint":"...玩"。} 里的 。）与尾逗号（,"keyPoint":... ,}）
function repairJsonChars(json) {
  let out = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < json.length; i++) {
    const ch = json[i];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    if (ch === '“' || ch === '”' || ch === '‘' || ch === '’') { out += '"'; continue; }
    if (ch === '：') { out += ':'; continue; }
    if (ch === '，') { out += ','; continue; }
    if (ch === ',') {
      const next = json.slice(i + 1).replace(/^\s+/, '');
      if (next && (next[0] === '}' || next[0] === ']')) continue; // 尾逗号
      out += ch;
      continue;
    }
    if (ch === '。' || ch === '、' || ch === '；' || ch === '！' || ch === '？' || ch === '…') {
      const next = json.slice(i + 1).replace(/^\s+/, '');
      if (next && /[,}\]]/.test(next[0])) continue; // 字符串结束引号后夹带的中文标点
      out += ch;
      continue;
    }
    out += ch;
  }
  return out;
}

// 解析单聊/回辩的 {content, keyPoint} JSON；失败降级为整段文字
function parseChatResult(text, fallbackInvestorId) {
  let parsed = safeJsonParse(text);
  if (!parsed || typeof parsed.content !== 'string' || !parsed.content.trim()) {
    // 正则兜底：JSON 解析失败时直接抽 content/keyPoint，避免把 {"content":...} 原样展示给用户
    parsed = extractChatFields(text);
  }
  if (parsed && typeof parsed.content === 'string' && parsed.content.trim()) {
    const stance = String(parsed.stance || '').toUpperCase();
    return {
      investorId: parsed.investorId || fallbackInvestorId,
      stance: ['BULL', 'BEAR', 'NEUTRAL'].includes(stance) ? stance : 'NEUTRAL',
      content: parsed.content.trim(),
      keyPoint: String(parsed.keyPoint || '').trim(),
    };
  }
  return { investorId: fallbackInvestorId, stance: 'NEUTRAL', content: String(text || ''), keyPoint: '' };
}

// 正则兜底：从 AI 文本里直接抽 content/keyPoint 两个字段（兼容中文引号收尾、句号夹在 } 前）
function extractChatFields(text) {
  const t = String(text || '').replace(/^```[a-zA-Z]*\s*/m, '').replace(/```\s*$/m, '').trim();
  if (!t.includes('"content"') || !t.includes('"keyPoint"')) return null;
  const contentMatch = t.match(/"content"\s*:\s*["“”]([\s\S]*?)["“”](?=\s*,\s*"keyPoint")/);
  if (!contentMatch) return null;
  const keyPointMatch = t.match(/"keyPoint"\s*:\s*["“”]([\s\S]*?)["“”](?=\s*[。，、；：！？…]*\s*[,}])/);
  const investorMatch = t.match(/"investorId"\s*:\s*["“”]([^"”]+)["”]/);
  const stanceMatch = t.match(/"stance"\s*:\s*["“”]?(BULL|BEAR|NEUTRAL)["”]?/i);
  return {
    investorId: investorMatch ? investorMatch[1] : '',
    stance: stanceMatch ? stanceMatch[1].toUpperCase() : 'NEUTRAL',
    content: contentMatch[1],
    keyPoint: keyPointMatch ? keyPointMatch[1] : '',
  };
}

// 防止历史结果或模型异常时把 {"investorId":...} 整段 JSON 当发言渲染。
function normalizeSpeechMessage(msg) {
  if (!msg || typeof msg !== 'object') return msg;
  const raw = String(msg.content || '');
  if (!/^\s*\{[\s\S]*"content"\s*:/.test(raw)) return msg;
  const parsed = parseChatResult(raw, msg.investorId);
  return {
    ...msg,
    investorId: parsed.investorId || msg.investorId,
    stance: parsed.stance || msg.stance,
    content: parsed.content,
    keyPoint: parsed.keyPoint || msg.keyPoint,
  };
}

function isPhoneLayout() {
  return window.matchMedia('(max-width: 900px)').matches;
}

export default function Home() {
  const { enabled: complianceMode, membershipEnabled } = useComplianceMode();
  const { ready: featureAccessReady, features: featureAccess } = useFeatureAccess();
  const canUseMasterLeague = !complianceMode && Boolean(featureAccess.master_league);
  const canUseZen = !complianceMode && Boolean(featureAccess.zen_short);
  // 结构化数据 JSON-LD
  const jsonLd = complianceMode
    ? {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: '大师吵股 · 投研工作台',
        alternateName: 'AI财经数据与投研工作台',
        description: '提供大师PK研究版、巴菲特的早餐研究版、基础面研究、财报事实解读、供应链研究、行业周期分析、自选股与指数统计；不提供证券投资咨询、个股推荐或买卖建议',
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'Web',
        offers: researchOffers(membershipEnabled),
      }
    : {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: '大师吵股',
        alternateName: '世界投资大师智囊团',
        description: '汇聚巴菲特、芒格、索罗斯等世界顶级投资大师的智慧，通过AI模拟激烈辩论，为您的投资决策提供多角度专业参考',
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'Web',
        offers: researchOffers(membershipEnabled),
      };

  const [theme, setTheme] = useState('white'); // 默认纯白；SSR 与首帧一致，挂载后 effect 再读 localStorage
  // 语言：默认跟随浏览器语言（中文优先）
  const [locale, setLocale] = useState('zh');
  // 默认 5 位（SSR 固定，避免水合不一致；挂载后再随机/恢复）
  const [selected, setSelected] = useState(() => new Set(['buffett', 'munger', 'soros', 'lynch', 'dalio']));
  // 顶部 Tab：提问智囊团 / 早餐圆桌（同页切换，圆桌首次激活后常驻挂载以保留状态）
  const [tab, setTab] = useState('ask');
  const [toolboxTab, setToolboxTab] = useState(complianceMode ? 'fundamental' : DEFAULT_TOOLBOX_TAB);
  const [mountedTabs, setMountedTabs] = useState(() => new Set(['ask']));
  const [mountedToolboxTabs, setMountedToolboxTabs] = useState(() => new Set());
  const initialTabResolvedRef = useRef(false);
  const markTabMounted = useCallback((nextTab) => {
    if (!nextTab) return;
    if (complianceMode && !isComplianceSafeTab(nextTab)) return;
    if (nextTab === 'master-league' && !canUseMasterLeague) return;
    setMountedTabs((prev) => (prev.has(nextTab) ? prev : new Set(prev).add(nextTab)));
  }, [complianceMode, canUseMasterLeague]);
  const markToolboxMounted = useCallback((nextTool) => {
    if (!isToolboxTab(nextTool)) return;
    if (complianceMode && !isComplianceSafeToolboxTab(nextTool)) return;
    if (nextTool === 'zen' && !canUseZen) return;
    setMountedToolboxTabs((prev) => (prev.has(nextTool) ? prev : new Set(prev).add(nextTool)));
  }, [complianceMode, canUseZen]);

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [complianceRefusal, setComplianceRefusal] = useState('');
  const [profileMaster, setProfileMaster] = useState(null);
  const [customMasters, setCustomMasters] = useState([]); // 邀请的虚拟大师
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [invitePhase, setInvitePhase] = useState('form'); // form | building | preview | added
  const [inviteStage, setInviteStage] = useState('');      // search | research | build
  const [inviteMaster, setInviteMaster] = useState(null); // 生成的画像（预览）
  const [inviteSources, setInviteSources] = useState([]); // 检索资料来源标题
  const [inviteError, setInviteError] = useState(''); // 邀请弹窗内错误
  const inviteInputRef = useRef(null);
  const [supplementOpen, setSupplementOpen] = useState(false); // 需要补充公司信息弹窗
  const [supplementValue, setSupplementValue] = useState('');
  const questionRef = useRef(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [marketIdea, setMarketIdea] = useState('');
  const [mobileHome, setMobileHome] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [nextQuestion, setNextQuestion] = useState('');
  const [fishRequest, setFishRequest] = useState(0);
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [historyList, setHistoryList] = useState([]);
  const [followUpInput, setFollowUpInput] = useState('');
  const [loadingFollowUp, setLoadingFollowUp] = useState(false);
  const [replyDrawer, setReplyDrawer] = useState(null); // 举手提问浮层 { master, context }
  const [replyMessages, setReplyMessages] = useState([]); // [{role:'user'|'master', text, keyPoint}]
  const [replyInput, setReplyInput] = useState('');
  const [replyLoading, setReplyLoading] = useState(false);
  const [pendingReply, setPendingReply] = useState(null); // 正在逐字显示的大师回复 {text,keyPoint}
  const [replyTypeIdx, setReplyTypeIdx] = useState(0);
  const replyBodyRef = useRef(null);
  const [rounds, setRounds] = useState([]);
  const [sequence, setSequence] = useState([]);       // 本轮的请求顺序：hostOpening, speech, ..., hostClosing, verdict
  const [stepIndex, setStepIndex] = useState(0);
  const [completedBlocks, setCompletedBlocks] = useState([]); // 已收到并展示完的条目
  const [currentBlock, setCurrentBlock] = useState(null);     // 当前条 { type, speakerId?, content? }，有 content 时进入打字
  const [typingPhase, setTypingPhase] = useState('typing');
  const [typeCharIndex, setTypeCharIndex] = useState(0);
  // 非流式（rounds）模式的逐条展示进度；流式结束后也会用它来保留历史记录
  const [revealStepLegacy, setRevealStepLegacy] = useState(0);
  const fetchInProgressRef = useRef(false);
  const goTimeoutRef = useRef(null);
  const roundChargeKeyRef = useRef('');
  const snapshotRef = useRef(''); // 信息层梳理生成的快照（随每条请求带给 /api/chat）
  // 小白解释：点击某条大师发言 → 浮层用大白话解释术语与思路
  const [explain, setExplain] = useState(null); // { master, content, keyPoint }
  const [explainText, setExplainText] = useState('');
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState('');
  const [explainWarn, setExplainWarn] = useState(''); // 部分生成中断时的小提示
  const explainCacheRef = useRef(new Map());
  const explainLoadingRef = useRef(false);
  const [masterGroup, setMasterGroup] = useState('__all__'); // 大师列表分组筛选（'__all__'=全部）
  const [masterQuery, setMasterQuery] = useState(''); // 大师列表搜索
  const [quoteTip, setQuoteTip] = useState(null); // 名言 hover 浮层 {text,x,y}
  const [groupFilterExpanded, setGroupFilterExpanded] = useState(false); // 分组标签区是否展开
  const [matchingHint, setMatchingHint] = useState(false); // 提交时智能选角反馈

  const allMasters = useMemo(() => [...customMasters, ...PRESET_MASTERS], [customMasters]); // 邀请的大师排在预置大师前面

  // 一位大师可有多个标签：有 tags 数组用 tags，否则退回主标签
  const masterTags = useCallback((m) => (Array.isArray(m.tags) && m.tags.length ? m.tags : [normalizeGroup(m.tag)]), []);

  // 按主流派分组（分组顺序见 masterGroups.js，未知 tag 归入「其他」）
  const groupedMasters = useMemo(() => {
    const byKey = new Map();
    for (const m of allMasters) {
      const key = normalizeGroup(m.tag);
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(m);
    }
    return MASTER_GROUP_ORDER
      .filter((g) => byKey.has(g.key))
      .map((g) => ({ ...g, masters: byKey.get(g.key) }));
  }, [allMasters]);

  // 筛选 chips：按任意标签计数（一位大师可命中多个标签）
  const groupChips = useMemo(() => (
    MASTER_GROUP_ORDER
      .map((g) => ({ ...g, count: allMasters.filter((m) => masterTags(m).includes(g.key)).length }))
      .filter((g) => g.count > 0)
  ), [allMasters, masterTags]);

  // 选中某标签：展示所有带该标签的大师（仍按主标签分组展示）
  const filteredGroups = useMemo(() => {
    if (masterGroup === '__all__') return groupedMasters;
    const list = allMasters.filter((m) => masterTags(m).includes(masterGroup));
    const byKey = new Map();
    for (const m of list) {
      const key = normalizeGroup(m.tag);
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(m);
    }
    return MASTER_GROUP_ORDER.filter((g) => byKey.has(g.key)).map((g) => ({ ...g, masters: byKey.get(g.key) }));
  }, [allMasters, masterGroup, groupedMasters, masterTags]);
  // 搜索过滤：按名称/英文名/称号/风格/流派匹配
  const searchedGroups = useMemo(() => {
    const q = masterQuery.trim().toLowerCase();
    if (!q) return filteredGroups;
    return filteredGroups
      .map((g) => ({
        ...g,
        masters: g.masters.filter((m) =>
          [m.name, m.nameEn, m.title, m.titleEn, m.style, m.styleEn, m.tag, m.tagEn, m.biography]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
        ),
      }))
      .filter((g) => g.masters.length);
  }, [filteredGroups, masterQuery]);
  const CUSTOM_KEY = complianceMode ? 'custom-masters-compliance-disabled-v1' : 'custom-masters-v1';
  const HISTORY_KEY = complianceMode ? 'debate-history-compliance-v1' : 'debate-history-v1';
  const currentSessionIdRef = useRef(null);

  // 兼容追问：追问仍用「预加载一整段」再逐条展示，用 rounds 生成 blocks
  const blocksFromRounds = useMemo(() => {
    const out = [];
    rounds.forEach((round, roundIndex) => {
      if (round.type === 'round') {
        const hid = round.hostId;
        if (round.hostOpening) out.push({ type: 'hostOpening', text: round.hostOpening, roundIndex, speakerId: hid, textToType: round.hostOpening });
        (round.discussion || []).forEach((item, i) => {
          const msg = normalizeSpeechMessage(item);
          out.push({ type: 'speech', msg, roundIndex, index: i, speakerId: msg.investorId, textToType: msg.content || '' });
        });
        if (round.hostClosing) out.push({ type: 'hostClosing', text: round.hostClosing, roundIndex, speakerId: hid, textToType: round.hostClosing });
        if (round.verdict && Object.keys(round.verdict).length > 0) out.push({ type: 'verdict', verdict: round.verdict, roundIndex, speakerId: null, textToType: (round.verdict.summary || '') });
      } else if (round.type === 'followUp') {
        if (round.userMsg) out.push({ type: 'userMsg', text: round.userMsg, roundIndex, speakerId: 'user', textToType: round.userMsg });
        (round.discussion || []).forEach((item, i) => {
          const msg = normalizeSpeechMessage(item);
          out.push({ type: 'speech', msg, roundIndex, index: i, speakerId: msg.investorId, textToType: msg.content || '' });
        });
        if (round.verdict && Object.keys(round.verdict).length > 0) out.push({ type: 'verdict', verdict: round.verdict, roundIndex, speakerId: null, textToType: (round.verdict.summary || '') });
      }
    });
    return out;
  }, [rounds]);

  const useStreamingMode = sequence.length > 0;
  // 已完成列表（逐条模式用 completedBlocks；rounds 模式用 blocksFromRounds）
  const blocks = useStreamingMode ? completedBlocks : blocksFromRounds;
  // 关键：rounds 模式下用 revealStepLegacy，避免流式结束后“清屏”
  const revealStep = useStreamingMode ? completedBlocks.length : revealStepLegacy;
  // 当前条要打字的文案（逐条模式用 currentBlock.content 导出）
  const getCurrentText = () => {
    if (!currentBlock?.content) return '';
    if (currentBlock.type === 'hostOpening' || currentBlock.type === 'hostClosing' || currentBlock.type === 'userMsg') return typeof currentBlock.content === 'string' ? currentBlock.content : '';
    if (currentBlock.type === 'speech') return normalizeSpeechMessage(currentBlock.content)?.content ?? '';
    if (currentBlock.type === 'verdict') return currentBlock.content?.summary ?? '';
    return '';
  };
  const currentTextStreaming = useStreamingMode ? getCurrentText() : '';
  const currentLenStreaming = currentTextStreaming.length;

  useEffect(() => {
    const storedTheme = typeof window !== 'undefined' && localStorage.getItem('theme');
    if (storedTheme === 'light' || storedTheme === 'dark') setTheme(storedTheme);
    // 首次根据浏览器语言设置 locale
    if (typeof navigator !== 'undefined') {
      const lang = navigator.language.toLowerCase();
      setLocale(lang.startsWith('zh') ? 'zh' : 'en');
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.setAttribute('data-theme', theme);
    if (typeof window !== 'undefined') localStorage.setItem('theme', theme);
  }, [theme]);

  // ─── 讨论持久化（#6）：刷新/重开页面可恢复最近一场 ───
  // Tab：从 URL ?tab=breakfast 恢复；切换时同步 URL（不跳转）
  useEffect(() => {
    if (!complianceMode && !featureAccessReady) return;
    if (initialTabResolvedRef.current) return;
    initialTabResolvedRef.current = true;
    try {
      const params = new URLSearchParams(window.location.search);
      const t = params.get('tab');
      const tool = params.get('tool');
      setMobileHome(!t && !params.get('masters'));
      let savedTool = '';
      try { savedTool = localStorage.getItem('thinktank_toolbox_tab') || ''; } catch (e) { /* ignore */ }
      if (complianceMode) {
        if (t === 'toolbox' || isToolboxTab(t)) {
          const candidate = isToolboxTab(tool) ? tool : isToolboxTab(t) ? t : isToolboxTab(savedTool) ? savedTool : 'fundamental';
          const nextTool = isComplianceSafeToolboxTab(candidate) ? candidate : 'fundamental';
          setToolboxTab(nextTool);
          markTabMounted('toolbox');
          markToolboxMounted(nextTool);
          setTab('toolbox');
        } else if (t === 'pools') {
          markTabMounted('pools');
          setTab('pools');
        } else if (t === 'breakfast') {
          markTabMounted('breakfast');
          setTab('breakfast');
        } else if (t === 'industry-cycle') {
          markTabMounted('industry-cycle');
          setTab('industry-cycle');
        } else if (t === 'index-dewater') {
          markTabMounted('index-dewater');
          setTab('index-dewater');
        } else {
          setTab('ask');
          if (t && !(t === 'ask' && isPhoneLayout())) {
            const url = new URL(window.location.href);
            url.searchParams.delete('tab');
            url.searchParams.delete('tool');
            window.history.replaceState({}, '', url.toString());
          }
        }
        return;
      }
      if (t === 'toolbox' || isToolboxTab(t)) {
        let nextTool = isToolboxTab(tool) ? tool : isToolboxTab(t) ? t : isToolboxTab(savedTool) ? savedTool : DEFAULT_TOOLBOX_TAB;
        if (nextTool === 'zen' && !canUseZen) nextTool = DEFAULT_TOOLBOX_TAB;
        setToolboxTab(nextTool);
        markTabMounted('toolbox');
        markToolboxMounted(nextTool);
        setTab('toolbox');
      } else if (t === 'breakfast') {
        markTabMounted('breakfast');
        setTab('breakfast');
      } else if (t === 'pools') {
        markTabMounted('pools');
        setTab('pools');
      } else if (t === 'industry-cycle') {
        markTabMounted('industry-cycle');
        setTab('industry-cycle');
      } else if (t === 'index-dewater') {
        markTabMounted('index-dewater');
        setTab('index-dewater');
      } else if (t === 'master-league') {
        if (canUseMasterLeague) {
          markTabMounted('master-league');
          setTab('master-league');
        } else {
          setTab('ask');
          const url = new URL(window.location.href);
          url.searchParams.delete('tab');
          url.searchParams.delete('tool');
          window.history.replaceState({}, '', url.toString());
        }
      }
    } catch (e) { /* ignore */ }
  }, [markTabMounted, markToolboxMounted, complianceMode, featureAccessReady, canUseMasterLeague, canUseZen]);
  // BYOK：注册全局"需要配置 Key"回调（各功能组件触发）
  useEffect(() => {
    setOnNeedConfig(() => setAiSettingsOpen(true));
    return () => setOnNeedConfig(null);
  }, []);
  // 全局「去登录/注册」事件：词条库等需要账号的功能触发
  useEffect(() => {
    const onOpenAuth = () => setAuthOpen(true);
    window.addEventListener('open-auth', onOpenAuth);
    return () => window.removeEventListener('open-auth', onOpenAuth);
  }, []);

  function clearResearch(url) {
    if (url.searchParams.has('report') || url.searchParams.has('symbol') || url.searchParams.has('view')) {
      url.searchParams.delete('report');
      url.searchParams.delete('view');
      url.searchParams.delete('symbol');
      url.hash = '';
    }
  }

  const switchToolboxTab = (nextTool) => {
    if (!isToolboxTab(nextTool)) return;
    let resolvedTool = complianceMode && !isComplianceSafeToolboxTab(nextTool) ? 'fundamental' : nextTool;
    if (resolvedTool === 'zen' && !canUseZen) resolvedTool = DEFAULT_TOOLBOX_TAB;
    setToolboxTab(resolvedTool);
    markTabMounted('toolbox');
    markToolboxMounted(resolvedTool);
    setTab('toolbox');
    if (!complianceMode) {
      try { localStorage.setItem('thinktank_toolbox_tab', resolvedTool); } catch (e) { /* ignore */ }
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'toolbox');
      url.searchParams.set('tool', resolvedTool);
      if (resolvedTool !== 'company-research') clearResearch(url);
      window.history.replaceState({}, '', url.toString());
    } catch (e) { /* ignore */ }
  };

  const switchTab = useCallback((next, navigation = 'replace') => {
    setMobileHome(false);
    let legacyToolboxTab = isToolboxTab(next) ? next : '';
    if (complianceMode && legacyToolboxTab && !isComplianceSafeToolboxTab(legacyToolboxTab)) legacyToolboxTab = 'fundamental';
    if (legacyToolboxTab === 'zen' && !canUseZen) legacyToolboxTab = DEFAULT_TOOLBOX_TAB;
    let resolvedNext = legacyToolboxTab ? 'toolbox' : next;
    if (complianceMode && !isComplianceSafeTab(resolvedNext)) resolvedNext = 'ask';
    if (resolvedNext === 'master-league' && !canUseMasterLeague) resolvedNext = 'ask';
    const requestedToolboxTab = legacyToolboxTab || toolboxTab;
    let nextToolboxTab = complianceMode && !isComplianceSafeToolboxTab(requestedToolboxTab) ? 'fundamental' : requestedToolboxTab;
    if (nextToolboxTab === 'zen' && !canUseZen) nextToolboxTab = DEFAULT_TOOLBOX_TAB;
    if (legacyToolboxTab) setToolboxTab(legacyToolboxTab);
    markTabMounted(resolvedNext);
    if (resolvedNext === 'toolbox') markToolboxMounted(nextToolboxTab);
    setTab(resolvedNext);
    if (navigation === 'restore') return;
    try {
      const url = new URL(window.location.href);
      if (resolvedNext !== 'toolbox' || nextToolboxTab !== 'company-research') clearResearch(url);
      if (resolvedNext === 'toolbox') {
        url.searchParams.set('tab', 'toolbox');
        url.searchParams.set('tool', nextToolboxTab);
        if (!complianceMode) {
          try { localStorage.setItem('thinktank_toolbox_tab', nextToolboxTab); } catch (e) { /* ignore */ }
        }
      } else if (resolvedNext !== 'ask' || navigation === 'push') {
        url.searchParams.set('tab', resolvedNext);
        url.searchParams.delete('tool');
      } else {
        url.searchParams.delete('tab');
        url.searchParams.delete('tool');
      }
      if (navigation === 'push') window.history.pushState({ fromCatalog: true }, '', url);
      else window.history.replaceState({}, '', url);
    } catch (e) { /* ignore */ }
  }, [canUseMasterLeague, canUseZen, complianceMode, markTabMounted, markToolboxMounted, toolboxTab]);

  useEffect(() => {
    function restoreTool() {
      const params = new URLSearchParams(location.search);
      if (params.get('tab') === 'toolbox' && isToolboxTab(params.get('tool'))) {
        switchTab(params.get('tool'), 'restore');
      }
    }
    window.addEventListener('popstate', restoreTool);
    return () => window.removeEventListener('popstate', restoreTool);
  }, [switchTab]);

  const openMobileFeature = useCallback(id => switchTab(id, 'push'), [switchTab]);

  // 登录态变化后立即收回白名单功能；当前正停留在受限页时回到安全页面。
  useEffect(() => {
    if (!featureAccessReady) return;
    if (!complianceMode && tab === 'master-league' && !canUseMasterLeague) switchTab('ask');
    if (!complianceMode && tab === 'toolbox' && toolboxTab === 'zen' && !canUseZen) switchToolboxTab(DEFAULT_TOOLBOX_TAB);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [featureAccessReady, complianceMode, tab, toolboxTab, canUseMasterLeague, canUseZen]);

  const drawerResize = useDrawerResize();

  const STORAGE_KEY = complianceMode ? 'master-debate-compliance-state-v1' : 'master-debate-state-v1';

  // 恢复上次讨论（仅首次挂载）：URL 指定大师 > 本地历史 > 随机 5 位
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // 1) 载入邀请的虚拟大师
    let customs = [];
    try { customs = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]'); } catch (e) { /* ignore */ }
    if (Array.isArray(customs) && customs.length) setCustomMasters(customs.map((c) => ({ ...c, color: snapColorToPalette(c.color) })));
    const roster = [...(Array.isArray(customs) ? customs : []), ...PRESET_MASTERS];

    // 2) 载入历史列表
    try { setHistoryList(JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]')); } catch (e) { /* ignore */ }

    // 4) 恢复上次讨论 / URL 指定大师 / 随机
    let selectedSet = null;
    try {
      const params = new URLSearchParams(window.location.search);
      const ids = (params.get('masters') || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (ids.length) {
        const valid = new Set(ids.filter((id) => roster.some((m) => m.id === id)));
        if (valid.size) {
          selectedSet = valid;
          setQuery('');
          setRounds([]);
          setResult(null);
          setRevealStepLegacy(0);
        }
      }
    } catch (e) { /* ignore */ }

    if (!selectedSet) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (Array.isArray(saved.selected) && saved.selected.length) selectedSet = new Set(saved.selected);
          if (typeof saved.query === 'string') setQuery(saved.query);
          if (Array.isArray(saved.rounds) && saved.rounds.length) {
            setRounds(saved.rounds);
            setResult(saved.result || null);
            setRevealStepLegacy(9999); // 直接展示全部历史
          }
        }
      } catch (e) { /* 恢复失败不影响使用 */ }
    }

    if (!selectedSet) {
      const shuffled = [...roster].sort(() => Math.random() - 0.5);
      selectedSet = new Set(shuffled.slice(0, 5).map((i) => i.id));
    }
    setSelected(selectedSet);
  }, []);

  // 防抖保存
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          selected: Array.from(selected),
          query,
          result,
          rounds,
        }));
      } catch (e) { /* 忽略 */ }
    }, 600);
    return () => clearTimeout(t);
  }, [selected, query, result, rounds]);

  const resetDebate = useCallback(() => {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    if (isPhoneLayout()) currentSessionIdRef.current = null;
    setResult(null);
    setRounds([]);
    setSequence([]);
    setCompletedBlocks([]);
    setStepIndex(0);
    setCurrentBlock(null);
    setTypingPhase('typing');
    setTypeCharIndex(0);
    setRevealStepLegacy(0);
    setFollowUpInput('');
    setError('');
    setComplianceRefusal('');
  }, []);

  // ─── 邀请大师（虚拟大师） ───
  const persistCustoms = useCallback((masters) => {
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(masters)); } catch (e) { /* ignore */ }
  }, []);

  const handleInvite = useCallback(async (nameOverride, forceOnline = false) => {
    const nm = (typeof nameOverride === 'string' ? nameOverride : inviteName).trim();
    if (!nm || inviteBusy) return;
    setInviteBusy(true);
    setError('');
    setInviteError('');
    setInvitePhase('building');
    setInviteStage('search');
    setInviteMaster(null);
    setInviteSources([]);

    // 预置画像：本地秒出档案卡，跳过全网搜索 + LLM 生成（重新构建时强制走在线配方）
    const preset = PRESET_MASTERS_MAP[nm];
    if (preset && !forceOnline) {
      const master = {
        ...preset,
        id: `custom_${Date.now()}_${nm}`,
        avatar: '',
        status: 'alive',
        source: 'preset',
        isCustom: true,
      };
      setInviteMaster(master);
      setInviteSources(['预置画像（基于公开资料整理，如需更精准可点「重新构建」在线生成）']);
      setInvitePhase('preview');
      setInviteBusy(false);
      return;
    }

    if (!ensureAiReady()) { setInviteBusy(false); setInvitePhase('form'); return; }
    try {
      const res = await membershipFetch('/api/virtual-master', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nm, aiConfig: getAiConfig() }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || '生成失败，请稍后重试');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finished = false;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const ev = JSON.parse(line);
            if (ev.stage === 'search') setInviteStage('search');
            else if (ev.stage === 'research') setInviteStage('research');
            else if (ev.stage === 'build') setInviteStage('build');
            else if (ev.stage === 'done') {
              setInviteMaster({ ...ev.master, sources: ev.sources || [] });
              setInviteSources(ev.sources || []);
              setInvitePhase('preview');
              finished = true;
            } else if (ev.stage === 'error') {
              setInviteError(ev.error || '生成失败，请重试');
              window.dispatchEvent(new Event('membership-refresh'));
              setInvitePhase('form');
              finished = true;
            }
          } catch (e) { /* 忽略半行 */ }
        }
      }
      if (!finished) { setInviteError('生成中断，请重试'); setInvitePhase('form'); }
    } catch (e) {
      setInviteError(e.message || '生成失败，请重试');
      setInvitePhase('form');
    }
    setInviteBusy(false);
  }, [inviteName, inviteBusy]);

  // 确认加入智囊团（持久化 + 选中）
  const confirmInvite = useCallback(() => {
    if (!inviteMaster) return;
    const next = [inviteMaster, ...customMasters]; // 最新邀请的大师排最前
    setCustomMasters(next);
    persistCustoms(next);
    setSelected((prev) => new Set([...prev, inviteMaster.id]));
    setInvitePhase('added');
  }, [inviteMaster, customMasters, persistCustoms]);

  // 公开赛邀请的角色同步到大师 PK：同一份 customMasters 数据源，避免两套人物库。
  const registerCustomMaster = useCallback((master) => {
    if (!master?.id) return;
    setCustomMasters((previous) => {
      const next = [master, ...previous.filter((item) => item.id !== master.id)];
      persistCustoms(next);
      return next;
    });
  }, [persistCustoms]);

  const openInvite = useCallback(() => {
    setInvitePhase('form');
    setInviteStage('');
    setInviteMaster(null);
    setInviteSources([]);
    setError('');
    setInviteError('');
    setInviteOpen(true);
  }, []);

  const closeInvite = useCallback(() => {
    setInviteOpen(false);
    setInvitePhase('form');
    setInviteStage('');
    setInviteMaster(null);
    setInviteSources([]);
    setInviteName('');
    setError('');
    setInviteError('');
  }, []);

  const removeCustomMaster = useCallback((id) => {
    setCustomMasters((prev) => {
      const next = prev.filter((m) => m.id !== id);
      persistCustoms(next);
      return next;
    });
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, [persistCustoms]);

  // 一键进入与某位大师的一对一单聊
  const startSoloChat = useCallback((master) => {
    setSelected(new Set([master.id]));
    setProfileMaster(null);
    setQuery('');
    setRounds([]);
    setResult(null);
    setSequence([]);
    setCompletedBlocks([]);
    setStepIndex(0);
    setCurrentBlock(null);
    setTypingPhase('typing');
    setTypeCharIndex(0);
    setRevealStepLegacy(0);
    setError('');
    setTimeout(() => {
      const el = document.querySelector('.question-input');
      if (el) el.focus();
    }, 120);
  }, []);

  // ─── 历史对话 ───
  const saveHistory = useCallback((roundsData, queryText, selectedIds) => {
    if (!Array.isArray(roundsData) || !roundsData.length) return;
    const sessionId = currentSessionIdRef.current || Date.now();
    const entry = {
      id: sessionId,
      ts: Date.now(),
      query: queryText,
      selected: selectedIds,
      rounds: roundsData,
    };
    setHistoryList((prev) => {
      const others = prev.filter((h) => h.id !== sessionId);
      const next = [entry, ...others].slice(0, 30);
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch (e) { /* ignore */ }
      return next;
    });
  }, []);

  // 桌面继续防抖保存。手机只在完成轮次时归档，切回首页编辑草稿不覆盖上次讨论。
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!rounds.length || loading || loadingFollowUp || !isPhoneLayout() || !currentSessionIdRef.current) return;
    saveHistory(rounds, query, Array.from(selected));
  }, [rounds, loading, loadingFollowUp, saveHistory]);

  useEffect(() => {
    if (isPhoneLayout() || !rounds.length || loading || loadingFollowUp) return;
    const timer = setTimeout(() => saveHistory(rounds, query, Array.from(selected)), 1200);
    return () => clearTimeout(timer);
  }, [rounds, loading, loadingFollowUp, query, selected, saveHistory]);

  const restoreHistory = useCallback((entry) => {
    if (!isPhoneLayout()) {
      setQuery(entry.query || '');
      setSelected(new Set(entry.selected || []));
      setRounds(entry.rounds || []);
      setResult(entry.rounds?.[0]?.result || null);
      setRevealStepLegacy(9999);
      setHistoryOpen(false);
      return;
    }
    resetDebate();
    window.scrollTo(0, 0);
    setQuery(entry.query || '');
    setSelected(new Set(entry.selected || []));
    setRounds(entry.rounds || []);
    const first = entry.rounds?.[0];
    const investors = allMasters.filter(m => entry.selected?.includes(m.id));
    const restored = first ? {
      ...first, ...first.result, investors,
      verdict: entry.rounds.at(-1)?.verdict || first.verdict || {},
    } : null;
    setResult(restored);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        selected: entry.selected, query: entry.query, rounds: entry.rounds, result: restored,
      }));
    } catch { /* 浏览器禁用存储时仍可阅读 */ }
    snapshotRef.current = '';
    setNotice('');
    setRevealStepLegacy(9999);
    setHistoryOpen(false);
  }, [resetDebate, allMasters, STORAGE_KEY]);

  // 同问命中：问题 + 选人完全一致且在 7 天内 → 返回最近一条历史，直接恢复不重复消耗
  const PK_HIT_TTL = 7 * 24 * 60 * 60 * 1000;
  const findHistoryHit = useCallback((q, selKey) => {
    try {
      const list = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]') || [];
      const cutoff = Date.now() - PK_HIT_TTL;
      let best = null;
      for (const h of list) {
        if (!h || Date.now() - (h.ts || 0) > cutoff) continue;
        if (String(h.query || '').trim() !== q) continue;
        if ([...(h.selected || [])].sort().join(',') !== selKey) continue;
        if (!best || (h.ts || 0) > (best.ts || 0)) best = h;
      }
      return best || null;
    } catch (e) { return null; }
  }, []);

  const dict = messages[locale] || messages.zh;
  const t = (key, ...args) => {
    const v = dict[key];
    return typeof v === 'function' ? v(...args) : (v ?? key);
  };

  const catalog = useMemo(() => mobileCatalog(key => dict[key] ?? key, complianceMode, featureAccess),
    [dict, complianceMode, featureAccess]);

  // 预加载模式（追问）：当前条与打字长度（按 revealStepLegacy 推进）
  const currentBlockFromRounds =
    result && !useStreamingMode && blocksFromRounds.length > 0 && revealStepLegacy < blocksFromRounds.length
      ? blocksFromRounds[revealStepLegacy]
      : null;
  const currentTextRounds = currentBlockFromRounds?.textToType ?? '';
  const currentLenRounds = currentTextRounds.length;
  const currentText = (useStreamingMode ? currentTextStreaming : currentTextRounds) ?? '';
  const currentLen = (useStreamingMode ? currentLenStreaming : currentLenRounds) ?? 0;
  const resultOutputComplete = Boolean(result) && !loading && !loadingFollowUp && (
    useStreamingMode
      ? !currentBlock && sequence.length > 0 && completedBlocks.length >= sequence.length
      : !currentBlockFromRounds && revealStepLegacy >= blocksFromRounds.length
  );

  // 预加载模式：先「正在输入」再打字，打完进下一条
  useEffect(() => {
    if (useStreamingMode || !result || blocksFromRounds.length === 0 || revealStepLegacy >= blocksFromRounds.length) return;
    if (typingPhase === 'typing') {
      const t = setTimeout(() => setTypingPhase('content'), TYPING_INDICATOR_MS);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [useStreamingMode, result, blocksFromRounds.length, revealStepLegacy, typingPhase]);

  useEffect(() => {
    if (useStreamingMode || !currentBlockFromRounds || typingPhase !== 'content') return;
    if (typeCharIndex >= currentLenRounds) {
      const t = setTimeout(() => {
        setRevealStepLegacy(s => s + 1);
        setTypingPhase('typing');
        setTypeCharIndex(0);
      }, AFTER_TYPE_PAUSE_MS);
      return () => clearTimeout(t);
    }
    const iv = setInterval(() => setTypeCharIndex(i => Math.min(i + 1, currentLenRounds)), TYPEWRITER_DELAY_MS);
    return () => clearInterval(iv);
  }, [useStreamingMode, currentBlockFromRounds, typingPhase, typeCharIndex, currentLenRounds]);

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };
  // 自动判定：未选人时提交自动匹配；选 1 位 = 单聊，≥2 位 = 群聊
  const soloTarget = selected.size === 1
    ? allMasters.find((m) => m.id === Array.from(selected)[0]) || null
    : null;

  const invMap = Object.fromEntries(allMasters.map(i => [i.id, i]));

  const getResponseText = useCallback(async (messages, userQuery, snapshot, charge = null) => {
    const res = await membershipFetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages,
        query: userQuery || undefined,
        snapshot: snapshot || undefined,
        aiConfig: getAiConfig(),
        ...(charge ? { chargeFeature: charge.feature, chargeKey: charge.chargeKey } : {}),
      }),
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e?.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return (data.content || []).map(c => c.text || '').join('').trim();
  }, []);

  // 智能选角核心：返回匹配到的大师 id（最多 5 位；群聊至少 2 位，不足随机补足；失败/无问题回退随机）
  const fetchMatchedIds = useCallback(async (question) => {
    const q = String(question || '').trim();
    const pickRandom = (n) => [...allMasters].sort(() => Math.random() - 0.5).slice(0, n).map((i) => i.id);
    if (!q) return pickRandom(5);
    try {
      const res = await fetch('/api/match-masters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          aiConfig: getAiConfig(),
          masters: allMasters.map((m) => ({ id: m.id, name: m.name, title: m.title, style: m.style, tags: masterTags(m) })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      const ids = Array.isArray(data?.ids)
        ? data.ids.filter((id) => allMasters.some((m) => m.id === id)).slice(0, 5)
        : [];
      while (ids.length < 2) {
        const extra = pickRandom(1)[0];
        if (extra && !ids.includes(extra)) ids.push(extra);
        else break;
      }
      return ids;
    } catch (e) {
      return pickRandom(5);
    }
  }, [allMasters]);

  // 打开某条发言的小白解释抽屉：走专用流式接口 /api/explain，边生成边显示（同一发言缓存结果）
  const openExplain = useCallback(async (master, msg) => {
    const speechText = String(msg?.content || '').trim();
    if (!speechText) return;
    const key = `${master?.id || 'x'}|${speechText.slice(0, 80)}`;
    const cached = explainCacheRef.current.get(key);
    setExplain({ master });
    setExplainError('');
    setExplainWarn('');
    if (cached) {
      setExplainText(cached);
      setExplainLoading(false);
      explainLoadingRef.current = false;
      return;
    }
    if (!ensureAiReady()) { setExplain(null); return; }
    setExplainText('');
    setExplainLoading(true);
    explainLoadingRef.current = true;
    try {
      const res = await membershipFetch('/api/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          master: { name: master?.name, title: master?.title, style: master?.style },
          speech: speechText,
          aiConfig: getAiConfig(),
        }),
      });
      if (!res.ok || !res.body) throw new Error('解释服务不可用');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let full = '';
      let failed = false;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith('data:')) continue;
          const payload = t.slice(5).trim();
          if (!payload) continue;
          try {
            const j = JSON.parse(payload);
            if (j.delta) {
              full += j.delta;
              if (explainLoadingRef.current) {
                setExplainLoading(false);
                explainLoadingRef.current = false;
              }
              setExplainText(full);
            } else if (j.error) {
              window.dispatchEvent(new Event('membership-refresh'));
              // 已生成部分内容时保留文字，仅提示可重试；完全失败才整屏报错
              if (full) setExplainWarn(j.error);
              else setExplainError(j.error);
              failed = true;
              break;
            }
          } catch (e) { /* 忽略半行 */ }
        }
        if (failed) break;
      }
      if (!failed && full) explainCacheRef.current.set(key, full);
    } catch (e) {
      setExplainError(e.message || '解释生成失败，请稍后重试');
    } finally {
      setExplainLoading(false);
      explainLoadingRef.current = false;
    }
  }, []);

  const closeExplain = useCallback(() => {
    setExplain(null);
    setExplainText('');
    setExplainLoading(false);
    setExplainError('');
    setExplainWarn('');
  }, []);

  const doRequest = useCallback(async (messages, userQuery, snapshot, charge = null) => {
    const text = await getResponseText(messages, userQuery, snapshot, charge);
    const parsed = safeJsonParse(text);
    if (!parsed) {
      // 没返回合法 JSON：把整段文本当成一次总结性发言兜底，避免完全没回应
      const extracted = extractChatFields(text);
      return {
        discussion: [{
          investorId: 'host-fallback',
          stance: 'NEUTRAL',
          content: extracted?.content || text,
          keyPoint: extracted?.keyPoint || '综合回答用户追问（非结构化兜底）',
        }],
        verdict: {},
      };
    }
    return parsed;
  }, [getResponseText]);

  // 逐条请求：当前步在请求中则发起 API，收到后写入 currentBlock.content 并进入打字
  useEffect(() => {
    if (!useStreamingMode || stepIndex >= sequence.length || !currentBlock || currentBlock.content != null) return;
    if (fetchInProgressRef.current) return;
    const step = sequence[stepIndex];
    if (!step || !result) return;

    fetchInProgressRef.current = true;
    const investors = result.investors || [];
    const host = investors.find(i => i.id === result.hostId) || investors[0];
    const invMapLocal = Object.fromEntries(investors.map(i => [i.id, i]));

    const run = async () => {
      try {
        if (step.type === 'hostOpening') {
          const prompt = buildOpeningOnlyPrompt(query, host, investors, complianceMode);
          const text = await getResponseText([{ role: 'user', content: prompt }], query, snapshotRef.current, { feature: 'master_pk', chargeKey: roundChargeKeyRef.current });
          setCurrentBlock(b => b ? { ...b, content: text.replace(/^["']|["']$/g, '') } : b);
        } else if (step.type === 'speech') {
          const previousParts = completedBlocks.map(b => {
            if (b.type === 'hostOpening') return { type: 'hostOpening', text: b.content };
            if (b.type === 'speech') return { type: 'speech', investorId: b.speakerId, content: b.content?.content };
            return null;
          }).filter(Boolean);
          // 单聊：用「小专题」式问答；群聊：用辩论式发言
          const soloSpeech = investors.length === 1;
          const prompt = soloSpeech
            ? buildChatPrompt(query, invMapLocal[step.speakerId] || investors[0], complianceMode)
            : buildOneSpeechPrompt(query, investors, previousParts, step.speakerId, complianceMode);
          const text = await getResponseText([{ role: 'user', content: prompt }], query, snapshotRef.current, { feature: 'master_pk', chargeKey: roundChargeKeyRef.current });
          let parsed;
          parsed = parseChatResult(text, step.speakerId);
          setCurrentBlock(c => c ? { ...c, content: parsed } : c);
        } else if (step.type === 'hostClosing') {
          const opening = completedBlocks.find(b => b.type === 'hostOpening')?.content || '';
          const discussionSummary = completedBlocks.filter(b => b.type === 'speech').map(b => `${invMapLocal[b.speakerId]?.name}: ${b.content?.content?.slice(0, 50)}...`).join('；');
          const prompt = buildClosingOnlyPrompt(query, host?.name || '主持人', opening, discussionSummary, complianceMode);
          const text = await getResponseText([{ role: 'user', content: prompt }], query, snapshotRef.current, { feature: 'master_pk', chargeKey: roundChargeKeyRef.current });
          setCurrentBlock(b => b ? { ...b, content: text.replace(/^["']|["']$/g, '') } : b);
        } else if (step.type === 'verdict') {
          const opening = completedBlocks.find(b => b.type === 'hostOpening')?.content || '';
          const closing = completedBlocks.find(b => b.type === 'hostClosing')?.content || '';
          const discussionText = completedBlocks.filter(b => b.type === 'speech').map(b => b.content?.content).join('\n');
          const prompt = buildVerdictOnlyPrompt(query, opening, discussionText, closing, complianceMode);
          const text = await getResponseText([{ role: 'user', content: prompt }], query, snapshotRef.current, { feature: 'master_pk', chargeKey: roundChargeKeyRef.current });
          const parsed = safeJsonParse(text) || {};
          setCurrentBlock(b => b ? { ...b, content: parsed } : b);
        }
        setTypingPhase('typing');
        setTypeCharIndex(0);
      } catch (e) {
        setError(e.message || '请求失败');
        setSequence([]);
        setCurrentBlock(null);
      }
      fetchInProgressRef.current = false;
    };
    run();
  }, [useStreamingMode, stepIndex, sequence, currentBlock, result, query, completedBlocks, getResponseText, complianceMode]);

  // 逐条模式：收到内容后先「正在输入」再打字
  useEffect(() => {
    if (!useStreamingMode || !currentBlock?.content) return;
    if (typingPhase === 'typing') {
      const t = setTimeout(() => setTypingPhase('content'), TYPING_INDICATOR_MS);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [useStreamingMode, currentBlock?.content, typingPhase]);

  // 逐条模式：打字打完则推进到下一步
  useEffect(() => {
    if (!useStreamingMode || !currentBlock?.content || typingPhase !== 'content') return;
    if (typeCharIndex >= currentLenStreaming) {
      const t = setTimeout(() => {
        const blockToAdd = currentBlock;
        setCompletedBlocks(prev => {
          const next = [...prev, blockToAdd];
          const nextIndex = next.length;
          if (nextIndex < sequence.length) {
            const nextStep = sequence[nextIndex];
            setCurrentBlock({ type: nextStep.type, speakerId: nextStep.speakerId });
            setTypingPhase('typing');
            setTypeCharIndex(0);
            setStepIndex(nextIndex);
          } else {
            const hostId = result?.hostId;
            const hostOpening = next.find(b => b.type === 'hostOpening')?.content || '';
            const discussion = next.filter(b => b.type === 'speech').map(b => b.content);
            const hostClosing = next.find(b => b.type === 'hostClosing')?.content || '';
            const verdict = next.find(b => b.type === 'verdict')?.content || {};
            setRounds([{ type: 'round', hostId, hostOpening, discussion, hostClosing, verdict }]);
            setResult(r => r ? { ...r, hostOpening, discussion, hostClosing, verdict } : null);
            setSequence([]);
            setCurrentBlock(null);
            setStepIndex(0);
            setTypingPhase('typing');
            setTypeCharIndex(0);
            setRevealStepLegacy(next.length);
          }
          return nextIndex < sequence.length ? next : [];
        });
      }, AFTER_TYPE_PAUSE_MS);
      return () => clearTimeout(t);
    }
    const iv = setInterval(() => setTypeCharIndex(i => Math.min(i + 1, currentLenStreaming)), TYPEWRITER_DELAY_MS);
    return () => clearInterval(iv);
  }, [useStreamingMode, currentBlock, typingPhase, typeCharIndex, currentLenStreaming, sequence, result]);

  const go = useCallback(async (force = false, question = query) => {
    if (!question.trim()) { setError(t('summonErrorNoQuestion')); return; }
    if (complianceMode) {
      const advice = detectDirectAdviceRequest(question);
      if (advice.blocked) {
        setError('');
        setNotice('');
        setComplianceRefusal(question.trim());
        return;
      }
    }
    let effectiveSelected = selected;
    // 未手动选择 → 提交时按问题自动匹配最合适的大师（结果同步到 UI）
    if (effectiveSelected.size === 0) {
      setMatchingHint(true);
      try {
        const ids = await fetchMatchedIds(question);
        if (ids.length) {
          effectiveSelected = new Set(ids);
          setSelected(effectiveSelected);
        }
      } catch (e) { /* 保持原选中 */ } finally {
        setMatchingHint(false);
      }
    }
    if (effectiveSelected.size === 0) { setError(t('summonErrorNoMaster')); return; }
    // 同问命中历史：问题 + 选人完全一致且在 7 天内 → 直接恢复，不重复消耗 token
    if (!force) {
      const hit = findHistoryHit(question.trim(), [...effectiveSelected].sort().join(','));
      if (hit) { restoreHistory(hit); return; }
    }
    if (!ensureAiReady()) return; // 未命中历史才检查体验额度
    consumeFree();
    // 自动判定聊天方式：1 位大师 = 单聊，≥2 位 = 群聊

    setError('');
    setNotice('');
    setComplianceRefusal('');
    snapshotRef.current = '';
    currentSessionIdRef.current = Date.now();
    if (goTimeoutRef.current) clearTimeout(goTimeoutRef.current);
    if (isPhoneLayout()) window.scrollTo(0, 0);
    setLoading(true); // 先显示加载态
    setResult(null);
    setRounds([]);
    setSequence([]);
    setCompletedBlocks([]);
    setStepIndex(0);
    setCurrentBlock(null);
    setTypingPhase('typing');
    setTypeCharIndex(0);
    setRevealStepLegacy(0);
    fetchInProgressRef.current = false;

    // 信息层梳理：先解析公司并生成最新数据快照（失败不阻断辩论）
    try {
      const ctx = await fetchContextCached(question, force);
      snapshotRef.current = ctx?.snapshot || '';
      if (ctx?.notice && !force) {
        // AI 判定这个问题需要具体公司数据：弹窗让用户补充，暂停发起（弹窗即提示，不显示行内提示）
        setNotice('');
        setLoading(false);
        setSupplementValue('');
        setSupplementOpen(true);
        return;
      }
      setNotice(''); // 正常发起时也不保留旧提示
    } catch (e) {
      snapshotRef.current = '';
    }

    roundChargeKeyRef.current = newChargeKey('masterpk');
    const investors = allMasters.filter(i => effectiveSelected.has(i.id));
    const isSolo = effectiveSelected.size === 1; // 1 位大师 = 一对一深聊
    const host = isSolo ? investors[0] : investors[Math.floor(Math.random() * investors.length)];
    const speechOrder = [...investors].sort(() => Math.random() - 0.5);
    const seq = isSolo
      ? [{ type: 'speech', speakerId: investors[0].id }]
      : [
          { type: 'hostOpening', speakerId: host.id },
          ...speechOrder.map(i => ({ type: 'speech', speakerId: i.id })),
          { type: 'hostClosing', speakerId: host.id },
          { type: 'verdict' },
        ];
    // 延迟再进入讨论区，确保加载文案「大师们正在打车」至少显示一会儿
    const showLoadingMinMs = 600;
    goTimeoutRef.current = setTimeout(() => {
      goTimeoutRef.current = null;
      setResult({ hostId: host.id, investors, hostOpening: '', discussion: [], hostClosing: '', verdict: {} });
      setSequence(seq);
      setCurrentBlock({ type: isSolo ? 'speech' : 'hostOpening', speakerId: host.id });
      setLoading(false);
    }, showLoadingMinMs);
  }, [query, selected, allMasters, fetchMatchedIds, complianceMode]);
  const busyDebating = loading || matchingHint || loadingFollowUp || (Boolean(result) && !resultOutputComplete);
  const mobileMembers = allMasters.filter(master => selected.has(master.id));
  const homeQuestion = result || busyDebating ? nextQuestion : query;
  const startFromHome = (choose = false) => {
    if (busyDebating) return;
    if (result) resetDebate();
    setQuery(homeQuestion);
    setNextQuestion('');
    setNotice('');
    setError('');
    setComplianceRefusal('');
    openMobileFeature('ask');
    if (choose) setPickerOpen(true);
    else go(false, homeQuestion);
  };
  const resumeFromHome = () => {
    openMobileFeature('ask');
    if (!result && !busyDebating && historyList.length) restoreHistory(historyList[0]);
  };
  const goRef = useRef(null);
  goRef.current = go;

  // 弹窗：补充公司后带数据继续
  const confirmSupplement = useCallback(() => {
    const add = supplementValue.trim();
    if (!add) return;
    const newQuery = `${add} ${query}`.trim();
    setQuery(newQuery);
    setSupplementOpen(false);
    setNotice('');
    setTimeout(() => goRef.current(), 80); // 等 query 状态更新后再发起
  }, [supplementValue, query]);

  // 弹窗：不带数据继续
  const skipSupplement = useCallback(() => {
    setSupplementOpen(false);
    setNotice('');
    setTimeout(() => goRef.current(true), 80);
  }, []);

  // 弹窗 Escape 关闭（除二维码外统一处理）
  useEffect(() => {
    const open = inviteOpen || historyOpen || supplementOpen || profileMaster || explain;
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (supplementOpen) skipSupplement();
      else if (inviteOpen) closeInvite();
      else if (historyOpen) setHistoryOpen(false);
      else if (profileMaster) setProfileMaster(null);
      else if (explain) closeExplain();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inviteOpen, historyOpen, supplementOpen, profileMaster, explain, skipSupplement, closeInvite, closeExplain]);

  const sendFollowUp = useCallback(async () => {
    const msg = followUpInput.trim();
    if (!msg || !result || loadingFollowUp) return;
    if (complianceMode) {
      const advice = detectDirectAdviceRequest(msg);
      if (advice.blocked) {
        setError('');
        const refusalVerdict = { summary: COMPLIANCE_REFUSAL_MESSAGE, consensus: '', mainRisk: '', verification: '' };
        setRounds(prev => [...prev, { type: 'followUp', userMsg: msg, discussion: [], verdict: refusalVerdict }]);
        setFollowUpInput('');
        setRevealStepLegacy(9999);
        return;
      }
    }
    const investors = result.investors;
    if (isPhoneLayout()) {
      if (!investors?.length) { setError('原对话成员不可用，请重新选择大师提问。'); return; }
      if (!currentSessionIdRef.current) currentSessionIdRef.current = Date.now();
    }
    const prevSummary = result.verdict?.summary || '（无）';
    const followCharge = { feature: 'master_pk_followup', chargeKey: newChargeKey('mpfollowup') };
    setError(''); // 清掉旧错误
    // 先乐观地把追问插入到对话中，避免长时间空白
    setRounds(prev => [...prev, { type: 'followUp', userMsg: msg, discussion: [], verdict: {} }]);
    // 让追问这一轮也按首轮那样逐条展示：从新一轮的开头开始 reveal
    setRevealStepLegacy(blocksFromRounds.length);
    setTypingPhase('typing');
    setTypeCharIndex(0);
    setLoadingFollowUp(true);
    try {
      // 追问也可能提到新公司：再做一次信息层梳理并合并快照
      let mergedSnapshot = snapshotRef.current || '';
      try {
        const ctx = await fetchContextCached(msg);
        if (ctx?.snapshot) mergedSnapshot = [mergedSnapshot, ctx.snapshot].filter(Boolean).join('\n');
      } catch (e) { /* 忽略 */ }
      let parsedDiscussion;
      let parsedVerdict = {};
      if (investors.length === 1) {
        // 点对点深聊：直接问答，不输出裁决
        const text = await getResponseText(
          [{ role: 'user', content: buildChatPrompt(msg, investors[0], complianceMode) }],
          query,
          mergedSnapshot,
          followCharge,
        );
        parsedDiscussion = [parseChatResult(text, investors[0].id)];
      } else {
        const payload = buildFollowUpPrompt(prevSummary, msg, investors, complianceMode);
        const parsed = await doRequest([{ role: 'user', content: payload }], query, mergedSnapshot, followCharge);
        parsedDiscussion = parsed.discussion || [];
        parsedVerdict = parsed.verdict || {};
      }
      // 将刚才插入的那条 followUp 补全大师发言和裁决；如果没找到，就追加一条
      setRounds(prev => {
        const next = [...prev];
        for (let i = next.length - 1; i >= 0; i -= 1) {
          const r = next[i];
          if (r.type === 'followUp' && r.userMsg === msg && (!r.discussion || r.discussion.length === 0)) {
            next[i] = { ...r, discussion: parsedDiscussion, verdict: parsedVerdict };
            return next;
          }
        }
        return [...prev, { type: 'followUp', userMsg: msg, discussion: parsedDiscussion, verdict: parsedVerdict }];
      });
      setResult(prev => ({
        ...prev,
        discussion: [...(prev.discussion || []), ...parsedDiscussion],
        verdict: parsedVerdict || prev.verdict,
      }));
      setFollowUpInput(''); // 成功后再清空输入
    } catch (e) {
      setError(e.message || '追问失败，请重试');
    }
    setLoadingFollowUp(false);
  }, [followUpInput, result, query, doRequest, loadingFollowUp, getResponseText, complianceMode]);

  // 针对某位大师的发言回复 → 大师回辩（复用 followUp 轮次 + 打字机揭示）
  // 举手提问：打开侧边浮层，与某位大师单聊
  const openReplyDrawer = useCallback((master, context) => {
    setReplyDrawer({ master, context: String(context?.content || context || '').slice(0, 300) });
    setReplyMessages([]);
    setPendingReply(null);
    setReplyTypeIdx(0);
    setReplyInput('');
    setReplyLoading(false);
  }, []);

  const closeReplyDrawer = useCallback(() => {
    setReplyDrawer(null);
    setReplyMessages([]);
    setPendingReply(null);
    setReplyTypeIdx(0);
    setReplyInput('');
    setReplyLoading(false);
  }, []);

  // 逐字揭示大师回复（打字机）
  useEffect(() => {
    if (!pendingReply) return;
    const full = pendingReply.text || '';
    if (replyTypeIdx < full.length) {
      const iv = setInterval(() => setReplyTypeIdx((i) => Math.min(i + 1, full.length)), TYPEWRITER_DELAY_MS);
      return () => clearInterval(iv);
    }
    setReplyMessages((prev) => [...prev, { role: 'master', text: full, keyPoint: pendingReply.keyPoint }]);
    setPendingReply(null);
    setReplyTypeIdx(0);
  }, [pendingReply, replyTypeIdx]);

  // 新消息/打字时滚动到底部
  useEffect(() => {
    if (replyBodyRef.current) replyBodyRef.current.scrollTop = replyBodyRef.current.scrollHeight;
  }, [replyMessages, pendingReply, replyTypeIdx]);

  // 浮层内发送提问 → 大师回辩（可多轮）
  const sendDrawerReply = useCallback(async () => {
    const msg = replyInput.trim();
    if (!msg || !replyDrawer?.master || replyLoading) return;
    const master = replyDrawer.master;
    setError('');
    if (complianceMode) {
      const advice = detectDirectAdviceRequest(msg);
      if (advice.blocked) {
        setReplyInput('');
        setReplyMessages((prev) => [...prev, { role: 'user', text: msg }, { role: 'master', text: COMPLIANCE_REFUSAL_MESSAGE }]);
        return;
      }
    }
    setReplyInput('');
    setReplyMessages((prev) => [...prev, { role: 'user', text: msg }]);
    setReplyLoading(true);
    try {
      // 提问可能提到新公司：合并快照
      let mergedSnapshot = snapshotRef.current || '';
      try {
        const ctx = await fetchContextCached(msg);
        if (ctx?.snapshot) mergedSnapshot = [mergedSnapshot, ctx.snapshot].filter(Boolean).join('\n');
      } catch (e) { /* 忽略 */ }
      const lastSpeech = [...(result.discussion || [])].reverse().find((m) => m.investorId === master.id);
      const context = [
        replyDrawer.context,
        lastSpeech ? `${master.name}此前说：${String(lastSpeech.content || '').slice(0, 200)}` : '',
      ].filter(Boolean).join('\n');
      const text = await getResponseText(
        [{ role: 'user', content: buildReplyPrompt(query, master, msg, context, complianceMode) }],
        query,
        mergedSnapshot,
        { feature: 'master_reply', chargeKey: newChargeKey('mpreply') },
      );
      const parsed = parseChatResult(text, master.id);
      setPendingReply({ text: parsed.content, keyPoint: parsed.keyPoint });
    } catch (e) {
      setReplyMessages((prev) => [...prev, { role: 'master', text: `⚠️ ${e.message || '回复失败，请重试'}` }]);
    }
    setReplyLoading(false);
  }, [replyInput, replyDrawer, result, query, getResponseText, replyLoading, complianceMode]);





  return (
    <AuthProvider>
      <MembershipProvider>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className={`page-root${mobileHome ? ' mobile-home' : ''}${complianceMode ? ' compliance-mode' : ''}`}>
      <div className={`bg-master-layer${tab === 'breakfast' ? ' bg-breakfast' : ''}`} aria-hidden="true">
        <img src={tab === 'breakfast' ? '/bg-breakfast.jpg' : tab === 'toolbox' && toolboxTab === 'munger' ? '/bg-munger.jpg?v=12' : tab === 'toolbox' && toolboxTab === 'fundamental' ? '/bg-munger.jpg?v=12' : tab === 'toolbox' && toolboxTab === 'naval' ? '/bg-naval.jpg' : tab === 'toolbox' && toolboxTab === 'strategy-gallery' ? '/bg-debate.webp' : tab === 'pools' || tab === 'master-league' ? '/bg-debate.webp' : '/bg-argue.jpg'} alt="" />
      </div>

      {/* H5 首页和工作区共享顶栏，桌面保留侧栏。 */}
      <MobileShell
        tab={tab}
        onSwitch={switchTab}
        t={t}
        theme={theme}
        onToggleTheme={() => setTheme((th) => (th === 'dark' ? 'light' : th === 'light' ? 'white' : 'dark'))}
        onOpenHistory={() => setHistoryOpen(true)}
        historyDisabled={busyDebating}
        tool={toolboxTab}
        home={mobileHome}
        setHome={setMobileHome}
        items={catalog}
        onOpenAiSettings={() => setAiSettingsOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
      />
      <AiSettingsModal open={aiSettingsOpen} onClose={() => setAiSettingsOpen(false)} />
      <TermAddModal />

      <div className="app-shell">
        <aside className="app-sidebar">
          <div className="sb-brand">
            <h1 className="sb-brand-title">{complianceMode ? t('complianceMobileBrandTitle') : t('title')}</h1>
            <p className="sb-brand-desc">{complianceMode ? t('complianceBrandDescShort') : String(t('subtitle')).split('·').join('\n')}</p>
          </div>
          <SidebarNav tab={tab} onSwitch={switchTab} t={t} />
          <div className="app-sidebar-foot">
        <MembershipEntry />
        <ContactEntry />
        <div className="sb-foot-row">
          <button
            type="button"
            className="icon-btn ai-settings-entry"
            onClick={() => setAiSettingsOpen(true)}
            title="AI 设置（API Key / 模型）"
            aria-label="AI 设置"
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2 14.4 5.6 18.6 6 17 9.8 18.6 13.6 14.4 14 12 17.6 9.6 14 5.4 13.6 7 9.8 5.4 6 9.6 5.6 12 2z" />
              <circle cx="12" cy="10" r="2" />
            </svg>
          </button>
          <button
            type="button"
            className="icon-btn account-entry"
            onClick={() => setAuthOpen(true)}
            title="登录 / 注册（同步我的股票池）"
            aria-label="登录 / 注册"
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10z" />
              <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
            </svg>
          </button>

          <button
            type="button"
            className="icon-btn theme-toggle"
            onClick={() => setTheme(t => (t === 'dark' ? 'light' : t === 'light' ? 'white' : 'dark'))}
            title={theme === 'dark' ? '切换亮色' : theme === 'light' ? '切换纯白' : '切换暗色'}
            aria-label={theme === 'dark' ? '切换亮色' : theme === 'light' ? '切换纯白' : '切换暗色'}
          >
            {theme === 'dark' ? (
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
            ) : theme === 'light' ? (
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="6" />
                <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              </svg>
            )}
          </button>

        </div>
        </div>
        </aside>
        <div className={`app-main${tab === 'ask' ? ' app-main-chat' : ''}`}>
      {complianceMode && <ComplianceBanner t={t} />}
      <FeatureHall onMarketIdea={setMarketIdea} items={catalog} onSwitch={openMobileFeature} home={mobileHome}
        openFish={() => { setFishRequest(n => n + 1); openMobileFeature('pools'); }}>
        <QuickDebate marketIdea={marketIdea} members={mobileMembers} busy={busyDebating} question={homeQuestion}
          onChange={result ? setNextQuestion : setQuery} onChoose={() => startFromHome(true)}
          onSubmit={() => startFromHome()} onResume={resumeFromHome}
          recent={result || busyDebating ? query : historyList[0]?.query} />
      </FeatureHall>

      <div className={`main-layout${tab === 'ask' ? '' : ' ws-hidden'}`}>
        <DebateRoster members={mobileMembers} open={pickerOpen} setOpen={setPickerOpen} reading={loading || !!result} onProfile={setProfileMaster}>
          <Card title={t('membersTitle')} accent="var(--accent)">
            <div className="sidebar-mode-hint">{t('membersAutoHint')}</div>
            <div className="sidebar-count-row">
              <div className="sidebar-count">
                {soloTarget
                  ? `单聊对象：${soloTarget.name}`
                  : t('selectedCount', selected.size, allMasters.length)}
              </div>
              <MiniBtn subtle onClick={() => setSelected(new Set())}><span aria-hidden="true">✕</span>{t('membersClear')}</MiniBtn>
            </div>
            {!complianceMode && (
              <button type="button" className="invite-entry" onClick={openInvite}>
                <span className="ie-icon">✦</span> 邀请一位大师
              </button>
            )}
            <div className="master-search">
              <svg className="master-search-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
              <input
                type="text"
                value={masterQuery}
                onChange={(e) => setMasterQuery(e.target.value)}
                placeholder={t('searchMasters')}
                aria-label={t('searchMasters')}
              />
              {masterQuery && (
                <button type="button" className="master-search-clear" onClick={() => setMasterQuery('')} title={locale === 'en' ? 'Clear' : '清空'} aria-label={locale === 'en' ? 'Clear' : '清空'}>✕</button>
              )}
            </div>
            <div className={`master-group-filter-wrap${groupFilterExpanded ? '' : ' collapsed'}`}>
              <div className={`master-group-filter${groupFilterExpanded ? '' : ' collapsed'}`}>
                <button type="button" className={`mgroup-chip${masterGroup === '__all__' ? ' on' : ''}`} onClick={() => setMasterGroup('__all__')}>
                  {locale === 'en' ? 'All' : '全部'} <span className="mgroup-count">{allMasters.length}</span>
                </button>
                {(groupFilterExpanded ? groupChips : groupChips.slice(0, 6)).map((g) => (
                  <button key={g.key} type="button" className={`mgroup-chip${masterGroup === g.key ? ' on' : ''}`} onClick={() => setMasterGroup(g.key)}>
                    {locale === 'en' ? g.en : g.key} <span className="mgroup-count">{g.count}</span>
                  </button>
                ))}
                <button type="button" className={`mgroup-toggle${groupFilterExpanded ? ' expanded' : ''}`} onClick={() => setGroupFilterExpanded((v) => !v)}>
                  <span className="mgroup-chevron">{groupFilterExpanded ? '▴' : '▾'}</span>
                  {groupFilterExpanded ? t('groupFilterLess') : t('groupFilterMore')}
                </button>
              </div>
            </div>
            <div className="master-list">
              {searchedGroups.map((g) => (
                <div key={g.key} className="master-group">
                  <div className="master-group-head">
                    {locale === 'en' ? g.en : g.key}
                    <span className="master-group-count">{g.masters.length}</span>
                  </div>
                  {g.masters.map(inv => {
                    const on = selected.has(inv.id);
                    return (
                      <div
                        key={inv.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={on}
                        onClick={() => toggle(inv.id)}
                        onKeyDown={(e) => e.key === 'Enter' && toggle(inv.id)}
                        className="master-row" 
                        style={{
                          borderLeft: on ? `3px solid ${inv.color}` : '3px solid transparent',
                          background: on ? `${inv.color}12` : 'transparent',
                        }}
                      >
                        <MasterAvatar master={inv} size={28} className="master-avatar" />
                        <div className="master-info">
                          <span className="master-name" style={{ color: on ? 'var(--text)' : 'var(--text-muted)' }}>
                            {locale === 'en' && inv.nameEn ? inv.nameEn : inv.name}
                          </span>
                          <span
                            className="master-style"
                            onMouseEnter={(e) => {
                              if (!inv.quote) return;
                              const r = e.currentTarget.getBoundingClientRect();
                              const x = Math.min(r.left, window.innerWidth - 280);
                              setQuoteTip({ text: inv.quote, x: Math.max(8, x), y: r.bottom + 6 });
                            }}
                            onMouseLeave={() => setQuoteTip(null)}
                          >
                            {inv.quote ? (inv.quote.length > 22 ? `${inv.quote.slice(0, 22)}…` : inv.quote) : (locale === 'en' && inv.titleEn ? inv.titleEn : (inv.title || inv.style.split('，')[0]))}
                          </span>
                        </div>
                        <span className={`master-check${on ? ' on' : ''}`} aria-hidden="true">{on ? '✓' : ''}</span>
                        <button
                          type="button"
                          className="master-more-btn"
                          onClick={(e) => { e.stopPropagation(); setProfileMaster(inv); }}
                          title={locale === 'en' ? 'Profile & actions' : '资料与操作'}
                          aria-label={locale === 'en' ? 'Profile & actions' : '资料与操作'}
                        >
                          ⋯
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </Card>
          <p className="sidebar-hint">{soloTarget ? t('sidebarHintSolo') : t('sidebarHintGroup')}</p>
        </DebateRoster>

        <main className={`main${loading || result ? ' phone-reading' : ''}`}>
          <Card title={t('askLabel')} accent="var(--accent)">
            <textarea
              ref={questionRef}
              aria-label={t('askLabel')}
              value={query}
              onChange={e => { setQuery(e.target.value); if (complianceRefusal) setComplianceRefusal(''); if (notice) setNotice(''); }}
              placeholder={complianceMode ? '例如：分析贵州茅台的商业模式、现金流、竞争格局和主要风险' : t('askPlaceholder')}
              className="question-input"
              disabled={loading}
            />
            {error && <div className="error-msg">⚠ {error}</div>}
            {notice && <div className="context-notice">ℹ️ {notice}</div>}
            {matchingHint && <div className="summon-status">🔍 {t('summonMatching')}</div>}
            <div className="question-footer">
              {!complianceMode && <button type="button" className="phone-invite" onClick={openInvite}>＋ 邀请大师</button>}
              <button type="button" className="btn-submit" onClick={() => go(!isPhoneLayout())} disabled={loading || matchingHint}>
                {loading ? `⟳ ${t('summoning')}` : matchingHint ? `⟳ ${t('summonMatching')}` : t('btnSummon')}
              </button>
            </div>
          </Card>

          {!loading && !result && !complianceRefusal && (
            <QuestionIdeas onPick={question => {
              setQuery(question);
              setError('');
              setNotice('');
              questionRef.current?.focus();
            }} />
          )}
          <Card title={t('discussionTitle')} accent="var(--accent)">
            {(result || loading) && (
              <div className="phone-discussion">
                <div className="phone-row">
                  <h3>{t('discussionTitle')}</h3>
                  {resultOutputComplete && <button type="button" onClick={() => { resetDebate(); setQuery(''); }}>＋ 新提问</button>}
                </div>
                <h2>{query}</h2>
                {notice && <div className="context-notice">{notice}</div>}
                {error && !rounds.length && <div className="error-msg" role="alert">{error}</div>}
              </div>
            )}
            {loading && (
              <div className="loading-state">
                <div className="loading-dots">
                  {[0,1,2,3].map(i => <span key={i} className="dot-anim" style={{ animationDelay: `${i * 0.18}s` }} />)}
                </div>
                <div className="loading-text">{t('loading')}</div>
                <div className="loading-bar"><div className="loading-bar-inner" /></div>
              </div>
            )}

            {!loading && complianceMode && complianceRefusal && (
              <div className="verdict-block compliance-refusal" role="alert">
                <div className="verdict-title">不支持个股推荐与交易判断</div>
                <p className="verdict-summary">{COMPLIANCE_REFUSAL_MESSAGE}</p>
                <div className="verdict-risk">已收到你的问题：「{complianceRefusal}」。当前模式只能整理公开事实、研究方法、风险与待核验问题，不能给买卖、目标价、仓位或收益预测。</div>
              </div>
            )}

            {!loading && !result && !complianceRefusal && (
              <div className="empty-state">
                <div className="empty-icon">⚖️</div>
                <p>{complianceMode ? '选择成员，输入研究问题，让不同视角帮你梳理事实、分歧与风险。' : t('emptyHint')}</p>
              </div>
            )}

            {!loading && result && !(complianceMode && complianceRefusal) && (
              <div
                className="discussion-container"
                onClick={() => {
                  if (currentBlock && typingPhase === 'content' && typeCharIndex < currentLen) setTypeCharIndex(currentLen);
                }}
              >
                {blocks.slice(0, revealStep).map((block, bi) => {
                  return (
                  <div key={`done-${bi}`} className="reveal-item">
                    {block.type === 'hostOpening' && (
                      <div className="host-block host-opening">
                        <span className="host-label">{t('hostOpening')}</span>
                        <p>{block.text ?? block.content}</p>
                      </div>
                    )}
                    {block.type === 'userMsg' && (
                      <div className="user-followup">
                        <span className="user-label">{t('yourFollowup')}</span>
                        <p>{block.text ?? block.content}</p>
                        {loadingFollowUp && block.roundIndex === rounds.length - 1 && (
                          <div className="followup-hint-inline">{t('followupHint')}</div>
                        )}
                      </div>
                    )}
                    {block.type === 'speech' && (() => {
                      const msg = normalizeSpeechMessage(block.msg ?? block.content);
                      const inv = invMap[msg?.investorId ?? block.speakerId] || result.investors?.[block.index % (result.investors?.length || 1)];
                      if (!inv) return null;
                      const st = STANCES[msg.stance] || STANCES.NEUTRAL;
                      return (
                        <div className="speech-row">
                          <div className="speech-avatar" style={{ background: `${inv.color}14`, borderColor: `${inv.color}45` }}>
                            <MasterAvatar master={inv} size={40} />
                          </div>
                          <div className="speech-body">
                            <div className="speech-meta">
                              <span className="speech-name">{inv.name}</span>
                              <span className="speech-title">{inv.title}</span>
                              <span
                                className="speech-stance"
                                style={complianceMode
                                  ? { borderColor: 'var(--border-subtle)', color: 'var(--text-muted)', background: 'var(--bg-input)' }
                                  : { borderColor: st.border, color: st.color, background: st.bg }}
                              >
                                {complianceMode ? 'AI 方法模拟' : st.label}
                              </span>
                            </div>
                            <div className="speech-content">
                              {renderExplainText(msg.content)}
                              <div className="speech-key">
                                {msg.keyPoint && <span className="speech-key-text">💡 {msg.keyPoint}</span>}
                                <button type="button" className="reply-btn" onClick={() => openReplyDrawer(inv, msg)}>✋ 举手提问</button>
                                <button type="button" className="explain-btn" onClick={() => openExplain(inv, msg)}>{t('explainBtn')}</button>
                              </div>
                            </div>

                          </div>
                        </div>
                      );
                    })()}
                    {block.type === 'hostClosing' && (
                      <div className="host-block host-closing">
                        <span className="host-label">{t('hostClosing')}</span>
                        <p>{block.text ?? block.content}</p>
                      </div>
                    )}
                    {block.type === 'verdict' && (() => {
                      const v = block.verdict ?? block.content;
                      if (!v) return null;
                      if (complianceMode) {
                        return (
                          <div className="verdict-block">
                            <div className="verdict-title">智囊团研究纪要</div>
                            <p className="verdict-summary">{v.summary}</p>
                            {v.consensus && <div className="verdict-consensus">🧭 事实/方法共识：{v.consensus}</div>}
                            {v.mainRisk && <div className="verdict-risk">⚠️ 主要风险：{v.mainRisk}</div>}
                            {v.verification && <div className="verdict-risk">🔎 待验证：{v.verification}</div>}
                          </div>
                        );
                      }
                      const votes = countVotes(blocks);
                      return (
                        <div className="verdict-block">
                          <div className="verdict-title">{t('verdictTitle')}</div>
                          <p className="verdict-summary">{v.summary}</p>
                          <div className="verdict-bars">
                            <div className="v-bar v-bull" style={{ width: `${Math.round(((votes.bull)/((votes.bull)+(votes.bear)+(votes.neutral)||1))*100)}%` }} />
                            <div className="v-bar v-neutral" style={{ width: `${Math.round(((votes.neutral)/((votes.bull)+(votes.bear)+(votes.neutral)||1))*100)}%` }} />
                            <div className="v-bar v-bear" style={{ width: `${Math.round(((votes.bear)/((votes.bull)+(votes.bear)+(votes.neutral)||1))*100)}%` }} />
                          </div>
                          <div className="verdict-votes">
                            <span className="v-bull">看多 {votes.bull} 票</span>
                            <span className="v-neutral">中性 {votes.neutral} 票</span>
                            <span className="v-bear">看空 {votes.bear} 票</span>
                          </div>
                          {v.consensus && <div className="verdict-consensus">🤝 共识：{v.consensus}</div>}
                          {v.mainRisk && <div className="verdict-risk">⚠️ 风险：{v.mainRisk}</div>}
                        </div>
                      );
                    })()}
                  </div>
                  );
                })}

                {/* 当前条：先「正在输入」再逐字打出 */}
                {currentBlock && (
                  <div key={`current-${revealStep}`} className="reveal-item">
                    {typingPhase === 'typing' && (() => {
                      const inv = currentBlock.speakerId && currentBlock.speakerId !== 'user' ? (invMap[currentBlock.speakerId] || result.investors?.[0]) : null;
                      const name = currentBlock.speakerId === 'user' ? '您' : currentBlock.type === 'verdict' ? '智囊团' : (inv?.name || '主持人');
                      return (
                        <div className="typing-indicator-row">
                          <div className="speech-avatar" style={{ background: inv ? `${inv.color}14` : 'var(--bg-input)', borderColor: inv ? `${inv.color}45` : 'var(--border)' }}>
                            {inv ? <MasterAvatar master={inv} size={40} /> : <span style={{ fontSize: 20 }}>⚖️</span>}
                          </div>
                          <div className="typing-indicator-body">
                            <span className="typing-dots">
                              <span className="typing-dot" />
                              <span className="typing-dot" style={{ animationDelay: '0.2s' }} />
                              <span className="typing-dot" style={{ animationDelay: '0.4s' }} />
                            </span>
                            <span className="typing-text">{name}正在输入</span>
                          </div>
                        </div>
                      );
                    })()}
                    {typingPhase === 'content' && currentBlock.type === 'hostOpening' && (
                      <div className="host-block host-opening">
                        <span className="host-label">{t('hostOpening')}</span>
                        <p>{currentText.slice(0, typeCharIndex)}<span className="caret" /></p>
                      </div>
                    )}
                    {typingPhase === 'content' && currentBlock.type === 'hostClosing' && (
                      <div className="host-block host-closing">
                        <span className="host-label">{t('hostClosing')}</span>
                        <p>{currentText.slice(0, typeCharIndex)}<span className="caret" /></p>
                      </div>
                    )}
                    {typingPhase === 'content' && currentBlock.type === 'userMsg' && (
                      <div className="user-followup">
                        <span className="user-label">{t('yourFollowup')}</span>
                        <p>{currentText.slice(0, typeCharIndex)}<span className="caret" /></p>
                        {loadingFollowUp && (
                          <div className="followup-hint-inline">{t('followupHint')}</div>
                        )}
                      </div>
                    )}
                    {typingPhase === 'content' && currentBlock.type === 'speech' && (() => {
                      const msg = normalizeSpeechMessage(currentBlock.msg ?? currentBlock.content);
                      const inv = invMap[msg?.investorId ?? currentBlock.speakerId] || result.investors?.[currentBlock.index % (result.investors?.length || 1)];
                      if (!inv) return null;
                      const st = STANCES[msg?.stance] || STANCES.NEUTRAL;
                      const done = typeCharIndex >= currentLen;
                      return (
                        <div className="speech-row">
                          <div className="speech-avatar" style={{ background: `${inv.color}14`, borderColor: `${inv.color}45` }}>
                            <MasterAvatar master={inv} size={40} />
                          </div>
                          <div className="speech-body">
                            <div className="speech-meta">
                              <span className="speech-name">{inv.name}</span>
                              <span className="speech-title">{inv.title}</span>
                              <span
                                className="speech-stance"
                                style={complianceMode
                                  ? { borderColor: 'var(--border-subtle)', color: 'var(--text-muted)', background: 'var(--bg-input)' }
                                  : { borderColor: st.border, color: st.color, background: st.bg }}
                              >
                                {complianceMode ? 'AI 方法模拟' : st.label}
                              </span>
                            </div>
                            <div className="speech-content">
                              {done ? renderExplainText(currentText) : (<>{currentText.slice(0, typeCharIndex)}{!done && <span className="caret" />}</>)}
                              {done && (
                                <div className="speech-key">
                                  {msg?.keyPoint && <span className="speech-key-text">💡 {msg.keyPoint}</span>}
                                  <button type="button" className="reply-btn" onClick={() => openReplyDrawer(inv, msg)}>✋ 举手提问</button>
                                  <button type="button" className="explain-btn" onClick={() => openExplain(inv, msg)}>{t('explainBtn')}</button>
                                </div>
                              )}
                            </div>

                          </div>
                        </div>
                      );
                    })()}
                    {typingPhase === 'content' && currentBlock.type === 'verdict' && (() => {
                      const v = currentBlock.verdict ?? currentBlock.content;
                      if (!v) return null;
                      if (complianceMode) {
                        return (
                          <div className="verdict-block">
                            <div className="verdict-title">智囊团研究纪要</div>
                            <p className="verdict-summary">{currentText.slice(0, typeCharIndex)}{typeCharIndex < currentLen && <span className="caret" />}</p>
                            {typeCharIndex >= currentLen && (
                              <>
                                {v.consensus && <div className="verdict-consensus">🧭 事实/方法共识：{v.consensus}</div>}
                                {v.mainRisk && <div className="verdict-risk">⚠️ 主要风险：{v.mainRisk}</div>}
                                {v.verification && <div className="verdict-risk">🔎 待验证：{v.verification}</div>}
                              </>
                            )}
                          </div>
                        );
                      }
                      const votes = countVotes(blocks);
                      return (
                        <div className="verdict-block">
                          <div className="verdict-title">{t('verdictTitle')}</div>
                          <p className="verdict-summary">{currentText.slice(0, typeCharIndex)}{typeCharIndex < currentLen && <span className="caret" />}</p>
                          {typeCharIndex >= currentLen && (
                            <>
                              <div className="verdict-bars">
                                <div className="v-bar v-bull" style={{ width: `${Math.round(((votes.bull)/((votes.bull)+(votes.bear)+(votes.neutral)||1))*100)}%` }} />
                                <div className="v-bar v-neutral" style={{ width: `${Math.round(((votes.neutral)/((votes.bull)+(votes.bear)+(votes.neutral)||1))*100)}%` }} />
                                <div className="v-bar v-bear" style={{ width: `${Math.round(((votes.bear)/((votes.bull)+(votes.bear)+(votes.neutral)||1))*100)}%` }} />
                              </div>
                              <div className="verdict-votes">
                                <span className="v-bull">看多 {votes.bull} 票</span>
                                <span className="v-neutral">中性 {votes.neutral} 票</span>
                                <span className="v-bear">看空 {votes.bear} 票</span>
                              </div>
                              {v.consensus && <div className="verdict-consensus">🤝 共识：{v.consensus}</div>}
                              {v.mainRisk && <div className="verdict-risk">⚠️ 风险：{v.mainRisk}</div>}
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {resultOutputComplete && <TrialBalance compact />}
                <div className={`followup-section${resultOutputComplete ? '' : ' phone-waiting'}`}>
                  {error && rounds.length > 0 && <div className="error-msg phone-followup-error" role="alert">{error}</div>}
                  <label className="followup-label">{t('followupLabel')}</label>
                  <div className="followup-row">
                    <input
                      type="text"
                      value={followUpInput}
                      onChange={e => setFollowUpInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && sendFollowUp()}
                      placeholder={t('followupPlaceholder')}
                      className="followup-input"
                      disabled={loadingFollowUp}
                    />
                    <button type="button" className="btn-followup" onClick={sendFollowUp} disabled={loadingFollowUp || !followUpInput.trim()}>
                      {loadingFollowUp ? t('followupSending') : '发送'}
                    </button>
                  </div>
                  {result && (
                    <div className="debate-reset">
                      <button type="button" className="debate-reset-btn" onClick={() => { resetDebate(); if (isPhoneLayout()) window.scrollTo(0, 0); }}>{t('resetDebate')}</button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>
        </main>
      </div>

      {mountedTabs.has('breakfast') && (
        <div className={`bk-workspace${tab === 'breakfast' ? '' : ' ws-hidden'}`}>
          <BreakfastRoundtable active={tab === 'breakfast'} />
        </div>
      )}

      {mountedTabs.has('pools') && (
        <div className={`mg-workspace-wrap${tab === 'pools' ? '' : ' ws-hidden'}`}>
          <StockPools fishRequest={fishRequest} />
        </div>
      )}

      {mountedTabs.has('toolbox') && (
        <div className={`mg-workspace-wrap toolbox-workspace${tab === 'toolbox' ? '' : ' ws-hidden'}`}>
          <ToolboxTabs active={toolboxTab} onChange={switchToolboxTab} t={t} />
          {!complianceMode && tab === 'toolbox' && toolboxTab === 'company-research' && (
            <div id="toolbox-panel-company-research" role="tabpanel" aria-labelledby="toolbox-tab-company-research">
              <CompanyResearch />
            </div>
          )}
          {mountedToolboxTabs.has('munger') && <div id="toolbox-panel-munger" role="tabpanel" aria-labelledby="toolbox-tab-munger" className={toolboxTab === 'munger' ? '' : 'ws-hidden'}><MungerFinance /></div>}
          {!complianceMode && canUseZen && mountedToolboxTabs.has('zen') && <div id="toolbox-panel-zen" role="tabpanel" aria-labelledby="toolbox-tab-zen" className={toolboxTab === 'zen' ? '' : 'ws-hidden'}><ZenShortTerm /></div>}
          {mountedToolboxTabs.has('naval') && <div id="toolbox-panel-naval" role="tabpanel" aria-labelledby="toolbox-tab-naval" className={toolboxTab === 'naval' ? '' : 'ws-hidden'}><NavalAcademy /></div>}
          {mountedToolboxTabs.has('fundamental') && <div id="toolbox-panel-fundamental" role="tabpanel" aria-labelledby="toolbox-tab-fundamental" className={toolboxTab === 'fundamental' ? '' : 'ws-hidden'}><CrocodileFundamental /></div>}
          {!complianceMode && mountedToolboxTabs.has('strategy-gallery') && <div id="toolbox-panel-strategy-gallery" role="tabpanel" aria-labelledby="toolbox-tab-strategy-gallery" className={toolboxTab === 'strategy-gallery' ? '' : 'ws-hidden'}><StrategyGallery /></div>}
          {mountedToolboxTabs.has('supply-chain') && <div id="toolbox-panel-supply-chain" role="tabpanel" aria-labelledby="toolbox-tab-supply-chain" className={toolboxTab === 'supply-chain' ? '' : 'ws-hidden'}><SupplyChainBottleneck /></div>}
        </div>
      )}

      {mountedTabs.has('industry-cycle') && (
        <div className={`mg-workspace-wrap${tab === 'industry-cycle' ? '' : ' ws-hidden'}`}>
          <IndustryCycleAnalysis />
        </div>
      )}

      {mountedTabs.has('index-dewater') && (
        <div className={`mg-workspace-wrap${tab === 'index-dewater' ? '' : ' ws-hidden'}`}>
          <IndexDewater />
        </div>
      )}

      {!complianceMode && canUseMasterLeague && mountedTabs.has('master-league') && (
        <div className={`mg-workspace-wrap${tab === 'master-league' ? '' : ' ws-hidden'}`}>
          <MasterLeague customMasters={customMasters} onAddCustomMaster={registerCustomMaster} />
        </div>
      )}




      <footer className="page-disclaimer">{t(complianceMode ? 'complianceDisclaimer' : 'disclaimer')}</footer>
        </div>
      </div>

      {quoteTip && (
        <div className="quote-tooltip" style={{ left: quoteTip.x, top: quoteTip.y }}>{quoteTip.text}</div>
      )}

      {profileMaster && <MasterProfileModal master={profileMaster} onClose={() => setProfileMaster(null)} locale={locale} onStartChat={startSoloChat} onRemove={removeCustomMaster} />}

      {explain && (
        <div className="drawer-overlay" onClick={closeExplain}>
          <aside className="explain-drawer" style={drawerResize.style} onClick={(e) => e.stopPropagation()}>
            <div className="drawer-resize-handle" {...drawerResize.handleProps} />
            <div className="explain-drawer-head">
              <div className="explain-head">
                <MasterAvatar master={explain.master} size={38} />
                <div className="explain-head-text">
                  <div className="explain-title">{t('explainTitle')} · {explain.master?.name || ''}</div>
                  <div className="explain-master-title">{explain.master?.title || ''}</div>
                </div>
              </div>
              <button type="button" className="modal-close drawer-close" onClick={closeExplain} aria-label={t('explainClose')}>✕</button>
            </div>
            <div className="explain-drawer-body">
              {explainError ? (
                <div className="explain-error">{t('explainError')}</div>
              ) : explainLoading ? (
                <div className="explain-loading">{t('explainLoading')}</div>
              ) : (
                <>
                  {renderExplainText(explainText)}
                  {explainWarn && <div className="explain-warn">⚠️ {explainWarn}</div>}
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {replyDrawer && (
        <div className="drawer-overlay" onClick={closeReplyDrawer}>
          <aside className="explain-drawer chat-drawer" style={drawerResize.style} onClick={(e) => e.stopPropagation()}>
            <div className="drawer-resize-handle" {...drawerResize.handleProps} />
            <div className="chat-drawer-head">
              <MasterAvatar master={replyDrawer.master} size={38} />
              <div className="chat-drawer-title-wrap">
                <div className="chat-drawer-title">与 {replyDrawer.master?.name || '大师'} 单聊</div>
                <div className="chat-drawer-sub">{replyDrawer.master?.title || ''}</div>
              </div>
              <button type="button" className="modal-close drawer-close" onClick={closeReplyDrawer} aria-label={t('explainClose')}>✕</button>
            </div>
            <div className="chat-drawer-body" ref={replyBodyRef}>
              {replyDrawer.context && (
                <div className="chat-drawer-context">
                  <div className="chat-drawer-context-label">你在回复 {replyDrawer.master?.name} 的发言：</div>
                  <div className="chat-drawer-context-body">{renderExplainText(replyDrawer.context)}</div>
                </div>
              )}
              {replyMessages.map((m, i) => (
                m.role === 'user' ? (
                  <div key={i} className="chat-msg chat-user">✋ {m.text}</div>
                ) : (
                  <div key={i} className="chat-msg chat-master">
                    <div className="chat-msg-head">{replyDrawer.master?.name}</div>
                    <div className="speech-content">{renderExplainText(m.text)}</div>
                    {m.keyPoint && <div className="speech-key"><span className="speech-key-text">💡 {m.keyPoint}</span></div>}
                  </div>
                )
              ))}
              {pendingReply && (
                <div className="chat-msg chat-master">
                  <div className="chat-msg-head">{replyDrawer.master?.name}</div>
                  <div className="speech-content">
                    {renderExplainText(pendingReply.text.slice(0, replyTypeIdx))}
                    {replyTypeIdx < pendingReply.text.length && <span className="caret" />}
                  </div>
                </div>
              )}
              {replyLoading && !pendingReply && <div className="chat-drawer-loading">{replyDrawer.master?.name} 正在疯狂打字中....</div>}
            </div>
            <div className="chat-drawer-foot">
              <textarea
                className="chat-drawer-input"
                rows={2}
                placeholder={`向 ${replyDrawer.master?.name || '大师'} 提问…`}
                value={replyInput}
                onChange={(e) => setReplyInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendDrawerReply(); } }}
              />
              <button type="button" className="btn-reply-send chat-drawer-send" onClick={sendDrawerReply} disabled={replyLoading || !replyInput.trim()}>{replyLoading ? '疯狂打字中…' : '发送'}</button>
            </div>
          </aside>
        </div>
      )}

      {inviteOpen && (
        <>
          <div className="invite-drawer-backdrop" onClick={closeInvite} />
          <div
            className="invite-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inviteTitle"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="invite-head invite-drawer-head">
              <h3 className="invite-title" id="inviteTitle">{invitePhase === 'preview' || invitePhase === 'added' ? '大师档案卡' : '邀请一位大师'}</h3>
              <button type="button" className="modal-close" onClick={closeInvite} aria-label="关闭">×</button>
            </div>
            {inviteError && <div className="invite-error">⚠ {inviteError}</div>}

            <div className="invite-drawer-body">
            {invitePhase === 'form' && (
              <>
                <p className="invite-desc">输入你感兴趣的人物（投资大V、游资、企业家…），系统会全网检索他的公开内容与评价，构建一位虚拟大师与现役大师同台竞技。</p>
                <label className="invite-label">人物名字 / 昵称</label>
                <input
                  className="invite-input"
                  ref={inviteInputRef}
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="如：段永平、炒股养家、寒武纪的鳄鱼"
                  onKeyDown={(e) => e.key === 'Enter' && handleInvite()}
                  autoFocus
                />
                <div className="invite-quick">
                  <div className="invite-quick-head">
                    <span className="invite-quick-title">或从知名人物中快捷选择</span>
                    <span className="invite-quick-hint">点击填入 · 手动提交</span>
                  </div>
                  <div className="invite-quick-groups">
                    {QUICK_PICK_GROUPS.map((g) => (
                      <div className="invite-quick-group" key={g.id}>
                        <div className="invite-quick-group-label">{g.label}</div>
                        <div className="invite-quick-chips">
                          {g.people.map((person) => (
                            <button
                              type="button"
                              key={person.name}
                              className={`invite-quick-chip${inviteName === person.name ? ' on' : ''}`}
                              onClick={() => { setInviteName(person.name); inviteInputRef.current?.focus(); }}
                              title={person.hint}
                            >
                              <span className="iqc-name">{person.name}</span>
                              <span className="iqc-hint">{person.hint}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {invitePhase === 'building' && (
              <div className="invite-steps">
                <div className={`invite-step ${inviteStage === 'search' ? 'active' : 'done'}`}><span className="step-dot" /> ① 检索公开资料与评价</div>
                <div className={`invite-step ${inviteStage === 'research' ? 'active' : (inviteStage === 'build' || inviteStage === 'done' ? 'done' : '')}`}><span className="step-dot" /> ② 提炼观点 / 语录 / 说话风格</div>
                <div className={`invite-step ${inviteStage === 'build' ? 'active' : (inviteStage === 'done' ? 'done' : '')}`}><span className="step-dot" /> ③ 构建大师画像</div>
              </div>
            )}

            {invitePhase === 'preview' && inviteMaster && (
              <div className="persona-card">
                <div className="persona-head">
                  <span className="persona-emoji" style={{ background: `${inviteMaster.color}18` }}>{inviteMaster.emoji}</span>
                  <div>
                    <h3 className="persona-name">{inviteMaster.name}</h3>
                    <p className="persona-title">{inviteMaster.title}</p>
                  </div>
                </div>
                <blockquote className="persona-quote">「{inviteMaster.quote}」</blockquote>
                {inviteMaster.styleSample && (
                  <div className="persona-sec">
                    <h5>风格示范</h5>
                    <p className="persona-style-sample">{inviteMaster.styleSample}</p>
                  </div>
                )}
                {inviteMaster.coreViews && (
                  <div className="persona-sec">
                    <h5>核心观点</h5>
                    <p>{inviteMaster.coreViews}</p>
                  </div>
                )}
                {inviteSources.length > 0 && (
                  <div className="persona-sec">
                    <h5>基于这些公开资料构建</h5>
                    <ul className="persona-sources">
                      {inviteSources.slice(0, 6).map((src, i) => <li key={i}><span className="src-rank">#{i + 1}</span>{src}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {invitePhase === 'added' && inviteMaster && (
              <div style={{ textAlign: 'center', padding: '20px 0 8px' }}>
                <div style={{ fontSize: 44 }}>{inviteMaster.emoji}</div>
                <h3 className="persona-name" style={{ marginTop: 8 }}>{inviteMaster.name} 已加入智囊团</h3>
                <p className="invite-desc" style={{ marginTop: 8 }}>可以在左侧勾选 TA 参与辩论，或先一对一聊聊。</p>
              </div>
            )}
            </div>
            {(invitePhase === 'form' || invitePhase === 'preview' || invitePhase === 'added') && (
            <div className="invite-drawer-footer">
              {invitePhase === 'form' && (
                <div className="invite-actions">
                  <button type="button" className="invite-btn invite-btn-ghost" onClick={closeInvite}>取消</button>
                  <button type="button" className="invite-btn invite-btn-primary" onClick={() => handleInvite()} disabled={inviteBusy || !inviteName.trim()}>
                    开始构建
                  </button>
                </div>
              )}
              {invitePhase === 'preview' && (
                <div className="invite-actions">
                  <button type="button" className="invite-btn invite-btn-ghost" onClick={() => handleInvite(inviteMaster?.name, true)}>↺ 重新构建</button>
                  <button type="button" className="invite-btn invite-btn-primary" onClick={confirmInvite}>确认加入</button>
                </div>
              )}
              {invitePhase === 'added' && (
                <div className="invite-actions">
                  <button type="button" className="invite-btn invite-btn-primary" onClick={() => { closeInvite(); startSoloChat(inviteMaster); }}>💬 和 TA 单聊</button>
                  <button type="button" className="invite-btn invite-btn-ghost" onClick={closeInvite}>完成</button>
                </div>
              )}
            </div>
            )}
          </div>
        </>
      )}

      {supplementOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="supplementTitle">
          <div className="modal-content invite-modal" onClick={(e) => e.stopPropagation()}>
            <div className="invite-head">
              <h3 className="invite-title" id="supplementTitle">需要补充公司信息</h3>
              <button type="button" className="modal-close" onClick={skipSupplement} aria-label="关闭">×</button>
            </div>
            <p className="invite-desc">这个问题可能需要某只具体公司的行情或财务数据，大师们才能引用最新数据。请补充公司名称或代码：</p>
            <input
              className="invite-input"
              value={supplementValue}
              onChange={(e) => setSupplementValue(e.target.value)}
              placeholder="如：贵州茅台 / 600519 / NVDA"
              onKeyDown={(e) => e.key === 'Enter' && confirmSupplement()}
              autoFocus
            />
            <div className="invite-actions">
              <button type="button" className="invite-btn invite-btn-ghost" onClick={skipSupplement}>不带数据继续</button>
              <button type="button" className="invite-btn invite-btn-primary" onClick={confirmSupplement} disabled={!supplementValue.trim()}>补充并继续</button>
            </div>
          </div>
        </div>
      )}

      {historyOpen && (
        <div className="modal-overlay" onClick={() => setHistoryOpen(false)} role="dialog" aria-modal="true" aria-labelledby="historyTitle">
          <div className="modal-content history-modal" onClick={(e) => e.stopPropagation()}>
            <div className="invite-head">
              <h3 className="invite-title" id="historyTitle">历史对话</h3>
              <button type="button" className="modal-close" onClick={() => setHistoryOpen(false)} aria-label="关闭">×</button>
            </div>
            {historyList.length === 0 ? (
              <p className="history-empty">还没有历史记录，去发起一场辩论吧。</p>
            ) : (
              <div className="history-list">
                {historyList.map((h) => (
                  <button key={h.id} type="button" className="history-item" onClick={() => restoreHistory(h)}>
                    <div className="history-q">{h.query || '（无问题）'}</div>
                    <div className="history-meta">{new Date(h.ts).toLocaleString('zh-CN')} · {h.selected?.length || 0} 位大师</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      
      </div>
      </MembershipProvider>
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </AuthProvider>
  );
}
