'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { membershipFetch } from '../lib/membershipClient';
import { useMembership } from './membershipContext';
import styles from './Membership.module.css';

function fmtTime(value) {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch { return '—'; }
}

function fmtDate(value) {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch { return '—'; }
}

function ledgerLabel(row) {
  if (row.kind === 'welcome') return '新用户注册赠送';
  if (row.kind === 'daily_free') return '每日首次知识问答免费';
  if (row.kind === 'refund') return row.note || '自动退回积分';
  if (row.kind === 'invite_bonus') return row.note || '邀请奖励';
  if (row.kind === 'order') return row.note || '年度会员开通/续费';
  return row.note || (row.feature ? `使用：${row.feature}` : '积分变动');
}

export default function MembershipModal() {
  const m = useMembership();
  const {
    enabled, testMode, status, user, account, plans, featureCosts, freeFeatures,
    welcomePoints, inviteReward, loading, error, modalOpen, modalTab, paywall,
    closeMembership, setModalTab, refreshStatus, loginTestUser, logoutTestUser, applyInvite,
  } = m;

  const [provider, setProvider] = useState('wechat');
  const [checkout, setCheckout] = useState(null);
  const [payLoading, setPayLoading] = useState(false);
  const [payError, setPayError] = useState('');
  const [paySuccess, setPaySuccess] = useState('');
  const [mockLoading, setMockLoading] = useState(false);
  const [showLoginGuide, setShowLoginGuide] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState(false);
  const [testIdInput, setTestIdInput] = useState('');
  const [testLoginBusy, setTestLoginBusy] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [inviteMsg, setInviteMsg] = useState('');
  const [inviteErr, setInviteErr] = useState('');
  const [copyTip, setCopyTip] = useState('');
  const panelRef = useRef(null);

  const selectedPlan = plans.find((p) => p.id === 'annual') || plans[0] || null;
  const isLoggedIn = Boolean(user);
  const referral = status?.referral || null;
  const isMember = Boolean(account?.isMember);
  const balance = Number(account?.pointsBalance || 0);
  const isTestUser = Boolean(testMode && user?.test);
  const featureRows = useMemo(() => Object.entries(featureCosts || {})
    .map(([key, value]) => ({ key, ...value }))
    .sort((a, b) => Number(b.points || 0) - Number(a.points || 0)), [featureCosts]);

  // 打开弹窗时重置状态
  useEffect(() => {
    if (!modalOpen) return;
    setProvider('wechat');
    setCheckout(null);
    setPayLoading(false);
    setPayError('');
    setPaySuccess('');
    setMockLoading(false);
    setShowLoginGuide(false);
    setPendingCheckout(false);
    setTestIdInput('');
    setTestLoginBusy(false);
    setInviteMsg('');
    setInviteErr('');
    setCopyTip('');
  }, [modalOpen]);

  // 锁定底层页面滚动：只允许弹窗面板内部滚动
  useEffect(() => {
    if (!modalOpen || typeof document === 'undefined') return undefined;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevPaddingRight = body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - html.clientWidth;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.paddingRight = prevPaddingRight;
    };
  }, [modalOpen]);

  // 轮询订单状态
  useEffect(() => {
    if (!modalOpen || !checkout?.order?.id || checkout?.paid || checkout?.order?.status === 'paid') return undefined;
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await membershipFetch(`/api/membership/orders/${checkout.order.id}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.order?.status === 'paid') {
          setCheckout((prev) => prev ? { ...prev, order: data.order, paid: true } : prev);
          setPaySuccess('支付成功，会员/积分已到账。');
          await refreshStatus();
        }
      } catch { /* 轮询失败忽略 */ }
    };
    const timer = setInterval(tick, 2500);
    return () => { cancelled = true; clearInterval(timer); };
  }, [modalOpen, checkout?.order?.id, checkout?.paid, checkout?.order?.status, refreshStatus]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') closeMembership(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, closeMembership]);

  const startPay = useCallback(async () => {
    if (!selectedPlan || payLoading) return;
    if (!isLoggedIn) {
      setShowLoginGuide(true);
      setPayError('');
      return;
    }
    setPayLoading(true);
    setPayError('');
    setPaySuccess('');
    setCheckout(null);
    try {
      const res = await membershipFetch('/api/membership/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: selectedPlan.id, provider }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || '发起支付失败，请稍后重试');
      setCheckout(data);
    } catch (e) {
      setPayError(e?.message || '发起支付失败，请稍后重试');
    } finally {
      setPayLoading(false);
    }
  }, [selectedPlan, payLoading, isLoggedIn, provider]);

  // 登录/测试账号完成后，自动继续刚才的下单动作
  useEffect(() => {
    if (!pendingCheckout || !isLoggedIn) return;
    setPendingCheckout(false);
    setShowLoginGuide(false);
    startPay();
  }, [pendingCheckout, isLoggedIn, startPay]);

  const mockPay = useCallback(async () => {
    if (!checkout?.order?.id || mockLoading) return;
    setMockLoading(true);
    setPayError('');
    try {
      const res = await membershipFetch(`/api/membership/orders/${checkout.order.id}/mock-pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || '模拟支付失败');
      setCheckout((prev) => prev ? { ...prev, order: data.order || prev.order, paid: true } : prev);
      setPaySuccess('模拟支付成功，会员/积分已到账。');
      await refreshStatus();
    } catch (e) {
      setPayError(e?.message || '模拟支付失败');
    } finally {
      setMockLoading(false);
    }
  }, [checkout, mockLoading, refreshStatus]);

  const doApplyInvite = useCallback(async () => {
    const code = inviteInput.trim().toUpperCase();
    if (!code) { setInviteErr('请输入邀请码'); return; }
    setInviteErr('');
    setInviteMsg('');
    const result = await applyInvite(code);
    if (!result?.ok) { setInviteErr(result?.error || '邀请码绑定失败'); return; }
    setInviteMsg(result.message || '邀请码绑定成功，完成首次研究后双方积分到账');
    setInviteInput('');
  }, [inviteInput, applyInvite]);

  const doTestLoginAndContinue = useCallback(async () => {
    if (testLoginBusy) return;
    setTestLoginBusy(true);
    setPayError('');
    try {
      await loginTestUser(testIdInput.trim());
      setPendingCheckout(true);
      setTestIdInput('');
    } finally {
      setTestLoginBusy(false);
    }
  }, [testLoginBusy, loginTestUser, testIdInput]);

  const doTestLoginOnly = useCallback(async () => {
    if (testLoginBusy) return;
    setTestLoginBusy(true);
    try {
      await loginTestUser(testIdInput.trim());
      setTestIdInput('');
    } finally {
      setTestLoginBusy(false);
    }
  }, [testLoginBusy, loginTestUser, testIdInput]);

  const copyText = async (text, tip) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyTip(tip);
      setTimeout(() => setCopyTip(''), 2200);
    } catch {
      setCopyTip('复制失败，请手动复制');
    }
  };

  if (!enabled || !modalOpen) return null;

  const inviteLink = typeof window !== 'undefined' && referral?.code
    ? `${window.location.origin}/?invite=${encodeURIComponent(referral.code)}`
    : '';
  const paywallText = paywall?.loginRequired
    ? '请先登录后继续下单。'
    : paywall?.required
      ? `本次「${paywall.featureLabel || '研究功能'}」需要 ${paywall.required} 积分，当前余额 ${paywall.balance ?? balance} 积分。`
      : '';

  const MemberPlanCard = selectedPlan ? (
    <div className={`${styles.planGrid} ${styles.planGridSingle}`}>
      <div className={`${styles.planCard} ${styles.planActive}`}>
        {selectedPlan.tag && <span className={styles.planTag}>{selectedPlan.tag}</span>}
        <span className={styles.planName}>{selectedPlan.name}</span>
        <span className={styles.planPrice}>{selectedPlan.priceLabel}</span>
        <span className={styles.planMeta}>含 {Number(selectedPlan.points).toLocaleString('en-US')} 研究积分（约 100 积分/月）· 有效期 365 天</span>
      </div>
    </div>
  ) : null;

  return (
    <div className={styles.overlay} onClick={closeMembership}>
      <div className={styles.panel} role="dialog" aria-modal="true" aria-label="会员中心" onClick={(e) => e.stopPropagation()} ref={panelRef}>
        <div className={styles.head}>
          <h2 className={styles.title}>会员中心</h2>
          <button type="button" className={styles.closeBtn} onClick={closeMembership} aria-label="关闭会员中心">✕</button>
        </div>

        {testMode && (
          <div className={styles.testBanner}>
            <span>测试模式 · 模拟支付，不产生真实扣款</span>
            {isTestUser && (
              <>
                <span className={styles.testAccountTag}>测试账号：{String(user.id).replace(/^test:/, '')}</span>
                <button type="button" className={styles.testSwitch} onClick={async () => { await logoutTestUser(); }}>切换</button>
              </>
            )}
          </div>
        )}

        <div className={styles.statusCard}>
          <div className={styles.statusLeft}>
            <div className={styles.balanceRow}>
              <span className={styles.balanceNum}>{isLoggedIn ? balance : '—'}</span>
              <span className={styles.balanceUnit}>研究积分</span>
              <span className={`${styles.badge} ${isMember ? styles.badgeMember : styles.badgeFree}`}>
                {isMember ? '年度会员' : (isLoggedIn ? '免费用户' : '未登录')}
              </span>
            </div>
            <div className={styles.statusHint}>
              {isLoggedIn
                ? (isMember
                  ? `有效期至 ${fmtDate(account?.membershipExpiresAt)}（剩余 ${account?.daysLeft ?? '—'} 天）`
                  : `新用户赠送 ${welcomePoints} 积分`)
                : '可先查看会员方案，下单时再登录'}
            </div>
          </div>
          <div className={styles.statusRight}>
            <span>年度会员 98 元/年 · 含 1,200 研究积分</span>
          </div>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="会员中心栏目">
          {[
            ['overview', '会员权益'],
            ['buy', '开通 / 续费'],
            ['invite', '邀请好友'],
            ['ledger', '积分明细'],
          ].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={modalTab === id} className={`${styles.tab}${modalTab === id ? ` ${styles.tabActive}` : ''}`} onClick={() => setModalTab(id)}>
              {label}
            </button>
          ))}
        </div>

        <div className={styles.content}>
          {error && <div className={`${styles.alert} ${styles.alertError}`}>{error}</div>}
          {paywallText && modalTab === 'buy' && <div className={`${styles.alert} ${styles.alertInfo}`}>{paywallText}</div>}

          {modalTab === 'overview' && (
            <>
              <div className={styles.section}>
                <div className={styles.sectionTitle}>会员方案</div>
                {MemberPlanCard}
                <button type="button" className={styles.primaryBtn} style={{ marginTop: 10 }} onClick={() => setModalTab('buy')}>
                  立即开通年度会员
                </button>
              </div>

              <div className={styles.section}>
                <div className={styles.sectionTitle}>会员权益</div>
                <ul className={styles.benefitList}>
                  <li><strong>1,200 研究积分/年</strong>：约 100 积分/月，覆盖大师PK、早餐、基础面、供应链等研究功能。</li>
                  <li><strong>会员 BYOK 免扣积分</strong>：会员使用自己的 API Key 时，不扣平台研究积分。</li>
                  <li><strong>新用户 100 积分</strong>：约 10 次标准体验；邀请好友双方得 30 + 10 积分。</li>
                  <li><strong>免费工具</strong>：上证指数脱水、自选股行情、每日知识点、每日首次纳瓦尔问答。</li>
                </ul>
                <details className={styles.details}>
                  <summary>查看各功能积分消耗（{featureRows.length} 项）</summary>
                  <div className={styles.detailsBody}>
                    <div className={styles.tableWrap}>
                      <table className={styles.priceTable}>
                        <thead><tr><th>功能</th><th>每次消耗</th><th>折合人民币</th></tr></thead>
                        <tbody>
                          {featureRows.map((row) => (
                            <tr key={row.key}>
                              <td>{row.label}{row.key === 'naval_ask' ? '（每日首次免费）' : ''}</td>
                              <td>{row.points} 积分</td>
                              <td>¥{(Number(row.points) / 10).toFixed(1)}</td>
                            </tr>
                          ))}
                          {(freeFeatures || []).map((row) => (
                            <tr key={row.id} className={styles.muted}>
                              <td>{row.label}</td>
                              <td>{row.note || '免费'}</td>
                              <td>¥0</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className={styles.payNote} style={{ marginTop: 8 }}>
                      积分仅用于研究工具额度，不构成投资建议；模型调用存在波动，以页面实时展示为准。
                    </p>
                  </div>
                </details>
              </div>
            </>
          )}

          {modalTab === 'buy' && (
            <>
              <div className={styles.section}>
                <div className={styles.sectionTitle}>会员方案</div>
                {MemberPlanCard}
              </div>

              <div className={styles.section}>
                <div className={styles.sectionTitle}>支付方式</div>
                <div className={styles.providerRow}>
                  <button type="button" className={`${styles.providerBtn}${provider === 'wechat' ? ` ${styles.providerBtnActive}` : ''}`} onClick={() => { setProvider('wechat'); setCheckout(null); setPayError(''); setPaySuccess(''); setShowLoginGuide(false); setPendingCheckout(false); }}>
                    微信支付
                  </button>
                  <button type="button" className={`${styles.providerBtn}${provider === 'alipay' ? ` ${styles.providerBtnActive}` : ''}`} onClick={() => { setProvider('alipay'); setCheckout(null); setPayError(''); setPaySuccess(''); setShowLoginGuide(false); setPendingCheckout(false); }}>
                    支付宝
                  </button>
                </div>

                {selectedPlan && (
                  <div className={styles.selectedLine}>
                    {selectedPlan.name} · {selectedPlan.priceLabel} · 含 {Number(selectedPlan.points).toLocaleString('en-US')} 研究积分
                  </div>
                )}

                {!checkout && (
                  <button type="button" className={styles.primaryBtn} onClick={startPay} disabled={payLoading || !selectedPlan}>
                    {payLoading ? '正在创建订单…' : (isLoggedIn ? `立即支付 ${selectedPlan?.priceLabel || ''}` : `登录并下单 ${selectedPlan?.priceLabel || ''}`)}
                  </button>
                )}

                {!isLoggedIn && showLoginGuide && (
                  <div className={styles.loginGuide}>
                    <strong>下单前请先登录</strong>
                    {testMode ? (
                      <>
                        <p className={styles.payNote}>测试模式：输入测试账号（如 tester-a），登录后自动继续下单。</p>
                        <div className={styles.inputRow}>
                          <input
                            className={styles.input}
                            value={testIdInput}
                            onChange={(e) => setTestIdInput(e.target.value)}
                            placeholder="测试账号（如 tester-a）"
                            maxLength={40}
                          />
                          <button type="button" className={styles.primaryBtn} style={{ width: 'auto', flex: '0 0 auto' }} onClick={doTestLoginAndContinue} disabled={testLoginBusy}>
                            {testLoginBusy ? '登录中…' : '登录并继续下单'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className={styles.payNote}>登录后即可完成购买；新用户注册送 100 积分。</p>
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          onClick={() => {
                            setPendingCheckout(true);
                            window.dispatchEvent(new Event('open-auth'));
                          }}
                        >
                          登录 / 注册并继续下单
                        </button>
                      </>
                    )}
                  </div>
                )}

                {payError && <div className={`${styles.alert} ${styles.alertError}`}>{payError}</div>}
                {paySuccess && <div className={`${styles.alert} ${styles.alertOk}`}>{paySuccess}</div>}

                {checkout && !(checkout.paid || checkout.order?.status === 'paid') && (
                  <div className={styles.qrCard}>
                    {checkout.qrDataUrl && <img className={styles.qrImage} src={checkout.qrDataUrl} alt={`${provider === 'wechat' ? '微信' : '支付宝'}支付二维码`} />}
                    <div className={styles.qrHint}>
                      {checkout.mock ? '测试模式：点击下方按钮模拟支付成功' : `请使用${provider === 'wechat' ? '微信' : '支付宝'}扫码支付`}
                    </div>
                    {checkout.mock && (
                      <button type="button" className={`${styles.primaryBtn} ${styles.qrMock}`} onClick={mockPay} disabled={mockLoading}>
                        {mockLoading ? '处理中…' : '模拟支付成功（测试模式）'}
                      </button>
                    )}
                    <button type="button" className={styles.secondaryBtn} style={{ marginTop: 8, width: '100%' }} onClick={() => { setCheckout(null); setPayError(''); }}>
                      重新下单
                    </button>
                  </div>
                )}

                {checkout && (checkout.paid || checkout.order?.status === 'paid') && (
                  <div className={`${styles.alert} ${styles.alertOk}`}>
                    支付成功：{selectedPlan?.name} 已开通，当前积分 {balance}。
                  </div>
                )}
              </div>
            </>
          )}

          {modalTab === 'invite' && (
            <>
              {!isLoggedIn ? (
                <div className={styles.section}>
                  <div className={styles.loginGuide}>
                    <strong>登录后查看邀请码与邀请记录</strong>
                    {testMode ? (
                      <>
                        <p className={styles.payNote}>测试模式：输入测试账号（如 tester-a）后查看。</p>
                        <div className={styles.inputRow}>
                          <input
                            className={styles.input}
                            value={testIdInput}
                            onChange={(e) => setTestIdInput(e.target.value)}
                            placeholder="测试账号（如 tester-a）"
                            maxLength={40}
                          />
                          <button type="button" className={styles.primaryBtn} style={{ width: 'auto', flex: '0 0 auto' }} onClick={doTestLoginOnly} disabled={testLoginBusy}>
                            {testLoginBusy ? '登录中…' : '登录'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <button type="button" className={styles.secondaryBtn} onClick={() => window.dispatchEvent(new Event('open-auth'))}>
                        去登录
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className={styles.section}>
                    <div className={styles.sectionTitle}>我的邀请码</div>
                    {referral?.code ? (
                      <>
                        <div className={styles.codeRow}>
                          <span className={styles.code}>{referral.code}</span>
                          <button type="button" className={styles.secondaryBtn} onClick={() => copyText(referral.code, '邀请码已复制')}>复制邀请码</button>
                        </div>
                        <div className={styles.inviteStats}>
                          已邀请 {referral?.invitedCount || 0} 人 · 已奖励 {referral?.rewardedCount || 0} 人 · 待完成 {referral?.pendingCount || 0} 人
                        </div>
                        {inviteLink && (
                          <button type="button" className={styles.secondaryBtn} style={{ marginTop: 8 }} onClick={() => copyText(inviteLink, '邀请链接已复制')}>
                            复制邀请链接
                          </button>
                        )}
                      </>
                    ) : <div className={styles.empty}>邀请码生成中…</div>}
                    {copyTip && <div className={`${styles.alert} ${styles.alertOk}`}>{copyTip}</div>}
                  </div>

                  <div className={styles.section}>
                    <div className={styles.sectionTitle}>填写好友邀请码</div>
                    {referral?.referredBy ? (
                      <div className={`${styles.alert} ${styles.alertInfo}`}>
                        已绑定邀请人{referral.referralRewarded ? '，奖励已发放。' : '，完成首次研究后双方积分到账。'}
                      </div>
                    ) : (
                      <>
                        <div className={styles.inputRow}>
                          <input
                            className={styles.input}
                            value={inviteInput}
                            onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                            placeholder="输入好友的 8 位邀请码"
                            maxLength={16}
                          />
                          <button type="button" className={styles.primaryBtn} style={{ width: 'auto', flex: '0 0 auto' }} onClick={doApplyInvite}>
                            绑定
                          </button>
                        </div>
                        {inviteErr && <div className={`${styles.alert} ${styles.alertError}`}>{inviteErr}</div>}
                        {inviteMsg && <div className={`${styles.alert} ${styles.alertOk}`}>{inviteMsg}</div>}
                      </>
                    )}
                  </div>

                  <div className={styles.section}>
                    <div className={styles.sectionTitle}>邀请规则</div>
                    <ul className={styles.rules}>
                      <li>好友通过邀请链接注册，或填写你的邀请码。</li>
                      <li>好友完成首次有效研究后，邀请人得 {referral?.inviterReward ?? inviteReward.inviter} 积分、好友得 {referral?.inviteeReward ?? inviteReward.invitee} 积分。</li>
                      <li>邀请人每月最多 {referral?.monthlyCap || 10} 个有效邀请；同一设备、手机号、IP 只计算一次。</li>
                    </ul>
                  </div>
                </>
              )}
            </>
          )}

          {modalTab === 'ledger' && (
            <div className={styles.section}>
              <div className={styles.sectionTitle}>积分明细 <small>最近 50 条</small></div>
              {!isLoggedIn ? <div className={styles.empty}>登录后查看积分明细</div> : null}
              {isLoggedIn && (!status?.ledger || status.ledger.length === 0) ? <div className={styles.empty}>暂无积分记录</div> : null}
              {isLoggedIn && status?.ledger?.length > 0 && (
                <div className={styles.ledgerList}>
                  {status.ledger.map((row) => {
                    const delta = Number(row.delta || 0);
                    return (
                      <div key={row.id || `${row.createdAt}-${row.refId}`} className={styles.ledgerRow}>
                        <div className={styles.ledgerMain}>
                          <strong>{ledgerLabel(row)}</strong>
                          <span>{fmtTime(row.createdAt)}</span>
                        </div>
                        <div className={`${styles.ledgerDelta}${delta > 0 ? ` ${styles.plus}` : delta < 0 ? ` ${styles.minus}` : ''}`}>
                          {delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : '0'}
                          <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}> · 余 {row.balanceAfter}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
