'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { TRIAL_LIMIT, usesLeft } from '../lib/membershipPlans.mjs';
import { membershipFetch } from '../lib/membershipClient';
import { useMembership } from './membershipContext';
import { CodeAdmin, RedeemMembership } from './MembershipCodes';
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

export default function MembershipModal() {
  const m = useMembership();
  const {
    enabled, preview, testMode, status, user, account, plans, loading, error, modalOpen, modalTab, paywall,
    closeMembership, setModalTab, refreshStatus, loginTestUser, logoutTestUser,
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
  const panelRef = useRef(null);

  const selectedPlan = plans.find((p) => p.id === 'annual') || plans[0] || null;
  const isLoggedIn = Boolean(user);
  const manual = !!status.manualCodes;
  const providers = manual ? [] : status.providers || [];
  const channel = providers.includes(provider) ? provider : providers[0];
  const isMember = Boolean(account?.isMember);
  const balance = Number(account?.pointsBalance || 0);
  const isTestUser = Boolean(testMode && user?.test);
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

  useEffect(() => {
    setCheckout(null);
    setPaySuccess('');
  }, [user?.id]);

  // 轮询订单状态
  useEffect(() => {
    if (!modalOpen || !checkout?.order?.id || checkout.paid || checkout.order.status !== 'pending') return undefined;
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await membershipFetch(`/api/membership/orders/${checkout.order.id}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        if (['failed', 'refunded'].includes(data?.order?.status)) {
          setCheckout(null);
          setPayError(data.order.status === 'failed' ? '支付失败，请重新下单。' : '此订单已退款。');
          await refreshStatus();
        } else if (data?.order?.status === 'paid') {
          setCheckout((prev) => prev ? { ...prev, order: data.order, paid: true } : prev);
          setPaySuccess('支付成功，年度会员已生效。');
          await refreshStatus();
        }
      } catch { /* 轮询失败忽略 */ }
    };
    const timer = setInterval(tick, 2500);
    return () => { cancelled = true; clearInterval(timer); };
  }, [modalOpen, checkout?.order?.id, checkout?.paid, checkout?.order?.status, refreshStatus]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.auth-overlay')) closeMembership(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, closeMembership]);

  const startPay = useCallback(async () => {
    if (!modalOpen || !selectedPlan || (!manual && !channel) || payLoading) return;
    if (!isLoggedIn) {
      if (!testMode) {
        setPendingCheckout(true);
        window.dispatchEvent(new Event('open-auth'));
        return;
      }
      setShowLoginGuide(true);
      setPayError('');
      return;
    }
    if (manual) return;
    setPayLoading(true);
    setPayError('');
    setPaySuccess('');
    setCheckout(null);
    try {
      const res = await membershipFetch('/api/membership/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: selectedPlan.id, provider: channel }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || '发起支付失败，请稍后重试');
      setCheckout(data);
    } catch (e) {
      setPayError(e?.message || '发起支付失败，请稍后重试');
    } finally {
      setPayLoading(false);
    }
  }, [selectedPlan, payLoading, isLoggedIn, channel, modalOpen, testMode, manual]);

  // 登录/测试账号完成后，自动继续刚才的下单动作
  useEffect(() => {
    if (!modalOpen || modalTab !== 'buy' || !pendingCheckout || !isLoggedIn) return;
    setPendingCheckout(false);
    setShowLoginGuide(false);
    startPay();
  }, [modalOpen, modalTab, pendingCheckout, isLoggedIn, startPay]);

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
      setPaySuccess('模拟支付成功，年度会员已生效。');
      await refreshStatus();
    } catch (e) {
      setPayError(e?.message || '模拟支付失败');
    } finally {
      setMockLoading(false);
    }
  }, [checkout, mockLoading, refreshStatus]);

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

  if ((!enabled && !preview) || !modalOpen) return null;

  function quickLogin() {
    setPendingCheckout(false);
    if (testMode) {
      setModalTab('buy');
      setShowLoginGuide(true);
      return;
    }
    window.dispatchEvent(new Event('open-auth'));
  }

  const paywallText = paySuccess ? '' : paywall?.code === 'TRIAL_EXHAUSTED'
    ? '10 次免费体验已用完，已有的研究结果仍可查看。'
    : paywall?.error || '';
  const orderLabels = { paid: '已支付', pending: '待支付', failed: '支付失败', refunded: '已退款' };

  const MemberPlanCard = selectedPlan ? (
    <div className={`${styles.planGrid} ${styles.planGridSingle}`}>
      <div className={`${styles.planCard} ${styles.planActive}`}>
        {selectedPlan.tag && <span className={styles.planTag}>{selectedPlan.tag}</span>}
        <span className={styles.planName}>{selectedPlan.name}</span>
        <span className={styles.planPrice}>{selectedPlan.priceLabel}</span>
        <span className={styles.planMeta}>含 {usesLeft(selectedPlan.points)} 次 AI 研究 · 有效期 {selectedPlan.durationDays} 天 · 到期不自动扣费</span>
      </div>
    </div>
  ) : null;

  return (
    <div className={styles.overlay} onClick={closeMembership}>
      <div className={styles.panel} role="dialog" aria-modal="true" aria-label="会员中心" onClick={(e) => e.stopPropagation()} ref={panelRef}>
        <div className={styles.head}>
          <h2 className={styles.title}>会员中心</h2>
          {!isLoggedIn && <button type="button" className={styles.quickLogin} onClick={quickLogin}>注册 / 登录</button>}
          <button type="button" className={styles.closeBtn} onClick={closeMembership} aria-label="关闭会员中心">✕</button>
        </div>

        {testMode && (
          <div className={styles.testBanner}>
            <span>测试模式 · 仅本地演示，请勿转账</span>
            {isTestUser && (
              <>
                <span className={styles.testAccountTag}>测试账号：{String(user.id).replace(/^test:/, '')}</span>
                <button type="button" className={styles.testSwitch} onClick={async () => { setModalTab('buy'); await logoutTestUser(); }}>切换</button>
              </>
            )}
          </div>
        )}

        {preview ? <div className={styles.statusCard}>
          <div className={styles.statusLeft}>
            <strong>{user ? '已登录' : '使用邮箱注册或登录'}</strong>
            <span className={styles.statusHint}>{user?.email || '新用户验证邮箱即可注册，已有账号也可使用密码登录。'}</span>
          </div>
        </div> : <div className={styles.statusCard}>
          <div className={styles.statusLeft}>
            <div className={styles.balanceRow}>
              <span className={styles.balanceNum}>{isMember ? usesLeft(balance) : (status.trialRemaining ?? '—')}</span>
              <span className={styles.balanceUnit}>{isMember ? '次研究可用' : '次免费体验可用'}</span>
              <span className={`${styles.badge} ${isMember ? styles.badgeMember : styles.badgeFree}`}>
                {isMember ? '年度会员' : (isLoggedIn ? '免费用户' : '未登录')}
              </span>
            </div>
            <div className={styles.statusHint}>
              {isMember
                ? `有效期至 ${fmtDate(account.membershipExpiresAt)}，剩余 ${account.daysLeft} 天`
                : `本浏览器共 ${TRIAL_LIMIT} 次免费体验，无需注册。`}
            </div>
          </div>
        </div>}

        {!preview && <div className={styles.tabs} role="tablist" aria-label="会员中心栏目">
          {[
            ['overview', '会员权益'],
            ['buy', '开通 / 续费'],
            ...(status.codeAdmin ? [['admin', '发码管理']] : []),
            ...(isLoggedIn ? [['orders', '我的订单']] : []),
          ].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={modalTab === id} className={`${styles.tab}${modalTab === id ? ` ${styles.tabActive}` : ''}`} onClick={() => setModalTab(id)}>
              {label}
            </button>
          ))}
        </div>}

        <div className={styles.content}>
          {error && <div className={`${styles.alert} ${styles.alertError}`}>{error}</div>}
          {paywallText && modalTab === 'buy' && <div className={`${styles.alert} ${styles.alertInfo}`}>{paywallText}</div>}

          {(preview || modalTab === 'overview') && (
            <>
              <div className={styles.section}>
                <div className={styles.sectionTitle}>会员方案</div>
                {MemberPlanCard}
                {preview ? <p className={styles.payNote}>年度会员暂未开放购买，注册和登录均免费。</p> :
                <button type="button" className={styles.primaryBtn} style={{ marginTop: 10 }} onClick={() => setModalTab('buy')}>
                  {isMember ? '续费年度会员' : '立即开通年度会员'}
                </button>}
              </div>

              <div className={styles.section}>
                <div className={styles.sectionTitle}>会员权益</div>
                <ul className={styles.benefitList}>
                  <li><strong>按轮计次</strong>　一次圆桌讨论或一次多步早餐解读只计 1 次。新追问另计 1 次，回看历史免费。</li>
                  <li><strong>跨设备使用</strong>　登录同一账号即可共用会员次数。会员使用自己的 API Key 不扣次数。</li>
                  <li><strong>续费规则</strong>　提前续费从原到期日顺延，剩余次数累加。到期后未用次数失效。</li>
                  <li>自选股行情、指数脱水和每日知识点继续免费。研究内容仅供参考。</li>
                </ul>
              </div>
            </>
          )}

          {!preview && modalTab === 'buy' && (
            <>
              <div className={styles.section}>
                <div className={styles.sectionTitle}>会员方案</div>
                {MemberPlanCard}
              </div>

              <div className={styles.section}>
                {manual && isLoggedIn && <RedeemMembership key={user.id} />}
                {manual && !isLoggedIn && !showLoginGuide && <>
                  <p className={styles.sectionDesc}>登录后扫码付款，再添加微信发送付款截图领取兑换码。已有兑换码可直接开通。</p>
                  <button type="button" className={styles.primaryBtn} onClick={startPay}>注册或登录后开通</button>
                </>}
                {!manual && <div className={styles.sectionTitle}>支付方式</div>}
                {!manual && !channel && <p className={styles.payNote} role="status">{loading ? '正在读取支付方式…' : '在线支付暂未开放，当前无法下单。'}</p>}
                <div className={styles.providerRow}>
                  {providers.map(id => (
                    <button key={id} type="button" aria-pressed={channel === id} disabled={payLoading || mockLoading}
                      className={`${styles.providerBtn}${channel === id ? ' ' + styles.providerBtnActive : ''}`}
                      onClick={() => { setProvider(id); setCheckout(null); setPayError(''); setPaySuccess(''); setShowLoginGuide(false); setPendingCheckout(false); }}>
                      {id === 'wechat' ? '微信支付' : '支付宝'}
                    </button>
                  ))}
                </div>
                {channel && !checkout && !showLoginGuide && (
                  <button type="button" style={{ marginTop: 12 }} className={styles.primaryBtn} onClick={startPay} disabled={payLoading || !selectedPlan}>
                    {payLoading ? '正在创建订单…' : (isLoggedIn ? `立即支付 ${selectedPlan?.priceLabel || ''}` : '注册或登录后购买')}
                  </button>
                )}

                {!isLoggedIn && showLoginGuide && (
                  <div className={styles.loginGuide}>
                    <strong>下单前请先登录</strong>
                    <p className={styles.payNote}>测试模式：输入测试账号（如 tester-a），登录后继续开通。</p>
                    <div className={styles.inputRow}>
                      <input
                        className={styles.input}
                        value={testIdInput}
                        onChange={(e) => setTestIdInput(e.target.value)}
                        placeholder="测试账号（如 tester-a）"
                        maxLength={40}
                      />
                      <button type="button" className={styles.primaryBtn} style={{ width: 'auto', flex: '0 0 auto' }} onClick={doTestLoginAndContinue} disabled={testLoginBusy}>
                        {testLoginBusy ? '登录中…' : '登录并继续'}
                      </button>
                    </div>
                  </div>
                )}

                {payError && <div className={`${styles.alert} ${styles.alertError}`}>{payError}</div>}
                {paySuccess && <div className={`${styles.alert} ${styles.alertOk}`}>{paySuccess}</div>}

                {checkout && !(checkout.paid || checkout.order?.status === 'paid') && (
                  <div className={styles.qrCard}>
                    {checkout.qrDataUrl && <img className={styles.qrImage} src={checkout.qrDataUrl} alt={`${channel === 'wechat' ? '微信' : '支付宝'}支付二维码`} />}
                    <div className={styles.qrHint}>
                      {checkout.mock ? '测试模式：点击下方按钮模拟支付成功' : `请使用${channel === 'wechat' ? '微信' : '支付宝'}扫码支付`}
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

              </div>
            </>
          )}

          {modalTab === 'admin' && status.codeAdmin && <CodeAdmin key={user.id} />}
          {!preview && modalTab === 'orders' && isLoggedIn && (
            <div className={styles.ledgerList}>
              {!status.orders?.length && <div className={styles.empty}>暂无会员订单</div>}
              {status.orders?.map(order => (
                <div key={order.id} className={styles.ledgerRow}>
                  <div className={styles.ledgerMain}>
                    <strong>年度会员 · ¥{(order.amountCents / 100).toFixed(2)}</strong>
                    <span>{order.provider === 'manual' ? '人工核账 · 兑换码开通' : order.provider === 'wechat' ? '微信支付' : '支付宝'} · {fmtTime(order.paidAt || order.createdAt)}</span>
                    <span>{order.outTradeNo}</span>
                  </div>
                  <strong>{orderLabels[order.status] || order.status}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
