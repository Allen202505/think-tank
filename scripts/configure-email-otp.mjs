// Run locally with node --env-file=.env.local scripts/configure-email-otp.mjs [--apply].
// Management credentials are never needed by the running website.
import { readFile } from 'node:fs/promises';

const env = process.env;
const ref = env.NEXT_PUBLIC_SUPABASE_URL?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/)?.[1];
if (!ref) throw new Error('请配置 Supabase 项目 URL。');
const endpoint = 'https://api.supabase.com/v1/projects/' + ref + '/config/auth';
const token = env.SUPABASE_ACCESS_TOKEN;
const apply = process.argv.includes('--apply');
const smtpKeys = ['SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASS','SMTP_FROM'];
const missing = smtpKeys.filter(key => !env[key]);
const email = await readFile(new URL('../supabase/email-otp.html', import.meta.url), 'utf8');
if (!email.includes('{{ .Token }}')) throw new Error('模板缺少验证码。');
// Older password sign-up pages still prompt the user to follow a confirmation link.
const signupEmail = email.replace('    <p style="font-size:13px', [
  '    <p>若你使用密码注册且页面没有验证码输入框，请<a href="{{ .ConfirmationURL }}">确认邮箱</a>，再回到网站登录。</p>',
  '    <p style="font-size:13px',
].join('\n'));
if (!signupEmail.includes('{{ .ConfirmationURL }}')) throw new Error('注册模板缺少确认链接。');

async function config(body) {
  const response = await fetch(endpoint, {
    method: body ? 'PATCH' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000), redirect: 'error',
  });
  if (!response.ok) throw new Error('管理接口返回 ' + response.status + '，请核对项目权限和参数。');
  return response.json();
}

if (!token) {
  console.error('缺少 SUPABASE_ACCESS_TOKEN，未修改远程配置。');
  if (missing.length) console.error('如未配置 SMTP，还需要 ' + missing.join('、'));
  process.exitCode = 1;
} else {
  let current = await config();
  if (apply) {
    if (missing.length > 0 && (missing.length !== smtpKeys.length || !current.smtp_host || !current.smtp_admin_email)) {
      throw new Error('自定义 SMTP 未完整配置，未修改远程设置。缺少 ' + missing.join('、'));
    }
    const patch = {
      mailer_autoconfirm: false, mailer_otp_length: 6, mailer_otp_exp: 600,
      mailer_subjects_confirmation: '大师吵股 · 注册验证码', mailer_templates_confirmation_content: signupEmail,
      mailer_subjects_magic_link: '大师吵股 · 登录验证码', mailer_templates_magic_link_content: email,
      smtp_max_frequency: 60,
    };
    if (!missing.length) {
      if (!/^\d{1,5}$/.test(env.SMTP_PORT) || !env.SMTP_FROM.includes('@')) throw new Error('核对 SMTP 端口和发件邮箱。');
      Object.assign(patch, {
        smtp_host: env.SMTP_HOST, smtp_port: env.SMTP_PORT, smtp_user: env.SMTP_USER, smtp_pass: env.SMTP_PASS,
        smtp_admin_email: env.SMTP_FROM, smtp_sender_name: '大师吵股',
      });
    }
    if (current.rate_limit_email_sent === 2) patch.rate_limit_email_sent = 30;
    await config(patch);
    current = await config();
  }
  const checks = {
    '邮箱确认': current.mailer_autoconfirm === false,
    '自定义发信': Boolean(current.smtp_host && current.smtp_admin_email),
    '六位验证码': current.mailer_otp_length === 6,
    '十分钟过期': current.mailer_otp_exp === 600,
    '重发间隔 60 秒': Number(current.smtp_max_frequency) === 60,
    '注册模板': current.mailer_templates_confirmation_content?.includes('{{ .Token }}'),
    '登录模板': current.mailer_templates_magic_link_content?.includes('{{ .Token }}'),
  };
  for (const [label, ok] of Object.entries(checks)) console.log(label, ok ? '已配置' : '待配置');
  if (!Object.values(checks).every(Boolean)) process.exitCode = 1;
}
