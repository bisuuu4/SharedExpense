/**
 * Converts standard rupee amount string or number (e.g. 120.50) to integer paise (12050).
 */
export function rupeesToPaise(rupees: number | string): number {
  const num = typeof rupees === 'string' ? parseFloat(rupees.trim()) : rupees;
  if (isNaN(num)) return 0;
  return Math.round(num * 100);
}

/**
 * Converts integer paise (12050) to rupee string representation (120.50).
 */
export function paiseToRupees(paise: number): number {
  return paise / 100;
}

/**
 * Formats integer paise into Indian currency format: ₹1,25,000 or ₹120.
 * If includePaise is false or paise component is 0, omits decimals.
 */
export function formatINR(paise: number, showSymbol = true): string {
  const absPaise = Math.abs(paise);
  const rupees = Math.floor(absPaise / 100);
  const remPaise = absPaise % 100;

  let formattedRupees = new Intl.NumberFormat('en-IN').format(rupees);
  
  let formatted = formattedRupees;
  if (remPaise > 0) {
    const paiseStr = remPaise < 10 ? `0${remPaise}` : `${remPaise}`;
    formatted += `.${paiseStr}`;
  }

  const sign = paise < 0 ? '-' : '';
  return `${sign}${showSymbol ? '₹' : ''}${formatted}`;
}
