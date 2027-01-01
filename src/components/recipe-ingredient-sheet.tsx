import { useCallback, useLayoutEffect, useState, type Ref, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { RecipeFields } from '@/components/recipe-fields';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors } from '@/constants/theme';
import type { IngredientDraft } from '@/types/recipe';
import { showAlert } from '@/utils/alert';
import { validRecipeFields } from '@/utils/recipe-validation';

export function RecipeIngredientSheet({ initial, editing, addingRecipe = false, nameInputRef, close, confirm, registerClose }: {
  initial: IngredientDraft;
  editing: boolean;
  addingRecipe?: boolean;
  nameInputRef?: Ref<ComponentRef<typeof TextInput>>;
  close: () => void;
  confirm: (ingredient: IngredientDraft) => void;
  registerClose: (request: () => void) => void;
}) {
  const [fields, setFields] = useState(initial);
  const ingredientLabel = addingRecipe ? '原料' : '材料';
  const useAddPrompt = addingRecipe;
  const dirty = fields.name !== initial.name || fields.quantity !== initial.quantity || fields.unit !== initial.unit;

  const requestClose = useCallback(() => {
    if (!dirty) {
      close();
      return;
    }
    showAlert(useAddPrompt ? '' : '捨棄材料變更？',
      useAddPrompt ? '尚未確認的原料內容將被捨棄' : undefined, [
      { text: useAddPrompt ? '繼續編輯' : '取消', style: 'cancel' },
      { text: useAddPrompt ? '關閉' : '捨棄', style: 'destructive', onPress: close },
    ]);
  }, [close, dirty, useAddPrompt]);

  useLayoutEffect(() => registerClose(requestClose), [registerClose, requestClose]);

  return (
    <View style={styles.sheet}>
      <View style={styles.handle} />
      <NavigationBar
        title={`${editing ? '編輯' : '新增'}${ingredientLabel}`}
        leftIcon="x"
        leftIconAccessibilityLabel={`關閉${ingredientLabel}`}
        onLeftIconPress={requestClose}
        rightIcon="check"
        rightIconAccessibilityLabel={`確認${ingredientLabel}`}
        rightIconDisabled={!validRecipeFields(fields, 20)}
        onRightIconPress={() => {
          if (validRecipeFields(fields, 20)) confirm({ ...fields, name: fields.name.trim() });
        }}
      />
      <View style={styles.fields}>
        <RecipeFields fields={fields} ingredient addingRecipe={addingRecipe} nameInputRef={nameInputRef}
          onChange={(next) => setFields({ ...next, id: initial.id })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  handle: { alignSelf: 'center', marginTop: LayoutSpacing.sm, width: 36, height: 3, borderRadius: 3, backgroundColor: LightColors.buttonDisabled },
  sheet: { backgroundColor: LightColors.background },
  fields: { paddingHorizontal: LayoutSpacing.lg, paddingBottom: LayoutSpacing.xxl },
});
