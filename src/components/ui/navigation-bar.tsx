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
const iconSize = 24;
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
  const hasLeftIconAction = !!onLeftIconPress;
  const rightSymbol = showRightIcon && rightIcon ? getIconSymbol(rightIcon) : undefined;
  const hasRightIconAction = !!onRightIconPress;

  return (
    <Animated.View style={[styles.bar, heightStyle]}>
      <View style={leftText ? styles.textSlot : styles.iconSlot}>
        {leftText ? (
          <Pressable accessibilityRole="button" aria-disabled={leftTextDisabled || !onLeftTextPress}
            disabled={leftTextDisabled || !onLeftTextPress} onPress={onLeftTextPress} hitSlop={LayoutSpacing.sm}>
            <Text style={[styles.actionText, leftTextDisabled && styles.actionDisabled]}>{leftText}</Text>
          </Pressable>
        ) : leftSymbol && (
          <Pressable
            accessibilityRole={hasLeftIconAction ? 'button' : undefined}
            accessibilityLabel={hasLeftIconAction ? leftIconAccessibilityLabel : undefined}
            accessible={hasLeftIconAction}
            aria-disabled={hasLeftIconAction ? leftIconDisabled : undefined}
            disabled={!hasLeftIconAction || leftIconDisabled}
            onPress={onLeftIconPress}
            style={styles.iconSlot}>
            <Icon
              symbol={leftSymbol}
              size={iconSize}
              color={leftIconDisabled ? LightColors.buttonDisabled : LightColors.primary}
            />
          </Pressable>
        )}
      </View>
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
        {rightAction ?? (rightLoading ? <ActivityIndicator accessibilityLabel="儲存中" color={LightColors.primary} /> : rightSymbol && (
          <Pressable
            accessibilityRole={hasRightIconAction ? 'button' : undefined}
            accessibilityLabel={hasRightIconAction ? rightIconAccessibilityLabel : undefined}
            accessible={hasRightIconAction}
            aria-disabled={hasRightIconAction ? rightIconDisabled : undefined}
            disabled={!hasRightIconAction || rightIconDisabled}
            onPress={onRightIconPress}
            style={styles.iconSlot}>
            <Icon
              symbol={rightSymbol}
              size={iconSize}
              color={rightIconDisabled ? LightColors.buttonDisabled : LightColors.primary}
            />
          </Pressable>
        ))}
      </View>
    </Animated.View>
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
    width: iconSize,
    height: iconSize,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
