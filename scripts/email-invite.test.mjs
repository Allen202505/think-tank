import test from 'node:test';
import assert from 'node:assert/strict';
import { canBindSignup, normalizeInviteCode, pendingCode, inviteUrl, authError } from '../src/lib/emailInvite.mjs';

test('专属链接仅带合法账号邀请码，丢弃原页数据', () => {
  assert.equal(inviteUrl('https://example.org/?tab=ask&q=test#draft', ' ab12cd34 '), 'https://example.org/?invite=AB12CD34');
  for (const bad of ['invalid', '00AAAA00&x=', '00000', '00ABCDEF0', null]) assert.equal(normalizeInviteCode(bad), '');
});

test('邀请来源过期、损坏或来自旧版无期限缓存时失效', () => {
  const record = JSON.stringify({ code: 'ABCDEF12', expires: 999 });
  assert.equal(pendingCode(record, 998), 'ABCDEF12');
  assert.equal(pendingCode(record, 999), '');
  assert.equal(pendingCode('{'), '');
  assert.equal(pendingCode('ABCDEF12'), '');
});

test('仅允许本账号近期注册且经 OTP 验证的会话绑定', () => {
  const now = Date.now();
  const user = { id:'a', email:'a@example.org', created_at:new Date(now - 10000).toISOString(), email_confirmed_at:new Date(now).toISOString() };
  const claims = { sub:'a', amr:[{ method:'otp' }] };
  assert.ok(canBindSignup(user, claims, now));
  assert.equal(canBindSignup(user, claims, now + 86400000), false);
  assert.equal(canBindSignup(user, { ...claims, sub:'b' }, now), false);
  assert.equal(canBindSignup(user, { ...claims, amr:[{ method:'password' }] }, now), false);
  assert.equal(canBindSignup({ ...user, email_confirmed_at:null }, claims, now), false);
  assert.equal(canBindSignup(user, null, now), false);
});

test('验证码错误、冷却和服务错误提示不回显底层内容', () => {
  assert.match(authError({status:429}, 'send'), /频繁/);
  assert.match(authError({code:'otp_expired'}, 'verify'), /过期/);
  assert.doesNotMatch(authError({message:'sensitive-debug'},'send'), /sensitive/);
});

test('账号邀请接口校验会话、复用邀请码、拒绝自邀和重复绑定', async t => {
  const { GET, POST } = await import('../src/app/api/account/invite/route.js');
  const original = { ...process.env };
  t.after(() => { process.env = original; });
  Object.assign(process.env, {
    COMPLIANCE_MODE: '0', MEMBERSHIP_TEST_MODE: '0', MEMBERSHIP_ENABLED: '0',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'fixture-anon', SUPABASE_SERVICE_ROLE_KEY: 'fixture-server',
  });
  const time = new Date().toISOString();
  const user = { id: 'guest', email:'guest@example.org', created_at:time, email_confirmed_at:time };
  const account = {user_id:user.id, invite_code:'1234ABCD'};
  let saved;
  const fixture = data => Buffer.from(JSON.stringify(data)).toString('base64url');
  const token = method => [fixture({alg:'HS256'}),fixture({sub:user.id,exp:Date.now()/1000+600,amr:[{method}]}),fixture('fixture')].join('.');
  const req = (code, method='otp') => new Request('http://localhost/api/account/invite', {
    method: code ? 'POST':'GET', headers: method ? { authorization:'Bearer ' + token(method) } : {},
    body: code && JSON.stringify({ code }),
  });
  // Only emulate the provider boundary. Exercise the real route, Supabase client and store.
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === '/auth/v1/user') return Response.json(user);
    if (path.endsWith('/rpc/membership_ensure_account')) return Response.json(account);
    if (path.endsWith('/membership_accounts')) {
      if (request.method === 'PATCH') {
        Object.assign(account, await request.json());
        return new Response(null, {status:204});
      }
      return Response.json([{user_id:url.searchParams.get('invite_code') === 'eq.1234ABCD' ? 'guest' : 'owner'}]);
    }
    if (path.endsWith('/membership_referrals')) {
      if (request.method === 'HEAD') return new Response(null, {headers:{'content-range':'*/0'}});
      saved = await request.json();
      return new Response(null, {status:201});
    }
    throw new Error('unexpected fixture request ' + path);
  });
  assert.equal((await GET(req(null,null))).status,401);
  assert.equal((await GET(req())).status,200);
  assert.equal((await (await GET(req())).json()).code, account.invite_code);
  assert.equal((await POST(req('ABCDEF00','password'))).status,403);
  assert.equal((await (await POST(req('1234ABCD'))).json()).code,'SELF_INVITE');
  assert.equal(saved,undefined);
  assert.equal((await POST(req('ABCDEF00'))).status,200);
  assert.deepEqual(saved,{inviter_user_id:'owner',invitee_user_id:'guest',invite_code:'ABCDEF00',status:'pending'});
  assert.equal((await (await POST(req('ABCDEF00'))).json()).code,'ALREADY_REFERRED');
  process.env.COMPLIANCE_MODE = '1';
  assert.equal((await GET(req())).status,403);
});
