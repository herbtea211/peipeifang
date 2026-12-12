import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Menu } from '@/components/ui/menu';
import { formatAddRecipeUnit, formatRecipeYieldUnit, recipeUnits } from '@/constants/recipe-units';
import { LayoutSpacing } from '@/constants/theme';
import type { IngredientDraft } from '@/types/recipe';

type Fields = Omit<IngredientDraft, 'id'>;

export function RecipeFields({ fields, onChange, ingredient = false, disabled = false, originalName,
  addingRecipe = false }: {
  fields: Fields;
  onChange: (fields: Fields) => void;
  ingredient?: boolean;
  disabled?: boolean;
  originalName?: string;
  addingRecipe?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const ingredientLabel = addingRecipe ? '原料' : '材料';
  const nameLabel = ingredient ? `${ingredientLabel}名稱` : '配方名稱';
  const quantityLabel = ingredient ? `${ingredientLabel}數量` : '製成數量';
  const formatUnit = addingRecipe ? formatAddRecipeUnit : ingredient ? undefined : formatRecipeYieldUnit;

  return (
    <View style={styles.fields}>
      <Input
        value={fields.name}
        onChangeText={(name) => {
          if (name.length <= (ingredient ? 20 : 30) || name === originalName ||
              (fields.name.length > 30 && name.length < fields.name.length)) onChange({ ...fields, name });
        }}
        maxLength={ingredient ? 20 : Math.max(30, originalName === fields.name ? fields.name.length : 0)}
        placeholder={nameLabel}
        accessibilityLabel={nameLabel}
        disabled={disabled}
        rightIcon="x"
        rightIconAccessibilityLabel={`清除${nameLabel}`}
        onRightIconPress={() => onChange({ ...fields, name: '' })}
      />
      <View style={styles.quantityRow}>
        <View style={styles.quantity}>
          <Input
            value={fields.quantity}
            onChangeText={(quantity) => onChange({ ...fields, quantity })}
            keyboardType="decimal-pad"
            placeholder={ingredient && addingRecipe ? '數量' : quantityLabel}
            accessibilityLabel={quantityLabel}
            disabled={disabled}
            rightIcon="x"
            rightIconAccessibilityLabel={`清除${quantityLabel}`}
            onRightIconPress={() => onChange({ ...fields, quantity: '' })}
          />
        </View>
        <Button
          level="secondary"
          label={formatUnit?.(fields.unit) ?? fields.unit}
          rightIcon="chevron-down"
          accessibilityLabel={ingredient ? `${ingredientLabel}單位` : '製成單位'}
          disabled={disabled}
          onPress={() => setMenuOpen((open) => !open)}
        />
      </View>
      {menuOpen && !disabled && (
        <Menu groups={recipeUnits.map((group) => group.map((unit) => ({
          ...unit,
          label: formatUnit?.(unit.id, unit.label) ?? unit.label,
          selected: fields.unit === unit.id,
          onPress: () => {
            onChange({ ...fields, unit: unit.id });
            setMenuOpen(false);
          },
        })))} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: LayoutSpacing.xxl },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: LayoutSpacing.lg },
  quantity: { flex: 1, minWidth: 0 },
});
