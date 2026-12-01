import { Host, SnackbarHost, type SnackbarHostRef } from '@expo/ui/jetpack-compose';
import { useImperativeHandle, useRef, type Ref } from 'react';
import { StyleSheet } from 'react-native';

import type { NotifyRecipe } from '@/hooks/recipe-notice-context';

export function RecipeUpdateNotice({ ref }: { ref: Ref<NotifyRecipe> }) {
  const host = useRef<SnackbarHostRef>(null);

  useImperativeHandle(ref, () => (message, action) => {
    void host.current?.showSnackbar({ message, actionLabel: action?.label, duration: 'long' }).then(
      (result) => { if (result === 'actionPerformed') action?.onPress(); },
      () => { /* The native host may be disposed while showing a notice. */ },
    );
  }, []);

  return (
    <Host colorScheme="light" matchContents={{ vertical: true }} style={styles.host}>
      <SnackbarHost ref={host} />
    </Host>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
