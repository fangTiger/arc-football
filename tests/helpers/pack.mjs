import { readFile } from 'node:fs/promises';
import { unpack } from '../../src/world/unpack.js';

/** 读取打包素材，返回还原后的 ArrayBuffer。 */
export const readPack = async url => unpack(await readFile(url));
