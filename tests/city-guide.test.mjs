import assert from 'node:assert/strict';
import test from 'node:test';
import { installDom } from './helpers/dom.mjs';

const key = 'arc-city-guide-seen';
function storage(entries = []) {
  const values = new Map(entries);
  return { getItem: name => values.get(name) ?? null, setItem: (name, value) => values.set(name, value) };
}

test('旧引导已读仍可看到新版，关闭后按新键记住并允许重开', async () => {
  installDom();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: storage([['arc-city-hints', 'seen']]),
  });
  globalThis.sessionStorage = storage();
  const { createCityGuide } = await import('../src/world/city-guide.js');
  const guide = createCityGuide();
  guide.sync(false);
  assert.equal(guide.root.hidden, true);
  guide.sync(true);
  assert.equal(guide.root.hidden, false);
  guide.dismiss();
  assert.equal(localStorage.getItem(key), 'seen');
  assert.equal(guide.root.hidden, true);
  guide.sync(true);
  assert.equal(guide.root.hidden, true);
  guide.entry.onclick();
  assert.equal(guide.root.hidden, false);
  guide.sync(false);
  guide.sync(true);
  assert.equal(guide.root.hidden, true);
});

test('本地存储不可访问时，当前会话刷新仍记住引导已读', async () => {
  installDom();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new Error('本地存储不可访问'); },
  });
  globalThis.sessionStorage = storage();
  try {
    const { createCityGuide } = await import('../src/world/city-guide.js?new-page');
    const guide = createCityGuide();
    guide.sync(true);
    assert.equal(guide.root.hidden, false);
    guide.dismiss();
    const reloadedModule = await import('../src/world/city-guide.js?reloaded-page');
    const reloaded = reloadedModule.createCityGuide();
    reloaded.sync(true);
    assert.equal(reloaded.root.hidden, true);
  } finally {
    delete globalThis.localStorage;
  }
});

test('两种浏览器存储都不可用时，重建 HUD 仍记住本页已读', async () => {
  installDom();
  delete globalThis.localStorage;
  delete globalThis.sessionStorage;
  const { createCityGuide } = await import('../src/world/city-guide.js?in-memory');
  const guide = createCityGuide();
  guide.sync(true);
  assert.equal(guide.root.hidden, false);
  guide.dismiss();
  const rebuilt = createCityGuide();
  rebuilt.sync(true);
  assert.equal(rebuilt.root.hidden, true);
});

test('宣传录制模式跳过引导且不写入已读状态', async () => {
  installDom();
  document.documentElement.dataset.promoCapture = '';
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage() });
  globalThis.sessionStorage = storage();
  const { createCityGuide } = await import('../src/world/city-guide.js?promo-capture');
  const guide = createCityGuide();
  guide.sync(true);
  assert.equal(guide.root.hidden, true);
  assert.equal(guide.entry.hidden, true);
  guide.dismiss();
  assert.equal(localStorage.getItem(key), null);
  assert.equal(sessionStorage.getItem(key), null);
});
