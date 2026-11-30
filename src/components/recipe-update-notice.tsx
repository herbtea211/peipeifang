import { useEffect } from 'react';

import { showAlert } from '@/utils/alert';

export function RecipeUpdateNotice({ onDismiss }: { onDismiss: () => void }) {
  useEffect(() => {
    showAlert('資料更新失敗', undefined, [{ text: '確定', onPress: onDismiss }]);
  }, [onDismiss]);
  return null;
}
