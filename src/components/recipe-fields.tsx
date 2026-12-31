import { useRef, useState, type Ref, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type TextInput } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Menu } from '@/components/ui/menu';
import { formatAddRecipeUnit, formatRecipeYieldUnit, recipeUnits } from '@/constants/recipe-units';
import { LayoutSpacing, Typography } from '@/constants/theme';
import type { IngredientDraft } from '@/types/recipe';

type Fields = Omit<IngredientDraft, 'id'>;

export function RecipeFields({ fields, onChange, ingredient = false, disabled = false, suspended = false, originalName,
  addingRecipe = false, nameInputRef }: {
  fields: Fields;
  onChange: (fields: Fields) => void;
  ingredient?: boolean;
  disabled?: boolean;
  suspended?: boolean;
  originalName?: string;
  addingRecipe?: boolean;
  nameInputRef?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const [menuAnchor, setMenuAnchor] = useState<{ x: number; y: number; width: number; height: number }>();
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const window = useWindowDimensions();
  const menuWidth = 120;
  const menuHeight = 216;
  const showRequiredHint = addingRecipe || ingredient;
  const [quantityError, setQuantityError] = useState('');
  const ingredientLabel = addingRecipe ? '原料' : '材料';
  const nameLabel = ingredient ? `${ingredientLabel}名稱` : '配方名稱';
  const quantityLabel = ingredient ? `${ingredientLabel}數量` : '製成數量';
  const formatUnit = addingRecipe ? formatAddRecipeUnit : ingredient ? undefined : formatRecipeYieldUnit;

  function changeQuantity(quantity: string) {
    if (addingRecipe) {
      if (!/^\d*(?:\.\d{0,3})?$/.test(quantity)) return;
      setQuantityError(quantity.endsWith('.') ? '' : getQuantityError(quantity));
    }
    onChange({ ...fields, quantity });
  }

  return (
    <View style={styles.fields}>
      <View style={styles.name}>
        {showRequiredHint && <ThemedText themeColor="textSecondary" style={Typography.caption}>＊以下欄位皆必填</ThemedText>}
        <Input
        inputRef={nameInputRef}
        value={fields.name}
        onChangeText={(name) => {
          if (name.length <= (ingredient ? 20 : 30) || name === originalName ||
              (fields.name.length > 30 && name.length < fields.name.length)) onChange({ ...fields, name });
        }}
        maxLength={ingredient ? 20 : Math.max(30, originalName === fields.name ? fields.name.length : 0)}
        placeholder={nameLabel}
        accessibilityLabel={nameLabel}
        autoFocus={addingRecipe && !nameInputRef}
        suspended={suspended}
        disabled={disabled}
        rightIcon="x"
        rightIconAccessibilityLabel={`清除${nameLabel}`}
        onRightIconPress={() => onChange({ ...fields, name: '' })}
        />
      </View>
      <View style={styles.quantityRow}>
        <View style={styles.quantity}>
          <Input
            value={fields.quantity}
            onChangeText={changeQuantity}
            onBlur={addingRecipe ? () => setQuantityError(getQuantityError(fields.quantity)) : undefined}
            helperText={addingRecipe ? quantityError : undefined}
            overlayHelper={addingRecipe}
            error={addingRecipe && !!quantityError}
            keyboardType="decimal-pad"
            placeholder={ingredient && addingRecipe ? '數量' : quantityLabel}
            accessibilityLabel={quantityLabel}
            suspended={suspended}
            disabled={disabled}
            rightIcon="x"
            rightIconAccessibilityLabel={`清除${quantityLabel}`}
            onRightIconPress={() => changeQuantity('')}
          />
        </View>
        <View ref={trigger} collapsable={false}>
          <Button
          level="secondary"
          label={formatUnit?.(fields.unit) ?? fields.unit}
          rightIcon={menuAnchor ? 'chevron-up' : 'chevron-down'}
          accessibilityLabel={ingredient ? `${ingredientLabel}單位` : '製成單位'}
          disabled={disabled}
          onPress={() => { if (!suspended) trigger.current?.measureInWindow((x, y, width, height) => setMenuAnchor({ x, y, width, height })); }}
          />
        </View>
      </View>
      {menuAnchor && !disabled && !suspended && (
        <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={() => setMenuAnchor(undefined)}>
          <View style={styles.menuOverlay} accessibilityViewIsModal>
            <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="關閉單位選單"
              onPress={() => setMenuAnchor(undefined)} />
            <View style={[styles.menu, {
              width: menuWidth,
              left: Math.max(LayoutSpacing.sm, Math.min(menuAnchor.x + menuAnchor.width - menuWidth,
                window.width - menuWidth - LayoutSpacing.sm)),
              top: menuAnchor.y + menuAnchor.height + LayoutSpacing.sm + menuHeight <= window.height
                ? menuAnchor.y + menuAnchor.height + LayoutSpacing.sm
                : Math.max(LayoutSpacing.sm, menuAnchor.y - menuHeight - LayoutSpacing.sm),
            }]}>
              <ScrollView style={{ maxHeight: menuHeight }} nestedScrollEnabled keyboardShouldPersistTaps="always">
                <Menu groups={recipeUnits.map((group) => group.map((unit) => ({
          ...unit,
          label: formatUnit?.(unit.id, unit.label) ?? unit.label,
          selected: fields.unit === unit.id,
          onPress: () => {
            onChange({ ...fields, unit: unit.id });
            setMenuAnchor(undefined);
          },
                })))} />
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

function getQuantityError(quantity: string) {
  if (!quantity) return '';
  if (quantity.endsWith('.')) return '請輸入完整數量';
  const value = Number(quantity);
  if (value < 0.001) return '數量不得小於 0.001';
  if (value > 999999.999) return '數量不得大於 999999.999';
  return '';
}

const styles = StyleSheet.create({
  fields: { gap: LayoutSpacing.xxl },
  name: { gap: LayoutSpacing.sm },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: LayoutSpacing.lg },
  quantity: { flex: 1, minWidth: 0 },
  menuOverlay: { flex: 1 },
  menu: { position: 'absolute', borderRadius: LayoutSpacing.md, overflow: 'hidden' },
});
