import assert from 'node:assert/strict';

/**
 * 按引用比较：数组和普通对象逐项递归，其余值要求是同一个引用。
 *
 * 不用 assert.equal/deepEqual 比较 three.js 对象，是因为断言失败时 Node 会把
 * 整棵场景（含循环引用）展开成差异文本，内存会失控（曾导致整机 130G 死机）。
 * 这里失败时只报出第一个不一致的位置，不展开对象。
 */
export function same(actual, expected, message = '对象引用不一致') {
  const where = firstDiff(actual, expected, '');
  if (where !== null) throw new assert.AssertionError({ message: `${message}（位置：${where || '根'}）`, operator: 'same' });
}

/** 断言射线命中结果为空，失败时只报数量 */
export function noHits(hits, message = '不应被射线拾取') {
  if (hits.length) throw new assert.AssertionError({ message: `${message}（命中 ${hits.length} 个）`, operator: 'noHits' });
}

function plain(value) {
  return value !== null && typeof value === 'object' &&
    (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype);
}

function firstDiff(a, b, path) {
  if (a === b) return null;
  if (!plain(a) || !plain(b) || Array.isArray(a) !== Array.isArray(b)) return path;
  if (Array.isArray(a) && a.length !== b.length) return path + '.length';
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const where = firstDiff(a[key], b[key], path + (Array.isArray(a) ? `[${key}]` : '.' + key));
    if (where !== null) return where;
  }
  return null;
}
