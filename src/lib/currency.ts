const MAX_PAISE = 100_000_000_000; // ₹1,00,00,00,000 max

/**
 * Converts a rupee string or number (e.g. "1000", "125.50") to exact integer paise.
 * Avoids floating-point multiplication errors by parsing integer and fractional digits separately.
 */
export function rupeesToPaise(rawInput: string | number): number {
  const raw = typeof rawInput === 'number' ? String(rawInput) : rawInput.trim();
  if (!raw) {
    throw new Error('Amount is required');
  }
  if (raw.startsWith('-')) {
    throw new Error('Amount cannot be negative');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new Error('Enter a valid positive INR amount (up to 2 decimal places)');
  }

  const [wholePart, fracPart = ''] = raw.split('.');
  const whole = Number.parseInt(wholePart, 10);
  const paiseFraction = Number.parseInt(fracPart.padEnd(2, '0'), 10);
  const totalPaise = whole * 100 + paiseFraction;

  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    throw new Error('Amount must be greater than ₹0');
  }
  if (totalPaise > MAX_PAISE) {
    throw new Error('Amount exceeds supported limit');
  }

  return totalPaise;
}

/**
 * Converts integer paise back to an editable decimal string for form inputs.
 */
export function paiseToRupeesInput(paise: number): string {
  const whole = Math.floor(paise / 100);
  const rem = Math.abs(paise % 100);
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, '0')}`;
}

/**
 * Formats integer paise into Indian Rupee display format (e.g. 100000 -> ₹1,000, 12550 -> ₹125.50).
 */
export function formatINR(paise: number, options?: { showSign?: boolean }): string {
  const isNegative = paise < 0;
  const absPaise = Math.abs(Math.round(paise));
  const rupees = absPaise / 100;
  const hasFraction = absPaise % 100 !== 0;

  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rupees);

  if (isNegative) return `-${formatted}`;
  if (options?.showSign && absPaise > 0) return `+${formatted}`;
  return formatted;
}
