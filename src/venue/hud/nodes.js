// 组件生成纯节点描述，所有动态内容在这里写入 textContent。
export function node(tag, text, children) {
  return { tag, ...(text != null && { text: String(text) }), ...(children && { children }) };
}

export function renderNode(document, description, namespace = description.namespace) {
  const element = namespace ? document.createElementNS(namespace, description.tag) : document.createElement(description.tag);
  if (description.attrs) {
    for (const [name, value] of Object.entries(description.attrs)) element.setAttribute(name, value);
  }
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
  if (description.children) element.append(...description.children.map(child => renderNode(document, child, namespace ?? child.namespace)));
  return element;
}
