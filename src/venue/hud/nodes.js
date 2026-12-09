import { isTxHash } from '../rules.js';

// 组件生成纯节点描述，所有动态内容在这里写入 textContent。
export function node(tag, text, children) {
  return { tag, ...(text != null && { text: String(text) }), ...(children && { children }) };
}

export function txLink(net, hash, text = hash) {
  return net?.tx && isTxHash(hash)
    ? { ...node('a', text), href: net.tx + hash, external: true } : null;
}

export function copyValue(value, t) {
  return { ...node('button', t('copy')), async onClick({ currentTarget }) {
    try { await navigator.clipboard.writeText(value); currentTarget.textContent = t('copied'); }
    catch { currentTarget.textContent = t('copyFail'); }
  } };
}

export function renderNode(document, description) {
  const element = document.createElement(description.tag);
  if (description.text !== undefined) element.textContent = description.text;
  if (description.key) element.dataset.action = description.key;
  if (description.className) element.className = description.className;
  if (description.href) element.href = description.href;
  if (description.external) { element.target = '_blank'; element.rel = 'noopener noreferrer'; }
  if (description.onClick) {
    if (description.tag === 'button') element.type = 'button';
    element.addEventListener('click', description.onClick);
  }
  if (description.onToggle) element.addEventListener('toggle', () => description.onToggle(element));
  if (description.label) element.setAttribute('aria-label', description.label);
  if (description.title) element.title = description.title;
  if (description.live) element.setAttribute('aria-live', description.live);
  if (description.children) element.append(...description.children.map(child => renderNode(document, child)));
  return element;
}
