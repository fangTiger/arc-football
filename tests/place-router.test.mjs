import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, serialize } from '../src/place/router.js';

test('旧查询参数原样保留，缺省场景为球场', () => {
  const search = '?addr=0x123&view=full&at=42&tv&lang=en&net=testnet&capture';
  const route = parse(search);
  assert.equal(route.place, 'stadium');
  assert.equal(route.legacy, true);
  assert.deepEqual([...route.params], [...new URLSearchParams(search)]);
  assert.equal(parse('?place=stadium').legacy, false);
});

test('地图深链接受已知焦点，忽略无效焦点及场所内的焦点', () => {
  assert.equal(parse('?place=map&focus=fx').focus, 'fx');
  assert.equal(parse('?place=map&focus=nowhere').focus, null);
  assert.equal(parse('?place=mint&focus=fx').place, 'mint');
  assert.equal(parse('?place=mint&focus=fx').focus, null);
});

test('未知场所回到地图并返回提示', () => {
  const route = parse('?place=nowhere&lang=en');
  assert.equal(route.place, 'map');
  assert.equal(route.notice, 'unknown-place');
  assert.equal(route.params.get('lang'), 'en');
});

test('离开球场清除地址参数，保留全局参数和重复的自定义参数', () => {
  const search = serialize({ place: 'map', focus: 'fx' }, '?addr=0x123&at=5&view=full&tv&lang=en&tag=a&tag=b');
  assert.deepEqual([...new URLSearchParams(search)], [
    ['tv', ''], ['lang', 'en'], ['tag', 'a'], ['tag', 'b'], ['place', 'map'], ['focus', 'fx'],
  ]);
});

test('回到缺省球场时删除 place 和旧焦点，保留原有地址参数', () => {
  assert.equal(serialize({ place: 'stadium' }, '?place=map&focus=fx&addr=0x123'), '?addr=0x123');
});

test('关闭城市后解析和序列化都回到球场', () => {
  const options = { cityEnabled: false };
  const route = parse('?place=nowhere&focus=fx&view=full', options);
  assert.equal(route.place, 'stadium');
  assert.equal(route.notice, undefined);
  assert.equal(route.focus, null);
  assert.equal(serialize({ place: 'map', focus: 'fx' }, '?view=full', options), '?view=full');
});
