import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { ThemedText } from '@/components/themed-text';
import { LayoutSpacing, LightColors, Typography } from '@/constants/theme';

export function AuthStart({ failed, onRetry, onReady }: {
  failed: boolean;
  onRetry: () => void;
  onReady: () => void;
}) {
  const { top } = useSafeAreaInsets();
  const [laidOut, setLaidOut] = useState(false);
  const [imageSettled, setImageSettled] = useState(false);

  useEffect(() => {
    if (!laidOut || !imageSettled) return;
    const frame = requestAnimationFrame(onReady);
    return () => cancelAnimationFrame(frame);
  }, [imageSettled, laidOut, onReady]);

  return (
    <View style={[styles.screen, { paddingTop: top + LayoutSpacing.xl }]} onLayout={() => setLaidOut(true)}>
      <Image
        source={require('@/assets/images/auth/start.png')}
        style={styles.image}
        resizeMode="contain"
        onLoadEnd={() => setImageSettled(true)}
      />
      <View style={styles.status}>
        {failed ? (
          <>
            <ThemedText accessibilityLiveRegion="polite" style={Typography.button}>啟動失敗，請重試</ThemedText>
            <Button label="重試" showLeftIcon={false} onPress={onRetry} />
          </>
        ) : (
          <>
            <ActivityIndicator color={LightColors.primary} accessibilityLabel="啟動中" />
            <ThemedText style={Typography.button}>啟動中，請稍候</ThemedText>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', backgroundColor: LightColors.background },
  image: { width: '100%', maxWidth: Platform.OS === 'android' ? 240 : 360, aspectRatio: 1, alignSelf: 'center' },
  status: { alignItems: 'center', gap: LayoutSpacing.md },
});
