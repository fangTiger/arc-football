import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { setLang } from '../src/i18n.js';
import * as collapse from '../src/venue/hud/collapse.js';
import * as preferences from '../src/venue/camera-follow.js';
import { find, installDom } from './helpers/dom.mjs';
import '../src/venue/dock/copy.js';
import { dockHud } from '../src/venue/dock/hud.js';
import { dockInitial } from '../src/venue/dock/rules.js';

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
    Object.defineProperty(element, 'firstElementChild', { get: () => element.children[0] });
    Object.defineProperty(element, 'lastElementChild', { get: () => element.children.at(-1) });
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

test('再次进场时，新面板和已挂载面板全部恢复展开', () => {
  const first = mount();
  for (const kind of ['scoreboard', 'drawer', 'ticker']) {
    assert.equal(first.toggle(kind)?.getAttribute('aria-label'), '收起');
    first.toggle(kind).fire('click');
  }
  first.hud.suspend(true);
  const second = mount();
  collapse.resetHudCollapse();
  for (const kind of ['scoreboard', 'drawer', 'ticker']) {
    for (const { panel, toggle } of [first, second]) {
      assert.equal(panel(kind).dataset.collapsed, 'false');
      assert.equal(toggle(kind).getAttribute('aria-label'), '收起');
      assert.equal(toggle(kind).getAttribute('aria-expanded'), 'true');
    }
  }
});

test('码头图例独立于可收起的面板并随语言刷新', context => {
  const { hud, toggle } = mount();
  context.after(() => collapse.resetHudCollapse());
  const update = () => hud.update({ title: '码头', ...dockHud({ state: dockInitial }) });
  update();
  toggle('scoreboard').fire('click');
  toggle('drawer').fire('click');
  const legend = () => hud.root.querySelector('.dock-legend');
  assert.ok(legend(), 'HUD 应显示码头图例');
  assert.equal(legend().parentNode, hud.root);
  assert.match(legend().textContent, /彩色箱 = 加流动性.*红纹箱 = 撤流动性.*每个箱子是一笔/);
  setLang('en');
  update();
  assert.match(legend().textContent, /Colored containers = Add liquidity.*Red-striped containers = Remove liquidity/);
});

test('固定设施说明随目标页签展示，替换详情时执行原关闭回调', () => {
  const { hud, panel } = mount();
  let closed = 0;
  hud.update({ title: '游戏厅', onClose() { closed++; } });
  hud.select({ key: 'game', detailTitle: '街机' });
  const note = document.createElement('p');
  note.textContent = '兑币机';
  hud.showTab(0, note);
  assert.equal(closed, 1);
  assert.match(panel('drawer').textContent, /兑币机/);
  assert.equal(hud.close(), true);
  assert.doesNotMatch(panel('drawer').textContent, /兑币机/);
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

test('进场恢复镜头跟随，忽略旧存储且停留期间只修改内存', context => {
  const view = mount();
  let reads = 0, writes = 0;
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem() { reads++; return '0'; },
    setItem() { writes++; },
  } });
  context.after(() => oldStorage ? Object.defineProperty(globalThis, 'localStorage', oldStorage) : delete globalThis.localStorage);
  const settings = [preferences.cameraFollow, preferences.lighthouseFollow, preferences.postFollow];
  for (const follow of settings) {
    assert.equal(follow.get(), true);
    view.hud.update({ title: '场所', metrics: [], follow });
    const input = view.hud.root.querySelector('.venue-follow').children[0];
    assert.equal(input.checked, true);
    follow.set(false);
    assert.equal(follow.get(), false);
    preferences.resetCameraFollow();
    view.hud.update({ title: '场所', metrics: [], follow });
    assert.equal(input.checked, true);
  }
  assert.deepEqual([reads, writes], [0, 0]);
});
