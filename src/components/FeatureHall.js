'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronRight, CircleMinus, CirclePlus, Search, SlidersHorizontal, X } from 'lucide-react';
import { MAX_SHORTCUTS, searchCatalog, shortcutsFor } from '../lib/mobileCatalog.mjs';
import { useComplianceMode } from './ComplianceModeProvider';
import ContactEntry from './ContactEntry';
import NavIcon from './Icons';
import MobileMarkets from './MobileMarkets';

const storageKey = 'thinktank_mobile_shortcuts';

function Directory({ items, onSelect }) {
  const groups = [...new Set(items.map(item => item.group))];
  return groups.map(group => (
    <section className="catalog-group" key={group}>
      <h2>{group}</h2>
      {items.filter(item => item.group === group).map(item => (
        <button type="button" key={item.id} data-feature={item.id} onClick={() => onSelect(item.id)}>
          <NavIcon id={item.id} size={22} />
          <span>{item.name}<small>{item.desc}</small></span>
          <ChevronRight size={18} />
        </button>
      ))}
    </section>
  ));
}

export default function FeatureHall({ items, onSwitch, home, openFish, onMarketIdea, children }) {
  const { enabled: compliance } = useComplianceMode();
  const [query, setQuery] = useState('');
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState([]);
  const editor = useRef(null);
  const search = useRef(null);
  useEffect(() => {
    try { setSaved(JSON.parse(localStorage.getItem(storageKey))); } catch { /* use defaults */ }
    const media = window.matchMedia('(max-width: 900px)');
    const close = () => editor.current?.close();
    media.addEventListener('change', close);
    return () => media.removeEventListener('change', close);
  }, []);

  const shortcuts = shortcutsFor(items, saved);
  const selected = shortcutsFor(items, draft);
  const editorItems = [
    ...selected.map(id => items.find(item => item.id === id)),
    ...items.filter(item => item.id !== 'ask' && !selected.includes(item.id)),
  ];
  const more = items.filter(item => item.id !== 'ask' && !shortcuts.includes(item.id));
  const research = !compliance && '公司深研 上市公司研究 财报 研究报告'.includes(query.trim());
  const results = query.trim() ? searchCatalog(items, query) : null;
  const select = id => {
    search.current.blur();
    onSwitch(id);
  };
  const reset = () => {
    setQuery('');
    window.scrollTo(0, 0);
  };
  const save = () => {
    setSaved(selected);
    try { localStorage.setItem(storageKey, JSON.stringify(selected)); } catch { /* session only */ }
    editor.current.close();
  };

  return (
    <main className="phone-catalog" aria-label="功能首页">
      {!results && (
        <>
          {children}
          <MobileMarkets onMarketIdea={onMarketIdea} home={home} onSwitch={select} openFish={openFish} />
          <section className="catalog-common">
            <div className="phone-row">
              <h2>我的常用</h2>
              <button type="button" aria-haspopup="dialog" onClick={() => {
                setDraft(shortcuts);
                editor.current.showModal();
                editor.current.scrollTop = 0;
              }}><SlidersHorizontal size={15} />编辑</button>
            </div>
            <div className="catalog-shortcuts">
              {shortcuts.map(id => {
                const item = items.find(entry => entry.id === id);
                return (
                  <button type="button" key={id} data-feature={id} aria-label={item.name} onClick={() => select(id)}>
                    <span><NavIcon id={id} size={24} /></span>{item.short}
                  </button>
                );
              })}
            </div>
            {!shortcuts.length && <p>点「编辑」添加常用功能</p>}
          </section>
        </>
      )}
      <div className="catalog-search" role="search">
        <Search size={19} />
        <input id="mobile-feature-search" ref={search} type="search" aria-label="搜索功能" placeholder="搜索功能，如财报、行业、新闻"
          value={query} enterKeyHint="search" onChange={e => { setQuery(e.target.value); window.scrollTo(0, 0); }}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter' && !research && results?.length === 1) select(results[0].id);
            if (e.key === 'Escape') reset();
          }} />
        {query && <button type="button" aria-label="清空搜索" onClick={reset}><X size={18} /></button>}
      </div>
      {research && <a href="/research/index.html" className="phone-row" style={{color:'inherit', textDecoration:'none', padding:'14px 4px'}}>
        <strong>公司深研</strong><span>读懂生意与财报 ›</span>
      </a>}
      {results ? (
        <>
          <div className="phone-row">
            <strong role="status">{results.length || research ? '找到 ' + (results.length + Number(research)) + ' 个功能' : '没有找到相关功能'}</strong>
            <button type="button" onClick={reset}>查看全部</button>
          </div>
          <Directory items={results} onSelect={select} />
        </>
      ) : (
        <>
          <Directory items={more} onSelect={select} />
          <div className="phone-support"><ContactEntry /></div>
        </>
      )}
      <dialog className="phone-sheet catalog-editor" aria-label="编辑常用功能" ref={editor}
        onClick={e => { if (e.target === e.currentTarget) editor.current.close(); }}>
        <div>
          <div className="phone-row">
            <button type="button" onClick={() => editor.current.close()}>取消</button>
            <h3>我的常用 <small>{selected.length} / {MAX_SHORTCUTS}</small></h3>
            <button type="button" onClick={save}>完成</button>
          </div>
          <p role="status">{selected.length === MAX_SHORTCUTS ? '常用已满，先移除一项再添加' : '按添加顺序排列，最多选 4 个'}</p>
          {editorItems.map(item => {
            const active = selected.includes(item.id);
            return (
              <button type="button" key={item.id} className="phone-setting" aria-pressed={active}
                disabled={!active && selected.length === MAX_SHORTCUTS}
                onClick={() => setDraft(active ? selected.filter(id => id !== item.id) : [...selected, item.id])}>
                <NavIcon id={item.id} />{item.name}
                {active ? <CircleMinus size={20} /> : <CirclePlus size={20} />}
              </button>
            );
          })}
        </div>
      </dialog>
    </main>
  );
}
