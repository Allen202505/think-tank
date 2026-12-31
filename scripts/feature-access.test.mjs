import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  FEATURE_KEYS,
  getWhitelistEnvKey,
  isEmailWhitelisted,
  normalizeEmail,
  parseWhitelistEmails,
} from '../src/lib/featureAccessPolicy.mjs';
import { MASTER_POOL_LEVELS } from '../src/lib/masterPoolLevels.server.mjs';
import { canAccessPresetPoolForRequest, getFeatureAccessMapForRequest, getPoolLevelsForRequest } from '../src/lib/featureAccess.js';
import { getMasterLeagueInternalHeaders, isMasterLeagueInternalRequest } from '../src/lib/masterLeagueInternalAuth.mjs';

test('功能白名单：默认只允许 zhh0551@gmail.com，四个功能都支持环境变量与数据库补充', () => {
  const features = [FEATURE_KEYS.POOL_LEVELS, FEATURE_KEYS.POOL_CAMBIAN, FEATURE_KEYS.ZEN_SHORT, FEATURE_KEYS.MASTER_LEAGUE];
  assert.deepEqual(
    features.map(getWhitelistEnvKey),
    [
      'FEATURE_WHITELIST_POOL_LEVELS',
      'FEATURE_WHITELIST_POOL_CAMBIAN',
      'FEATURE_WHITELIST_ZEN_SHORT',
      'FEATURE_WHITELIST_MASTER_LEAGUE',
    ],
  );
  for (const feature of features) {
    assert.equal(isEmailWhitelisted('zhh0551@gmail.com', feature), true, feature);
    assert.equal(isEmailWhitelisted('ZHH0551@GMAIL.COM', feature), true, feature);
    assert.equal(isEmailWhitelisted('other@example.com', feature), false, feature);
    assert.equal(isEmailWhitelisted('', feature), false, feature);
    assert.equal(
      isEmailWhitelisted('env@example.com', feature, { envValue: 'env@example.com, second@example.com' }),
      true,
      feature,
    );
    assert.equal(
      isEmailWhitelisted('db@example.com', feature, { dbEmails: ['DB@example.com'] }),
      true,
      feature,
    );
  }
  assert.deepEqual(parseWhitelistEmails('a@example.com, B@Example.com\nc@example.com'), [
    'a@example.com',
    'b@example.com',
    'c@example.com',
  ]);
  assert.equal(normalizeEmail('  Test@Example.COM '), 'test@example.com');
});

test('寒武纪的鳄鱼选股池可见性：匿名/非白名单拒绝，白名单登录账号允许，其他预置池不受影响', async () => {
  const req = new Request('http://localhost/api/pools', { method: 'POST' });
  assert.equal(await canAccessPresetPoolForRequest(req, 'pool_cambrian', { resolveUser: async () => null }), false);
  assert.equal(
    await canAccessPresetPoolForRequest(req, 'pool_cambrian', { resolveUser: async () => ({ id: 'other', email: 'other@example.com' }) }),
    false,
  );
  assert.equal(
    await canAccessPresetPoolForRequest(req, 'pool_cambrian', { resolveUser: async () => ({ id: 'owner', email: 'zhh0551@gmail.com' }) }),
    true,
  );
  assert.equal(await canAccessPresetPoolForRequest(req, 'pool_buffett', { resolveUser: async () => null }), true);
});

test('选股池四档价位：服务端有数据，客户端数据文件不含 levels/tp1', async () => {
  assert.equal(Object.keys(MASTER_POOL_LEVELS.pool_cambrian || {}).length, 66);
  assert.deepEqual(MASTER_POOL_LEVELS.pool_cambrian['000554'], { entry: 6.5, heavy: 6, tp1: 20, tp2: 20 });
  const clientData = await fs.readFile(path.join(process.cwd(), 'src/data/masterPools.js'), 'utf8');
  assert.doesNotMatch(clientData, /levels\s*:/);
  assert.doesNotMatch(clientData, /\btp1\b|\btp2\b/);
  assert.match(clientData, /id: 'pool_cambrian'/);
});

test('选股池 API 只通过服务端 helper 附带白名单价位，匿名请求拿不到', async () => {
  const routeSource = await fs.readFile(path.join(process.cwd(), 'src/app/api/pools/route.js'), 'utf8');
  assert.match(routeSource, /getPoolLevelsForRequest\(request, poolId\)/);
  assert.match(routeSource, /\.\.\.\(poolLevels \? \{ levels: poolLevels \} : \{\}\)/);
  assert.doesNotMatch(routeSource, /masterPools.*levels/);

  const zenSource = await fs.readFile(path.join(process.cwd(), 'src/app/api/zen/route.js'), 'utf8');
  assert.match(zenSource, /FEATURE_KEYS\.ZEN_SHORT/);
  const leagueSource = await fs.readFile(path.join(process.cwd(), 'src/app/api/master-league/route.js'), 'utf8');
  assert.match(leagueSource, /FEATURE_KEYS\.MASTER_LEAGUE/);

  const anonymous = await getPoolLevelsForRequest(
    new Request('http://localhost/api/pools', { method: 'POST', headers: { 'Content-Type': 'application/json' } }),
    'pool_cambrian',
  );
  assert.equal(anonymous, null);

  const allowed = await getPoolLevelsForRequest(
    new Request('http://localhost/api/pools', { method: 'POST' }),
    'pool_cambrian',
    { resolveUser: async () => ({ id: 'whitelisted-user', email: 'zhh0551@gmail.com' }) },
  );
  assert.equal(allowed['000554'].entry, 6.5);
  assert.equal(allowed['000554'].tp1, 20);

  const nonWhitelisted = await getPoolLevelsForRequest(
    new Request('http://localhost/api/pools', { method: 'POST' }),
    'pool_cambrian',
    { resolveUser: async () => ({ id: 'other-user', email: 'other@example.com' }) },
  );
  assert.equal(nonWhitelisted, null);
  const wrongPool = await getPoolLevelsForRequest(
    new Request('http://localhost/api/pools', { method: 'POST' }),
    'pool_buffett',
  );
  assert.equal(wrongPool, null);
});

test('功能访问 map：只返回布尔值；四个白名单功能默认跟随 zhh0551@gmail.com', async () => {
  const req = new Request('http://localhost/api/features/access');
  const allowed = await getFeatureAccessMapForRequest(req, {
    resolveUser: async () => ({ id: 'owner', email: 'zhh0551@gmail.com' }),
  });
  assert.equal(allowed.authenticated, true);
  assert.equal(allowed.features.pool_levels, true);
  assert.equal(allowed.features.pool_cambrian, true);
  assert.equal(allowed.features.zen_short, true);
  assert.equal(allowed.features.master_league, true);
  assert.equal(JSON.stringify(allowed).includes('zhh0551@gmail.com'), false);

  const denied = await getFeatureAccessMapForRequest(req, {
    resolveUser: async () => ({ id: 'other', email: 'other@example.com' }),
  });
  assert.equal(denied.authenticated, true);
  assert.deepEqual(denied.features, { pool_levels: false, pool_cambrian: false, zen_short: false, master_league: false });

  const anonymous = await getFeatureAccessMapForRequest(req, { resolveUser: async () => null });
  assert.equal(anonymous.authenticated, false);
  assert.deepEqual(anonymous.features, { pool_levels: false, pool_cambrian: false, zen_short: false, master_league: false });
});

test('选股池可见性接入：列表按白名单过滤，/api/pools 与 suggest 拒绝隐藏池的白名单外请求', async () => {
  const poolsSource = await fs.readFile(path.join(process.cwd(), 'src/components/StockPools.js'), 'utf8');
  assert.match(poolsSource, /filterVisiblePresetPools\(PRESET_POOLS, \{ canSeeCambrian/);
  assert.match(poolsSource, /featureAccess\.pool_cambrian/);
  const marketsSource = await fs.readFile(path.join(process.cwd(), 'src/components/MobileMarkets.js'), 'utf8');
  assert.match(marketsSource, /featureAccessReady && canSeeCambrian/);
  const routeSource = await fs.readFile(path.join(process.cwd(), 'src/app/api/pools/route.js'), 'utf8');
  assert.match(routeSource, /canAccessPresetPoolForRequest\(request, poolId\)/);
  const suggestSource = await fs.readFile(path.join(process.cwd(), 'src/app/api/pools/suggest/route.js'), 'utf8');
  assert.match(suggestSource, /canAccessPresetPoolForRequest\(request, preset\.id\)/);
});

test('大师联赛内部任务凭据：生产要求 CRON_SECRET，本地使用 local 头', () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousCronSecret = process.env.CRON_SECRET;
  try {
    delete process.env.CRON_SECRET;
    process.env.NODE_ENV = 'development';
    const localHeaders = getMasterLeagueInternalHeaders();
    assert.deepEqual(localHeaders, { 'x-master-league-internal': 'local' });
    assert.equal(isMasterLeagueInternalRequest(new Request('http://localhost', { headers: localHeaders })), true);
    assert.equal(isMasterLeagueInternalRequest(new Request('http://localhost')), false);

    process.env.NODE_ENV = 'production';
    process.env.CRON_SECRET = 'cron-secret-test';
    const prodHeaders = getMasterLeagueInternalHeaders();
    assert.deepEqual(prodHeaders, { 'x-master-league-internal': 'cron-secret-test' });
    assert.equal(isMasterLeagueInternalRequest(new Request('http://localhost', { headers: prodHeaders })), true);
    assert.equal(isMasterLeagueInternalRequest(new Request('http://localhost', { headers: { 'x-master-league-internal': 'wrong' } })), false);
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previousCronSecret;
  }
});
