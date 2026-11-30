import { Host, SnackbarHost, type SnackbarHostRef } from '@expo/ui/jetpack-compose';
import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';

export function RecipeUpdateNotice({ onDismiss }: { onDismiss: () => void }) {
  const host = useRef<SnackbarHostRef>(null);

  useEffect(() => {
    let active = true;
    void host.current?.showSnackbar({ message: '資料更新失敗', duration: 'long' })
      .then(() => { if (active) onDismiss(); }, () => { if (active) onDismiss(); });
    return () => { active = false; };
  }, [onDismiss]);

  return (
    <Host colorScheme="light" matchContents={{ vertical: true }} style={styles.host}>
      <SnackbarHost ref={host} />
    </Host>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
