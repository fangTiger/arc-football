import assert from 'node:assert/strict';
import test from 'node:test';
import { BRIDGE, LAYOUT } from '../src/world/catalog.js';
import { fixedFacilityGroup, loadFixedFacilities } from '../src/venue/fixed-facilities.js';

test('每个可进入的场所至少登记三个带双语说明的固定设施', async () => {
  const venues = [...LAYOUT, BRIDGE].filter(({ id, status }) => status === 'live' && !['clock', 'stadium'].includes(id));
  assert.deepEqual(Object.keys(fixedFacilityGroup).sort(), venues.map(({ id }) => id).sort());
  for (const { id } of venues) {
    const facilities = await loadFixedFacilities(id);
    assert.ok(facilities.length >= 3, id);
    assert.equal(new Set(facilities.map(({ key }) => key)).size, facilities.length, id);
    for (const { key, label, description, bounds, tab } of facilities) {
      assert.ok(key && label.zh && label.en && description.zh && description.en, id);
      assert.ok(bounds.length && bounds.every(box => box.length === 6 && box.every(Number.isFinite) &&
        box.slice(3).every(size => size > 0)), id + '/' + key);
      assert.ok(Number.isInteger(tab) && tab >= 0, id + '/' + key);
    }
  }
});
