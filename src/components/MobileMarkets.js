'use client';

import { useEffect, useState } from 'react';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { useComplianceMode } from './ComplianceModeProvider';
import { useFeatureAccess } from './FeatureAccessProvider';
import { fishSnapshot, dewaterSnapshot, marketQuestion } from '../lib/mobileMarket.mjs';

let pendingFish;
let lastFish;
async function fishPreview(signal) {
  if (lastFish?.until > Date.now()) return lastFish.snapshot;
  if (pendingFish) return pendingFish;
  pendingFish = import('../data/masterPools').then(async ({ PRESET_POOLS }) => {
    const pool = PRESET_POOLS.find(item => item.id === 'pool_cambrian');
    // No poolId, account headers or credentials. The full pool may include private price levels.
    const response = await fetch('/api/pools', {
      method: 'POST', credentials: 'omit', signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbols: pool.symbols, days: 30, period: 'today' }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const snapshot = fishSnapshot(data.result);
    if (snapshot) lastFish = { until: data.meta?.cacheUntilMs, snapshot };
    return snapshot;
  }).finally(() => { pendingFish = null; });
  return pendingFish;
}

async function indexPreview(signal) {
  const { loadDewaterReport, savedSelection } = await import('../lib/indexDewaterClient.mjs');
  return dewaterSnapshot(await loadDewaterReport({ ...savedSelection(), signal }));
}

function usePreview(enabled, load, retry) {
  const [data, setData] = useState(undefined);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let loading = false;
    const refresh = async () => {
      if (document.hidden || loading) return;
      loading = true;
      setData(value => value || undefined);
      // A detail page may reuse this request after navigation. Keep its original deadline.
      const controller = new AbortController();
      const deadline = setTimeout(() => {
        controller.abort();
        if (active) setData(null);
      }, 15000);
      try {
        const result = await load(controller.signal);
        if (active && !controller.signal.aborted) setData(result);
      } catch {
        if (active) setData(null);
      } finally {
        clearTimeout(deadline);
        loading = false;
      }
    };
    refresh();
    const timer = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled, load, retry]);
  return data;
}

function Preview({ title, data, children, onOpen, onRetry }) {
  const failed = data === null;
  return (
    <button type="button" className="market-preview" onClick={failed ? onRetry : onOpen} aria-busy={data === undefined}>
      <span className="market-label">{title}{failed ? <RefreshCw size={15} /> : <ChevronRight size={16} />}</span>
      {data ? children : <span className="market-status">{failed ? '行情暂不可用，点此重试' : '正在读取行情…'}</span>}
    </button>
  );
}

export default function MobileMarkets({ onMarketIdea, home, onSwitch, openFish }) {
  const { enabled: compliance } = useComplianceMode();
  const { ready: featureAccessReady, features: featureAccess } = useFeatureAccess();
  const canSeeCambrian = Boolean(featureAccess.pool_cambrian);
  const [active, setActive] = useState(false);
  const [showFish, setShowFish] = useState(false);
  const [retryIndex, setRetryIndex] = useState(0);
  const [retryFish, setRetryFish] = useState(0);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 900px)');
    const sync = () => {
      const params = new URLSearchParams(window.location.search);
      const visible = home && media.matches && !params.get('tab') && !params.get('masters');
      setActive(visible);
      if (!visible) return;
      let hidden = [];
      try { hidden = JSON.parse(localStorage.getItem('thinktank_hidden_presets') || '[]'); } catch { /* defaults */ }
      // 寒武纪鱼池只对 pool_cambrian 白名单账号展示；未登录/其他账号不请求也不显示鱼池指数
      setShowFish(featureAccessReady && canSeeCambrian && !compliance && !(Array.isArray(hidden) && hidden.includes('pool_cambrian')));
    };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [home, compliance, featureAccessReady, canSeeCambrian]);
  const index = usePreview(active, indexPreview, retryIndex);
  const fish = usePreview(active && showFish, fishPreview, retryFish);
  useEffect(() => {
    if (active) onMarketIdea(marketQuestion(index, showFish && fish));
  }, [active, index, fish, showFish, onMarketIdea]);
  const sameDay = index && (!showFish || fish?.date === index.date);
  return (
    <section className="market-snapshot" aria-label="市场速览">
      <div className="phone-row">
        <h2>市场速览</h2>
        {sameDay && <small>截至 {index.date}</small>}
      </div>
      <div className="market-grid">
        <Preview title="上证指数脱水" data={index} onOpen={() => onSwitch('index-dewater')} onRetry={() => setRetryIndex(v => v + 1)}>
          {index && <>
            <strong>{index.point.toFixed(2)}<small> 点</small></strong>
            <span className="market-note">上证 {index.official.toFixed(2)}</span>
            {index.line && <svg className="market-line" viewBox="0 0 160 44" preserveAspectRatio="none" aria-label="近一年脱水走势" role="img">
              <defs><linearGradient id="market-fill" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".22" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient></defs>
              <polygon points={'0,44 ' + index.line + ' 160,44'} fill="url(#market-fill)" />
              <polyline points={index.line} stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinejoin="round" />
            </svg>}
            <small title={index.removed}>近一年 · 剔除{index.removed}</small>
            {!sameDay && <small>{index.date}</small>}
          </>}
        </Preview>
        {showFish && <Preview title="鱼池指数" data={fish} onOpen={openFish} onRetry={() => setRetryFish(v => v + 1)}>
          {fish && <>
            <strong className={fish.change > 0 ? 'market-up' : fish.change < 0 ? 'market-down' : ''}>
              {fish.change > 0 ? '+' : ''}{fish.change.toFixed(2)}%
            </strong>
            <span className="market-note">单日等权涨跌</span>
            <span className="market-thermo">
              <span>温度 <b>{fish.score}</b> / 100</span>
              <i><em style={{ left: fish.score + '%' }} /></i>
            </span>
            <small>上涨 {fish.up} 家 · 下跌 {fish.down} 家</small>
            {!sameDay && <small>{fish.date}</small>}
          </>}
        </Preview>}
      </div>
    </section>
  );
}
