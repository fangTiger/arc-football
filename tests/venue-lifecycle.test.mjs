import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { bus } from '../src/bus.js';

// 在 Node 测试中跳过只由浏览器加载的样式。
register('data:text/javascript,' + encodeURIComponent(`
  export function load(url, context, next) {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
    return next(url, context);
  }
`));
const { defineVenue } = await import('../src/venue/define.js');

test('场所挂起时继续规约，回填适配后只记账，释放后退订', async t => {
  const makeNode = () => {
    const children = [];
    return { children, dataset: {}, append: (...nodes) => children.push(...nodes), querySelector: () => children[0], remove() {} };
  };
  globalThis.addEventListener = () => {};
  globalThis.document = {
    createElement: makeNode, body: { append() {}, classList: { add() {}, remove() {} } },
  };
  t.after(() => { delete globalThis.document; delete globalThis.addEventListener; });
  let finish;
  const read = new Promise(resolve => { finish = resolve; });
  const input = [], output = [];
  const venue = await defineVenue({
    id: 'sample',
    load: async () => ({ createInterior: () => ({ apply: actions => output.push(...actions), dispose() {} }) }),
    backfill: () => read,
    rules: {
      initialState: 0,
      reduce(state, { events }) {
        input.push(...events);
        return { state: state + events.length, actions: events.map(({ kind }, i) => ({
          type: kind, ref: { tx: '0x' + 'a'.repeat(64), logIndex: i }, reason: '映射',
        })) };
      },
    },
  })();
  const ctx = { engine: {}, go() {} };
  const emit = kind => bus.emit('city:events', { raw: [{ kind }], compound: [] });
  venue.mount(ctx);
  emit('active');
  venue.suspend();
  emit('background');
  finish({ events: [{ kind: 'adapted' }] });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(input.map(({ kind }) => kind), ['active', 'background', 'adapted']);
  assert.equal(venue.stats().state, 3);
  assert.deepEqual(output.map(({ animate }) => animate), [undefined, false, false]);
  venue.resume(ctx);
  emit('returned');
  venue.dispose();
  emit('disposed');
  assert.equal(venue.stats().state, 4);
});
