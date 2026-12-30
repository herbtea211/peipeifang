import { createContext, useContext, type ReactNode } from 'react';

export type BottomSheetOptions = { onRequestClose: () => void; onShow?: () => void; customHeader?: boolean };

export const BottomSheetContext = createContext<{
  open: (content: ReactNode, options?: BottomSheetOptions) => void;
  visible: boolean;
} | null>(null);

export function useOpenBottomSheet() {
  const sheet = useContext(BottomSheetContext);
  if (!sheet) {
    throw new Error('useOpenBottomSheet must be used within MainTabsLayout.');
  }
  return sheet.open;
}
