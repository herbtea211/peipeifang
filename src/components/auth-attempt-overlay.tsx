import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BorderRadius, LayoutSpacing, LightColors, Typography } from '@/constants/theme';

export function AuthAttemptOverlay({ terminal }: { terminal: boolean }) {
  return (
    <Modal transparent presentationStyle="overFullScreen" statusBarTranslucent navigationBarTranslucent
      onRequestClose={() => {}}>
      <View style={styles.overlay} accessibilityViewIsModal>
        <View style={styles.panel} accessible accessibilityRole={terminal ? 'alert' : 'progressbar'}
          accessibilityLiveRegion="polite"
          accessibilityLabel={terminal ? '請完全關閉APP後重新啟動' : 'Loading...'}>
          {terminal ? (
            <ThemedText style={styles.label}>{'請完全關閉APP後\n重新啟動'}</ThemedText>
          ) : (
            <>
              <ActivityIndicator size="large" color={LightColors.primary} />
              <ThemedText style={styles.label}>Loading...</ThemedText>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(28, 28, 30, 0.32)',
  },
  panel: {
    width: 128, minHeight: 128, maxWidth: '100%', borderRadius: BorderRadius.xl,
    alignItems: 'center', justifyContent: 'center', gap: LayoutSpacing.sm,
    paddingVertical: LayoutSpacing.sm, backgroundColor: LightColors.surface,
  },
  label: { ...Typography.caption, color: LightColors.baseText, textAlign: 'center', fontSize: 15, lineHeight: 20 },
});
