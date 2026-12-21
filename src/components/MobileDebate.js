'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChartNoAxesCombined, ChevronRight, History, Landmark, Layers, RefreshCw, X } from 'lucide-react';
import { MasterAvatar } from './ui';
import { TrialBalance } from './MobileTrial';

const questions = [
  ['英伟达的护城河，未来五年还牢固吗？', '怎么看一家公司的自由现金流？', '降息如何影响银行的盈利能力？'],
  ['比亚迪出海，最大的挑战是什么？', '利润增长，为什么现金流反而减少？', '如何判断一个行业走到了周期底部？'],
  ['贵州茅台的定价权来自哪里？', '高分红能持续多久，要看哪些指标？', '原油价格上涨会影响哪些行业？'],
];
const icons = [ChartNoAxesCombined, Layers, Landmark];

export function QuestionIdeas({ onPick }) {
  const [index, setIndex] = useState(0);
  return (
    <section className="phone-ideas">
      <div className="phone-row">
        <h3>试试这样问</h3>
        <button type="button" onClick={() => setIndex((index + 1) % questions.length)}><RefreshCw size={14} />换一批</button>
      </div>
      {questions[index].map((question, i) => {
        const Icon = icons[i];
        return (
          <button type="button" className="phone-question" key={question} onClick={() => onPick(question)}>
            <Icon size={18} />{question}<ArrowUpRight size={16} />
          </button>
        );
      })}
    </section>
  );
}

export function QuickDebate({ marketIdea, members, busy, question, onChange, onChoose, onSubmit, recent, onResume }) {
  const field = useRef(null);
  const [idea, setIdea] = useState(0);
  const suggestions = questions.flat();
  const suggestion = idea === 0 && marketIdea ? marketIdea : suggestions[idea];
  return (
    <section className="quick-debate" aria-label="大师 PK 快捷讨论">
      <div className="quick-composer">
        <svg className="debate-waves" viewBox="0 0 360 160" preserveAspectRatio="none" aria-hidden="true">
          {Array.from({ length: 20 }, (_, i) => (
            <path key={i} d={`M ${80 + i * 8} 170 C 220 ${158 - i * 5}, 270 ${-46 + i * 5}, 375 ${-8 + i * 4}`} />
          ))}
        </svg>
        <div className="quick-heading"><strong>投资圆桌</strong><TrialBalance /></div>
        <textarea ref={field} rows={2} aria-label="向大师提问" value={question} disabled={busy}
          placeholder={busy ? '大师们正在讨论中…' : '今天想和大师聊什么？'}
          onChange={e => onChange(e.target.value)} />
        <div className="phone-row">
          <button type="button" className="quick-members" aria-label="选择讨论成员" disabled={busy} onClick={onChoose}>
            <span>{members.slice(0, 4).map(master => <MasterAvatar key={master.id} master={master} size={29} />)}</span>
            {members.length ? members.length + ' 位大师' : '自动匹配'}<ChevronRight size={14} />
          </button>
          <button type="button" className="quick-send" onClick={() => {
            if (busy) onResume();
            else if (question.trim()) onSubmit();
            else field.current?.focus();
          }}>
            {busy ? '查看讨论' : members.length === 1 ? '发起单聊' : '发起讨论'}<ArrowUpRight size={17} />
          </button>
        </div>
      </div>
      {!busy && !question && !recent && (
        <div className="quick-idea">
          <button type="button" onClick={() => { onChange(suggestion); field.current?.focus(); }}>
            <span>试试</span>{suggestion}
          </button>
          <button type="button" aria-label="换个问题" onClick={() => setIdea((idea + 1) % suggestions.length)}><RefreshCw size={15} /></button>
        </div>
      )}
      {recent && <button type="button" className="quick-resume" onClick={onResume}>
        <History size={15} />{busy ? '讨论中' : '继续讨论'}<span>{recent}</span><ChevronRight size={15} />
      </button>}
    </section>
  );
}

// Reuse the desktop filters, profile actions and selection state in a modal sheet.
export function DebateRoster({ children, members, reading, onProfile, open, setOpen }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (!open) return;
    const sheet = dialog.current;
    const mobile = window.matchMedia('(max-width: 900px)');
    const close = () => sheet.close();
    sheet.showModal();
    mobile.addEventListener('change', close);
    return () => mobile.removeEventListener('change', close);
  }, [open]);

  return (
    <>
      {!reading && (
        <section className="phone-start">
          <div className="phone-row">
            <h3>本场成员 <small>{members.length} 位</small></h3>
            <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog">选择大师<ChevronRight size={16} /></button>
          </div>
          {members.length ? (
            <div className="phone-roster" aria-label="已选大师">
              {members.map(master => (
                <button type="button" key={master.id} onClick={() => onProfile(master)} aria-label={master.name + '的资料'}>
                  <MasterAvatar master={master} size={46} />
                  <span>{master.id === 'crocodile' ? '鱼大' : master.name.split('·').at(-1)}</span>
                </button>
              ))}
            </div>
          ) : (
            <button type="button" className="phone-auto" onClick={() => setOpen(true)}>提问时自动匹配，也可以手动选择</button>
          )}
        </section>
      )}
      {open ? (
        <dialog ref={dialog} aria-label="选择大师" className="phone-sheet phone-picker" onClose={() => setOpen(false)}
          onClick={event => {
            if (event.target === event.currentTarget || event.target.closest('.invite-entry, .master-more-btn')) dialog.current.close();
          }}>
          <div>
            <div className="phone-row">
              <h3>选择大师</h3>
              <button type="button" aria-label="关闭" onClick={() => dialog.current.close()}><X size={20} /></button>
            </div>
            <p>选一位单聊，多位讨论。清空后将按问题自动匹配。</p>
            <aside className="sidebar">{children}</aside>
            <button type="button" className="phone-done" onClick={() => dialog.current.close()}>
              {members.length ? `完成 · 已选 ${members.length} 位` : '自动匹配'}
            </button>
          </div>
        </dialog>
      ) : <aside className="sidebar">{children}</aside>}
    </>
  );
}
