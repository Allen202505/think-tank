// 服务端任务访问大师联赛数据时的内部凭据。
// 浏览器用户不会带 x-master-league-internal；生产使用 CRON_SECRET，本地开发使用 local。
const INTERNAL_HEADER = 'x-master-league-internal';

function internalSecret() {
  return String(process.env.CRON_SECRET || process.env.MASTER_LEAGUE_INTERNAL_TOKEN || '').trim();
}

export function getMasterLeagueInternalHeaders() {
  const secret = internalSecret();
  if (secret) return { [INTERNAL_HEADER]: secret };
  if (process.env.NODE_ENV !== 'production') return { [INTERNAL_HEADER]: 'local' };
  return {};
}

export function isMasterLeagueInternalRequest(request) {
  const secret = internalSecret();
  const header = String(request?.headers?.get?.(INTERNAL_HEADER) || '');
  if (secret) return header === secret;
  return process.env.NODE_ENV !== 'production' && header === 'local';
}
