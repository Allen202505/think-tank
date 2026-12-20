'use client';

import { useLayoutEffect, useRef } from 'react';

// The list and its detail share document scrolling. Preserve the list offset
// before React hides it (the browser may clamp scrollY during layout).
export default function useMobileDetail(detail) {
  const root = useRef(null);
  const listTop = useRef(0);
  const previous = useRef(detail);
  useLayoutEffect(() => {
    const visible = () => root.current?.getClientRects().length && window.matchMedia('(max-width: 900px)').matches;
    if (detail !== previous.current && visible()) window.scrollTo(0, detail ? 0 : listTop.current);
    previous.current = detail;
    if (detail) return;
    const remember = () => { if (visible()) listTop.current = window.scrollY; };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [detail]);
  return root;
}
