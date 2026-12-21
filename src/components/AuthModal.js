'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/authProvider';
import { useComplianceMode, useMembershipConfig } from './ComplianceModeProvider';
import { getPendingInviteCode } from '../lib/membershipClient';
import { authError, normalizeInviteCode } from '../lib/emailInvite.mjs';
import AccountInvite from './AccountInvite';

export default function AuthModal({ open, onClose }) {
  const { signIn, sendCode, verifyCode, signOut, user } = useAuth();
  const { enabled: membershipEnabled, testMode } = useMembershipConfig();
  const { enabled: compliance } = useComplianceMode();
  const allowInvite = !compliance && !testMode;
  const [mode, setMode] = useState('otp');
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [retryAt, setRetryAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const codeInput = useRef(null);
  const visit = useRef(0);
  const address = email.trim().toLowerCase();
  const sent = Boolean(address && address === sentTo);

  useEffect(() => {
    visit.current++;
    setPassword('');
    setOtp('');
    setShowPw(false);
    setBusy('');
    setError('');
    setNotice('');
    if (open) {
      setMode('otp');
      setInviteCode(allowInvite ? getPendingInviteCode() : '');
    }
  }, [open, allowInvite]);

  useEffect(() => {
    if (!open || !retryAt) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) setRetryAt(0);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [open, retryAt]);

  if (!open) return null;
  const reset = next => {
    setMode(next);
    setError('');
    setNotice('');
    setOtp('');
    setPassword('');
    setShowPw(false);
  };

  const submit = async (event, resend = false) => {
    event.preventDefault();
    if (busy) return;
    const step = mode === 'password' ? 'password' : !sent || resend ? 'send' : 'verify';
    const current = visit.current;
    setError('');
    setNotice('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return setError('请填写有效邮箱地址。');
    if (step === 'send' && Date.now() < retryAt) return;
    if (step === 'password' && !password) return setError('请输入密码。');
    if (step === 'verify' && !/^\d{6}$/.test(otp)) return setError('请填写邮件中的 6 位验证码。');
    if (step === 'verify' && inviteCode.trim() && !normalizeInviteCode(inviteCode)) {
      return setError('邀请码应为 8 位，请检查或清空后继续。');
    }
    setBusy(step);
    try {
      if (step === 'send') {
        await sendCode(address);
        setSentTo(address);
        setRetryAt(Date.now() + 60000);
        setOtp('');
        if (current === visit.current) {
          setNotice('验证码已发送，请查看收件箱或垃圾邮件。');
          requestAnimationFrame(() => codeInput.current?.focus());
        }
        return;
      }
      const message = step === 'password'
        ? await signIn(address, password)
        : await verifyCode(address, otp, inviteCode);
      setSentTo('');
      setOtp('');
      setPassword('');
      if (current !== visit.current) return;
      if (message) setNotice(message);
      else onClose();
    } catch (err) {
      if (current !== visit.current) return;
      if (err?.status === 429 && step === 'send') setRetryAt(Date.now() + 60000);
      setError(authError(err, step));
    } finally {
      if (current === visit.current) setBusy('');
    }
  };

  return (
    <div className="auth-overlay" onClick={onClose} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
      <div className="auth-panel" role="dialog" aria-modal="true" aria-label={user ? '账户' : '登录 / 注册'} onClick={e => e.stopPropagation()}>
        <div className="auth-head">
          <div className="auth-title">{user ? '账户' : '登录 / 注册'}</div>
          <button type="button" className="auth-close" onClick={onClose} aria-label="关闭">✕</button>
        </div>
        {user ? (
          <div className="auth-body">
            <div className="auth-note auth-note-ok" role="status">{busy ? '正在完成登录…' : notice || '已登录'}</div>
            <div className="auth-email">{user.email}</div>
            <p className="auth-tip">股票池可跨设备同步。你的 API Key 仍只保存在本机。</p>
            {allowInvite && !busy && <AccountInvite userId={user.id} />}
            <button type="button" className="auth-signout" onClick={() => { onClose(); signOut(); }}>退出登录</button>
          </div>
        ) : (
          <form className="auth-body" onSubmit={submit}>
            <div className="auth-note">{membershipEnabled ? '新用户可领取 100 研究积分，股票池可跨设备同步。' : '登录后可跨设备同步股票池。你的 API Key 只保存在本机。'}</div>
            <div className="auth-modes" role="group" aria-label="登录方式">
              {['otp', 'password'].map(item => (
                <button key={item} type="button" disabled={!!busy} aria-pressed={mode === item} className={mode === item ? 'active' : ''}
                  onClick={() => reset(item)}>{item === 'otp' ? '邮箱验证码' : '密码登录'}</button>
              ))}
            </div>
            <label className="auth-field">
              <span className="auth-label">邮箱</span>
              <input type="email" className="auth-input" value={email} disabled={!!busy} required
                onChange={e => { setEmail(e.target.value); setOtp(''); setNotice(''); setError(''); }}
                placeholder="you@example.com" autoComplete="email" autoCapitalize="off" spellCheck="false" />
            </label>
            {mode === 'otp' && sent && (
              <div className="auth-field">
                <label className="auth-label" htmlFor="email-code">邮箱验证码</label>
                <div className="auth-keyrow">
                  <input ref={codeInput} id="email-code" className="auth-input" inputMode="numeric" autoComplete="one-time-code"
                    placeholder="6 位验证码" disabled={!!busy} value={otp}
                    onChange={e => { setOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }} />
                  <button type="button" className="auth-show" disabled={!!busy || remaining > 0} onClick={e => submit(e, true)}>
                    {remaining ? remaining + ' 秒后重发' : '重新发送'}
                  </button>
                </div>
              </div>
            )}
            {mode === 'password' && (
              <div className="auth-field">
                <label className="auth-label" htmlFor="login-password">密码</label>
                <div className="auth-keyrow">
                  <input type={showPw ? 'text' : 'password'} id="login-password" className="auth-input" value={password}
                    onChange={e => setPassword(e.target.value)} placeholder="请输入原账号密码" autoComplete="current-password" />
                  <button type="button" className="auth-show" onClick={() => setShowPw(v => !v)}>{showPw ? '隐藏' : '显示'}</button>
                </div>
              </div>
            )}
            {allowInvite && mode === 'otp' && (
              <details className="auth-invite">
                <summary>{inviteCode ? '已带入邀请码 ' + inviteCode : '我有邀请码（选填）'}</summary>
                <input type="text" className="auth-input" aria-label="邀请码" value={inviteCode} maxLength={8} disabled={!!busy}
                  onChange={e => setInviteCode(e.target.value.trim().toUpperCase())} placeholder="好友的 8 位邀请码" spellCheck="false" />
                <p className="auth-tip">仅新账号验证成功后绑定。清空即可跳过。</p>
              </details>
            )}
            {error && <div className="auth-error" role="alert">{error}</div>}
            {notice && <div className="auth-notice" role="status">{notice}</div>}
            <button type="submit" className="auth-submit" disabled={!!busy || (mode === 'otp' && !sent && remaining > 0)}>
              {busy ? (busy === 'send' ? '发送中…' : '登录中…') : mode === 'password' ? '登录'
                : sent ? '验证并登录' : remaining ? remaining + ' 秒后获取' : '获取验证码'}
            </button>
            <p className="auth-small">{mode === 'otp' ? '未注册的邮箱验证成功后会自动创建账号。' : '已有密码的用户可继续使用原密码登录。'}</p>
          </form>
        )}
      </div>
    </div>
  );
}
