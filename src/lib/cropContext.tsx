import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {db} from './db';
import type {CropCode} from '../types/mandi';

export type CropFilter = 'all' | CropCode;

export const ALL_CROPS: CropCode[] = ['kanak', 'jhona', 'makki'];

interface CropContextValue {
  crop: CropFilter;
  setCrop: (next: CropFilter) => Promise<void>;
  isSingleCrop: boolean;
  singleCrop: CropCode | null;
  cropReady: boolean;
}

const CropContext = createContext<CropContextValue>({
  crop: 'all',
  setCrop: async () => {},
  isSingleCrop: false,
  singleCrop: null,
  cropReady: true,
});

function isValidCropFilter(val: unknown): val is CropFilter {
  return val === 'all' || val === 'kanak' || val === 'jhona' || val === 'makki';
}

export const CropProvider: React.FC<{
  activeFirmId: string;
  children: React.ReactNode;
}> = ({activeFirmId, children}) => {
  const [crop, setCropState] = useState<CropFilter>('all');
  const [cropReady, setCropReady] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    setCropReady(false);
    const loadPref = async () => {
      try {
        const saved = await db.getPref<CropFilter>(`selected_crop_${activeFirmId}`, 'all');
        if (!cancelled) {
          setCropState(isValidCropFilter(saved) ? saved : 'all');
          setCropReady(true);
        }
      } catch {
        if (!cancelled) {
          setCropState('all');
          setCropReady(true);
        }
      }
    };
    void loadPref();
    return () => {
      cancelled = true;
    };
  }, [activeFirmId]);

  const setCrop = useCallback(
    async (next: CropFilter) => {
      setCropState(next);
      try {
        await db.setPref(`selected_crop_${activeFirmId}`, next);
      } catch {
        // ignore pref storage failure
      }
    },
    [activeFirmId]
  );

  return (
    <CropContext.Provider
      value={{
        crop,
        setCrop,
        isSingleCrop: crop !== 'all',
        singleCrop: crop === 'all' ? null : crop,
        cropReady,
      }}
    >
      {children}
    </CropContext.Provider>
  );
};

export function useCrop(): CropContextValue {
  return useContext(CropContext);
}
