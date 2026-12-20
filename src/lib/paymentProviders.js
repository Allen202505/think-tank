// 微信支付 v3 Native 与支付宝当面付（预下单）的轻量实现。
// 不依赖额外 SDK，使用 Node crypto 完成 RSA 签名、验签与 AES-256-GCM 解密。
import crypto from 'node:crypto';

function normalizePem(raw, type = 'PRIVATE KEY') {
  let value = String(raw || '').trim();
  if (!value) return '';
  if (value.includes('\\n')) value = value.replace(/\\n/g, '\n');
  if (value.includes('BEGIN')) return value;
  // 支持把整段 PEM 做 base64 后放进环境变量
  if (/^[A-Za-z0-9+/=\s]+$/.test(value) && value.replace(/\s+/g, '').length > 100) {
    try {
      const decoded = Buffer.from(value.replace(/\s+/g, ''), 'base64').toString('utf8');
      if (decoded.includes('BEGIN')) return decoded;
    } catch { /* ignore */ }
  }
  const body = value.replace(/\s+/g, '').match(/.{1,64}/g)?.join('\n') || value;
  return `-----BEGIN ${type}-----\n${body}\n-----END ${type}-----`;
}

function signRsaSha256(message, privateKey) {
  return crypto.sign('RSA-SHA256', Buffer.from(message), privateKey).toString('base64');
}

function verifyRsaSha256(message, signature, publicKey) {
  try {
    return crypto.verify('RSA-SHA256', Buffer.from(message), publicKey, Buffer.from(String(signature || ''), 'base64'));
  } catch {
    return false;
  }
}

function assertEnv(names) {
  const missing = names.filter((name) => !String(process.env[name] || '').trim());
  if (missing.length) throw new Error(`支付配置缺失：${missing.join(', ')}`);
}

// ───────────────────────── 微信支付 v3 Native ─────────────────────────

export function wechatPayConfigured() {
  return Boolean(
    process.env.WECHAT_PAY_APP_ID
    && process.env.WECHAT_PAY_MCH_ID
    && process.env.WECHAT_PAY_SERIAL_NO
    && process.env.WECHAT_PAY_API_V3_KEY
    && process.env.WECHAT_PAY_PRIVATE_KEY,
  );
}

export async function createWeChatNativeOrder({ outTradeNo, description, amountCents, notifyUrl }) {
  assertEnv(['WECHAT_PAY_APP_ID', 'WECHAT_PAY_MCH_ID', 'WECHAT_PAY_SERIAL_NO', 'WECHAT_PAY_PRIVATE_KEY']);
  const appId = process.env.WECHAT_PAY_APP_ID;
  const mchId = process.env.WECHAT_PAY_MCH_ID;
  const serialNo = process.env.WECHAT_PAY_SERIAL_NO;
  const privateKey = normalizePem(process.env.WECHAT_PAY_PRIVATE_KEY, 'PRIVATE KEY');
  const urlPath = '/v3/pay/transactions/native';
  const payload = {
    appid: appId,
    mchid: mchId,
    description: String(description || '研究会员').slice(0, 120),
    out_trade_no: outTradeNo,
    notify_url: notifyUrl,
    amount: { total: Number(amountCents), currency: 'CNY' },
  };
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = crypto.randomBytes(16).toString('hex');
  const message = `POST\n${urlPath}\n${timestamp}\n${nonce}\n${body}\n`;
  const signature = signRsaSha256(message, privateKey);
  const authorization = `WECHATPAY2-SHA256-RSA2048 mchid="${mchId}",nonce_str="${nonce}",timestamp="${timestamp}",serial_no="${serialNo}",signature="${signature}"`;

  const res = await fetch(`https://api.mch.weixin.qq.com${urlPath}`, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'think-tank-membership/1.0',
    },
    body,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const msg = data?.message || text || `微信支付下单失败（HTTP ${res.status}）`;
    throw new Error(`微信支付下单失败：${String(msg).slice(0, 200)}`);
  }
  if (!data?.code_url) throw new Error('微信支付未返回二维码链接');
  return { codeUrl: data.code_url, raw: data };
}

export function verifyWeChatNotify({ headers, rawBody }) {
  const timestamp = String(headers.get('wechatpay-timestamp') || '');
  const nonce = String(headers.get('wechatpay-nonce') || '');
  const signature = String(headers.get('wechatpay-signature') || '');
  const platformCert = normalizePem(
    process.env.WECHAT_PAY_PLATFORM_CERT || process.env.WECHAT_PAY_PLATFORM_PUBLIC_KEY,
    'CERTIFICATE',
  );
  if (!platformCert) throw new Error('微信支付回调验签未配置（WECHAT_PAY_PLATFORM_CERT）');
  if (!timestamp || !nonce || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const message = `${timestamp}\n${nonce}\n${rawBody}\n`;
  return verifyRsaSha256(message, signature, platformCert);
}

export function decryptWeChatResource(resource) {
  const apiV3Key = String(process.env.WECHAT_PAY_API_V3_KEY || '');
  if (Buffer.byteLength(apiV3Key, 'utf8') !== 32) throw new Error('WECHAT_PAY_API_V3_KEY 必须是 32 字节');
  const ciphertext = Buffer.from(String(resource?.ciphertext || ''), 'base64');
  if (ciphertext.length <= 16) throw new Error('微信支付回调解密失败');
  const authTag = ciphertext.subarray(ciphertext.length - 16);
  const data = ciphertext.subarray(0, ciphertext.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(apiV3Key, 'utf8'), Buffer.from(String(resource?.nonce || ''), 'utf8'));
  decipher.setAuthTag(authTag);
  decipher.setAAD(Buffer.from(String(resource?.associated_data || ''), 'utf8'));
  const plain = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  return JSON.parse(plain);
}

// ───────────────────────── 支付宝当面付（预下单） ─────────────────────────

export function alipayConfigured() {
  return Boolean(process.env.ALIPAY_APP_ID && process.env.ALIPAY_PRIVATE_KEY && process.env.ALIPAY_PUBLIC_KEY);
}

function alipayTimestamp(d = new Date()) {
  return d.toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }).replace('T', ' ');
}

function signAlipayParams(params, privateKey) {
  const keys = Object.keys(params).filter((k) => k !== 'sign' && k !== 'sign_type' && params[k] !== undefined && params[k] !== null && params[k] !== '').sort();
  const content = keys.map((k) => `${k}=${params[k]}`).join('&');
  return signRsaSha256(content, privateKey);
}

export async function createAlipayPrecreateOrder({ outTradeNo, subject, amountCents, notifyUrl }) {
  assertEnv(['ALIPAY_APP_ID', 'ALIPAY_PRIVATE_KEY']);
  const appId = process.env.ALIPAY_APP_ID;
  const privateKey = normalizePem(process.env.ALIPAY_PRIVATE_KEY, 'PRIVATE KEY');
  const gateway = process.env.ALIPAY_GATEWAY || 'https://openapi.alipay.com/gateway.do';
  const bizContent = JSON.stringify({
    out_trade_no: outTradeNo,
    total_amount: (Number(amountCents) / 100).toFixed(2),
    subject: String(subject || '研究会员').slice(0, 100),
    product_code: 'FACE_TO_FACE_PAYMENT',
  });
  const params = {
    app_id: appId,
    method: 'alipay.trade.precreate',
    format: 'JSON',
    charset: 'utf-8',
    sign_type: 'RSA2',
    timestamp: alipayTimestamp(),
    version: '1.0',
    notify_url: notifyUrl,
    biz_content: bizContent,
  };
  params.sign = signAlipayParams(params, privateKey);
  const res = await fetch(gateway, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8', Accept: 'application/json' },
    body: new URLSearchParams(params),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) throw new Error(`支付宝下单失败（HTTP ${res.status}）`);
  const node = data?.alipay_trade_precreate_response;
  if (!node || node.code !== '10000') {
    throw new Error(`支付宝下单失败：${String(node?.sub_msg || node?.msg || '未知错误').slice(0, 200)}`);
  }
  if (!node.qr_code) throw new Error('支付宝未返回二维码链接');
  return { qrCode: node.qr_code, raw: node };
}

export function verifyAlipayNotify(params) {
  const publicKeyRaw = process.env.ALIPAY_PUBLIC_KEY || '';
  if (!publicKeyRaw) return false;
  const publicKey = normalizePem(publicKeyRaw, 'PUBLIC KEY');
  const sign = String(params?.sign || '');
  if (!sign) return false;
  const filtered = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (k === 'sign' || k === 'sign_type') continue;
    if (v === undefined || v === null || v === '') continue;
    filtered[k] = String(v);
  }
  const keys = Object.keys(filtered).sort();
  const content = keys.map((k) => `${k}=${filtered[k]}`).join('&');
  return verifyRsaSha256(content, sign, publicKey);
}

// 供测试使用：把参数按支付宝规则拼接，便于单元测试签名不漂移。
export function alipaySignContent(params) {
  const filtered = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (k === 'sign' || k === 'sign_type') continue;
    if (v === undefined || v === null || v === '') continue;
    filtered[k] = String(v);
  }
  return Object.keys(filtered).sort().map((k) => `${k}=${filtered[k]}`).join('&');
}
