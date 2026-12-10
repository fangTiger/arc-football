import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pastedLookupAddress } from '../src/ui/hud.js';

const address = '0x' + 'Ab01'.repeat(10);

test('粘贴入口识别两端带空白的完整 0x 地址', () => {
  assert.equal(pastedLookupAddress(' \t' + address + '\n'), address);
});

test('粘贴入口忽略普通文本、多个地址和无效地址', () => {
  for (const value of ['', undefined, '地址 ' + address, address + '\n' + address,
    address.slice(0, -1), address + 'a', '0X' + address.slice(2), address.slice(0, -1) + 'z']) {
    assert.equal(pastedLookupAddress(value), null);
  }
});
