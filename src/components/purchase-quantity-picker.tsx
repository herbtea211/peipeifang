import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Input } from '@/components/ui/input';
import { BorderRadius, LayoutSpacing, LightColors, Typography } from '@/constants/theme';
import type { Recipe } from '@/types/recipe';
import { parseRecipeQuantity } from '@/utils/recipe-validation';

export function PurchaseQuantityPicker({ recipe, initial, onCancel, onConfirm }: {
  recipe: Recipe;
  initial: number;
  onCancel: () => void;
  onConfirm: (quantity: number) => void;
}) {
  const [value, setValue] = useState(String(initial));
  const native = Platform.OS === 'ios' || Platform.OS === 'android';
  const quantity = parseRecipeQuantity(value.replace(',', '.'));
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.select({ ios: 'padding', android: 'height' })} style={styles.overlay}>
        <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <Pressable accessibilityRole="button" onPress={onCancel}>
              <ThemedText themeColor="primary">取消</ThemedText>
            </Pressable>
            <ThemedText style={styles.title} numberOfLines={1}>{recipe.name}</ThemedText>
            <Pressable accessibilityRole="button" disabled={quantity === null} onPress={() => {
              if (quantity !== null) onConfirm(quantity);
            }}>
              <ThemedText themeColor={quantity === null ? 'mutedText' : 'primary'}>完成</ThemedText>
            </Pressable>
          </View>
          <View style={styles.quantity}>
            <View style={styles.input}>
              <Input value={value} onChangeText={setValue} keyboardType="decimal-pad" autoFocus={native} accessibilityLabel="採購製成數量" />
            </View>
            <ThemedText>{recipe.unit}</ThemedText>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(28, 28, 30, 0.32)' },
  sheet: {
    minHeight: '42%', backgroundColor: LightColors.surface, padding: LayoutSpacing.lg,
    borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: LayoutSpacing.md },
  title: { ...Typography.button, flex: 1, textAlign: 'center' },
  quantity: { flexDirection: 'row', alignItems: 'center', gap: LayoutSpacing.md, marginTop: LayoutSpacing.xxl },
  input: { flex: 1 },
});
