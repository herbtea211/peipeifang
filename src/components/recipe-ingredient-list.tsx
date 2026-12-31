import * as Haptics from 'expo-haptics';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { getIconSymbol, Icon } from '@/components/ui/icon';
import { ListItem } from '@/components/ui/list-item';
import { formatAddRecipeUnit } from '@/constants/recipe-units';
import { BorderRadius, LayoutSpacing, LightColors, Shadows } from '@/constants/theme';
import { formatQuantity } from '@/utils/recipe-conversion';
import type { IngredientDraft } from '@/types/recipe';

type RowLayout = { y: number; height: number };

export function RecipeIngredientList({ items, disabled, addingRecipe = false, onEdit, onDelete, onMove, onDragging, scrollAtEdge }: {
  items: IngredientDraft[];
  disabled: boolean;
  addingRecipe?: boolean;
  onEdit: (item: IngredientDraft) => void;
  onDelete: (id: string) => void;
  onMove: (from: number, to: number) => void;
  scrollAtEdge: (y: number, elapsed: number) => number;
  onDragging: (dragging: boolean) => void;
}) {
  const layouts = useRef(new Map<string, RowLayout>());
  const openSwipe = useRef<(() => void) | null>(null);
  const [drag, setDrag] = useState<{ id: string; target: number; index: number; height: number } | null>(null);

  const onSwipeStart = useCallback((close: () => void) => {
    if (openSwipe.current !== close) openSwipe.current?.();
    openSwipe.current = close;
  }, []);
  const onSwipeEnd = useCallback((close: () => void) => {
    if (openSwipe.current === close) openSwipe.current = null;
  }, []);

  const activeRow = useRef<string | null>(null);

  if (!items.length) return null;

  return (
    <View style={styles.shadow}>
      <View style={styles.surface}>
        {items.map((item, index) => {
          function target(delta: number) {
            const row = layouts.current.get(item.id);
            if (!row) return index;
            const center = row.y + row.height / 2 + delta;
            let destination = index;
            for (let i = 0; i < items.length; i++) {
              const candidate = layouts.current.get(items[i].id);
              if (!candidate) continue;
              const midpoint = candidate.y + candidate.height / 2;
              if (i < index && center < midpoint) return i;
              if (i > index && center >= midpoint) destination = i;
            }
            return destination;
          }

          return (
            <IngredientRow
              key={item.id}
              item={item}
              unitLabel={addingRecipe ? formatAddRecipeUnit(item.unit) : item.unit}
              disabled={disabled}
              canReorder={items.length > 1}
              dragging={drag?.id === item.id}
              suspended={!!drag}
              shift={drag && index > drag.index && index <= drag.target ? -drag.height
                : drag && index < drag.index && index >= drag.target ? drag.height : 0}
              scrollAtEdge={scrollAtEdge}
              onLayout={(layout) => layouts.current.set(item.id, layout)}
              onStart={() => {
                if (activeRow.current) return false;
                activeRow.current = item.id;
                openSwipe.current?.();
                setDrag({ id: item.id, index, target: index, height: layouts.current.get(item.id)?.height ?? 0 });
                onDragging(true);
                return true;
              }}
              onUpdate={(delta) => {
                const destination = target(delta);
                setDrag((current) => current?.id === item.id && current.target !== destination
                  ? { ...current, target: destination } : current);
              }}
              onFinish={(delta) => {
                if (delta !== null) onMove(index, target(delta));
                activeRow.current = null;
                setDrag(null);
                onDragging(false);
              }}
              onEdit={() => { if (!activeRow.current) onEdit(item); }}
              onDelete={() => { if (!activeRow.current) onDelete(item.id); }}
              onSwipeStart={onSwipeStart}
              onSwipeEnd={onSwipeEnd}
              divider={index < items.length - 1}
              onMoveUp={index > 0 ? () => onMove(index, index - 1) : undefined}
              onMoveDown={index < items.length - 1 ? () => onMove(index, index + 1) : undefined}
            />
          );
        })}
      </View>
    </View>
  );
}

function IngredientRow({ item, unitLabel, disabled, canReorder, dragging, suspended, shift, scrollAtEdge, divider, onLayout, onStart, onUpdate, onFinish,
  onEdit, onDelete, onSwipeStart, onSwipeEnd, onMoveUp, onMoveDown }: {
  item: IngredientDraft;
  unitLabel: string;
  disabled: boolean;
  canReorder: boolean;
  dragging: boolean;
  suspended: boolean;
  shift: number;
  scrollAtEdge: (y: number, elapsed: number) => number;
  divider: boolean;
  onLayout: (layout: RowLayout) => void;
  onStart: () => boolean;
  onUpdate: (delta: number) => void;
  onFinish: (delta: number | null) => void;
  onEdit: () => void;
  onDelete: () => void;
  onSwipeStart: (close: () => void) => void;
  onSwipeEnd: (close: () => void) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  const offset = useSharedValue(0);
  const capture = useRef<{ y: number; translation: number; scroll: number; lastFrame: number | null; frame: number } | null>(null);
  const handlers = useRef({ onStart, onUpdate, onFinish, scrollAtEdge });
  useLayoutEffect(() => {
    handlers.current = { onStart, onUpdate, onFinish, scrollAtEdge };
  }, [onStart, onUpdate, onFinish, scrollAtEdge]);
  useLayoutEffect(() => () => {
    if (capture.current) cancelAnimationFrame(capture.current.frame);
    capture.current = null;
  }, []);

  function updateOffset(translation: number, scroll: number) {
    offset.set(translation + scroll);
    handlers.current.onUpdate(translation + scroll);
  }

  function autoScroll(now: number) {
    const current = capture.current;
    if (!current) return;
    const elapsed = current.lastFrame === null ? 0 : Math.min(32, now - current.lastFrame);
    current.lastFrame = now;
    const adjustment = handlers.current.scrollAtEdge(current.y, elapsed);
    if (adjustment) {
      current.scroll += adjustment;
      updateOffset(current.translation, current.scroll);
    }
    current.frame = requestAnimationFrame(autoScroll);
  }

  const finish = useCallback((canceled: boolean) => {
    const current = capture.current;
    if (!current) return;
    capture.current = null;
    cancelAnimationFrame(current.frame);
    offset.set(0);
    handlers.current.onFinish(canceled ? null : current.translation + current.scroll);
  }, [offset]);

  useLayoutEffect(() => {
    if (!dragging) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') finish(true);
    });
    return () => subscription.remove();
  }, [dragging, finish]);

  const gesture = usePanGesture({
    enabled: !disabled,
    runOnJS: true,
    activateAfterLongPress: 300,
    onActivate: ({ absoluteY }) => {
      if (!handlers.current.onStart()) return;
      if (Platform.OS === 'android') {
        const feedback = Number(Platform.Version) >= 34
          ? Haptics.AndroidHaptics.Drag_Start : Haptics.AndroidHaptics.Long_Press;
        void Haptics.performAndroidHapticsAsync(feedback).catch(() => {});
      } else if (Platform.OS === 'ios') {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
      capture.current = { y: absoluteY, translation: 0, scroll: 0, lastFrame: null, frame: requestAnimationFrame(autoScroll) };
    },
    onUpdate: ({ absoluteY, translationY }) => {
      const current = capture.current;
      if (!current) return;
      current.y = absoluteY;
      current.translation = translationY;
      updateOffset(current.translation, current.scroll);
    },
    onFinalize: ({ canceled }) => finish(canceled),
  });
  const motion = useAnimatedStyle(() => ({
    transform: [{ translateY: dragging ? offset.get() : suspended ? withTiming(shift, { duration: 140 }) : 0 }],
  }));
  const handle = getIconSymbol('reorder');

  return (
    <Animated.View onLayout={(event) => onLayout(event.nativeEvent.layout)}
      style={[motion, dragging && styles.lifted]}>
      <ListItem
        label={item.name}
        detail={`${formatQuantity(Number(item.quantity))} ${unitLabel}`}
        rightIcon="edit"
        actionLabel={`編輯 ${item.name}`}
        onPress={disabled ? undefined : () => { if (!suspended && !capture.current) onEdit(); }}
        suspended={suspended}
        onDelete={disabled ? undefined : onDelete}
        onSwipeStart={onSwipeStart}
        onSwipeEnd={onSwipeEnd}
        leading={canReorder && handle ? (
          <GestureDetector gesture={gesture} touchAction="none">
            <View
              accessible
              accessibilityLabel={`排序 ${item.name}`}
              accessibilityActions={[
                ...(onMoveUp ? [{ name: 'moveUp', label: '上移' }] : []),
                ...(onMoveDown ? [{ name: 'moveDown', label: '下移' }] : []),
              ]}
              onAccessibilityAction={(event) => {
                if (disabled || suspended) return;
                if (event.nativeEvent.actionName === 'moveUp') onMoveUp?.();
                if (event.nativeEvent.actionName === 'moveDown') onMoveDown?.();
              }}
              style={styles.handle}>
              <Icon symbol={handle} size={16} color={LightColors.primary} />
            </View>
          </GestureDetector>
        ) : undefined}
      />
      {divider && <View style={[styles.divider, canReorder && styles.handleInset]} />}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shadow: { ...Shadows.surface, borderRadius: BorderRadius.lg },
  surface: { backgroundColor: LightColors.surface, borderRadius: BorderRadius.lg, overflow: 'hidden' },
  handle: { width: LayoutSpacing.xl, alignItems: 'center', justifyContent: 'center' },
  handleInset: { marginLeft: LayoutSpacing.lg + LayoutSpacing.xl + LayoutSpacing.sm },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: LayoutSpacing.lg, backgroundColor: LightColors.divider },
  lifted: { zIndex: 2, ...Shadows.surface },
});
