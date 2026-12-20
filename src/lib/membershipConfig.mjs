// 服务端会员开关与存储模式读取；前端通过根布局注入布尔值，不直接读进程环境。
import { parseComplianceFlag } from './compliancePolicy.mjs';
import { isComplianceModeEnabled } from './complianceMode.js';

export function isMembershipEnabled() {
  const raw = process.env.MEMBERSHIP_ENABLED;
  if (raw === undefined || raw === '') return isComplianceModeEnabled();
  return parseComplianceFlag(raw);
}

export function isMembershipTestMode() {
  if (!isMembershipEnabled()) return false;
  return parseComplianceFlag(process.env.MEMBERSHIP_TEST_MODE);
}

export function getMembershipStoreMode() {
  const raw = String(process.env.MEMBERSHIP_STORE || '').trim().toLowerCase();
  if (raw === 'local' || raw === 'supabase') return raw;
  if (isMembershipTestMode()) return 'local';
  return 'supabase';
}

export function getPaymentNotifyBaseUrl() {
  return String(
    process.env.MEMBERSHIP_NOTIFY_BASE_URL
    || process.env.NEXT_PUBLIC_SITE_URL
    || '',
  ).replace(/\/+$/, '');
}

export function getMembershipNotifyBaseUrl() {
  return getPaymentNotifyBaseUrl();
}
