import { ActivityIndicator, Modal, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { LayoutSpacing, LightColors, Typography } from '@/constants/theme';
import type { BackgroundDeletionRecovery } from '@/hooks/use-background-recipe-deletion';

const prompts = {
  confirm: { title: '尚未確認操作結果', action: '重新確認結果' },
  retry: { title: '資料讀取失敗', action: '重試' },
  deleted: { title: '已刪除配方，請返回配方清單', action: '確認' },
};

export function RecipeBackgroundRecovery({ recovery }: { recovery: BackgroundDeletionRecovery | null }) {
  return (
    <Modal visible={recovery !== null} presentationStyle="fullScreen" onRequestClose={() => {}}>
      <SafeAreaProvider>
        <SafeAreaView accessibilityViewIsModal style={styles.page}>
          {recovery?.kind === 'working' ? (
            <ActivityIndicator accessibilityLabel="確認操作狀態中" color={LightColors.primary} />
          ) : recovery && (
            <>
              <ThemedText accessibilityRole="header" style={Typography.title}>
                {prompts[recovery.kind].title}
              </ThemedText>
              <Button
                level="secondary"
                label={prompts[recovery.kind].action}
                showRightIcon={false}
                onPress={recovery.accept}
              />
            </>
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: LayoutSpacing.lg,
    padding: LayoutSpacing.lg, backgroundColor: LightColors.background },
});
