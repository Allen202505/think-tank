'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChartNoAxesCombined, Info, LoaderCircle, RefreshCw,
} from 'lucide-react';
import { readApiResponse } from '../lib/apiResponse.mjs';
import { marketAwareTtlMs, readJsonCache, writeJsonCache } from '../lib/browserCache.mjs';
import {
  DEFAULT_GLOBAL_RANGE, GLOBAL_INDEX_RANGES, resolveGlobalRange, shanghaiDateString,
} from '../lib/globalIndices.mjs';
import styles from './GlobalIndicesCompare.module.css';

const CACHE_SCOPE = 'global-indices-v1';
const SCHEMA_VERSION = 1;
const DEFAULT_CUSTOM_START = resolveGlobalRange({ range: '5y' }).startDate;
const CHART_WIDTH = 860;
const CHART_HEIGHT = 352;
const CHART_PAD = { left: 50, right: 18, top: 28, bottom: 42 };

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function formatPct(value, digits = 2, withSign = true) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  let n = Number(value);
  if (Math.abs(n) < 0.005) n = 0;
  const sign = withSign && n > 0 ? '+' : '';
  return `${sign}${n.toFixed(digits)}%`;
}

function toneClass(value) {
  if (value == null || !Number.isFinite(Number(value)) || Math.abs(Number(value)) < 0.005) return styles.neutral;
  return Number(value) > 0 ? styles.positive : styles.negative;
}

function rangeKey(rangeId, startDate, endDate) {
  return JSON.stringify({
    range: rangeId,
    startDate: rangeId === 'custom' ? startDate : '',
    endDate: rangeId === 'custom' ? endDate : '',
  });
}

function GlobalComparisonChart({ chart, hiddenIds, activeId }) {
  const [hoverIndex, setHoverIndex] = useState(null);
  const dates = chart?.dates || [];
  const visibleSeries = (chart?.series || []).filter((series) => !hiddenIds.has(series.id));
  const n = dates.length;
  const plotW = CHART_WIDTH - CHART_PAD.left - CHART_PAD.right;
  const plotH = CHART_HEIGHT - CHART_PAD.top - CHART_PAD.bottom;

  if (!n || !visibleSeries.length) {
    return (
      <div className={styles.chartEmpty}>
        <ChartNoAxesCombined size={25} />
        <strong>{n ? '走势线已全部隐藏' : '暂无指数走势数据'}</strong>
        <p>{n ? '点击右侧指数排行，可重新显示对应走势线。' : '切换时间区间或稍后重试。'}</p>
      </div>
    );
  }

  const finiteValues = visibleSeries.flatMap((series) => series.values || []).map(Number).filter(Number.isFinite);
  const rawMin = Math.min(0, ...finiteValues);
  const rawMax = Math.max(0, ...finiteValues);
  const span = Math.max(1, rawMax - rawMin);
  const yMin = rawMin - span * 0.12;
  const yMax = rawMax + span * 0.12;
  const x = (index) => CHART_PAD.left + (n <= 1 ? 0 : (index / (n - 1)) * plotW);
  const y = (value) => CHART_PAD.top + ((yMax - Number(value)) / (yMax - yMin || 1)) * plotH;
  const pathFor = (values) => values.map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(2)},${y(value).toFixed(2)}`).join(' ');
  const ticks = Array.from({ length: 5 }, (_, index) => ({
    value: yMax - ((yMax - yMin) * index) / 4,
    y: CHART_PAD.top + (plotH * index) / 4,
  }));
  const xIndexes = [0];
  if (n > 2) xIndexes.push(Math.floor((n - 1) / 2));
  if (n > 1) xIndexes.push(n - 1);

  const handlePointer = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const localX = ((event.clientX - rect.left) / Math.max(1, rect.width)) * CHART_WIDTH;
    const ratio = clamp((localX - CHART_PAD.left) / plotW, 0, 1);
    setHoverIndex(Math.round(ratio * (n - 1)));
  };

  const hoverValues = hoverIndex == null ? [] : visibleSeries.map((series) => ({
    ...series,
    value: series.values?.[hoverIndex],
  })).sort((a, b) => Number(b.value) - Number(a.value));
  const hoverRatio = hoverIndex == null ? 0 : x(hoverIndex) / CHART_WIDTH;

  return (
    <div className={styles.chartArea}>
      <svg
        className={styles.chartSvg}
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label="全球主要指数归一化涨幅走势对比"
        onPointerMove={handlePointer}
        onPointerDown={handlePointer}
        onPointerLeave={() => setHoverIndex(null)}
      >
        {ticks.map((tick) => (
          <g key={tick.y}>
            <line x1={CHART_PAD.left} x2={CHART_WIDTH - CHART_PAD.right} y1={tick.y} y2={tick.y} className={styles.gridLine} />
            <text x={CHART_PAD.left - 9} y={tick.y + 3.5} textAnchor="end" className={styles.axisText}>
              {formatPct(tick.value, 1)}
            </text>
          </g>
        ))}
        {yMin <= 0 && yMax >= 0 && (
          <line x1={CHART_PAD.left} x2={CHART_WIDTH - CHART_PAD.right} y1={y(0)} y2={y(0)} className={styles.zeroLine} />
        )}
        {xIndexes.map((index, order) => (
          <text
            key={`${index}-${order}`}
            x={x(index)}
            y={CHART_HEIGHT - 13}
            textAnchor={order === 0 ? 'start' : order === xIndexes.length - 1 ? 'end' : 'middle'}
            className={styles.axisText}
          >
            {dates[index]}
          </text>
        ))}
        {visibleSeries.map((series) => {
          const highlighted = activeId === series.id;
          const muted = activeId && activeId !== series.id;
          return (
            <path
              key={series.id}
              d={pathFor(series.values || [])}
              fill="none"
              stroke={series.color}
              strokeWidth={highlighted ? 3.1 : 1.8}
              strokeLinejoin="round"
              strokeLinecap="round"
              opacity={muted ? 0.25 : highlighted ? 1 : 0.86}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
        {visibleSeries.map((series) => (
          <circle
            key={`end-${series.id}`}
            cx={x(n - 1)}
            cy={y(series.values?.[n - 1] ?? 0)}
            r={activeId === series.id ? 4 : 2.6}
            fill={series.color}
            stroke="var(--bg-card)"
            strokeWidth="1.5"
            opacity={activeId && activeId !== series.id ? 0.25 : 1}
          />
        ))}
        {hoverIndex != null && (
          <g pointerEvents="none">
            <line
              x1={x(hoverIndex)}
              x2={x(hoverIndex)}
              y1={CHART_PAD.top}
              y2={CHART_PAD.top + plotH}
              className={styles.hoverLine}
            />
            {visibleSeries.map((series) => (
              <circle
                key={`hover-${series.id}`}
                cx={x(hoverIndex)}
                cy={y(series.values?.[hoverIndex] ?? 0)}
                r="3.3"
                fill={series.color}
                stroke="var(--bg-card)"
                strokeWidth="1.5"
              />
            ))}
          </g>
        )}
      </svg>

      {hoverIndex != null && (
        <div
          className={`${styles.tooltip} ${hoverRatio > 0.62 ? styles.tooltipLeft : ''}`}
          style={{ left: `${clamp(hoverRatio * 100, 2, 98)}%` }}
        >
          <div className={styles.tooltipHead}>
            <strong>{dates[hoverIndex]}</strong>
            <span>区间涨幅</span>
          </div>
          <div className={styles.tooltipList}>
            {hoverValues.map((item) => (
              <div className={styles.tooltipRow} key={item.id}>
                <i style={{ background: item.color }} />
                <span>{item.shortName || item.name}</span>
                <b className={toneClass(item.value)}>{formatPct(item.value, 2)}</b>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function GlobalIndicesCompare() {
  const [range, setRange] = useState(DEFAULT_GLOBAL_RANGE);
  const [customStart, setCustomStart] = useState(DEFAULT_CUSTOM_START);
  const [customEnd, setCustomEnd] = useState(() => shanghaiDateString());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [hiddenIds, setHiddenIds] = useState(() => new Set());
  const requestIdRef = useRef(0);

  const load = useCallback(async ({ rangeId, startDate = '', endDate = '', force = false }) => {
    const key = rangeKey(rangeId, startDate, endDate);
    if (!force) {
      const cached = readJsonCache(CACHE_SCOPE, key);
      if (cached?.value?.ok && cached.value.schemaVersion === SCHEMA_VERSION) {
        setData(cached.value);
        setLoading(false);
        setError('');
        return cached.value;
      }
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/global-indices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          range: rangeId,
          startDate,
          endDate,
          force,
        }),
      });
      const next = await readApiResponse(response);
      if (!response.ok || next.error) throw new Error(next.error || '全球指数对比加载失败');
      if (requestIdRef.current !== requestId) return null;
      setData(next);
      writeJsonCache(CACHE_SCOPE, key, next, Math.min(marketAwareTtlMs(), 30 * 60 * 1000));
      return next;
    } catch (err) {
      if (requestIdRef.current === requestId) setError(String(err?.message || '网络异常，请稍后重试'));
      return null;
    } finally {
      if (requestIdRef.current === requestId) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load({ rangeId: DEFAULT_GLOBAL_RANGE });
  }, [load]);

  const today = shanghaiDateString();
  const sortedIndices = useMemo(
    () => [...(data?.indices || [])].sort((a, b) => a.rank - b.rank),
    [data],
  );
  const best = sortedIndices[0];
  const sse = data?.indices?.find((item) => item.id === 'sse');
  const nasdaq = data?.indices?.find((item) => item.id === 'nasdaq');
  const visibleCount = (data?.indices || []).filter((item) => !hiddenIds.has(item.id)).length;

  const changeRange = (nextRange) => {
    setRange(nextRange);
    setError('');
    if (nextRange === 'custom') {
      setCustomStart(data?.range?.startDate || DEFAULT_CUSTOM_START);
      setCustomEnd(data?.asOf || today);
      return;
    }
    load({ rangeId: nextRange });
  };

  const applyCustomRange = () => {
    setError('');
    if (!customStart || !customEnd) {
      setError('请选择自定义开始和结束日期');
      return;
    }
    if (customStart > customEnd) {
      setError('开始日期不能晚于结束日期');
      return;
    }
    if (customEnd > today) {
      setError('结束日期不能晚于今天');
      return;
    }
    load({ rangeId: 'custom', startDate: customStart, endDate: customEnd });
  };

  const refreshCurrent = () => {
    if (range === 'custom') {
      if (!customStart || !customEnd || customStart > customEnd || customEnd > today) {
        applyCustomRange();
        return;
      }
      load({ rangeId: 'custom', startDate: customStart, endDate: customEnd, force: true });
      return;
    }
    load({ rangeId: range, force: true });
  };

  const toggleIndex = (id) => {
    setHiddenIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setActiveId((current) => (current === id ? null : current));
  };

  return (
    <section className={`${styles.panel} ${loading && data ? styles.refreshing : ''}`} aria-label="全球主要指数涨幅对比" aria-busy={loading}>
      <div className={styles.head}>
        <div className={styles.titleBlock}>
          <span className={styles.kicker}><ChartNoAxesCombined size={14} /> GLOBAL MARKET</span>
          <h3>全球主要指数涨幅对比</h3>
          <p>选择同一时间区间，对比上证指数、恒生指数、纳斯达克、日经225与欧美主要市场的累计涨跌幅。</p>
        </div>
        <div className={styles.controls}>
          <div className={styles.presets} role="group" aria-label="全球指数对比时间范围">
            {GLOBAL_INDEX_RANGES.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`${styles.preset} ${range === option.id ? styles.presetActive : ''}`}
                onClick={() => changeRange(option.id)}
                aria-pressed={range === option.id}
              >
                {option.label}
              </button>
            ))}
          </div>
          <button type="button" className={styles.refresh} onClick={refreshCurrent} aria-label="刷新全球指数行情" title="刷新全球指数行情">
            <RefreshCw size={14} className={loading ? styles.spin : ''} />
          </button>
        </div>
      </div>

      {range === 'custom' && (
        <div className={styles.customRow}>
          <span>自定义区间</span>
          <input
            type="date"
            value={customStart}
            min="2000-01-01"
            max={customEnd || today}
            onChange={(event) => setCustomStart(event.target.value)}
            aria-label="全球指数对比开始日期"
          />
          <em>至</em>
          <input
            type="date"
            value={customEnd}
            min={customStart || '2000-01-01'}
            max={today}
            onChange={(event) => setCustomEnd(event.target.value)}
            aria-label="全球指数对比结束日期"
          />
          <button type="button" onClick={applyCustomRange} disabled={loading}>应用日期</button>
        </div>
      )}

      {error && (
        <div className={styles.errorBanner} role="alert">
          <Info size={15} />
          <span>{error}</span>
          <button type="button" onClick={refreshCurrent}>重试</button>
        </div>
      )}

      {loading && !data ? (
        <div className={styles.loadingBox}>
          <LoaderCircle size={22} className={styles.spin} />
          <strong>正在拉取全球主要指数日线…</strong>
          <span>首次加载会并行读取 11 个指数的历史行情</span>
        </div>
      ) : data ? (
        <>
          <div className={styles.summaryGrid}>
            <div className={styles.summaryCard}>
              <span>区间领涨</span>
              <strong>{best?.name || '—'}</strong>
              <b className={toneClass(best?.returnPct)}>{formatPct(best?.returnPct)}</b>
            </div>
            <div className={styles.summaryCard}>
              <span>上证指数</span>
              <strong className={toneClass(sse?.returnPct)}>{formatPct(sse?.returnPct)}</strong>
              <small>{sse ? `${sse.baseDate} → ${sse.endDate}` : '—'}</small>
            </div>
            <div className={styles.summaryCard}>
              <span>纳斯达克</span>
              <strong className={toneClass(nasdaq?.returnPct)}>{formatPct(nasdaq?.returnPct)}</strong>
              <small>{nasdaq ? `${nasdaq.baseDate} → ${nasdaq.endDate}` : '—'}</small>
            </div>
            <div className={styles.summaryCard}>
              <span>覆盖样本</span>
              <strong>{data.indices.length} 个主要指数</strong>
              <small>{data.range?.startDate} → {data.asOf || data.range?.endDate}</small>
            </div>
          </div>

          <div className={styles.chartLayout}>
            <div className={styles.chartCard}>
              <div className={styles.chartHead}>
                <div>
                  <strong>归一化走势</strong>
                  <small>{data.range?.label} · {data.range?.startDate} → {data.asOf || data.range?.endDate}</small>
                </div>
                <span>{visibleCount}/{data.indices.length} 条走势线</span>
              </div>
              <GlobalComparisonChart chart={data.chart} hiddenIds={hiddenIds} activeId={activeId} />
            </div>

            <aside className={styles.rankCard} aria-label="区间涨幅排行">
              <div className={styles.rankHead}>
                <strong>区间涨幅排行</strong>
                <small>点击指数切换走势线</small>
              </div>
              <div className={styles.rankList}>
                {sortedIndices.map((item) => {
                  const hidden = hiddenIds.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`${styles.rankRow} ${hidden ? styles.rankMuted : ''} ${activeId === item.id ? styles.rankActive : ''}`}
                      onClick={() => toggleIndex(item.id)}
                      onMouseEnter={() => setActiveId(item.id)}
                      onMouseLeave={() => setActiveId((current) => (current === item.id ? null : current))}
                      onFocus={() => setActiveId(item.id)}
                      onBlur={() => setActiveId((current) => (current === item.id ? null : current))}
                      aria-pressed={!hidden}
                      title={`${item.name}：${formatPct(item.returnPct)}（点击${hidden ? '显示' : '隐藏'}走势线）`}
                    >
                      <span className={styles.rankNo}>{String(item.rank).padStart(2, '0')}</span>
                      <i className={styles.rankDot} style={{ background: item.color }} />
                      <span className={styles.rankMain}>
                        <strong>{item.name}</strong>
                        <small>{item.region} · 基准 {item.baseDate}</small>
                      </span>
                      <b className={`${styles.rankValue} ${toneClass(item.returnPct)}`}>{formatPct(item.returnPct)}</b>
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>

          {data.unavailable?.length > 0 && (
            <div className={styles.partialWarning}>
              <Info size={13} />
              <span>本期暂缺行情：{data.unavailable.map((item) => item.name).join('、')}</span>
            </div>
          )}

          <p className={styles.note}>
            <Info size={13} />
            <span>
              {data.dataQuality?.notes?.[0]} {data.dataQuality?.notes?.[2]}
              {data.dataQuality?.sources?.length ? ` 数据源：${data.dataQuality.sources.join(' / ')}。` : ''}
            </span>
          </p>
        </>
      ) : null}
    </section>
  );
}
