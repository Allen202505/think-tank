'use client';

import { useEffect, useState } from 'react';
import { membershipFetch } from '../lib/membershipClient';
import { useMembership } from './membershipContext';
import styles from './Membership.module.css';

async function requestCode(action, params = {}) {
  const res = await membershipFetch('/api/membership/codes', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...params }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) throw new Error(data?.error || '请求失败，请刷新后核对状态。');
  return data;
}

function Copy({ value, label }) {
  const [text, setText] = useState('');
  useEffect(() => setText(''), [value]);
  return <button type="button" className={styles.secondaryBtn} onClick={async () => {
    try { await navigator.clipboard.writeText(value); setText('已复制'); }
    catch { setText('请长按复制'); }
  }}>{text || label}</button>;
}

function ManualPayment() {
  const { status, testMode, plans } = useMembership();
  const images = status.paymentImages || {};
  const price = (plans.find(plan => plan.id === 'annual')?.priceCents || 9800) / 100;
  const channels = ['wechat', 'alipay'].filter(key => images[key]);
  const [selected, setSelected] = useState('');
  const channel = channels.includes(selected) ? selected : channels[0];
  const [contact, setContact] = useState(false);
  const [failed, setFailed] = useState('');
  const label = key => key === 'wechat' ? '微信' : '支付宝';
  const src = contact ? process.env.NEXT_PUBLIC_QR_CODE_URL || '/my-qr.jpg' : images[channel];
  return <div className={styles.contactBox}>
    {src && (failed === src ? <span role="alert">二维码加载失败，请刷新重试</span> :
      <div className={styles.codeImage}>
        <img key={src} src={src} alt={contact ? '添加会员客服微信' : label(channel) + '收款码'} onError={() => setFailed(src)} />
        {testMode && <span>仅供演示 · 请勿付款</span>}
      </div>)}
    <div>
      {contact ? <>
        <strong>第二步 · 加微信领取兑换码</strong>
        <p className={styles.payNote}>用微信扫描好友二维码，添加后发送付款成功截图，保留金额和付款时间。管理员核实到账后会通过微信发给你兑换码。</p>
        <p className={styles.payNote}>回到本页输入兑换码即可开通。每个码只能使用一次，请勿转发。</p>
        <button type="button" className={styles.secondaryBtn} onClick={() => setContact(false)}>返回付款页</button>
      </> : <>
        <strong>{channel ? '第一步 · 扫码支付 ¥' + price : '暂未开放扫码付款'}</strong>
        <p className={styles.payNote}>{channel && '付款成功后请截图保存。'}加微信发送付款截图，核实到账后领取兑换码，已付款请勿重复支付。</p>
        {channels.length > 1 && <div className={styles.providerRow}>
          {channels.map(key => <button key={key} type="button" aria-pressed={channel === key}
            className={styles.providerBtn + (channel === key ? ' ' + styles.providerBtnActive : '')}
            onClick={() => setSelected(key)}>{label(key)}支付</button>)}
        </div>}
        <button type="button" className={styles.primaryBtn} style={{marginTop: 10}} onClick={() => setContact(true)}>已付款，添加微信领码</button>
      </>}
    </div>
  </div>;
}

export function RedeemMembership() {
  const { user, refreshStatus } = useMembership();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expiry, setExpiry] = useState('');
  async function redeem(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await requestCode('redeem', { code });
      setCode('');
      setExpiry(data.expiresAt);
      await refreshStatus();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  if (expiry) return <div role="status" className={styles.alert + ' ' + styles.alertOk}>
    兑换成功，年度会员有效期至 {new Date(expiry).toLocaleDateString('zh-CN')}。可在「我的订单」查看记录。
  </div>;
  return <>
    <ManualPayment />
    <form className={styles.section} onSubmit={redeem}>
      <label className={styles.sectionTitle} htmlFor="member-code">已有兑换码，直接开通</label>
      <p className={styles.sectionDesc}>将为当前账号 {user?.email} 开通，兑换后无法转移。</p>
      <div className={styles.codeLine}>
        <input id="member-code" className={styles.input} placeholder="粘贴 24 位年度会员兑换码" value={code}
          autoComplete="off" maxLength={60} onChange={e => setCode(e.target.value)} />
        <button className={styles.primaryBtn} disabled={!code.trim() || busy}>{busy ? '兑换中…' : '立即兑换'}</button>
      </div>
      {error && <div role="alert" className={styles.alert + ' ' + styles.alertError}>{error}</div>}
    </form>
  </>;
}

export function CodeAdmin() {
  const [tail, setTail] = useState('');
  const [issued, setIssued] = useState(null);
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let ignore = false;
    setRows([]);
    requestCode('list', { suffix: filter }).then(data => {
      if (!ignore) setRows(data.records);
    }).catch(e => { if (!ignore) setError(e.message); });
    return () => { ignore = true; };
  }, [filter, version]);
  async function change(row) {
    const prompt = row ? '作废尾号 ' + row.suffix + ' 的兑换码？此操作不可撤销。'
      : '请核实实际到账 98 元并确认本笔尚未发码。继续生成一次性兑换码？';
    if (busy || !window.confirm(prompt)) return;
    setBusy(true);
    setError('');
    try {
      if (row) {
        await requestCode('revoke', { id: row.id });
        if (issued?.id === row.id) setIssued(null);
      } else {
        setIssued(await requestCode('issue'));
        setTail('');
        setFilter('');
      }
    } catch (e) { setError(e.message); }
    finally { setBusy(false); setVersion(v => v + 1); }
  }
  return <>
    <div className={styles.sectionTitle}>年度会员 · 人工发码</div>
    <p className={styles.sectionDesc}>请按付款截图核对实际到账，避免同一笔重复发码。兑换码首次使用时绑定登录账号，请私发给付款人。</p>
    <button className={styles.primaryBtn} style={{marginTop:10}} disabled={busy || !!issued}
      onClick={() => change(null)}>确认收款并生成兑换码</button>
    {issued && <div className={styles.codeResult} role="status">
      <strong>完整兑换码只显示一次，请及时复制</strong>
      <code>{issued.code}</code>
      <div className={styles.codeLine}>
        <Copy value={issued.code} label="复制兑换码" />
        <button className={styles.secondaryBtn} onClick={() => setIssued(null)}>已发送，隐藏</button>
      </div>
    </div>}
    {error && <div role="alert" className={styles.alert + ' ' + styles.alertError}>{error}</div>}
    <div className={styles.section}>
      <div className={styles.sectionTitle}>最近 50 条发码记录{filter && ' · 尾号 ' + filter}</div>
      <div className={styles.codeLine}>
        <input className={styles.input} aria-label="按兑换码尾号查询" placeholder="输入兑换码末四位查询" maxLength={4}
          value={tail} onChange={e => setTail(e.target.value.trim().toUpperCase())} />
        <button className={styles.secondaryBtn} disabled={busy || (!!tail && tail.length !== 4)}
          onClick={() => { setFilter(tail); setVersion(v => v + 1); setError(''); }}>{tail ? '查询' : '刷新全部'}</button>
      </div>
      {!rows.length && <p className={styles.sectionDesc}>暂无记录</p>}
      {rows.map(row => <div key={row.id} className={styles.ledgerRow}>
        <div className={styles.ledgerMain}>
          <strong>尾号 {row.suffix}</strong>
          <span>发码于 {new Date(row.issued).toLocaleString('zh-CN')}</span>
          {(row.used || row.revoked) && <span>{row.used ? '兑换' : '作废'}于 {new Date(row.used || row.revoked).toLocaleString('zh-CN')}</span>}
        </div>
        {row.used ? '已兑换' : row.revoked ? '已作废' : <button className={styles.secondaryBtn} disabled={busy}
          onClick={() => change(row)}>待兑换 · 作废</button>}
      </div>)}
    </div>
  </>;
}
