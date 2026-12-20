'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import SponsorModal from './SponsorModal';

const SponsorContext = createContext(null);

export function SponsorProvider({ children }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('sponsor');

  const openSponsor = useCallback((nextMode = 'sponsor') => {
    setMode(nextMode === 'reward' ? 'reward' : 'sponsor');
    setOpen(true);
  }, []);
  const closeSponsor = useCallback(() => setOpen(false), []);

  const value = useMemo(() => ({
    open,
    mode,
    openSponsor,
    closeSponsor,
  }), [open, mode, openSponsor, closeSponsor]);

  return (
    <SponsorContext.Provider value={value}>
      {children}
      <SponsorModal open={open} mode={mode} onClose={closeSponsor} />
    </SponsorContext.Provider>
  );
}

export function useSponsor() {
  const context = useContext(SponsorContext);
  return context || {
    open: false,
    mode: 'sponsor',
    openSponsor: () => {},
    closeSponsor: () => {},
  };
}

export default SponsorProvider;
