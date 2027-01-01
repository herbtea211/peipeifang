import { SymbolView, type SymbolViewProps } from 'expo-symbols';

const symbols = new Map<string, SymbolViewProps['name']>([
  ['plus', { ios: 'plus', android: 'add', web: 'add' }],
  ['check', { ios: 'checkmark', android: 'check', web: 'check' }],
  ['edit', { ios: 'pencil', android: 'edit', web: 'edit' }],
  ['reorder', { ios: 'line.3.horizontal', android: 'drag_handle', web: 'drag_handle' }],
  ['chevron-down', { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }],
  ['chevron-up', { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' }],
  ['x', { ios: 'xmark', android: 'close', web: 'close' }],
  ['chevron-left', { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }],
  ['chevron-right', { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }],
]);

export function getIconSymbol(name: string) {
  return symbols.get(name);
}

type IconProps = {
  symbol: SymbolViewProps['name'];
  size: number;
  color: string;
};

export function Icon({ symbol, size, color }: IconProps) {
  return <SymbolView name={symbol} size={size} tintColor={color} />;
}
