import { useEffect } from 'react';

import { showAlert } from '@/utils/alert';

export function RecipeUpdateNotice({ message = '資料更新失敗', onDismiss }: { message?: string; onDismiss: () => void }) {
  useEffect(() => {
    showAlert(message, undefined, [{ text: '確定', onPress: onDismiss }]);
  }, [message, onDismiss]);
  return null;
}
