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
