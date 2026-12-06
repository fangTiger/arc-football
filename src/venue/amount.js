import { lang } from '../world/i18n-city.js';

const fixed = (value, digits) => value.toLocaleString('en-GB', {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
});

export function formatAmount(value, language = lang()) {
  if (value == null) return '—';
  const magnitude = Math.abs(value);
  if (magnitude < 10_000) return fixed(value, 2);
  if (language === 'zh') return fixed(value / 10_000, 2) + '万';
  return magnitude < 1_000_000 ? fixed(value / 1000, 2) + 'K' : fixed(value / 1_000_000, 2) + 'M';
}

export function formatAmountDetail(value, raw) {
  if (typeof raw !== 'bigint') return value == null ? '—' : fixed(value, 6);
  const magnitude = raw < 0n ? -raw : raw;
  return (raw < 0n ? '-' : '') + fixed(magnitude / 1_000_000n, 0) + '.' +
    String(magnitude % 1_000_000n).padStart(6, '0');
}

export function formatTokenAmount(raw, decimals) {
  if (decimals == null) return String(raw);
  if (raw === 0n) return '0';
  const magnitude = raw < 0n ? -raw : raw;
  const integerDigits = magnitude.toString().length - decimals;
  const places = integerDigits > 0 ? 4 : 6 - integerDigits;
  const shift = decimals - places;
  const divisor = 10n ** BigInt(Math.max(shift, 0));
  const rounded = shift > 0 ? (magnitude + divisor / 2n) / divisor : magnitude * 10n ** BigInt(-shift);
  const unit = 10n ** BigInt(places);
  const whole = rounded / unit;
  const fraction = String(rounded % unit).padStart(places, '0').replace(/0+$/, '');
  const digits = whole > 0n ? fraction.padEnd(2, '0') : fraction;
  return (raw < 0n ? '-' : '') + fixed(whole, 0) + (digits ? '.' + digits : '');
}
