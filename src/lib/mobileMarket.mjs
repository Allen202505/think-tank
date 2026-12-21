// Only public aggregate fields belong on the home screen.
export function fishSnapshot(result) {
  const day = result?.short?.today;
  const score = result?.temperature?.today;
  if (!day?.date || !Number.isFinite(day.ret) || !Number.isFinite(score) || score < 0 || score > 100) return null;
  return { date: day.date, change: day.ret, up: day.up, down: day.down, score };
}

export function dewaterSnapshot(report) {
  const point = report?.current?.dewater?.sameDivisorLevel;
  const date = report?.asOf || report?.range?.endDate;
  const series = report?.current?.chart?.dewater;
  if (!date || !Number.isFinite(point) || !Number.isFinite(report?.official?.level)) return null;
  return {
    date, point, official: report.official.level,
    removed: report.meta?.selectionLabels?.join('、') || '所选成分',
    line: sparkline(series),
  };
}

export function sparkline(values) {
  if (!Array.isArray(values) || values.length < 2 || !values.every(Number.isFinite)) return '';
  const max = Math.max(...values);
  const span = max - Math.min(...values);
  return values.map((value, i) => {
    const x = 160 * i / (values.length - 1);
    const y = span ? 3 + 36 * (max - value) / span : 21;
    return x.toFixed(1) + ',' + y.toFixed(1);
  }).join(' ');
}

export function marketQuestion(index, fish) {
  if (index) {
    const gap = Number((index.official - index.point).toFixed(2));
    if (gap > 0 && index.removed.length <= 6) return '剔除' + index.removed + '，上证为何少' + gap + '点？';
    return '上证脱水后为' + index.point.toFixed(2) + '点，怎么看？';
  }
  return fish ? '鱼池温度' + fish.score + '分，反映了什么？' : '';
}
