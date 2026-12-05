// 用最小 DOM 替身验证战报状态与异步图片生命周期；不依赖浏览器或 RPC。
import test from 'node:test';
import assert from 'node:assert/strict';
import { bus } from '../src/bus.js';
import { buildReport } from '../src/match/report.js';

const snapshot = match => buildReport({ match, startedAt: 1, passes: [0, 0], score: [match, 0], steals: 0, shots: 0, seen: 0, volume: 0, biggest: 0, goals: [], touches: new Map(), links: new Map(), firstBlock: null, lastBlock: null }, { net: 'mainnet', endedAt: 2 });

test('战报保留三场、副本隔离、同场替换、语言重画与关闭回收异步图片', async () => {
  const { createReport } = await import('../src/ui/report.js');
  const { openVenueReport } = await import('../src/venue/report-card.js');
  class Element {
    constructor(tag) { this.tagName = tag; this.hidden = false; this.children = []; this.attrs = {}; this.listeners = {}; }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = nodes; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    removeAttribute(k) { delete this.attrs[k]; }
    addEventListener(k, f) { this.listeners[k] = f; }
    contains(el) { return el === this || this.children.some(c => c.contains?.(el)); }
    focus() { document.activeElement = this; }
  }
  const nodes = Object.fromEntries(['report', 'reportBtn', 'reportNotice'].map(id => [id, new Element('div')]));
  nodes.report.hidden = nodes.reportNotice.hidden = true;
  let exportStarted;
  const firstExport = new Promise(resolve => { exportStarted = resolve; });
  const callbacks = [], revoked = [], originals = Object.fromEntries(['document', 'window', 'navigator'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const oldCreate = URL.createObjectURL, oldRevoke = URL.revokeObjectURL;
  let tv = false, serial = 0;
  const g = new Proxy({ measureText: text => ({ width: String(text).length * 7 }) }, { get: (o, k) => o[k] ?? (() => {}) });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { body: { classList: { contains: () => tv } }, getElementById: id => nodes[id], createElement: tag => {
    const e = new Element(tag); if (tag === 'canvas') { e.getContext = () => g; e.toBlob = cb => { callbacks.push(cb); exportStarted(); }; } return e;
  } } });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  URL.createObjectURL = () => 'blob:' + ++serial; URL.revokeObjectURL = url => revoked.push(url);
  try {
    const ui = createReport({ getUrl: () => 'https://example.com/?addr=secret' });
    assert.equal(nodes.reportBtn.disabled, true);
    bus.emit('fulltime', { report: snapshot(1) });
    assert.equal(nodes.reportBtn.disabled, false); assert.equal(nodes.reportNotice.hidden, false);
    for (const match of [2, 3, 4]) bus.emit('fulltime', { report: snapshot(match) });
    assert.deepEqual(ui.list().map(r => r.match), [4, 3, 2]);
    const copy = ui.list(); copy[0].score[0] = 999; assert.equal(ui.list()[0].score[0], 4);
    bus.emit('report:update', { ...snapshot(3), score: [8, 1] });
    bus.emit('report:update', snapshot(1));
    assert.equal(ui.list().length, 3); assert.deepEqual(ui.list()[1].score, [8, 1]);
    ui.open(); ui.close();
    assert.equal(callbacks.length, 0, '第一次按需载入绘图模块时可立即关闭');
    ui.open(1); assert.equal(ui.state().match, 3); assert.equal(ui.isOpen(), true);
    await firstExport;
    assert.equal(callbacks.length, 1, '仅当前战报发起图片导出');
    callbacks.shift()(new Blob(['old'])); assert.equal(ui.state().url, 'blob:1');
    bus.emit('lang'); assert.equal(ui.state().match, 3);
    callbacks.shift()(new Blob(['new'])); assert.equal(ui.state().url, 'blob:2'); assert.ok(revoked.includes('blob:1'));
    // 同场晚到进球要重画；连续重画时只接纳最后一次导出。
    bus.emit('report:update', { ...snapshot(3), score: [9, 1] });
    bus.emit('lang');
    const stale = callbacks.shift(), latest = callbacks.shift();
    latest(new Blob(['latest'])); stale(new Blob(['stale']));
    assert.equal(serial, 3); assert.deepEqual(ui.list()[1].score, [9, 1]);
    bus.emit('lang'); ui.close(); callbacks.shift()(new Blob(['late']));
    assert.equal(serial, 3); assert.equal(ui.isOpen(), false); assert.ok(revoked.includes('blob:2')); assert.ok(revoked.includes('blob:3'));
    // 支持时才显示图片复制和文件分享；发推只含统计和净化后的页面网址。
    let copied, shared, posted;
    navigator.clipboard = { write: async items => { copied = items; } };
    navigator.canShare = ({ files }) => files[0].type === 'image/png';
    navigator.share = async value => { shared = value; };
    window.ClipboardItem = class { constructor(data) { this.data = data; } };
    window.open = (...args) => { posted = args; };
    ui.open(); callbacks.shift()(new Blob(['supported'], { type: 'image/png' }));
    const actions = nodes.report.children[3], [download, copyButton, shareButton, postButton] = actions.children;
    assert.equal(copyButton.hidden, false); assert.equal(shareButton.hidden, false);
    await copyButton.listeners.click(); await shareButton.listeners.click(); postButton.listeners.click();
    assert.equal(copied[0].data['image/png'].type, 'image/png');
    assert.equal(shared.files[0].name, 'arc-night-match-4.png'); assert.equal(download.attrs.download, shared.files[0].name);
    assert.equal(new URL(posted[0]).searchParams.get('url'), 'https://example.com/');
    assert.ok(!decodeURIComponent(posted[0]).includes('secret')); assert.deepEqual(posted.slice(1), ['_blank', 'noopener']);
    ui.close();
    const closeVenue = openVenueReport({ title: '造币厂', period: { empty: true } }, { id: 'mint', url: 'https://example.com/?place=mint' });
    assert.equal(ui.isOpen(), true); assert.equal(nodes.report.children[1].hidden, true); assert.equal(postButton.hidden, true);
    callbacks.shift()(new Blob(['venue'], { type: 'image/png' }));
    await shareButton.listeners.click();
    assert.equal(download.attrs.download, 'arc-night-mint-report.png');
    assert.equal(shared.files[0].name, download.attrs.download);
    assert.deepEqual(ui.list().map(r => r.match), [4, 3, 2]);
    closeVenue(); assert.equal(ui.isOpen(), false);
    ui.open(); assert.equal(nodes.report.children[1].hidden, false); assert.equal(postButton.hidden, false);
    bus.emit('tv', true); callbacks.shift()(new Blob(['tv']));
    assert.equal(ui.isOpen(), false); assert.equal(nodes.reportBtn.hidden, true); assert.equal(nodes.reportNotice.hidden, true);
    bus.emit('fulltime', { report: snapshot(5) }); assert.equal(ui.list()[0].match, 5); assert.equal(nodes.reportNotice.hidden, true);
    ui.open(); assert.equal(ui.isOpen(), false);
    bus.emit('tv', false); tv = true; ui.open(); assert.equal(ui.isOpen(), false);
  } finally {
    URL.createObjectURL = oldCreate; URL.revokeObjectURL = oldRevoke;
    for (const [k, d] of Object.entries(originals)) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
  }
});
