// Account links contain only the reusable public code. Never include the current page's query.
export function normalizeInviteCode(raw) {
  const code = String(raw || '').trim().toUpperCase();
  return /^[A-F0-9]{8}$/.test(code) ? code : '';
}

export function inviteUrl(origin, raw) {
  const code = normalizeInviteCode(raw);
  return code ? new URL('/?invite=' + code, origin).href : '';
}

export function pendingCode(value, now = Date.now()) {
  if (!value) return '';
  try {
    const { code, expires } = JSON.parse(value);
    return expires > now ? normalizeInviteCode(code) : '';
  } catch { return ''; }
}

// Call only with the user and claims authenticated by Supabase for the same session.
// Historical auto-confirmed addresses and password sessions aren't proof of a new signup.
export function canBindSignup(user, claims, now = Date.now()) {
  const created = Date.parse(user?.created_at);
  const confirmed = Date.parse(user?.email_confirmed_at);
  return Boolean(user?.email && user.id && user.id === claims?.sub
    && confirmed >= created && now >= created && now - created <= 24 * 60 * 60 * 1000
    && claims.amr?.some(entry => entry.method === 'otp'));
}

export function authError(error, step) {
  if (error?.code === 'otp_unavailable') return '邮箱验证码服务尚未启用。已有账号可用密码登录。';
  if (error?.status === 429 || error?.code === 'over_email_send_rate_limit') return '操作太频繁，请稍后再试。';
  if (error?.code === 'otp_expired' || (step === 'verify' && error?.status === 403)) {
    return '验证码错误或已过期，请检查最新邮件或重新获取。';
  }
  if (error?.code === 'email_address_invalid') return '请输入有效的邮箱地址。';
  if (step === 'password' && error?.code === 'invalid_credentials') return '邮箱或密码错误，也可以使用验证码登录。';
  if (error?.code === 'email_not_confirmed') return '请使用邮箱验证码完成验证。';
  if (step === 'send') return '验证码暂时无法发送，请稍后再试。已有账号可用密码登录。';
  return '登录暂时未完成，请检查网络后重试。';
}
