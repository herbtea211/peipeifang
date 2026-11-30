export function formatConvertedQuantity(material: number, original: number, latest: number) {
  // Inputs have at most three decimals. Using integer thousandths before division
  // avoids binary tie drift without feeding any rounded display value back into the calculation.
  const numerator = BigInt(Math.round(material * 1000)) * BigInt(Math.round(latest * 1000));
  const denominator = BigInt(Math.round(original * 1000));
  const rounded = (2n * numerator + denominator) / (2n * denominator);
  if (rounded === 0n && numerator > 0n) return '<0.001';
  const fraction = String(rounded % 1000n).padStart(3, '0').replace(/0+$/, '');
  const whole = String(rounded / 1000n);
  return fraction ? `${whole}.${fraction}` : whole;
}
