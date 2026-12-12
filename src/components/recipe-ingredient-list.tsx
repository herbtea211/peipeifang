import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { getIconSymbol, Icon } from '@/components/ui/icon';
import { ListItem } from '@/components/ui/list-item';
import { formatAddRecipeUnit } from '@/constants/recipe-units';
import { BorderRadius, LayoutSpacing, LightColors, Shadows } from '@/constants/theme';
import type { IngredientDraft } from '@/types/recipe';

type RowLayout = { y: number; height: number };

export function RecipeIngredientList({ items, disabled, addingRecipe = false, onEdit, onDelete, onMove, onDragging }: {
  items: IngredientDraft[];
  disabled: boolean;
  addingRecipe?: boolean;
  onEdit: (item: IngredientDraft) => void;
  onDelete: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onDragging: (dragging: boolean) => void;
}) {
  const layouts = useRef(new Map<string, RowLayout>());
  const openSwipe = useRef<(() => void) | null>(null);
  const [drag, setDrag] = useState<{ id: string; boundary: number | null } | null>(null);

  const onSwipeStart = useCallback((close: () => void) => {
    if (openSwipe.current !== close) openSwipe.current?.();
    openSwipe.current = close;
  }, []);
  const onSwipeEnd = useCallback((close: () => void) => {
    if (openSwipe.current === close) openSwipe.current = null;
  }, []);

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
              onLayout={(layout) => layouts.current.set(item.id, layout)}
              onStart={() => {
                openSwipe.current?.();
                setDrag({ id: item.id, boundary: null });
                onDragging(true);
              }}
              onUpdate={(delta) => {
                const to = target(delta);
                const nextRow = layouts.current.get(items[to].id);
                const boundary = nextRow && to !== index
                  ? nextRow.y + (to > index ? nextRow.height : 0)
                  : null;
                setDrag((current) => current?.id === item.id && current.boundary !== boundary
                  ? { id: item.id, boundary } : current);
              }}
              onFinish={(delta) => {
                if (delta !== null) onMove(index, target(delta));
                setDrag(null);
                onDragging(false);
              }}
              onEdit={() => onEdit(item)}
              onDelete={() => onDelete(item.id)}
              onSwipeStart={onSwipeStart}
              onSwipeEnd={onSwipeEnd}
              divider={index < items.length - 1}
              onMoveUp={index > 0 ? () => onMove(index, index - 1) : undefined}
              onMoveDown={index < items.length - 1 ? () => onMove(index, index + 1) : undefined}
            />
          );
        })}
        {drag?.boundary != null && <View pointerEvents="none" style={[styles.insertion, { top: drag.boundary - 2 }]} />}
      </View>
    </View>
  );
}

function IngredientRow({ item, unitLabel, disabled, canReorder, dragging, divider, onLayout, onStart, onUpdate, onFinish,
  onEdit, onDelete, onSwipeStart, onSwipeEnd, onMoveUp, onMoveDown }: {
  item: IngredientDraft;
  unitLabel: string;
  disabled: boolean;
  canReorder: boolean;
  dragging: boolean;
  divider: boolean;
  onLayout: (layout: RowLayout) => void;
  onStart: () => void;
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
  const active = useRef(false);
  const handlers = useRef({ onStart, onUpdate, onFinish });
  useLayoutEffect(() => { handlers.current = { onStart, onUpdate, onFinish }; }, [onStart, onUpdate, onFinish]);
  const gesture = usePanGesture({
    enabled: !disabled,
    runOnJS: true,
    activateAfterLongPress: 300,
    onActivate: () => {
      active.current = true;
      handlers.current.onStart();
    },
    onUpdate: ({ translationY }) => {
      offset.set(translationY);
      handlers.current.onUpdate(translationY);
    },
    onFinalize: ({ canceled }) => {
      if (!active.current) return;
      active.current = false;
      const translationY = offset.get();
      offset.set(0);
      handlers.current.onFinish(canceled ? null : translationY);
    },
  });
  const motion = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  const handle = getIconSymbol('reorder');

  return (
    <Animated.View onLayout={(event) => onLayout(event.nativeEvent.layout)}
      style={[motion, dragging && styles.lifted]}>
      <ListItem
        label={item.name}
        detail={`${item.quantity} ${unitLabel}`}
        rightIcon="edit"
        actionLabel={`編輯 ${item.name}`}
        onPress={disabled ? undefined : () => { if (!dragging && !active.current) onEdit(); }}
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
                if (disabled) return;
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
  insertion: { position: 'absolute', left: LayoutSpacing.xxl, right: 0, height: 4, zIndex: 3, backgroundColor: LightColors.placeholder },
});
