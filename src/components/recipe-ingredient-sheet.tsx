import { useCallback, useLayoutEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RecipeFields } from '@/components/recipe-fields';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors } from '@/constants/theme';
import type { IngredientDraft } from '@/types/recipe';
import { showAlert } from '@/utils/alert';
import { validRecipeFields } from '@/utils/recipe-validation';

export function RecipeIngredientSheet({ initial, editing, close, confirm, registerClose }: {
  initial: IngredientDraft;
  editing: boolean;
  close: () => void;
  confirm: (ingredient: IngredientDraft) => void;
  registerClose: (request: () => void) => void;
}) {
  const [fields, setFields] = useState(initial);
  const dirty = fields.name !== initial.name || fields.quantity !== initial.quantity || fields.unit !== initial.unit;

  const requestClose = useCallback(() => {
    if (!dirty) {
      close();
      return;
    }
    showAlert('捨棄材料變更？', undefined, [
      { text: '取消', style: 'cancel' },
      { text: '捨棄', style: 'destructive', onPress: close },
    ]);
  }, [close, dirty]);

  useLayoutEffect(() => registerClose(requestClose), [registerClose, requestClose]);

  return (
    <View style={styles.sheet}>
      <View style={styles.handle} />
      <NavigationBar
        title={editing ? '編輯材料' : '新增材料'}
        leftIcon="x"
        leftIconAccessibilityLabel="關閉材料"
        onLeftIconPress={requestClose}
        rightIcon="check"
        rightIconAccessibilityLabel="確認材料"
        rightIconDisabled={!validRecipeFields(fields, 20)}
        onRightIconPress={() => {
          if (validRecipeFields(fields, 20)) confirm({ ...fields, name: fields.name.trim() });
        }}
      />
      <View style={styles.fields}>
        <RecipeFields fields={fields} ingredient onChange={(next) => setFields({ ...next, id: initial.id })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  handle: { alignSelf: 'center', marginTop: LayoutSpacing.sm, width: 36, height: 3, borderRadius: 3, backgroundColor: LightColors.buttonDisabled },
  sheet: { backgroundColor: LightColors.background },
  fields: { paddingHorizontal: LayoutSpacing.lg, paddingBottom: LayoutSpacing.xxl },
});
