export type UnitSystem = 'metric' | 'imperial';

const METERS_TO_FEET = 3.28084;
const SQ_METERS_TO_SQ_FEET = 10.7639;

export function formatLength(
  meters: number,
  units: UnitSystem,
  decimals = 1,
  spaced = false,
): string {
  const space = spaced ? ' ' : '';
  if (units === 'imperial') {
    const feet = meters * METERS_TO_FEET;
    return `${feet.toFixed(decimals)}${space}ft`;
  }
  return `${Number(meters.toFixed(decimals))}${space}m`;
}

export function formatArea(sqMeters: number, units: UnitSystem): string {
  if (units === 'imperial') {
    return `${Math.round(sqMeters * SQ_METERS_TO_SQ_FEET)} sq ft`;
  }
  return `${sqMeters.toFixed(1)} m²`;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  PKR: 'Rs ',
  INR: '₹',
  NGN: '₦',
};

export function getCurrencySymbol(currency?: string): string {
  if (!currency) return '$';
  return CURRENCY_SYMBOLS[currency.toUpperCase()] ?? `${currency} `;
}
