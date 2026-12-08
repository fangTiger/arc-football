const base = 'https://api.eqn.news/public/v1/';
const text = value => typeof value === 'string' ? value : '';
const strings = value => Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
const bilingual = value => ({ zh: text(value?.zh), en: text(value?.en) });

export function safeUrl(value) {
  if (!/^https:\/\//i.test(text(value).trim())) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function mapItem(row) {
  const time = Date.parse(row?.time);
  if (!Number.isSafeInteger(row?.no) || !Number.isFinite(time)) return null;
  const points = row.ai?.summary?.points;
  const summary = Array.isArray(points) ? points.map(bilingual).filter(point => point.zh || point.en) : [];
  return {
    id: row.no, time, channels: strings(row.channels), source: text(row.source), text: bilingual(row),
    coins: strings(row.coins), url: safeUrl(row.url), sourceUrl: safeUrl(row.source_url),
    ai: summary.length ? { summary } : null,
  };
}

function rateError(retryAt) {
  return Object.assign(new Error('新闻接口限流'), { status: 429, retryAt });
}

export function createEqnSource({ fetcher = (...args) => fetch(...args), now = Date.now } = {}) {
  let retryAt = 0;

  async function read(path, params, signal) {
    signal?.throwIfAborted();
    if (now() < retryAt) throw rateError(retryAt);
    const url = new URL(path, base);
    for (const [key, value] of Object.entries(params)) if (value != null && value !== '') url.searchParams.set(key, value);
    // 使用浏览器默认 HTTP 缓存与 ETag 协商，避免跨域自定义请求头。
    const timeout = AbortSignal.timeout(12_000);
    const response = await fetcher(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    if (response.status === 429) {
      const header = response.headers.get('Retry-After');
      const delay = header == null ? NaN : /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - now();
      retryAt = Math.max(retryAt, now() + (Number.isFinite(delay) ? Math.max(0, delay) : 30_000));
      throw rateError(retryAt);
    }
    if (!response.ok) throw Object.assign(new Error('新闻接口暂时不可用'), { status: response.status });
    return response.json();
  }

  return {
    id: 'eqn',
    label: { zh: '方程式新闻', en: 'Equation News' },
    attribution: {
      zh: '来源：方程式新闻。内容由第三方自动抓取和翻译，可能有误，不构成投资建议。',
      en: 'Source: Equation News. Content is automatically collected and translated by a third party, may contain errors, and is not investment advice.',
    },
    home: 'https://eqn.news',
    async channels({ signal } = {}) {
      const data = await read('channels', {}, signal);
      const rows = Array.isArray(data) ? data : data?.channels;
      if (!Array.isArray(rows)) throw new Error('新闻频道格式无效');
      return rows.filter(row => text(row?.key)).map(row => ({
        key: row.key, zh: text(row.name_zh ?? row.zh), en: text(row.name_en ?? row.en),
      }));
    },
    async list({ channel, coin, query, before, limit = 20, signal } = {}) {
      const data = await read('news', { channel, coin, query, before, limit }, signal);
      if (!Array.isArray(data?.items)) throw new Error('新闻列表格式无效');
      return { items: data.items.map(mapItem).filter(Boolean), next: text(data.next_cursor) || null };
    },
  };
}

// 同一浏览器页面内，场内请求和地图抽样共用限流窗口。
export const eqnSource = createEqnSource();
