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
    ['tv', ''], ['lang', 'en'], ['tag', 'a'], ['tag', 'b'], ['focus', 'fx'],
  ]);
});

test('进入球场写入显式 place 并删除旧焦点，保留原有地址参数', () => {
  assert.equal(serialize({ place: 'stadium' }, '?place=map&focus=fx&addr=0x123'), '?place=stadium&addr=0x123');
});

test('关闭城市后解析和序列化都回到球场', () => {
  const options = { cityEnabled: false };
  const route = parse('?place=nowhere&focus=fx&view=full', options);
  assert.equal(route.place, 'stadium');
  assert.equal(route.notice, undefined);
  assert.equal(route.focus, null);
  assert.equal(serialize({ place: 'map', focus: 'fx' }, '?view=full', options), '?view=full');
});

for (const key of ['addr', 'at', 'view', 'tv', 'capture']) {
  test('单独出现旧参数 ' + key + ' 时进入球场，显式场所优先', () => {
    const options = { home: 'stadium', narrow: true, preference: 'stadium' };
    assert.equal(parse('?' + key + '=', { home: 'map' }).place, 'stadium');
    assert.equal(parse('?place=map&' + key, options).place, 'map');
  });
}

test('桌面默认首页是地图，语言、网络和焦点参数不改变首页', () => {
  assert.equal(parse('').place, 'map');
  assert.equal(parse('?lang=zh&net=testnet&focus=fx').focus, 'fx');
  assert.equal(parse('', { preference: 'invalid' }).place, 'map');
});

test('体育场偏好、窄屏和回滚开关分别选择体育场', () => {
  for (const options of [{ preference: 'stadium' }, { narrow: true }, { home: 'stadium' }]) {
    assert.equal(parse('', options).place, 'stadium');
    assert.equal(parse('?place=mint', options).place, 'mint');
  }
  assert.equal(parse('', { cityEnabled: false }).place, 'stadium');
});

test('地图首页用空查询表示地图，室内保持显式场所', () => {
  assert.equal(serialize({ place: 'map' }, '?place=stadium'), '');
  assert.equal(serialize({ place: 'stadium' }, ''), '?place=stadium');
  assert.equal(serialize({ place: 'mint' }, ''), '?place=mint');
});

test('回滚时恢复球场与地图的旧地址写法', () => {
  const options = { home: 'stadium' };
  assert.equal(serialize({ place: 'stadium' }, '?place=map', options), '');
  assert.equal(serialize({ place: 'map' }, '', options), '?place=map');
});

test('已撤下的跑腿码头旧链接回地图并提示未知场所', () => {
  for (const search of ['?place=map&focus=courier', '?place=courier']) {
    const route = parse(search);
    assert.equal(route.place, 'map');
    assert.equal(route.focus, null);
    assert.equal(route.notice, 'unknown-place');
  }
});

test('圣诞近景仅在季节可用时解析和写入', () => {
  const search = '?place=map&focus=xmas-house';
  const open = { houseEnabled: () => true };
  const closed = { houseEnabled: () => false };
  assert.equal(parse(search, open).focus, 'xmas-house');
  assert.equal(parse('?focus=xmas-house', { ...open, preference: 'stadium' }).focus, 'xmas-house');
  assert.equal(parse('?focus=xmas-house', { ...closed, preference: 'stadium' }).place, 'stadium');
  assert.equal(parse(search, closed).focus, null);
  assert.equal(parse(search, closed).notice, undefined);
  assert.equal(parse('?place=xmas-house&focus=xmas-house', open).focus, null);
  assert.equal(new URLSearchParams(serialize({ place: 'map', focus: 'xmas-house' }, '', open)).get('focus'), 'xmas-house');
  assert.equal(new URLSearchParams(serialize({ place: 'map', focus: 'xmas-house' }, '', closed)).has('focus'), false);
});
