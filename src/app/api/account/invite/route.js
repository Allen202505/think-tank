import { createClient } from '@supabase/supabase-js';
import { canBindSignup, normalizeInviteCode } from '../../../../lib/emailInvite.mjs';
import { getAccountInvitation, bindAccountInvitation } from '../../../../lib/membershipStore.js';
import { getClientIp, rateLimit, limitResponse } from '../../../../lib/rateLimit.js';
import { isMembershipTestMode } from '../../../../lib/membershipConfig.mjs';
import { isComplianceModeEnabled } from '../../../../lib/complianceMode.js';

export const runtime = 'nodejs';
const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
const failure = (code, status) => reply({ ok: false, code }, status);

async function handle(request) {
  if (isComplianceModeEnabled() || isMembershipTestMode()) return failure('DISABLED', 403);
  const binding = request.method === 'POST';
  const limit = rateLimit('referral:' + request.method + ':' + getClientIp(request), {
    limit: binding ? 12 : 90, windowMs: 60000,
  });
  if (!limit.ok) return limitResponse(limit.retryAfter);
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return failure('LOGIN_REQUIRED', 401);
  try {
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error } = await sb.auth.getUser(token);
    if (error || !user?.email) return failure('LOGIN_REQUIRED', 401);
    if (!binding) {
      const account = await getAccountInvitation(user);
      return account.ok ? reply(account) : failure('UNAVAILABLE', 503);
    }
    const code = normalizeInviteCode((await request.json().catch(() => null))?.code);
    if (!code) return failure('INVALID_CODE', 400);
    const { data, error: claimError } = await sb.auth.getClaims(token);
    if (claimError) return failure('LOGIN_REQUIRED', 401);
    if (!canBindSignup(user, data?.claims)) return failure('NOT_NEW', 403);
    const result = await bindAccountInvitation(user, code);
    if (result.ok) return reply({ ok: true, status: 'pending' });
    if (['ALREADY_REFERRED', 'SELF_INVITE', 'INVALID_CODE'].includes(result.code)) return failure(result.code, 400);
    return failure('UNAVAILABLE', 503);
  } catch {
    return failure('UNAVAILABLE', 503);
  }
}

export const GET = handle;
export const POST = handle;
