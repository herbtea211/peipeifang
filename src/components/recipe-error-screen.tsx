import { Image } from 'expo-image';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LayoutSpacing, LightColors, Spacing, Typography } from '@/constants/theme';

export function RecipeErrorScreen({ retrying, onRetry, embedded = false }: {
  retrying: boolean; onRetry: () => void; embedded?: boolean;
}) {
  return (
    <SafeAreaView edges={embedded ? [] : undefined} style={[styles.page, embedded && styles.embedded]}>
      <Image source={require('../../assets/images/recipes/read-error.png')} style={styles.image} contentFit="contain" />
      <Text style={styles.message}>
        抱歉～未正常更新，請
        <Text
          accessibilityRole="button"
          accessibilityState={{ disabled: retrying, busy: retrying }}
          onPress={retrying ? undefined : onRetry}
          style={styles.retry}>
          重試
        </Text>
        一次
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    paddingTop: Spacing.six + LayoutSpacing.xl,
    paddingHorizontal: LayoutSpacing.lg,
    backgroundColor: LightColors.background,
  },
  image: { width: '100%', maxWidth: 352, aspectRatio: 1 },
  embedded: { paddingTop: LayoutSpacing.lg },
  message: { ...Typography.body, color: LightColors.text, textAlign: 'center', marginTop: -LayoutSpacing.xxl },
  retry: { color: LightColors.primary, textDecorationLine: 'underline' },
});
