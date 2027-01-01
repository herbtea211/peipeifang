import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { getIconSymbol, Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { ListGroup } from '@/components/ui/list-group';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { BorderRadius, LayoutSpacing, LightColors, MaxContentWidth, Shadows, Typography } from '@/constants/theme';
import { formatQuantity } from '@/utils/recipe-conversion';
import type { PurchaseList } from '@/types/purchase';

const checkIcon = getIconSymbol('check')!;

function displayAmount(amount: number, unit: string) {
  return `${formatQuantity(amount)} ${unit}`;
}

export function PurchaseDetail({ list, name, locked, onBack, onEdit, onChangeName, onSaveName, onToggle }: {
  list: PurchaseList;
  name: string | undefined;
  locked: boolean;
  onBack: () => void;
  onEdit: () => void;
  onChangeName: (value: string) => void;
  onSaveName: () => void;
  onToggle: (itemId: string, checked: boolean) => void;
}) {
  const editing = name !== undefined;
  const canSaveName = !locked && editing && !!name.trim() && name.trim() !== list.name;

  function confirmName() {
    if (canSaveName) onSaveName();
  }
  return (
    <>
      <NavigationBar title={list.name}
        titleContent={editing ? (
          <View style={styles.nameInput}>
            <Input value={name} onChangeText={onChangeName} accessibilityLabel="採購清單名稱"
              returnKeyType="done" onSubmitEditing={confirmName}
              rightIcon="x" rightIconAccessibilityLabel="清除採購清單名稱" onRightIconPress={() => onChangeName('')}
              disabled={locked} />
          </View>
        ) : undefined}
        leftIcon="chevron-left" leftIconAccessibilityLabel="返回採購清單"
        leftIconDisabled={locked} onLeftIconPress={onBack}
        rightIcon={editing ? 'check' : 'edit'}
        rightIconAccessibilityLabel={editing ? '儲存清單名稱' : '編輯清單名稱'}
        rightIconDisabled={locked || (editing && !canSaveName)}
        onRightIconPress={editing ? confirmName : onEdit} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, editing && styles.inactive]}
        scrollEnabled={!editing && !locked}>
        <ThemedText accessibilityRole="header" style={Typography.button}>待採購</ThemedText>
        <View style={styles.shadow}>
          <View style={styles.group}>
            {list.items.map((item, index) => (
              <Pressable key={item.id} accessibilityRole="checkbox" accessibilityLabel={item.name}
                aria-checked={item.checked}
                accessibilityState={{ checked: item.checked, disabled: editing || locked }}
                disabled={editing || locked} onPress={() => onToggle(item.id, !item.checked)}
                style={[styles.row, index < list.items.length - 1 && styles.separator]}>
                <ThemedText numberOfLines={1} style={[styles.item, item.checked && styles.checked]}>{item.name}</ThemedText>
                <ThemedText themeColor="textSecondary">{displayAmount(item.amount, item.unit)}</ThemedText>
                <Icon symbol={checkIcon} size={LayoutSpacing.lg} color={item.checked ? LightColors.primary : LightColors.buttonDisabled} />
              </Pressable>
            ))}
          </View>
        </View>
        {!!list.products?.length && (
          <ListGroup title="產出" items={list.products.map((item) => ({
            id: item.id, label: item.name, detail: displayAmount(item.amount, item.unit),
          }))} />
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  nameInput: { width: '80%', alignSelf: 'center' },
  content: {
    width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center',
    paddingHorizontal: LayoutSpacing.lg, paddingVertical: LayoutSpacing.md, gap: LayoutSpacing.sm,
  },
  inactive: { opacity: 0.3 },
  shadow: { ...Shadows.surface, borderRadius: BorderRadius.lg },
  group: { borderRadius: BorderRadius.lg, backgroundColor: LightColors.surface, overflow: 'hidden' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: LayoutSpacing.sm,
    paddingHorizontal: LayoutSpacing.lg, paddingVertical: LayoutSpacing.sm,
  },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: LightColors.buttonDisabled },
  item: { flex: 1 },
  checked: { color: LightColors.mutedText, textDecorationLine: 'line-through' },
});
