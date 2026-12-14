import assert from 'node:assert/strict';
import test from 'node:test';
import { extraShots, quickPlaces } from './extra-shots.js';
import { segments } from './common.mjs';

test('十六个场所各占一小节，深链指向各自的真实场所', () => {
  assert.equal(quickPlaces.length, 16);
  assert.equal(new Set(quickPlaces).size, 16);
  for (const place of quickPlaces) {
    const id = 'Q:' + place;
    assert.equal(extraShots[id].focus, place);
    assert.equal(segments.find(segment => segment.id === id)?.duration, 2);
  }
});

test('导览和 TV 各一小节，昼夜镜头用站点真实的 N 键', () => {
  const tour = segments.filter(segment => segment.id.startsWith('T:'));
  assert.deepEqual(tour.map(segment => segment.duration), [2, 2]);
  assert.ok(extraShots.N.actions.some(step => step.key === 'n' && step.at === 2));
  assert.ok(Object.hasOwn(extraShots['T:tv'].params, 'tv'));
  assert.ok(extraShots['S6:football'].football);
});

test('关注镜头将实时通知的原文写入素材证据', () => {
  const steps = extraShots['S9:watch'].actions;
  const alertShown = steps.findIndex(step => step.waitFor === 'visible' && step.selector === '.watch-live');
  assert.ok(alertShown >= 0);
  assert.equal(steps[alertShown + 1]?.selector, '.watch-live p');
  assert.equal(steps[alertShown + 1]?.inspect, 'watch-alert-text');
});
