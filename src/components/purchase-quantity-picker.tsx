import WheelPicker, { withVirtualized } from '@quidone/react-native-wheel-picker';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Input } from '@/components/ui/input';
import { BorderRadius, LayoutSpacing, LightColors, Typography } from '@/constants/theme';
import type { Recipe } from '@/types/recipe';
import { isPurchaseQuantity } from '@/utils/recipe-validation';

const VirtualizedWheelPicker = withVirtualized(WheelPicker);
const wholeNumbers = Array.from({ length: 1000 }, (_, value) => ({ value }));
const fractionalDigits = Array.from({ length: 10 }, (_, value) => ({ value }));
const native = Platform.OS === 'ios' || Platform.OS === 'android';

function parseQuantity(value: string) {
  if (!/^(?:\d+|\d*[.,]\d)$/.test(value)) return null;
  const amount = Number(value.replace(',', '.'));
  return isPurchaseQuantity(amount) ? amount : null;
}

export function PurchaseQuantityPicker({ recipe, initial, onCancel, onConfirm }: {
  recipe: Recipe;
  initial: number;
  onCancel: () => void;
  onConfirm: (quantity: number) => void;
}) {
  const tenths = Math.max(0, Math.min(9999, Math.round(initial * 10)));
  const [whole, setWhole] = useState(Math.floor(tenths / 10));
  const [fraction, setFraction] = useState(tenths % 10);
  const [value, setValue] = useState(String(tenths / 10));
  const motion = useRef({ whole: false, fraction: false });
  const [moving, setMoving] = useState(false);
  const dismissed = useRef(false);
  const quantity = native ? parseQuantity(`${whole}.${fraction}`) : parseQuantity(value);
  const blocked = moving || quantity === null;

  function setWheelMoving(column: 'whole' | 'fraction', active: boolean) {
    motion.current[column] = active;
    setMoving(motion.current.whole || motion.current.fraction);
  }

  function cancel() {
    if (dismissed.current) return;
    dismissed.current = true;
    onCancel();
  }

  function confirm() {
    if (dismissed.current || motion.current.whole || motion.current.fraction || blocked || quantity === null) return;
    dismissed.current = true;
    onConfirm(quantity);
  }

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={cancel}>
      <KeyboardAvoidingView behavior={Platform.select({ ios: 'padding', android: 'height' })} style={styles.overlay}>
        <View style={styles.dialog} role="dialog" aria-label={recipe.name} accessibilityViewIsModal>
          <View style={styles.header}>
            <Pressable accessibilityRole="button" onPress={cancel}>
              <ThemedText themeColor="primary">取消</ThemedText>
            </Pressable>
            <ThemedText style={styles.title} numberOfLines={1}>{recipe.name}</ThemedText>
            <Pressable accessibilityRole="button" disabled={blocked} onPress={confirm}>
              <ThemedText themeColor={blocked ? 'mutedText' : 'primary'}>完成</ThemedText>
            </Pressable>
          </View>
          <View style={[styles.quantity, native && styles.wheels]}>
            {native ? (
              <>
                <VirtualizedWheelPicker data={wholeNumbers} value={whole} width={80}
                  itemHeight={44} visibleItemCount={3} enableScrollByTapOnItem
                  testID="purchase-quantity-integer"
                  _onScrollStart={() => setWheelMoving('whole', true)}
                  _onScrollEnd={() => setWheelMoving('whole', false)}
                  onValueChanged={({ item }) => setWhole(item.value)} />
                <ThemedText>.</ThemedText>
                <WheelPicker data={fractionalDigits} value={fraction} width={56}
                  itemHeight={44} visibleItemCount={3} enableScrollByTapOnItem
                  testID="purchase-quantity-fraction"
                  _onScrollStart={() => setWheelMoving('fraction', true)}
                  _onScrollEnd={() => setWheelMoving('fraction', false)}
                  onValueChanged={({ item }) => setFraction(item.value)} />
              </>
            ) : (
              <View style={styles.input}>
                <Input value={value} onChangeText={(next) => {
                  if (/^\d*(?:[.,]\d?)?$/.test(next)) setValue(next);
                }} keyboardType="decimal-pad" accessibilityLabel="採購製成數量" />
              </View>
            )}
            <ThemedText>{recipe.unit}</ThemedText>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: LayoutSpacing.lg, backgroundColor: 'rgba(28, 28, 30, 0.32)' },
  dialog: {
    width: '100%', maxWidth: 360, backgroundColor: LightColors.surface, padding: LayoutSpacing.lg,
    borderRadius: BorderRadius.xl,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: LayoutSpacing.md },
  title: { ...Typography.button, flex: 1, textAlign: 'center' },
  quantity: { flexDirection: 'row', alignItems: 'center', gap: LayoutSpacing.md, marginTop: LayoutSpacing.xxl },
  wheels: { justifyContent: 'center' },
  input: { flex: 1 },
});
