// 格式化工具（纯函数）
import { lang, t } from '../i18n.js';

export function formatSummaryAmount(value, language = lang(), { largeUnits = false } = {}) {
  if (value === 0) return '0';
  if (!Number.isFinite(value)) return '—';
  const magnitude = Math.abs(value);
  if (magnitude < .01) return value.toLocaleString(language, { maximumSignificantDigits: 2 });
  const short = n => n.toLocaleString(language, { maximumFractionDigits: 2 });
  if (language === 'zh') {
    if (largeUnits && magnitude >= 100_000_000) return short(value / 100_000_000) + ' 亿';
    return magnitude < 10_000 ? short(value) : short(value / 10_000) + ' 万';
  }
  if (magnitude < 1000) return short(value);
  return magnitude < 1_000_000 ? short(value / 1000) + 'K' : short(value / 1_000_000) + 'M';
}

export const fmtUsd = formatSummaryAmount;
/** 完整 6 位小数金额，例如 1234567890n → "1,234.567890" */
export function fmtRaw6(raw) {
  const s = raw.toString().padStart(7, '0'), int = s.slice(0, -6), dec = s.slice(-6);
  return BigInt(int).toLocaleString('en-US') + '.' + dec;
}
export function shortA(a) { return a.slice(0, 6) + '…' + a.slice(-4); }
export function fmtInt(n) { return Math.round(n).toLocaleString('en-US'); }
export function ago(ms) { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? t('agoS', { s }) : t('agoM', { m: Math.floor(s / 60), s: s % 60 }); }
/** 扫描日期缺失时显示占位，不将空值解释成创世日期。 */
const pad2 = (n) => String(n).padStart(2, '0');
const localDay = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const localHm = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
export function fmtDate(ms) {
  if (!Number.isFinite(ms)) return '—';
  return localDay(new Date(ms));
}
export function fmtDateTime(ms, language = lang()) {
  if (!Number.isFinite(ms)) return '—';
  const d = new Date(ms);
  return language === 'zh' ? localDay(d) + ' ' + localHm(d) + ':' + pad2(d.getSeconds()) : d.toLocaleString();
}
/** 时间范围（本地时间）：同一天显示到分钟，跨天只显示日期 */
export function fmtSpan(from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return `${fmtDate(from)}–${fmtDate(to)}`;
  const a = new Date(Math.min(from, to)), b = new Date(Math.max(from, to));
  return localDay(a) === localDay(b) ? `${localDay(a)} ${localHm(a)}–${localHm(b)}` : `${localDay(a)} – ${localDay(b)}`;
}
export function fmtMB(bytes) { return Number.isFinite(bytes) ? (bytes / 1e6).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—'; }
export function fmtMinutes(ms) { return Number.isFinite(ms) ? fmtInt(Math.max(0, Math.ceil(ms / 60000))) : '—'; }
