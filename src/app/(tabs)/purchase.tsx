import { useIsFocused, usePreventRemove } from 'expo-router';
import { useContext } from 'react';
import { Platform } from 'react-native';

import { PreviewScreen } from '@/components/preview-screen';
import { Button } from '@/components/ui/button';
import { ThemedText } from '@/components/themed-text';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { BottomSheetContext, useOpenBottomSheet } from '@/hooks/use-bottom-sheet';
import { useRecipeDetailDestination } from '@/hooks/recipe-detail-handoff';
import { RecipeOperationContext } from '@/hooks/recipe-operation-context';

export default function PurchaseScreen() {
  useRecipeDetailDestination();
  const open = useOpenBottomSheet();
  const focused = useIsFocused();
  const { backgroundLocked, isBackgroundLocked, logoutLocked, requestLogout } = useContext(RecipeOperationContext);
  const sheetVisible = useContext(BottomSheetContext)?.visible;
  usePreventRemove(focused && backgroundLocked);
  const locked = backgroundLocked || logoutLocked;

  return (
    <PreviewScreen title="採購" hasBottomTab navigationBar={Platform.OS === 'android' || Platform.OS === 'ios' ? (
      <NavigationBar title="採購" leftText="登出" leftTextDisabled={!focused || locked || !!sheetVisible}
        onLeftTextPress={() => requestLogout()} />
    ) : undefined}>
      <Button
        label="開啟 Sheet"
        disabled={locked}
        showLeftIcon={false}
        onPress={() => { if (!isBackgroundLocked()) open(<ThemedText>採購 Sheet 測試內容</ThemedText>); }}
      />
    </PreviewScreen>
  );
}
