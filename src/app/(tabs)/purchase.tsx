import { useIsFocused, usePreventRemove } from 'expo-router';
import { useContext } from 'react';

import { PreviewScreen } from '@/components/preview-screen';
import { Button } from '@/components/ui/button';
import { ThemedText } from '@/components/themed-text';
import { useOpenBottomSheet } from '@/hooks/use-bottom-sheet';
import { useRecipeDetailDestination } from '@/hooks/recipe-detail-handoff';
import { RecipeOperationContext } from '@/hooks/recipe-operation-context';

export default function PurchaseScreen() {
  useRecipeDetailDestination();
  const open = useOpenBottomSheet();
  const focused = useIsFocused();
  const { backgroundLocked, isBackgroundLocked } = useContext(RecipeOperationContext);
  usePreventRemove(focused && backgroundLocked);

  return (
    <PreviewScreen title="採購" hasBottomTab>
      <Button
        label="開啟 Sheet"
        disabled={backgroundLocked}
        showLeftIcon={false}
        onPress={() => { if (!isBackgroundLocked()) open(<ThemedText>採購 Sheet 測試內容</ThemedText>); }}
      />
    </PreviewScreen>
  );
}
