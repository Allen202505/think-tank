'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Copy, Gift, KeyRound, Send, X } from 'lucide-react';
import { configureTrial, openAiSettings, showTrial, trialBalance, TRIAL_BONUS } from '../lib/aiGate';
import { useComplianceMode } from './ComplianceModeProvider';
import { useMembership } from './membershipContext';
import { useAuth } from '../lib/authProvider';
import { readAccountInvite } from './AccountInvite';
import { supabaseEnabled } from '../lib/supabaseClient';
const message = '来大师吵股聊聊投资？选几位大师，听听他们对同一个问题的不同看法。';

export function TrialBalance({ compact = false }) {
  const membership = useMembership();
  const [balance, setBalance] = useState(null);
  useEffect(() => {
    const update = () => setBalance(trialBalance());
    update();
    window.addEventListener('trial-balance', update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener('trial-balance', update);
      window.removeEventListener('storage', update);
    };
  }, []);
  if (membership.enabled) {
    const left = membership.status.trialRemaining;
    if (membership.account?.isMember || left == null || (compact && left > 2)) return null;
    if (!left) return <button className="trial-link" type="button" onClick={() => membership.openMembership('buy')}>体验已用完 · 查看年度会员</button>;
    return <span className="trial-remaining">免费体验剩 {left} 次</span>;
  }
  if (!balance) return null;
  if (balance.left > 0) return compact ? null : <span className="trial-remaining">{balance.earned ? '奖励' : '体验'}剩 {balance.left} 次</span>;
  if (balance.earned) return null;
  return <button type="button" className="trial-link" onClick={showTrial}><Gift size={15} />邀请得 {TRIAL_BONUS} 次</button>;
}

export default function MobileTrial() {
  const { enabled: compliance } = useComplianceMode();
  const membership = useMembership();
  const { user } = useAuth();
  const eligible = supabaseEnabled && !compliance && !membership.enabled;
  const dialog = useRef(null);
  const [mobile, setMobile] = useState(false);
  const lastInvite = useRef(null);
  const [view, setView] = useState('');
  const [invitation, setInvitation] = useState(null);
  const resumeAfterLogin = useRef(false);
  const [notice, setNotice] = useState('');
  const [toast, setToast] = useState('');
  const [manual, setManual] = useState(false);
  const [qr, setQr] = useState('');
  const [retry, setRetry] = useState(0);
  const enabled = mobile && eligible;
  const url = user && invitation?.owner === user.id ? invitation.url : '';

  useEffect(() => {
    const media = window.matchMedia('(max-width: 900px)');
    const sync = () => setMobile(media.matches && !/MicroMessenger/i.test(navigator.userAgent));
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    setToast('');
    setInvitation(null);
    lastInvite.current = null;
    if (!enabled) {
      setView('');
      return;
    }
    configureTrial(true);
    if (user && resumeAfterLogin.current) setView('offer');
    if (!user) setView('');
    resumeAfterLogin.current = false;
    const offer = event => {
      event.preventDefault();
      setToast('');
      setNotice('');
      setView('offer');
    };
    const onSpent = event => {
      const b = trialBalance();
      if (event.detail?.spent && b && !b.left && !b.earned) setToast('spent');
    };
    window.addEventListener('trial-offer', offer);
    window.addEventListener('trial-balance', onSpent);
    return () => {
      window.removeEventListener('trial-offer', offer);
      window.removeEventListener('trial-balance', onSpent);
      configureTrial(false);
    };
  }, [enabled, user?.id]);

  useEffect(() => {
    if (!enabled || !user || view === 'earned') return;
    let active = true;
    let checking = false;
    const sync = async () => {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const data = await readAccountInvite();
        if (!active) return;
        const earned = data.invited > 0;
        configureTrial(true, earned);
        setInvitation({ ...data, owner: user.id });
        if (earned && view === 'offer') setView('earned');
        if (earned && !view && lastInvite.current?.invited === 0) setToast('earned');
        lastInvite.current = data;
      } catch {
        if (active && view === 'offer' && !lastInvite.current) setNotice('邀请链接暂不可用，请重试或使用自己的 Key。');
      } finally { checking = false; }
    };
    sync();
    const timer = view === 'offer' ? setInterval(sync, 10000) : null;
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [enabled, user?.id, view, retry]);

  useEffect(() => {
    if (!view || !enabled) return;
    if (!dialog.current.open) dialog.current.showModal();
    setNotice('');
    setManual(false);
  }, [view, enabled]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 7000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!url || view !== 'offer') return;
    let active = true;
    import('qrcode').then(mod => mod.default.toDataURL(url, { width: 256, margin: 2 }))
      .then(src => { if (active) setQr(src); }).catch(() => {});
    return () => { active = false; setQr(''); };
  }, [url, view]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setNotice('专属链接已复制。');
    } catch {
      setManual(true);
      setNotice('长按下方链接复制，或让朋友扫描二维码。');
    }
  };
  const share = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: '大师吵股 · 邀你来讨论', text: message, url });
      setNotice('朋友验证邮箱注册后，回到这里即可查看进度。');
    } catch (error) {
      setNotice(error.name === 'AbortError' ? '已取消，仍可再次邀请。' : '无法调起系统分享，可以复制链接。');
    }
  };
  const close = () => dialog.current.close();
  if (!enabled) return null;
  return (
    <>
      {toast && <div className="trial-toast" role="status">
        {toast === 'spent' ? <button type="button" onClick={showTrial}><Gift size={18} />体验已用完，邀请朋友再得 2 次<ArrowRight size={16} /></button>
          : <span><Check size={17} />邀请成功，已到账 2 次体验</span>}
        <button type="button" aria-label="关闭提示" onClick={() => setToast('')}><X size={18} /></button>
      </div>}
      <dialog className="phone-sheet trial-sheet" aria-label="体验邀请" ref={dialog} onClose={() => setView('')}
        onClick={event => { if (event.target === event.currentTarget) close(); }}>
        <div>
          <div className="phone-row">
            <h3>{view === 'offer' ? '免费体验已用完' : '大师 PK · 体验邀请'}</h3>
            <button type="button" aria-label="关闭" onClick={close}><X size={20} /></button>
          </div>
          {view === 'offer' && <>
            <div className="trial-ticket">
              <div><Gift size={23} /><strong>再得 {TRIAL_BONUS} 次体验</strong><small>邀请 1 位朋友来讨论</small></div>
              {qr && <img src={qr} width="88" height="88" alt="手机邀请二维码" />}
            </div>
            <p>朋友通过专属链接验证邮箱并注册后，你就能在当前浏览器再用 2 次。每个浏览器限领一次。</p>
            <small>链接可重复使用，只含邀请码，不会公开你的邮箱、问题或报告。</small>
            {!user ? <button className="trial-primary" type="button" onClick={() => {
              resumeAfterLogin.current = true;
              close();
              window.dispatchEvent(new Event('open-auth'));
            }}>登录后获取专属链接</button> :
            <button className="trial-primary" type="button" disabled={!url && !notice}
              onClick={url ? share : () => { setNotice(''); setRetry(n => n + 1); }}>
              <Send size={17} />{url ? '邀请朋友' : notice ? '重新生成邀请' : '正在准备邀请…'}</button>}
            {url && <button className="trial-copy" type="button" onClick={copy}><Copy size={16} />复制邀请链接</button>}
            {manual && <input readOnly value={url} aria-label="邀请网址" onFocus={e => e.target.select()} />}
            <span className="trial-notice" role="status">{notice}</span>
            <button type="button" className="trial-key" onClick={() => { close(); openAiSettings(); }}><KeyRound size={16} />使用自己的 API Key</button>
          </>}
          {view === 'earned' && <>
            <h2>邀请已生效</h2>
            <p>回到刚才的页面，确认内容后再提交。</p>
            <button type="button" className="trial-primary" onClick={close}>继续使用<ArrowRight size={17} /></button>
          </>}
        </div>
      </dialog>
    </>
  );
}
