import { t } from '../../i18n.js';

// 按面板类型记住本次停留的状态。
const collapsedPanels = new Set();
const mountedPanels = new Set();

export function resetHudCollapse() {
  collapsedPanels.clear();
  for (const refresh of mountedPanels) refresh();
}

export function createHudCollapse(kind, document, key = kind) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'venue-hud-toggle';
  let panel;

  function refresh() {
    const collapsed = collapsedPanels.has(key);
    const label = t(collapsed ? 'hudShow' : 'hudHide');
    panel.dataset.hudPanel = kind;
    panel.dataset.collapsed = String(collapsed);
    button.setAttribute('aria-expanded', String(!collapsed));
    button.setAttribute('aria-label', label);
    button.title = label;
    const icon = !collapsed ? '−' : kind === 'drawer' ? t('hudList') : kind === 'ticker' ? '≡' : '+';
    if (button.textContent !== icon) button.textContent = icon;
  }

  button.addEventListener('click', () => {
    if (collapsedPanels.has(key)) collapsedPanels.delete(key);
    else collapsedPanels.add(key);
    refresh();
  });

  return {
    button,
    attach(element) {
      const focused = document.activeElement === button;
      panel = element;
      mountedPanels.add(refresh);
      panel.prepend(button);
      refresh();
      if (focused) button.focus({ preventScroll: true });
    },
    refresh,
    detach() { mountedPanels.delete(refresh); },
    expand() {
      collapsedPanels.delete(key);
      refresh();
    },
  };
}
