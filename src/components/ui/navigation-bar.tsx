import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { getIconSymbol, Icon } from '@/components/ui/icon';
import { LayoutSpacing, LightColors, Typography } from '@/constants/theme';

export interface NavigationBarProps {
  title?: string;
  showTitle?: boolean;
  titleContent?: ReactNode;
  leftIcon?: string;
  leftText?: string;
  leftTextDisabled?: boolean;
  onLeftTextPress?: () => void;
  leftIconAccessibilityLabel?: string;
  rightIcon?: string;
  rightIconAccessibilityLabel?: string;
  showLeftIcon?: boolean;
  showRightIcon?: boolean;
  leftIconDisabled?: boolean;
  rightIconDisabled?: boolean;
  rightLoading?: boolean;
  rightAction?: ReactNode;
  onLeftIconPress?: () => void;
  onRightIconPress?: () => void;
  scrollY?: number;
}

const defaultHeight = 96;
const shortHeight = 44;
const iconSlotSize = 24;
const iconSize = 28;
const touchTargetSize = 48;
const iconInset = LayoutSpacing.lg + (iconSlotSize - touchTargetSize) / 2;
const heightTransition = { duration: 200, easing: Easing.bezier(0.42, 0, 0.58, 1) };

export function NavigationBar({
  title,
  showTitle = true,
  titleContent,
  leftIcon,
  leftText,
  leftTextDisabled = false,
  onLeftTextPress,
  leftIconAccessibilityLabel,
  rightIcon,
  rightIconAccessibilityLabel,
  showLeftIcon = true,
  showRightIcon = true,
  leftIconDisabled = false,
  rightIconDisabled = false,
  rightLoading = false,
  rightAction,
  onLeftIconPress,
  onRightIconPress,
  scrollY = 0,
}: NavigationBarProps) {
  const targetHeight = scrollY > 0 ? shortHeight : defaultHeight;
  const height = useSharedValue(targetHeight);

  useEffect(() => {
    height.set(withTiming(targetHeight, heightTransition));
  }, [height, targetHeight]);

  const heightStyle = useAnimatedStyle(() => ({ height: height.get() }));
  const leftSymbol = showLeftIcon && leftIcon ? getIconSymbol(leftIcon) : undefined;
  const rightSymbol = showRightIcon && rightIcon ? getIconSymbol(rightIcon) : undefined;

  return (
    <Animated.View style={[styles.bar, heightStyle]}>
      <View style={leftText ? styles.textSlot : styles.iconSlot}>
        {leftText && (
          <Pressable accessibilityRole="button" aria-disabled={leftTextDisabled || !onLeftTextPress}
            disabled={leftTextDisabled || !onLeftTextPress} onPress={onLeftTextPress} hitSlop={LayoutSpacing.sm}>
            <Text style={[styles.actionText, leftTextDisabled && styles.actionDisabled]}>{leftText}</Text>
          </Pressable>
        )}
      </View>
      {!leftText && leftSymbol && (
        <NavigationIconAction side="left" symbol={leftSymbol} label={leftIconAccessibilityLabel}
          disabled={leftIconDisabled} onPress={onLeftIconPress} />
      )}
      <View style={styles.titleSlot}>
        {titleContent ?? (showTitle && title !== undefined && (
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            ellipsizeMode="tail"
            style={styles.title}>
            {title}
          </Text>
        ))}
      </View>
      <View style={rightAction ? styles.actionSlot : leftText ? [styles.textSlot, styles.trailingTextSlot] : styles.iconSlot}>
        {rightAction ?? (rightLoading ? <ActivityIndicator accessibilityLabel="儲存中" color={LightColors.primary} /> : null)}
      </View>
      {rightAction == null && !rightLoading && rightSymbol && (
        <NavigationIconAction side="right" symbol={rightSymbol} label={rightIconAccessibilityLabel}
          disabled={rightIconDisabled} onPress={onRightIconPress} />
      )}
    </Animated.View>
  );
}

function NavigationIconAction({ side, symbol, label, disabled, onPress }: {
  side: 'left' | 'right';
  symbol: NonNullable<ReturnType<typeof getIconSymbol>>;
  label?: string;
  disabled: boolean;
  onPress?: () => void;
}) {
  return (
    <View pointerEvents="box-none" style={[styles.touchSlot, side === 'left' ? styles.leftTouch : styles.rightTouch]}>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={onPress ? label : undefined}
        accessible={!!onPress}
        aria-disabled={onPress ? disabled : undefined}
        disabled={!onPress || disabled}
        onPress={onPress}
        style={styles.touchTarget}>
        <View pointerEvents="none" style={side === 'left' ? styles.leftGlyph : styles.rightGlyph}>
          <Icon symbol={symbol} size={iconSize} color={disabled ? LightColors.buttonDisabled : LightColors.primary} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    width: '100%',
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: LayoutSpacing.lg,
    gap: LayoutSpacing.sm,
  },
  iconSlot: {
    width: iconSlotSize,
    height: iconSlotSize,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Absolute edge targets preserve the title layout and stay inside the animated bar.
  touchSlot: { position: 'absolute', top: 0, bottom: 0, width: touchTargetSize, justifyContent: 'center' },
  leftTouch: { left: 0 },
  rightTouch: { right: 0 },
  touchTarget: { height: '100%', maxHeight: touchTargetSize, alignItems: 'center', justifyContent: 'center' },
  leftGlyph: { transform: [{ translateX: iconInset }] },
  rightGlyph: { transform: [{ translateX: -iconInset }] },
  actionSlot: { flexShrink: 0, alignItems: 'flex-end', justifyContent: 'center' },
  textSlot: { width: LayoutSpacing.xxl + LayoutSpacing.lg, minHeight: 24, justifyContent: 'center' },
  trailingTextSlot: { alignItems: 'flex-end' },
  actionText: { ...Typography.button, color: LightColors.primary },
  actionDisabled: { color: LightColors.buttonDisabled },
  titleSlot: { flex: 1, minWidth: 0 },
  title: {
    ...Typography.title,
    color: LightColors.text,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
