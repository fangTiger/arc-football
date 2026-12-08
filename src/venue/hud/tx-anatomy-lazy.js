import { node } from './nodes.js';

// 交易解剖的轻量外壳：首包只放折叠框，解码规则（夜市、金店、邮局等）在第一次需要时才加载，
// 避免体育场详情卡把各场所的解析代码带进首包。接口与 createTxAnatomy 相同：{ describe, show }。
export function createLazyTxAnatomy(options) {
  const { t, venue = false } = options;
  let real, loading;
  const queued = new Map();

  function load() {
    loading ??= import('./tx-anatomy.js').then(({ createTxAnatomy }) => {
      real = createTxAnatomy(options);
      for (const [element, initial] of queued) real.show(element, initial);
      queued.clear();
      return real;
    });
    return loading;
  }

  const message = key => t((venue ? 'venueTx' : 'txAnatomy') + key);

  function show(element, initial) {
    if (real) return real.show(element, initial);
    // 模块加载完成前先显示“读取中”，展开时不留空白。
    if (element.open && !queued.has(element)) {
      const doc = element.ownerDocument ?? globalThis.document;
      const line = doc.createElement('p');
      line.textContent = message('Loading');
      element.children[1]?.replaceChildren(line);
    }
    queued.set(element, initial);
    // 加载失败时保留折叠框，下次打开详情卡再试。
    void load().catch(() => { loading = null; });
  }

  function describe() {
    if (real) return real.describe();
    return { ...node('details', null, [
      node('summary', message('Title')),
      { ...node('div', null, []), live: 'polite' },
    ]), className: 'tx-anatomy', onToggle: element => { if (element.open) show(element); } };
  }

  return { describe, show };
}
