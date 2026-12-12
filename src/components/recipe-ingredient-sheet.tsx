import { useCallback, useLayoutEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { RecipeFields } from '@/components/recipe-fields';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors } from '@/constants/theme';
import type { IngredientDraft } from '@/types/recipe';
import { showAlert } from '@/utils/alert';
import { validRecipeFields } from '@/utils/recipe-validation';

export function RecipeIngredientSheet({ initial, editing, addingRecipe = false, close, confirm, registerClose }: {
  initial: IngredientDraft;
  editing: boolean;
  addingRecipe?: boolean;
  close: () => void;
  confirm: (ingredient: IngredientDraft) => void;
  registerClose: (request: () => void) => void;
}) {
  const [fields, setFields] = useState(initial);
  const ingredientLabel = addingRecipe ? '原料' : '材料';
  const useAddPrompt = addingRecipe && !editing && Platform.OS !== 'web';
  const dirty = fields.name !== initial.name || fields.quantity !== initial.quantity || fields.unit !== initial.unit;

  const requestClose = useCallback(() => {
    if (!dirty) {
      close();
      return;
    }
    const message = useAddPrompt
      ? '現在關閉將捨棄正在編輯的配方內容，您確定要關閉嗎？'
      : '捨棄材料變更？';
    showAlert(message, undefined, [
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
        <RecipeFields fields={fields} ingredient addingRecipe={addingRecipe}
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
