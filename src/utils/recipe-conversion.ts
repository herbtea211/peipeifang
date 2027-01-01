const quantityDisplay = new Intl.NumberFormat('en-US', {
  useGrouping: false,
  maximumFractionDigits: 3,
});

export function formatQuantity(value: number) {
  const displayed = quantityDisplay.format(value);
  return value > 0 && displayed === '0' ? '<0.001' : displayed;
}

function decimalParts(value: number) {
  const [mantissa, exponent = '0'] = String(value).split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  return { digits: BigInt(whole + fraction), exponent: Number(exponent) - fraction.length };
}

export function formatConvertedQuantity(material: number, original: number, latest: number) {
  // Round only the resulting display quantity, using exact decimal ratios for half-up ties.
  const source = decimalParts(material);
  const base = decimalParts(original);
  const target = decimalParts(latest);
  const exponent = source.exponent + target.exponent - base.exponent + 3;
  const numerator = source.digits * target.digits * 10n ** BigInt(Math.max(0, exponent));
  const denominator = base.digits * 10n ** BigInt(Math.max(0, -exponent));
  const thousandths = (2n * numerator + denominator) / (2n * denominator);
  if (thousandths === 0n && numerator > 0n) return '<0.001';
  const fraction = String(thousandths % 1000n).padStart(3, '0').replace(/0+$/, '');
  const whole = String(thousandths / 1000n);
  return fraction ? `${whole}.${fraction}` : whole;
}
