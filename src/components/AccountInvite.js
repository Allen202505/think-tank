'use client';

import { useEffect, useState } from 'react';
import { inviteUrl } from '../lib/emailInvite.mjs';
import { membershipAuthHeaders } from '../lib/membershipClient';

export async function readAccountInvite() {
  const response = await fetch('/api/account/invite', { headers: await membershipAuthHeaders(), cache: 'no-store' });
  const data = await response.json();
  if (!response.ok || !data.ok || !data.code) throw new Error('邀请服务暂不可用');
  return { ...data, url: inviteUrl(window.location.origin, data.code) };
}

export default function AccountInvite({ userId }) {
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setData(null);
    setNotice('');
    readAccountInvite().then(value => { if (active) setData(value); })
      .catch(() => { if (active) setData(false); });
    return () => { active = false; };
  }, [userId, retry]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.url);
      setNotice('已复制专属邀请链接');
    } catch { setNotice('请长按上方链接复制'); }
  };
  if (data === false) return <button className="auth-signout" onClick={() => setRetry(n => n + 1)}>邀请链接加载失败，点击重试</button>;
  if (!data) return <p className="auth-tip">正在读取专属邀请链接…</p>;
  return (
    <section className="auth-field">
      <label className="auth-label" htmlFor="account-link">我的邀请码 {data.code} · 已邀请 {data.invited} 人</label>
      <input className="auth-input" id="account-link" readOnly value={data.url} onFocus={e => e.target.select()} />
      <button type="button" className="auth-submit" onClick={copy}>复制专属邀请链接</button>
      <p className="auth-tip" role="status">{notice || '朋友通过链接验证邮箱并注册后，将自动记录邀请关系。'}</p>
    </section>
  );
}
