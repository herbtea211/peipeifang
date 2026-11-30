import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Menu } from '@/components/ui/menu';
import { recipeUnits } from '@/constants/recipe-units';
import { LayoutSpacing } from '@/constants/theme';
import type { IngredientDraft } from '@/types/recipe';

type Fields = Omit<IngredientDraft, 'id'>;

export function RecipeFields({ fields, onChange, ingredient = false, disabled = false, originalName }: {
  fields: Fields;
  onChange: (fields: Fields) => void;
  ingredient?: boolean;
  disabled?: boolean;
  originalName?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const nameLabel = ingredient ? '材料名稱' : '配方名稱';
  const quantityLabel = ingredient ? '材料數量' : '製成數量';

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
            placeholder={quantityLabel}
            accessibilityLabel={quantityLabel}
            disabled={disabled}
            rightIcon="x"
            rightIconAccessibilityLabel={`清除${quantityLabel}`}
            onRightIconPress={() => onChange({ ...fields, quantity: '' })}
          />
        </View>
        <Button
          level="secondary"
          label={fields.unit}
          rightIcon="chevron-down"
          accessibilityLabel={ingredient ? '材料單位' : '製成單位'}
          disabled={disabled}
          onPress={() => setMenuOpen((open) => !open)}
        />
      </View>
      {menuOpen && !disabled && (
        <Menu groups={recipeUnits.map((group) => group.map((unit) => ({
          ...unit,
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
