import { createContext, useContext, type ReactNode } from 'react';

export type BottomSheetOptions = { onRequestClose: () => void; customHeader?: boolean };

export const OpenBottomSheetContext = createContext<((content: ReactNode, options?: BottomSheetOptions) => void) | null>(null);

export function useOpenBottomSheet() {
  const open = useContext(OpenBottomSheetContext);
  if (!open) {
    throw new Error('useOpenBottomSheet must be used within MainTabsLayout.');
  }
  return open;
}
