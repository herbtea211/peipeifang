const counts = ['倍', '份', '個', '顆', '片', '條', '支', '包', '盒', '瓶', '模', '桶', '人', '組'];

export function formatRecipeYieldUnit(unit: string, fallback = unit) {
  if (unit === '份') return '人份';
  return fallback;
}

export function formatAddRecipeUnit(unit: string, fallback = unit) {
  if (unit === 'g') return '克';
  return formatRecipeYieldUnit(unit, fallback);
}

export const recipeUnits = [
  counts.map((id) => ({ id, label: id })),
  [
    { id: 'mg', label: '毫克（mg）' },
    { id: 'g', label: '公克（g）' },
    { id: 'kg', label: '公斤（kg）' },
    { id: '台斤', label: '台斤' },
    { id: '台兩', label: '台兩' },
  ],
  [
    { id: 'ml', label: '毫升（ml）' },
    { id: 'L', label: '公升（L）' },
    { id: 'cup', label: '杯（cup）' },
    { id: 'tbsp', label: '大匙（tbsp）' },
    { id: 'tsp', label: '小匙（tsp）' },
  ],
];
