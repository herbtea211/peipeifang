import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { BorderRadius, LayoutSpacing, LightColors, MaxContentWidth } from '@/constants/theme';

type BottomSheetProps = {
  visible: boolean;
  customHeader?: boolean;
  onClose: () => void;
  onShow?: () => void;
  children: ReactNode;
};

export function BottomSheet({ visible, onClose, onShow, children, customHeader }: BottomSheetProps) {
  const [lastSheet, setLastSheet] = useState({ children, customHeader });
  if (visible && (lastSheet.children !== children || lastSheet.customHeader !== customHeader)) {
    setLastSheet({ children, customHeader });
  }
  const custom = visible ? customHeader : lastSheet.customHeader;
  return (
    <Modal
      visible={visible}
      transparent
      animationType={custom ? 'slide' : 'none'}
      onRequestClose={onClose}
      onShow={onShow}
      statusBarTranslucent
      navigationBarTranslucent>
      <SafeAreaProvider>
        <SafeAreaView edges={['top']} style={styles.overlay}>
          <KeyboardAvoidingView enabled={custom} behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.position}>
            <ThemedView
              accessibilityViewIsModal
              style={[styles.surface, custom && styles.customSurface]}>
              <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.body, custom && styles.customBody]}>
                <ScrollView keyboardShouldPersistTaps={custom ? 'handled' : undefined} contentContainerStyle={styles.content}>
                  {visible ? children : lastSheet.children}
                </ScrollView>
                {!custom && (
                  <Button level="secondary" label="關閉 Sheet" showRightIcon={false} onPress={onClose} />
                )}
              </SafeAreaView>
            </ThemedView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  position: { flex: 1, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  customBody: { padding: 0, flex: 1 },
  customSurface: { height: '92%', maxHeight: '92%', backgroundColor: LightColors.background },
  surface: {
    width: '100%',
    maxWidth: MaxContentWidth,
    maxHeight: '90%',
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    overflow: 'hidden',
  },
  body: { padding: LayoutSpacing.xl, gap: LayoutSpacing.lg, flexShrink: 1 },
  content: { gap: LayoutSpacing.lg },
});
