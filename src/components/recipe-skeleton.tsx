import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';

import { BorderRadius, LayoutSpacing, LightColors, Typography } from '@/constants/theme';

export function RecipeSkeleton({ page, label = '讀取配方' }: {
  page: 'index' | 'detail' | 'edit';
  label?: string;
}) {
  const [opacity] = useState(() => new Animated.Value(1));
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      changed = true;
      setReduceMotion(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active && !changed) setReduceMotion(enabled);
    }, () => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    opacity.setValue(1);
    if (reduceMotion) return;
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.45, duration: 650, useNativeDriver: true, isInteraction: false }),
      Animated.timing(opacity, { toValue: 1, duration: 650, useNativeDriver: true, isInteraction: false }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [opacity, reduceMotion]);

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} aria-busy={true}
      pointerEvents="none">
      <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" style={[styles.content, { opacity }]}>
        {page === 'edit' && <View style={styles.field} />}
        {page !== 'index' && (
          <View style={styles.row}>
            <View style={[styles.field, styles.quantity]} />
            <View style={styles.unit} />
          </View>
        )}
        {page === 'edit' && <View style={styles.materialButton} />}
        <View style={styles.list}>
          {[0, 1, 2].map((row) => (
            <View key={row} style={styles.listRow}>
              <View style={styles.line} />
              {page !== 'index' && <View style={styles.unit} />}
            </View>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: LayoutSpacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: LayoutSpacing.lg },
  field: { height: LayoutSpacing.xl * 2, borderRadius: BorderRadius.full, backgroundColor: LightColors.backgroundSelected },
  quantity: { flex: 1 },
  unit: { width: LayoutSpacing.xl * 2, height: Typography.body.lineHeight, borderRadius: BorderRadius.xs, backgroundColor: LightColors.backgroundSelected },
  materialButton: { alignSelf: 'center', marginTop: LayoutSpacing.xxl, width: '40%', height: LayoutSpacing.xl * 2, borderRadius: BorderRadius.full, backgroundColor: LightColors.backgroundSelected },
  list: { borderRadius: BorderRadius.lg, backgroundColor: LightColors.surface },
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: LayoutSpacing.lg, paddingVertical: LayoutSpacing.md },
  line: { width: '45%', height: Typography.body.lineHeight, borderRadius: BorderRadius.xs, backgroundColor: LightColors.backgroundSelected },
});
