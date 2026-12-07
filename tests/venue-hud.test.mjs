import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { setLang } from '../src/i18n.js';
import { find, installDom } from './helpers/dom.mjs';

const styles = registerHooks({
  load(url, context, next) {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
    return next(url, context);
  },
});
const { createVenueHud } = await import('../src/venue/hud/index.js');
styles.deregister();

function mount() {
  installDom();
  setLang('zh');
  document.body.focus();
  const create = document.createElement;
  document.createElement = tag => {
    const element = create(tag);
    element.querySelector = selector => find(element, child => child !== element && child.className === selector.slice(1));
    element.remove = () => { element.parentNode.children = element.parentNode.children.filter(child => child !== element); };
    return element;
  };
  const hud = createVenueHud();
  const update = () => hud.update({ title: '邮局', metrics: [], ticker: ['信件'] });
  update();
  const panel = kind => hud.root.querySelector('.venue-' + kind);
  const toggle = kind => panel(kind).querySelector('.venue-hud-toggle');
  return { hud, update, panel, toggle };
}

test('三个面板的收起状态保留到新挂载的场所', () => {
  const first = mount();
  for (const kind of ['scoreboard', 'drawer', 'ticker']) {
    assert.equal(first.toggle(kind)?.getAttribute('aria-label'), '收起');
    first.toggle(kind).fire('click');
  }
  first.hud.suspend(true);
  const second = mount();
  for (const kind of ['scoreboard', 'drawer', 'ticker']) {
    assert.equal(second.panel(kind).dataset.collapsed, 'true');
    assert.equal(second.toggle(kind).getAttribute('aria-label'), '展开');
    second.toggle(kind).fire('click');
    assert.equal(second.toggle(kind).getAttribute('aria-expanded'), 'true');
  }
});

test('选中详情会展开抽屉，后续重绘与切换语言保留手动收起状态', () => {
  const { hud, update, panel, toggle } = mount();
  assert.equal(toggle('drawer')?.getAttribute('aria-expanded'), 'true');
  toggle('drawer').fire('click');
  hud.select({ key: 'letter', detailTitle: '一封信' });
  assert.equal(panel('drawer').dataset.collapsed, 'false');
  assert.match(panel('drawer').textContent, /一封信/);
  toggle('drawer').fire('click');
  setLang('en');
  update();
  assert.equal(toggle('drawer').getAttribute('aria-label'), 'Show');
  assert.equal(toggle('drawer').textContent, 'List ◂');
  toggle('drawer').fire('click');
});
