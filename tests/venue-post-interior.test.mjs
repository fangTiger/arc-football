import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parsePost, postInitial, reducePost } from '../src/venue/post/rules.js';
import { createInterior } from '../src/venue/post/scene.js';
import { SCALE_PAN } from '../src/venue/post/props.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/city/post.json', import.meta.url)));

function openPost(t) {
  const canvas = new Proxy({}, {
    get(target, key) {
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      return target[key] ?? (() => {});
    },
  });
  globalThis.document = { createElement: () => ({ getContext: () => canvas }) };
  globalThis.innerWidth = 1440;
  globalThis.innerHeight = 900;
  t.after(() => {
    delete globalThis.document;
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
  });
  const markers = [];
  const interior = createInterior({
    engine: { renderer: { domElement: { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }) } } },
    runtime: { follow: { get: () => false } },
    markTransaction: (action, position) => markers.push([action.ref, position.clone()]),
  });
  t.after(() => interior.dispose());
  interior.resume();
  return { interior, markers };
}

test('一笔实时出账先在秤盘上停留，再移往原邮戳台，停用时复位', t => {
  const { interior, markers } = openPost(t);
  const event = { ...parsePost(fixture.outgoing[0]), amount: 200n * 10n ** 18n };
  const { state, actions } = reducePost(postInitial, { events: [event], now: event.at });
  interior.apply(actions, state, { active: true });
  interior.update(.31);
  assert.equal(interior.stats().letter.phase, 'weigh');
  assert.ok(interior.stats().scaleLoad > 0);
  const [ref, onScale] = markers.at(-1);
  assert.deepEqual(ref, event.ref);
  const halfDepth = .852 * interior.stats().letter.size / 2;
  assert.ok(onScale.z - halfDepth > SCALE_PAN[2] - .33);
  assert.ok(onScale.z + halfDepth < SCALE_PAN[2] + .25);
  interior.update(.13);
  assert.equal(interior.stats().letter.phase, 'weigh');
  assert.equal(markers.at(-1)[1].x, onScale.x);
  assert.equal(markers.at(-1)[1].z, onScale.z);
  interior.update(1.8);
  assert.equal(interior.stats().letter.phase, 'stamp');
  assert.equal(interior.stats().scaleLoad, 0);
  assert.ok(markers.at(-1)[1].x > onScale.x);
  interior.suspend();
  assert.equal(interior.stats().letter, undefined);
  assert.equal(interior.stats().scaleLoad, 0);
});

test('空场、回填、后台出账和实时入账均不触发秤盘', t => {
  const { interior, markers } = openPost(t);
  const out = parsePost(fixture.outgoing[0]);
  const incoming = parsePost(fixture.incoming[0]);
  const { state } = reducePost(postInitial, { events: [], now: out.at });
  for (const [actions, active, phase] of [
    [[], true, undefined],
    [[{ ...out, animate: false }], true, undefined],
    [[out], false, undefined],
    [[{ kind: 'out' }], true, undefined],
    [[incoming], true, 'carry'],
  ]) {
    interior.apply(actions, state, { active });
    interior.update(.35);
    assert.equal(interior.stats().letter?.phase, phase);
    assert.equal(interior.stats().scaleLoad, 0);
    assert.equal(markers.length, 0);
  }
});
