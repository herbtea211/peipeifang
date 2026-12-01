import { useImperativeHandle, type Ref } from 'react';
import { Platform } from 'react-native';

import type { NotifyRecipe } from '@/hooks/recipe-notice-context';
import { showAlert } from '@/utils/alert';

export function RecipeUpdateNotice({ ref }: { ref: Ref<NotifyRecipe> }) {
  useImperativeHandle(ref, () => (message, action) => {
    if (!action) {
      showAlert(message, undefined, [{ text: '確定' }]);
      return;
    }

    showAlert(message, Platform.OS === 'web'
      ? `選擇確定以${action.label}，或選擇取消以關閉。`
      : undefined, [
      { text: action.cancelLabel ?? '取消', style: 'cancel' },
      { text: action.label, onPress: action.onPress },
    ]);
  }, []);
  return null;
}
