import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, View, type ScrollViewProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { getIconSymbol, Icon } from '@/components/ui/icon';
import type { ListGroupItem } from '@/components/ui/list-group';
import { ListItem, listItemLabelInset } from '@/components/ui/list-item';
import { Image } from 'expo-image';
import { BorderRadius, LayoutSpacing, LightColors, MaxContentWidth, Shadows, Typography } from '@/constants/theme';

const footerHeight = 32;
const footerIcon = getIconSymbol('chevron-down')!;

export function RecipeIndexList({ items, scrollEnabled, refreshControl, onScroll, addedRecipeVersion }: {
  items: ListGroupItem[];
  scrollEnabled: boolean;
  refreshControl?: ScrollViewProps['refreshControl'];
  onScroll?: ScrollViewProps['onScroll'];
  addedRecipeVersion: number;
}) {
  const list = useRef<FlatList<ListGroupItem>>(null);
  const openRow = useRef<(() => void) | null>(null);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const showFooter = items.length > 0 && viewportHeight > 0 && contentHeight > viewportHeight + 0.5;
  const groupHeight = Math.max(0, contentHeight - 2 * LayoutSpacing.md);
  useLayoutEffect(() => {
    if (addedRecipeVersion > 0) list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [addedRecipeVersion]);

  const onSwipeStart = useCallback((close: () => void) => {
    if (openRow.current !== close) openRow.current?.();
    openRow.current = close;
  }, []);
  const onSwipeEnd = useCallback((close: () => void) => {
    if (openRow.current === close) openRow.current = null;
  }, []);

  return (
    <FlatList
      ref={list}
      data={items}
      keyExtractor={(item) => item.id}
      scrollEnabled={scrollEnabled}
      pointerEvents={scrollEnabled ? 'auto' : 'none'}
      onScroll={onScroll}
      scrollEventThrottle={16}
      onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
      onContentSizeChange={(_, height) => setContentHeight(Math.max(0, height - (showFooter ? footerHeight : 0)))}
      contentContainerStyle={[styles.content, items.length === 0 && styles.emptyContent]}
      refreshControl={refreshControl}
      removeClippedSubviews={false}
      ListHeaderComponent={items.length > 0 ? (
        <View pointerEvents="none" style={[styles.groupShadow, { height: groupHeight }]} />
      ) : undefined}
      ListEmptyComponent={(
        <View style={styles.emptyMessage}>
          <Image source={require('../../assets/images/recipes/empty.png')} style={styles.empty} contentFit="contain" />
          <ThemedText style={styles.emptyLabel}>點擊右上角 + 新增配方</ThemedText>
        </View>
      )}
      ListFooterComponent={showFooter ? (
        <View accessible accessibilityLabel="已顯示全部配方" pointerEvents="none" style={styles.footer}>
          <Icon symbol={footerIcon} size={LayoutSpacing.lg} color={LightColors.buttonDisabled} />
          <View style={styles.footerLine} />
        </View>
      ) : undefined}
      renderItem={({ item, index }) => {
        const last = index === items.length - 1;
        return (
          <View style={[styles.row, index === 0 && styles.first, last && styles.last]}>
            <ListItem {...item} onSwipeStart={onSwipeStart} onSwipeEnd={onSwipeEnd} />
            {!last && <View style={[styles.divider, { marginLeft: listItemLabelInset(item.leftIcon) }]} />}
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    alignSelf: 'center', width: '100%', maxWidth: MaxContentWidth,
    paddingHorizontal: LayoutSpacing.lg, paddingVertical: LayoutSpacing.md,
  },
  emptyContent: { flexGrow: 1 },
  emptyMessage: { alignItems: 'center' },
  empty: { width: '100%', maxWidth: 304, aspectRatio: 1, marginBottom: -LayoutSpacing.xl },
  emptyLabel: { ...Typography.body, textAlign: 'center' },
  groupShadow: {
    position: 'absolute', left: 0, right: 0, top: 0, borderRadius: BorderRadius.lg,
    backgroundColor: LightColors.surface, ...Shadows.surface,
  },
  row: { overflow: 'hidden', backgroundColor: LightColors.surface },
  first: { borderTopLeftRadius: BorderRadius.lg, borderTopRightRadius: BorderRadius.lg },
  last: { borderBottomLeftRadius: BorderRadius.lg, borderBottomRightRadius: BorderRadius.lg },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: LightColors.divider },
  footer: { height: footerHeight, alignItems: 'center', justifyContent: 'center' },
  footerLine: { width: 14, height: 2, borderRadius: 1, backgroundColor: LightColors.buttonDisabled },
});
